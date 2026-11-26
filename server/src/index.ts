import http from "http";
import { env } from "./env.js";
import { logger } from "./logger.js";
import { runMigrations } from "./db/migrate.js";
import { seedDatabase } from "./db/seed.js";
import { initBoss, stopBoss } from "./queue/boss.js";
import { registerQueueWorkers } from "./queue/workers.js";
import { dailyLifeService } from "./services/dailyLifeService.js";
import { waManager } from "./whatsapp/waManager.js";
import { inboundService } from "./services/inboundService.js";
import { createApp } from "./http/app.js";
import { waSseChannel, simulatorSseChannel } from "./http/sse.js";
import { queryClient } from "./db/client.js";

async function boot() {
  logger.info({ nodeEnv: env.NODE_ENV, port: env.PORT, waProvider: env.WA_PROVIDER }, "Starting Ananya AI Companion...");

  // 1. Run migrations
  await runMigrations();

  // 2. Start Queue & Workers
  await initBoss();
  await registerQueueWorkers();

  // 3. Seed initial state
  await seedDatabase();

  // 4. Ensure today's plan is generated
  try {
    await dailyLifeService.generateDailyPlan();
  } catch (err) {
    logger.error({ err }, "Could not generate today's daily plan on boot");
  }

  // 5. Wire WhatsApp events
  const provider = waManager.getProvider();
  provider.on("message", (msg) => {
    inboundService.handleInbound(msg).catch((err) => {
      logger.error({ err }, "Unhandled error in inboundService.handleInbound");
    });
  });

  waManager.on("status", (state) => {
    waSseChannel.broadcast("status", state);
  });

  waManager.on("qr", (qr) => {
    waSseChannel.broadcast("qr", { qr });
  });

  // Simulator SSE feed if mock provider
  if (env.WA_PROVIDER === "mock") {
    provider.on("outbound", (data) => {
      simulatorSseChannel.broadcast("outbound", data);
    });
  }

  // 6. Auto-start WhatsApp if enabled
  if (env.WA_AUTO_START) {
    logger.info("WA_AUTO_START is true, initializing WhatsApp provider...");
    waManager.start().catch((err) => {
      logger.error({ err }, "Failed to auto-start WhatsApp provider");
    });
  }

  // 7. Start HTTP Server
  const app = createApp();
  const server = http.createServer(app);

  server.listen(env.PORT, () => {
    logger.info(`Server listening on port ${env.PORT} (Base URL: ${env.APP_BASE_URL})`);
  });

  // 8. Graceful shutdown handler
  let isShuttingDown = false;
  async function shutdown(signal: string) {
    if (isShuttingDown) return;
    isShuttingDown = true;
    logger.info({ signal }, "Graceful shutdown initiated...");

    server.close(() => {
      logger.info("HTTP server closed.");
    });

    try {
      waSseChannel.close();
      simulatorSseChannel.close();
      await stopBoss();
      await waManager.stop();
      await queryClient.end();
      logger.info("Shutdown completed successfully.");
      process.exit(0);
    } catch (err) {
      logger.error({ err }, "Error during graceful shutdown");
      process.exit(1);
    }
  }

  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
}

boot().catch((err) => {
  logger.fatal({ err }, "Fatal error during boot sequence");
  process.exit(1);
});
