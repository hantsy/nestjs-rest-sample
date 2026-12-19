# Build stage. Angular 22's CLI requires Node ^22.22.3 || ^24.15.0 || >=26
# (see .github/workflows/build.yml), so this image uses node:26 while the
# server images stay on node:24.
FROM node:26-alpine AS build
LABEL maintainer="Hantsy Bai"
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY . .
RUN npx ng build

# Production stage: plain nginx serving the static SPA, plus the API reverse
# proxy baked in as an envsubst template (nginx/default.conf.template) that
# the official image's docker-entrypoint.d scripts render into
# /etc/nginx/conf.d/default.conf at container start. Set API_UPSTREAM to
# point the proxy at a backend; the k8s manifests set it to http://app:3000.
FROM nginx:alpine
ENV NGINX_ENTRYPOINT_LOCAL_RESOLVERS=1
ENV NGINX_ENVSUBST_FILTER="^(API_UPSTREAM|NGINX_LOCAL_RESOLVERS)$"
COPY nginx/19-qualify-api-upstream.envsh /docker-entrypoint.d/19-qualify-api-upstream.envsh
RUN chmod +x /docker-entrypoint.d/19-qualify-api-upstream.envsh
COPY --from=build /app/dist/client/browser /usr/share/nginx/html
COPY nginx/default.conf.template /etc/nginx/templates/default.conf.template
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:80/ || exit 1
