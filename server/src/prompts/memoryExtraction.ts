import { z } from "zod";

export const memoryCategories = [
  "personal",
  "preference",
  "work",
  "event",
  "conversation",
  "relationship",
  "inside_joke"
] as const;

export const memoryExtractionOutputSchema = z.object({
  new: z
    .array(
      z.object({
        category: z.enum(memoryCategories),
        content: z.string(),
        importance: z.number().min(1).max(5),
        event_at: z.string().nullable().optional() // ISO string
      })
    )
    .default([]),
  update: z
    .array(
      z.object({
        id: z.string(),
        content: z.string(),
        importance: z.number().min(1).max(5)
      })
    )
    .default([]),
  archive: z.array(z.string()).default([]),
  followups: z
    .array(
      z.object({
        intent: z.string(),
        due_at: z.string(), // ISO string with offset
        memory_content_ref: z.string()
      })
    )
    .default([])
});

export type MemoryExtractionOutput = {
  new: Array<{
    category: (typeof memoryCategories)[number];
    content: string;
    importance: number;
    event_at?: string | null;
  }>;
  update: Array<{
    id: string;
    content: string;
    importance: number;
  }>;
  archive: string[];
  followups: Array<{
    intent: string;
    due_at: string;
    memory_content_ref: string;
  }>;
};

export interface MemoryExtractionInput {
  timezone: string;
  referenceNow: string; // ISO string
  activeMemories: Array<{ id: string; category: string; content: string; importance: number }>;
  recentMessages: Array<{ direction: "in" | "out"; body: string; timestamp: string }>;
}

export function buildMemoryExtractionPrompt(input: MemoryExtractionInput) {
  const activeMemoriesStr =
    input.activeMemories.length > 0
      ? input.activeMemories.map((m) => `[${m.id}] (${m.category}, imp:${m.importance}): ${m.content}`).join("\n")
      : "None.";

  const messagesStr = input.recentMessages
    .map((m) => `[${m.timestamp}] ${m.direction === "in" ? "owner" : "ananya"}: ${m.body}`)
    .join("\n");

  const system = `You are the memory extraction engine for an AI companion.
Analyze recent conversation messages between the owner and Ananya. Extract durable memories about the owner and schedule natural follow-ups.

REFERENCE TIME: ${input.referenceNow} (Timezone: ${input.timezone})

EXISTING ACTIVE MEMORIES:
${activeMemoriesStr}

RULES:
1. Store durable or time-relevant facts about the owner (work, preferences, habits, health, friends/family, plans).
2. Importance scale: 5 = identity/critical (health, serious relationship, exams/jobs), 4 = important upcoming events (assessment, trip, doctor), 3 = preferences/lifestyle, 2 = trivia, 1 = fleeting detail.
3. NEVER store sensitive credentials: no passwords, OTPs, credit cards, bank accounts, or security codes.
4. Resolve relative dates like "kal", "tomorrow", "next Monday", "aaj sham" into concrete ISO timestamps with timezone ${input.timezone}.
5. Merge or update existing memories if the user gave new info or corrections.
6. Create follow-ups ONLY for events the owner would plausibly want Ananya to ask about (e.g. "kaisa gaya assessment?", "reached home safely?"). Set realistic due_at timestamps after the event occurs.

OUTPUT FORMAT (JSON):
{
  "new": [
    {
      "category": "event",
      "content": "Owner has an important assessment on 2026-12-01",
      "importance": 4,
      "event_at": "2026-12-01T10:00:00+05:30"
    }
  ],
  "update": [],
  "archive": ["existing_id_if_invalidated"],
  "followups": [
    {
      "intent": "ask how the assessment went",
      "due_at": "2026-12-01T18:00:00+05:30",
      "memory_content_ref": "assessment"
    }
  ]
}`;

  return {
    system,
    messages: [
      {
        role: "user" as const,
        content: `RECENT MESSAGES TO ANALYZE:\n${messagesStr}\n\nExtract memories and followups now in JSON.`
      }
    ]
  };
}
