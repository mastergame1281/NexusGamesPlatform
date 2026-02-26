# Multi-stage production Dockerfile for White Label Engine Agent

# Stage 1: Build
FROM node:20-alpine AS builder

WORKDIR /workspace/agents/white-label-engine

# Install build dependencies
RUN apk add --no-cache python3 make g++

# Copy package files
COPY agents/white-label-engine/package.json ./
COPY agents/white-label-engine/package-lock.json* ./

# Install all dependencies (including devDependencies for build)
RUN npm install --no-package-lock
RUN npm rebuild bcrypt --build-from-source

# Copy shared libraries (relative paths require correct structure)
COPY shared /workspace/shared
COPY libs /workspace/libs

# Copy application source
COPY agents/white-label-engine/src ./src
COPY agents/white-label-engine/*.json ./

# Build application
RUN npm run build
RUN find dist -name "*.map" -delete

# Compile JS to V8 bytecode
RUN find dist -name "*.js" -exec npx bytenode --compile {} \; \
    && echo 'require("bytenode");require("./main.jsc");' > dist/main-loader.js \
    && find dist -name "*.js" ! -name "main-loader.js" -delete \
    && find dist -name "*.js.map" -delete \
    && find dist -name "*.d.ts" -delete

# Stage 2: Production
FROM node:20-alpine AS production

WORKDIR /app

# Install runtime dependencies
RUN apk add --no-cache curl dumb-init python3 make g++

# Create non-root user
RUN addgroup -g 1001 -S nodejs && \
    adduser -S nodejs -u 1001

# Copy package files and install production dependencies only
COPY --chown=nodejs:nodejs agents/white-label-engine/package.json ./
COPY --chown=nodejs:nodejs agents/white-label-engine/package-lock.json* ./
RUN npm install --omit=dev --no-package-lock && npm cache clean --force

# Remove build tools after native module install
RUN apk del python3 make g++

# Copy built application from builder stage
COPY --from=builder --chown=nodejs:nodejs /workspace/agents/white-label-engine/dist ./dist

# Set environment
ENV NODE_ENV=production
ENV PORT=3000

EXPOSE 3000

# Switch to non-root user
USER nodejs

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
  CMD curl -f http://localhost:3000/api/v1/health || exit 1

# Use dumb-init for proper signal handling
ENTRYPOINT ["dumb-init", "--"]

# Start application
CMD ["node", "dist/main-loader.js"]
