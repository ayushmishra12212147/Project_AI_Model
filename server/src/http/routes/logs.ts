import { Router } from "express";
import { desc, eq, and } from "drizzle-orm";
import { db } from "../../db/client.js";
import { botEvents } from "../../db/schema.js";
import { authMiddleware } from "../auth.js";

export const logsRouter = Router();

logsRouter.use(authMiddleware);

logsRouter.get("/", async (req, res) => {
  try {
    const level = req.query.level as string;
    const type = req.query.type as string;
    const limit = Math.min(Number(req.query.limit) || 100, 300);

    let rows = await db.select().from(botEvents).orderBy(desc(botEvents.ts)).limit(limit);

    if (level) {
      rows = rows.filter((r) => r.level === level);
    }
    if (type) {
      rows = rows.filter((r) => r.type.includes(type));
    }

    return res.json({ logs: rows });
  } catch (err: any) {
    return res.status(500).json({ error: { code: "SERVER_ERROR", message: err.message } });
  }
});
