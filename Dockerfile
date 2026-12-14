FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
COPY backend/prisma ./backend/prisma
COPY prisma.config.ts ./
RUN npm ci --no-fund --no-audit
COPY . .
RUN npm run build
FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/scripts ./scripts
COPY --from=build /app/backend/prisma ./backend/prisma
COPY --from=build /app/prisma.config.ts ./
COPY --from=build /app/package.json ./
USER node
CMD ["node", "dist/backend/src/main.js"]
