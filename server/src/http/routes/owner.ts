import { Router } from "express";
import { eq } from "drizzle-orm";
import { db } from "../../db/client.js";
import { ownerProfile } from "../../db/schema.js";
import { authMiddleware } from "../auth.js";

export const ownerRouter = Router();

ownerRouter.use(authMiddleware);

ownerRouter.get("/", async (req, res) => {
  const [owner] = await db.select().from(ownerProfile).limit(1);
  if (!owner) {
    return res.status(404).json({ error: { code: "NOT_FOUND", message: "Owner profile not found" } });
  }
  res.json(owner);
});

ownerRouter.put("/", async (req, res) => {
  try {
    const [owner] = await db.select().from(ownerProfile).limit(1);
    if (!owner) {
      return res.status(404).json({ error: { code: "NOT_FOUND", message: "Owner profile not found" } });
    }

    const { displayName, nickname, whatsappNumber, notes } = req.body;
    const digitsOnly = whatsappNumber ? whatsappNumber.replace(/\D/g, "") : owner.whatsappNumber;

    const [updated] = await db
      .update(ownerProfile)
      .set({
        displayName,
        nickname,
        whatsappNumber: digitsOnly,
        jid: `${digitsOnly}@c.us`,
        notes,
        updatedAt: new Date()
      })
      .where(eq(ownerProfile.id, owner.id))
      .returning();

    res.json(updated);
  } catch (err: any) {
    res.status(400).json({ error: { code: "UPDATE_FAILED", message: err.message } });
  }
});
