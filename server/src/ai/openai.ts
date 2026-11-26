import OpenAI from "openai";
import { z } from "zod";
import { AiProvider, GenerateJsonRequest, GenerateTextRequest } from "./types.js";
import { env } from "../env.js";
import { eventLog } from "../services/eventLog.js";
import { logger } from "../logger.js";

export class OpenAiProvider implements AiProvider {
  readonly name = "openai";
  private client: OpenAI;

  constructor() {
    this.client = new OpenAI({
      apiKey: env.OPENAI_API_KEY || "mock-key",
      timeout: 30_000
    });
  }

  private getModel(type: "main" | "cheap" = "main"): string {
    return type === "cheap" ? env.OPENAI_MODEL_CHEAP : env.OPENAI_MODEL;
  }

  async generateText(req: GenerateTextRequest): Promise<string> {
    const model = this.getModel(req.model);
    const messages: OpenAI.Chat.ChatCompletionMessageParam[] = [
      { role: "system", content: req.system },
      ...req.messages.map((m) => ({ role: m.role, content: m.content }))
    ];

    const response = await this.client.chat.completions.create({
      model,
      messages,
      temperature: req.temperature ?? 0.9,
      max_tokens: req.maxTokens ?? 400
    });

    const usage = response.usage;
    if (usage) {
      await eventLog.record("debug", "ai.usage", "OpenAI token usage", {
        provider: "openai",
        model,
        promptTokens: usage.prompt_tokens,
        completionTokens: usage.completion_tokens,
        totalTokens: usage.total_tokens
      });
    }

    return response.choices[0]?.message?.content || "";
  }

  async generateJson<T>(req: GenerateJsonRequest<T>): Promise<T> {
    const model = this.getModel(req.model);
    const messages: OpenAI.Chat.ChatCompletionMessageParam[] = [
      { role: "system", content: `${req.system}\n\nIMPORTANT: Respond with valid JSON only. Do not add markdown backticks or commentary.` },
      ...req.messages.map((m) => ({ role: m.role, content: m.content }))
    ];

    const response = await this.client.chat.completions.create({
      model,
      messages,
      temperature: req.temperature ?? 0.9,
      max_tokens: req.maxTokens ?? 600,
      response_format: { type: "json_object" }
    });

    const content = response.choices[0]?.message?.content || "{}";
    const usage = response.usage;
    if (usage) {
      await eventLog.record("debug", "ai.usage", "OpenAI token usage", {
        provider: "openai",
        model,
        promptTokens: usage.prompt_tokens,
        completionTokens: usage.completion_tokens,
        totalTokens: usage.total_tokens
      });
    }

    try {
      const parsed = JSON.parse(content);
      return req.schema.parse(parsed);
    } catch (err) {
      logger.warn({ err, content }, "JSON parse/validation failed, attempting repair retry");
      // Repair retry
      const repairMessages: OpenAI.Chat.ChatCompletionMessageParam[] = [
        ...messages,
        { role: "assistant", content },
        {
          role: "user",
          content: "The previous output was invalid JSON or did not match the expected schema. Please output strictly valid JSON conforming to the schema."
        }
      ];

      const repairResponse = await this.client.chat.completions.create({
        model,
        messages: repairMessages,
        temperature: 0.2,
        response_format: { type: "json_object" }
      });

      const repaired = JSON.parse(repairResponse.choices[0]?.message?.content || "{}");
      return req.schema.parse(repaired);
    }
  }

  async embed(texts: string[]): Promise<number[][]> {
    const response = await this.client.embeddings.create({
      model: env.EMBEDDING_MODEL,
      input: texts
    });
    return response.data.map((d) => d.embedding);
  }
}
