# --- STAGE 1: Dependencies ---
FROM node:20-alpine AS deps
RUN apk add --no-cache libc6-compat
WORKDIR /app

# Root workspace (để resolve dependency `file:../..`)
COPY package.json package-lock.json ./

WORKDIR /app/frontend/cms

# Copy lockfile explicitly (required by `npm ci`)
COPY frontend/cms/package.json frontend/cms/package-lock.json ./

# Fix for ECONNRESET: Increase retries/timeouts for unstable connections
# Some projects include local `file:` deps (e.g. "squiz-sfb") which point
# outside the build context and break `npm ci`/`npm install` inside Docker.
# Strip that local dependency during the image build and run `npm install`.
RUN node -e "const fs=require('fs'); const p=JSON.parse(fs.readFileSync('package.json')); if(p.dependencies && p.dependencies['squiz-sfb']){ delete p.dependencies['squiz-sfb']; fs.writeFileSync('package.json', JSON.stringify(p,null,2)); }" && \
    rm -f package-lock.json || true && \
        npm config set fetch-retries 5 && \
        npm config set fetch-retry-mintimeout 20000 && \
        npm config set fetch-retry-maxtimeout 120000 && \
        ok=0; \
        for i in 1 2 3 4 5; do \
            npm install --no-audit --no-fund --legacy-peer-deps && ok=1 && break || (echo "npm install failed, retrying ($i/5)" && sleep 5); \
        done; \
        test "$ok" -eq 1

# --- STAGE 2: Builder ---
FROM node:20-alpine AS builder
WORKDIR /app/frontend/cms

COPY --from=deps /app/frontend/cms/node_modules ./node_modules
COPY frontend/cms ./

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
WORKDIR /app/frontend/cms

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1

RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nextjs

COPY --from=builder /app/frontend/cms/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/frontend/cms/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/frontend/cms/.next/static ./.next/static

USER nextjs

EXPOSE 3000
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

CMD ["node", "server.js"]