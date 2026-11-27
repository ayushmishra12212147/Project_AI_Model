import { queryClient } from "./client.js";
import { logger } from "../logger.js";

export async function runMigrations() {
  logger.info("Running database migrations/checks...");
  try {
    // 1. Extensions
    await queryClient.unsafe("CREATE EXTENSION IF NOT EXISTS pgcrypto;");
    try {
      await queryClient.unsafe("CREATE EXTENSION IF NOT EXISTS vector;");
    } catch (e) {
      logger.warn("pgvector extension not available; proceeding without vector embeddings support.");
    }

    // 2. Tables
    await queryClient.unsafe(`
      CREATE TABLE IF NOT EXISTS app_settings (
        key text PRIMARY KEY,
        value jsonb NOT NULL,
        updated_at timestamptz DEFAULT now() NOT NULL
      );
    `);

    await queryClient.unsafe(`
      CREATE TABLE IF NOT EXISTS persona (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        name text NOT NULL,
        age integer NOT NULL,
        city text NOT NULL,
        occupation text NOT NULL,
        employer_fictional text NOT NULL,
        personality text NOT NULL,
        background text NOT NULL,
        interests text[] NOT NULL,
        speaking_style text NOT NULL,
        "cast" jsonb NOT NULL,
        boundaries text NOT NULL,
        content_level text DEFAULT 'romantic_pg13' NOT NULL,
        is_active boolean DEFAULT true NOT NULL,
        created_at timestamptz DEFAULT now() NOT NULL,
        updated_at timestamptz DEFAULT now() NOT NULL
      );
    `);

    await queryClient.unsafe(`
      CREATE TABLE IF NOT EXISTS owner_profile (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        display_name text NOT NULL,
        nickname text NOT NULL,
        whatsapp_number text NOT NULL,
        jid text NOT NULL,
        notes text,
        created_at timestamptz DEFAULT now() NOT NULL,
        updated_at timestamptz DEFAULT now() NOT NULL
      );
    `);

    await queryClient.unsafe(`
      CREATE TABLE IF NOT EXISTS chats (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        jid text UNIQUE NOT NULL,
        last_inbound_at timestamptz,
        last_outbound_at timestamptz,
        last_proactive_at timestamptz,
        unanswered_proactive_count integer DEFAULT 0 NOT NULL,
        paused boolean DEFAULT false NOT NULL,
        last_seen_marked_at timestamptz,
        created_at timestamptz DEFAULT now() NOT NULL,
        updated_at timestamptz DEFAULT now() NOT NULL
      );
    `);

    await queryClient.unsafe(`
      CREATE TABLE IF NOT EXISTS messages (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        chat_id uuid REFERENCES chats(id) ON DELETE CASCADE NOT NULL,
        direction text NOT NULL,
        kind text NOT NULL,
        body text NOT NULL,
        wa_message_id text,
        status text NOT NULL,
        processed boolean DEFAULT false NOT NULL,
        memory_processed boolean DEFAULT false NOT NULL,
        meta jsonb,
        created_at timestamptz DEFAULT now() NOT NULL
      );
    `);

    await queryClient.unsafe(`
      CREATE INDEX IF NOT EXISTS chat_id_created_at_idx ON messages (chat_id, created_at);
    `);

    await queryClient.unsafe(`
      CREATE TABLE IF NOT EXISTS memories (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        category text NOT NULL,
        content text NOT NULL,
        importance integer NOT NULL,
        event_at timestamptz,
        status text DEFAULT 'active' NOT NULL,
        source_message_ids uuid[],
        embedding text,
        last_used_at timestamptz,
        created_at timestamptz DEFAULT now() NOT NULL,
        updated_at timestamptz DEFAULT now() NOT NULL
      );
    `);

    await queryClient.unsafe(`
      CREATE TABLE IF NOT EXISTS conversation_summaries (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        chat_id uuid REFERENCES chats(id) ON DELETE CASCADE NOT NULL,
        through_message_id uuid,
        summary text NOT NULL,
        created_at timestamptz DEFAULT now() NOT NULL
      );
    `);

    await queryClient.unsafe(`
      CREATE TABLE IF NOT EXISTS storylines (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        text text NOT NULL,
        status text DEFAULT 'active' NOT NULL,
        started_on date NOT NULL,
        resolves_on date,
        created_at timestamptz DEFAULT now() NOT NULL
      );
    `);

    await queryClient.unsafe(`
      CREATE TABLE IF NOT EXISTS daily_plans (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        plan_date date UNIQUE NOT NULL,
        day_type text NOT NULL,
        mood text NOT NULL,
        summary text NOT NULL,
        end_of_day_summary text,
        source text NOT NULL,
        raw jsonb NOT NULL,
        created_at timestamptz DEFAULT now() NOT NULL
      );
    `);

    await queryClient.unsafe(`
      CREATE TABLE IF NOT EXISTS activities (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        plan_id uuid REFERENCES daily_plans(id) ON DELETE CASCADE NOT NULL,
        start_at timestamptz NOT NULL,
        end_at timestamptz NOT NULL,
        kind text NOT NULL,
        title text NOT NULL,
        details text NOT NULL,
        location text NOT NULL,
        people text[] NOT NULL,
        announce boolean DEFAULT false NOT NULL,
        announced_at timestamptz
      );
    `);

    await queryClient.unsafe(`
      CREATE TABLE IF NOT EXISTS scheduled_messages (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        kind text NOT NULL,
        subkind text,
        due_at timestamptz NOT NULL,
        status text DEFAULT 'pending' NOT NULL,
        skip_reason text,
        postpone_count integer DEFAULT 0 NOT NULL,
        activity_id uuid,
        memory_id uuid,
        payload jsonb,
        boss_job_id text,
        sent_message_ids uuid[],
        created_at timestamptz DEFAULT now() NOT NULL,
        updated_at timestamptz DEFAULT now() NOT NULL
      );
    `);

    await queryClient.unsafe(`
      CREATE INDEX IF NOT EXISTS scheduled_status_due_at_idx ON scheduled_messages (status, due_at);
    `);

    await queryClient.unsafe(`
      CREATE TABLE IF NOT EXISTS bot_events (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        ts timestamptz DEFAULT now() NOT NULL,
        level text NOT NULL,
        type text NOT NULL,
        message text NOT NULL,
        data jsonb
      );
    `);

    await queryClient.unsafe(`
      CREATE INDEX IF NOT EXISTS bot_events_ts_idx ON bot_events (ts);
    `);

    await queryClient.unsafe(`
      CREATE TABLE IF NOT EXISTS wa_state (
        id integer PRIMARY KEY DEFAULT 1,
        status text NOT NULL,
        phone text,
        pushname text,
        last_ready_at timestamptz,
        last_error text,
        updated_at timestamptz DEFAULT now() NOT NULL
      );
    `);

    logger.info("Database migrations applied successfully.");
  } catch (err) {
    logger.error({ err }, "Migration error");
    throw err;
  }
}
