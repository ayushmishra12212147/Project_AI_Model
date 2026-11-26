import { describe, it, expect } from "vitest";
import { classifyUrgency } from "../services/urgency.js";
import { isQuietHours, getNextQuietEnd } from "../services/quietHours.js";
import { computeReplyDelay } from "../services/delayPolicy.js";
import { shouldSend } from "../services/guards.js";
import { defaultAppSettings } from "../settings/defaults.js";
import { DateTime } from "luxon";

describe("urgency classification", () => {
  it("detects urgent keywords", () => {
    const res1 = classifyUrgency([{ body: "jaldi reply karo please", timestamp: new Date() }]);
    expect(res1).toBe("urgent");

    const res2 = classifyUrgency([{ body: "Emergency! Call me", timestamp: new Date() }]);
    expect(res2).toBe("urgent");

    const res3 = classifyUrgency([{ body: "kaisa hai sab?", timestamp: new Date() }]);
    expect(res3).toBe("normal");
  });

  it("detects trailing double question marks ??", () => {
    const res = classifyUrgency([{ body: "kahan ho tum??", timestamp: new Date() }]);
    expect(res).toBe("urgent");
  });

  it("detects burst of 3 messages within 60s with punctuation", () => {
    const now = Date.now();
    const burst = [
      { body: "hello?", timestamp: new Date(now) },
      { body: "are you there?", timestamp: new Date(now + 10_000) },
      { body: "listen!!", timestamp: new Date(now + 25_000) }
    ];
    expect(classifyUrgency(burst)).toBe("urgent");
  });
});

describe("quiet hours policy", () => {
  const cfg = { start: "23:30", end: "07:30" };
  const tz = "Asia/Kolkata";

  it("handles times crossing midnight", () => {
    // 02:00 AM IST is in quiet hours
    const night = DateTime.fromISO("2026-11-27T02:00:00", { zone: tz }).toJSDate();
    expect(isQuietHours(night, cfg, tz)).toBe(true);

    // 23:45 PM IST is in quiet hours
    const lateNight = DateTime.fromISO("2026-11-26T23:45:00", { zone: tz }).toJSDate();
    expect(isQuietHours(lateNight, cfg, tz)).toBe(true);

    // 14:00 PM IST is NOT in quiet hours
    const afternoon = DateTime.fromISO("2026-11-27T14:00:00", { zone: tz }).toJSDate();
    expect(isQuietHours(afternoon, cfg, tz)).toBe(false);
  });

  it("calculates next quiet end correctly", () => {
    const night = DateTime.fromISO("2026-11-27T02:00:00", { zone: tz }).toJSDate();
    const nextEnd = getNextQuietEnd(night, cfg, tz);
    const endDt = DateTime.fromJSDate(nextEnd).setZone(tz);
    expect(endDt.hour).toBe(7);
    expect(endDt.minute).toBe(30);
  });
});

describe("delay policy computation", () => {
  it("computes urgent reply within range", () => {
    const delay = computeReplyDelay({
      isUrgent: true,
      inQuietHours: false,
      isActiveConversation: false,
      settings: defaultAppSettings,
      rng: () => 0.5
    });
    // urgent is 5..40, with rng 0.5 -> ~22.5
    expect(delay).toBeGreaterThanOrEqual(5);
    expect(delay).toBeLessThanOrEqual(40);
  });

  it("applies active conversation range", () => {
    const delay = computeReplyDelay({
      isUrgent: false,
      inQuietHours: false,
      isActiveConversation: true,
      settings: defaultAppSettings,
      rng: () => 0
    });
    // active is 15..180 -> at rng=0 gives 15
    expect(delay).toBe(15);
  });

  it("applies log-uniform for normal conversation", () => {
    const delay = computeReplyDelay({
      isUrgent: false,
      inQuietHours: false,
      isActiveConversation: false,
      settings: defaultAppSettings,
      rng: () => 0
    });
    // at rng=0, minDelaySec = 60
    expect(delay).toBe(60);
  });

  it("scales with delayScale", () => {
    const delay = computeReplyDelay({
      isUrgent: false,
      inQuietHours: false,
      isActiveConversation: false,
      settings: defaultAppSettings,
      delayScale: 0.1,
      rng: () => 0
    });
    // 60 * 0.1 = 6
    expect(delay).toBe(6);
  });
});

describe("guard decisions", () => {
  const baseInput = {
    now: new Date("2026-11-27T14:00:00Z"),
    dueAt: new Date("2026-11-27T14:00:00Z"),
    kind: "initiation" as const,
    botEnabled: true,
    chatPaused: false,
    waStatus: "ready",
    settings: defaultAppSettings,
    unansweredProactiveCount: 0,
    proactiveSentTodayCount: 1,
    postponeCount: 0
  };

  it("skips if bot is disabled", () => {
    const res = shouldSend({ ...baseInput, botEnabled: false });
    expect(res.action).toBe("skip");
    expect(res.reason).toBe("paused");
  });

  it("postpones if WhatsApp is not ready", () => {
    const res = shouldSend({ ...baseInput, waStatus: "disconnected" });
    expect(res.action).toBe("postpone");
  });

  it("skips if unanswered streak limit reached", () => {
    const res = shouldSend({ ...baseInput, unansweredProactiveCount: 2 });
    expect(res.action).toBe("skip");
    expect(res.reason).toBe("no_reply_streak");
  });

  it("skips if daily cap reached", () => {
    const res = shouldSend({ ...baseInput, proactiveSentTodayCount: 8 });
    expect(res.action).toBe("skip");
    expect(res.reason).toBe("daily_cap");
  });

  it("passes when all conditions are satisfied", () => {
    const res = shouldSend(baseInput);
    expect(res.action).toBe("send");
  });
});
