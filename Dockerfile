# Stage 1: Build the React frontend (same-origin /api)
FROM node:24-bookworm-slim AS client-build

WORKDIR /app/client

COPY client/package.json client/package-lock.json ./
RUN npm ci

COPY client/public ./public
COPY client/src ./src

ENV CI=true
RUN npm run build

# Stage 2: Install production-only backend dependencies
FROM node:24-bookworm-slim AS server-deps

WORKDIR /app/server

COPY server/package.json server/package-lock.json ./
RUN npm ci --omit=dev

# Stage 3: Final runtime image (Express + compiled React build + FFmpeg)
FROM node:24-bookworm-slim AS runtime

RUN apt-get update \
  && apt-get install -y --no-install-recommends ffmpeg ca-certificates \
  && rm -rf /var/lib/apt/lists/* \
  && ffmpeg -hide_banner -version | head -n 1

ENV NODE_ENV=production

WORKDIR /app/server

COPY --chown=node:node --from=server-deps /app/server/node_modules ./node_modules
COPY --chown=node:node server/package.json ./
COPY --chown=node:node server/app.js ./
COPY --chown=node:node server/config ./config
COPY --chown=node:node server/middleware ./middleware
COPY --chown=node:node server/models ./models
COPY --chown=node:node server/routes ./routes
COPY --chown=node:node server/services ./services
COPY --chown=node:node --from=client-build /app/client/build /app/client/build

USER node

# Render injects PORT at runtime (defaults to 10000 on Render)
EXPOSE 10000

CMD ["node", "app.js"]
