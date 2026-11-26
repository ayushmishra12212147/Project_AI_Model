import { eq, and, gte, lte } from "drizzle-orm";
import { DateTime } from "luxon";
import { db } from "../db/client.js";
import { scheduledMessages, activities, dailyPlans } from "../db/schema.js";
import { settingsService } from "../settings/settingsService.js";
import { getBoss, QUEUES } from "../queue/boss.js";
import { isQuietHours } from "./quietHours.js";
import { logger } from "../logger.js";
import { env } from "../env.js";

interface ScheduledItem {
  kind: "activity" | "initiation";
  subkind: string;
  dueAt: Date;
  activityId?: string;
  payload?: any;
}

export const plannerService = {
  async planDay(dateStr: string): Promise<void> {
    const settings = await settingsService.get();
    const tz = settings.general.timezone;
    const dt = DateTime.fromISO(dateStr, { zone: tz });
    const boss = getBoss();

    const startOfDay = dt.startOf("day").toJSDate();
    const endOfDay = dt.endOf("day").toJSDate();

    // 1. Clear future pending proactive rows for today
    const existingPending = await db
      .select()
      .from(scheduledMessages)
      .where(
        and(
          eq(scheduledMessages.status, "pending"),
          gte(scheduledMessages.dueAt, new Date()),
          lte(scheduledMessages.dueAt, endOfDay)
        )
      );

    for (const p of existingPending) {
      if (p.kind === "activity" || p.kind === "initiation") {
        if (p.bossJobId) {
          try {
            await boss.cancel(QUEUES.SEND_PROACTIVE, p.bossJobId);
          } catch (e) {}
        }
        await db.update(scheduledMessages).set({ status: "cancelled", skipReason: "replan" }).where(eq(scheduledMessages.id, p.id));
      }
    }

    const [plan] = await db.select().from(dailyPlans).where(eq(dailyPlans.planDate, dateStr));
    if (!plan) {
      logger.warn({ dateStr }, "Cannot plan proactive messages without a daily plan");
      return;
    }

    const planActivities = await db.select().from(activities).where(eq(activities.planId, plan.id));
    const items: ScheduledItem[] = [];

    // 2. Activity Updates
    if (settings.activityUpdates.enabled) {
      const announceable = planActivities.filter((a) => a.announce);
      for (const act of announceable) {
        // start + random 5..40 min
        const startDt = DateTime.fromJSDate(act.startAt).setZone(tz);
        const offsetMins = 5 + Math.floor(Math.random() * 35);
        const sendTime = startDt.plus({ minutes: offsetMins }).toJSDate();

        if (!isQuietHours(sendTime, settings.quietHours, tz) && sendTime > new Date()) {
          items.push({
            kind: "activity",
            subkind: `activity_${act.kind}`,
            dueAt: sendTime,
            activityId: act.id,
            payload: { title: act.title, details: act.details, location: act.location }
          });
        }
      }
    }

    // 3. Initiations
    if (settings.initiations.enabled) {
      const pool = [
        { subkind: "morning_greeting", minHour: 8, maxHour: 9.5 },
        { subkind: "lunch_check", minHour: 13, maxHour: 14.5 },
        { subkind: "evening_checkin", minHour: 19.5, maxHour: 21 },
        { subkind: "random_affection", minHour: 11, maxHour: 22.5 },
        { subkind: "share_interesting", minHour: 11, maxHour: 21 },
        { subkind: "teasing", minHour: 11, maxHour: 22 }
      ];

      // Shuffle pool
      const shuffled = [...pool].sort(() => 0.5 - Math.random());
      const n = Math.min(
        shuffled.length,
        settings.initiations.minPerDay +
          Math.floor(Math.random() * (settings.initiations.maxPerDay - settings.initiations.minPerDay + 1))
      );

      for (let i = 0; i < n; i++) {
        const item = shuffled[i];
        const hour = item.minHour + Math.random() * (item.maxHour - item.minHour);
        const h = Math.floor(hour);
        const m = Math.floor((hour - h) * 60);

        const dueTime = dt.set({ hour: h, minute: m, second: 0 }).toJSDate();
        if (!isQuietHours(dueTime, settings.quietHours, tz) && dueTime > new Date()) {
          items.push({
            kind: "initiation",
            subkind: item.subkind,
            dueAt: dueTime
          });
        }
      }
    }

    // 4. Sort and enforce minGapMin
    items.sort((a, b) => a.dueAt.getTime() - b.dueAt.getTime());

    const filtered: ScheduledItem[] = [];
    const minGapMs = settings.proactive.minGapMin * 60_000;

    for (const item of items) {
      if (filtered.length >= settings.proactive.maxPerDay) {
        break;
      }
      if (filtered.length === 0) {
        filtered.push(item);
        continue;
      }
      const last = filtered[filtered.length - 1];
      if (item.dueAt.getTime() - last.dueAt.getTime() >= minGapMs) {
        filtered.push(item);
      }
    }

    // 5. Persist to scheduled_messages and enqueue pg-boss jobs
    for (const f of filtered) {
      const jobId = await boss.send(
        QUEUES.SEND_PROACTIVE,
        { kind: f.kind, subkind: f.subkind, activityId: f.activityId, payload: f.payload },
        { startAfter: f.dueAt }
      );

      await db.insert(scheduledMessages).values({
        kind: f.kind,
        subkind: f.subkind,
        dueAt: f.dueAt,
        status: "pending",
        activityId: f.activityId || null,
        payload: f.payload || null,
        bossJobId: jobId || undefined
      });
    }

    logger.info({ dateStr, count: filtered.length }, "Planned proactive messages for day");
  }
};
