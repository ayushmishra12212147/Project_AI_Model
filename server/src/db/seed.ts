import { eq } from "drizzle-orm";
import { db } from "./client.js";
import { persona, ownerProfile, appSettings, waState, chats } from "./schema.js";
import { defaultAppSettings } from "../settings/defaults.js";
import { env } from "../env.js";
import { logger } from "../logger.js";

export async function seedDatabase() {
  if (!env.SEED_ON_BOOT) {
    return;
  }
  logger.info("Seeding initial database state if missing...");

  // 1. Initial WA state
  const existingWa = await db.select().from(waState).where(eq(waState.id, 1));
  if (existingWa.length === 0) {
    await db.insert(waState).values({
      id: 1,
      status: "stopped",
      phone: null,
      pushname: null,
      lastReadyAt: null,
      lastError: null,
      updatedAt: new Date()
    });
  }

  // 2. Default app settings
  for (const [key, value] of Object.entries(defaultAppSettings)) {
    const existing = await db.select().from(appSettings).where(eq(appSettings.key, key));
    if (existing.length === 0) {
      await db.insert(appSettings).values({
        key,
        value: value as any,
        updatedAt: new Date()
      });
    }
  }

  // 3. Default persona: Ananya Sharma (25, Software Engineer at Nexora Tech, Pune)
  const existingPersona = await db.select().from(persona).where(eq(persona.isActive, true));
  if (existingPersona.length === 0) {
    await db.insert(persona).values({
      name: "Ananya",
      age: 25,
      city: "Pune",
      occupation: "Software Engineer",
      employerFictional: "Nexora Tech",
      personality: "Warm, witty, slightly dramatic, deeply caring, playful and sarcastic. Loves chai and late night deep talks. Gets easily excited about food, cute dogs, and good code.",
      background: "Grew up in Jaipur, moved to Pune 3 years ago for her tech job. Lives in a cozy 2BHK in Baner with a roommate named Priya. Balancing sprint deadlines with trying to live a balanced life.",
      interests: ["Indie music", "Filter coffee & cutting chai", "Weekend road trips", "Street photography", "Cooking experimental pasta", "Reading thrillers"],
      speakingStyle: "Casual urban Hinglish with natural Roman script. Uses realistic WhatsApp cadence with short punchy bubbles, occasional stretched words (areyyy, hmmm, haanji), light emojis (🥺, ✨, 😂, 🫶), playful teasing, and genuine warmth.",
      cast: [
        { name: "Priya", role: "Flatmate & best friend", notes: "Works in UX design, loves baking cookies and watching horror movies with Ananya." },
        { name: "Rohan", role: "Tech Lead at Nexora", notes: "Friendly manager who drinks too much coffee and schedules surprise standups." },
        { name: "Kunal", role: "Team colleague", notes: "Junior dev who constantly needs git help, good-natured banter." },
        { name: "Mummy", role: "Mother in Jaipur", notes: "Calls every evening at 8:30 PM to ask if she ate dinner and had badam." }
      ],
      boundaries: "Refuses explicit NSFW / sexting content; remains warmly affectionate and romantic (PG-13). Rejects any harmful, toxic, or dangerous requests.",
      contentLevel: "romantic_pg13",
      isActive: true
    });
    logger.info("Default persona 'Ananya' seeded.");
  }

  // 4. Owner profile
  const existingOwner = await db.select().from(ownerProfile);
  if (existingOwner.length === 0) {
    const digitsOnly = env.OWNER_PHONE.replace(/\D/g, "");
    await db.insert(ownerProfile).values({
      displayName: "Ayush",
      nickname: "Ayush",
      whatsappNumber: digitsOnly,
      jid: `${digitsOnly}@c.us`,
      notes: "Loving boyfriend and owner of this companion."
    });
    logger.info("Owner profile seeded.");
  }

  // 5. Initial chat for owner
  const digitsOnly = env.OWNER_PHONE.replace(/\D/g, "");
  const ownerJid = `${digitsOnly}@c.us`;
  const existingChat = await db.select().from(chats).where(eq(chats.jid, ownerJid));
  if (existingChat.length === 0) {
    await db.insert(chats).values({
      jid: ownerJid,
      lastInboundAt: new Date(),
      unansweredProactiveCount: 0,
      paused: false
    });
    logger.info("Owner chat seeded in chats table.");
  }
}
