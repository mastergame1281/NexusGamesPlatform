FROM node:20-alpine AS builder

WORKDIR /app

# Copy package files
COPY agents/auth-service/package*.json ./
COPY agents/auth-service/tsconfig.json ./
COPY agents/auth-service/nest-cli.json ./

# Install dependencies
RUN npm ci

# Copy source code
COPY agents/auth-service/src ./src

# Build application
RUN npm run build

# Production image
FROM node:20-alpine

WORKDIR /app

# Copy package files
COPY agents/auth-service/package*.json ./

# Install production dependencies only
RUN npm ci --only=production

# Copy built application from builder
COPY --from=builder /app/dist ./dist

# Create non-root user
RUN addgroup -g 1001 -S nodejs && \
    adduser -S nestjs -u 1001

USER nestjs

EXPOSE 3000

CMD ["node", "dist/main"]
