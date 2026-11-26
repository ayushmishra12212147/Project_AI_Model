import { z } from "zod";

export type Role = "user" | "assistant";

export interface ChatMessage {
  role: Role;
  content: string;
}

export interface GenerateTextRequest {
  system: string;
  messages: ChatMessage[];
  temperature?: number;
  maxTokens?: number;
  model?: "main" | "cheap";
}

export interface GenerateJsonRequest<T = any> extends GenerateTextRequest {
  schema: z.ZodType<T, any, any>;
}

export interface AiUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  model: string;
  provider: string;
}

export interface AiProvider {
  readonly name: string;
  generateText(req: GenerateTextRequest): Promise<string>;
  generateJson<T>(req: GenerateJsonRequest<T>): Promise<T>;
  embed?(texts: string[]): Promise<number[][]>;
}
