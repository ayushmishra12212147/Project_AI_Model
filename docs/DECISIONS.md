# Decisions Log

### 1. Project Monorepo Structure
- Monorepo with root `package.json` coordinating `server` and `web`.
- Server runs on Express 4 serving API and web production build from `web/dist`.
- Dev mode runs concurrently: Vite dev server with proxy to API or unified port.

### 2. Timezone & DateTime Handling
- Timestamps in database are stored in UTC (`timestamptz`).
- Local time representations (quiet hours, greetings, daily routine) are computed via Luxon with default `Asia/Kolkata` (configurable via `TZ` or `app_settings.general.timezone`).

### 3. WhatsApp Integration
- `whatsapp-web.js` pinned with `LocalAuth` and puppeteer headless chromium.
- Mock provider provided for seamless local testing and Simulator dashboard.
- Automatic removal of stale Chromium locks on startup.

### 4. Background Workers & Jobs
- Single Node.js process using `pg-boss` connected to the primary PostgreSQL database.
- Dedicated queues for reply generation, proactive sending, daily plan creation, memory extraction, and summaries.

### 5. Fallback Behavior
- In case LLM fails or returns invalid schemas, deterministic fallbacks and retry mechanisms ensure no chat crashes or uncaught rejections.
