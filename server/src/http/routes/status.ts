import { Router } from "express";
import { count, eq, and, gte, lte, desc } from "drizzle-orm";
import { DateTime } from "luxon";
import { db } from "../../db/client.js";
import { chats, messages, dailyPlans, botEvents, scheduledMessages } from "../../db/schema.js";
import { waManager } from "../../whatsapp/waManager.js";
import { settingsService } from "../../settings/settingsService.js";
import { dailyLifeService } from "../../services/dailyLifeService.js";
import { authMiddleware } from "../auth.js";

export const statusRouter = Router();

statusRouter.get("/", authMiddleware, async (req, res) => {
  try {
    const settings = await settingsService.get();
    const tz = settings.general.timezone;
    const now = new Date();

    const waState = waManager.getState();
    const [chat] = await db.select().from(chats).limit(1);

    // Today's plan
    const todayDate = DateTime.now().setZone(tz).toISODate()!;
    const [todayPlan] = await db.select().from(dailyPlans).where(eq(dailyPlans.planDate, todayDate));
    const currentActivity = await dailyLifeService.getCurrentActivity(now);

    // Pending scheduled jobs count
    const [pendingCount] = await db
      .select({ count: count() })
      .from(scheduledMessages)
      .where(eq(scheduledMessages.status, "pending"));

    // AI usage today
    const startOfDay = DateTime.now().setZone(tz).startOf("day").toJSDate();
    const aiUsageEvents = await db
      .select()
      .from(botEvents)
      .where(and(eq(botEvents.type, "ai.usage"), gte(botEvents.ts, startOfDay)));

    let totalTokensToday = 0;
    for (const ev of aiUsageEvents) {
      if (ev.data && typeof (ev.data as any).totalTokens === "number") {
        totalTokensToday += (ev.data as any).totalTokens;
      }
    }

    return res.json({
      wa: waState,
      botEnabled: settings.general.botEnabled,
      chatPaused: chat?.paused || false,
      uptimeSeconds: Math.floor(process.uptime()),
      pendingScheduledCount: pendingCount.count,
      lastInboundAt: chat?.lastInboundAt || null,
      lastOutboundAt: chat?.lastOutboundAt || null,
      todayPlan: todayPlan
        ? {
            planDate: todayPlan.planDate,
            dayType: todayPlan.dayType,
            mood: todayPlan.mood,
            summary: todayPlan.summary,
            currentActivity: currentActivity
              ? { title: currentActivity.title, kind: currentActivity.kind, location: currentActivity.location }
              : null
          }
        : null,
      aiUsageToday: {
        callsCount: aiUsageEvents.length,
        totalTokens: totalTokensToday
      }
    });
  } catch (err: any) {
    return res.status(500).json({ error: { code: "SERVER_ERROR", message: err.message } });
  }
});
