FROM node:20-alpine AS builder

WORKDIR /app

COPY package*.json ./
COPY turbo.json ./
COPY shared ./shared
COPY services/lobby-service ./services/lobby-service

RUN npm install
RUN npm run build --filter=lobby-service

FROM node:20-alpine

WORKDIR /app

COPY --from=builder /app/services/lobby-service/dist ./dist
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/services/lobby-service/package.json ./

EXPOSE 3003

CMD ["node", "dist/main"]
