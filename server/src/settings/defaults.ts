import { AppSettings } from "./schema.js";

export const defaultAppSettings: AppSettings = {
  general: {
    timezone: "Asia/Kolkata",
    botEnabled: true
  },
  replies: {
    minDelaySec: 60,
    maxDelaySec: 900,
    activeWindowMin: 10,
    activeMinDelaySec: 15,
    activeMaxDelaySec: 180,
    urgentMinDelaySec: 5,
    urgentMaxDelaySec: 40,
    debounceSec: 20,
    quietHoursReply: "defer",
    markSeen: true,
    markSeenDelaySecMin: 5,
    markSeenDelaySecMax: 120,
    typingSimulation: true,
    maxBubbles: 3
  },
  quietHours: {
    enabled: true,
    start: "23:30",
    end: "07:30"
  },
  workingDays: [1, 2, 3, 4, 5],
  activityUpdates: {
    enabled: true,
    minGapMin: 120,
    maxGapMin: 180
  },
  initiations: {
    enabled: true,
    minPerDay: 3,
    maxPerDay: 5
  },
  proactive: {
    maxPerDay: 8,
    minGapMin: 60,
    maxUnansweredBeforePause: 2,
    postponeMaxTimes: 2,
    resumeAfterSilenceHours: 24
  },
  dayTypeWeights: {
    weekday: { office: 0.8, wfh: 0.15, leave: 0.05 },
    saturday: { weekend_out: 0.6, weekend_home: 0.4 },
    sunday: { weekend_out: 0.5, weekend_home: 0.5 }
  },
  holidays: [],
  ai: {
    provider: null,
    temperature: 0.9,
    maxOutputTokens: 400,
    historyMessages: 30,
    summaryTriggerMessages: 80
  },
  memory: {
    extractAfterIdleMin: 30,
    maxCoreMemoriesInPrompt: 25,
    upcomingEventDays: 7
  }
};
