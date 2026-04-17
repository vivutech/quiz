# --- STAGE 1: Dependencies ---
FROM node:20-alpine AS deps
RUN apk add --no-cache libc6-compat
WORKDIR /app

# Copy lockfile explicitly (required by `npm ci`)
COPY package.json package-lock.json ./

# Fix for ECONNRESET: Increase retries/timeouts for unstable connections
RUN npm config set fetch-retries 5 && \
    npm config set fetch-retry-mintimeout 20000 && \
    npm config set fetch-retry-maxtimeout 120000 && \
    (npm ci --no-audit --no-fund || npm install --no-audit --no-fund)

# --- STAGE 2: Builder ---
FROM node:20-alpine AS builder
WORKDIR /app

COPY --from=deps /app/node_modules ./node_modules
COPY . .

# Environment variables (Arguments passed from docker-compose.yml)
ARG NEXT_PUBLIC_API_URL=http://localhost:3000/api
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL

ARG API_INTERNAL_BASE=http://api:3000
ENV API_INTERNAL_BASE=$API_INTERNAL_BASE

# --- NEW: Added for CMS Socket connection ---
ARG NEXT_PUBLIC_SOCKET_ORIGIN
ENV NEXT_PUBLIC_SOCKET_ORIGIN=$NEXT_PUBLIC_SOCKET_ORIGIN

ENV NEXT_TELEMETRY_DISABLED=1

RUN mkdir -p public
RUN rm -rf .next || true
RUN npm run build

# --- STAGE 3: Runner ---
FROM node:20-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1

RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nextjs

COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

USER nextjs

EXPOSE 3000
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

CMD ["node", "server.js"]