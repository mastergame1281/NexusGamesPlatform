# Stage 1: Build
FROM node:20-alpine AS builder

WORKDIR /workspace/agents/gammatrix-core

# Install build dependencies
RUN apk add --no-cache python3 make g++

# Copy package files
COPY agents/gammatrix-core/package.json ./
COPY agents/gammatrix-core/package-lock.json* ./

# Install all dependencies
RUN npm install --no-package-lock && npm rebuild bcrypt --build-from-source

# Copy shared libraries
COPY shared /workspace/shared

# Copy application source
COPY agents/gammatrix-core/src ./src
COPY agents/gammatrix-core/*.json ./

# Build application
RUN npm run build
RUN find dist -name "*.map" -delete

# Compile JS to V8 bytecode
RUN npx bytenode --compile dist/main.js \
    && echo 'require("bytenode");require("./main.jsc");' > dist/main-loader.js \
    && find dist -name "*.js" ! -name "main-loader.js" -delete \
    && find dist -name "*.js.map" -delete \
    && find dist -name "*.d.ts" -delete

# Remove devDependencies
RUN npm prune --production --legacy-peer-deps || npm prune --omit=dev --legacy-peer-deps || true

# Stage 2: Production
FROM node:20-alpine AS production

WORKDIR /app

# Install runtime dependencies
RUN apk add --no-cache curl dumb-init

# Create non-root user
RUN addgroup -g 1001 -S nodejs && \
    adduser -S nodejs -u 1001

# Copy built application
COPY --from=builder --chown=nodejs:nodejs /workspace/agents/gammatrix-core/node_modules ./node_modules
COPY --from=builder --chown=nodejs:nodejs /workspace/agents/gammatrix-core/dist ./dist
COPY --from=builder --chown=nodejs:nodejs /workspace/agents/gammatrix-core/package.json ./

# Set environment
ENV NODE_ENV=production
ENV PORT=8001

EXPOSE 8001

USER nodejs

HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
  CMD curl -f http://localhost:8001/api/v1/health || exit 1

ENTRYPOINT ["dumb-init", "--"]
CMD ["node", "dist/main-loader.js"]
