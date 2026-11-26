import { z } from "zod";
import { PersonaPromptContext, buildPersonaSystemPrompt } from "./persona.js";

export const replyOutputSchema = z.object({
  bubbles: z.array(z.string()).min(1).max(5),
  mood: z.string().default("neutral")
});

export type ReplyOutput = {
  bubbles: string[];
  mood: string;
};

export interface ReplyPromptInput {
  personaCtx: PersonaPromptContext;
  conversationHistory: Array<{ sender: "owner" | "you"; body: string; timestamp: string }>;
  unprocessedMessages: Array<{ body: string; timestamp: string; isMedia?: boolean; mediaType?: string }>;
}

export function buildReplyPrompt(input: ReplyPromptInput) {
  const system = buildPersonaSystemPrompt(input.personaCtx);

  const historyLines = input.conversationHistory
    .map((m) => `[${m.timestamp}] ${m.sender === "owner" ? "owner" : "you"}: ${m.body}`)
    .join("\n");

  const newMessagesLines = input.unprocessedMessages
    .map((m) => {
      if (m.isMedia) {
        return `[${m.timestamp}] owner sent media: [${m.mediaType || "media"}] (cannot be opened by you)`;
      }
      return `[${m.timestamp}] owner: ${m.body}`;
    })
    .join("\n");

  const userPrompt = `RECENT CONVERSATION HISTORY:\n${historyLines || "No recent history."}\n\nNEW UNPROCESSED INCOMING MESSAGE(S) FROM HIM:\n${newMessagesLines}\n\nReply to him now as Ananya in valid JSON: {"bubbles": ["..."], "mood": "..."}`;

  return {
    system,
    messages: [{ role: "user" as const, content: userPrompt }]
  };
}
