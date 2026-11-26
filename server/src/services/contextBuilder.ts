import { eq, desc, and, gte, lte } from "drizzle-orm";
import { DateTime } from "luxon";
import { db } from "../db/client.js";
import { persona, ownerProfile, chats, messages, memories, conversationSummaries, dailyPlans, activities } from "../db/schema.js";
import { PersonaPromptContext } from "../prompts/persona.js";
import { AppSettings } from "../settings/schema.js";
import { dailyLifeService } from "./dailyLifeService.js";

export const contextBuilder = {
  async buildPersonaContext(chatId: string, settings: AppSettings): Promise<PersonaPromptContext> {
    const tz = settings.general.timezone;
    const now = DateTime.now().setZone(tz);

    // 1. Persona & Owner Profile
    const [activePersona] = await db.select().from(persona).where(eq(persona.isActive, true));
    const [owner] = await db.select().from(ownerProfile);
    const [chat] = await db.select().from(chats).where(eq(chats.id, chatId));

    // 2. Current Activity & Mood
    const currentActivityInfo = await dailyLifeService.getCurrentActivity(now.toJSDate());
    const currentActivity = currentActivityInfo
      ? `${currentActivityInfo.title} (${currentActivityInfo.details}) at ${currentActivityInfo.location}`
      : "relaxing at home";

    const todayDate = now.toISODate()!;
    const [todayPlan] = await db.select().from(dailyPlans).where(eq(dailyPlans.planDate, todayDate));
    const mood = todayPlan?.mood || "cheerful";

    // 3. Time since last inbound
    let timeSinceLastInbound = "unknown";
    if (chat?.lastInboundAt) {
      const diffMinutes = Math.max(0, Math.round((Date.now() - chat.lastInboundAt.getTime()) / 60_000));
      if (diffMinutes < 60) {
        timeSinceLastInbound = `${diffMinutes} minute(s)`;
      } else {
        const hours = Math.floor(diffMinutes / 60);
        timeSinceLastInbound = `${hours} hour(s)`;
      }
    }

    // 4. Core Memories (importance >= 4, up to maxCoreMemoriesInPrompt)
    const allActiveMemories = await db
      .select()
      .from(memories)
      .where(eq(memories.status, "active"))
      .orderBy(desc(memories.importance), desc(memories.updatedAt));

    const core = allActiveMemories
      .filter((m) => m.importance >= 4)
      .slice(0, settings.memory.maxCoreMemoriesInPrompt);

    const coreMemoriesStr = core
      .map((m) => `- [${m.category}]: ${m.content}`)
      .join("\n");

    // 5. Event Memories (upcoming in N days or last 2 days)
    const startEventCutoff = now.minus({ days: 2 }).toJSDate();
    const endEventCutoff = now.plus({ days: settings.memory.upcomingEventDays }).toJSDate();

    const eventMems = allActiveMemories.filter(
      (m) => m.eventAt && m.eventAt >= startEventCutoff && m.eventAt <= endEventCutoff
    );

    const eventMemoriesStr = eventMems
      .map((m) => {
        const dStr = DateTime.fromJSDate(m.eventAt!).setZone(tz).toFormat("yyyy-MM-dd HH:mm");
        return `- (${dStr}): ${m.content}`;
      })
      .join("\n");

    // 6. Latest conversation summary
    const [latestSummary] = await db
      .select()
      .from(conversationSummaries)
      .where(eq(conversationSummaries.chatId, chatId))
      .orderBy(desc(conversationSummaries.createdAt))
      .limit(1);

    // 7. Recent openers from her last 5 outbound messages
    const recentOutbound = await db
      .select()
      .from(messages)
      .where(and(eq(messages.chatId, chatId), eq(messages.direction, "out")))
      .orderBy(desc(messages.createdAt))
      .limit(5);

    const recentOpeners = recentOutbound
      .map((m) => {
        const firstLine = m.body.split("\n")[0].trim();
        return firstLine.slice(0, 30);
      })
      .filter(Boolean);

    return {
      persona: {
        name: activePersona?.name || "Ananya",
        age: activePersona?.age || 25,
        occupation: activePersona?.occupation || "Software Engineer",
        city: activePersona?.city || "Pune",
        employerFictional: activePersona?.employerFictional || "Nexora Tech",
        personality: activePersona?.personality || "Warm, playful and caring",
        background: activePersona?.background || "Lives in Pune, works in tech",
        interests: activePersona?.interests || ["music", "chai"],
        cast: (activePersona?.cast as any[]) || [],
        speakingStyle: activePersona?.speakingStyle || "Casual Hinglish",
        boundaries: activePersona?.boundaries || "Non-explicit",
        contentLevel: activePersona?.contentLevel || "romantic_pg13"
      },
      owner: {
        displayName: owner?.displayName || "Ayush",
        nickname: owner?.nickname || "Ayush"
      },
      localDateTime: now.toFormat("yyyy-MM-dd HH:mm"),
      weekday: now.toFormat("cccc"),
      currentActivity,
      mood,
      timeSinceLastInbound,
      coreMemories: coreMemoriesStr,
      eventMemories: eventMemoriesStr,
      summary: latestSummary?.summary || "",
      recentOpeners,
      maxBubbles: settings.replies.maxBubbles
    };
  }
};
