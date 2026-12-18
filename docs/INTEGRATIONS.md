# Интеграции: официальные возможности и архитектурные ограничения

Исследование выполнено Haiku Max 17.12.2026 по первичным источникам. Это вход для ARCHITECTURE.md, а не разрешение на подключение всех сервисов.

## Решения по порядку подключения

1. Секреты, реестр адаптеров и честные статусы.
2. Приватное S3-хранилище для знаний и медиа.
3. OpenRouter для текста с лимитами и usage.cost.
4. Telegram-публикация текста, затем медиа.
5. Telegram-диалоги отдельным этапом.
6. fal/Fish/HeyGen после включения соответствующего этапа.
7. Avito только после выдачи ключей и подтверждения тарифа.
8. Instagram только после App Review, Business Verification и юридической оценки.

## Telegram

- Bot API позволяет публиковать через sendMessage/sendPhoto/sendVideo. Бот должен быть администратором с can_post_messages=true.
- Проверка подключения: getMe → getChatMember(chat_id, bot_id), а не только getMe/getChat.
- Текст до 4096 символов. Первый MVP использует sendMessage без parse_mode.
- Нет idempotency key и нет надёжного способа прочитать историю канала для разрешения неоднозначности.
- Ответ 2xx с message_id — единственный автоматический признак published.
- 429 с retry_after — retry_wait. Явные 400/401/403/404 — rejected/failed по политике.
- Таймаут, обрыв соединения или истёкший lease после возможной отправки — **unknown**, автоматический повтор запрещён. Только ручное разрешение владельцем с audit event.
- На канал последовательная отправка, ориентировочно не чаще 1 сообщения/с.
- Токен находится в пути Telegram URL: нельзя логировать URL и сырые HTTP-ошибки.
- Входящие webhook и polling не используются одновременно; для webhook поддерживается X-Telegram-Bot-Api-Secret-Token.
- Доступность api.telegram.org с production-хостинга проверять через getMe; обходные прокси не внедрять.

Источники: https://core.telegram.org/bots/api , /bots/faq , /bots/webhooks , /bots/api-changelog.

## Avito — unavailable сейчас

- Требуются платный тариф, регистрация приложения и выдача ключей. Мессенджер доступен не на всех тарифах.
- OAuth scopes messenger:read/write для стороннего приложения.
- Есть чтение чатов/сообщений, отправка текста, отметка прочтения и webhook.
- В исследованной спецификации не подтверждены подпись webhook и идемпотентность публикации.
- До реальных ключей и повторной сверки официальной документации адаптер возвращает unavailable, никогда success.

Источник: https://www.avito.ru/developers и официальная OpenAPI-спецификация (портал частично вернул HTTP 439, детали требуют повторной проверки).

## Instagram / Meta — unavailable сейчас

- Content Publishing состоит из создания media container, media_publish и проверки status_code.
- Нужны профессиональный аккаунт и соответствующий login flow/разрешения. Для клиентских аккаунтов — Advanced Access, App Review и Business Verification.
- Публичный HTTPS URL медиа обязателен на момент скачивания Meta.
- Сообщения ограничены окном диалога; публикация и сообщения имеют самостоятельные лимиты.
- В документации найдены противоречивые лимиты публикаций, поэтому нужен content_publishing_limit.
- Юридическая доступность для РФ требует отдельной оценки. Технический API не равен разрешению на продуктовое использование.

Источники: https://developers.facebook.com/docs/instagram-platform/overview , /content-publishing , /webhooks.

## OpenRouter

- Server-side POST /api/v1/chat/completions или Responses; tools поддерживаются.
- reasoning effort/max_tokens ограничивается отдельно; reasoning оплачивается как output и может израсходовать весь output budget.
- usage.cost сохранять по каждому вызову; также модель, provider request id, tokens и стоимость.
- models[]/fallbacks использовать осознанно, фактическая модель и цена могут отличаться.
- 402/403 не повторять; 429/5xx/таймаут — ограниченный backoff.
- provider.data_collection=deny и ZDR рассматривать по требованиям приватности; региональная маршрутизация зависит от плана.
- API key только на сервере, с собственным лимитом; Management API key приложению не нужен.

Источники: https://openrouter.ai/docs/llms.txt , /docs/use-cases/usage-accounting , /docs/use-cases/reasoning-tokens , /docs/api-reference/limits.

## fal.ai

- Асинхронная очередь: submit возвращает request_id/status_url/response_url; сохранять request_id сразу.
- Webhook имеет Ed25519-подпись по JWKS, timestamp с допуском ±300 секунд и request id для дедупликации.
- Ответить 2xx быстро, обработку выполнять через очередь.
- Выходные файлы могут быть публичными на CDN; копировать в приватный S3 и задавать lifecycle/TTL явно.
- В документации есть противоречия по сроку хранения, поэтому полагаться на CDN нельзя.
- Повторный платный submit без сверки предыдущего request_id запрещён.

Источники: https://fal.ai/docs/api-reference/inference-api/queue/submit.md , https://fal.ai/docs/documentation/model-apis/inference/webhooks.md , /media-expiration.md.

## HeyGen

- Использовать только API v3; v1/v2 sunset 31.10.2026.
- Avatar flow: POST /v3/models/avatars или /v3/videos → video_id → poll/webhook → подписанный временный video_url.
- engine указывать явно, не полагаться на меняющийся default.
- Для POST /v3/videos подтверждён Idempotency-Key на 24 часа; использовать внутренний job id.
- Реальные люди — только с разрешением/ consent flow; это продуктовый блокер, а не только техническая настройка.
- Зарегистрированные webhooks имеют HMAC-подпись и x-heygen-event-id; обычный callback_url не считать подписанным.

Источники: https://developers.heygen.com/docs/quick-start.md , /docs/models/avatar-6.md , /docs/reference/create-video.md , /docs/usage-limits.md.

## Fish Audio

- POST https://api.fish.audio/v1/tts, model=s3-pro; s1 deprecated.
- Ответ — синхронный поток аудиобайтов, а не URL. Worker сохраняет поток в S3.
- Повтор после начала получения/потери ответа может означать новую оплату; автоматические повторы ограничены ранними 429/5xx до потока.
- Scoped key и лимит расходов обязательны; согласие на клонирование голоса проверяется отдельно.

Источники: https://docs.fish.audio/api-reference/endpoint/openapi-v1/text-to-speech.md , https://docs.fish.audio/developer-guide/models-pricing/pricing-and-rate-limits.

## S3

- AWS SDK v3 @aws-sdk/client-s3 и s3-request-presigner.
- Приватный bucket; сервер генерирует ключ объекта и проверяет tenant до выдачи presigned GET.
- Presigned GET обычно 60–300 секунд, жёсткий предел 7 дней зависит от SigV4/учётных данных.
- MinIO не использовать: репозиторий архивирован. Конкретный управляемый/российский провайдер выбирается отдельно с учётом 152-ФЗ.

## Adapter contract

ChannelAdapter возвращает только:

- published { externalId, permalink? };
- rejected { safeError, connectionAction? };
- retry_later { afterSec?, safeError };
- unknown { safeError };
- unavailable { reason }.

AI adapter поддерживает generateText/submitJob/pollJob и сохраняет externalJobId до ожидания результата. Любой unavailable/fake адаптер запрещено представлять в UI как реально подключённый.

## Внутренние статусы

Публикация: queued → running → succeeded | retry_wait | failed | unknown. retry_wait возвращается в queued по run_after. unknown разрешается только человеком с аудитом.

Генерация: queued → submitted(externalJobId) → running → succeeded/failed/cancelled/timeout. После рестарта продолжается poll по externalJobId.

Общие правила: UNIQUE на внутреннюю операцию, условные UPDATE, lease_until, дедуп webhook по внешнему ID, Retry-After приоритетнее backoff, санитизированные ошибки без секретов.
