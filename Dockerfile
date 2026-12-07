# Development image for FixPoint. It holds the toolchain only: the source is bind-mounted
# at /app by docker-compose.yml, and dependencies are installed by docker/entrypoint.sh.
FROM node:26.14.0-trixie-slim

# Keep equal to the @playwright/test version in package.json, or the browser won't match the test runner.
ARG PLAYWRIGHT_VERSION=1.65.2
ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright \
    NEXT_TELEMETRY_DISABLED=1

RUN apt-get update \
 && apt-get install -y --no-install-recommends openssl ca-certificates \
 && npx -y playwright@${PLAYWRIGHT_VERSION} install --with-deps chromium \
 && rm -rf /var/lib/apt/lists/* /root/.npm

# Run as the host user's uid/gid so files written into the bind mount
# (lockfile, migrations, generated client) are owned by the developer.
ARG UID=1000
ARG GID=1000
RUN groupmod -o -g "${GID}" node && usermod -o -u "${UID}" -g "${GID}" node

USER node
WORKDIR /app
EXPOSE 3000

ENTRYPOINT ["sh", "/app/docker/entrypoint.sh"]
CMD ["npm", "run", "dev"]
