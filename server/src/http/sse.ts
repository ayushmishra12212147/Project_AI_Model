import { Response } from "express";

interface SSEClient {
  id: string;
  res: Response;
}

export class SseChannel {
  private clients: Map<string, Response> = new Map();
  private heartbeatTimer: NodeJS.Timeout | null = null;

  constructor() {
    this.startHeartbeat();
  }

  private startHeartbeat() {
    this.heartbeatTimer = setInterval(() => {
      for (const [id, res] of this.clients.entries()) {
        try {
          res.write(": heartbeat\n\n");
        } catch (e) {
          this.clients.delete(id);
        }
      }
    }, 25_000);
  }

  addClient(res: Response): string {
    const id = `sse-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders?.();

    // Initial greeting
    res.write(`: connected ${id}\n\n`);

    this.clients.set(id, res);

    res.on("close", () => {
      this.clients.delete(id);
    });

    return id;
  }

  broadcast(event: string, data: any) {
    const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const [id, res] of this.clients.entries()) {
      try {
        res.write(payload);
      } catch (err) {
        this.clients.delete(id);
      }
    }
  }

  close() {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
    }
    for (const res of this.clients.values()) {
      try {
        res.end();
      } catch (e) {}
    }
    this.clients.clear();
  }
}

export const waSseChannel = new SseChannel();
export const simulatorSseChannel = new SseChannel();
