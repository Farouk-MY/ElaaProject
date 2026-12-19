#!/bin/sh
set -eu

echo '{"level":"log","context":"Entrypoint","message":"Running Prisma database migrations"}'
npx prisma migrate deploy

if [ "${AUTO_SEED_DEMO:-true}" = "true" ]; then
  echo '{"level":"log","context":"Entrypoint","message":"Checking demo seed state"}'
  node prisma/seed.mjs --if-empty
fi

echo '{"level":"log","context":"Entrypoint","message":"Starting LastCall NestJS backend"}'
exec node dist/main.js
