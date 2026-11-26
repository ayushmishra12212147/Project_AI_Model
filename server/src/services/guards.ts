import { AppSettings } from "../settings/schema.js";
import { isQuietHours } from "./quietHours.js";

export interface GuardInput {
  now: Date;
  dueAt: Date;
  kind: "activity" | "initiation" | "followup";
  botEnabled: boolean;
  chatPaused: boolean;
  waStatus: string;
  settings: AppSettings;
  lastMessageAt?: Date; // any message either direction
  lastProactiveAt?: Date;
  unansweredProactiveCount: number;
  proactiveSentTodayCount: number;
  postponeCount: number;
  lastSilenceInboundHours?: number; // hours since owner's last inbound
  hadSilenceStreakMessage?: boolean;
}

export type GuardDecision =
  | { action: "send"; reason: string }
  | { action: "postpone"; reason: string; postponeMinutes: number }
  | { action: "skip"; reason: string };

export function shouldSend(input: GuardInput): GuardDecision {
  const { settings, now, dueAt } = input;

  // 1. Bot disabled or chat paused
  if (!input.botEnabled || input.chatPaused) {
    return { action: "skip", reason: "paused" };
  }

  // 2. WhatsApp state != 'ready'
  if (input.waStatus !== "ready") {
    return { action: "postpone", reason: "wa_not_ready", postponeMinutes: 5 };
  }

  // 3. Quiet hours check
  if (isQuietHours(now, settings.quietHours, settings.general.timezone)) {
    if (input.kind === "followup") {
      return { action: "postpone", reason: "quiet_hours_followup", postponeMinutes: 60 };
    }
    return { action: "skip", reason: "quiet_hours" };
  }

  // 4. Active conversation: any message in last 15 min
  if (input.lastMessageAt) {
    const elapsedMinutes = (now.getTime() - input.lastMessageAt.getTime()) / 60_000;
    if (elapsedMinutes < 15) {
      if (input.kind === "followup" || input.postponeCount < settings.proactive.postponeMaxTimes) {
        return { action: "postpone", reason: "active_conversation", postponeMinutes: 20 };
      }
      return { action: "skip", reason: "active_conversation" };
    }
  }

  // 5. Unanswered proactive streak
  if (input.unansweredProactiveCount >= settings.proactive.maxUnansweredBeforePause) {
    // Special exception: owner silent >= resumeAfterSilenceHours and no check-in message sent yet
    if (
      input.lastSilenceInboundHours !== undefined &&
      input.lastSilenceInboundHours >= settings.proactive.resumeAfterSilenceHours &&
      !input.hadSilenceStreakMessage
    ) {
      // allow this single check-in message
    } else {
      return { action: "skip", reason: "no_reply_streak" };
    }
  }

  // 6. Proactive count today >= maxPerDay
  if (input.proactiveSentTodayCount >= settings.proactive.maxPerDay) {
    return { action: "skip", reason: "daily_cap" };
  }

  // 7. Time since last proactive < minGapMin
  if (input.lastProactiveAt) {
    const elapsedMinutes = (now.getTime() - input.lastProactiveAt.getTime()) / 60_000;
    if (elapsedMinutes < settings.proactive.minGapMin) {
      const wait = Math.max(5, Math.ceil(settings.proactive.minGapMin - elapsedMinutes));
      return { action: "postpone", reason: "proactive_gap", postponeMinutes: wait };
    }
  }

  // 8. Stale activity updates: now - dueAt > 3 hours
  if (input.kind === "activity") {
    const staleHours = (now.getTime() - dueAt.getTime()) / (1000 * 60 * 60);
    if (staleHours > 3) {
      return { action: "skip", reason: "stale" };
    }
  }

  // 9. All guards passed
  return { action: "send", reason: "ok" };
}
