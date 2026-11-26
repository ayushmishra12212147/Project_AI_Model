import { Router } from "express";
import { waManager } from "../../whatsapp/waManager.js";
import { MockProvider } from "../../whatsapp/mockProvider.js";
import { simulatorSseChannel } from "../sse.js";
import { authMiddleware } from "../auth.js";
import { env } from "../../env.js";

export const simulatorRouter = Router();

simulatorRouter.use(authMiddleware);

// Only available when WA_PROVIDER=mock
simulatorRouter.use((req, res, next) => {
  if (env.WA_PROVIDER !== "mock") {
    return res.status(403).json({ error: { code: "FORBIDDEN", message: "Simulator is only available when WA_PROVIDER=mock" } });
  }
  next();
});

simulatorRouter.get("/events", (req, res) => {
  simulatorSseChannel.addClient(res);
});

simulatorRouter.post("/inbound", async (req, res) => {
  try {
    const { body, isMedia, mediaType } = req.body;
    if (!body && !isMedia) {
      return res.status(400).json({ error: { code: "BAD_REQUEST", message: "body or isMedia is required" } });
    }

    const provider = waManager.getProvider() as MockProvider;
    const event = provider.injectInboundMessage(body || "", isMedia, mediaType);
    return res.json({ ok: true, event });
  } catch (err: any) {
    return res.status(500).json({ error: { code: "SIMULATOR_ERROR", message: err.message } });
  }
});
