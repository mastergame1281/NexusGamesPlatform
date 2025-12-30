# Development Dockerfile for Bonus Engine Agent
FROM node:20-alpine

# Use /workspace as root to match monorepo structure for relative imports
WORKDIR /workspace/agents/bonus-engine

RUN apk add --no-cache python3 make g++ curl

COPY agents/bonus-engine/package*.json ./
RUN npm ci

# Copy shared libraries (relative paths require correct structure)
COPY shared /workspace/shared
COPY libs /workspace/libs

COPY --chown=node:node agents/bonus-engine/src ./src
COPY --chown=node:node agents/bonus-engine/*.json ./

# v10 - GraphQL temporarily disabled to achieve running state
RUN npm run build

EXPOSE 8004

USER node

HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
  CMD curl -f http://localhost:8004/health || exit 1

CMD ["npm", "run", "start:prod"]
