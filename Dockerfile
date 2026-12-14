FROM node:24-bookworm-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1 PLAYLOG_STANDALONE=1
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
ARG NEXT_PUBLIC_SITE_URL
ARG NEXT_PUBLIC_ADMIN_USERNAME
ARG NEXT_PUBLIC_PROFILE_NAME
ARG NEXT_PUBLIC_SOURCE_URL
ARG NEXT_PUBLIC_BLOG_URL
ARG NEXT_PUBLIC_TIME_ZONE
RUN npm run build

FROM node:24-bookworm-slim AS server
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3000 PLAYLOG_LOCAL_SETTINGS=0
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
COPY --from=build /app/LICENSE /app/THIRD_PARTY_NOTICES.md /app/docs/*.txt ./licenses/
RUN mkdir -p .data .next/cache && chown node:node .data .next/cache
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s CMD ["node","-e","fetch('http://127.0.0.1:3000/sprout.svg').then(r=>process.exit(r.ok?0:1))"]
CMD ["node","server.js"]
