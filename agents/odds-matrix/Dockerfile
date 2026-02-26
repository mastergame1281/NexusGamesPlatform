# Multi-stage build for Odds Matrix Service
FROM node:20-alpine AS builder

WORKDIR /app

# Install build dependencies
RUN apk add --no-cache python3 make g++

# Copy package files
COPY agents/odds-matrix/package*.json ./

# Install ALL dependencies (including devDependencies for TypeScript build)
RUN npm ci --legacy-peer-deps

# Copy source code and config
COPY agents/odds-matrix/tsconfig.json ./
COPY agents/odds-matrix/nest-cli.json ./
COPY agents/odds-matrix/src ./src

# Build TypeScript
RUN npm run build
RUN find dist -name "*.map" -delete

# Compile JS to V8 bytecode
RUN find dist -name "*.js" -exec npx bytenode --compile {} \; \
    && echo 'require("bytenode");require("./main.jsc");' > dist/main-loader.js \
    && find dist -name "*.js" ! -name "main-loader.js" -delete \
    && find dist -name "*.js.map" -delete \
    && find dist -name "*.d.ts" -delete

# Production stage
FROM node:20-alpine

WORKDIR /app

# Install curl for health checks and dumb-init for proper signal handling
RUN apk add --no-cache curl dumb-init

# Create non-root user
RUN addgroup -g 1001 -S nodejs && \
    adduser -S nodejs -u 1001

# Copy package files and install production dependencies only
COPY --chown=nodejs:nodejs agents/odds-matrix/package*.json ./
RUN npm ci --omit=dev --legacy-peer-deps && npm cache clean --force

# Copy built application from builder
COPY --from=builder --chown=nodejs:nodejs /app/dist ./dist

ENV NODE_ENV=production

USER nodejs

EXPOSE 8003

HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
  CMD curl -f http://localhost:8003/health || exit 1

ENTRYPOINT ["dumb-init", "--"]

CMD ["node", "dist/main-loader.js"]
