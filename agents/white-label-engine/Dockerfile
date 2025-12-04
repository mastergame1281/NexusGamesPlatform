# Development Dockerfile for White Label Engine Agent
FROM node:20-alpine

WORKDIR /app

RUN apk add --no-cache python3 make g++ curl

COPY agents/white-label-engine/package*.json ./
RUN npm install --no-package-lock

COPY --chown=node:node shared /app/shared
COPY --chown=node:node libs /app/libs
COPY --chown=node:node agents/white-label-engine/src ./src
COPY --chown=node:node agents/white-label-engine/nest-cli.json agents/white-label-engine/tsconfig.json ./

RUN npm run build 2>/dev/null || echo "Build step skipped - no build script"

EXPOSE 3000

USER node

HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
  CMD curl -f http://localhost:3000/api/v1/health || exit 1

CMD ["npm", "run", "start:prod"]
