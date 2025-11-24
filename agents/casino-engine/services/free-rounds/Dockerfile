FROM node:20-alpine AS builder

WORKDIR /app

COPY package*.json ./
COPY turbo.json ./
COPY shared ./shared
COPY services/free-rounds ./services/free-rounds

RUN npm install
RUN npm run build --filter=free-rounds

FROM node:20-alpine

WORKDIR /app

COPY --from=builder /app/services/free-rounds/dist ./dist
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/services/free-rounds/package.json ./

EXPOSE 3005

CMD ["node", "dist/main"]
