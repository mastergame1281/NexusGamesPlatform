FROM node:20-alpine AS builder

WORKDIR /app

COPY package*.json ./
COPY turbo.json ./
COPY shared ./shared
COPY services/content-service ./services/content-service

RUN npm install
RUN npm run build --filter=content-service

FROM node:20-alpine

WORKDIR /app

COPY --from=builder /app/services/content-service/dist ./dist
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/services/content-service/package.json ./

EXPOSE 3006

CMD ["node", "dist/main"]
