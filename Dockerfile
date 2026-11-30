# Production image; see docs/DEPLOYMENT.md. Build from a clean clone, never a working copy.
# Prisma's CLI (generate, migrate deploy) needs OpenSSL, which the slim image lacks.
FROM node:24-bookworm-slim AS base
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*

FROM base AS deps
WORKDIR /app
COPY package.json package-lock.json prisma.config.ts ./
COPY prisma ./prisma
RUN npm ci

FROM base AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# Build-only placeholders: modules are loaded during `next build` but nothing connects.
# They do not reach the runtime stage, which gets real values from .env via docker compose.
ENV DATABASE_URL=postgresql://build:build@localhost:5432/build \
    BETTER_AUTH_SECRET=build-only-placeholder-never-used-at-runtime \
    BETTER_AUTH_URL=http://localhost:3000
RUN npx prisma generate && npm run build

FROM base AS run
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build --chown=node:node /app ./
# Unprivileged runtime; a mounted STORAGE_DIR must be writable by uid 1000.
USER node
EXPOSE 3000
CMD ["sh", "-c", "npx prisma migrate deploy && exec npm run start"]
