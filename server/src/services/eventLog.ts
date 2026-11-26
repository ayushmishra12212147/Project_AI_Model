import { db } from "../db/client.js";
import { botEvents } from "../db/schema.js";
import { logger } from "../logger.js";
import { lt } from "drizzle-orm";

export const eventLog = {
  async record(
    level: "debug" | "info" | "warn" | "error",
    type: string,
    message: string,
    data?: Record<string, unknown>
  ) {
    try {
      await db.insert(botEvents).values({
        level,
        type,
        message,
        data: data || null,
        ts: new Date()
      });
    } catch (err) {
      logger.error({ err, level, type, message }, "Failed to write event to bot_events");
    }

    // Pino output
    if (level === "error") {
      logger.error({ type, data }, message);
    } else if (level === "warn") {
      logger.warn({ type, data }, message);
    } else if (level === "info") {
      logger.info({ type, data }, message);
    } else {
      logger.debug({ type, data }, message);
    }
  },

  async pruneOlderThanDays(days: number = 30) {
    try {
      const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
      await db.delete(botEvents).where(lt(botEvents.ts, cutoff));
      logger.info({ cutoff }, `Pruned bot_events older than ${days} days`);
    } catch (err) {
      logger.error({ err }, "Failed to prune bot_events");
    }
  }
};
