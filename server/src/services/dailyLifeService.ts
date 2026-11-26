import { eq, and, desc, gte, lte } from "drizzle-orm";
import { DateTime } from "luxon";
import { db } from "../db/client.js";
import { dailyPlans, activities, storylines, persona, messages } from "../db/schema.js";
import { buildDailyPlanPrompt, dailyPlanOutputSchema, DailyPlanOutput, activityKinds } from "../prompts/dailyPlan.js";
import { ai } from "../ai/index.js";
import { settingsService } from "../settings/settingsService.js";
import { plannerService } from "./plannerService.js";
import { eventLog } from "./eventLog.js";
import { logger } from "../logger.js";

export const dailyLifeService = {
  chooseDayType(dateStr: string, settings: any, timezone: string): string {
    if (settings.holidays && settings.holidays.includes(dateStr)) {
      return "holiday";
    }

    const dt = DateTime.fromISO(dateStr, { zone: timezone });
    const weekday = dt.weekday; // 1 = Mon, 7 = Sun

    const isWorkingDay = settings.workingDays.includes(weekday);
    if (!isWorkingDay) {
      if (weekday === 6) {
        return Math.random() < settings.dayTypeWeights.saturday.weekend_out ? "weekend_out" : "weekend_home";
      }
      return Math.random() < settings.dayTypeWeights.sunday.weekend_out ? "weekend_out" : "weekend_home";
    }

    const rand = Math.random();
    const w = settings.dayTypeWeights.weekday;
    if (rand < w.office) return "office";
    if (rand < w.office + w.wfh) return "wfh";
    return "leave";
  },

  async getCurrentActivity(now: Date) {
    const [act] = await db
      .select()
      .from(activities)
      .where(and(lte(activities.startAt, now), gte(activities.endAt, now)))
      .limit(1);

    if (act) return act;

    // Return most recent activity today if between slots
    const [last] = await db
      .select()
      .from(activities)
      .where(lte(activities.startAt, now))
      .orderBy(desc(activities.startAt))
      .limit(1);

    return last || null;
  },

  generateFallbackPlan(dateStr: string, dayType: string, tz: string): DailyPlanOutput {
    const isWfh = dayType === "wfh";
    const isWeekend = dayType.startsWith("weekend") || dayType === "holiday" || dayType === "leave";

    if (isWeekend) {
      return {
        mood: "relaxed & cozy",
        summary: "A slow lazy weekend exploring a nearby cafe and catching up on movies.",
        activities: [
          { start: "08:30", end: "09:30", kind: "wake", title: "Sleeping in & slow morning", details: "Woke up late, brewing ginger tea", location: "Home, Baner", people: ["Priya"], announce: true },
          { start: "09:30", end: "10:30", kind: "getting_ready", title: "Breakfast and playlist", details: "Made scrambled eggs while listening to acoustic indie music", location: "Home", people: [], announce: false },
          { start: "10:30", end: "12:30", kind: "chores", title: "Cleaning room & plants", details: "Watered balcony plants and folded laundry", location: "Home", people: [], announce: false },
          { start: "12:30", end: "14:00", kind: "cafe", title: "Brunch at artisanal cafe", details: "Went to a quiet cafe in Koregaon Park, ordered cold brew and blueberry waffles", location: "Cafe, Koregaon Park", people: ["Priya"], announce: true },
          { start: "14:00", end: "16:30", kind: "shopping", title: "Strolling & bookshop browsing", details: "Browsed second hand bookstalls and got a scented candle", location: "FC Road", people: ["Priya"], announce: true },
          { start: "16:30", end: "18:00", kind: "break", title: "Chai break at Tapri", details: "Cutting chai and bun maska, chatting about life", location: "Baner", people: ["Priya"], announce: false },
          { start: "18:00", end: "20:30", kind: "movie", title: "Watching thriller series", details: "Binge watching a new mystery series under cozy blanket", location: "Home", people: [], announce: true },
          { start: "20:30", end: "21:45", kind: "dinner", title: "Homecooked dinner", details: "Made garlic butter spaghetti", location: "Home", people: ["Priya"], announce: false },
          { start: "21:45", end: "23:15", kind: "entertainment", title: "Scrolling reels & reading", details: "Listening to lo-fi beats and reading novel", location: "Bedroom", people: [], announce: false },
          { start: "23:15", end: "23:59", kind: "sleep", title: "Going to sleep", details: "Tucked in, setting alarms", location: "Bedroom", people: [], announce: false }
        ],
        storyline_updates: []
      };
    }

    // Office or WFH fallback
    return {
      mood: "focused & energetic",
      summary: isWfh ? "A productive WFH day with coding sprints and chai breaks." : "Office day in Hinjewadi, tackled sprint tickets and had fun lunch with teammates.",
      activities: [
        { start: "07:45", end: "08:30", kind: "wake", title: "Waking up & fresh morning", details: "Hot shower and ginger tea on balcony", location: "Home, Baner", people: [], announce: true },
        { start: "08:30", end: "09:30", kind: "getting_ready", title: "Breakfast and getting dressed", details: "Poha for breakfast, packing backpack", location: "Home", people: ["Priya"], announce: false },
        { start: "09:30", end: "10:30", kind: isWfh ? "break" : "commute", title: isWfh ? "Setting up desk" : "Cab commute to office", details: isWfh ? "Testing monitor setup and lighting candle" : "Heavy traffic near Shivaji Nagar bridge, listening to podcast", location: isWfh ? "Home" : "Cab", people: [], announce: !isWfh },
        { start: "10:30", end: "13:15", kind: "work", title: "Morning sprint coding", details: "Fixing payment gateway retry bugs and writing unit tests", location: isWfh ? "Home desk" : "Nexora Tech Hinjewadi", people: ["Kunal"], announce: false },
        { start: "13:15", end: "14:15", kind: "lunch", title: "Lunch cafeteria break", details: "Had paneer tikka roll and laughed at team banter", location: isWfh ? "Kitchen" : "Office cafeteria", people: ["Kunal", "Rohan"], announce: true },
        { start: "14:15", end: "17:45", kind: "meeting", title: "Design sync & code reviews", details: "Sprint review with product manager and debugging release pipeline", location: isWfh ? "Google Meet" : "Meeting Room B", people: ["Rohan"], announce: true },
        { start: "17:45", end: "19:15", kind: isWfh ? "break" : "commute", title: isWfh ? "Evening stroll" : "Commute back home", details: isWfh ? "Walking around society garden" : "Shared cab back, pleasant evening breeze", location: isWfh ? "Baner Garden" : "Cab", people: [], announce: true },
        { start: "19:15", end: "21:00", kind: "home", title: "Unwinding at home", details: "Snacking on roasted makhana, video call from Mummy", location: "Home", people: ["Mummy"], announce: false },
        { start: "21:00", end: "22:00", kind: "dinner", title: "Dinner with flatmate", details: "Ordered biryani treat with Priya", location: "Home", people: ["Priya"], announce: true },
        { start: "22:00", end: "23:15", kind: "entertainment", title: "Skincare and bedtime reading", details: "Reading psychological thriller book with chamomile tea", location: "Bedroom", people: [], announce: false },
        { start: "23:15", end: "23:59", kind: "sleep", title: "Sleeping", details: "Lights out", location: "Bedroom", people: [], announce: false }
      ],
      storyline_updates: []
    };
  },

  validatePlan(plan: DailyPlanOutput, quietHoursStart: string): string[] {
    const errors: string[] = [];
    if (!plan.activities || plan.activities.length < 8 || plan.activities.length > 16) {
      errors.push(`Activities count must be between 8 and 16 (got ${plan.activities?.length})`);
    }

    const [qH, qM] = quietHoursStart.split(":").map(Number);
    const qMinutes = qH * 60 + qM;

    let prevEndMin = -1;
    for (let i = 0; i < plan.activities.length; i++) {
      const act = plan.activities[i];
      const [sH, sM] = act.start.split(":").map(Number);
      const [eH, eM] = act.end.split(":").map(Number);
      const startMin = sH * 60 + sM;
      const endMin = eH * 60 + eM;

      if (startMin >= endMin) {
        errors.push(`Activity "${act.title}" start (${act.start}) must be before end (${act.end})`);
      }
      if (prevEndMin !== -1 && startMin < prevEndMin) {
        errors.push(`Activity "${act.title}" overlaps with previous activity`);
      }
      prevEndMin = endMin;
    }

    const first = plan.activities[0];
    const last = plan.activities[plan.activities.length - 1];

    if (first) {
      const [fH, fM] = first.start.split(":").map(Number);
      if (fH * 60 + fM > 9 * 60) {
        errors.push("First activity should start early morning (<= 09:00)");
      }
    }

    if (last && last.kind !== "sleep") {
      errors.push("Last activity must be 'sleep'");
    }

    return errors;
  },

  async generateDailyPlan(targetDateStr?: string): Promise<void> {
    const settings = await settingsService.get();
    const tz = settings.general.timezone;
    const nowDt = DateTime.now().setZone(tz);
    const dateStr = targetDateStr || nowDt.toISODate()!;
    const dt = DateTime.fromISO(dateStr, { zone: tz });

    logger.info({ dateStr }, "Generating daily life plan for date...");

    // Check if plan already exists
    const [existing] = await db.select().from(dailyPlans).where(eq(dailyPlans.planDate, dateStr));
    if (existing) {
      logger.info({ dateStr }, "Daily plan already exists for this date");
      return;
    }

    const dayType = this.chooseDayType(dateStr, settings, tz);

    // Fetch context
    const [activePersona] = await db.select().from(persona).where(eq(persona.isActive, true));
    const activeStories = await db
      .select()
      .from(storylines)
      .where(eq(storylines.status, "active"));

    const yesterdayDt = dt.minus({ days: 1 }).toISODate()!;
    const [yesterdayPlan] = await db.select().from(dailyPlans).where(eq(dailyPlans.planDate, yesterdayDt));

    const promptInput = {
      persona: {
        name: activePersona?.name || "Ananya",
        occupation: activePersona?.occupation || "Software Engineer",
        city: activePersona?.city || "Pune",
        employerFictional: activePersona?.employerFictional || "Nexora Tech",
        cast: (activePersona?.cast as any[]) || []
      },
      date: dateStr,
      weekday: dt.toFormat("cccc"),
      dayType,
      yesterdaySummary: yesterdayPlan?.summary,
      yesterdayMood: yesterdayPlan?.mood,
      activeStorylines: activeStories.map((s) => s.text),
      quietHoursStart: settings.quietHours.start
    };

    let planData: DailyPlanOutput;
    let source: "llm" | "fallback" = "llm";

    try {
      const { system, messages: msgs } = buildDailyPlanPrompt(promptInput);
      const generated = await ai.generateJson({
        system,
        messages: msgs,
        schema: dailyPlanOutputSchema,
        temperature: 0.8,
        model: "main"
      });

      const validationErrors = this.validatePlan(generated, settings.quietHours.start);
      if (validationErrors.length > 0) {
        logger.warn({ validationErrors }, "LLM plan validation errors, retrying repair...");
        const repairPrompt = [
          ...msgs,
          { role: "assistant" as const, content: JSON.stringify(generated) },
          {
            role: "user" as const,
            content: `Validation failed: ${validationErrors.join("; ")}. Please fix and return valid JSON:`
          }
        ];
        const repaired = await ai.generateJson({
          system,
          messages: repairPrompt,
          schema: dailyPlanOutputSchema,
          temperature: 0.2,
          model: "main"
        });

        const secondCheck = this.validatePlan(repaired, settings.quietHours.start);
        if (secondCheck.length > 0) {
          logger.warn({ secondCheck }, "Repaired plan still invalid, using fallback plan");
          planData = this.generateFallbackPlan(dateStr, dayType, tz);
          source = "fallback";
        } else {
          planData = repaired;
        }
      } else {
        planData = generated;
      }
    } catch (err: any) {
      logger.error({ err }, "Error calling AI for daily plan, using fallback");
      planData = this.generateFallbackPlan(dateStr, dayType, tz);
      source = "fallback";
    }

    // Persist daily plan and activities in a transaction
    await db.transaction(async (tx) => {
      const [savedPlan] = await tx
        .insert(dailyPlans)
        .values({
          planDate: dateStr,
          dayType,
          mood: planData.mood,
          summary: planData.summary,
          source,
          raw: planData,
          createdAt: new Date()
        })
        .returning();

      for (const act of planData.activities) {
        const [sH, sM] = act.start.split(":").map(Number);
        const [eH, eM] = act.end.split(":").map(Number);

        const startAt = dt.set({ hour: sH, minute: sM, second: 0 }).toUTC().toJSDate();
        let endAt = dt.set({ hour: eH, minute: eM, second: 0 }).toUTC().toJSDate();
        if (endAt <= startAt) {
          endAt = dt.plus({ days: 1 }).set({ hour: eH, minute: eM, second: 0 }).toUTC().toJSDate();
        }

        await tx.insert(activities).values({
          planId: savedPlan.id,
          startAt,
          endAt,
          kind: act.kind,
          title: act.title,
          details: act.details,
          location: act.location,
          people: act.people,
          announce: act.announce
        });
      }

      // Update storylines
      if (planData.storyline_updates && planData.storyline_updates.length > 0) {
        for (const st of planData.storyline_updates) {
          if (st.action === "start") {
            await tx.insert(storylines).values({
              text: st.text,
              status: "active",
              startedOn: dateStr,
              resolvesOn: st.resolves_on || null,
              createdAt: new Date()
            });
          }
        }
      }
    });

    await eventLog.record("info", "plan.generated", `Daily plan created for ${dateStr} (${dayType}, source: ${source})`);

    // Plan proactive messages for today
    await plannerService.planDay(dateStr);
  },

  async generateEndOfDaySummary(dateStr?: string): Promise<void> {
    const settings = await settingsService.get();
    const tz = settings.general.timezone;
    const targetDate = dateStr || DateTime.now().setZone(tz).toISODate()!;

    const [plan] = await db.select().from(dailyPlans).where(eq(dailyPlans.planDate, targetDate));
    if (!plan || plan.endOfDaySummary) return;

    // Fetch messages sent to owner today
    const startOfDay = DateTime.fromISO(targetDate, { zone: tz }).startOf("day").toJSDate();
    const endOfDay = DateTime.fromISO(targetDate, { zone: tz }).endOf("day").toJSDate();

    const todayMsgs = await db
      .select()
      .from(messages)
      .where(and(gte(messages.createdAt, startOfDay), lte(messages.createdAt, endOfDay)));

    const sentText = todayMsgs.map((m) => `[${m.direction}] ${m.body}`).join("\n");

    const system = `You are a diary recorder for Ananya. Write a 3-sentence end-of-day recap of what she did today and what she actually shared with her boyfriend, to ensure consistency tomorrow.`;
    const prompt = `Plan summary: ${plan.summary}\nMood: ${plan.mood}\nChat messages exchanged:\n${sentText || "No chat messages"}`;

    try {
      const recap = await ai.generateText({
        system,
        messages: [{ role: "user", content: prompt }],
        model: "cheap",
        temperature: 0.3
      });

      await db
        .update(dailyPlans)
        .set({ endOfDaySummary: recap.trim() })
        .where(eq(dailyPlans.id, plan.id));

      logger.info({ targetDate }, "Generated end of day summary");
    } catch (err: any) {
      logger.error({ err }, "Failed to generate end of day summary");
    }
  }
};
