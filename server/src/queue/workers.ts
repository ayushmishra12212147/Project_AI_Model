import { getBoss, QUEUES } from "./boss.js";
import { replyService } from "../services/replyService.js";
import { proactiveService } from "../services/proactiveService.js";
import { memoryService } from "../services/memoryService.js";
import { summaryService } from "../services/summaryService.js";
import { dailyLifeService } from "../services/dailyLifeService.js";
import { eventLog } from "../services/eventLog.js";
import { waManager } from "../whatsapp/waManager.js";
import { logger } from "../logger.js";

export async function registerQueueWorkers(): Promise<void> {
  const boss = getBoss();
  logger.info("Registering pg-boss queue workers...");

  // 1. Reply Generation Worker
  await boss.work(QUEUES.GENERATE_REPLY, async (jobs: any) => {
    const jobList = Array.isArray(jobs) ? jobs : [jobs];
    for (const job of jobList) {
      const { chatId } = job.data as { chatId: string };
      logger.info({ jobId: job.id, chatId }, "Worker picked up generate_reply job");
      try {
        await replyService.generateAndSendReply(chatId);
      } catch (err: any) {
        logger.error({ err, jobId: job.id }, "Worker failed in generate_reply");
        throw err;
      }
    }
  });

  // 2. Proactive Delivery Worker
  await boss.work(QUEUES.SEND_PROACTIVE, async (jobs: any) => {
    const jobList = Array.isArray(jobs) ? jobs : [jobs];
    for (const job of jobList) {
      const { scheduledId } = job.data as { scheduledId: string };
      logger.info({ jobId: job.id, scheduledId }, "Worker picked up send_proactive job");
      try {
        await proactiveService.processProactiveJob(scheduledId);
      } catch (err: any) {
        logger.error({ err, jobId: job.id }, "Worker failed in send_proactive");
        throw err;
      }
    }
  });

  // 3. Mark Seen Worker
  await boss.work(QUEUES.MARK_SEEN, async (jobs: any) => {
    const jobList = Array.isArray(jobs) ? jobs : [jobs];
    for (const job of jobList) {
      const { jid } = job.data as { jid: string };
      try {
        await waManager.getProvider().markSeen(jid);
      } catch (err) {
        // ignore
      }
    }
  });

  // 4. Memory Extraction Worker
  await boss.work(QUEUES.EXTRACT_MEMORIES, async (jobs: any) => {
    const jobList = Array.isArray(jobs) ? jobs : [jobs];
    for (const job of jobList) {
      const { chatId } = job.data as { chatId: string };
      logger.info({ jobId: job.id, chatId }, "Worker picked up extract_memories job");
      try {
        await memoryService.extractMemories(chatId);
        await summaryService.maybeSummarizeConversation(chatId);
      } catch (err: any) {
        logger.error({ err, jobId: job.id }, "Worker failed in extract_memories");
      }
    }
  });

  // 5. Daily Plan Generation Worker
  await boss.work(QUEUES.GENERATE_DAILY_PLAN, async () => {
    logger.info("Worker generating daily plan via cron...");
    try {
      await dailyLifeService.generateDailyPlan();
    } catch (err: any) {
      logger.error({ err }, "Worker failed in generate_daily_plan");
    }
  });

  // 6. End of Day Summary Worker
  await boss.work(QUEUES.END_OF_DAY_SUMMARY, async () => {
    logger.info("Worker generating end-of-day summary via cron...");
    try {
      await dailyLifeService.generateEndOfDaySummary();
    } catch (err: any) {
      logger.error({ err }, "Worker failed in end_of_day_summary");
    }
  });

  // 7. Prune Events Worker
  await boss.work(QUEUES.PRUNE_EVENTS, async () => {
    try {
      await eventLog.pruneOlderThanDays(30);
    } catch (err: any) {
      logger.error({ err }, "Worker failed in prune_events");
    }
  });

  // Ensure all queues exist
  for (const q of Object.values(QUEUES)) {
    try {
      await boss.createQueue(q);
    } catch (e) {}
  }

  // Setup Cron Schedules (cron in pg-boss)
  // Daily plan at 00:10
  try {
    await boss.schedule(QUEUES.GENERATE_DAILY_PLAN, "10 0 * * *", {});
    // End of day summary at 23:50
    await boss.schedule(QUEUES.END_OF_DAY_SUMMARY, "50 23 * * *", {});
    // Prune events at 03:00
    await boss.schedule(QUEUES.PRUNE_EVENTS, "0 3 * * *", {});
    logger.info("Cron schedules registered in pg-boss.");
  } catch (err) {
    logger.warn({ err }, "Could not register cron schedules (may already exist)");
  }
}
