<script setup lang="ts">
import {
  CHANNEL_TYPE_LABELS,
  channelSupportsCombination,
  DELIVERY_STATUS_LABELS,
  formatCombinationLabel,
  formatDateTime,
  hintClass,
  inputClass,
  isConflict,
  labelClass,
  orgUrl,
  POST_MEDIA_KIND_LABELS,
  POST_STATUS_LABELS,
  postMediaKindsOf,
  problemFromError,
  primaryButtonClass,
  secondaryButtonClass,
  PUBLISHABLE_CHANNEL_TYPES,
  type Channel,
  type Post,
  type PostMediaKind,
} from "~/utils/api";

definePageMeta({ layout: "dashboard" });

useSeoMeta({
  title: "Материал — AI Office",
  robots: "noindex, nofollow",
});

const route = useRoute();
const postId = computed(() => String(route.params.postId ?? ""));

const post = ref<Post | null>(null);
const channels = ref<Channel[]>([]);
const loading = ref(true);
const loadError = ref("");

const body = ref("");
const channelIds = ref<Set<string>>(new Set());
const mediaKinds = ref<Set<PostMediaKind>>(new Set(["text"]));
const mediaPrompt = ref("");
const hasMedia = computed(
  () => mediaKinds.value.has("image") || mediaKinds.value.has("video"),
);
const saving = ref(false);
const saveError = ref("");
const saveSuccess = ref("");
const saveConflict = ref(false);
const confirmReload = ref(false);
const reloadingFresh = ref(false);
const copied = ref(false);

const scheduledLocal = ref("");
const scheduling = ref(false);
const unscheduling = ref(false);
const scheduleError = ref("");
const scheduleSuccess = ref("");
const resolvingUnknown = ref(false);
const resolutionError = ref("");
const externalMessageId = ref("");
const confirmNotPublished = ref(false);

const connectedChannels = computed(() =>
  channels.value.filter((channel) => channel.status === "connected" && PUBLISHABLE_CHANNEL_TYPES.includes(channel.type)),
);

const isDraft = computed(() => post.value?.status === "draft");
const canEdit = computed(() => isDraft.value);
const canSchedule = computed(
  () =>
    post.value?.status === "draft" ||
    post.value?.status === "review" ||
    post.value?.status === "failed",
);
const channelReady = computed(() => channelIds.value.size > 0);

function storedChannelIds(next: Post): Set<string> {
  if (next.deliveries?.length) {
    return new Set(next.deliveries.map((delivery) => delivery.channelId));
  }
  return new Set(next.channelId ? [next.channelId] : []);
}

function toggleChannel(id: string, available: boolean): void {
  if (!available || !canEdit.value) return;
  const next = new Set(channelIds.value);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  channelIds.value = next;
}

function isChannelAvailable(channel: Channel): boolean {
  return channelSupportsCombination(channel.type, [...mediaKinds.value]);
}

function toggleMediaKind(kind: PostMediaKind): void {
  if (!canEdit.value) return;
  const next = new Set(mediaKinds.value);
  if (next.has(kind)) {
    if (next.size === 1) return;
    next.delete(kind);
  } else {
    next.add(kind);
  }
  mediaKinds.value = next;
}

const deliveries = computed(() => post.value?.deliveries ?? []);

function applyPost(next: Post): void {
  post.value = next;
  body.value = next.body;
  channelIds.value = storedChannelIds(next);
  mediaKinds.value = new Set(postMediaKindsOf(next));
  mediaPrompt.value = next.mediaPrompt ?? "";
  saveConflict.value = false;
  confirmReload.value = false;
}

async function loadAll(): Promise<void> {
  loading.value = true;
  loadError.value = "";
  try {
    const [loadedPost, channelList] = await Promise.all([
      $fetch<Post>(`${orgUrl("/posts")}/${postId.value}`),
      $fetch<Channel[]>(orgUrl("/channels")),
    ]);
    channels.value = channelList;
    applyPost(loadedPost);
  } catch (error) {
    const problem = problemFromError(error, "Не удалось загрузить материал.");
    loadError.value =
      problem.status === 404
        ? "Материал не найден в вашей организации или у аккаунта нет доступа к нему."
        : problem.status === 403
          ? "Нет прав для просмотра материала. Доступно владельцу и администратору организации."
          : problem.message;
  } finally {
    loading.value = false;
  }
}

onMounted(loadAll);

function validateEdit(): string {
  if (!body.value.trim()) return "Текст материала обязателен.";
  return "";
}

async function saveEdit(): Promise<void> {
  if (saving.value || !post.value) return;
  saveError.value = "";
  saveSuccess.value = "";
  const validationError = validateEdit();
  if (validationError) {
    saveError.value = validationError;
    return;
  }
  saving.value = true;
  saveConflict.value = false;
  try {
    const updated = await $fetch<Post>(`${orgUrl("/posts")}/${post.value.id}`, {
      method: "PATCH",
      body: {
        body: body.value.trim(),
        channelIds: [...channelIds.value],
        mediaKinds: [...mediaKinds.value],
        mediaPrompt: hasMedia.value ? mediaPrompt.value.trim() : "",
        version: post.value.version,
      },
    });
    post.value = updated;
    body.value = updated.body;
    channelIds.value = storedChannelIds(updated);
    saveSuccess.value = "Черновик сохранён.";
  } catch (error) {
    if (isConflict(error)) {
      saveConflict.value = true;
      saveError.value =
        "Материал был изменён в другом окне или уже недоступен для редактирования. Ваш ввод в форме сохранён и не потерян.";
    } else {
      const problem = problemFromError(error, "Не удалось сохранить черновик.");
      saveError.value =
        problem.status === 403
          ? "Нет прав для редактирования материала. Доступно владельцу и администратору организации."
          : problem.message;
    }
  } finally {
    saving.value = false;
  }
}

async function reloadFresh(): Promise<void> {
  if (!post.value || reloadingFresh.value) return;
  reloadingFresh.value = true;
  confirmReload.value = false;
  try {
    const fresh = await $fetch<Post>(`${orgUrl("/posts")}/${post.value.id}`);
    applyPost(fresh);
    saveSuccess.value =
      "Загружена актуальная версия материала с сервера. Изменения из формы заменены серверными данными.";
  } catch (error) {
    saveConflict.value = true;
    saveError.value = problemFromError(
      error,
      "Не удалось загрузить актуальную версию.",
    ).message;
  } finally {
    reloadingFresh.value = false;
  }
}

async function copyChanges(): Promise<void> {
  copied.value = false;
  try {
    await navigator.clipboard.writeText(
      JSON.stringify(
        { body: body.value, channelIds: [...channelIds.value], mediaKinds: [...mediaKinds.value], mediaPrompt: hasMedia.value ? mediaPrompt.value.trim() : "" },
        null,
        2,
      ),
    );
    copied.value = true;
  } catch {
    saveError.value =
      "Не удалось скопировать изменения автоматически. Выделите текст в полях формы вручную.";
  }
}

function scheduleDate(): string {
  if (!scheduledLocal.value) return "";
  const date = new Date(scheduledLocal.value);
  return Number.isNaN(date.getTime()) ? "" : date.toISOString();
}

async function schedule(immediate=false): Promise<void> {
  if (scheduling.value || !post.value) return;
  scheduleError.value = "";
  scheduleSuccess.value = "";
  if(immediate&&!window.confirm("Опубликовать материал в выбранном канале сейчас?"))return;
  const iso = immediate?new Date(Date.now()+5000).toISOString():scheduleDate();
  if (!iso) {
    scheduleError.value = "Укажите дату и время публикации.";
    return;
  }
  if (new Date(iso).getTime() <= Date.now()) {
    scheduleError.value = "Время публикации должно быть в будущем.";
    return;
  }
  // Сервер планирует публикацию по выбранным сетям: сначала сохраняем
  // текст и выбор сетей, затем ставим в расписание одним запросом.
  const storedIds = post.value ? storedChannelIds(post.value) : new Set<string>();
  const channelsChanged =
    channelIds.value.size !== storedIds.size ||
    [...channelIds.value].some((id) => !storedIds.has(id));
  const storedKinds = post.value ? postMediaKindsOf(post.value) : ["text"];
  const kindsChanged =
    mediaKinds.value.size !== storedKinds.length ||
    [...mediaKinds.value].some((kind) => !storedKinds.includes(kind));
  const promptChanged =
    (hasMedia.value ? mediaPrompt.value.trim() : "") !== (post.value?.mediaPrompt ?? "");
  if (channelsChanged || body.value.trim() !== post.value.body || kindsChanged || promptChanged) {
    const validationError = validateEdit();
    if (validationError) {
      scheduleError.value = validationError;
      return;
    }
    try {
      const updated = await $fetch<Post>(
        `${orgUrl("/posts")}/${post.value.id}`,
        {
          method: "PATCH",
          body: {
            body: body.value.trim(),
            channelIds: [...channelIds.value],
            mediaKinds: [...mediaKinds.value],
            mediaPrompt: hasMedia.value ? mediaPrompt.value.trim() : "",
            version: post.value.version,
          },
        },
      );
      post.value = updated;
    } catch (error) {
      if (isConflict(error)) {
        saveConflict.value = true;
        scheduleError.value =
          "Не удалось сохранить выбранный канал: материал изменён в другом окне. Ваш ввод не потерян — обновите версию ниже.";
      } else {
        scheduleError.value = problemFromError(
          error,
          "Не удалось сохранить выбранный канал.",
        ).message;
      }
      return;
    }
  }
  if (!channelReady.value) {
    scheduleError.value =
      "Сначала выберите хотя бы одну подключённую соцсеть: без сети публикацию запланировать нельзя.";
    return;
  }
  scheduling.value = true;
  try {
    const updated = await $fetch<Post>(
      `${orgUrl("/posts")}/${post.value.id}/schedule`,
      {
        method: "POST",
        body: { scheduledAt: iso, channelIds: [...channelIds.value], mediaKinds: [...mediaKinds.value], mediaPrompt: hasMedia.value ? mediaPrompt.value.trim() : "", version: post.value.version },
      },
    );
    post.value = updated;
    body.value = updated.body;
    channelIds.value = storedChannelIds(updated);
    scheduledLocal.value = "";
    scheduleSuccess.value = `Сервис отправит публикацию ${formatDateTime(updated.scheduledAt)}.`;
  } catch (error) {
    if (isConflict(error)) {
      saveConflict.value = true;
      scheduleError.value =
        "Материал был изменён в другом окне. Обновите версию ниже и попробуйте снова.";
    } else {
      const problem = problemFromError(
        error,
        "Не удалось запланировать публикацию.",
      );
      scheduleError.value =
        problem.status === 403
          ? "Нет прав для планирования публикаций. Доступно владельцу и администратору организации."
          : problem.message;
    }
  } finally {
    scheduling.value = false;
  }
}

async function unschedule(): Promise<void> {
  if (unscheduling.value || !post.value) return;
  scheduleError.value = "";
  scheduleSuccess.value = "";
  unscheduling.value = true;
  try {
    const updated = await $fetch<Post>(
      `${orgUrl("/posts")}/${post.value.id}/unschedule`,
      {
        method: "POST",
        body: { version: post.value.version },
      },
    );
    post.value = updated;
    body.value = updated.body;
    channelIds.value = storedChannelIds(updated);
    scheduleSuccess.value =
      "Публикация снята с расписания, материал возвращён в черновики.";
  } catch (error) {
    if (isConflict(error)) {
      saveConflict.value = true;
      scheduleError.value =
        "Материал был изменён в другом окне. Обновите версию ниже и попробуйте снова.";
    } else {
      const problem = problemFromError(
        error,
        "Не удалось снять публикацию с расписания.",
      );
      scheduleError.value =
        problem.status === 403
          ? "Нет прав для изменения расписания. Доступно владельцу и администратору организации."
          : problem.message;
    }
  } finally {
    unscheduling.value = false;
  }
}

async function resolveUnknown(
  resolution: "published" | "retry",
): Promise<void> {
  if (!post.value || resolvingUnknown.value) return;
  resolutionError.value = "";
  if (resolution === "published" && !externalMessageId.value.trim()) {
    resolutionError.value =
      "Укажите message_id опубликованного сообщения из Telegram.";
    return;
  }
  if (resolution === "retry" && !confirmNotPublished.value) {
    resolutionError.value =
      "Сначала подтвердите, что исходной публикации нет в канале.";
    return;
  }
  resolvingUnknown.value = true;
  try {
    const payload =
      resolution === "published"
        ? {
            resolution,
            externalMessageId: externalMessageId.value.trim(),
            version: post.value.version,
          }
        : {
            resolution,
            confirmNotPublished: true as const,
            version: post.value.version,
          };
    const updated = await $fetch<Post>(
      `${orgUrl("/posts")}/${post.value.id}/resolve`,
      {
        method: "POST",
        body: payload,
      },
    );
    applyPost(updated);
    scheduleSuccess.value =
      resolution === "published"
        ? "Публикация отмечена как подтверждённая."
        : "Публикация поставлена на повторную отправку сейчас.";
  } catch (error) {
    resolutionError.value = problemFromError(
      error,
      "Не удалось разрешить статус публикации.",
    ).message;
  } finally {
    resolvingUnknown.value = false;
  }
}
</script>

<template>
  <div class="space-y-6">
    <ServicePanel v-if="post?.status==='draft'" :key="postId" mode="media" :post-id="postId" :media-prompt="mediaPrompt" />
    <NuxtLink
      to="/app/posts"
      class="inline-flex min-h-11 items-center text-sm font-semibold text-indigo-700 underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
    >
      ← Все материалы
    </NuxtLink>

    <AppAlert
      v-if="loadError"
      tone="error"
      title="Не удалось загрузить материал"
    >
      <p>{{ loadError }}</p>
      <button
        type="button"
        :class="secondaryButtonClass"
        class="mt-3"
        @click="loadAll"
      >
        Повторить загрузку
      </button>
    </AppAlert>

    <AppSkeleton
      v-else-if="loading && !post"
      :rows="3"
      label="Загрузка материала…"
    />

    <template v-else-if="post">
      <AppPageHeader
        title="Материал"
        :description="`Статус: ${POST_STATUS_LABELS[post.status] ?? post.status} · создан ${formatDateTime(post.createdAt)} · версия ${post.version}`"
      >
        <AppStatusBadge :status="post.status" kind="post" />
      </AppPageHeader>

      <AppAlert
        v-if="post.status === 'published'"
        tone="success"
        title="Опубликован"
      >
        <p>
          Публикация подтверждена внешним каналом<span v-if="post.publishedAt"
            >: {{ formatDateTime(post.publishedAt) }}</span
          >. Редактирование опубликованного материала недоступно.
        </p>
      </AppAlert>
      <AppAlert
        v-else-if="post.status === 'unknown'"
        tone="warning"
        title="Статус неизвестен (unknown)"
      >
        <p>
          Внешний сервис не подтвердил однозначно, дошла ли публикация. Сначала
          проверьте канал вручную и только потом решайте, нужен ли повтор —
          иначе возможен дубль. Для Telegram абсолютную невозможность дубля не
          гарантируем.
        </p>
      </AppAlert>
      <AppAlert
        v-else-if="post.status === 'failed' && post.lastError"
        tone="error"
        title="Ошибка публикации"
      >
        {{ post.lastError }}
      </AppAlert>
      <AppAlert
        v-else-if="
          !canEdit && post.status !== 'published' && post.status !== 'unknown'
        "
        tone="info"
      >
        Сейчас материал нельзя редактировать (статус:
        {{ POST_STATUS_LABELS[post.status] ?? post.status }}). Редактирование
        доступно только в статусе черновика.
      </AppAlert>

      <AppAlert
        v-if="saveConflict"
        tone="warning"
        title="Конфликт версий (409)"
      >
        <p>
          Материал был изменён в другом окне или недоступен для редактирования в
          текущем статусе. Ваш ввод в форме не потерян. Можно скопировать свои
          изменения, затем загрузить актуальную версию с сервера.
        </p>
        <div class="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            :class="secondaryButtonClass"
            @click="copyChanges"
          >
            Скопировать мои изменения
          </button>
          <button
            v-if="!confirmReload"
            type="button"
            :class="secondaryButtonClass"
            @click="confirmReload = true"
          >
            Загрузить новую версию…
          </button>
          <template v-else>
            <button
              type="button"
              :class="primaryButtonClass"
              :disabled="reloadingFresh"
              @click="reloadFresh"
            >
              {{
                reloadingFresh
                  ? "Загружаем…"
                  : "Заменить мой ввод версией с сервера"
              }}
            </button>
            <button
              type="button"
              :class="secondaryButtonClass"
              @click="confirmReload = false"
            >
              Отмена
            </button>
          </template>
        </div>
        <p v-if="copied" class="mt-2 font-medium" role="status">
          Изменения скопированы в буфер обмена.
        </p>
      </AppAlert>
      <AppAlert v-else-if="saveError" tone="error" class="mt-0">
        {{ saveError }}
      </AppAlert>
      <AppAlert v-if="saveSuccess" tone="success">
        {{ saveSuccess }}
      </AppAlert>

      <section
        aria-labelledby="post-edit-title"
        class="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6"
      >
        <h2 id="post-edit-title" class="text-lg font-semibold text-slate-950">
          Текст и канал
        </h2>

        <form class="mt-5 space-y-5" novalidate @submit.prevent="saveEdit">
          <div>
            <label :class="labelClass" for="post-detail-body"
              >Текст материала</label
            >
            <textarea
              id="post-detail-body"
              v-model="body"
              :class="inputClass"
              class="mt-1.5 min-h-36"
              rows="6"
              :disabled="!canEdit"
              required
            />
            <p v-if="!canEdit" :class="hintClass">
              Текст можно менять только у черновика.
            </p>
          </div>

          <fieldset>
            <legend :class="labelClass">Что в материале</legend>
            <div class="mt-2 flex flex-wrap gap-2" role="group" aria-label="Компоненты материала">
              <button
                v-for="(label, kind) in POST_MEDIA_KIND_LABELS"
                :key="kind"
                type="button"
                role="checkbox"
                :aria-checked="mediaKinds.has(kind as PostMediaKind)"
                :disabled="!canEdit"
                class="inline-flex min-h-11 items-center gap-2 rounded-xl border px-4 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-60"
                :class="mediaKinds.has(kind as PostMediaKind)
                  ? 'border-indigo-600 bg-indigo-50 text-indigo-900 ring-2 ring-indigo-200'
                  : 'border-slate-300 bg-white text-slate-800 hover:border-indigo-300'"
                @click="toggleMediaKind(kind as PostMediaKind)"
              >
                <span
                  aria-hidden="true"
                  class="flex size-4 items-center justify-center rounded border-2 text-[10px] font-bold"
                  :class="mediaKinds.has(kind as PostMediaKind) ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-slate-300 bg-white text-transparent'"
                >✓</span>
                {{ label }}
              </button>
            </div>
            <p :class="hintClass">
              Комбинация меняется только у черновика. Можно отметить
              несколько компонентов: сеть доступна, если принимает хотя бы
              один из отмеченных.
            </p>
            <p v-if="mediaKinds.size > 1" class="mt-1 text-sm font-medium text-indigo-800" role="status">
              Выбрано: {{ formatCombinationLabel([...mediaKinds]) }}
            </p>
            <div v-if="hasMedia" class="mt-3 max-w-xl">
              <label :class="labelClass" for="post-media-prompt">
                О чём {{ mediaKinds.has("video") && mediaKinds.has("image") ? "изображение и видео" : mediaKinds.has("video") ? "видео" : "изображение" }}?
              </label>
              <textarea
                id="post-media-prompt"
                v-model="mediaPrompt"
                :class="inputClass"
                class="mt-1.5 min-h-20"
                maxlength="2000"
                rows="3"
                placeholder="Светлая кухня, утренний свет, кружка ручной керамики на столе"
                :disabled="!canEdit"
              />
              <p :class="hintClass">
                Описание подставится в генерацию медиа ниже — второй раз
                писать его не нужно.
              </p>
            </div>
          </fieldset>

          <fieldset>
            <legend :class="labelClass">
              Соцсети <span class="font-normal text-slate-500">— нажмите, чтобы выбрать</span>
            </legend>
            <p v-if="channelIds.size" class="mt-1 text-sm font-medium text-indigo-800" role="status">
              Выбрано сетей: {{ channelIds.size }}
            </p>
            <div v-if="connectedChannels.length" class="mt-3 grid gap-2 sm:grid-cols-3">
              <button
                v-for="channel in connectedChannels"
                :key="channel.id"
                type="button"
                :aria-pressed="channelIds.has(channel.id)"
                :disabled="!canEdit || !isChannelAvailable(channel)"
                class="flex min-h-14 items-center gap-3 rounded-xl border px-3 text-left transition-colors disabled:cursor-not-allowed"
                :class="[
                  channelIds.has(channel.id)
                    ? 'border-indigo-600 bg-indigo-50 ring-2 ring-indigo-200'
                    : 'border-slate-300 bg-white hover:border-indigo-300',
                  isChannelAvailable(channel) ? '' : 'border-slate-200 bg-slate-50 text-slate-400 opacity-60',
                ]"
                @click="toggleChannel(channel.id, isChannelAvailable(channel))"
              >
                <ChannelBadge :type="channel.type" />
                <span class="min-w-0">
                  <span class="block truncate text-sm font-medium">{{ channel.title || CHANNEL_TYPE_LABELS[channel.type] }}</span>
                  <span class="block text-xs text-slate-500">
                    {{ isChannelAvailable(channel) ? (channelIds.has(channel.id) ? "Выбрана" : "Нажмите, чтобы выбрать") : "Формат недоступен" }}
                  </span>
                </span>
                <span
                  v-if="channelIds.has(channel.id)"
                  aria-hidden="true"
                  class="ml-auto flex size-5 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-[11px] font-bold text-white"
                >✓</span>
              </button>
            </div>
            <p v-else :class="hintClass">
              Подключённых соцсетей нет.
              <NuxtLink
                to="/app/channels"
                class="inline-flex min-h-11 items-center font-semibold text-indigo-700 underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
              >
                Открыть каналы и подключить Telegram
              </NuxtLink>
            </p>
            <p :class="hintClass">
              Один материал уходит сразу во все выбранные сети. Сейчас
              подключено каналов: {{ connectedChannels.length }}.
            </p>
          </fieldset>

          <button
            v-if="canEdit"
            type="submit"
            :class="primaryButtonClass"
            :disabled="saving"
            :aria-busy="saving"
          >
            {{ saving ? "Сохраняем…" : "Сохранить черновик" }}
          </button>
        </form>
      </section>

      <section
        aria-labelledby="post-schedule-title"
        class="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6"
      >
        <h2
          id="post-schedule-title"
          class="text-lg font-semibold text-slate-950"
        >
          Расписание публикации
        </h2>
        <p class="mt-1 leading-6 text-slate-600">
          Запланированные материалы отправляются через подключённый
          канал. Успешная публикация отображает идентификатор
          сообщения.
        </p>

        <AppAlert v-if="post.status === 'unknown'" tone="warning" class="mt-4">
          Сервис мог принять сообщение, но сервис не получил подтверждение.
          Проверьте канал вручную. Повторная отправка может создать дубликат.
        </AppAlert>
        <div
          v-if="post.status === 'unknown'"
          class="mt-4 grid gap-4 rounded-xl border border-amber-200 bg-amber-50 p-4"
        >
          <div>
            <label :class="labelClass" for="post-confirmed-message-id"
              >Подтверждённый ID сообщения</label
            >
            <input
              id="post-confirmed-message-id"
              v-model="externalMessageId"
              :class="inputClass"
              class="mt-1.5 max-w-sm"
              inputmode="numeric"
              autocomplete="off"
            />
            <button
              type="button"
              :class="secondaryButtonClass"
              class="mt-2"
              :disabled="resolvingUnknown"
              @click="resolveUnknown('published')"
            >
              Отметить опубликованным
            </button>
          </div>
          <div>
            <label
              class="flex items-start gap-2 text-sm leading-6 text-amber-950"
            >
              <input
                v-model="confirmNotPublished"
                type="checkbox"
                class="mt-1 size-4 rounded border-amber-400"
              />
              Я проверил канал и подтвердил, что этой публикации там нет.
            </label>
            <button
              type="button"
              :class="primaryButtonClass"
              class="mt-2"
              :disabled="resolvingUnknown || !confirmNotPublished"
              @click="resolveUnknown('retry')"
            >
              {{
                resolvingUnknown ? "Сохраняем…" : "Повторить отправку сейчас"
              }}
            </button>
          </div>
          <AppAlert v-if="resolutionError" tone="error">{{
            resolutionError
          }}</AppAlert>
          <p class="text-xs leading-5 text-amber-900">
            Разрешение статуса доступно владельцу и администратору организации.
          </p>
        </div>

        <AppAlert v-if="scheduleError" tone="error" class="mt-4">
          {{ scheduleError }}
        </AppAlert>
        <AppAlert v-if="scheduleSuccess" tone="success" class="mt-4">
          {{ scheduleSuccess }}
        </AppAlert>

        <template v-if="post.status === 'scheduled'">
          <p class="mt-4 leading-7 text-slate-800">
            Запланировано на
            <strong class="font-semibold">{{
              formatDateTime(post.scheduledAt)
            }}</strong>
            <span v-if="deliveries.length">
              · сетей: {{ deliveries.length }}</span
            >.
          </p>
          <ul v-if="deliveries.length" class="mt-3 space-y-1.5 text-sm text-slate-600">
            <li v-for="delivery in deliveries" :key="delivery.id" class="flex flex-wrap items-center gap-x-2 gap-y-1">
              <ChannelBadge
                :type="delivery.channelType"
                :label="channels.find((c) => c.id === delivery.channelId)?.title || CHANNEL_TYPE_LABELS[delivery.channelType] || delivery.channelType"
              />
              <span aria-hidden="true">→</span>
              <span>{{ DELIVERY_STATUS_LABELS[delivery.status] ?? delivery.status }}<span v-if="delivery.scheduledAt"> · {{ formatDateTime(delivery.scheduledAt) }}</span></span>
              <span v-if="delivery.lastError" class="text-red-600">· {{ delivery.lastError }}</span>
            </li>
          </ul>
          <button
            type="button"
            :class="secondaryButtonClass"
            class="mt-4"
            :disabled="unscheduling"
            :aria-busy="unscheduling"
            @click="unschedule"
          >
            {{ unscheduling ? "Снимаем с расписания…" : "Снять с расписания" }}
          </button>
        </template>

        <template v-else-if="canSchedule">
          <form class="mt-5 space-y-5" novalidate @submit.prevent="schedule()">
            <div class="max-w-sm">
              <label :class="labelClass" for="post-schedule-at"
                >Дата и время публикации</label
              >
              <input
                id="post-schedule-at"
                v-model="scheduledLocal"
                :class="inputClass"
                class="mt-1.5"
                type="datetime-local"
                required
              />
              <p :class="hintClass">
                Время в прошлом будет отклонено. Укажите будущее время в вашем
                часовом поясе браузера.
              </p>
            </div>
            <p
              v-if="!channelReady"
              class="text-sm font-medium text-amber-800"
              role="status"
            >
              Не выбрана ни одна соцсеть: запланировать публикацию нельзя,
              пока не нажмёте хотя бы одну сеть в блоке выше.
            </p>
            <button
              type="submit"
              :class="primaryButtonClass"
              :disabled="scheduling"
              :aria-busy="scheduling"
            >
              {{ scheduling ? "Планируем…" : "Запланировать публикацию" }}
            </button>
            <button type="button" class="ml-3 font-medium text-indigo-700" :disabled="scheduling" @click="schedule(true)">Опубликовать сейчас</button>
          </form>
        </template>

        <p v-else class="mt-4 leading-6 text-slate-600">
          Для этого статуса планирование недоступно. Текущий статус:
          {{ POST_STATUS_LABELS[post.status] ?? post.status }}.
        </p>
      </section>

      <section
        aria-labelledby="post-meta-title"
        class="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6"
      >
        <h2 id="post-meta-title" class="text-lg font-semibold text-slate-950">
          Служебные данные
        </h2>
        <dl class="mt-4 grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt class="font-medium text-slate-500">Создан</dt>
            <dd class="mt-0.5 text-slate-900">
              {{ formatDateTime(post.createdAt) }}
            </dd>
          </div>
          <div>
            <dt class="font-medium text-slate-500">Обновлён</dt>
            <dd class="mt-0.5 text-slate-900">
              {{ formatDateTime(post.updatedAt) }}
            </dd>
          </div>
          <div>
            <dt class="font-medium text-slate-500">Попытка публикации</dt>
            <dd class="mt-0.5 text-slate-900">{{ post.attempts }}</dd>
          </div>
          <div>
            <dt class="font-medium text-slate-500">
              Внешний идентификатор сообщения
            </dt>
            <dd class="mt-0.5 text-slate-900">
              {{ post.externalMessageId || "—" }}
            </dd>
          </div>
          <div>
            <dt class="font-medium text-slate-500">Происхождение</dt>
            <dd class="mt-0.5 text-slate-900">
              {{
                post.origin === "ai" ? "Сгенерировано AI" : "Создано вручную"
              }}
            </dd>
          </div>
          <div>
            <dt class="font-medium text-slate-500">Версия</dt>
            <dd class="mt-0.5 text-slate-900">{{ post.version }}</dd>
          </div>
        </dl>
      </section>
    </template>
  </div>
</template>
