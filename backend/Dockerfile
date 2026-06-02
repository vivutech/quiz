FROM node:20-alpine AS builder
WORKDIR /app

RUN apk add --no-cache python3 make g++

COPY package*.json ./
COPY prisma ./prisma/
# `--legacy-peer-deps`: bypass strict peer dep validation. Dep tree có conflict
# giữa ajv ^6 (transitive cũ) vs ajv ^8 (mới) — local macOS resolver tolerant
# nhưng Linux strict reject. Legacy flag dùng npm pre-7 resolver, match local.
# Sau khi stable nên migrate lên npm v11 + fix peer dep conflict thật sự.
RUN npm ci --legacy-peer-deps

COPY . .
# Tránh Prisma Client bị stale do cache layer/buildkit:
# - xóa node_modules/.prisma (generated engine + client artifacts)
# - generate lại với schema explicit
RUN rm -rf node_modules/.prisma && npx prisma generate --schema=prisma/schema.prisma
RUN npm run build

FROM node:20-alpine AS runner
WORKDIR /app

# Prisma engine cần OpenSSL trên Alpine (tránh crash khi chạy query)
RUN apk add --no-cache openssl libc6-compat

ENV NODE_ENV=production
ENV PORT=3000

COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
# Seed chạy bằng ts-node sẽ import một số util trong src/
COPY --from=builder /app/src ./src
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/package.json ./
COPY --from=builder /app/tsconfig.json ./
COPY docker-entrypoint.sh ./
# Windows CRLF trong script khiến shebang/exec báo "no such file or directory"
RUN tr -d '\r' < docker-entrypoint.sh > /tmp/entry.sh && mv /tmp/entry.sh docker-entrypoint.sh && chmod +x docker-entrypoint.sh

# vbsec hardening: chạy bằng user non-root `node` (có sẵn trong image node:20-alpine).
# /app chỉ cần đọc + exec (prisma migrate ghi DB qua network, không ghi fs).
RUN chown -R node:node /app
USER node

EXPOSE 3000

ENTRYPOINT ["/bin/sh", "/app/docker-entrypoint.sh"]
