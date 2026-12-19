# AI Office

Мультитенантный SaaS для автопилота контента малого бизнеса: контент-план, генерация публикаций и медиа, расписание и публикация в социальных сетях. Целевой продукт и тарифы описаны в [docs/PRODUCT.md](docs/PRODUCT.md); фактически реализованные возможности перечислены ниже.

## Стек

- **Nuxt 4** (Vue 3 + Nitro) — лендинг, кабинет, API.
- **PostgreSQL 18** — данные, auth, очередь (pg-boss).
- **Drizzle ORM** — схема и SQL-миграции.
- **Better Auth** — регистрация, сессии, организации.
- **Docker Compose** — воспроизводимый запуск.

## Быстрый старт (локально, только Docker)

Требования: Docker с Compose v2.

```bash
cp .env.example .env
# Сгенерируйте уникальные секреты:
# BETTER_AUTH_SECRET=$(openssl rand -hex 32)
# ENCRYPTION_KEY=$(openssl rand -hex 32)
# Подставьте их в .env

docker compose up --build
```

Что поднимется:

- `db` — PostgreSQL 18 с автоматическим созданием runtime-роли.
- `migrate` — одноразовый сервис: advisory lock → Drizzle-миграции → pg-boss → выдача прав.
- `web` — Nuxt на `http://localhost:3000`.
- `worker` — обработчик очереди.
- `mailpit` — тестовая почта на `http://localhost:8025`.

Проверка:

```bash
node scripts/smoke.mjs
```

## Разработка с hot-reload на хосте

Требования: Node.js 26, Corepack, Docker.

```bash
./scripts/dev.sh
```

Скрипт создаст `.env` с уникальными секретами, поднимет только БД и Mailpit в Docker, применит миграции и запустит Nuxt + worker на хосте с hot-reload. Порт PostgreSQL можно изменить через `POSTGRES_PORT` в `.env`.

Для генерации черновиков добавьте ключ OpenRouter в корневой `.env`:

```dotenv
OPENROUTER_API_KEY=sk-or-v1-...
```

После изменения ключа перезапустите dev-сервер. Не отправляйте этот ключ в чат и не добавляйте `.env` в систему контроля версий.

Остановка: `Ctrl+C`, затем `./scripts/dev.sh down`.
Полный сброс данных: `./scripts/dev.sh reset`.

## Production

```bash
cp .env.example .env.prod
# Заполните .env.prod: уникальные секреты, APP_ORIGIN=https://..., DOMAIN=...
./scripts/prod.sh deploy
```

Prod-режим: non-root контейнеры, `read_only` для web, `cap_drop ALL`, `no-new-privileges`, Caddy с TLS, БД без опубликованного порта.

Команды: `./scripts/prod.sh status | logs web | backup | restore <file> | down`.

## Проверки качества

```bash
corepack pnpm lint
corepack pnpm typecheck
corepack pnpm test
corepack pnpm build
```

## Структура

```
apps/web        — Nuxt: лендинг, кабинет, API
apps/worker     — очередь pg-boss, heartbeat, graceful stop
packages/
  config        — env-схема (fail-fast), pino с redaction
  contracts     — Zod DTO, enums, валидация форм
  core          — статусы, tenant-логика, AES-256-GCM, ошибки
  db            — Drizzle-схема (auth + app), миграции с advisory lock
  jobs          — обёртка pg-boss
docs/           — продукт, архитектура, безопасность, интеграции, UX/SEO
infra/          — Caddy, инициализация ролей БД
scripts/        — dev.sh, prod.sh, smoke.mjs
```

## Что реализовано

- Лендинг с честной матрицей «Сейчас / При активном адаптере / Пока недоступно».
- Регистрация, подтверждение email, вход, организации с ролями.
- Профиль бизнеса и настройки автоматизаций с безопасными defaults.
- Сценарии (CRUD), материалы (черновики, расписание), документы (загрузка).
- Генерация черновиков постов по профилю бизнеса и активным сценариям через OpenRouter с лимитом бюджета и учётом фактической стоимости. Для включения задайте `OPENROUTER_API_KEY` в `.env`.
- Telegram-каналы: проверка прав бота, шифрование токена (AES-256-GCM).
- Отложенная публикация текста в Telegram через worker: подтверждение `message_id`, ограниченные повторы при `429`, без автоповтора при неоднозначном результате.
- Ручное разрешение статуса `unknown` владельцем или администратором с записью в аудит.
- Журнал операций, лимиты, tenant-изоляция на каждом API-запросе.

## Что пока не реализовано

Генерация и публикация изображений/видео, контентный автопилот, публикация в VK и Instagram, автоответы, RAG и оплата пока не реализованы. Telegram принимает только текстовые публикации. Ответы на отзывы Ozon, Wildberries и Avito не входят в объём продукта v1. Статусы отражают подтверждённое состояние внешних операций.

## Безопасность

См. `docs/SECURITY.md`. Ключевое: tenant-guards на каждом запросе, Argon2id, rate limit, CSRF/Origin, шифрование секретов с версией ключа, advisory lock миграций, non-root контейнеры.
