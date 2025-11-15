FROM node:20-alpine AS builder

WORKDIR /app

COPY package*.json ./
COPY turbo.json ./
COPY shared ./shared
COPY services/provider-integration ./services/provider-integration

RUN npm install
RUN npm run build --filter=provider-integration

FROM node:20-alpine

WORKDIR /app

COPY --from=builder /app/services/provider-integration/dist ./dist
COPY --from=builder /app/services/provider-integration/node_modules ./node_modules
COPY --from=builder /app/services/provider-integration/package.json ./

EXPOSE 3002

CMD ["node", "dist/main"]
