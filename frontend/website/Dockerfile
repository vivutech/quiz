# --- STAGE 1: Dependencies ---
FROM node:20-alpine AS deps
# Check https://github.com/nodejs/docker-node/tree/b4117f9333da4138b03a546ec926ef50a31506c3#nodealpine 
# to understand why libc6-compat might be needed.
RUN apk add --no-cache libc6-compat
WORKDIR /app

# Root workspace (để resolve dependency `file:../..`)
COPY package.json package-lock.json ./

WORKDIR /app/frontend/website

# Copy lockfile explicitly (required by `npm ci`)
COPY frontend/website/package.json frontend/website/package-lock.json ./

# 1. Improved network resilience for npm ci
# Strip local `file:` deps that point outside the build context, then install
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
WORKDIR /app/frontend/website

# Copy node_modules from deps stage
COPY --from=deps /app/frontend/website/node_modules ./node_modules
COPY frontend/website ./

# Environment variables for the build
ARG NEXT_PUBLIC_API_URL=http://localhost:3000/api
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL
ARG API_INTERNAL_BASE=http://api:3000
ENV API_INTERNAL_BASE=$API_INTERNAL_BASE
ENV NEXT_TELEMETRY_DISABLED=1

# 2. Ensure public folder exists to avoid build errors if it's empty
RUN mkdir -p public
RUN npm run build

# --- STAGE 3: Runner ---
FROM node:20-alpine AS runner
WORKDIR /app/frontend/website

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1

RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nextjs

# 3. Next.js standalone output documentation:
# https://nextjs.org/docs/pages/api-reference/next-config-js/output
COPY --from=builder /app/frontend/website/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/frontend/website/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/frontend/website/.next/static ./.next/static

USER nextjs

EXPOSE 3000
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

CMD ["node", "server.js"]