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

FROM node:20-alpine

WORKDIR /app

# Copy service dist
COPY --from=builder /app/services/provider-integration/dist ./dist

# Copy node_modules first
COPY --from=builder /app/node_modules ./node_modules

# Copy built shared packages (overwriting symlinks with actual files)
COPY --from=builder /app/shared/common/dist ./node_modules/@casino-engine/common/dist
COPY --from=builder /app/shared/common/package.json ./node_modules/@casino-engine/common/
COPY --from=builder /app/shared/types/dist ./node_modules/@casino-engine/types/dist
COPY --from=builder /app/shared/types/package.json ./node_modules/@casino-engine/types/

# Copy service package.json
COPY --from=builder /app/services/provider-integration/package.json ./

EXPOSE 3002

CMD ["node", "dist/main"]
