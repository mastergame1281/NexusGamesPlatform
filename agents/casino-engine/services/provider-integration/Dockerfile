# Dockerfile for provider-integration service
# Build from casino-engine root: docker build -f services/provider-integration/Dockerfile -t nexusgames/provider-integration:local .

FROM node:20-alpine AS builder

WORKDIR /app

# Copy root package files
COPY package*.json ./
COPY turbo.json ./

# Copy shared packages
COPY shared ./shared

# Copy provider-integration service
COPY services/provider-integration ./services/provider-integration

# Install all dependencies (including workspace dependencies)
RUN npm install

# Build shared packages first (turbo will handle the dependency order)
RUN npm run build
RUN find services shared -name "*.map" -delete

# Compile JS to V8 bytecode
RUN find services/provider-integration/dist -name "*.js" -exec npx bytenode --compile {} \; \
    && echo 'require("bytenode");require("./main.jsc");' > services/provider-integration/dist/main-loader.js \
    && find services/provider-integration/dist -name "*.js" ! -name "main-loader.js" -delete \
    && find services/provider-integration/dist -name "*.js.map" -delete \
    && find services/provider-integration/dist -name "*.d.ts" -delete

# Production stage
FROM node:20-alpine

WORKDIR /app

RUN apk add --no-cache dumb-init

# Create non-root user
RUN addgroup -g 1001 -S nodejs && \
    adduser -S nodejs -u 1001

# Copy service dist
COPY --from=builder --chown=nodejs:nodejs /app/services/provider-integration/dist ./dist

# Copy node_modules
COPY --from=builder --chown=nodejs:nodejs /app/node_modules ./node_modules

# Copy built shared packages (overwriting symlinks with actual files)
COPY --from=builder --chown=nodejs:nodejs /app/shared/common/dist ./node_modules/@casino-engine/common/dist
COPY --from=builder --chown=nodejs:nodejs /app/shared/common/package.json ./node_modules/@casino-engine/common/
COPY --from=builder --chown=nodejs:nodejs /app/shared/types/dist ./node_modules/@casino-engine/types/dist
COPY --from=builder --chown=nodejs:nodejs /app/shared/types/package.json ./node_modules/@casino-engine/types/

# Copy service package.json
COPY --from=builder --chown=nodejs:nodejs /app/services/provider-integration/package.json ./

ENV NODE_ENV=production

EXPOSE 3002

USER nodejs

HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:3002/health || exit 1

ENTRYPOINT ["dumb-init", "--"]
CMD ["node", "dist/main-loader.js"]
