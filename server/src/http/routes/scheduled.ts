import { Router } from "express";
import { eq, desc, and } from "drizzle-orm";
import { db } from "../../db/client.js";
import { scheduledMessages } from "../../db/schema.js";
import { getBoss, QUEUES } from "../../queue/boss.js";
import { proactiveService } from "../../services/proactiveService.js";
import { authMiddleware } from "../auth.js";

export const scheduledRouter = Router();

scheduledRouter.use(authMiddleware);

scheduledRouter.get("/", async (req, res) => {
  try {
    const status = req.query.status as string;
    let query = db.select().from(scheduledMessages).orderBy(desc(scheduledMessages.dueAt)).limit(100);

    const rows = await query;
    const filtered = status ? rows.filter((r) => r.status === status) : rows;
    return res.json({ scheduled: filtered });
  } catch (err: any) {
    return res.status(500).json({ error: { code: "SERVER_ERROR", message: err.message } });
  }
});

scheduledRouter.post("/:id/cancel", async (req, res) => {
  try {
    const { id } = req.params;
    const [row] = await db.select().from(scheduledMessages).where(eq(scheduledMessages.id, id));
    if (!row) {
      return res.status(404).json({ error: { code: "NOT_FOUND", message: "Scheduled message not found" } });
    }

    if (row.bossJobId) {
      try {
        const queue = row.kind === "reply" ? QUEUES.GENERATE_REPLY : QUEUES.SEND_PROACTIVE;
        await getBoss().cancel(queue, row.bossJobId);
      } catch (e) {}
    }

    const [updated] = await db
      .update(scheduledMessages)
      .set({ status: "cancelled", skipReason: "User cancelled via dashboard", updatedAt: new Date() })
      .where(eq(scheduledMessages.id, id))
      .returning();

    return res.json({ ok: true, scheduled: updated });
  } catch (err: any) {
    return res.status(500).json({ error: { code: "CANCEL_FAILED", message: err.message } });
  }
});

scheduledRouter.post("/:id/send-now", async (req, res) => {
  try {
    const { id } = req.params;
    const [row] = await db.select().from(scheduledMessages).where(eq(scheduledMessages.id, id));
    if (!row) {
      return res.status(404).json({ error: { code: "NOT_FOUND", message: "Scheduled message not found" } });
    }

    if (row.bossJobId) {
      try {
        const queue = row.kind === "reply" ? QUEUES.GENERATE_REPLY : QUEUES.SEND_PROACTIVE;
        await getBoss().cancel(queue, row.bossJobId);
      } catch (e) {}
    }

    // Trigger proactive delivery immediately
    await proactiveService.processProactiveJob(row.id);

    const [updated] = await db.select().from(scheduledMessages).where(eq(scheduledMessages.id, id));
    return res.json({ ok: true, scheduled: updated });
  } catch (err: any) {
    return res.status(500).json({ error: { code: "SEND_NOW_FAILED", message: err.message } });
  }
});
