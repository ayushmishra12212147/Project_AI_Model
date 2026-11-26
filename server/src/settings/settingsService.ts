import { eq } from "drizzle-orm";
import { db } from "../db/client.js";
import { appSettings } from "../db/schema.js";
import { AppSettings, appSettingsSchema } from "./schema.js";
import { defaultAppSettings } from "./defaults.js";
import { logger } from "../logger.js";

let cachedSettings: AppSettings | null = null;
let lastFetchTime = 0;
const CACHE_TTL_MS = 10_000; // 10s cache per spec

export const settingsService = {
  async get(): Promise<AppSettings> {
    const now = Date.now();
    if (cachedSettings && now - lastFetchTime < CACHE_TTL_MS) {
      return cachedSettings;
    }

    try {
      const rows = await db.select().from(appSettings);
      const settingsMap: Record<string, unknown> = {};
      for (const row of rows) {
        settingsMap[row.key] = row.value;
      }

      // Merge with defaults
      const merged = {
        general: { ...defaultAppSettings.general, ...(settingsMap.general as object || {}) },
        replies: { ...defaultAppSettings.replies, ...(settingsMap.replies as object || {}) },
        quietHours: { ...defaultAppSettings.quietHours, ...(settingsMap.quietHours as object || {}) },
        workingDays: (settingsMap.workingDays as number[]) || defaultAppSettings.workingDays,
        activityUpdates: { ...defaultAppSettings.activityUpdates, ...(settingsMap.activityUpdates as object || {}) },
        initiations: { ...defaultAppSettings.initiations, ...(settingsMap.initiations as object || {}) },
        proactive: { ...defaultAppSettings.proactive, ...(settingsMap.proactive as object || {}) },
        dayTypeWeights: { ...defaultAppSettings.dayTypeWeights, ...(settingsMap.dayTypeWeights as object || {}) },
        holidays: (settingsMap.holidays as string[]) || defaultAppSettings.holidays,
        ai: { ...defaultAppSettings.ai, ...(settingsMap.ai as object || {}) },
        memory: { ...defaultAppSettings.memory, ...(settingsMap.memory as object || {}) }
      };

      const parsed = appSettingsSchema.safeParse(merged);
      if (!parsed.success) {
        logger.warn({ errors: parsed.error }, "Failed to validate app settings, falling back to defaults");
        cachedSettings = defaultAppSettings;
      } else {
        cachedSettings = parsed.data;
      }
      lastFetchTime = now;
      return cachedSettings;
    } catch (err) {
      logger.error({ err }, "Error loading app settings from DB, using defaults");
      return defaultAppSettings;
    }
  },

  async update(key: keyof AppSettings, value: unknown): Promise<AppSettings> {
    const current = await this.get();
    const updated = {
      ...current,
      [key]: value
    };

    const parsed = appSettingsSchema.parse(updated);

    await db
      .insert(appSettings)
      .values({
        key: String(key),
        value: parsed[key] as any,
        updatedAt: new Date()
      })
      .onConflictDoUpdate({
        target: appSettings.key,
        set: {
          value: parsed[key] as any,
          updatedAt: new Date()
        }
      });

    cachedSettings = parsed;
    lastFetchTime = Date.now();
    return cachedSettings;
  },

  async updateFull(newSettings: Partial<AppSettings>): Promise<AppSettings> {
    const current = await this.get();
    const merged = { ...current, ...newSettings };
    const parsed = appSettingsSchema.parse(merged);

    for (const [key, val] of Object.entries(parsed)) {
      await db
        .insert(appSettings)
        .values({
          key,
          value: val as any,
          updatedAt: new Date()
        })
        .onConflictDoUpdate({
          target: appSettings.key,
          set: {
            value: val as any,
            updatedAt: new Date()
          }
        });
    }

    cachedSettings = parsed;
    lastFetchTime = Date.now();
    return cachedSettings;
  },

  invalidateCache() {
    cachedSettings = null;
    lastFetchTime = 0;
  }
};
