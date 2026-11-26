import { EventEmitter } from "events";
import { InboundMessageEvent, WaStateInfo, WhatsAppProvider } from "./provider.js";
import { env } from "../env.js";
import { logger } from "../logger.js";
import { eventLog } from "../services/eventLog.js";

export class MockProvider extends EventEmitter implements WhatsAppProvider {
  private state: WaStateInfo = {
    status: "ready",
    phone: "919999988888",
    pushname: "Ananya (Mock)",
    lastReadyAt: new Date()
  };

  async start(): Promise<void> {
    this.state = {
      status: "ready",
      phone: "919999988888",
      pushname: "Ananya (Mock)",
      lastReadyAt: new Date()
    };
    this.emit("ready");
    this.emit("status", this.state);
    logger.info("Mock WhatsApp provider started in ready state");
  }

  async stop(): Promise<void> {
    this.state.status = "stopped";
    this.emit("status", this.state);
    logger.info("Mock WhatsApp provider stopped");
  }

  async logout(): Promise<void> {
    this.state = { status: "stopped", phone: null, pushname: null };
    this.emit("status", this.state);
    logger.info("Mock WhatsApp provider logged out");
  }

  async sendText(jid: string, text: string): Promise<{ waMessageId: string }> {
    const id = `mock-msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    logger.info({ jid, text, id }, "Mock WhatsApp sent message");
    this.emit("outbound", { jid, text, waMessageId: id, timestamp: new Date() });
    return { waMessageId: id };
  }

  async sendTyping(jid: string): Promise<void> {
    logger.debug({ jid }, "Mock typing state sent");
    this.emit("typing", { jid });
  }

  async markSeen(jid: string): Promise<void> {
    logger.debug({ jid }, "Mock mark seen");
    this.emit("seen", { jid });
  }

  getState(): WaStateInfo {
    return { ...this.state };
  }

  // Helper used by Simulator API to inject simulated incoming owner messages
  injectInboundMessage(body: string, isMedia = false, mediaType?: string) {
    const digitsOnly = env.OWNER_PHONE.replace(/\D/g, "");
    const jid = `${digitsOnly}@c.us`;
    const event: InboundMessageEvent = {
      jid,
      senderNumber: digitsOnly,
      body,
      waMessageId: `mock-in-${Date.now()}`,
      isMedia,
      mediaType,
      timestamp: new Date()
    };
    logger.info({ body, jid }, "Simulator injected inbound message");
    this.emit("message", event);
    return event;
  }
}
