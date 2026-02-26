# Dockerfile for aggregator-integration service
# Build from casino-engine root: docker build -f services/aggregator-integration/Dockerfile -t nexusgames/aggregator-integration:local .

FROM node:20-alpine AS builder

WORKDIR /app

# Install build dependencies
RUN apk add --no-cache python3 make g++

# Copy shared common package first
COPY shared/common ./shared/common

# Build shared common
WORKDIR /app/shared/common
RUN npm install && npm run build
RUN find dist -name "*.map" -delete

# Copy aggregator-integration service
WORKDIR /app/services/aggregator-integration
COPY services/aggregator-integration/package*.json ./

# Modify package.json to use local path instead of npm registry
RUN sed -i 's/"@casino-engine\/common": "\*"/"@casino-engine\/common": "file:..\/..\/shared\/common"/g' package.json

# Install dependencies
RUN npm install

# Copy source code
COPY services/aggregator-integration/. .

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

# Create non-root user
RUN addgroup -g 1001 -S nodejs && \
    adduser -S nestjs -u 1001

# Copy built application
COPY --from=builder --chown=nestjs:nodejs /app/services/aggregator-integration/dist ./dist
COPY --from=builder --chown=nestjs:nodejs /app/services/aggregator-integration/node_modules ./node_modules
COPY --from=builder --chown=nestjs:nodejs /app/services/aggregator-integration/package.json ./

# Copy built common package into node_modules with its dependencies
COPY --from=builder --chown=nestjs:nodejs /app/shared/common/dist ./node_modules/@casino-engine/common/dist
COPY --from=builder --chown=nestjs:nodejs /app/shared/common/package.json ./node_modules/@casino-engine/common/
COPY --from=builder --chown=nestjs:nodejs /app/shared/common/node_modules ./node_modules/@casino-engine/common/node_modules

# Also copy to /shared/common for path resolution (file: protocol creates symlink to original path)
COPY --from=builder --chown=nestjs:nodejs /app/shared/common/dist /shared/common/dist
COPY --from=builder --chown=nestjs:nodejs /app/shared/common/package.json /shared/common/
COPY --from=builder --chown=nestjs:nodejs /app/shared/common/node_modules /shared/common/node_modules

ENV NODE_ENV=production

USER nestjs

# Expose port
EXPOSE 3007

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:3007/v1/api/health || exit 1

# Use dumb-init for proper signal handling
ENTRYPOINT ["dumb-init", "--"]

# Start application
CMD ["node", "dist/main-loader.js"]
