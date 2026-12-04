# Image de production de l'API Plume. Build depuis la racine du monorepo :
#   docker build -f apps/api/Dockerfile .
FROM node:24-alpine AS build
WORKDIR /repo
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
RUN pnpm install --frozen-lockfile --filter @plume/api...
COPY tsconfig.base.json ./
COPY packages/shared packages/shared
COPY apps/api apps/api
RUN pnpm --filter @plume/shared build && pnpm --filter @plume/api build
# Dépendances de production seules, @plume/shared (compilé) compris
RUN pnpm --filter @plume/api deploy --prod --legacy /out \
  && cp -r apps/api/dist /out/dist

FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build --chown=node:node /out /app
USER node
EXPOSE 3000
CMD ["node", "dist/main.js"]
