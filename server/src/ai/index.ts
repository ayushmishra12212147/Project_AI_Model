import { z } from "zod";
import { AiProvider, GenerateJsonRequest, GenerateTextRequest } from "./types.js";
import { OpenAiProvider } from "./openai.js";
import { GeminiProvider } from "./gemini.js";
import { AnthropicProvider } from "./anthropic.js";
import { settingsService } from "../settings/settingsService.js";
import { env } from "../env.js";
import { eventLog } from "../services/eventLog.js";
import { logger } from "../logger.js";

class ResilientAiFactory implements AiProvider {
  readonly name = "resilient-ai";
  private providers: Record<string, AiProvider> = {};

  private getProviderInstance(name: string): AiProvider {
    if (!this.providers[name]) {
      if (name === "gemini") this.providers[name] = new GeminiProvider();
      else if (name === "anthropic") this.providers[name] = new AnthropicProvider();
      else this.providers[name] = new OpenAiProvider();
    }
    return this.providers[name];
  }

  private async getActiveProvider(): Promise<AiProvider> {
    const settings = await settingsService.get();
    const chosen = settings.ai.provider || env.AI_PROVIDER || "openai";
    return this.getProviderInstance(chosen);
  }

  private async executeWithRetry<R>(fn: (p: AiProvider) => Promise<R>): Promise<R> {
    const provider = await this.getActiveProvider();
    let attempt = 0;
    const maxRetries = 3;
    let delayMs = 1000;

    while (attempt <= maxRetries) {
      try {
        return await fn(provider);
      } catch (err: any) {
        attempt++;
        const status =
          err?.status ||
          err?.statusCode ||
          (String(err?.message || "").includes("503") ? 503 :
           String(err?.message || "").includes("429") ? 429 : 0);
        const isRetryable =
          status === 429 ||
          status >= 500 ||
          err?.code === "ETIMEDOUT" ||
          err?.name === "TimeoutError" ||
          String(err?.message || "").toLowerCase().includes("demand");

        if (attempt <= maxRetries && isRetryable) {
          logger.warn({ err: err?.message, attempt, delayMs }, `AI call failed, retrying in ${delayMs}ms`);
          await new Promise((res) => setTimeout(res, delayMs));
          delayMs *= 2;
        } else {
          await eventLog.record("error", "ai.error", `AI execution failed after ${attempt} attempts: ${err?.message}`, {
            error: String(err)
          });
          throw err;
        }
      }
    }
    throw new Error("AI call failed after retries");
  }

  async generateText(req: GenerateTextRequest): Promise<string> {
    return this.executeWithRetry((p) => p.generateText(req));
  }

  async generateJson<T>(req: GenerateJsonRequest<T>): Promise<T> {
    return this.executeWithRetry((p) => p.generateJson(req));
  }

  async embed(texts: string[]): Promise<number[][]> {
    const provider = await this.getActiveProvider();
    if (provider.embed) {
      return provider.embed(texts);
    }
    throw new Error(`Embedding not implemented for provider ${provider.name}`);
  }
}

export const ai = new ResilientAiFactory();
