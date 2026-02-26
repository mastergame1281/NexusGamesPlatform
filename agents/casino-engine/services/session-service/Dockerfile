# Dockerfile for session-service
# Build from casino-engine root: docker build -f services/session-service/Dockerfile -t nexusgames/session-service:local .

FROM node:20-alpine AS builder

WORKDIR /app

# Copy root package files
COPY package*.json ./
COPY turbo.json ./

# Copy shared packages
COPY shared ./shared

# Copy session-service
COPY services/session-service ./services/session-service

# Install all dependencies (including workspace dependencies)
RUN npm install

# Build via turbo
RUN npm run build --filter=session-service
RUN find services shared -name "*.map" -delete

# Compile JS to V8 bytecode
RUN find services/session-service/dist -name "*.js" -exec npx bytenode --compile {} \; \
    && echo 'require("bytenode");require("./main.jsc");' > services/session-service/dist/main-loader.js \
    && find services/session-service/dist -name "*.js" ! -name "main-loader.js" -delete \
    && find services/session-service/dist -name "*.js.map" -delete \
    && find services/session-service/dist -name "*.d.ts" -delete

# Production stage
FROM node:20-alpine

WORKDIR /app

RUN apk add --no-cache dumb-init

# Create non-root user
RUN addgroup -g 1001 -S nodejs && \
    adduser -S nodejs -u 1001

# Copy built application
COPY --from=builder --chown=nodejs:nodejs /app/services/session-service/dist ./dist
COPY --from=builder --chown=nodejs:nodejs /app/node_modules ./node_modules
COPY --from=builder --chown=nodejs:nodejs /app/services/session-service/package.json ./

# Copy built shared packages into node_modules
COPY --from=builder --chown=nodejs:nodejs /app/shared/common/dist ./node_modules/@casino-engine/common/dist
COPY --from=builder --chown=nodejs:nodejs /app/shared/common/package.json ./node_modules/@casino-engine/common/
COPY --from=builder --chown=nodejs:nodejs /app/shared/types/dist ./node_modules/@casino-engine/types/dist
COPY --from=builder --chown=nodejs:nodejs /app/shared/types/package.json ./node_modules/@casino-engine/types/

ENV NODE_ENV=production

EXPOSE 3004

USER nodejs

HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:3004/health || exit 1

ENTRYPOINT ["dumb-init", "--"]
CMD ["node", "dist/main-loader.js"]
