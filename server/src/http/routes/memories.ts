import { Router } from "express";
import { eq, desc } from "drizzle-orm";
import { z } from "zod";
import { db } from "../../db/client.js";
import { memories } from "../../db/schema.js";
import { authMiddleware } from "../auth.js";

export const memoriesRouter = Router();

memoriesRouter.use(authMiddleware);

memoriesRouter.get("/", async (req, res) => {
  try {
    const category = req.query.category as string;
    const status = (req.query.status as string) || "active";

    let query = db.select().from(memories).orderBy(desc(memories.importance), desc(memories.updatedAt));

    if (category) {
      query = db.select().from(memories).where(eq(memories.category, category)).orderBy(desc(memories.importance), desc(memories.updatedAt)) as any;
    }

    const rows = await query;
    const filtered = status ? rows.filter((r) => r.status === status) : rows;
    return res.json({ memories: filtered });
  } catch (err: any) {
    return res.status(500).json({ error: { code: "SERVER_ERROR", message: err.message } });
  }
});

memoriesRouter.post("/", async (req, res) => {
  try {
    const { category, content, importance, eventAt } = req.body;
    const [saved] = await db
      .insert(memories)
      .values({
        category,
        content,
        importance: Number(importance) || 3,
        eventAt: eventAt ? new Date(eventAt) : null,
        status: "active",
        createdAt: new Date(),
        updatedAt: new Date()
      })
      .returning();

    return res.json(saved);
  } catch (err: any) {
    return res.status(400).json({ error: { code: "BAD_REQUEST", message: err.message } });
  }
});

memoriesRouter.put("/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const { category, content, importance, eventAt, status } = req.body;

    const [updated] = await db
      .update(memories)
      .set({
        category,
        content,
        importance: importance !== undefined ? Number(importance) : undefined,
        eventAt: eventAt ? new Date(eventAt) : undefined,
        status,
        updatedAt: new Date()
      })
      .where(eq(memories.id, id))
      .returning();

    return res.json(updated);
  } catch (err: any) {
    return res.status(400).json({ error: { code: "UPDATE_FAILED", message: err.message } });
  }
});

memoriesRouter.delete("/:id", async (req, res) => {
  try {
    const { id } = req.params;
    await db.delete(memories).where(eq(memories.id, id));
    return res.json({ ok: true });
  } catch (err: any) {
    return res.status(500).json({ error: { code: "DELETE_FAILED", message: err.message } });
  }
});
