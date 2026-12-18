# La versión de Node se fija en un solo lugar: NODE_VERSION en docker-compose.yml
# (por defecto 24, igual que .nvmrc y "engines" en package.json).
ARG NODE_VERSION=24

FROM node:${NODE_VERSION}-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
# npm ci instala exactamente lo del lockfile; engine-strict falla si Node no es 24
RUN npm ci --omit=dev --no-audit --no-fund

FROM node:${NODE_VERSION}-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY --chown=node:node . .
USER node
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=3s --start-period=10s --retries=5 \
  CMD wget -qO- http://127.0.0.1:3000/api/health || exit 1
CMD ["node", "app.js"]
