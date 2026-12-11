# Build on CI, not on the constrained staging machine.
ARG NODE_IMAGE=node:24-bookworm-slim
FROM ${NODE_IMAGE} AS build
WORKDIR /build
RUN npm install --global pnpm@10.11.0
COPY . .
RUN pnpm install --frozen-lockfile
RUN pnpm --filter @mudra/server build
RUN pnpm --filter @mudra/server deploy --prod --legacy /out

FROM ${NODE_IMAGE} AS runtime
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /out/package.json ./package.json
COPY --from=build /out/node_modules ./node_modules
COPY --from=build /build/apps/server/dist ./dist
USER node
CMD ["node", "dist/entrypoints/api.js"]
