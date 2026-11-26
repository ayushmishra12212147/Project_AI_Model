import { describe, it, expect } from "vitest";
import { dailyLifeService } from "../services/dailyLifeService.js";
import { defaultAppSettings } from "../settings/defaults.js";

describe("daily life plan engine", () => {
  it("recognizes configured holidays", () => {
    const settings = {
      ...defaultAppSettings,
      holidays: ["2026-12-25", "2027-01-26"]
    };
    const dayType = dailyLifeService.chooseDayType("2026-12-25", settings, "Asia/Kolkata");
    expect(dayType).toBe("holiday");
  });

  it("chooses office, wfh, or leave on working weekdays", () => {
    // 2026-12-01 is a Tuesday
    const dayType = dailyLifeService.chooseDayType("2026-12-01", defaultAppSettings, "Asia/Kolkata");
    expect(["office", "wfh", "leave"]).toContain(dayType);
  });

  it("chooses weekend types on Saturdays and Sundays", () => {
    // 2026-12-05 is Saturday
    const dayTypeSat = dailyLifeService.chooseDayType("2026-12-05", defaultAppSettings, "Asia/Kolkata");
    expect(["weekend_out", "weekend_home"]).toContain(dayTypeSat);

    // 2026-12-06 is Sunday
    const dayTypeSun = dailyLifeService.chooseDayType("2026-12-06", defaultAppSettings, "Asia/Kolkata");
    expect(["weekend_out", "weekend_home"]).toContain(dayTypeSun);
  });

  it("validates a well-formed plan successfully", () => {
    const fallback = dailyLifeService.generateFallbackPlan("2026-12-01", "office", "Asia/Kolkata");
    const errors = dailyLifeService.validatePlan(fallback, "23:30");
    expect(errors).toHaveLength(0);
  });

  it("detects plan validation errors if activities overlap or are too few", () => {
    const badPlan: any = {
      mood: "sad",
      summary: "bad plan",
      activities: [
        { start: "08:00", end: "10:00", kind: "wake", title: "Wake", details: "", location: "", people: [], announce: false },
        { start: "09:30", end: "11:00", kind: "work", title: "Overlap Work", details: "", location: "", people: [], announce: false }
      ],
      storyline_updates: []
    };

    const errors = dailyLifeService.validatePlan(badPlan, "23:30");
    expect(errors.length).toBeGreaterThan(0);
    expect(errors.some((e) => e.includes("between 8 and 16"))).toBe(true);
    expect(errors.some((e) => e.includes("overlaps"))).toBe(true);
  });
});
