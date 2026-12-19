# Build stage
FROM node:24-alpine AS build
LABEL maintainer="Hantsy Bai"
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY prisma ./prisma
RUN npx prisma generate --schema=prisma/schema.prisma
COPY . .
RUN npm run build

# Production stage
FROM node:24-alpine
WORKDIR /app
COPY --from=build /app/dist ./dist
# Includes the client generated under prisma/generated/prisma in the build stage.
COPY --from=build /app/prisma ./prisma
# prisma.config.ts is needed by `prisma migrate deploy` (schema/migrations
# paths + datasource url), which the k8s initContainer runs at deploy time.
COPY package.json package-lock.json ./
COPY --from=build /app/prisma.config.ts ./prisma.config.ts
# No --ignore-scripts here (unlike the build stage): the prisma CLI is a
# runtime dependency (k8s migration initContainer), and @prisma/engines'
# postinstall bakes the schema-engine binary into the image so migrate never
# downloads engines at runtime. npm >= 12 blocks install scripts unless the
# root package.json#allowScripts keys match the RESOLVED versions in
# package-lock.json — keep them in sync when bumping prisma, or the image
# silently loses its engines again. bcrypt ships musl/glibc prebuilds, so its
# node-gyp-build install script is a no-op fallback on alpine.
RUN npm ci --omit=dev
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:3000/ || exit 1
CMD ["node", "dist/main"]
