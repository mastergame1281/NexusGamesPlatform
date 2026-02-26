# Notification Gateway Service Dockerfile
# Build context: repository root (.)

# Build stage
FROM node:20-alpine AS builder

WORKDIR /app

# Copy package files (paths relative to repo root)
COPY agents/notification-gateway/package*.json ./
COPY agents/notification-gateway/nest-cli.json ./

# Install all dependencies (including devDependencies for build)
RUN npm install

# Copy source code and config
COPY agents/notification-gateway/src ./src
COPY agents/notification-gateway/tsconfig*.json ./

# Build the application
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

# Install dumb-init for proper signal handling
RUN apk add --no-cache dumb-init

# Copy package files
COPY --chown=node:node agents/notification-gateway/package*.json ./

# Install production dependencies only
RUN npm install --omit=dev && npm cache clean --force

# Copy built application
COPY --chown=node:node --from=builder /app/dist ./dist

ENV NODE_ENV=production

# Switch to non-root user
USER node

# Expose port
EXPOSE 8000

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:8000/api/v1/health/live || exit 1

# Use dumb-init for proper signal handling
ENTRYPOINT ["dumb-init", "--"]

# Start the application
CMD ["node", "dist/main-loader.js"]
