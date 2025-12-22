FROM node:20-alpine AS builder

WORKDIR /app

COPY package*.json ./
COPY turbo.json ./
COPY shared ./shared
COPY services/game-catalog ./services/game-catalog

RUN npm install
RUN npm run build --filter=game-catalog

FROM node:20-alpine

WORKDIR /app

COPY --from=builder /app/services/game-catalog/dist ./dist
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/services/game-catalog/package.json ./

EXPOSE 3001

CMD ["node", "dist/main"]
# Build trigger v1.0.1
