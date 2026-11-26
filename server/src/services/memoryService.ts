import { eq, and, desc, inArray } from "drizzle-orm";
import { DateTime } from "luxon";
import { db } from "../db/client.js";
import { memories, messages, scheduledMessages } from "../db/schema.js";
import { buildMemoryExtractionPrompt, memoryExtractionOutputSchema, MemoryExtractionOutput } from "../prompts/memoryExtraction.js";
import { ai } from "../ai/index.js";
import { settingsService } from "../settings/settingsService.js";
import { getBoss, QUEUES } from "../queue/boss.js";
import { isQuietHours, getNextQuietEnd } from "./quietHours.js";
import { eventLog } from "./eventLog.js";
import { logger } from "../logger.js";
import { env } from "../env.js";

export const memoryService = {
  async extractMemories(chatId: string): Promise<void> {
    const settings = await settingsService.get();
    const tz = settings.general.timezone;
    const now = DateTime.now().setZone(tz);

    // 1. Fetch unprocessed messages for memory
    const unprocessed = await db
      .select()
      .from(messages)
      .where(and(eq(messages.chatId, chatId), eq(messages.memoryProcessed, false)))
      .orderBy(messages.createdAt)
      .limit(80);

    if (unprocessed.length === 0) {
      logger.debug("No unprocessed messages for memory extraction");
      return;
    }

    // 2. Fetch existing active memories
    const activeMemories = await db
      .select({
        id: memories.id,
        category: memories.category,
        content: memories.content,
        importance: memories.importance
      })
      .from(memories)
      .where(eq(memories.status, "active"))
      .orderBy(desc(memories.importance));

    const promptMessages = unprocessed.map((m) => ({
      direction: m.direction as "in" | "out",
      body: m.body,
      timestamp: DateTime.fromJSDate(m.createdAt).setZone(tz).toISO()!
    }));

    const { system, messages: extractionMsgs } = buildMemoryExtractionPrompt({
      timezone: tz,
      referenceNow: now.toISO()!,
      activeMemories,
      recentMessages: promptMessages
    });

    let output: MemoryExtractionOutput;
    try {
      output = await ai.generateJson({
        system,
        messages: extractionMsgs,
        schema: memoryExtractionOutputSchema,
        temperature: 0.2,
        model: "cheap"
      });
    } catch (err: any) {
      logger.error({ err }, "Memory extraction LLM call failed");
      await eventLog.record("error", "memory.extraction_failed", `Memory extraction error: ${err?.message}`);
      return;
    }

    const unprocessedIds = unprocessed.map((m) => m.id);

    // 3. Apply updates in a transaction
    await db.transaction(async (tx) => {
      // Archive invalidated memories
      if (output.archive && output.archive.length > 0) {
        await tx
          .update(memories)
          .set({ status: "archived", updatedAt: new Date() })
          .where(inArray(memories.id, output.archive));
      }

      // Update existing memories
      if (output.update && output.update.length > 0) {
        for (const u of output.update) {
          await tx
            .update(memories)
            .set({
              content: u.content,
              importance: u.importance,
              updatedAt: new Date()
            })
            .where(eq(memories.id, u.id));
        }
      }

      // Insert new memories
      if (output.new && output.new.length > 0) {
        for (const n of output.new) {
          // Sensitive filter check
          const lower = n.content.toLowerCase();
          if (
            lower.includes("password") ||
            lower.includes("otp") ||
            lower.includes("cvv") ||
            lower.includes("credit card")
          ) {
            continue;
          }

          let eventAt: Date | null = null;
          if (n.event_at) {
            const parsedDt = DateTime.fromISO(n.event_at, { zone: tz });
            if (parsedDt.isValid) {
              eventAt = parsedDt.toJSDate();
            }
          }

          await tx.insert(memories).values({
            category: n.category,
            content: n.content,
            importance: n.importance,
            eventAt,
            status: "active",
            sourceMessageIds: unprocessedIds,
            createdAt: new Date(),
            updatedAt: new Date()
          });
        }
      }

      // Schedule followups
      if (output.followups && output.followups.length > 0) {
        const boss = getBoss();
        for (const f of output.followups) {
          let dueDt = DateTime.fromISO(f.due_at, { zone: tz });
          if (!dueDt.isValid) {
            dueDt = now.plus({ hours: 12 });
          }

          // Add jitter of ±20 min
          const jitterMins = Math.floor(Math.random() * 41) - 20;
          dueDt = dueDt.plus({ minutes: jitterMins });

          // If falls in quiet hours, shift to quiet hours end + jitter
          let dueJs = dueDt.toJSDate();
          if (isQuietHours(dueJs, settings.quietHours, tz)) {
            const nextEnd = getNextQuietEnd(dueJs, settings.quietHours, tz);
            const wakeJitter = Math.floor(5 + Math.random() * 30);
            dueJs = new Date(nextEnd.getTime() + wakeJitter * 60_000);
          }

          const jobId = await boss.send(
            QUEUES.SEND_PROACTIVE,
            { kind: "followup", subkind: "memory_followup", intent: f.intent, ref: f.memory_content_ref },
            { startAfter: dueJs }
          );

          await tx.insert(scheduledMessages).values({
            kind: "followup",
            subkind: "memory_followup",
            dueAt: dueJs,
            status: "pending",
            bossJobId: jobId || undefined,
            payload: { intent: f.intent, ref: f.memory_content_ref }
          });
        }
      }

      // Mark messages as memoryProcessed
      await tx
        .update(messages)
        .set({ memoryProcessed: true })
        .where(inArray(messages.id, unprocessedIds));
    });

    logger.info(
      {
        newCount: output.new?.length || 0,
        updateCount: output.update?.length || 0,
        followupCount: output.followups?.length || 0
      },
      "Extracted memories and scheduled follow-ups"
    );
  }
};
