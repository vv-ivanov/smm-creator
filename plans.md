# План реализации AI Office и статус

Легенда:

- ✅ — реализовано (файлы существуют, указана проверка)
- 🟡 — частично / есть оговорки
- ⬜ — не реализовано
- 🔧 — найдено и исправлено в ходе работы

Обновлено: 17.12.2026. Статус отражает фактическое содержимое репозитория, а не намерения.

---

## A. Планирование и документация

| Задача                                            | Статус | Артефакт                           |
| ------------------------------------------------- | ------ | ---------------------------------- |
| Продуктовые требования и границы MVP              | ✅     | `docs/PRODUCT.md`                  |
| Дорожная карта по этапам                          | ✅     | `docs/ROADMAP.md`                  |
| Архитектура (Nuxt fullstack + worker, без NestJS) | ✅     | `docs/ARCHITECTURE.md`             |
| Security baseline                                 | ✅     | `docs/SECURITY.md`                 |
| Исследование официальных API                      | ✅     | `docs/INTEGRATIONS.md`             |
| UX/CRO/SEO-аудит                                  | ✅     | `docs/UXSEO.md`                    |
| Контент лендинга                                  | ✅     | `docs/CONTENT.md`                  |
| Матрица приёмки + независимый QA Muse             | ✅     | `docs/ACCEPTANCE.md`               |
| Решение по RLS (отложено с триггером)             | ✅     | `docs/ADR-001-tenant-isolation.md` |
| README с командами запуска                        | ✅     | `README.md`                        |

## B. Инфраструктура и Docker

| Задача                                                                | Статус | Проверка / примечание                                                                                                                        |
| --------------------------------------------------------------------- | ------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Monorepo pnpm + Node 26 + lockfile                                    | ✅     | `package.json`, `pnpm-workspace.yaml`, `pnpm-lock.yaml`                                                                                      |
| Dockerfile multi-target (deps/build/dev/web/worker/migrate)           | ✅     | `Dockerfile`                                                                                                                                 |
| compose.yaml: db, migrate, web, worker                                | ✅     | `docker compose config` — OK                                                                                                                 |
| compose.override.yaml: порты loopback + Mailpit                       | ✅     | `compose.override.yaml`                                                                                                                      |
| compose.prod.yaml: Caddy, non-root, read_only, cap_drop               | ✅     | `compose.prod.yaml`                                                                                                                          |
| Инициализация runtime-роли БД                                         | ✅     | `infra/db/roles.sh`                                                                                                                          |
| One-shot migrate с advisory lock + выдача прав                        | ✅     | `packages/db/src/migrate.ts`, `apps/worker/src/migrate.ts`                                                                                   |
| Скрипты dev/prod/smoke                                                | ✅     | `scripts/dev.sh`, `scripts/prod.sh`, `scripts/smoke.mjs`                                                                                     |
| 🔧 Имя проекта Compose (была ошибка «project name must not be empty») | ✅     | добавлено `name: ai-office`                                                                                                                  |
| 🔧 corepack отсутствует в node:26-bookworm-slim                       | ✅     | заменено на `npm install -g pnpm@12.30.0`                                                                                                    |
| 🔧 Docker context захватывал локальные зависимости                     | ✅     | добавлен `.dockerignore`: локальные `node_modules`, env-файлы и результаты сборки не попадают в образ                                       |
| 🔧 Worker падал при регистрации `post.publish`                         | ✅     | очередь создаётся до `work()`; контейнер worker после чистой сборки healthy                                                                  |
| 🔧 Локальный dev зависел от сломанного Corepack                         | ✅     | `scripts/dev.sh` использует установленные Nuxt/tsx напрямую, задаёт host DB URL и запускает web/worker с hot reload                         |
| Локальное окружение и ключи                                            | ✅     | `.env.example` содержит host `DATABASE_URL`, `.gitignore` исключает `.env`, ключ OpenRouter задаётся в корневом `.env`                    |
| Сборка образов и полный запуск со smoke                               | ✅     | `docker compose build`, `docker compose up -d`, миграция и `scripts/smoke.mjs` прошли. На машине порт PostgreSQL занят, локальный запуск выполнен через `POSTGRES_PORT=5433` |
| Backup/restore                                                        | 🟡     | команды есть в `scripts/prod.sh`, реальный restore-тест не выполнялся                                                                        |

## C. Пакеты

| Пакет                                                    | Статус | Содержимое                                                                                                         |
| -------------------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------ |
| `packages/config`                                        | ✅     | Zod env-схема fail-fast, pino с redaction секретов                                                                 |
| `packages/contracts`                                     | ✅     | Zod DTO: auth, onboarding, профиль, автоматизации, сценарии, посты, каналы, enums                                  |
| `packages/core`                                          | ✅     | tenant-функции, статусные переходы постов (включая `unknown`), AES-256-GCM с AAD и версией ключа, ошибки, JobsPort |
| `packages/db`                                            | ✅     | Drizzle-схема `auth` + `app` (18 таблиц), connection, миграции с advisory lock                                     |
| `packages/jobs`                                          | ✅     | обёртка pg-boss                                                                                                    |
| SQL-миграция                                             | ✅     | `packages/db/migrations/0000_faithful_fixer.sql` — сгенерирована drizzle-kit                                       |
| 🔧 `invitation.created_at` (SCHEMA_MISMATCH Better Auth) | ✅     | добавлено в `auth-schema.ts`                                                                                       |
| 🔧 Тип pg-boss (`PgBoss.Job`)                            | ✅     | заменено на `type Job`                                                                                             |

## D. Backend API

| Модуль                                                            | Статус | Маршруты                                                                                                                                  |
| ----------------------------------------------------------------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Better Auth (Argon2id, verify email, rate limit, org plugin)      | ✅     | `/api/auth/**` через `auth.handler`                                                                                                       |
| Сессия и список организаций                                       | ✅     | `GET /api/session`                                                                                                                        |
| Health с проверкой БД                                             | ✅     | `GET /api/health`                                                                                                                         |
| Tenant-guard по `member` на каждом запросе                        | ✅     | `server/utils/tenant.ts` (`requireTenant`, `requireUser`)                                                                                 |
| 🔧 Session check не должен читать тело POST до валидатора            | ✅     | заголовки для Better Auth копируются напрямую, `readValidatedBody` получает исходный поток запроса                                         |
| CSRF/Origin + security headers                                    | ✅     | `server/middleware/security.ts`                                                                                                           |
| Audit append-only журнал                                          | ✅     | `server/utils/audit.ts`                                                                                                                   |
| Онбординг организации                                             | ✅     | `POST /api/orgs/:orgId/onboarding`                                                                                                        |
| Обзор кабинета (реальные счётчики)                                | ✅     | `GET .../overview`                                                                                                                        |
| Профиль бизнеса (GET/PUT + version/409)                           | ✅     | `.../business`                                                                                                                            |
| Автоматизации AI-продавец/AI-SMM (defaults выкл.)                 | ✅     | `.../automation` + version                                                                                                                |
| Сценарии CRUD                                                     | ✅     | `.../scenarios`, `.../scenarios/:id`                                                                                                      |
| Материалы: черновик, редактирование только draft                  | ✅     | `.../posts`, `.../posts/:id`                                                                                                              |
| Расписание только при подключённом канале, прошлое запрещено      | ✅     | `.../posts/:id/schedule`, `/unschedule`                                                                                                   |
| Telegram: getMe + getChatMember(can_post_messages), токен AES-GCM | ✅     | `POST .../channels`                                                                                                                       |
| Отключение канала с очисткой секрета                              | ✅     | `DELETE .../channels/:id`                                                                                                                 |
| Документы: PDF/TXT/MD ≤10 МБ, magic bytes, приватный путь         | ✅     | `.../documents`, `.../documents/:id`                                                                                                      |
| Журнал операций                                                   | ✅     | `GET .../activity`                                                                                                                        |
| robots.txt / sitemap.xml по корневым путям                        | ✅     | перенесено в `server/routes/` (было ошибочно в `/api/*`)                                                                                  |
| Реальная публикация текста в Telegram (worker)                    | ✅     | `apps/worker/src/post-publisher.ts`, адаптер `packages/core/src/telegram.ts`; подтверждённый message_id и безопасная обработка 429/ошибок |
| Планировщик отложенных Telegram-публикаций                        | ✅     | worker опрашивает due posts, ставит идемпотентные задания, использует lease и не повторяет неоднозначную отправку                         |
| Ручное разрешение `unknown`                                       | ✅     | owner/admin API + UI: отметить подтверждённое сообщение или повторить после подтверждения отсутствия поста                                |
| OpenRouter: генерация черновиков и учёт `usage.cost`              | ✅     | Серверный адаптер, Qwen Flash по умолчанию, фактическая стоимость и токены записываются в `ai_runs`                                       |
| Ограничение расходов и идемпотентность AI-запросов                | ✅     | Ежемесячный лимит по плану, резерв затрат под row lock организации, повтор по generationId                                                |
| Статус `unknown` при неоднозначной отправке + ручное разрешение   | ✅     | сетевые ошибки и ответы без подтверждения переводятся в `unknown`; автоматический повтор запрещён                                         |

## E. Frontend

| Модуль                                                                | Статус | Примечание                                                             |
| --------------------------------------------------------------------- | ------ | ---------------------------------------------------------------------- |
| Лендинг (11 компонентов + availability matrix)                        | ✅     | prerender, canonical из config, честные статусы функций                |
| Планируемые тарифы без имитации оплаты                                | ✅     | `LandingPricing`                                                       |
| Доступность: skip-link, focus-visible, reduced-motion, мобильное меню | ✅     |                                                                        |
| Layout кабинета с навигацией и выходом                                | ✅     | `layouts/dashboard.vue`                                                |
| 🔧 Корневой Nuxt layout и имена UI-компонентов                        | ✅     | `app.vue` подключает `<NuxtLayout>`, `nuxt.config.ts` регистрирует `landing` и `ui` без префиксов                                          |
| Login/Register через Better Auth                                      | ✅     | min пароль 15, ветка подтверждения email                               |
| Onboarding с защитой от повторного создания организации               | ✅     | `pages/app/onboarding.vue`                                             |
| Обзор с реальными данными                                             | ✅     | `pages/app/index.vue`                                                  |
| Профиль и автоматизации с 409 без потери ввода                        | ✅     | `business.vue`, `automation.vue`                                       |
| Сценарии CRUD + шаблоны                                               | ✅     | `scenarios.vue`                                                        |
| Материалы и расписание (без имитации published)                       | ✅     | `posts/index.vue`, `posts/[postId].vue`                                |
| AI-черновик поста по профилю бизнеса и активным сценариям             | ✅     | `POST .../posts/generate`, серверный OpenRouter, фактическая стоимость |
| Каналы: токен write-only, Avito/Instagram = unavailable               | ✅     | `channels.vue`                                                         |
| Документы с честным «AI пока не использует файлы»                     | ✅     | `documents.vue`                                                        |
| Журнал операций                                                       | ✅     | `activity.vue`                                                         |
| UI-кит состояний (alert/empty/skeleton/status/header)                 | ✅     | `components/ui/*`                                                      |

## F. Проверки качества

| Проверка                                                         | Статус | Результат                                                                                               |
| ---------------------------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------- |
| `nuxi typecheck` (web)                                           | ✅     | 0 ошибок после исправлений                                                                              |
| `tsc --noEmit` для packages/config/contracts/core/db/jobs/worker | ✅     | 0 ошибок                                                                                                |
| drizzle-kit generate                                             | ✅     | миграция создана                                                                                        |
| `nuxi build`                                                     | ✅     | локально завершился без ошибок пререндера                                                               |
| Smoke preview: `/`, `/login`, `/register`, редирект `/app`       | ✅     | подтверждено Muse                                                                                       |
| ESLint                                                           | ✅     | `node_modules/.bin/eslint .` прошёл                                                                     |
| Vitest config + unit-тесты core/Telegram/OpenRouter              | ✅     | 6 файлов, 23 теста пройдены                                                                             |
| Playwright config + публичные e2e                                | ✅     | Chromium: 3 из 3 публичных сценариев пройдены                                                           |
| Integration-тесты tenant A/B, гонки квот, идемпотентность        | ⬜     | описаны в ACCEPTANCE, код не написан                                                                    |
| docker compose build + up + smoke                                | ✅     | Docker build и запуск прошли, миграция завершилась успешно, `/`, `/api/health`, `/robots.txt`, `/sitemap.xml`, `/login` ответили штатно |
| Независимый QA Muse по пограничным сценариям                     | ⬜     | назначен планом, запуск после стабилизации сборки                                                       |

## G. Не реализовано (осознанно вне текущего контура)

- AI-автоответы и входящие диалоги.
- RAG по загруженным документам.
- Генерация и публикация изображений и видео.
- Avito и Instagram.
- AI-аватары и TTS.
- OCR и использование документов моделью.
- Оплата и выдача тарифных лимитов.
- MFA, список/отзыв сессий, экспорт/удаление аккаунта.
- RLS в PostgreSQL (отложено по `ADR-001` с явными триггерами).
- CSP с nonce (security headers частично есть, CSP не настроен).
- S3-адаптер (файлы пока в приватном volume вне webroot).
- Строгий production hardening: SBOM, Trivy, внешний пентест.

## H. Следующие шаги по приоритету

1. Добавить integration-тесты tenant A/B, гонок бюджета и идемпотентности на отдельной тестовой PostgreSQL.
2. Пройти сквозной сценарий: регистрация → письмо → организация → профиль → генерация черновика → расписание.
3. Проверить генерацию OpenRouter с рабочим API key, затем добавить маршрутизацию моделей и настройку лимитов расходов по тарифам.
4. Проверить публикацию Telegram на тестовом канале с bot token, включая 429, перезапуск worker и неоднозначный результат.
5. Провести независимое QA по пограничным сценариям из `ACCEPTANCE.md`.
