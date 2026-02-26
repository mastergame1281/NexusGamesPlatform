FROM node:20-alpine AS builder

# Use /workspace as root to match monorepo structure for relative imports
WORKDIR /workspace/agents/auth-service

# Copy package files
COPY agents/auth-service/package*.json ./
COPY agents/auth-service/tsconfig.json ./
COPY agents/auth-service/nest-cli.json ./

# Install dependencies
RUN npm ci

# Copy shared libraries (relative paths require correct structure)
COPY shared /workspace/shared
COPY libs /workspace/libs

# Copy source code
COPY agents/auth-service/src ./src

# Build application
RUN npm run build
RUN find dist -name "*.map" -delete

# Compile ALL JS files in dist/ to V8 bytecode
RUN find dist -name "*.js" -exec npx bytenode --compile {} \; \
    && echo 'require("bytenode");require("./agents/auth-service/src/main.jsc");' > dist/main-loader.js \
    && find dist -name "*.js" ! -name "main-loader.js" -delete \
    && find dist -name "*.js.map" -delete \
    && find dist -name "*.d.ts" -delete

# Production image
FROM node:20-alpine

WORKDIR /app

# Install dumb-init for proper signal handling
RUN apk add --no-cache dumb-init curl

# Create non-root user
RUN addgroup -g 1001 -S nodejs && \
    adduser -S nestjs -u 1001

# Copy package files
COPY --chown=nestjs:nodejs agents/auth-service/package*.json ./

# Install production dependencies only
RUN npm ci --only=production && npm cache clean --force

# Copy built application from builder
COPY --from=builder --chown=nestjs:nodejs /workspace/agents/auth-service/dist ./dist

ENV NODE_ENV=production

USER nestjs

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
  CMD curl -f http://localhost:3000/health || exit 1

ENTRYPOINT ["dumb-init", "--"]

CMD ["node", "dist/main-loader.js"]
