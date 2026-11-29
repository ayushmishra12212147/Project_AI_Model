import PgBoss from "pg-boss";
import { env } from "../env.js";
import { logger } from "../logger.js";

export const QUEUES = {
  GENERATE_REPLY: "generate_reply",
  SEND_PROACTIVE: "send_proactive",
  MARK_SEEN: "mark_seen",
  EXTRACT_MEMORIES: "extract_memories",
  SUMMARIZE_CONVERSATION: "summarize_conversation",
  GENERATE_DAILY_PLAN: "generate_daily_plan",
  END_OF_DAY_SUMMARY: "end_of_day_summary",
  PRUNE_EVENTS: "prune_events"
} as const;

let bossInstance: PgBoss | null = null;

export function getBoss(): PgBoss {
  if (!bossInstance) {
    throw new Error("pg-boss has not been initialized yet");
  }
  return bossInstance;
}

export async function initBoss(): Promise<PgBoss> {
  if (bossInstance) return bossInstance;

  logger.info("Initializing pg-boss queue...");
  const boss = new PgBoss({
    connectionString: env.DATABASE_URL,
    schema: env.PGBOSS_SCHEMA || "pgboss",
    ssl: env.DATABASE_SSL ? { rejectUnauthorized: false } : undefined,
    application_name: "ananya_companion_boss",
    max: 3
  });

  boss.on("error", (error) => {
    logger.error({ error }, "pg-boss error");
  });

  await boss.start();
  bossInstance = boss;
  logger.info("pg-boss started successfully.");

  return boss;
}

export async function stopBoss(): Promise<void> {
  if (bossInstance) {
    logger.info("Stopping pg-boss...");
    await bossInstance.stop({ graceful: true, timeout: 5000 });
    bossInstance = null;
  }
}
