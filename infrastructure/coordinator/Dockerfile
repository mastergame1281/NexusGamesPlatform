# Coordinator Dashboard Dockerfile
FROM node:20-alpine

WORKDIR /app

RUN apk add --no-cache curl

COPY package*.json ./
RUN npm ci

COPY --chown=node:node ../../shared /app/shared
COPY --chown=node:node . .

RUN npm run build

EXPOSE 9000

USER node

HEALTHCHECK --interval=30s --timeout=10s --start-period=20s --retries=3 \
  CMD curl -f http://localhost:9000/health || exit 1

CMD ["npm", "start"]
