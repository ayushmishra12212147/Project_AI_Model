import {
  pgTable,
  text,
  integer,
  boolean,
  timestamp,
  jsonb,
  uuid,
  date,
  index,
  customType
} from "drizzle-orm/pg-core";

// Vector custom type for pgvector if enabled
const vector = customType<{ data: number[] }>({
  dataType() {
    return "vector(1536)";
  },
  toDriver(value: number[]): string {
    return `[${value.join(",")}]`;
  },
  fromDriver(value: unknown): number[] {
    if (typeof value === "string") {
      return JSON.parse(value.replace(/^{|}$/g, (m) => (m === "{" ? "[" : "]")));
    }
    return value as number[];
  }
});

export const appSettings = pgTable("app_settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull()
});

export const persona = pgTable("persona", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  age: integer("age").notNull(),
  city: text("city").notNull(),
  occupation: text("occupation").notNull(),
  employerFictional: text("employer_fictional").notNull(),
  personality: text("personality").notNull(),
  background: text("background").notNull(),
  interests: text("interests").array().notNull(),
  speakingStyle: text("speaking_style").notNull(),
  cast: jsonb("cast").notNull(), // [{name, role, notes}]
  boundaries: text("boundaries").notNull(),
  contentLevel: text("content_level").default("romantic_pg13").notNull(),
  isActive: boolean("is_active").default(true).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull()
});

export const ownerProfile = pgTable("owner_profile", {
  id: uuid("id").primaryKey().defaultRandom(),
  displayName: text("display_name").notNull(),
  nickname: text("nickname").notNull(),
  whatsappNumber: text("whatsapp_number").notNull(),
  jid: text("jid").notNull(),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull()
});

export const chats = pgTable("chats", {
  id: uuid("id").primaryKey().defaultRandom(),
  jid: text("jid").unique().notNull(),
  lastInboundAt: timestamp("last_inbound_at", { withTimezone: true }),
  lastOutboundAt: timestamp("last_outbound_at", { withTimezone: true }),
  lastProactiveAt: timestamp("last_proactive_at", { withTimezone: true }),
  unansweredProactiveCount: integer("unanswered_proactive_count").default(0).notNull(),
  paused: boolean("paused").default(false).notNull(),
  lastSeenMarkedAt: timestamp("last_seen_marked_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull()
});

export const messages = pgTable(
  "messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    chatId: uuid("chat_id")
      .references(() => chats.id, { onDelete: "cascade" })
      .notNull(),
    direction: text("direction").notNull(), // 'in' | 'out'
    kind: text("kind").notNull(), // 'user' | 'reply' | 'proactive' | 'activity' | 'followup' | 'system'
    body: text("body").notNull(),
    waMessageId: text("wa_message_id"),
    status: text("status").notNull(), // 'received' | 'sent' | 'failed' | 'dry_run'
    processed: boolean("processed").default(false).notNull(),
    memoryProcessed: boolean("memory_processed").default(false).notNull(),
    meta: jsonb("meta"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull()
  },
  (table) => [
    index("chat_id_created_at_idx").on(table.chatId, table.createdAt)
  ]
);

export const memories = pgTable("memories", {
  id: uuid("id").primaryKey().defaultRandom(),
  category: text("category").notNull(), // 'personal' | 'preference' | 'work' | 'event' | 'conversation' | 'relationship' | 'inside_joke'
  content: text("content").notNull(),
  importance: integer("importance").notNull(), // 1 to 5
  eventAt: timestamp("event_at", { withTimezone: true }),
  status: text("status").default("active").notNull(), // 'active' | 'archived'
  sourceMessageIds: uuid("source_message_ids").array(),
  embedding: vector("embedding"),
  lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull()
});

export const conversationSummaries = pgTable("conversation_summaries", {
  id: uuid("id").primaryKey().defaultRandom(),
  chatId: uuid("chat_id")
    .references(() => chats.id, { onDelete: "cascade" })
    .notNull(),
  throughMessageId: uuid("through_message_id"),
  summary: text("summary").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull()
});

export const storylines = pgTable("storylines", {
  id: uuid("id").primaryKey().defaultRandom(),
  text: text("text").notNull(),
  status: text("status").default("active").notNull(), // 'active' | 'resolved'
  startedOn: date("started_on").notNull(),
  resolvesOn: date("resolves_on"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull()
});

export const dailyPlans = pgTable("daily_plans", {
  id: uuid("id").primaryKey().defaultRandom(),
  planDate: date("plan_date").unique().notNull(),
  dayType: text("day_type").notNull(), // 'office' | 'wfh' | 'leave' | 'weekend_out' | 'weekend_home' | 'holiday'
  mood: text("mood").notNull(),
  summary: text("summary").notNull(),
  endOfDaySummary: text("end_of_day_summary"),
  source: text("source").notNull(), // 'llm' | 'fallback'
  raw: jsonb("raw").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull()
});

export const activities = pgTable("activities", {
  id: uuid("id").primaryKey().defaultRandom(),
  planId: uuid("plan_id")
    .references(() => dailyPlans.id, { onDelete: "cascade" })
    .notNull(),
  startAt: timestamp("start_at", { withTimezone: true }).notNull(),
  endAt: timestamp("end_at", { withTimezone: true }).notNull(),
  kind: text("kind").notNull(), // 'sleep' | 'wake' | 'getting_ready' | 'commute' | 'work' | ...
  title: text("title").notNull(),
  details: text("details").notNull(),
  location: text("location").notNull(),
  people: text("people").array().notNull(),
  announce: boolean("announce").default(false).notNull(),
  announcedAt: timestamp("announced_at", { withTimezone: true })
});

export const scheduledMessages = pgTable(
  "scheduled_messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    kind: text("kind").notNull(), // 'reply' | 'activity' | 'initiation' | 'followup'
    subkind: text("subkind"),
    dueAt: timestamp("due_at", { withTimezone: true }).notNull(),
    status: text("status").default("pending").notNull(), // 'pending' | 'sent' | 'skipped' | 'cancelled' | 'failed'
    skipReason: text("skip_reason"),
    postponeCount: integer("postpone_count").default(0).notNull(),
    activityId: uuid("activity_id"),
    memoryId: uuid("memory_id"),
    payload: jsonb("payload"),
    bossJobId: text("boss_job_id"),
    sentMessageIds: uuid("sent_message_ids").array(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull()
  },
  (table) => [
    index("scheduled_status_due_at_idx").on(table.status, table.dueAt)
  ]
);

export const botEvents = pgTable("bot_events", {
  id: uuid("id").primaryKey().defaultRandom(),
  ts: timestamp("ts", { withTimezone: true }).defaultNow().notNull(),
  level: text("level").notNull(), // 'debug' | 'info' | 'warn' | 'error'
  type: text("type").notNull(),
  message: text("message").notNull(),
  data: jsonb("data")
});

export const waState = pgTable("wa_state", {
  id: integer("id").primaryKey().default(1),
  status: text("status").notNull(), // 'stopped' | 'starting' | 'qr' | 'authenticating' | 'ready' | 'disconnected' | 'auth_failure'
  phone: text("phone"),
  pushname: text("pushname"),
  lastReadyAt: timestamp("last_ready_at", { withTimezone: true }),
  lastError: text("last_error"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull()
});
