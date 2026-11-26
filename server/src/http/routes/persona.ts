import { Router } from "express";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "../../db/client.js";
import { persona, ownerProfile, chats } from "../../db/schema.js";
import { authMiddleware } from "../auth.js";
import { contextBuilder } from "../../services/contextBuilder.js";
import { buildPersonaSystemPrompt } from "../../prompts/persona.js";
import { settingsService } from "../../settings/settingsService.js";

export const personaRouter = Router();

personaRouter.use(authMiddleware);

personaRouter.get("/", async (req, res) => {
  const [active] = await db.select().from(persona).where(eq(persona.isActive, true));
  if (!active) {
    return res.status(404).json({ error: { code: "NOT_FOUND", message: "No active persona found" } });
  }
  res.json(active);
});

personaRouter.put("/", async (req, res) => {
  try {
    const [active] = await db.select().from(persona).where(eq(persona.isActive, true));
    if (!active) {
      return res.status(404).json({ error: { code: "NOT_FOUND", message: "Persona not found" } });
    }

    const {
      name,
      age,
      city,
      occupation,
      employerFictional,
      personality,
      background,
      interests,
      speakingStyle,
      cast,
      boundaries,
      contentLevel
    } = req.body;

    const [updated] = await db
      .update(persona)
      .set({
        name,
        age: Number(age),
        city,
        occupation,
        employerFictional,
        personality,
        background,
        interests,
        speakingStyle,
        cast,
        boundaries,
        contentLevel,
        updatedAt: new Date()
      })
      .where(eq(persona.id, active.id))
      .returning();

    res.json(updated);
  } catch (err: any) {
    res.status(400).json({ error: { code: "UPDATE_FAILED", message: err.message } });
  }
});

personaRouter.get("/preview-prompt", async (req, res) => {
  try {
    const settings = await settingsService.get();
    const [chat] = await db.select().from(chats).limit(1);
    const ctx = await contextBuilder.buildPersonaContext(chat?.id || "00000000-0000-0000-0000-000000000000", settings);
    const prompt = buildPersonaSystemPrompt(ctx);
    res.json({ prompt });
  } catch (err: any) {
    res.status(500).json({ error: { code: "PREVIEW_FAILED", message: err.message } });
  }
});
