# Multi-stage production Dockerfile for Bonus Engine Agent

# Stage 1: Build
FROM node:20-alpine AS builder

# Use /workspace as root to match monorepo structure for relative imports
WORKDIR /workspace/agents/bonus-engine

# Install build dependencies
RUN apk add --no-cache python3 make g++

# Copy package files
COPY agents/bonus-engine/package.json ./
COPY agents/bonus-engine/package-lock.json* ./

# Install all dependencies (including devDependencies for build)
RUN npm ci --legacy-peer-deps || npm install --no-package-lock
RUN npm rebuild bcrypt --build-from-source

# Copy shared libraries (relative paths require correct structure)
COPY shared /workspace/shared
COPY libs /workspace/libs

# Copy application source
COPY agents/bonus-engine/src ./src
COPY agents/bonus-engine/*.json ./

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
FROM node:20-alpine AS production

WORKDIR /app

# Install runtime dependencies
RUN apk add --no-cache curl dumb-init

# Create non-root user
RUN addgroup -g 1001 -S nodejs && \
    adduser -S nodejs -u 1001

# Copy built application from builder stage
COPY --from=builder --chown=nodejs:nodejs /workspace/agents/bonus-engine/node_modules ./node_modules
COPY --from=builder --chown=nodejs:nodejs /workspace/agents/bonus-engine/dist ./dist
COPY --from=builder --chown=nodejs:nodejs /workspace/agents/bonus-engine/package.json ./

# Set environment
ENV NODE_ENV=production
ENV PORT=8004

EXPOSE 8004

# Switch to non-root user
USER nodejs

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
  CMD curl -f http://localhost:8004/health || exit 1

# Use dumb-init for proper signal handling
ENTRYPOINT ["dumb-init", "--"]

# Start application
CMD ["node", "dist/main-loader.js"]
