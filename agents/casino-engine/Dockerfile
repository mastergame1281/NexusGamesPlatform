# Casino Engine Agent v1.0.5
# Multi-stage production Dockerfile for Casino Engine (turbo monorepo root)

# Stage 1: Build
FROM node:20-alpine AS builder

WORKDIR /app

# Install build dependencies
RUN apk add --no-cache python3 make g++

# Copy package files (root + workspaces)
COPY agents/casino-engine/package*.json ./
COPY agents/casino-engine/turbo.json ./

# Copy workspace package.json files
COPY agents/casino-engine/services/game-catalog/package*.json ./services/game-catalog/
COPY agents/casino-engine/services/provider-integration/package*.json ./services/provider-integration/
COPY agents/casino-engine/services/lobby-service/package*.json ./services/lobby-service/
COPY agents/casino-engine/services/session-service/package*.json ./services/session-service/
COPY agents/casino-engine/services/free-rounds/package*.json ./services/free-rounds/
COPY agents/casino-engine/services/content-service/package*.json ./services/content-service/
COPY agents/casino-engine/services/aggregator-integration/package*.json ./services/aggregator-integration/
COPY agents/casino-engine/shared/common/package*.json ./shared/common/

# Install all dependencies (root + workspaces)
RUN npm install
RUN npm install --workspaces

# Copy shared libraries from monorepo root
COPY shared /app/shared

# Install shared common package dependencies
RUN if [ -d "./shared/common" ]; then cd ./shared/common && npm install --no-package-lock; fi

# Copy full source
COPY agents/casino-engine/ .

# Build all workspaces via turbo
RUN npm run build
RUN find services shared -name "*.map" -delete

# Remove devDependencies
RUN npm prune --production --legacy-peer-deps || npm prune --omit=dev --legacy-peer-deps || true

# Stage 2: Production
FROM node:20-alpine AS production

WORKDIR /app

# Install runtime dependencies
RUN apk add --no-cache curl dumb-init

# Create non-root user
RUN addgroup -g 1001 -S nodejs && \
    adduser -S nodejs -u 1001

# Copy built application from builder
COPY --from=builder --chown=nodejs:nodejs /app/node_modules ./node_modules
COPY --from=builder --chown=nodejs:nodejs /app/package.json ./
COPY --from=builder --chown=nodejs:nodejs /app/turbo.json ./
COPY --from=builder --chown=nodejs:nodejs /app/services ./services
COPY --from=builder --chown=nodejs:nodejs /app/shared ./shared

# Set environment
ENV NODE_ENV=production
ENV PORT=8002

EXPOSE 8002

# Switch to non-root user
USER nodejs

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
  CMD curl -f http://localhost:8002/health || exit 1

# Use dumb-init for proper signal handling
ENTRYPOINT ["dumb-init", "--"]

# Start application
CMD ["npm", "run", "start"]
