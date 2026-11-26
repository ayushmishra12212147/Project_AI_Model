import { AppSettings } from "../settings/schema.js";

export interface ReplyDelayInput {
  isUrgent: boolean;
  inQuietHours: boolean;
  quietHoursEndDiffSec?: number; // seconds until quiet hours end
  isActiveConversation: boolean;
  currentActivityKind?: string;
  settings: AppSettings;
  delayScale?: number;
  rng?: () => number; // for deterministic test injection
}

export function computeReplyDelay(input: ReplyDelayInput): number {
  const rng = input.rng ?? Math.random;
  const delayScale = input.delayScale ?? 1;
  const { replies } = input.settings;

  // 1. Urgent
  if (input.isUrgent) {
    const raw = replies.urgentMinDelaySec + rng() * (replies.urgentMaxDelaySec - replies.urgentMinDelaySec);
    return Math.max(3, Math.round(raw * delayScale));
  }

  // 2. Quiet hours
  if (input.inQuietHours && input.quietHoursEndDiffSec !== undefined) {
    // defer: delay until quiet hours end + random 5 to 40 min
    const wakeJitterSec = 300 + rng() * 2100; // 5 to 40 mins
    const totalSec = input.quietHoursEndDiffSec + wakeJitterSec;
    return Math.max(3, Math.round(totalSec * delayScale));
  }

  let delaySec: number;

  // 3. Active conversation
  if (input.isActiveConversation) {
    delaySec = replies.activeMinDelaySec + rng() * (replies.activeMaxDelaySec - replies.activeMinDelaySec);
  } else {
    // 4. Log-uniform between minDelaySec and maxDelaySec: min * (max / min)^U
    const u = rng();
    const ratio = replies.maxDelaySec / replies.minDelaySec;
    delaySec = replies.minDelaySec * Math.pow(ratio, u);
  }

  // 5. Busy factor
  if (input.currentActivityKind === "work" || input.currentActivityKind === "meeting") {
    delaySec *= 1.25;
  }

  const scaled = delaySec * delayScale;
  return Math.max(3, Math.round(scaled));
}
