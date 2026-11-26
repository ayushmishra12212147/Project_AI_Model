import { Router } from "express";
import { waManager } from "../../whatsapp/waManager.js";
import { waSseChannel } from "../sse.js";
import { authMiddleware } from "../auth.js";

export const waRouter = Router();

waRouter.get("/events", (req, res) => {
  waSseChannel.addClient(res);

  // Send current state and QR on initial connect
  const state = waManager.getState();
  res.write(`event: status\ndata: ${JSON.stringify(state)}\n\n`);

  const qr = waManager.getCurrentQr();
  if (qr) {
    res.write(`event: qr\ndata: ${JSON.stringify({ qr })}\n\n`);
  }
});

waRouter.post("/start", authMiddleware, async (req, res) => {
  try {
    await waManager.start();
    return res.json({ ok: true, state: waManager.getState() });
  } catch (err: any) {
    return res.status(500).json({ error: { code: "START_FAILED", message: err.message } });
  }
});

waRouter.post("/restart", authMiddleware, async (req, res) => {
  try {
    await waManager.restart();
    return res.json({ ok: true, state: waManager.getState() });
  } catch (err: any) {
    return res.status(500).json({ error: { code: "RESTART_FAILED", message: err.message } });
  }
});

waRouter.post("/logout", authMiddleware, async (req, res) => {
  try {
    await waManager.logout();
    return res.json({ ok: true, state: waManager.getState() });
  } catch (err: any) {
    return res.status(500).json({ error: { code: "LOGOUT_FAILED", message: err.message } });
  }
});
