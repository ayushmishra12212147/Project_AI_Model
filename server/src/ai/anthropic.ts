import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { AiProvider, GenerateJsonRequest, GenerateTextRequest } from "./types.js";
import { env } from "../env.js";
import { eventLog } from "../services/eventLog.js";
import { logger } from "../logger.js";

export class AnthropicProvider implements AiProvider {
  readonly name = "anthropic";
  private client: Anthropic;

  constructor() {
    this.client = new Anthropic({
      apiKey: env.ANTHROPIC_API_KEY || "mock-key",
      timeout: 30_000
    });
  }

  private getModel(type: "main" | "cheap" = "main"): string {
    return type === "cheap" ? env.ANTHROPIC_MODEL_CHEAP : env.ANTHROPIC_MODEL;
  }

  async generateText(req: GenerateTextRequest): Promise<string> {
    const model = this.getModel(req.model);
    const messages = req.messages.map((m) => ({
      role: m.role as "user" | "assistant",
      content: m.content
    }));

    const response = await this.client.messages.create({
      model,
      system: req.system,
      messages,
      temperature: req.temperature ?? 0.9,
      max_tokens: req.maxTokens ?? 400
    });

    const block = response.content[0];
    const text = block && "text" in block ? block.text : "";

    await eventLog.record("debug", "ai.usage", "Anthropic token usage", {
      provider: "anthropic",
      model,
      promptTokens: response.usage.input_tokens,
      completionTokens: response.usage.output_tokens,
      totalTokens: response.usage.input_tokens + response.usage.output_tokens
    });

    return text;
  }

  async generateJson<T>(req: GenerateJsonRequest<T>): Promise<T> {
    const model = this.getModel(req.model);
    const system = `${req.system}\n\nIMPORTANT: Respond with pure JSON only matching the schema. No markdown formatting, no codeblocks, no explanations.`;
    const messages = req.messages.map((m) => ({
      role: m.role as "user" | "assistant",
      content: m.content
    }));

    const response = await this.client.messages.create({
      model,
      system,
      messages,
      temperature: req.temperature ?? 0.9,
      max_tokens: req.maxTokens ?? 600
    });

    const block = response.content[0];
    const text = (block && "text" in block ? block.text : "").trim();
    // Strip backticks if any
    const cleanJson = text.replace(/^```(json)?\n?/, "").replace(/\n?```$/, "");

    try {
      const parsed = JSON.parse(cleanJson);
      return req.schema.parse(parsed);
    } catch (err) {
      logger.warn({ err, text }, "Anthropic JSON parse failed, retrying repair");
      const repair = await this.client.messages.create({
        model,
        messages: [
          ...messages,
          { role: "assistant", content: text },
          { role: "user", content: "The JSON was malformed or failed schema validation. Return valid JSON only:" }
        ],
        max_tokens: req.maxTokens ?? 600,
        temperature: 0.1
      });
      const repairBlock = repair.content[0];
      const repairText = repairBlock && "text" in repairBlock ? repairBlock.text.trim() : "";
      const cleanRepair = repairText.replace(/^```(json)?\n?/, "").replace(/\n?```$/, "");
      return req.schema.parse(JSON.parse(cleanRepair));
    }
  }
}
