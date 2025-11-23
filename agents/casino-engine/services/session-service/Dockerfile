FROM node:20-alpine AS builder

WORKDIR /app

COPY package*.json ./
COPY turbo.json ./
COPY shared ./shared
COPY services/session-service ./services/session-service

RUN npm install
RUN npm run build --filter=session-service

FROM node:20-alpine

WORKDIR /app

COPY --from=builder /app/services/session-service/dist ./dist
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/services/session-service/package.json ./

EXPOSE 3004

CMD ["node", "dist/main"]
