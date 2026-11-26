# Stage 1: Build Web and Server
FROM node:20-bookworm-slim AS builder

WORKDIR /build

# Copy dependency manifests
COPY package.json package-lock.json* ./
COPY server/package.json server/
COPY web/package.json web/

# Install all dependencies (including devDependencies)
RUN npm install

# Copy source files
COPY server/ server/
COPY web/ web/

# Build Web (Vite) and Server (tsc)
RUN npm run build --workspace=web && npm run build --workspace=server

# Remove devDependencies to prepare production node_modules
RUN npm prune --production

# ─── Stage 2: Runtime ──────────────────────────────
FROM node:20-bookworm-slim AS runner

# Install Chromium, fonts, tini, ca-certificates, and postgresql client tools
RUN apt-get update && apt-get install -y --no-install-recommends \
    chromium \
    fonts-noto-color-emoji \
    fonts-liberation \
    tini \
    ca-certificates \
    postgresql-client \
    && rm -rf /var/lib/apt/lists/*

ENV PUPPETEER_SKIP_DOWNLOAD=true \
    PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium \
    NODE_ENV=production \
    PORT=3000

WORKDIR /app

# Create unprivileged user app
RUN groupadd -r app && useradd -r -g app -G audio,video app && \
    mkdir -p /data/wwebjs /home/app && \
    chown -R app:app /data /home/app /app

# Copy production node_modules and built outputs
COPY --from=builder --chown=app:app /build/node_modules ./node_modules
COPY --from=builder --chown=app:app /build/server/node_modules ./server/node_modules
COPY --from=builder --chown=app:app /build/server/dist ./server/dist
COPY --from=builder --chown=app:app /build/server/package.json ./server/package.json
COPY --from=builder --chown=app:app /build/web/dist ./web/dist
COPY --chown=app:app package.json ./

USER app

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --retries=3 \
  CMD node -e "fetch('http://localhost:3000/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

ENTRYPOINT ["tini", "--"]
CMD ["node", "server/dist/index.js"]
