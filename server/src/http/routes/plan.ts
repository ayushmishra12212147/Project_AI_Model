import { Router } from "express";
import { eq } from "drizzle-orm";
import { DateTime } from "luxon";
import { db } from "../../db/client.js";
import { dailyPlans, activities } from "../../db/schema.js";
import { dailyLifeService } from "../../services/dailyLifeService.js";
import { settingsService } from "../../settings/settingsService.js";
import { authMiddleware } from "../auth.js";

export const planRouter = Router();

planRouter.use(authMiddleware);

planRouter.get("/", async (req, res) => {
  try {
    const settings = await settingsService.get();
    const tz = settings.general.timezone;
    const dateStr = (req.query.date as string) || DateTime.now().setZone(tz).toISODate()!;

    let [plan] = await db.select().from(dailyPlans).where(eq(dailyPlans.planDate, dateStr));
    if (!plan && dateStr === DateTime.now().setZone(tz).toISODate()) {
      await dailyLifeService.generateDailyPlan(dateStr);
      [plan] = await db.select().from(dailyPlans).where(eq(dailyPlans.planDate, dateStr));
    }

    if (!plan) {
      return res.status(404).json({ error: { code: "PLAN_NOT_FOUND", message: "No plan found for this date" } });
    }

    const planActivities = await db
      .select()
      .from(activities)
      .where(eq(activities.planId, plan.id))
      .orderBy(activities.startAt);

    return res.json({
      plan,
      activities: planActivities
    });
  } catch (err: any) {
    return res.status(500).json({ error: { code: "SERVER_ERROR", message: err.message } });
  }
});

planRouter.post("/regenerate", async (req, res) => {
  try {
    const settings = await settingsService.get();
    const tz = settings.general.timezone;
    const todayDate = DateTime.now().setZone(tz).toISODate()!;

    // Delete today's plan to allow regeneration
    await db.delete(dailyPlans).where(eq(dailyPlans.planDate, todayDate));
    await dailyLifeService.generateDailyPlan(todayDate);

    const [newPlan] = await db.select().from(dailyPlans).where(eq(dailyPlans.planDate, todayDate));
    const newActs = await db
      .select()
      .from(activities)
      .where(eq(activities.planId, newPlan.id))
      .orderBy(activities.startAt);

    return res.json({ ok: true, plan: newPlan, activities: newActs });
  } catch (err: any) {
    return res.status(500).json({ error: { code: "REGENERATE_FAILED", message: err.message } });
  }
});
