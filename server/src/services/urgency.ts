export function classifyUrgency(
  messages: Array<{ body: string; timestamp: Date }>
): "urgent" | "normal" {
  if (messages.length === 0) return "normal";

  const urgentRegex =
    /\b(urgent|emergency|help|jaldi|please reply|reply karo|call|accident|hospital|sick|tabiyat|bahut zaruri|important|asap|911|112)\b/i;

  for (const m of messages) {
    if (urgentRegex.test(m.body)) {
      return "urgent";
    }
    if (m.body.trim().endsWith("??")) {
      return "urgent";
    }
  }

  // Check >= 3 messages within 60s with '?' or '!!'
  if (messages.length >= 3) {
    const sorted = [...messages].sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
    let windowCount = 0;
    for (let i = 0; i < sorted.length; i++) {
      const current = sorted[i];
      const hasPunctuation = current.body.includes("?") || current.body.includes("!!");
      if (!hasPunctuation) continue;

      let count = 1;
      for (let j = i + 1; j < sorted.length; j++) {
        const next = sorted[j];
        const diffMs = next.timestamp.getTime() - current.timestamp.getTime();
        if (diffMs <= 60_000 && (next.body.includes("?") || next.body.includes("!!"))) {
          count++;
        }
      }
      if (count >= 3) {
        return "urgent";
      }
    }
  }

  return "normal";
}
