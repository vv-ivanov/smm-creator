#!/bin/sh
set -eu
export POSTGRES_PASSWORD="$(openssl rand -hex 24)"
container=$(docker run --pull=never --rm -d -p 127.0.0.1::5432 -e POSTGRES_PASSWORD -e POSTGRES_DB=office_isolated postgres:18-bookworm)
trap 'docker stop -t 1 "$container" >/dev/null' EXIT
port=$(docker port "$container" 5432/tcp | cut -d: -f2)
for i in $(seq 1 30); do
 if docker exec "$container" pg_isready -h 127.0.0.1 -U postgres >/dev/null; then break; fi
 sleep 1
done
export OFFICE_TEST_PORT="$port"
node_modules/.bin/vitest run --config vitest.integration.config.ts tests/integration/services.test.ts
