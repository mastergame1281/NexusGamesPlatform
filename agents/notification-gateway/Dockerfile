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

# Production stage
FROM node:20-alpine

WORKDIR /app

# Copy package files
COPY --chown=node:node agents/notification-gateway/package*.json ./

# Install production dependencies only
RUN npm install --omit=dev

# Copy built application
COPY --chown=node:node --from=builder /app/dist ./dist

# Switch to non-root user
USER node

# Expose port
EXPOSE 8000

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:8000/api/v1/health/live || exit 1

# Start the application
CMD ["node", "dist/main.js"]
