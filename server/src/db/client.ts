import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import * as schema from "./schema.js";
import { env } from "../env.js";

const queryClient = postgres(env.DATABASE_URL, {
  ssl: env.DATABASE_SSL ? "require" : false,
  max: 3,
  idle_timeout: 10
});

export const db = drizzle(queryClient, { schema });
export { queryClient };
