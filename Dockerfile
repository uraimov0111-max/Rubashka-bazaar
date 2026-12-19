FROM node:24-bookworm-slim AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build
FROM node:24-bookworm-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY --from=builder /app/build ./build
COPY database ./database
USER node
CMD ["sh","-c","node database/migrate.mjs && node database/render-catalog.mjs && exec node build/apps/api/server.js"]
