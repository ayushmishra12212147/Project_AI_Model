import { Router } from "express";
import { settingsService } from "../../settings/settingsService.js";
import { appSettingsSchema } from "../../settings/schema.js";
import { authMiddleware } from "../auth.js";

export const settingsRouter = Router();

settingsRouter.use(authMiddleware);

settingsRouter.get("/", async (req, res) => {
  const settings = await settingsService.get();
  res.json(settings);
});

settingsRouter.put("/", async (req, res) => {
  try {
    const updated = await settingsService.updateFull(req.body);
    res.json(updated);
  } catch (err: any) {
    res.status(400).json({ error: { code: "VALIDATION_FAILED", message: err.message, details: err.errors } });
  }
});
