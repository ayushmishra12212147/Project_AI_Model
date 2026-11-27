import { Router } from "express";
import { desc, lt, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "../../db/client.js";
import { messages, chats } from "../../db/schema.js";
import { waManager } from "../../whatsapp/waManager.js";
import { authMiddleware } from "../auth.js";
import { env } from "../../env.js";

export const chatRouter = Router();

chatRouter.use(authMiddleware);

chatRouter.get("/messages", async (req, res) => {
  try {
    const limit = Math.min(Number(req.query.limit) || 50, 100);
    const before = req.query.before as string;

    const query = db
      .select()
      .from(messages)
      .orderBy(desc(messages.createdAt))
      .limit(limit);

    if (before) {
      query.where(lt(messages.createdAt, new Date(before)));
    }

    const rows = await query;
    return res.json({ messages: rows.reverse() });
  } catch (err: any) {
    return res.status(500).json({ error: { code: "SERVER_ERROR", message: err.message } });
  }
});

chatRouter.post("/manual-send", async (req, res) => {
  try {
    const { text } = req.body;
    if (!text || typeof text !== "string") {
      return res.status(400).json({ error: { code: "BAD_REQUEST", message: "text is required" } });
    }

    let [chat] = await db.select().from(chats).limit(1);
    if (!chat) {
      const digitsOnly = env.OWNER_PHONE.replace(/\D/g, "");
      const jid = `${digitsOnly}@c.us`;
      const [newChat] = await db
        .insert(chats)
        .values({
          jid,
          lastInboundAt: new Date(),
          unansweredProactiveCount: 0,
          paused: false
        })
        .returning();
      chat = newChat;
    }

    const provider = waManager.getProvider();
    let waMessageId: string | undefined = undefined;
    let status: "sent" | "dry_run" = "sent";

    if (env.DRY_RUN) {
      status = "dry_run";
    } else {
      const sent = await provider.sendText(chat.jid, text);
      waMessageId = sent.waMessageId;
    }

    const [saved] = await db
      .insert(messages)
      .values({
        chatId: chat.id,
        direction: "out",
        kind: "system",
        body: text,
        waMessageId,
        status,
        processed: true,
        memoryProcessed: true,
        createdAt: new Date()
      })
      .returning();

    return res.json({ ok: true, message: saved });
  } catch (err: any) {
    return res.status(500).json({ error: { code: "SEND_FAILED", message: err.message } });
  }
});
