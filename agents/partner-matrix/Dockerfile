# Stage 1: Build
FROM node:20-alpine3.19 AS builder

WORKDIR /workspace/agents/partner-matrix

# Install build dependencies and OpenSSL for Prisma
RUN apk add --no-cache python3 make g++ openssl-dev

# Copy package files
COPY agents/partner-matrix/package.json ./
COPY agents/partner-matrix/package-lock.json* ./

# Install all dependencies (including devDependencies for build)
RUN npm install --no-package-lock && npm rebuild bcrypt --build-from-source

# Copy shared libraries
COPY shared /workspace/shared

# Copy application source and Prisma schema
COPY agents/partner-matrix/src ./src
COPY agents/partner-matrix/*.json ./
COPY agents/partner-matrix/prisma ./prisma

# Generate Prisma Client
RUN npx prisma generate

# Build application
RUN npm run build
RUN find dist -name "*.map" -delete

# Compile JS to V8 bytecode
RUN find dist -name "*.js" -exec npx bytenode --compile {} \; \
    && echo 'require("bytenode");require("./main.jsc");' > dist/main-loader.js \
    && find dist -name "*.js" ! -name "main-loader.js" -delete \
    && find dist -name "*.js.map" -delete \
    && find dist -name "*.d.ts" -delete

# Remove devDependencies
RUN npm prune --production --legacy-peer-deps || npm prune --omit=dev --legacy-peer-deps || true

# Stage 2: Production
FROM node:20-alpine3.19 AS production

WORKDIR /app

# Install runtime dependencies only
RUN apk add --no-cache curl dumb-init openssl

# Create non-root user
RUN addgroup -g 1001 -S nodejs && \
    adduser -S nodejs -u 1001

# Copy built application
COPY --from=builder --chown=nodejs:nodejs /workspace/agents/partner-matrix/node_modules ./node_modules
COPY --from=builder --chown=nodejs:nodejs /workspace/agents/partner-matrix/dist ./dist
COPY --from=builder --chown=nodejs:nodejs /workspace/agents/partner-matrix/package.json ./
COPY --from=builder --chown=nodejs:nodejs /workspace/agents/partner-matrix/prisma ./prisma

# Set environment
ENV NODE_ENV=production
ENV PORT=8006

EXPOSE 8006

# Switch to non-root user
USER nodejs

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
  CMD curl -f http://localhost:8006/health || exit 1

# Use dumb-init for proper signal handling
ENTRYPOINT ["dumb-init", "--"]

# Run Prisma migrations then start application
CMD ["sh", "-c", "npx prisma migrate resolve --rolled-back 20251210_add_tenant_isolation 2>/dev/null; npx prisma migrate deploy && node dist/main-loader.js"]
