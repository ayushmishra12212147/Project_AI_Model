import { z } from "zod";

export const activityKinds = [
  "sleep",
  "wake",
  "getting_ready",
  "commute",
  "work",
  "meeting",
  "lunch",
  "break",
  "home",
  "friends",
  "shopping",
  "cafe",
  "movie",
  "dinner",
  "entertainment",
  "chores",
  "other"
] as const;

export const dailyPlanOutputSchema = z.object({
  mood: z.string(),
  summary: z.string(),
  activities: z
    .array(
      z.object({
        start: z.string().regex(/^\d{2}:\d{2}$/),
        end: z.string().regex(/^\d{2}:\d{2}$/),
        kind: z.enum(activityKinds),
        title: z.string(),
        details: z.string(),
        location: z.string(),
        people: z.array(z.string()),
        announce: z.boolean()
      })
    )
    .min(8)
    .max(16),
  storyline_updates: z
    .array(
      z.object({
        text: z.string(),
        action: z.enum(["start", "resolve"]),
        resolves_on: z.string().nullable().optional()
      })
    )
    .default([])
});

export type DailyPlanOutput = {
  mood: string;
  summary: string;
  activities: Array<{
    start: string;
    end: string;
    kind: (typeof activityKinds)[number];
    title: string;
    details: string;
    location: string;
    people: string[];
    announce: boolean;
  }>;
  storyline_updates: Array<{
    text: string;
    action: "start" | "resolve";
    resolves_on?: string | null;
  }>;
};

export interface DailyPlanPromptInput {
  persona: {
    name: string;
    occupation: string;
    city: string;
    employerFictional: string;
    cast: Array<{ name: string; role: string }>;
  };
  date: string;
  weekday: string;
  dayType: string;
  yesterdaySummary?: string;
  yesterdayMood?: string;
  activeStorylines: string[];
  quietHoursStart: string;
}

export function buildDailyPlanPrompt(input: DailyPlanPromptInput) {
  const castNames = input.persona.cast.map((c) => c.name).join(", ");
  const storylinesStr =
    input.activeStorylines.length > 0 ? input.activeStorylines.join("; ") : "None";

  const system = `You are the daily routine simulator for ${input.persona.name}, a ${input.persona.occupation} in ${input.persona.city} at ${input.persona.employerFictional}.
Generate a realistic, detailed day schedule in Indian urban context for ${input.date} (${input.weekday}), day type: "${input.dayType}".

RULES:
1. Activities must be chronologically sorted, non-overlapping, and continuous.
2. 8 to 16 activities covering 24 hours.
3. First activity starts <= 08:30 (wake/morning) unless a leave/weekend day.
4. Last activity is "sleep" starting near quiet hours (${input.quietHoursStart}).
5. Only use known cast members for people: [${castNames}].
6. Mark 3 to 6 activities with "announce": true (events she might naturally mention to her boyfriend).
7. Incorporate continuity with yesterday (${input.yesterdaySummary || "normal day"}, mood: ${input.yesterdayMood || "good"}) and active storylines: [${storylinesStr}].
8. Include 1 small realistic unexpected detail (traffic jam, chai break, funny meeting, sudden deadline, treat from colleague).

OUTPUT JSON:
{
  "mood": "happy / stressed / excited / tired etc",
  "summary": "2 sentences describing her day",
  "activities": [
    {
      "start": "07:30",
      "end": "08:15",
      "kind": "wake",
      "title": "Waking up & chai",
      "details": "...",
      "location": "Home, Pune",
      "people": [],
      "announce": false
    }
  ],
  "storyline_updates": []
}`;

  return {
    system,
    messages: [
      {
        role: "user" as const,
        content: `Generate the daily plan for ${input.date} (${input.dayType}) now in JSON.`
      }
    ]
  };
}
