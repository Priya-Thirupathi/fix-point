#!/bin/sh
# Runs on every `docker compose up` / `docker compose run app ...`.
set -e
cd /app

# Install dependencies only when the lockfile has changed since the last install.
if [ ! -f package-lock.json ]; then
  echo "[entrypoint] no package-lock.json yet: npm install"
  npm install
fi
want="$(sha256sum package-lock.json | cut -d' ' -f1)"
have="$(cat node_modules/.lock-sha 2>/dev/null || true)"
if [ "$want" != "$have" ]; then
  echo "[entrypoint] lockfile changed: npm ci"
  npm ci
  echo "$want" > node_modules/.lock-sha
fi

npx prisma generate
npx prisma migrate deploy
# Safe to repeat: existing slots are skipped (upsert on startsAt).
npx prisma db seed

exec "$@"
