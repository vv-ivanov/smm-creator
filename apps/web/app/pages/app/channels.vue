<script setup lang="ts">
import {
  CHANNEL_TYPE_LABELS,
  dangerButtonClass,
  formatDateTime,
  hintClass,
  inputClass,
  labelClass,
  orgUrl,
  problemFromError,
  primaryButtonClass,
  secondaryButtonClass,
  type Channel,
} from "~/utils/api";

definePageMeta({ layout: "dashboard" });

useSeoMeta({
  title: "Каналы — AI Office",
  robots: "noindex, nofollow",
});

const channels = ref<Channel[]>([]);
const loading = ref(true);
const loadError = ref("");

const title = ref("");
const externalRef = ref("");
const secret = ref("");
const connecting = ref(false);
const connectError = ref("");
const connectSuccess = ref("");

const busyIds = reactive(new Set<string>());
const confirmDisableId = ref<string | null>(null);
const listError = ref("");

// Ozon/Wildberries were removed from the product: legacy rows from before
// the removal stay in the database but are no longer shown or offered.
const visibleChannels = computed(() =>
  channels.value.filter(
    (channel) => channel.type !== ("wb" as Channel["type"]) && channel.type !== ("ozon" as Channel["type"]),
  ),
);

async function load(): Promise<void> {
  loading.value = true;
  loadError.value = "";
  try {
    channels.value = await $fetch<Channel[]>(orgUrl("/channels"));
  } catch (error) {
    const problem = problemFromError(error, "Не удалось загрузить каналы.");
    loadError.value =
      problem.status === 403
        ? "Нет прав для просмотра каналов. Доступно владельцу и администратору организации."
        : problem.message;
  } finally {
    loading.value = false;
  }
}

onMounted(load);

function connectProblemMessage(problem: {
  status: number | null;
  message: string;
}): string {
  const message = problem.message.toLowerCase();
  if (message.includes("adapter is unavailable"))
    return "Этот адаптер сейчас недоступен и не может быть подключён.";
  if (message.includes("token is invalid"))
    return "Telegram отклонил токен бота. Проверьте, что токен скопирован полностью и без пробелов.";
  if (message.includes("administrator"))
    return "Бот должен быть администратором канала с правом публикации сообщений. Добавьте бота в администраторы и повторите подключение.";
  if (problem.status === 403)
    return "Нет прав для подключения каналов. Доступно владельцу и администратору организации.";
  return "Не удалось подключить канал. Проверьте токен, идентификатор чата и права бота, затем попробуйте ещё раз.";
}

async function connectTelegram(): Promise<void> {
  if (connecting.value) return;
  connectError.value = "";
  connectSuccess.value = "";
  if (title.value.trim().length < 2) {
    connectError.value = "Название канала — не короче 2 символов.";
    return;
  }
  if (!externalRef.value.trim()) {
    connectError.value =
      "Укажите публичный @username канала или числовой chat id.";
    return;
  }
  if (secret.value.trim().length < 10) {
    connectError.value =
      "Токен бота выглядит слишком коротким. Вставьте токен целиком из BotFather.";
    return;
  }
  connecting.value = true;
  try {
    const created = await $fetch<{
      id: string;
      type: string;
      title: string;
      status: string;
    }>(orgUrl("/channels"), {
      method: "POST",
      body: {
        type: "telegram",
        title: title.value.trim(),
        externalRef: externalRef.value.trim(),
        secret: secret.value.trim(),
      },
    });
    secret.value = "";
    connectSuccess.value = `Канал «${created.title}» подключён и проверен сервером.`;
    await load();
  } catch (error) {
    secret.value = "";
    const problem = problemFromError(error, "Не удалось подключить канал.");
    connectError.value =
      problem.status === 403
        ? connectProblemMessage(problem)
        : connectProblemMessage(problem);
  } finally {
    connecting.value = false;
  }
}

async function disableChannel(channel: Channel): Promise<void> {
  if (busyIds.has(channel.id)) return;
  listError.value = "";
  busyIds.add(channel.id);
  try {
    await $fetch(`${orgUrl("/channels")}/${channel.id}`, { method: "DELETE" });
    confirmDisableId.value = null;
    await load();
  } catch (error) {
    confirmDisableId.value = null;
    const problem = problemFromError(error, "Не удалось отключить канал.");
    listError.value =
      problem.status === 403
        ? "Нет прав для отключения каналов. Доступно владельцу и администратору организации."
        : problem.message;
  } finally {
    busyIds.delete(channel.id);
  }
}
</script>

<template>
  <div class="space-y-6">
    <AppPageHeader
      title="Каналы"
      description="Реестр адаптеров публикации. Секреты сохраняются только на сервере в зашифрованном виде и никогда не возвращаются в браузер."
    >
      <button
        type="button"
        :class="secondaryButtonClass"
        :disabled="loading"
        @click="load"
      >
        {{ loading ? "Обновляем…" : "Обновить список" }}
      </button>
    </AppPageHeader>

    <AppAlert v-if="loadError" tone="error" title="Не удалось загрузить каналы">
      <p>{{ loadError }}</p>
      <button
        type="button"
        :class="secondaryButtonClass"
        class="mt-3"
        @click="load"
      >
        Повторить загрузку
      </button>
    </AppAlert>

    <section
      aria-labelledby="channel-telegram-title"
      class="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6"
    >
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2
            id="channel-telegram-title"
            class="text-lg font-semibold text-slate-950"
          >
            Telegram
          </h2>
          <p class="mt-1 leading-6 text-slate-600">
            Подключение проверяет токен бота и право публикации в канале на
            сервере. Бот должен быть администратором канала с разрешением
            публиковать сообщения.
          </p>
        </div>
        <AppStatusBadge
          status="connected"
          kind="channel"
          label="Доступен для подключения"
        />
      </div>

      <AppAlert v-if="connectError" tone="error" class="mt-4">
        {{ connectError }}
      </AppAlert>
      <AppAlert v-if="connectSuccess" tone="success" class="mt-4">
        {{ connectSuccess }}
      </AppAlert>

      <form class="mt-5 space-y-5" novalidate @submit.prevent="connectTelegram">
        <div class="grid gap-5 sm:grid-cols-2">
          <div>
            <label :class="labelClass" for="telegram-title"
              >Название канала</label
            >
            <input
              id="telegram-title"
              v-model="title"
              :class="inputClass"
              class="mt-1.5"
              type="text"
              placeholder="Например, Новости бизнеса"
            />
          </div>
          <div>
            <label :class="labelClass" for="telegram-ref"
              >Username канала или chat id</label
            >
            <input
              id="telegram-ref"
              v-model="externalRef"
              :class="inputClass"
              class="mt-1.5"
              type="text"
              placeholder="@channel или -100…"
              autocomplete="off"
            />
            <p :class="hintClass">
              Публичный @username проще всего проверить: бот уже должен состоять
              в канале.
            </p>
          </div>
        </div>

        <div>
          <label :class="labelClass" for="telegram-secret"
            >Токен бота (только для записи)</label
          >
          <input
            id="telegram-secret"
            v-model="secret"
            :class="inputClass"
            class="mt-1.5"
            type="password"
            autocomplete="off"
            autocapitalize="off"
            spellcheck="false"
          />
          <p :class="hintClass">
            Токен отправляется один раз при подключении, шифруется на сервере и
            не показывается после сохранения. Поле очищается после каждой
            попытки.
          </p>
        </div>

        <button
          type="submit"
          :class="primaryButtonClass"
          :disabled="connecting"
          :aria-busy="connecting"
        >
          {{ connecting ? "Проверяем и подключаем…" : "Подключить Telegram" }}
        </button>
      </form>
    </section>

    <ServicePanel mode="channels" @connected="load" />
    <AppAlert v-if="listError" tone="error">
      {{ listError }}
    </AppAlert>

    <AppSkeleton
      v-if="loading && !channels.length"
      :rows="2"
      label="Загрузка каналов…"
    />

    <section v-else aria-labelledby="channel-list-title">
      <h2 id="channel-list-title" class="text-lg font-semibold text-slate-950">
        Подключённые каналы организации
      </h2>

      <AppEmpty
        v-if="!visibleChannels.length"
        class="mt-4"
        title="Каналы ещё не подключены"
        description="Подключите Telegram выше или дождитесь запуска других адаптеров. Без активного канала публикации остаются черновиками и планированием."
      />

      <ul v-else class="mt-4 space-y-3">
        <li
          v-for="channel in visibleChannels"
          :key="channel.id"
          class="rounded-2xl border border-slate-200 bg-white p-5"
        >
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div class="min-w-0">
              <p class="text-lg font-semibold text-slate-950">
                {{
                  channel.title ||
                  CHANNEL_TYPE_LABELS[channel.type] ||
                  channel.type
                }}
              </p>
              <p class="mt-0.5 text-sm text-slate-500">
                {{ CHANNEL_TYPE_LABELS[channel.type] || channel.type }}
                <span v-if="channel.externalRef">
                  · {{ channel.externalRef }}</span
                >
              </p>
              <p class="mt-1 text-sm text-slate-500">
                Последняя проверка:
                {{
                  channel.lastCheckedAt
                    ? formatDateTime(channel.lastCheckedAt)
                    : "не выполнялась"
                }}
              </p>
            </div>
            <AppStatusBadge :status="channel.status" kind="channel" />
          </div>

          <div class="mt-4 border-t border-slate-100 pt-4">
            <template v-if="channel.status !== 'disabled'">
              <template v-if="confirmDisableId !== channel.id">
                <button
                  type="button"
                  :class="dangerButtonClass"
                  :disabled="busyIds.has(channel.id)"
                  @click="confirmDisableId = channel.id"
                >
                  Отключить канал
                </button>
              </template>
              <template v-else>
                <span
                  class="mr-3 text-sm font-medium text-red-800"
                  role="alert"
                >
                  Отключить канал «{{ channel.title }}»? Сохранённый секрет
                  будет удалён, история операций сохранится.
                </span>
                <span class="inline-flex flex-wrap gap-2">
                  <button
                    type="button"
                    :class="dangerButtonClass"
                    :disabled="busyIds.has(channel.id)"
                    @click="disableChannel(channel)"
                  >
                    {{
                      busyIds.has(channel.id)
                        ? "Отключаем…"
                        : "Подтвердить отключение"
                    }}
                  </button>
                  <button
                    type="button"
                    :class="secondaryButtonClass"
                    @click="confirmDisableId = null"
                  >
                    Отмена
                  </button>
                </span>
              </template>
            </template>
            <p v-else class="text-sm leading-6 text-slate-600">
              Канал отключён: дальнейшие задачи публикации по нему не
              запускаются. История операций в журнале сохранена.
            </p>
          </div>
        </li>
      </ul>
    </section>
  </div>
</template>
