import { Router } from "express";
import { eq } from "drizzle-orm";
import { db } from "../../db/client.js";
import { chats, scheduledMessages } from "../../db/schema.js";
import { settingsService } from "../../settings/settingsService.js";
import { waManager } from "../../whatsapp/waManager.js";
import { getBoss, QUEUES } from "../../queue/boss.js";
import { authMiddleware } from "../auth.js";
import { eventLog } from "../../services/eventLog.js";

export const controlRouter = Router();

controlRouter.use(authMiddleware);

controlRouter.post("/pause", async (req, res) => {
  try {
    const settings = await settingsService.get();
    await settingsService.update("general", { ...settings.general, botEnabled: false });
    await eventLog.record("warn", "control.pause", "Bot paused via dashboard");
    return res.json({ ok: true, botEnabled: false });
  } catch (err: any) {
    return res.status(500).json({ error: { code: "SERVER_ERROR", message: err.message } });
  }
});

controlRouter.post("/resume", async (req, res) => {
  try {
    const settings = await settingsService.get();
    await settingsService.update("general", { ...settings.general, botEnabled: true });
    await eventLog.record("info", "control.resume", "Bot resumed via dashboard");
    return res.json({ ok: true, botEnabled: true });
  } catch (err: any) {
    return res.status(500).json({ error: { code: "SERVER_ERROR", message: err.message } });
  }
});

controlRouter.post("/panic", async (req, res) => {
  try {
    // 1. Pause bot
    const settings = await settingsService.get();
    await settingsService.update("general", { ...settings.general, botEnabled: false });

    // 2. Stop WhatsApp client
    await waManager.stop();

    // 3. Cancel all pending scheduled jobs
    const pending = await db
      .select()
      .from(scheduledMessages)
      .where(eq(scheduledMessages.status, "pending"));

    const boss = getBoss();
    for (const p of pending) {
      if (p.bossJobId) {
        try {
          const queue = p.kind === "reply" ? QUEUES.GENERATE_REPLY : QUEUES.SEND_PROACTIVE;
          await boss.cancel(queue, p.bossJobId);
        } catch (e) {}
      }
      await db
        .update(scheduledMessages)
        .set({ status: "cancelled", skipReason: "Panic stop triggered" })
        .where(eq(scheduledMessages.id, p.id));
    }

    await eventLog.record("warn", "control.panic", "PANIC STOP activated: Bot paused, WA stopped, pending jobs cancelled");
    return res.json({ ok: true, message: "Panic stop completed" });
  } catch (err: any) {
    return res.status(500).json({ error: { code: "PANIC_FAILED", message: err.message } });
  }
});
