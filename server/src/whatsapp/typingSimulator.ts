import { env } from "../env.js";

/**
 * Calculates typing simulation duration based on text length and DELAY_SCALE.
 * clamp(chars * 45–80 ms, 0.8 s, 8 s) * random(0.8–1.3) * DELAY_SCALE
 */
export function calculateTypingDurationMs(text: string, delayScale: number = env.DELAY_SCALE): number {
  const chars = text.length;
  const msPerChar = 45 + Math.random() * 35; // 45..80 ms
  const baseMs = chars * msPerChar;
  const clamped = Math.max(800, Math.min(8000, baseMs));
  const jitterFactor = 0.8 + Math.random() * 0.5; // 0.8..1.3
  const finalMs = clamped * jitterFactor * delayScale;
  return Math.max(300, Math.round(finalMs));
}

export async function simulateTyping(
  sendTypingFn: () => Promise<void>,
  text: string,
  delayScale: number = env.DELAY_SCALE
): Promise<void> {
  const durationMs = calculateTypingDurationMs(text, delayScale);
  await sendTypingFn();

  // If typing takes more than 15 seconds (e.g. at DELAY_SCALE 1 with long text), renew typing every 15s
  const intervalMs = 15_000;
  if (durationMs > intervalMs) {
    const elapsed = 0;
    const typingInterval = setInterval(() => {
      sendTypingFn().catch(() => {});
    }, intervalMs);

    await new Promise((res) => setTimeout(res, durationMs));
    clearInterval(typingInterval);
  } else {
    await new Promise((res) => setTimeout(res, durationMs));
  }
}
