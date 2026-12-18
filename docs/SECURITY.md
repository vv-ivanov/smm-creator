# Security baseline AI Office

Подготовлено независимым Haiku Max security reviewer. Приоритеты согласованы с KISS: P0 обязателен для системного MVP, P1 включается перед публичным запуском или соответствующей интеграцией.

## P0 — auth и доступ

- Только Better Auth с emailAndPassword и organization. Не использовать deprecated Lucia и самописные сессии/JWT.
- Пин версии и отслеживание security advisories.
- requireEmailVerification, revokeSessionsOnPasswordReset, одноразовые reset tokens с коротким TTL.
- Пароль 15–128 символов, без композиционных правил. Argon2id через поддерживаемую библиотеку с параметрами не ниже OWASP; если конфигурация Better Auth не позволяет безопасно заменить hash, зафиксировать ADR и не ослаблять молча.
- Rate limit в БД: sign-in около 5/мин/IP, reset/resend около 3/10 мин. Прокси перезаписывает X-Forwarded-For.
- Secure HttpOnly SameSite=Lax cookies в production, без токенов в localStorage. cookieCache не использовать для критичных проверок.
- Origin/CSRF checks не отключать. Свои mutation API принимают JSON, проверяют Origin/Sec-Fetch-Site и не используют GET для побочных действий.
- callback/next только из allowlist относительных путей; запрет //, backslash и absolute URL.

## P0 — tenant и RBAC

- Организация определяется сессией и свежей проверкой member на каждом запросе. activeOrganizationId только UX.
- Не член организации получает 404; член без права — 403.
- orgId/role/userId из body/query/headers не участвуют в авторизации и не попадают в mass assignment.
- Централизованные requireSession/requireOrgRole и scoped repositories. Прямой DB client в страницах запрещён.
- Все tenant foreign keys проверяются вместе с organization_id; составные FK там, где поддерживается схема.
- owner/admin; нельзя назначить роль выше своей, удалить или понизить последнего owner.
- Каждый ресурс покрыт tenant matrix A/B на list/get/create/patch/delete.
- RLS рекомендуется security reviewer уже сейчас. Архитектор обязан принять и задокументировать решение: RLS или ADR с причинами отложить, усиленными scoped repo, составными FK и тестами.

## P0 — API/XSS/SSRF

- Zod allowlist DTO; ORM records целиком не возвращать.
- Пользовательский текст и LLM output не выводить через v-html. Markdown только с sanitizer allowlist позже.
- API и авторизованные страницы Cache-Control: private, no-store; не использовать CDN/SWR кэш.
- Security headers: nosniff, frame-ancestors none/X-Frame-Options DENY, Referrer-Policy, HSTS на HTTPS, Permissions-Policy.
- CSP с nonce без unsafe-eval и unsafe-inline в script-src. Сначала report-only при необходимости, затем enforce.
- Same-origin, CORS не открывать. trustedOrigins только точный production origin.
- В MVP не делать fetch по пользовательским URL. Сайт сохраняется как текст. Для будущего URL import нужен полноценный SSRF guard с DNS/IP checks и redirect policy.

## P0 — секреты и AI

- Секреты инфраструктуры только в серверном env/secret files; runtimeConfig.public пустой от секретов.
- Секреты интеграций в БД: AES-256-GCM, случайный 96-bit IV, AAD org_id/integration_id/purpose, key_version, auth tag.
- Ключ шифрования не хранится рядом с БД/backup. Ротация и restore описаны в runbook.
- API возвращает только статус/маску. Секрет проверяется canary-тестом в HTML, __NUXT_DATA__, API, логах и .output/public.
- Telegram URL с токеном не логировать; тела запросов, cookies, auth headers, prompts, ответы LLM и webhook payload не логировать.
- pino redact для password/token/secret/cookie/authorization/apiKey.
- LLM output недоверен: не HTML, не URL, не SQL, не код и не авторизация действий.
- AI вызывается только worker-ом, модели из server allowlist, output/reasoning бюджет и стоимость ограничены.

## P0 — очередь и идемпотентность

- Атомарные бизнес-квоты в PostgreSQL, не read-check-write.
- Mutation и audit/outbox/job в одной транзакции.
- Optimistic version на редактировании и условные UPDATE на статусах.
- Публикации имеют UNIQUE(content_version_id, channel_id), claim через FOR UPDATE SKIP LOCKED, lease owner/until и fencing при записи результата.
- Перед отправкой сохраняется sending. После явного message_id — sent. Явный отказ — failed. 429 — retry по Retry-After.
- Таймаут/5xx/обрыв после возможной отправки — unknown без автоповтора. Решение принимает человек, действие аудируется.
- Отключение канала/организации останавливает новые claim. Есть kill switch автопубликации.

## P0 — загрузки

- MVP: PDF/TXT/MD, лимит 10 МБ и квоты на организацию; содержимое не парсить.
- Проверка magic bytes, не только расширение/MIME браузера. SVG запрещён.
- Имя только метаданные; storage path org_id/uuid вне public/webroot.
- Приватное скачивание после проверки организации, Content-Disposition attachment и nosniff.
- SHA256, size, detected type, uploaded_by, status.
- ClamAV обязателен до RAG/раздачи файлов другим пользователям, но не блокирует системный каркас.

## P0 — Docker и БД

- Production non-root, без devDependencies, без .env/secrets в образе, без docker.sock/privileged/latest.
- PostgreSQL не публикует порт в prod. Сеть data internal; наружу только proxy.
- cap_drop ALL, no-new-privileges, read_only где совместимо, tmpfs /tmp, limits и логротация.
- db/migrate/web/worker depends_on с health/service_completed_successfully.
- Отдельный one-shot migrate с advisory lock, повторный запуск no-op; db push/synchronize запрещены.
- Приложение не использует superuser. Миграционная и runtime роли разделены; audit append-only для runtime.
- Health через Node fetch, не curl. Worker heartbeat.
- Backup pg_dump -Fc и обязательный restore test. Ключи не в том же архиве.

## P1 — перед публичным запуском

- MFA для автопубликации и чувствительных действий.
- Account-level anti-bruteforce, CAPTCHA при спаме, список/отзыв сессий.
- Удаление/экспорт аккаунта и данных, политика хранения ПДн.
- ClamAV, SBOM/Trivy/gitleaks/osv-scanner в CI, подпись образов, внешний security review.
- KMS/Vault при нескольких хостах, WAL/PITR при реальных публикациях и платежах.
- 152-ФЗ/GDPR и региональные условия AI-провайдеров определяют production-хостинг.

## Обязательные негативные тесты

- Чужой orgId в path/body/query/header не даёт доступа ни к одному ресурсу.
- Неверный Origin/CSRF, неправильный content type и open redirect отклоняются.
- 14-символьный пароль отклоняется, шестая попытка входа ограничивается.
- Canary secret не встречается нигде, кроме зашифрованной записи.
- Пять параллельных workers вызывают публикацию один раз; таймаут даёт unknown.
- 20 параллельных запросов при лимите 5 дают ровно 5 резервирований.
- Фальшивый PDF/SVG/path traversal/большой файл отклоняются.
- Приложение без секретов не стартует, runtime не делает DDL, контейнер не root.
- Повторная миграция no-op, restore из backup проходит smoke test.
