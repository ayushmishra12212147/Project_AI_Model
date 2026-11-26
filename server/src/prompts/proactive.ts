import { z } from "zod";
import { PersonaPromptContext, buildPersonaSystemPrompt } from "./persona.js";

export const proactiveOutputSchema = z.object({
  bubbles: z.array(z.string()).min(1).max(3),
  mood: z.string().default("neutral")
});

export type ProactiveOutput = z.infer<typeof proactiveOutputSchema>;

export interface ProactivePromptInput {
  personaCtx: PersonaPromptContext;
  subkind: string;
  linkedActivityDetails?: string;
  askQuestion: boolean;
  lastProactiveMessages: string[];
  recentTopics: string[];
  followupIntent?: string;
}

export function buildProactivePrompt(input: ProactivePromptInput) {
  const baseSystem = buildPersonaSystemPrompt(input.personaCtx);

  const taskInstruction = `
TASK: You're starting the conversation yourself (he hasn't messaged recently).
Purpose: ${input.subkind} ${input.linkedActivityDetails ? `(${input.linkedActivityDetails})` : ""}.
Write 1–2 short bubbles. ${
    input.askQuestion
      ? "You may ask him something."
      : "Do NOT ask a question; just share or express something."
  }
Don't repeat any of these recent messages or topics: ${
    input.lastProactiveMessages.length > 0
      ? input.lastProactiveMessages.join(" | ")
      : "none"
  }.
Recent chat topics: ${input.recentTopics.length > 0 ? input.recentTopics.join(", ") : "none"}.
${input.followupIntent ? `Follow-up memory intent: ${input.followupIntent}` : ""}

OUTPUT: JSON only: {"bubbles": ["..."], "mood": "one or two words"}`;

  return {
    system: `${baseSystem}\n\n${taskInstruction}`,
    messages: [
      {
        role: "user" as const,
        content: "Generate your proactive message now in JSON format."
      }
    ]
  };
}
