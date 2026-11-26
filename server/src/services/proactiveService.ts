import { eq, and, desc, gte, lte } from "drizzle-orm";
import { DateTime } from "luxon";
import { db } from "../db/client.js";
import { chats, messages, scheduledMessages, activities } from "../db/schema.js";
import { settingsService } from "../settings/settingsService.js";
import { shouldSend } from "./guards.js";
import { contextBuilder } from "./contextBuilder.js";
import { buildProactivePrompt, proactiveOutputSchema } from "../prompts/proactive.js";
import { ai } from "../ai/index.js";
import { waManager } from "../whatsapp/waManager.js";
import { simulateTyping } from "../whatsapp/typingSimulator.js";
import { getBoss, QUEUES } from "../queue/boss.js";
import { eventLog } from "./eventLog.js";
import { logger } from "../logger.js";
import { env } from "../env.js";

export const proactiveService = {
  async processProactiveJob(scheduledId: string): Promise<void> {
    const [row] = await db.select().from(scheduledMessages).where(eq(scheduledMessages.id, scheduledId));
    if (!row || row.status !== "pending") {
      return;
    }

    const settings = await settingsService.get();
    const tz = settings.general.timezone;
    const now = new Date();
    const provider = waManager.getProvider();
    const waState = waManager.getState();

    // Fetch primary chat
    const [chat] = await db.select().from(chats).limit(1);
    if (!chat) {
      logger.warn("No active chat found for proactive delivery");
      return;
    }

    // Today's proactive count
    const startOfDay = DateTime.now().setZone(tz).startOf("day").toJSDate();
    const endOfDay = DateTime.now().setZone(tz).endOf("day").toJSDate();

    const proactiveSentToday = await db
      .select()
      .from(scheduledMessages)
      .where(
        and(
          eq(scheduledMessages.status, "sent"),
          gte(scheduledMessages.dueAt, startOfDay),
          lte(scheduledMessages.dueAt, endOfDay)
        )
      );

    const lastMessageAt = chat.lastOutboundAt && chat.lastInboundAt
      ? new Date(Math.max(chat.lastOutboundAt.getTime(), chat.lastInboundAt.getTime()))
      : chat.lastOutboundAt || chat.lastInboundAt || undefined;

    const guardDecision = shouldSend({
      now,
      dueAt: row.dueAt,
      kind: row.kind as any,
      botEnabled: settings.general.botEnabled,
      chatPaused: chat.paused,
      waStatus: waState.status,
      settings,
      lastMessageAt,
      lastProactiveAt: chat.lastProactiveAt || undefined,
      unansweredProactiveCount: chat.unansweredProactiveCount,
      proactiveSentTodayCount: proactiveSentToday.length,
      postponeCount: row.postponeCount,
      lastSilenceInboundHours: chat.lastInboundAt ? (now.getTime() - chat.lastInboundAt.getTime()) / (3600_000) : undefined
    });

    if (guardDecision.action === "skip") {
      await db
        .update(scheduledMessages)
        .set({ status: "skipped", skipReason: guardDecision.reason, updatedAt: new Date() })
        .where(eq(scheduledMessages.id, row.id));
      await eventLog.record("info", "guard.skip", `Proactive message skipped: ${guardDecision.reason}`);
      return;
    }

    if (guardDecision.action === "postpone") {
      const postponeMins = guardDecision.postponeMinutes || 15;
      const newDueAt = new Date(now.getTime() + postponeMins * 60_000);

      const boss = getBoss();
      const newJobId = await boss.send(
        QUEUES.SEND_PROACTIVE,
        { scheduledId: row.id },
        { startAfter: newDueAt }
      );

      await db
        .update(scheduledMessages)
        .set({
          dueAt: newDueAt,
          postponeCount: row.postponeCount + 1,
          bossJobId: newJobId || undefined,
          skipReason: `Postponed: ${guardDecision.reason}`,
          updatedAt: new Date()
        })
        .where(eq(scheduledMessages.id, row.id));

      await eventLog.record("info", "guard.postpone", `Proactive message postponed by ${postponeMins}m: ${guardDecision.reason}`);
      return;
    }

    // Action == "send" -> Build Context & Generate
    const personaCtx = await contextBuilder.buildPersonaContext(chat.id, settings);

    // Fetch last 6 proactive messages to avoid repetition
    const recentProactiveRows = await db
      .select()
      .from(messages)
      .where(and(eq(messages.chatId, chat.id), eq(messages.kind, "proactive")))
      .orderBy(desc(messages.createdAt))
      .limit(6);

    const lastProactiveMessages = recentProactiveRows.map((m) => m.body.slice(0, 40));

    // Recent topics from last 10 messages
    const recentMessages = await db
      .select()
      .from(messages)
      .where(eq(messages.chatId, chat.id))
      .orderBy(desc(messages.createdAt))
      .limit(10);

    const recentTopics = recentMessages.map((m) => m.body.slice(0, 30));

    // Linked activity if any
    let linkedActivityDetails: string | undefined = undefined;
    if (row.activityId) {
      const [act] = await db.select().from(activities).where(eq(activities.id, row.activityId));
      if (act) {
        linkedActivityDetails = `${act.title} at ${act.location}`;
      }
    }

    const askQuestion = Math.random() < 0.5; // ~50% of the time

    const { system, messages: msgs } = buildProactivePrompt({
      personaCtx,
      subkind: row.subkind || "general_checkin",
      linkedActivityDetails,
      askQuestion,
      lastProactiveMessages,
      recentTopics,
      followupIntent: (row.payload as any)?.intent
    });

    let generatedOutput;
    try {
      generatedOutput = await ai.generateJson({
        system,
        messages: msgs,
        schema: proactiveOutputSchema,
        temperature: 0.9,
        model: "main"
      });
    } catch (err: any) {
      logger.error({ err }, "Proactive message generation failed");
      await eventLog.record("error", "ai.proactive_failed", `Failed to generate proactive message: ${err?.message}`);
      return;
    }

    const bubbles = generatedOutput.bubbles.slice(0, 2);
    const sentMessageIds: string[] = [];

    // Deliver bubbles
    for (let i = 0; i < bubbles.length; i++) {
      const bubble = bubbles[i];

      if (settings.replies.typingSimulation && !env.DRY_RUN) {
        await simulateTyping(() => provider.sendTyping(chat.jid), bubble, env.DELAY_SCALE);
      }

      let waMessageId: string | undefined = undefined;
      let status: "sent" | "failed" | "dry_run" = "sent";

      if (env.DRY_RUN) {
        status = "dry_run";
        logger.info({ bubble, jid: chat.jid }, "[DRY_RUN] Simulated proactive send");
      } else {
        try {
          const res = await provider.sendText(chat.jid, bubble);
          waMessageId = res.waMessageId;
        } catch (err: any) {
          status = "failed";
          await eventLog.record("error", "wa.proactive_send_failed", `Proactive bubble send error: ${err?.message}`);
        }
      }

      const [insertedOut] = await db
        .insert(messages)
        .values({
          chatId: chat.id,
          direction: "out",
          kind: "proactive",
          body: bubble,
          waMessageId,
          status,
          processed: true,
          memoryProcessed: true,
          createdAt: new Date()
        })
        .returning();

      sentMessageIds.push(insertedOut.id);

      if (i < bubbles.length - 1) {
        await new Promise((res) => setTimeout(res, 1200 * env.DELAY_SCALE));
      }
    }

    // Update Chat & Scheduled row
    const sentAt = new Date();
    await db
      .update(chats)
      .set({
        lastOutboundAt: sentAt,
        lastProactiveAt: sentAt,
        unansweredProactiveCount: chat.unansweredProactiveCount + 1,
        updatedAt: sentAt
      })
      .where(eq(chats.id, chat.id));

    await db
      .update(scheduledMessages)
      .set({
        status: "sent",
        sentMessageIds,
        updatedAt: sentAt
      })
      .where(eq(scheduledMessages.id, row.id));

    logger.info({ subkind: row.subkind, bubblesCount: bubbles.length }, "Proactive message delivered");
  }
};
