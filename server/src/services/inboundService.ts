import { eq, and, desc, or } from "drizzle-orm";
import { DateTime } from "luxon";
import { db } from "../db/client.js";
import { chats, messages, scheduledMessages } from "../db/schema.js";
import { settingsService } from "../settings/settingsService.js";
import { getBoss, QUEUES } from "../queue/boss.js";
import { classifyUrgency } from "./urgency.js";
import { isQuietHours, getNextQuietEnd } from "./quietHours.js";
import { computeReplyDelay } from "./delayPolicy.js";
import { dailyLifeService } from "./dailyLifeService.js";
import { waManager } from "../whatsapp/waManager.js";
import { logger } from "../logger.js";
import { InboundMessageEvent } from "../whatsapp/provider.js";
import { env } from "../env.js";

export const inboundService = {
  async handleInbound(event: InboundMessageEvent) {
    const settings = await settingsService.get();

    const ownerClean = env.OWNER_PHONE.replace(/\D/g, "");
    const ownerJid = `${ownerClean}@c.us`;

    // 1. Upsert / link chats row (single owner companion)
    let [chat] = await db
      .select()
      .from(chats)
      .where(or(eq(chats.jid, event.jid), eq(chats.jid, ownerJid)))
      .limit(1);

    if (!chat) {
      const [firstChat] = await db.select().from(chats).limit(1);
      chat = firstChat;
    }

    if (!chat) {
      const [inserted] = await db
        .insert(chats)
        .values({
          jid: event.jid,
          lastInboundAt: event.timestamp,
          unansweredProactiveCount: 0,
          paused: false
        })
        .returning();
      chat = inserted;
    } else {
      await db
        .update(chats)
        .set({
          jid: event.jid, // Maintain active JID (e.g. @lid) for outgoing replies
          lastInboundAt: event.timestamp,
          unansweredProactiveCount: 0,
          updatedAt: new Date()
        })
        .where(eq(chats.id, chat.id));
    }

    const trimmedBody = event.body.trim();

    // 2. Handle WhatsApp Commands (!pause, !resume, !status)
    if (trimmedBody.startsWith("!")) {
      await this.handleCommand(chat, trimmedBody);
      return;
    }

    // 3. Store message as unprocessed
    const [savedMsg] = await db
      .insert(messages)
      .values({
        chatId: chat.id,
        direction: "in",
        kind: "user",
        body: event.body,
        waMessageId: event.waMessageId,
        status: "received",
        processed: false,
        memoryProcessed: false,
        meta: event.isMedia ? { mediaType: event.mediaType } : null,
        createdAt: event.timestamp
      })
      .returning();

    // 4. Check if bot is enabled or chat paused
    if (!settings.general.botEnabled || chat.paused) {
      logger.info({ jid: event.jid }, "Bot is disabled or chat is paused; stored message without scheduling reply.");
      return;
    }

    // 5. Cancel any pending proactive messages due within the next 20 minutes (conversation active)
    const twentyMinsFromNow = new Date(Date.now() + 20 * 60_000);
    const pendingProactives = await db
      .select()
      .from(scheduledMessages)
      .where(
        and(
          eq(scheduledMessages.status, "pending"),
          eq(scheduledMessages.kind, "initiation")
        )
      );

    for (const p of pendingProactives) {
      if (p.dueAt <= twentyMinsFromNow) {
        await db
          .update(scheduledMessages)
          .set({ status: "cancelled", skipReason: "owner_messaged", updatedAt: new Date() })
          .where(eq(scheduledMessages.id, p.id));
        if (p.bossJobId) {
          try {
            await getBoss().cancel(QUEUES.SEND_PROACTIVE, p.bossJobId);
          } catch (e) {
            // ignore
          }
        }
      }
    }

    // 6. Reply scheduling, debounce, and delay computation
    await this.scheduleOrDebounceReply(chat.id, settings);

    // 7. Schedule memory extraction after extractAfterIdleMin of silence
    await this.scheduleMemoryExtraction(chat.id, settings.memory.extractAfterIdleMin);
  },

  async scheduleOrDebounceReply(chatId: string, settings: any) {
    const tz = settings.general.timezone;
    const now = new Date();

    // Gather unprocessed messages for urgency check
    const unprocessed = await db
      .select()
      .from(messages)
      .where(and(eq(messages.chatId, chatId), eq(messages.direction, "in"), eq(messages.processed, false)))
      .orderBy(messages.createdAt);

    const isUrgent = classifyUrgency(unprocessed.map((m) => ({ body: m.body, timestamp: m.createdAt })));
    const inQuiet = isQuietHours(now, settings.quietHours, tz);
    let quietHoursEndDiffSec: number | undefined = undefined;
    if (inQuiet) {
      const nextEnd = getNextQuietEnd(now, settings.quietHours, tz);
      quietHoursEndDiffSec = Math.max(0, Math.round((nextEnd.getTime() - now.getTime()) / 1000));
    }

    // Check active conversation
    const [chat] = await db.select().from(chats).where(eq(chats.id, chatId));
    const lastExchange = Math.max(
      chat?.lastOutboundAt?.getTime() || 0,
      chat?.lastInboundAt?.getTime() || 0
    );
    const isActive = lastExchange > 0 && (now.getTime() - lastExchange) / 60_000 < settings.replies.activeWindowMin;

    const currentActivity = await dailyLifeService.getCurrentActivity(now);
    const delaySec = computeReplyDelay({
      isUrgent: isUrgent === "urgent",
      inQuietHours: inQuiet,
      quietHoursEndDiffSec,
      isActiveConversation: isActive,
      currentActivityKind: currentActivity?.kind,
      settings,
      delayScale: env.DELAY_SCALE
    });

    const targetDueAt = new Date(now.getTime() + delaySec * 1000);

    // Find existing pending reply job
    const [existingReply] = await db
      .select()
      .from(scheduledMessages)
      .where(and(eq(scheduledMessages.kind, "reply"), eq(scheduledMessages.status, "pending")));

    if (!existingReply) {
      // Create new scheduled message & pg-boss job
      const boss = getBoss();
      const jobId = await boss.send(
        QUEUES.GENERATE_REPLY,
        { chatId },
        { startAfter: targetDueAt }
      );

      await db.insert(scheduledMessages).values({
        kind: "reply",
        subkind: isUrgent === "urgent" ? "urgent" : "normal",
        dueAt: targetDueAt,
        status: "pending",
        bossJobId: jobId || undefined,
        payload: { chatId }
      });
      logger.info({ delaySec, targetDueAt, isUrgent }, "Scheduled new reply job");
    } else {
      // Debounce: update dueAt
      let newDueAt = new Date(Math.max(existingReply.dueAt.getTime(), now.getTime() + settings.replies.debounceSec * 1000));
      if (isUrgent === "urgent") {
        newDueAt = new Date(Math.min(existingReply.dueAt.getTime(), targetDueAt.getTime()));
      }

      if (existingReply.bossJobId) {
        try {
          await getBoss().cancel(QUEUES.GENERATE_REPLY, existingReply.bossJobId);
        } catch (e) {}
      }

      const newJobId = await getBoss().send(
        QUEUES.GENERATE_REPLY,
        { chatId },
        { startAfter: newDueAt }
      );

      await db
        .update(scheduledMessages)
        .set({
          dueAt: newDueAt,
          bossJobId: newJobId || undefined,
          updatedAt: new Date()
        })
        .where(eq(scheduledMessages.id, existingReply.id));

      logger.info({ newDueAt, isUrgent }, "Debounced and adjusted pending reply job");
    }

    // Schedule mark_seen if configured
    if (settings.replies.markSeen && !inQuiet) {
      const markSeenSec = Math.floor(
        settings.replies.markSeenDelaySecMin +
          Math.random() * (settings.replies.markSeenDelaySecMax - settings.replies.markSeenDelaySecMin)
      ) * env.DELAY_SCALE;
      const seenDueAt = new Date(now.getTime() + Math.min(markSeenSec, delaySec - 1) * 1000);

      await getBoss().send(
        QUEUES.MARK_SEEN,
        { jid: chat.jid },
        { startAfter: seenDueAt }
      );
    }
  },

  async scheduleMemoryExtraction(chatId: string, idleMinutes: number) {
    const boss = getBoss();
    const dueAt = new Date(Date.now() + idleMinutes * 60_000 * env.DELAY_SCALE);

    // Cancel existing pending memory job if any
    const existing = await db
      .select()
      .from(scheduledMessages)
      .where(and(eq(scheduledMessages.kind, "followup"), eq(scheduledMessages.subkind, "extract_memories"), eq(scheduledMessages.status, "pending")));

    for (const e of existing) {
      if (e.bossJobId) {
        try {
          await boss.cancel(QUEUES.EXTRACT_MEMORIES, e.bossJobId);
        } catch (err) {}
      }
      await db.update(scheduledMessages).set({ status: "cancelled" }).where(eq(scheduledMessages.id, e.id));
    }

    const jobId = await boss.send(
      QUEUES.EXTRACT_MEMORIES,
      { chatId },
      { startAfter: dueAt }
    );

    await db.insert(scheduledMessages).values({
      kind: "followup",
      subkind: "extract_memories",
      dueAt,
      status: "pending",
      bossJobId: jobId || undefined,
      payload: { chatId }
    });
  },

  async handleCommand(chat: any, text: string) {
    const cmd = text.toLowerCase();
    const provider = waManager.getProvider();

    // Store as kind='system'
    await db.insert(messages).values({
      chatId: chat.id,
      direction: "in",
      kind: "system",
      body: text,
      status: "received",
      processed: true,
      memoryProcessed: true
    });

    if (cmd === "!pause") {
      await settingsService.update("general", { ... (await settingsService.get()).general, botEnabled: false });
      if (env.DRY_RUN) {
        logger.info("[DRY_RUN] Bot paused response");
      } else {
        await provider.sendText(chat.jid, "Bot paused. Ananya will not reply until resumed with !resume.");
      }
    } else if (cmd === "!resume") {
      await settingsService.update("general", { ... (await settingsService.get()).general, botEnabled: true });
      if (env.DRY_RUN) {
        logger.info("[DRY_RUN] Bot resumed response");
      } else {
        await provider.sendText(chat.jid, "Bot resumed! Ananya is active again.");
      }
    } else if (cmd === "!status") {
      const state = waManager.getState();
      const currentAct = await dailyLifeService.getCurrentActivity(new Date());
      const resp = `Status: ${state.status} | Phone: +${state.phone || "none"}\nActivity: ${currentAct?.title || "none"}\nBot Enabled: ${(await settingsService.get()).general.botEnabled}`;
      if (env.DRY_RUN) {
        logger.info({ resp }, "[DRY_RUN] Bot status response");
      } else {
        await provider.sendText(chat.jid, resp);
      }
    }
  }
};
