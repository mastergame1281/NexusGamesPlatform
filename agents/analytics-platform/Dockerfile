# Multi-stage build for Analytics Platform Service
FROM node:20-alpine AS builder

WORKDIR /app

# Install build dependencies
RUN apk add --no-cache python3 make g++

# Copy package files
COPY agents/analytics-platform/package*.json ./

# Install ALL dependencies (including devDependencies for TypeScript build)
RUN npm install --no-package-lock

# Copy source code and config
COPY agents/analytics-platform/tsconfig.json ./
COPY agents/analytics-platform/src ./src

# Build TypeScript
RUN npm run build

# Production stage
FROM node:20-alpine

WORKDIR /app

# Install curl for health checks
RUN apk add --no-cache curl

# Create non-root user
RUN addgroup -g 1001 -S nodejs && \
    adduser -S nodejs -u 1001

# Copy package files and install production dependencies only
COPY agents/analytics-platform/package.json ./
RUN npm install --omit=dev --no-package-lock && npm cache clean --force

# Copy built application from builder
COPY --from=builder --chown=nodejs:nodejs /app/dist ./dist

USER nodejs

EXPOSE 8009

HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
  CMD curl -f http://localhost:8009/health || exit 1

CMD ["node", "dist/main.js"]
