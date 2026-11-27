import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import { AiProvider, GenerateJsonRequest, GenerateTextRequest } from "./types.js";
import { env } from "../env.js";
import { eventLog } from "../services/eventLog.js";
import { logger } from "../logger.js";

export class GeminiProvider implements AiProvider {
  readonly name = "gemini";
  private client: GoogleGenAI;

  constructor() {
    this.client = new GoogleGenAI({
      apiKey: env.GEMINI_API_KEY || "mock-key"
    });
  }

  private getModel(type: "main" | "cheap" = "main"): string {
    return type === "cheap" ? env.GEMINI_MODEL_CHEAP : env.GEMINI_MODEL;
  }

  async generateText(req: GenerateTextRequest): Promise<string> {
    const model = this.getModel(req.model);
    const msgs = req.messages || [{ role: "user", content: (req as any).prompt || "" }];
    const contents = msgs.map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.content }]
    }));

    const response = await this.client.models.generateContent({
      model,
      contents,
      config: {
        systemInstruction: req.system,
        temperature: req.temperature ?? 0.9,
        maxOutputTokens: req.maxTokens ?? 400
      }
    });

    await eventLog.record("debug", "ai.usage", "Gemini token usage", {
      provider: "gemini",
      model
    });

    return response.text || "";
  }

  async generateJson<T>(req: GenerateJsonRequest<T>): Promise<T> {
    const model = this.getModel(req.model);
    const msgs = req.messages || [{ role: "user", content: (req as any).prompt || "" }];
    const contents = msgs.map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.content }]
    }));

    const response = await this.client.models.generateContent({
      model,
      contents,
      config: {
        systemInstruction: `${req.system}\n\nReturn strictly valid JSON only.`,
        responseMimeType: "application/json",
        temperature: req.temperature ?? 0.9,
        maxOutputTokens: req.maxTokens ?? 600
      }
    });

    const raw = response.text || "{}";
    try {
      const parsed = JSON.parse(raw);
      return req.schema.parse(parsed);
    } catch (err) {
      logger.warn({ err, raw }, "Gemini JSON validation failed, retrying repair");
      const repairResponse = await this.client.models.generateContent({
        model,
        contents: [
          ...contents,
          { role: "model", parts: [{ text: raw }] },
          { role: "user", parts: [{ text: "Fix this JSON so it matches the requested schema exactly. JSON only:" }] }
        ],
        config: {
          responseMimeType: "application/json",
          temperature: 0.1
        }
      });
      const repaired = JSON.parse(repairResponse.text || "{}");
      return req.schema.parse(repaired);
    }
  }
}
