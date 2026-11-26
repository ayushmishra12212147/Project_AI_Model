import { EventEmitter } from "events";
import { eq } from "drizzle-orm";
import { WhatsAppProvider, WaStateInfo } from "./provider.js";
import { WwebjsProvider } from "./wwebjsProvider.js";
import { MockProvider } from "./mockProvider.js";
import { db } from "../db/client.js";
import { waState } from "../db/schema.js";
import { env } from "../env.js";
import { logger } from "../logger.js";

class WaManager extends EventEmitter {
  private provider: WhatsAppProvider;
  private currentQr: string | null = null;

  constructor() {
    super();
    if (env.WA_PROVIDER === "mock") {
      this.provider = new MockProvider();
    } else {
      this.provider = new WwebjsProvider();
    }

    this.bindProviderEvents();
  }

  private bindProviderEvents() {
    this.provider.on("qr", (qr: string) => {
      this.currentQr = qr;
      this.persistState();
      this.emit("qr", qr);
    });

    this.provider.on("ready", () => {
      this.currentQr = null;
      this.persistState();
      this.emit("ready");
    });

    this.provider.on("status", (state: WaStateInfo) => {
      if (state.status === "ready") {
        this.currentQr = null;
      }
      this.persistState();
      this.emit("status", state);
    });

    this.provider.on("auth_failure", (err: string) => {
      this.currentQr = null;
      this.persistState();
      this.emit("auth_failure", err);
    });

    this.provider.on("disconnected", (reason: string) => {
      this.persistState();
      this.emit("disconnected", reason);
    });
  }

  private async persistState() {
    try {
      const state = this.provider.getState();
      await db
        .insert(waState)
        .values({
          id: 1,
          status: state.status,
          phone: state.phone || null,
          pushname: state.pushname || null,
          lastReadyAt: state.lastReadyAt || null,
          lastError: state.lastError || null,
          updatedAt: new Date()
        })
        .onConflictDoUpdate({
          target: waState.id,
          set: {
            status: state.status,
            phone: state.phone || null,
            pushname: state.pushname || null,
            lastReadyAt: state.lastReadyAt || null,
            lastError: state.lastError || null,
            updatedAt: new Date()
          }
        });
    } catch (err) {
      logger.error({ err }, "Failed to persist WhatsApp state to DB");
    }
  }

  getProvider(): WhatsAppProvider {
    return this.provider;
  }

  getCurrentQr(): string | null {
    return this.currentQr;
  }

  getState(): WaStateInfo {
    return this.provider.getState();
  }

  async start(): Promise<void> {
    await this.provider.start();
  }

  async stop(): Promise<void> {
    this.currentQr = null;
    await this.provider.stop();
    await this.persistState();
  }

  async restart(): Promise<void> {
    await this.stop();
    await this.start();
  }

  async logout(): Promise<void> {
    this.currentQr = null;
    await this.provider.logout();
    await this.persistState();
  }
}

export const waManager = new WaManager();
