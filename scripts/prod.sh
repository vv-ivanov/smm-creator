#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."

COMPOSE="docker compose -f compose.yaml -f compose.prod.yaml"

require-prod-env() {
  if [ ! -f .env.prod ]; then
    echo "Ошибка: создайте .env.prod на основе .env.example" >&2
    exit 1
  fi
  set -a
  # shellcheck disable=SC1091
  source .env.prod
  set +a
  if grep -qE 'CHANGE_ME|local-dev-password|local-app-password|0123456789abcdef' .env.prod; then
    echo "Ошибка: в .env.prod остались небезопасные значения по умолчанию" >&2
    exit 1
  fi
  if [[ "${APP_ORIGIN:-}" != https://* ]]; then
    echo "Ошибка: APP_ORIGIN в production должен начинаться с https://" >&2
    exit 1
  fi
  export NODE_ENV=production
}

case "${1:-deploy}" in
  deploy)
    require-prod-env
    $COMPOSE build
    $COMPOSE up -d --wait
    echo "Приложение развёрнуто на ${APP_ORIGIN}"
    ;;
  status)
    $COMPOSE ps
    ;;
  logs)
    $COMPOSE logs --tail=100 -f "${2:-web}"
    ;;
  backup)
    mkdir -p backups
    file="backups/$(date +%Y%m%d-%H%M%S).dump"
    docker compose exec -T db pg_dump -Fc -U "${POSTGRES_USER:-ai_office_migrator}" "${POSTGRES_DB:-ai_office}" > "$file"
    echo "Резервная копия: $file"
    find backups -name '*.dump' -mtime +14 -delete
    ;;
  restore)
    file="${2:?Укажите файл резервной копии}"
    test -f "$file"
    echo "ВНИМАНИЕ: текущая база будет заменена содержимым $file"
    read -r -p "Продолжить? [y/N] " confirm
    if [ "$confirm" = "y" ]; then
      docker compose exec -T db pg_restore --clean --if-exists -U "${POSTGRES_USER:-ai_office_migrator}" -d "${POSTGRES_DB:-ai_office}" < "$file"
      echo "Восстановление завершено"
    fi
    ;;
  down)
    $COMPOSE down
    ;;
  *)
    echo "Использование: ./scripts/prod.sh [deploy|status|logs|backup|restore|down]"
    exit 1
    ;;
esac
