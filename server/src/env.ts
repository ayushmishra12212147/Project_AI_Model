import { z } from "zod";
import dotenv from "dotenv";

import path from "path";

dotenv.config({
  path: [path.resolve(process.cwd(), ".env"), path.resolve(process.cwd(), "../.env")]
});

// Provide safe defaults for unit testing in test mode
if (process.env.VITEST || process.env.NODE_ENV === "test") {
  process.env.DATABASE_URL = process.env.DATABASE_URL || "postgres://companion:companion_dev_secret@localhost:5432/companion";
  process.env.ADMIN_PASSWORD_HASH = process.env.ADMIN_PASSWORD_HASH || "$2a$12$s09SZI5tJrUrgBvKgreV..gW9Ak0xOeeSkWZyndY6b7Bux2xjj7xm";
  process.env.JWT_SECRET = process.env.JWT_SECRET || "b63c8a91f5471d2b1f0927e191ecbd0a48b9487c6530a6c016e792c3fa5c3b10";
  process.env.OWNER_PHONE = process.env.OWNER_PHONE || "919876543210";
}

const booleanEnv = (defaultVal = false) =>
  z
    .union([z.boolean(), z.string()])
    .default(defaultVal)
    .transform((val) => val === true || val === "true" || val === "1");

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  PORT: z.coerce.number().default(3000),
  APP_BASE_URL: z.string().url().default("http://localhost:3000"),
  TZ: z.string().default("Asia/Kolkata"),
  LOG_LEVEL: z.enum(["debug", "info", "warn", "error"]).default("info"),

  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  DATABASE_SSL: booleanEnv(false),
  POSTGRES_USER: z.string().default("companion"),
  POSTGRES_PASSWORD: z.string().default("companion_dev_secret"),
  POSTGRES_DB: z.string().default("companion"),
  PGBOSS_SCHEMA: z.string().default("pgboss"),

  ADMIN_USERNAME: z.string().min(1, "ADMIN_USERNAME is required").default("ayush"),
  ADMIN_PASSWORD_HASH: z.string().min(10, "ADMIN_PASSWORD_HASH is required"),
  JWT_SECRET: z.string().min(16, "JWT_SECRET must be at least 16 chars"),
  SESSION_TTL_HOURS: z.coerce.number().default(168),
  COOKIE_SECURE: booleanEnv(false),

  WA_PROVIDER: z.enum(["wwebjs", "mock"]).default("wwebjs"),
  WA_AUTO_START: booleanEnv(true),
  WA_DATA_DIR: z.string().default("./data/wwebjs"),
  WA_CLIENT_ID: z.string().default("companion"),
  PUPPETEER_EXECUTABLE_PATH: z.string().optional().default(""),
  WA_WEB_VERSION: z.string().optional().default(""),
  OWNER_PHONE: z.string().regex(/^\d+$/, "OWNER_PHONE must be digits only without +"),

  AI_PROVIDER: z.enum(["openai", "gemini", "anthropic"]).default("openai"),
  OPENAI_API_KEY: z.string().optional().default(""),
  OPENAI_MODEL: z.string().default("gpt-4o"),
  OPENAI_MODEL_CHEAP: z.string().default("gpt-4o-mini"),

  GEMINI_API_KEY: z.string().optional().default(""),
  GEMINI_MODEL: z.string().default("gemini-1.5-pro"),
  GEMINI_MODEL_CHEAP: z.string().default("gemini-1.5-flash"),

  ANTHROPIC_API_KEY: z.string().optional().default(""),
  ANTHROPIC_MODEL: z.string().default("claude-3-5-sonnet-20241022"),
  ANTHROPIC_MODEL_CHEAP: z.string().default("claude-3-5-haiku-20241022"),

  EMBEDDINGS_ENABLED: booleanEnv(false),
  EMBEDDING_PROVIDER: z.enum(["openai", "gemini"]).default("openai"),
  EMBEDDING_MODEL: z.string().default("text-embedding-3-small"),
  EMBEDDING_DIM: z.coerce.number().default(1536),

  DRY_RUN: booleanEnv(false),
  DELAY_SCALE: z.coerce.number().default(1),
  SEED_ON_BOOT: booleanEnv(true),

  DOMAIN: z.string().default("localhost"),
  ACME_EMAIL: z.string().default("admin@example.com"),
  BACKUP_DIR: z.string().default("/opt/companion/backups"),
  BACKUP_RETENTION_DAYS: z.coerce.number().default(14)
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error("❌ Invalid environment variables:");
  console.error(JSON.stringify(parsed.error.format(), null, 2));
  process.exit(1);
}

export const env = parsed.data;
export type Env = z.infer<typeof envSchema>;
