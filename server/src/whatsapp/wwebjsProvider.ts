import fs from "fs";
import path from "path";
import { EventEmitter } from "events";
import pkg from "whatsapp-web.js";
const { Client, LocalAuth } = pkg;
import { InboundMessageEvent, WaStateInfo, WhatsAppProvider } from "./provider.js";
import { env } from "../env.js";
import { logger } from "../logger.js";
import { eventLog } from "../services/eventLog.js";

export class WwebjsProvider extends EventEmitter implements WhatsAppProvider {
  private client: any = null;
  private state: WaStateInfo = { status: "stopped" };
  private watchdogTimer: NodeJS.Timeout | null = null;
  private consecutiveWatchdogFailures = 0;
  private reconnectTimeout: NodeJS.Timeout | null = null;
  private reconnectDelay = 10_000; // 10s -> 5m
  private isStarting = false;

  constructor() {
    super();
  }

  private cleanStaleLocks() {
    try {
      const dataDir = path.resolve(env.WA_DATA_DIR);
      if (!fs.existsSync(dataDir)) {
        fs.mkdirSync(dataDir, { recursive: true });
        return;
      }
      const filesToClean = ["SingletonLock", "SingletonCookie", "SingletonSocket"];
      for (const root of [dataDir, path.join(dataDir, `session-${env.WA_CLIENT_ID}`)]) {
        if (fs.existsSync(root)) {
          for (const item of filesToClean) {
            const p = path.join(root, item);
            if (fs.existsSync(p)) {
              try {
                fs.unlinkSync(p);
                logger.info({ path: p }, "Removed stale Chromium lock file");
              } catch (e) {
                logger.warn({ path: p, e }, "Could not unlink lock file");
              }
            }
          }
        }
      }
    } catch (err) {
      logger.warn({ err }, "Error checking stale Chromium locks");
    }
  }

  async start(): Promise<void> {
    if (this.isStarting || this.state.status === "ready") {
      return;
    }
    this.isStarting = true;
    this.setState({ status: "starting" });
    this.cleanStaleLocks();

    try {
      const userAgent = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36";
      const puppeteerOptions: any = {
        headless: true,
        args: [
          "--no-sandbox",
          "--disable-setuid-sandbox",
          "--disable-dev-shm-usage",
          "--disable-gpu",
          "--no-zygote",
          "--no-first-run",
          "--disable-background-timer-throttling",
          "--disable-backgrounding-occluded-windows",
          "--disable-renderer-backgrounding",
          "--disable-blink-features=AutomationControlled",
          `--user-agent=${userAgent}`
        ]
      };

      if (env.PUPPETEER_EXECUTABLE_PATH) {
        puppeteerOptions.executablePath = env.PUPPETEER_EXECUTABLE_PATH;
      } else if (process.platform === "win32") {
        const winChromePaths = [
          "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
          "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe"
        ];
        for (const p of winChromePaths) {
          if (fs.existsSync(p)) {
            puppeteerOptions.executablePath = p;
            break;
          }
        }
      }

      this.client = new Client({
        authStrategy: new LocalAuth({
          clientId: env.WA_CLIENT_ID,
          dataPath: env.WA_DATA_DIR
        }),
        userAgent,
        authTimeoutMs: 60_000,
        puppeteer: puppeteerOptions,
        webVersionCache: env.WA_WEB_VERSION
          ? {
              type: "remote",
              remotePath: `https://raw.githubusercontent.com/wppconnect-team/wa-version/main/html/${env.WA_WEB_VERSION}.html`
            }
          : { type: "none" }
      });

      this.setupListeners();
      await this.client.initialize();
      this.startWatchdog();
    } catch (err: any) {
      this.isStarting = false;
      this.setState({ status: "disconnected", lastError: err?.message });
      await eventLog.record("error", "wa.error", `Failed to initialize WhatsApp client: ${err?.message}`);
      this.scheduleReconnect();
    } finally {
      this.isStarting = false;
    }
  }

  private setupListeners() {
    this.client.on("qr", (qr: string) => {
      this.setState({ status: "qr" });
      this.emit("qr", qr);
      logger.info("New WhatsApp QR code received");
    });

    this.client.on("authenticated", () => {
      this.setState({ status: "authenticating" });
      this.emit("authenticated");
      logger.info("WhatsApp client authenticated");
    });

    this.client.on("auth_failure", (msg: string) => {
      this.setState({ status: "auth_failure", lastError: msg });
      this.emit("auth_failure", msg);
      eventLog.record("error", "wa.auth_failure", `WhatsApp authentication failed: ${msg}`);
    });

    this.client.on("ready", () => {
      const info = this.client.info;
      const phone = info?.wid?.user || null;
      const pushname = info?.pushname || null;
      this.reconnectDelay = 10_000;
      this.consecutiveWatchdogFailures = 0;
      this.setState({
        status: "ready",
        phone,
        pushname,
        lastReadyAt: new Date(),
        lastError: null
      });
      this.emit("ready");
      eventLog.record("info", "wa.ready", `WhatsApp client is ready. Connected as +${phone}`);
    });

    this.client.on("disconnected", (reason: string) => {
      logger.warn({ reason }, "WhatsApp client disconnected");
      this.stopWatchdog();
      const isLogout = String(reason).toUpperCase().includes("LOGOUT");
      if (isLogout) {
        this.setState({ status: "disconnected", lastError: "Logged out from device" });
        this.emit("disconnected", reason);
        eventLog.record("warn", "wa.disconnected", "Logged out from WhatsApp. Rescan required.");
      } else {
        this.setState({ status: "disconnected", lastError: reason });
        this.emit("disconnected", reason);
        this.scheduleReconnect();
      }
    });

    const processedMsgIds = new Set<string>();

    const handleIncoming = async (msg: any, source: string) => {
      try {
        if (!msg) return;

        // Ignore messages sent by the companion bot itself
        if (msg.fromMe) return;

        const msgId = msg.id?._serialized || msg.id?.id;
        if (!msgId || processedMsgIds.has(msgId)) {
          return;
        }
        processedMsgIds.add(msgId);
        if (processedMsgIds.size > 2000) {
          const first = processedMsgIds.values().next().value;
          if (first) processedMsgIds.delete(first);
        }

        // Only 1:1 incoming messages, ignore status broadcast and groups
        if (msg.isStatus || msg.from?.includes("@g.us") || msg.from === "status@broadcast") {
          return;
        }

        logger.info(
          {
            source,
            from: msg.from,
            author: msg.author,
            type: msg.type,
            body: msg.body ? (msg.body.length > 60 ? msg.body.slice(0, 60) + "..." : msg.body) : ""
          },
          "Incoming WhatsApp message received"
        );

        let body = msg.body || msg.caption || msg._data?.body || "";
        let isMedia = false;
        let mediaType: string | undefined = undefined;

        if (msg.hasMedia) {
          isMedia = true;
          mediaType = msg.type || "media";
          if (!body) {
            body = `[${mediaType}]`;
          }
        }
        if (!body) {
          body = "[message]";
        }

        // Normalize sender number
        const senderNumber = (msg.from || "").replace(/\D/g, "");
        const ownerClean = env.OWNER_PHONE.replace(/\D/g, "");

        let isOwner = false;
        if (senderNumber === ownerClean) {
          isOwner = true;
        } else {
          try {
            const contact = await msg.getContact();
            const contactNumber = (contact?.number || "").replace(/\D/g, "");
            if (contactNumber === ownerClean) {
              isOwner = true;
            }
          } catch (e) {
            // ignore contact resolution errors
          }
        }

        if (!isOwner && msg.author) {
          const authorNumber = (msg.author || "").replace(/\D/g, "");
          if (authorNumber === ownerClean) {
            isOwner = true;
          }
        }

        // Single-user companion logic:
        // Any 1:1 direct message to Ananya is treated as the owner
        if (!isOwner && (msg.from?.endsWith("@lid") || msg.from?.endsWith("@c.us"))) {
          logger.info({ from: msg.from }, "Accepting 1:1 WhatsApp DM as owner");
          isOwner = true;
        }

        if (!isOwner) {
          logger.warn({ senderNumber, ownerClean, from: msg.from }, "Ignoring message from non-owner");
          return;
        }

        const event: InboundMessageEvent = {
          jid: msg.from,
          senderNumber: senderNumber || ownerClean,
          body,
          waMessageId: msgId,
          isMedia,
          mediaType,
          timestamp: new Date((msg.timestamp || Math.floor(Date.now() / 1000)) * 1000)
        };

        this.emit("message", event);
      } catch (err: any) {
        logger.error({ err }, "Error handling incoming WhatsApp message");
      }
    };

    this.client.on("message", (msg: any) => handleIncoming(msg, "message"));
    this.client.on("message_create", (msg: any) => handleIncoming(msg, "message_create"));
  }

  private scheduleReconnect() {
    if (this.reconnectTimeout) return;
    logger.info(`Scheduling WhatsApp reconnect in ${this.reconnectDelay / 1000}s...`);
    this.reconnectTimeout = setTimeout(async () => {
      this.reconnectTimeout = null;
      this.reconnectDelay = Math.min(this.reconnectDelay * 2, 300_000); // Max 5m
      await this.start();
    }, this.reconnectDelay);
  }

  private startWatchdog() {
    this.stopWatchdog();
    this.watchdogTimer = setInterval(async () => {
      if (this.state.status === "ready" && this.client) {
        try {
          const s = await this.client.getState();
          if (s === "CONNECTED") {
            this.consecutiveWatchdogFailures = 0;
          } else {
            this.consecutiveWatchdogFailures++;
          }
        } catch (e) {
          this.consecutiveWatchdogFailures++;
        }

        if (this.consecutiveWatchdogFailures >= 2) {
          logger.warn("Watchdog detected disconnected/unresponsive client twice. Restarting...");
          eventLog.record("warn", "wa.watchdog", "Restarting unresponsive WhatsApp client");
          this.consecutiveWatchdogFailures = 0;
          await this.stop();
          await this.start();
        }
      }
    }, 60_000);
  }

  private stopWatchdog() {
    if (this.watchdogTimer) {
      clearInterval(this.watchdogTimer);
      this.watchdogTimer = null;
    }
  }

  async stop(): Promise<void> {
    this.stopWatchdog();
    if (this.reconnectTimeout) {
      clearTimeout(this.reconnectTimeout);
      this.reconnectTimeout = null;
    }
    if (this.client) {
      try {
        await this.client.destroy();
      } catch (e) {
        // ignore
      }
      this.client = null;
    }
    this.setState({ status: "stopped" });
  }

  async logout(): Promise<void> {
    this.stopWatchdog();
    if (this.client) {
      try {
        await this.client.logout();
      } catch (e) {
        // ignore
      }
      try {
        await this.client.destroy();
      } catch (e) {
        // ignore
      }
      this.client = null;
    }
    this.cleanStaleLocks();
    // Wipe local session directory
    try {
      const sessionPath = path.join(path.resolve(env.WA_DATA_DIR), `session-${env.WA_CLIENT_ID}`);
      if (fs.existsSync(sessionPath)) {
        fs.rmSync(sessionPath, { recursive: true, force: true });
      }
    } catch (e) {
      logger.warn({ e }, "Error wiping session directory");
    }
    this.setState({ status: "stopped", phone: null, pushname: null });
    eventLog.record("info", "wa.logout", "WhatsApp session logged out and cleared");
  }

  async sendText(jid: string, text: string): Promise<{ waMessageId: string }> {
    if (this.state.status !== "ready" || !this.client) {
      throw new Error(`WhatsApp client not ready (current state: ${this.state.status})`);
    }
    const sent = await this.client.sendMessage(jid, text);
    return { waMessageId: sent.id?._serialized || sent.id?.id || String(Date.now()) };
  }

  async sendTyping(jid: string): Promise<void> {
    if (this.state.status !== "ready" || !this.client) return;
    try {
      const chat = await this.client.getChatById(jid);
      if (chat && chat.sendStateTyping) {
        await chat.sendStateTyping();
      }
    } catch (e) {
      // ignore typing state failures
    }
  }

  async markSeen(jid: string): Promise<void> {
    if (this.state.status !== "ready" || !this.client) return;
    try {
      const chat = await this.client.getChatById(jid);
      if (chat && chat.sendSeen) {
        await chat.sendSeen();
      }
    } catch (e) {
      // ignore mark seen failures
    }
  }

  getState(): WaStateInfo {
    return { ...this.state };
  }

  private setState(partial: Partial<WaStateInfo>) {
    this.state = { ...this.state, ...partial };
    this.emit("status", this.state);
  }
}
