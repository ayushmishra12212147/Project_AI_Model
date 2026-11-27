import { z } from "zod";

export const appSettingsSchema = z.object({
  general: z.object({
    timezone: z.string().default("Asia/Kolkata"),
    botEnabled: z.boolean().default(true)
  }),
  replies: z.object({
    minDelaySec: z.number().min(5).default(60),
    maxDelaySec: z.number().max(3600).default(900),
    activeWindowMin: z.number().default(10),
    activeMinDelaySec: z.number().default(15),
    activeMaxDelaySec: z.number().default(180),
    urgentMinDelaySec: z.number().default(5),
    urgentMaxDelaySec: z.number().default(40),
    debounceSec: z.number().default(20),
    quietHoursReply: z.enum(["defer", "urgent_only"]).default("defer"),
    markSeen: z.boolean().default(true),
    markSeenDelaySecMin: z.number().default(5),
    markSeenDelaySecMax: z.number().default(120),
    typingSimulation: z.boolean().default(true),
    maxBubbles: z.number().min(1).max(5).default(3)
  }),
  quietHours: z.object({
    enabled: z.boolean().default(true),
    start: z.string().regex(/^\d{2}:\d{2}$/).default("23:30"),
    end: z.string().regex(/^\d{2}:\d{2}$/).default("07:30")
  }),
  workingDays: z.array(z.number().min(1).max(7)).default([1, 2, 3, 4, 5]),
  activityUpdates: z.object({
    enabled: z.boolean().default(true),
    minGapMin: z.number().default(120),
    maxGapMin: z.number().default(180)
  }),
  initiations: z.object({
    enabled: z.boolean().default(true),
    minPerDay: z.number().min(0).default(3),
    maxPerDay: z.number().max(10).default(5)
  }),
  proactive: z.object({
    maxPerDay: z.number().default(8),
    minGapMin: z.number().default(60),
    maxUnansweredBeforePause: z.number().default(2),
    postponeMaxTimes: z.number().default(2),
    resumeAfterSilenceHours: z.number().default(24)
  }),
  dayTypeWeights: z.object({
    weekday: z.object({
      office: z.number().default(0.8),
      wfh: z.number().default(0.15),
      leave: z.number().default(0.05)
    }),
    saturday: z.object({
      weekend_out: z.number().default(0.6),
      weekend_home: z.number().default(0.4)
    }),
    sunday: z.object({
      weekend_out: z.number().default(0.5),
      weekend_home: z.number().default(0.5)
    })
  }),
  holidays: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).default([]),
  ai: z.object({
    provider: z.enum(["openai", "gemini", "anthropic"]).nullable().default(null),
    temperature: z.number().min(0).max(2).default(0.9),
    maxOutputTokens: z.number().default(400),
    historyMessages: z.number().default(30),
    summaryTriggerMessages: z.number().default(80)
  }),
  memory: z.object({
    extractAfterIdleMin: z.number().default(30),
    maxCoreMemoriesInPrompt: z.number().default(25),
    upcomingEventDays: z.number().default(7)
  })
});

export type AppSettings = z.infer<typeof appSettingsSchema>;
