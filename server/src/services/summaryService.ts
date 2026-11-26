import { eq, count, desc, and } from "drizzle-orm";
import { db } from "../db/client.js";
import { messages, conversationSummaries } from "../db/schema.js";
import { ai } from "../ai/index.js";
import { settingsService } from "../settings/settingsService.js";
import { logger } from "../logger.js";

export const summaryService = {
  async maybeSummarizeConversation(chatId: string): Promise<void> {
    const settings = await settingsService.get();
    const threshold = settings.ai.summaryTriggerMessages;

    // Count messages since last summary
    const [latestSummary] = await db
      .select()
      .from(conversationSummaries)
      .where(eq(conversationSummaries.chatId, chatId))
      .orderBy(desc(conversationSummaries.createdAt))
      .limit(1);

    const allMessages = await db
      .select()
      .from(messages)
      .where(and(eq(messages.chatId, chatId), eq(messages.processed, true)))
      .orderBy(messages.createdAt);

    if (allMessages.length < threshold) {
      return;
    }

    // Keep last 30 raw messages, summarize older ones
    const toSummarize = allMessages.slice(0, allMessages.length - 30);
    if (toSummarize.length < 20) {
      return;
    }

    const transcript = toSummarize
      .map((m) => `${m.direction === "in" ? "Owner" : "Ananya"}: ${m.body}`)
      .join("\n");

    const previousSummaryText = latestSummary ? `Previous Summary:\n${latestSummary.summary}\n\n` : "";

    const system = `You are a conversation summarizer for Ananya and her boyfriend.
Produce a concise 3-4 paragraph recap preserving relationship milestones, shared jokes, personal revelations, and ongoing storylines. Keep it in English.`;

    const userPrompt = `${previousSummaryText}Conversation chunk to summarize:\n${transcript}\n\nSummarize the conversation:`;

    try {
      const summary = await ai.generateText({
        system,
        messages: [{ role: "user", content: userPrompt }],
        model: "cheap",
        temperature: 0.3
      });

      const lastMsg = toSummarize[toSummarize.length - 1];
      await db.insert(conversationSummaries).values({
        chatId,
        throughMessageId: lastMsg.id,
        summary: summary.trim(),
        createdAt: new Date()
      });

      logger.info({ throughMessageId: lastMsg.id }, "Generated conversation summary");
    } catch (err: any) {
      logger.error({ err }, "Failed to generate conversation summary");
    }
  }
};
