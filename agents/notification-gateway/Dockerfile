FROM node:20-alpine AS builder

WORKDIR /app

# Copy package files from monorepo path
COPY agents/notification-gateway/package*.json ./

# Install dependencies
RUN npm ci

# Copy source code
COPY agents/notification-gateway/src ./src
COPY agents/notification-gateway/tsconfig.json ./

# Build application
RUN npm run build

# Production image
FROM node:20-alpine

WORKDIR /app

# Copy package files
COPY agents/notification-gateway/package*.json ./

# Install production dependencies only
RUN npm ci --only=production

# Copy built application from builder
COPY --from=builder /app/dist ./dist

# Create non-root user
RUN addgroup -g 1001 -S nodejs && \
    adduser -S nodejs -u 1001

USER nodejs

EXPOSE 3007

CMD ["node", "dist/index.js"]
