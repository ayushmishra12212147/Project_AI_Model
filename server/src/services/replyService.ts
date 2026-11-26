import { eq, and, desc, inArray } from "drizzle-orm";
import { DateTime } from "luxon";
import { db } from "../db/client.js";
import { chats, messages, scheduledMessages } from "../db/schema.js";
import { contextBuilder } from "./contextBuilder.js";
import { buildReplyPrompt, replyOutputSchema, ReplyOutput } from "../prompts/reply.js";
import { ai } from "../ai/index.js";
import { waManager } from "../whatsapp/waManager.js";
import { simulateTyping } from "../whatsapp/typingSimulator.js";
import { settingsService } from "../settings/settingsService.js";
import { eventLog } from "./eventLog.js";
import { logger } from "../logger.js";
import { env } from "../env.js";

// In-process per-chat mutex
const chatLocks = new Map<string, Promise<void>>();

function cleanTextBubble(bubble: string): string {
  let cleaned = bubble.trim();
  // Strip markdown formatting, codeblocks, quotes, bullets
  cleaned = cleaned.replace(/^```[a-z]*\n?/i, "").replace(/\n?```$/i, "");
  cleaned = cleaned.replace(/^["']|["']$/g, "");
  cleaned = cleaned.replace(/^(\*|-|\d+\.)\s+/gm, "");
  cleaned = cleaned.replace(/#+\s+/g, "");
  cleaned = cleaned.replace(/^(as an ai|as an ai model|i am an ai),?\s*/i, "");
  return cleaned.trim();
}

export const replyService = {
  async generateAndSendReply(chatId: string): Promise<void> {
    // Acquire mutex for this chat
    while (chatLocks.has(chatId)) {
      await chatLocks.get(chatId);
    }

    let releaseLock: () => void;
    const lockPromise = new Promise<void>((resolve) => {
      releaseLock = resolve;
    });
    chatLocks.set(chatId, lockPromise);

    try {
      await executeReply(chatId);
    } finally {
      chatLocks.delete(chatId);
      releaseLock!();
    }
  }
};

async function executeReply(chatId: string) {
    const settings = await settingsService.get();
    const tz = settings.general.timezone;
    const provider = waManager.getProvider();
    const waState = waManager.getState();

    // 1. Check WA State
    if (waState.status !== "ready" && env.WA_PROVIDER !== "mock") {
      logger.warn({ status: waState.status }, "WhatsApp client not ready for reply, rescheduling...");
      // Reschedule in 2 min
      return;
    }

    const [chat] = await db.select().from(chats).where(eq(chats.id, chatId));
    if (!chat || chat.paused || !settings.general.botEnabled) {
      logger.info("Chat paused or bot disabled, skipping reply");
      return;
    }

    // 2. Fetch unprocessed inbound messages
    const unprocessed = await db
      .select()
      .from(messages)
      .where(and(eq(messages.chatId, chatId), eq(messages.direction, "in"), eq(messages.processed, false)))
      .orderBy(messages.createdAt);

    if (unprocessed.length === 0) {
      logger.info("No unprocessed messages for reply, marking pending scheduled reply done");
      await db
        .update(scheduledMessages)
        .set({ status: "skipped", skipReason: "no_unprocessed_messages", updatedAt: new Date() })
        .where(and(eq(scheduledMessages.kind, "reply"), eq(scheduledMessages.status, "pending")));
      return;
    }

    // 3. Build Prompt Context
    const personaCtx = await contextBuilder.buildPersonaContext(chatId, settings);

    // Fetch conversation history (last N messages)
    const historyRows = await db
      .select()
      .from(messages)
      .where(and(eq(messages.chatId, chatId), eq(messages.processed, true)))
      .orderBy(desc(messages.createdAt))
      .limit(settings.ai.historyMessages);

    const historyAsc = historyRows.reverse().map((m) => ({
      sender: (m.direction === "in" ? "owner" : "you") as "owner" | "you",
      body: m.body,
      timestamp: DateTime.fromJSDate(m.createdAt).setZone(tz).toFormat("HH:mm")
    }));

    const unprocessedInputs = unprocessed.map((m) => ({
      body: m.body,
      timestamp: DateTime.fromJSDate(m.createdAt).setZone(tz).toFormat("HH:mm"),
      isMedia: !!(m.meta as any)?.mediaType,
      mediaType: (m.meta as any)?.mediaType
    }));

    const { system, messages: promptMessages } = buildReplyPrompt({
      personaCtx,
      conversationHistory: historyAsc,
      unprocessedMessages: unprocessedInputs
    });

    // 4. Generate AI Reply
    let replyOutput: ReplyOutput;
    try {
      replyOutput = await ai.generateJson({
        system,
        messages: promptMessages,
        schema: replyOutputSchema,
        temperature: settings.ai.temperature,
        maxTokens: settings.ai.maxOutputTokens,
        model: "main"
      });
    } catch (err: any) {
      await eventLog.record("error", "ai.reply_generation_failed", `AI reply generation error: ${err?.message}`);
      // Reschedule or abort gracefully
      throw err;
    }

    // Clean bubbles
    let bubbles = replyOutput.bubbles
      .map(cleanTextBubble)
      .filter(Boolean)
      .slice(0, settings.replies.maxBubbles);

    if (bubbles.length === 0) {
      bubbles = ["❤️"];
    }

    // Avoid opener repeat: check if first bubble matches recent openers
    if (personaCtx.recentOpeners.length > 0) {
      const firstBubble = bubbles[0].toLowerCase();
      const isRepeated = personaCtx.recentOpeners.some(
        (op) => firstBubble.startsWith(op.toLowerCase()) || op.toLowerCase().startsWith(firstBubble)
      );
      if (isRepeated && bubbles.length > 1) {
        bubbles.shift();
      }
    }

    // 5. Sending Pipeline
    const sentMessageIds: string[] = [];

    // Mark seen if not yet marked
    if (settings.replies.markSeen && !env.DRY_RUN) {
      await provider.markSeen(chat.jid).catch(() => {});
    }

    for (let i = 0; i < bubbles.length; i++) {
      const bubble = bubbles[i];

      // Simulate typing
      if (settings.replies.typingSimulation && !env.DRY_RUN) {
        await simulateTyping(() => provider.sendTyping(chat.jid), bubble, env.DELAY_SCALE);
      }

      let waMessageId: string | undefined = undefined;
      let status: "sent" | "failed" | "dry_run" = "sent";

      if (env.DRY_RUN) {
        status = "dry_run";
        logger.info({ bubble, jid: chat.jid }, "[DRY_RUN] Simulated WhatsApp outgoing message");
      } else {
        // Send with retries (2s, 10s, 30s)
        const delays = [2000, 10000, 30000];
        let sentOk = false;
        for (let attempt = 0; attempt <= 3; attempt++) {
          try {
            const res = await provider.sendText(chat.jid, bubble);
            waMessageId = res.waMessageId;
            sentOk = true;
            break;
          } catch (err: any) {
            if (attempt < 3) {
              await new Promise((res) => setTimeout(res, delays[attempt]));
            } else {
              status = "failed";
              await eventLog.record("error", "wa.send_failed", `Failed to send text bubble: ${err?.message}`);
            }
          }
        }
      }

      // Record outbound message in DB
      const [insertedOut] = await db
        .insert(messages)
        .values({
          chatId: chat.id,
          direction: "out",
          kind: "reply",
          body: bubble,
          waMessageId,
          status,
          processed: true,
          memoryProcessed: true,
          createdAt: new Date()
        })
        .returning();

      sentMessageIds.push(insertedOut.id);

      // Pause between bubbles (0.6..2.5s)
      if (i < bubbles.length - 1) {
        const pauseMs = (600 + Math.random() * 1900) * env.DELAY_SCALE;
        await new Promise((res) => setTimeout(res, pauseMs));
      }
    }

    // 6. Update Chat State & Unprocessed Inbound Messages
    const now = new Date();
    await db
      .update(chats)
      .set({
        lastOutboundAt: now,
        updatedAt: now
      })
      .where(eq(chats.id, chat.id));

    const inboundIds = unprocessed.map((m) => m.id);
    await db
      .update(messages)
      .set({ processed: true })
      .where(inArray(messages.id, inboundIds));

    // Update scheduled messages
    await db
      .update(scheduledMessages)
      .set({
        status: "sent",
        sentMessageIds,
        updatedAt: now
      })
      .where(and(eq(scheduledMessages.kind, "reply"), eq(scheduledMessages.status, "pending")));

    logger.info({ sentCount: bubbles.length }, "Reply successfully generated and delivered");
}
