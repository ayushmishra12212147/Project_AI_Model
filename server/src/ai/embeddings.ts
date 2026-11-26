import { ai } from "./index.js";
import { env } from "../env.js";
import { logger } from "../logger.js";

export async function computeEmbedding(text: string): Promise<number[] | null> {
  if (!env.EMBEDDINGS_ENABLED) {
    return null;
  }
  try {
    const result = await ai.embed([text]);
    return result[0] || null;
  } catch (err) {
    logger.warn({ err }, "Failed to generate embedding");
    return null;
  }
}
