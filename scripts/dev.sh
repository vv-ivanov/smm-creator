#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT_DIR="$PWD"

ensure-env() {
  if [ ! -f .env ]; then
    cp .env.example .env
    local secret
    secret="$(openssl rand -hex 32)"
    local key
    key="$(openssl rand -hex 32)"
    sed -i.bak "s|^BETTER_AUTH_SECRET=.*|BETTER_AUTH_SECRET=${secret}|" .env && rm .env.bak
    sed -i.bak "s|^ENCRYPTION_KEY=.*|ENCRYPTION_KEY=${key}|" .env && rm .env.bak
    echo "Создан .env с уникальными локальными секретами. НЕ используйте его в production."
  fi
}

case "${1:-up}" in
  up)
    if [ "${2:-}" = "--docker" ]; then
      ensure-env
      docker compose up --build --watch
    else
      ensure-env
      set -a
      # shellcheck disable=SC1091
      source .env
      set +a
      POSTGRES_PORT="${POSTGRES_PORT:-5432}"
      POSTGRES_DB="${POSTGRES_DB:-ai_office}"
      POSTGRES_USER="${POSTGRES_USER:-ai_office_migrator}"
      POSTGRES_PASSWORD="${POSTGRES_PASSWORD:-local-dev-password}"
      APP_DB_PASSWORD="${APP_DB_PASSWORD:-local-app-password}"
      export POSTGRES_PORT POSTGRES_DB POSTGRES_USER POSTGRES_PASSWORD APP_DB_PASSWORD
      export DATABASE_URL="postgresql://ai_office_app:${APP_DB_PASSWORD}@127.0.0.1:${POSTGRES_PORT}/${POSTGRES_DB}"
      export MIGRATION_DATABASE_URL="postgresql://${POSTGRES_USER}:${POSTGRES_PASSWORD}@127.0.0.1:${POSTGRES_PORT}/${POSTGRES_DB}"
      export SMTP_HOST=127.0.0.1
      export PORT="${PORT:-3000}"
      export APP_ORIGIN="${APP_ORIGIN:-http://localhost:${PORT}}"
      export BETTER_AUTH_URL="${BETTER_AUTH_URL:-http://localhost:${PORT}}"
      # Host development owns the public app and worker processes.
      docker compose stop web worker >/dev/null 2>&1 || true
      docker compose up -d db mailpit
      echo "Ожидание готовности PostgreSQL..."
      until docker compose exec -T db pg_isready -U "$POSTGRES_USER" -d "$POSTGRES_DB" >/dev/null 2>&1; do sleep 1; done
      docker compose exec -T db sh /docker-entrypoint-initdb.d/10-roles.sh || true
      if [ ! -x apps/web/node_modules/.bin/nuxi ] || [ ! -x apps/worker/node_modules/.bin/tsx ]; then
        echo "Зависимости не установлены. Установите pnpm@12 и выполните pnpm install --frozen-lockfile."
        exit 1
      fi
      (cd apps/worker && ./node_modules/.bin/tsx src/migrate.ts)
      (
        cd apps/web
        exec ./node_modules/.bin/nuxi dev --host 127.0.0.1 --port "$PORT"
      ) &
      web_pid=$!
      (
        cd apps/worker
        exec ./node_modules/.bin/tsx watch src/index.ts
      ) &
      worker_pid=$!
      cleanup() {
        kill "$web_pid" "$worker_pid" 2>/dev/null || true
        wait "$web_pid" "$worker_pid" 2>/dev/null || true
      }
      trap cleanup INT TERM EXIT
      echo "Nuxt dev: http://localhost:${PORT}"
      echo "Mailpit: http://localhost:8025"
      wait "$web_pid"
    fi
    ;;
  down)
    docker compose down
    ;;
  reset)
    read -r -p "Удалить все данные PostgreSQL и перезапустить проект? [y/N] " confirm
    if [ "$confirm" = "y" ]; then
      docker compose down -v
      docker compose up --build
    fi
    ;;
  *)
    echo "Использование: ./scripts/dev.sh [up|down|reset] [--docker]"
    exit 1
    ;;
esac
