import { EventEmitter } from "events";

export type WaConnectionStatus =
  | "stopped"
  | "starting"
  | "qr"
  | "authenticating"
  | "ready"
  | "disconnected"
  | "auth_failure";

export interface WaStateInfo {
  status: WaConnectionStatus;
  phone?: string | null;
  pushname?: string | null;
  lastReadyAt?: Date | null;
  lastError?: string | null;
}

export interface InboundMessageEvent {
  jid: string;
  senderNumber: string;
  body: string;
  waMessageId: string;
  isMedia: boolean;
  mediaType?: string;
  timestamp: Date;
}

export interface WhatsAppProvider extends EventEmitter {
  start(): Promise<void>;
  stop(): Promise<void>;
  logout(): Promise<void>;
  sendText(jid: string, text: string): Promise<{ waMessageId: string }>;
  sendTyping(jid: string): Promise<void>;
  markSeen(jid: string): Promise<void>;
  getState(): WaStateInfo;
}
