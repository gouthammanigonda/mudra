# Build on CI, not on the constrained staging machine.
ARG NODE_IMAGE=node:24-bookworm-slim
FROM ${NODE_IMAGE} AS build
WORKDIR /build
RUN npm install --global pnpm@10.11.0
COPY . .
RUN pnpm install --frozen-lockfile
RUN pnpm --filter @mudra/server build
RUN pnpm --filter @mudra/server deploy --prod --legacy /out

FROM build AS identity-build
RUN pnpm --filter @mudra/server exec tsc -p tests/tsconfig.hosted-identity.json
RUN pnpm --filter @mudra/web fonts:licenses \
    && pnpm --filter @mudra/web tokens:build \
    && pnpm --filter @mudra/web exec vite build --mode identity-acceptance

FROM ${NODE_IMAGE} AS hosted-identity
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /out/package.json ./package.json
COPY --from=build /out/node_modules ./node_modules
COPY --from=identity-build /build/apps/server/dist ./dist
COPY --from=identity-build /build/apps/web/dist-identity-acceptance ./dist/identity-web
USER node

# Explicit target; the default runtime remains the private health-only image.
FROM build AS preview-build
RUN pnpm --filter @mudra/web build --mode identity-preview

FROM ${NODE_IMAGE} AS identity-preview
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /out/package.json ./package.json
COPY --from=build /out/node_modules ./node_modules
COPY --from=build /build/apps/server/dist ./dist
COPY --from=preview-build /build/apps/web/dist-identity-preview ./preview-web
USER node
CMD ["node", "dist/entrypoints/identity-preview.js"]

FROM ${NODE_IMAGE} AS runtime
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /out/package.json ./package.json
COPY --from=build /out/node_modules ./node_modules
COPY --from=build /build/apps/server/dist ./dist
USER node
CMD ["node", "dist/entrypoints/api.js"]
