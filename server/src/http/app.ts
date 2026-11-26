import express from "express";
import helmet from "helmet";
import cors from "cors";
import cookieParser from "cookie-parser";
import path from "path";
import fs from "fs";
import { env } from "../env.js";
import { authRouter } from "./routes/auth.js";
import { statusRouter } from "./routes/status.js";
import { waRouter } from "./routes/wa.js";
import { settingsRouter } from "./routes/settings.js";
import { personaRouter } from "./routes/persona.js";
import { ownerRouter } from "./routes/owner.js";
import { planRouter } from "./routes/plan.js";
import { chatRouter } from "./routes/chat.js";
import { memoriesRouter } from "./routes/memories.js";
import { scheduledRouter } from "./routes/scheduled.js";
import { logsRouter } from "./routes/logs.js";
import { controlRouter } from "./routes/control.js";
import { simulatorRouter } from "./routes/simulator.js";
import { queryClient } from "../db/client.js";
import { waManager } from "../whatsapp/waManager.js";
import { getBoss } from "../queue/boss.js";

export function createApp() {
  const app = express();

  // Helmet with SSE / React dashboard support
  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false
    })
  );

  // CORS only in development
  if (env.NODE_ENV !== "production") {
    app.use(
      cors({
        origin: true,
        credentials: true
      })
    );
  }

  app.use(cookieParser());
  app.use(express.json({ limit: "2mb" }));

  // Unauthenticated healthcheck endpoint: GET /healthz
  app.get("/healthz", async (req, res) => {
    let dbOk = false;
    let bossOk = false;

    try {
      await queryClient`SELECT 1;`;
      dbOk = true;
    } catch (e) {}

    try {
      getBoss();
      bossOk = true;
    } catch (e) {}

    const waState = waManager.getState();
    const isHealthy = dbOk && bossOk;

    res.status(isHealthy ? 200 : 503).json({
      ok: isHealthy,
      db: dbOk,
      boss: bossOk,
      wa: waState.status
    });
  });

  // Mount API routers
  app.use("/api/auth", authRouter);
  app.use("/api/status", statusRouter);
  app.use("/api/wa", waRouter);
  app.use("/api/settings", settingsRouter);
  app.use("/api/persona", personaRouter);
  app.use("/api/owner", ownerRouter);
  app.use("/api/plan", planRouter);
  app.use("/api/chat", chatRouter);
  app.use("/api/memories", memoriesRouter);
  app.use("/api/scheduled", scheduledRouter);
  app.use("/api/logs", logsRouter);
  app.use("/api/control", controlRouter);
  app.use("/api/simulator", simulatorRouter);

  // Serve static dashboard files in production or if web/dist exists
  const webDistPath = path.resolve("./web/dist");
  if (fs.existsSync(webDistPath)) {
    app.use(express.static(webDistPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(webDistPath, "index.html"));
    });
  }

  // Generic 404 / error handler
  app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
    res.status(err.status || 500).json({
      error: {
        code: err.code || "INTERNAL_ERROR",
        message: err.message || "An unexpected error occurred"
      }
    });
  });

  return app;
}
