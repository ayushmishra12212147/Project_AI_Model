# Ananya — AI Companion on WhatsApp

A private, single-user virtual companion named **Ananya** who talks to her owner exclusively on WhatsApp in natural Hinglish.

She behaves like a real person:
- Delayed responses (1–15 minutes, or urgent seconds when needed).
- Natural multi-bubble pacing with realistic typing indicators.
- A fictional 24-hour daily life with a living routine (colleagues, friends, commute, dinner, hobbies).
- Proactive initiations ("kya kar rahe ho?", evening check-in, lunch check, random affection).
- Persistent memory extraction and follow-ups ("kaisa gaya assessment?").
- Fully-featured single-user web dashboard for QR linking, persona tuning, daily schedule inspection, message logs, and controls.

---

## Architecture Overview

```
Owner's Phone (WhatsApp) <──> WhatsApp Servers <──> [ Her Linked Device Session ]
                                                             │ whatsapp-web.js (Chromium in container)
                                                             ▼
                                        ┌──────────── Node.js App (Single Process) ────────────┐
                                        │ Express 4 API + static dashboard (React + Vite)      │
                                        │ WhatsApp Provider (wwebjs / mock) │ Inbound Pipeline │
                                        │ AI Layer (OpenAI / Gemini / Anthropic)               │
                                        │ pg-boss workers (delayed replies, schedules, memory) │
                                        └──────────────────────────┬───────────────────────────┘
                                                                   ▼
                                                      PostgreSQL (pgvector + pgboss)
```

---

## 1. What the Human Must Prepare

Before deploying for personal use, prepare the following:

1. **A dedicated phone number + SIM** for her WhatsApp account (separate from your own number).
   - Install WhatsApp on a spare smartphone with this SIM and finish phone number verification.
   - Keep this spare phone alive and connected to internet occasionally; open WhatsApp on it every ~2 weeks to prevent WhatsApp from logging out linked devices.
2. **An AI API Key**:
   - OpenAI (`gpt-4o` / `gpt-4o-mini`), Gemini (`gemini-1.5-pro` / `gemini-1.5-flash`), or Anthropic (`claude-3-5-sonnet` / `claude-3-5-haiku`).
3. **A Linux VPS**:
   - Ubuntu 24.04 LTS with at least **2 vCPU / 2 GB RAM / 30 GB SSD** (Hetzner, DigitalOcean, Contabo, etc.). 4 GB RAM recommended for comfortable headless Chromium execution.
4. **Domain or Subdomain**:
   - e.g. `ananya.yourdomain.com` pointing via an DNS `A` record to your VPS IP address. (DuckDNS or Cloudflare work great).
5. **Your Own WhatsApp Number**:
   - In international format without `+` (e.g. `919876543210`). The bot will **only** reply to this number. All other senders are silently ignored.

---

## 2. Quick Local Development (with Mock WhatsApp & Simulator)

You can run the entire system locally without needing a WhatsApp phone or real WhatsApp session.

```bash
# 1. Clone & install dependencies
git clone <repo-url>
cd Whatsapp
npm install

# 2. Copy and configure .env
cp .env.example .env

# Generate a password hash for the dashboard admin:
npm run hash-password -- "your-password"
# Paste output into ADMIN_PASSWORD_HASH in .env

# Set WA_PROVIDER=mock in .env for local testing

# 3. Start PostgreSQL
# (If using Docker for local Postgres:)
docker run --name companion-pg -e POSTGRES_PASSWORD=companion_dev_secret -e POSTGRES_USER=companion -e POSTGRES_DB=companion -p 5432:5432 -d pgvector/pgvector:pg16

# 4. Run tests
npm test

# 5. Start development servers
npm run dev:all
```

Open `http://localhost:5173` in your browser:
- Log in with username `ayush` and your password.
- Visit the **Simulator** page: type messages as owner and observe Ananya's replies, typing indicator, and delay policy in action!

---

## 3. VPS Deployment Runbook

### Step A: Prepare the VPS
1. SSH into your VPS:
   ```bash
   ssh root@YOUR_VPS_IP
   ```
2. Create deploy user & enable firewall:
   ```bash
   adduser deploy && usermod -aG sudo deploy
   rsync --archive --chown=deploy:deploy ~/.ssh /home/deploy
   ufw allow OpenSSH && ufw allow 80 && ufw allow 443 && ufw enable
   apt update && apt -y upgrade && apt -y install fail2ban git
   ```
3. Install Docker:
   ```bash
   curl -fsSL https://get.docker.com | sudo sh && sudo usermod -aG docker deploy
   ```
4. Add 2 GB Swap (Chromium buffer):
   ```bash
   sudo fallocate -l 2G /swapfile
   sudo chmod 600 /swapfile
   sudo mkswap /swapfile
   sudo swapon /swapfile
   echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
   ```

### Step B: Deploy the Application
1. Clone the repository into `/opt/companion`:
   ```bash
   sudo mkdir -p /opt/companion && sudo chown -R deploy:deploy /opt/companion
   git clone <your-repo> /opt/companion
   cd /opt/companion
   ```
2. Create `.env`:
   ```bash
   cp .env.example .env
   nano .env
   ```
   Fill in:
   - `OWNER_PHONE`: your personal WhatsApp number (e.g. `919876543210`)
   - `AI_PROVIDER`: `openai`, `gemini`, or `anthropic` and corresponding API keys
   - `DOMAIN`: your domain (e.g. `ananya.yourdomain.com`)
   - `ACME_EMAIL`: your email for free automatic Let's Encrypt SSL
   - `POSTGRES_PASSWORD` and `DATABASE_URL` with a secure random password
   - `JWT_SECRET`: generate with `openssl rand -hex 32`
   - `ADMIN_PASSWORD_HASH`: hash generated via `npm run hash-password -- "password"`
   - `COOKIE_SECURE=true`
   - `WA_PROVIDER=wwebjs`
3. Launch with Docker Compose:
   ```bash
   docker compose up -d --build
   ```
4. Verify logs:
   ```bash
   docker compose logs -f app
   ```

### Step C: Link Her WhatsApp Session
1. Open `https://ananya.yourdomain.com` in your browser.
2. Log in with your admin credentials.
3. Navigate to **Connect WhatsApp** &rarr; click **Start**.
4. A QR code will display on the screen.
5. On the spare phone with her number: WhatsApp &rarr; Settings &rarr; **Linked devices** &rarr; **Link a device** &rarr; scan the QR.
6. The dashboard badge will turn to **Connected as +91...**.
7. Send "hi" from your personal phone. Within the configured delay, Ananya will reply!

---

## 4. Operational Scripts & Maintenance

- **Deploy updates**:
  ```bash
  cd /opt/companion
  ./scripts/deploy.sh
  ```
- **Automated Nightly Backups**:
  Add to cron (`crontab -e`):
  ```cron
  0 3 * * * /opt/companion/scripts/backup.sh >> /var/log/companion_backup.log 2>&1
  ```
- **Restore from Backup**:
  ```bash
  ./scripts/restore.sh /opt/companion/backups/YYYYMMDD_HHMMSS
  ```
- **Healthcheck Endpoint**:
  Add `https://ananya.yourdomain.com/healthz` to UptimeRobot or your monitoring service.

---

## 5. Troubleshooting

- **QR Never Appears**:
  - Run `docker compose logs app`.
  - Ensure the VPS has at least 2 GB RAM and swap enabled.
  - Chromium locks are cleaned automatically on boot, but you can also restart the container via `docker compose restart app`.
- **Keeps Disconnecting**:
  - Ensure the spare phone with her SIM is turned on and opened once every 14 days.
  - If WhatsApp logged out the session, click **Log Out** in the dashboard and re-scan the QR code.
- **Replies Not Sending**:
  - Check if Quiet Hours are active (she defers non-urgent messages until wake-up).
  - Check if the bot was paused via `!pause` or dashboard button.
  - Review **Logs** page for any AI API rate limits or 429 quota errors.

---

## 6. Risk Note & Responsible Use

> **Notice:** Automating WhatsApp Web is not an official WhatsApp API and is against WhatsApp's Terms of Service. There is always a risk that WhatsApp may flag or restrict the account.
>
> **Best Practices to Minimize Risk:**
> 1. Use a **dedicated phone number** solely for this bot.
> 2. The bot is locked to answer **only** `OWNER_PHONE`. Never use it for broadcast, marketing, or groups.
> 3. Keep message volume natural and realistic (the built-in delay policy and proactive rate caps are specifically designed for this).
> 4. Treat this as an experimental, personal AI companion project.
