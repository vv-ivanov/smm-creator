# Техническая архитектура MVP

Решения подготовлены субагентом-архитектором Haiku Max 17.12.2026 после проверки первоисточников. Продуктовые требования — в PRODUCT.md, приёмка — в ACCEPTANCE.md.

## 1. Архитектурный выбор

Используем **Nuxt 4 fullstack и отдельный процесс worker**, а не Nuxt + NestJS.

Причины:

- один TypeScript runtime и один домен для cookies/auth;
- общие Zod-контракты UI и API;
- меньше инфраструктуры и сетевых границ;
- AI-оркестрация остаётся независимой от HTTP в packages и исполняется worker-ом;
- NestJS можно добавить позже без переноса доменной логики.

## 2. Стек

- Node.js 26 LTS, pnpm 12 через Corepack, lockfile обязателен.
- Nuxt 4.7, Vue 3, TypeScript 6, Nuxt UI 4.
- Nitro/h3 server routes, Zod 4 в packages/contracts.
- better-auth + organization plugin + официальный Drizzle adapter.
- PostgreSQL 18, Drizzle ORM и SQL-миграции в репозитории.
- pg-boss для очередей и расписаний в той же PostgreSQL; Redis не нужен в MVP.
- AI SDK для последующего LlmPort; FakeLlm для тестов.
- Telegram Bot API через HTTPS/fetch, SDK не требуется для публикации.
- pino с redaction секретов.
- Vitest, @nuxt/test-utils, Playwright.
- Caddy для production reverse proxy/TLS.

Не используем: MinIO (архивирован), Lucia (deprecated), alpha/RC-версии фреймворков и ORM, Temporal/Kubernetes/микросервисы.

## 3. Структура

```text
apps/
  web/                 # Nuxt: страницы, UI и тонкие Nitro handlers
  worker/              # очереди, AI, публикации, graceful shutdown
packages/
  contracts/           # Zod DTO, enums, вход API и выход AI
  config/              # fail-fast env и logger
  db/                  # Drizzle schema и migrations
  core/                # use cases, роли, лимиты, переходы, порты, crypto
  ai/                  # LlmPort, OpenRouter и FakeLlm
  jobs/                # изолированная pg-boss реализация JobsPort
scripts/               # dev/prod/backup
Dockerfile
compose.yaml
compose.override.yaml
compose.prod.yaml
```

SRP: handlers только валидируют запрос, проверяют доступ, вызывают use case и маппируют ответ. packages/core не импортирует Nuxt, h3, Vue или pg-boss. Репозитории организации всегда получают organizationId из проверенной серверной сессии.

## 4. БД

Три PostgreSQL-схемы: auth (better-auth), app (домен), pgboss (очередь).

Основные таблицы app:

- organization_settings: organization_id, plan_code, timezone.
- ai_profiles: настройки бизнеса, описание, аудитория, tone, goals, forbidden_topics, version.
- automation_settings: режимы AI-продавца/SMM, расписание, эскалация и лимиты (добавлено из PRODUCT).
- scenarios: название, тип, цель, инструкции, активность, version.
- channels: тип, external_ref, title, status, зашифрованный секрет, key_version.
- posts: body, status, origin, channel_id, scheduled_at, publish timestamps, external_message_id, attempts, last_error, version.
- documents: метаданные загрузок и статус обработки (файл вне публичной static).
- ai_runs: статус, модель, prompt_version, input/output, токены, стоимость, ошибка.
- usage_counters: organization_id + metric + period_start, used.
- audit_events: actor, action, entity, безопасный data, request_id, created_at.

Все tenant-строки содержат organization_id. Время — timestamptz UTC. Часовой пояс используется только при вводе/отображении и расчёте расписания.

Статусы постов: draft → scheduled → publishing → published/failed. Допустимы unschedule/cancel и повтор failed → scheduled. Текст меняется только в draft. published/cancelled терминальны.

## 5. Инварианты

- Роль проверяется по auth.member, а не по полям браузера.
- Чужой ресурс возвращает единый 404; member на admin-операции получает 403.
- Внешние AI/публикации выполняет worker, не HTTP-запрос.
- Изменение состояния, audit event и постановка job выполняются в одной транзакции.
- Лимит расходуется атомарным INSERT ... ON CONFLICT ... WHERE used < limit.
- Секреты шифруются AES-256-GCM через node:crypto, версия ключа хранится рядом.
- Секреты не попадают в API, HTML, логи, audit или URL ошибок.
- Каждая мутация пишет ровно одно audit event в той же транзакции.
- Повтор job не должен создавать дубль; singletonKey и уникальные ограничения обязательны.
- Выход AI валидируется Zod и создаёт только черновик.

## 6. API и страницы

Auth: /api/auth/** через better-auth, организации через organization plugin.

Доменные маршруты /api/orgs/:orgId/*:

- GET/PUT ai-profile с optimistic version.
- GET/PUT automation-settings.
- GET/POST/PATCH/DELETE scenarios и scenarios/:id.
- GET/POST/DELETE channels и channels/:id.
- GET/POST documents и DELETE documents/:id.
- GET/POST posts, GET/PATCH posts/:id.
- POST posts/:id/schedule, unschedule, cancel.
- POST ai/post-drafts, GET ai/runs/:id.
- GET usage, GET audit-events.
- GET /api/health — public liveness/readiness с проверкой БД.

Страницы:

- /, /login, /register.
- /app/onboarding.
- /app — обзор.
- /app/business — профиль бизнеса.
- /app/automation — AI-продавец и AI-SMM.
- /app/scenarios.
- /app/channels.
- /app/documents.
- /app/posts и /app/posts/[id].
- /app/activity и /app/settings.

## 7. Очереди

- ai.post-draft: retryLimit 2, backoff, zod output, FakeLlm.
- post.publish: singletonKey=postId, группа channelId, concurrency 1 на канал, retryLimit 3.
- posts.dispatch-due: UTC cron раз в минуту, due posts выбираются FOR UPDATE SKIP LOCKED.
- web не выполняет pg-boss migration/supervision; это делает worker/migrate.
- SIGTERM останавливает приём новых job и корректно завершает текущие.

У Telegram нет ключа идемпотентности. Состояние publishing, singletonKey, сохранение message_id и ручной повтор только из failed уменьшают риск, но не дают математической гарантии при сбое между внешней отправкой и записью результата.

## 8. Docker Compose

- db: postgres:18-bookworm, volume, pg_isready; порт только loopback в dev.
- migrate: одноразовый target, Drizzle migrations затем pg-boss migrate; restart no.
- web: Nuxt .output, non-root, health через /api/health.
- worker: non-root, graceful stop и heartbeat.
- mailpit: только dev.
- caddy: только prod.
- prod не публикует PostgreSQL и использует restart: unless-stopped.

Dockerfile: node:26-bookworm-slim, pnpm через Corepack, отдельные targets deps/build/web/worker/migrate/dev. Образы не содержат .env и devDependencies в production.

Скрипты:

- ./scripts/dev.sh — БД/Mailpit в Docker, приложение на хосте.
- ./scripts/dev.sh --docker — полный стек в контейнерах.
- ./scripts/dev.sh down — остановка без удаления volume.
- ./scripts/dev.sh reset — удаление данных только после подтверждения.
- ./scripts/prod.sh deploy/status/logs/backup/down.
- backup через pg_dump -Fc, restore тестируется на временной БД.

## 9. Обязательные тесты

- Unit: статусы, роли, лимиты, Zod, crypto.
- Integration: tenant matrix A/B для каждого ресурса, optimistic locking, audit rollback.
- 20 параллельных AI-запросов при лимите 5 → ровно 5 accepted.
- Два диспетчера не публикуют один пост дважды.
- Повтор job, retry и окончательный failed.
- E2E: регистрация → организация → настройки → сценарий → черновик → расписание → FakePublisher published.
- Docker: чистый запуск, повторный запуск, health, non-root, отсутствие секретов, backup/restore.

## 10. Границы MVP

Сейчас: лендинг, auth/организации, настройки, сценарии, черновики/расписание, документы, реестр интеграций, журнал/лимиты, очередь и тестовый Publisher. Реальный Telegram и OpenRouter включаются только при корректных env и не имитируются при их отсутствии.

Позже: RAG/pgvector, Redis/BullMQ, реальные Avito/Instagram, медиапроизводство, биллинг и полноценная CRM. После независимого integration research отчёт дополняет этот документ.
