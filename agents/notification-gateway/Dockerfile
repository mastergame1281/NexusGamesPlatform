# Notification Gateway Service Dockerfile
# Build context: repository root (.)

# Build stage
FROM node:20-alpine AS builder

WORKDIR /app

# Copy package files (paths relative to repo root)
COPY agents/notification-gateway/package*.json ./

# Install all dependencies (including devDependencies for build)
RUN npm ci

# Copy source code
COPY agents/notification-gateway/src ./src
COPY agents/notification-gateway/tsconfig*.json ./

# Build the application
RUN npm run build

# Production stage
FROM node:20-alpine

WORKDIR /app

# Create non-root user for security
RUN addgroup -g 1000 nodeapp && \
    adduser -u 1000 -G nodeapp -s /bin/sh -D nodeapp

# Copy package files
COPY agents/notification-gateway/package*.json ./

# Install production dependencies only
RUN npm ci --only=production

# Copy built application
COPY --from=builder /app/dist ./dist

# Set ownership
RUN chown -R nodeapp:nodeapp /app

# Switch to non-root user
USER nodeapp

# Expose port
EXPOSE 8000

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:8000/api/v1/health/live || exit 1

# Start the application
CMD ["node", "dist/main.js"]
