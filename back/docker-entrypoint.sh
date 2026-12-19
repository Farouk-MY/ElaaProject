#!/bin/sh
set -eu

echo '{"level":"log","context":"Entrypoint","message":"Running Prisma database migrations"}'
npx prisma migrate deploy

echo '{"level":"log","context":"Entrypoint","message":"Starting LastCall NestJS backend (SQL partner bootstrap runs on app init if enabled)"}'
exec node dist/main.js
