# Image de production du front Plume (SvelteKit, adapter-node). Le build est autonome :
# aucune dépendance à installer à l'exécution. Build depuis la racine du monorepo :
#   docker build -f apps/web/Dockerfile .
FROM node:24-alpine AS build
WORKDIR /repo
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/shared/package.json packages/shared/
COPY apps/web/package.json apps/web/
RUN pnpm install --frozen-lockfile --filter @plume/web...
COPY tsconfig.base.json ./
COPY packages/shared packages/shared
COPY apps/web apps/web
RUN pnpm --filter @plume/shared build && pnpm --filter @plume/web build

FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=3000
COPY --from=build --chown=node:node /repo/apps/web/build ./build
RUN echo '{"type":"module"}' > package.json
USER node
EXPOSE 3000
CMD ["node", "build"]
