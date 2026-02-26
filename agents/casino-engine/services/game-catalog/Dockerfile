# Dockerfile for game-catalog service
# Build from casino-engine root: docker build -f services/game-catalog/Dockerfile -t nexusgames/game-catalog:local .

FROM node:20-alpine AS builder

WORKDIR /app

# Copy root package files
COPY package*.json ./
COPY turbo.json ./

# Copy shared packages
COPY shared ./shared

# Copy game-catalog service
COPY services/game-catalog ./services/game-catalog

# Install all dependencies (including workspace dependencies)
RUN npm install

# Build via turbo
RUN npm run build --filter=game-catalog
RUN find services shared -name "*.map" -delete

# Compile JS to V8 bytecode
RUN find services/game-catalog/dist -name "*.js" -exec npx bytenode --compile {} \; \
    && echo 'require("bytenode");require("./main.jsc");' > services/game-catalog/dist/main-loader.js \
    && find services/game-catalog/dist -name "*.js" ! -name "main-loader.js" -delete \
    && find services/game-catalog/dist -name "*.js.map" -delete \
    && find services/game-catalog/dist -name "*.d.ts" -delete

# Production stage
FROM node:20-alpine

WORKDIR /app

RUN apk add --no-cache dumb-init

# Create non-root user
RUN addgroup -g 1001 -S nodejs && \
    adduser -S nodejs -u 1001

# Copy built application
COPY --from=builder --chown=nodejs:nodejs /app/services/game-catalog/dist ./dist
COPY --from=builder --chown=nodejs:nodejs /app/node_modules ./node_modules
COPY --from=builder --chown=nodejs:nodejs /app/services/game-catalog/package.json ./

# Copy built shared packages into node_modules
COPY --from=builder --chown=nodejs:nodejs /app/shared/common/dist ./node_modules/@casino-engine/common/dist
COPY --from=builder --chown=nodejs:nodejs /app/shared/common/package.json ./node_modules/@casino-engine/common/
COPY --from=builder --chown=nodejs:nodejs /app/shared/types/dist ./node_modules/@casino-engine/types/dist
COPY --from=builder --chown=nodejs:nodejs /app/shared/types/package.json ./node_modules/@casino-engine/types/

ENV NODE_ENV=production

EXPOSE 3001

USER nodejs

HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:3001/health || exit 1

ENTRYPOINT ["dumb-init", "--"]
CMD ["node", "dist/main-loader.js"]
