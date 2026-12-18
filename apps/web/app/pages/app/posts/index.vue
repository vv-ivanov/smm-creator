<script setup lang="ts">
import {
  CHANNEL_TYPE_LABELS,
  channelSupportsCombination,
  dangerButtonClass,
  DELIVERY_STATUS_LABELS,
  formatCombinationLabel,
  formatDateTime,
  hintClass,
  inputClass,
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
useSeoMeta({ title: "Соцсети — AI Office", robots: "noindex, nofollow" });

const posts = ref<Post[]>([]);
const channels = ref<Channel[]>([]);
const loading = ref(true);
const loadError = ref("");

// Composer state. The user writes one material, ticks which components it
// carries (text / image / video — any combination), presses the networks
// it must go to, chooses a time and saves — the scheduler then holds
// every delivery in the queue below.
const mode = ref<"prompt" | "text">("prompt");
const prompt = ref("");
const manualBody = ref("");
const mediaKinds = ref<Set<PostMediaKind>>(new Set(["text"]));
const mediaPrompt = ref("");
const hasMedia = computed(
  () => mediaKinds.value.has("image") || mediaKinds.value.has("video"),
);
const selectedChannelIds = ref<Set<string>>(new Set());
const scheduledLocal = ref("");
const scheduleMode = ref<"draft" | "scheduled" | "now">("draft");
const saving = ref(false);
const saveError = ref("");
const saveSuccess = ref("");
const generationId = ref("");
const generatedPreview = ref<Post | null>(null);

const queueFilter = ref<"all" | "scheduled" | "drafts" | "failed">("all");
const rescheduleLocal = ref<Record<string, string>>({});
const busyPostIds = reactive(new Set<string>());

const connectedChannels = computed(() =>
  channels.value.filter(
    (channel) =>
      PUBLISHABLE_CHANNEL_TYPES.includes(channel.type) &&
      channel.status === "connected",
  ),
);

function isChannelAvailable(channel: Channel): boolean {
  if (!PUBLISHABLE_CHANNEL_TYPES.includes(channel.type)) return false;
  if (channel.status !== "connected") return false;
  return channelSupportsCombination(channel.type, [...mediaKinds.value]);
}

function channelUnavailableReason(channel: Channel): string {
  if (!PUBLISHABLE_CHANNEL_TYPES.includes(channel.type))
    return "Только для отзывов";
  if (channel.status !== "connected") return "Не подключён";
  if (!channelSupportsCombination(channel.type, [...mediaKinds.value])) {
    return mediaKinds.value.has("text") && mediaKinds.value.size === 1
      ? "Нужен медиафайл"
      : "Формат недоступен";
  }
  return "";
}

function toggleChannel(id: string, available: boolean): void {
  if (!available) return;
  const next = new Set(selectedChannelIds.value);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  selectedChannelIds.value = next;
}

function toggleMediaKind(kind: PostMediaKind): void {
  const next = new Set(mediaKinds.value);
  if (next.has(kind)) {
    // A material always carries its text body; refuse to untick the last
    // remaining component so the combination is never empty.
    if (next.size === 1) return;
    next.delete(kind);
  } else {
    next.add(kind);
  }
  mediaKinds.value = next;
}

watch(mediaKinds, () => {
  // Unticking a component must never silently keep a network that cannot
  // accept the remaining combination: drop unsupported selections.
  const next = new Set(selectedChannelIds.value);
  for (const id of [...next]) {
    const channel = channels.value.find((item) => item.id === id);
    if (channel && !channelSupportsCombination(channel.type, [...mediaKinds.value])) {
      next.delete(id);
    }
  }
  selectedChannelIds.value = next;
});

const selectedChannelCount = computed(() => selectedChannelIds.value.size);

const composerBody = computed(() =>
  mode.value === "prompt" ? prompt.value : manualBody.value,
);

function toLocalInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function tomorrowAtNine(): string {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  date.setHours(9, 0, 0, 0);
  return toLocalInput(date);
}

onMounted(() => {
  const topic = useRoute().query.topic;
  if (typeof topic === "string") prompt.value = topic.slice(0, 5000);
  scheduledLocal.value = tomorrowAtNine();
});

function channelLabel(channelId: string | null | undefined): string {
  if (!channelId) return "Канал не выбран";
  const channel = channels.value.find((item) => item.id === channelId);
  if (!channel) return "Канал не найден";
  return channel.title || CHANNEL_TYPE_LABELS[channel.type] || channel.type;
}

function deliveriesOf(post: Post): NonNullable<Post["deliveries"]> {
  return post.deliveries ?? [];
}

function deliveryChannelLabel(post: Post, deliveryId: string): string {
  const delivery = deliveriesOf(post).find((item) => item.id === deliveryId);
  if (!delivery) return "Канал";
  return (
    channelLabel(delivery.channelId) ||
    CHANNEL_TYPE_LABELS[delivery.channelType] ||
    delivery.channelType
  );
}

const queuedPosts = computed(() =>
  posts.value.filter((post) => post.status === "scheduled"),
);
const draftPosts = computed(() =>
  posts.value.filter((post) => post.status === "draft" || post.status === "review"),
);
const failedPosts = computed(() =>
  posts.value.filter((post) => post.status === "failed" || post.status === "unknown"),
);

const visiblePosts = computed(() => {
  if (queueFilter.value === "scheduled") return queuedPosts.value;
  if (queueFilter.value === "drafts") return draftPosts.value;
  if (queueFilter.value === "failed") return failedPosts.value;
  return posts.value;
});

async function load(): Promise<void> {
  loading.value = true;
  loadError.value = "";
  try {
    const [postList, channelList] = await Promise.all([
      $fetch<Post[]>(orgUrl("/posts")),
      $fetch<Channel[]>(orgUrl("/channels")),
    ]);
    posts.value = postList;
    channels.value = channelList;
  } catch (error) {
    loadError.value = problemFromError(
      error,
      "Не удалось загрузить публикации.",
    ).message;
  } finally {
    loading.value = false;
  }
}

onMounted(load);

function retryAsNewRequest(): void {
  generationId.value = crypto.randomUUID();
}

function scheduleDateIso(): string {
  if (!scheduledLocal.value) return "";
  const date = new Date(scheduledLocal.value);
  return Number.isNaN(date.getTime()) ? "" : date.toISOString();
}

async function savePost(): Promise<void> {
  if (saving.value) return;
  saveError.value = "";
  saveSuccess.value = "";
  if (composerBody.value.trim().length < (mode.value === "prompt" ? 3 : 1)) {
    saveError.value =
      mode.value === "prompt"
        ? "Опишите публикацию минимум тремя символами."
        : "Введите текст публикации.";
    return;
  }
  if (scheduleMode.value !== "draft" && selectedChannelCount.value === 0) {
    saveError.value =
      "Выберите хотя бы одну соцсеть кнопками выше — без сети публикацию некуда отправить.";
    return;
  }
  const iso =
    scheduleMode.value === "now"
      ? new Date(Date.now() + 5000).toISOString()
      : scheduleMode.value === "scheduled"
        ? scheduleDateIso()
        : "";
  if (scheduleMode.value === "scheduled" && !iso) {
    saveError.value = "Укажите дату и время публикации.";
    return;
  }
  if (iso && new Date(iso).getTime() <= Date.now()) {
    saveError.value = "Время публикации должно быть в будущем.";
    return;
  }

  saving.value = true;
  try {
    let created: Post;
    if (mode.value === "prompt") {
      generationId.value ||= crypto.randomUUID();
      const result = await $fetch<{ post: Post; model: string; costUsd: number | null; reused: boolean }>(
        `${orgUrl("/posts")}/generate`,
        {
          method: "POST",
          body: {
            generationId: generationId.value,
            prompt: prompt.value.trim(),
            channelIds: [...selectedChannelIds.value],
            mediaKinds: [...mediaKinds.value],
            mediaPrompt: hasMedia.value ? mediaPrompt.value.trim() : "",
          },
        },
      );
      created = result.post;
      generatedPreview.value = created;
      generationId.value = "";
      saveSuccess.value = result.reused
        ? "Черновик восстановлен после повтора запроса."
        : `Черновик готов · ${result.model} · $${result.costUsd?.toFixed(6) ?? "стоимость не подтверждена"}.`;
    } else {
      created = await $fetch<Post>(orgUrl("/posts"), {
        method: "POST",
        body: {
          body: manualBody.value.trim(),
          channelIds: [...selectedChannelIds.value],
          mediaKinds: [...mediaKinds.value],
          mediaPrompt: hasMedia.value ? mediaPrompt.value.trim() : "",
        },
      });
      saveSuccess.value = "Материал сохранён.";
    }

    if (scheduleMode.value !== "draft") {
      try {
        const scheduled = await $fetch<Post>(
          `${orgUrl("/posts")}/${created.id}/schedule`,
          {
            method: "POST",
            body: {
              scheduledAt: iso,
              channelIds: [...selectedChannelIds.value],
              mediaKinds: [...mediaKinds.value],
              mediaPrompt: hasMedia.value ? mediaPrompt.value.trim() : "",
              version: created.version,
            },
          },
        );
        created = scheduled;
        if (generatedPreview.value?.id === created.id) generatedPreview.value = created;
        saveSuccess.value = `Материал в очереди: выход ${formatDateTime(scheduled.scheduledAt)}.`;
      } catch (error) {
        saveError.value = `Черновик сохранён, но поставить в очередь не удалось: ${problemFromError(error, "ошибка планирования").message}`;
        posts.value = [created, ...posts.value.filter((post) => post.id !== created.id)];
        return;
      }
    }

    posts.value = [created, ...posts.value.filter((post) => post.id !== created.id)];
    prompt.value = "";
    manualBody.value = "";
    mediaPrompt.value = "";
    selectedChannelIds.value = new Set();
  } catch (error) {
    saveError.value = problemFromError(
      error,
      "Не удалось сохранить материал.",
    ).message;
  } finally {
    saving.value = false;
  }
}

async function reschedulePost(post: Post): Promise<void> {
  if (busyPostIds.has(post.id)) return;
  const local = rescheduleLocal.value[post.id];
  if (!local) return;
  const date = new Date(local);
  if (Number.isNaN(date.getTime()) || date.getTime() <= Date.now()) {
    saveError.value = "Новое время должно быть в будущем.";
    return;
  }
  busyPostIds.add(post.id);
  saveError.value = "";
  try {
    const updated = await $fetch<Post>(
      `${orgUrl("/posts")}/${post.id}/schedule`,
      {
        method: "POST",
        body: { scheduledAt: date.toISOString(), version: post.version },
      },
    );
    posts.value = posts.value.map((item) => (item.id === post.id ? updated : item));
    delete rescheduleLocal.value[post.id];
    saveSuccess.value = `Публикация перенесена на ${formatDateTime(updated.scheduledAt)}.`;
  } catch (error) {
    saveError.value = problemFromError(error, "Не удалось перенести публикацию.").message;
  } finally {
    busyPostIds.delete(post.id);
  }
}

async function unschedulePost(post: Post): Promise<void> {
  if (busyPostIds.has(post.id)) return;
  if (!window.confirm("Снять публикацию с расписания? Материал вернётся в черновики.")) return;
  busyPostIds.add(post.id);
  saveError.value = "";
  try {
    const updated = await $fetch<Post>(
      `${orgUrl("/posts")}/${post.id}/unschedule`,
      {
        method: "POST",
        body: { version: post.version },
      },
    );
    posts.value = posts.value.map((item) => (item.id === post.id ? updated : item));
    saveSuccess.value = "Публикация снята с расписания.";
  } catch (error) {
    saveError.value = problemFromError(error, "Не удалось снять публикацию с расписания.").message;
  } finally {
    busyPostIds.delete(post.id);
  }
}

const confirmDeleteId = ref<string | null>(null);

function canDeletePost(post: Post): boolean {
  return ["draft", "review", "scheduled", "failed"].includes(post.status);
}

async function deletePost(post: Post): Promise<void> {
  if (busyPostIds.has(post.id)) return;
  busyPostIds.add(post.id);
  saveError.value = "";
  try {
    await $fetch(`${orgUrl("/posts")}/${post.id}`, { method: "DELETE" });
    posts.value = posts.value.filter((item) => item.id !== post.id);
    confirmDeleteId.value = null;
    saveSuccess.value = "Материал удалён из очереди.";
  } catch (error) {
    saveError.value = problemFromError(error, "Не удалось удалить материал.").message;
  } finally {
    busyPostIds.delete(post.id);
  }
}
</script>

<template>
  <div class="mx-auto max-w-4xl space-y-7">
    <AppPageHeader
      title="Соцсети"
      description="Один материал — сразу в несколько соцсетей. Напишите текст, выберите формат, нажмите сети и время: планировщик поставит всё в очередь."
    >
      <button
        type="button"
        :class="secondaryButtonClass"
        :disabled="loading"
        @click="load"
      >
        {{ loading ? "Обновляем…" : "Обновить" }}
      </button>
    </AppPageHeader>

    <AppAlert
      v-if="loadError"
      tone="error"
      title="Не удалось загрузить публикации"
    >
      {{ loadError }}
      <button
        type="button"
        :class="secondaryButtonClass"
        class="mt-3"
        @click="load"
      >
        Повторить
      </button>
    </AppAlert>

    <section
      class="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7"
      aria-labelledby="composer-title"
    >
      <h2 id="composer-title" class="text-xl font-semibold text-slate-950">
        Новый материал
      </h2>
      <p class="mt-1 text-sm leading-6 text-slate-600">
        Напишите, что опубликовать, — или вставьте готовый текст. Потом
        включите формат (текст, фото или видео) и нажмите сети.
      </p>

      <AppAlert v-if="saveError" tone="error" class="mt-5">{{ saveError }}</AppAlert>
      <AppAlert v-if="saveSuccess" tone="success" class="mt-5">{{ saveSuccess }}</AppAlert>

      <section v-if="generatedPreview" aria-labelledby="generated-preview-title" class="mt-5 rounded-2xl border border-indigo-200 bg-indigo-50 p-4 sm:p-5">
        <h3 id="generated-preview-title" class="font-semibold text-indigo-950">Текст созданного поста</h3>
        <p class="mt-1 text-sm text-indigo-800">Текст сохранён в материале. Его можно открыть и отредактировать.</p>
        <p class="mt-4 whitespace-pre-wrap break-words rounded-xl bg-white p-4 text-sm leading-6 text-slate-900">{{ generatedPreview.body }}</p>
        <NuxtLink :to="`/app/posts/${generatedPreview.id}`" class="mt-3 inline-flex min-h-11 items-center font-semibold text-indigo-700 underline underline-offset-2">Открыть материал</NuxtLink>
      </section>

      <form class="mt-5 space-y-7" @submit.prevent="savePost">
        <fieldset>
          <legend class="sr-only">Как создать материал</legend>
          <div class="flex flex-wrap gap-2" role="tablist" aria-label="Источник текста">
            <button
              type="button"
              role="tab"
              :aria-selected="mode === 'prompt'"
              class="min-h-11 rounded-xl px-4 text-sm font-semibold"
              :class="mode === 'prompt' ? 'bg-indigo-600 text-white' : 'border border-slate-300 bg-white text-slate-800'"
              @click="mode = 'prompt'"
            >
              Описать задачу — напишет AI
            </button>
            <button
              type="button"
              role="tab"
              :aria-selected="mode === 'text'"
              class="min-h-11 rounded-xl px-4 text-sm font-semibold"
              :class="mode === 'text' ? 'bg-indigo-600 text-white' : 'border border-slate-300 bg-white text-slate-800'"
              @click="mode = 'text'"
            >
              У меня есть готовый текст
            </button>
          </div>
        </fieldset>

        <div v-if="mode === 'prompt'">
          <label :class="labelClass" for="composer-prompt">Задача</label>
          <textarea
            id="composer-prompt"
            v-model="prompt"
            :class="inputClass"
            class="mt-1.5 min-h-32"
            maxlength="5000"
            placeholder="Например: расскажи о новой коллекции керамических кружек, покажи, чем они удобны для подарка, и закончи мягким призывом посмотреть каталог."
            rows="5"
            required
            :disabled="saving"
          />
          <p :class="hintClass">AI опирается на профиль бизнеса и не выдумывает цены и наличие.</p>
        </div>
        <div v-else>
          <label :class="labelClass" for="composer-body">Текст публикации</label>
          <textarea
            id="composer-body"
            v-model="manualBody"
            :class="inputClass"
            class="mt-1.5 min-h-32"
            maxlength="50000"
            placeholder="Вставьте готовый текст публикации"
            rows="5"
            required
            :disabled="saving"
          />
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
              class="inline-flex min-h-11 items-center gap-2 rounded-xl border px-4 text-sm font-semibold"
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
            Можно отметить несколько: текст с фото, текст с видео или все
            три. Сеть доступна, если принимает хотя бы один отмеченный
            компонент — например, при «текст + фото» доступны и Telegram
            (текст), и Instagram (фото).
          </p>
          <p v-if="mediaKinds.size > 1" class="mt-1 text-sm font-medium text-indigo-800" role="status">
            Выбрано: {{ formatCombinationLabel([...mediaKinds]) }}
          </p>
          <div v-if="hasMedia" class="mt-3 max-w-xl">
            <label :class="labelClass" for="composer-media-prompt">
              О чём {{ mediaKinds.has("video") && mediaKinds.has("image") ? "изображение и видео" : mediaKinds.has("video") ? "видео" : "изображение" }}?
            </label>
            <textarea
              id="composer-media-prompt"
              v-model="mediaPrompt"
              :class="inputClass"
              class="mt-1.5 min-h-20"
              maxlength="2000"
              rows="3"
              placeholder="Например: светлая кухня, утренний свет из окна, кружка ручной керамики на столе рядом с выпечкой"
              :disabled="saving"
            />
            <p :class="hintClass">
              Этот текст уйдёт в генерацию медиа — не придётся писать его
              второй раз на странице материала.
            </p>
          </div>
        </fieldset>

        <fieldset>
          <legend :class="labelClass">
            Соцсети <span class="font-normal text-slate-500">— нажмите, чтобы выбрать</span>
          </legend>
          <p v-if="selectedChannelCount" class="mt-1 text-sm font-medium text-indigo-800" role="status">
            Выбрано сетей: {{ selectedChannelCount }}
          </p>
          <div v-if="connectedChannels.length" class="mt-3 grid gap-2 sm:grid-cols-3">
            <button
              v-for="channel in connectedChannels"
              :key="channel.id"
              type="button"
              :aria-pressed="selectedChannelIds.has(channel.id)"
              :disabled="!isChannelAvailable(channel) || saving"
              class="flex min-h-14 items-center gap-3 rounded-xl border px-3 text-left transition-colors"
              :class="[
                selectedChannelIds.has(channel.id)
                  ? 'border-indigo-600 bg-indigo-50 ring-2 ring-indigo-200'
                  : 'border-slate-300 bg-white hover:border-indigo-300',
                isChannelAvailable(channel) ? '' : 'cursor-not-allowed border-slate-200 bg-slate-50 text-slate-400 opacity-60',
              ]"
              :title="channelUnavailableReason(channel) || undefined"
              @click="toggleChannel(channel.id, isChannelAvailable(channel))"
            >
              <ChannelBadge :type="channel.type" />
              <span class="min-w-0">
                <span class="block truncate text-sm font-medium">{{ channel.title || CHANNEL_TYPE_LABELS[channel.type] }}</span>
                <span class="block text-xs" :class="isChannelAvailable(channel) ? 'text-slate-500' : 'text-slate-400'">
                  {{ channelUnavailableReason(channel) || (selectedChannelIds.has(channel.id) ? 'Выбрана' : 'Нажмите, чтобы выбрать') }}
                </span>
              </span>
              <span
                v-if="selectedChannelIds.has(channel.id)"
                aria-hidden="true"
                class="ml-auto flex size-5 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-[11px] font-bold text-white"
              >✓</span>
            </button>
          </div>
          <div v-else class="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-900">
            Подключённых соцсетей пока нет.
            <NuxtLink to="/app/channels" class="font-semibold underline underline-offset-2">Подключите Telegram, VK или Instagram</NuxtLink>,
            чтобы выбирать их кнопками. Черновик без сети можно сохранить и позже.
          </div>
          <p :class="hintClass">
            Один материал уходит сразу во все выбранные сети. Instagram и TikTok доступны только с медиафайлом (TikTok — только с видео).
          </p>
        </fieldset>

        <fieldset>
          <legend :class="labelClass">Когда опубликовать</legend>
          <div class="mt-2 flex flex-wrap gap-2" role="radiogroup" aria-label="Время публикации">
            <button
              v-for="option in ([
                { value: 'draft', label: 'Сохранить черновиком' },
                { value: 'scheduled', label: 'Запланировать' },
                { value: 'now', label: 'Сейчас' },
              ] as const)"
              :key="option.value"
              type="button"
              role="radio"
              :aria-checked="scheduleMode === option.value"
              class="min-h-11 rounded-xl border px-4 text-sm font-semibold"
              :class="scheduleMode === option.value
                ? 'border-indigo-600 bg-indigo-50 text-indigo-900 ring-2 ring-indigo-200'
                : 'border-slate-300 bg-white text-slate-800 hover:border-indigo-300'"
              @click="scheduleMode = option.value"
            >
              {{ option.label }}
            </button>
          </div>
          <div v-if="scheduleMode === 'scheduled'" class="mt-3 max-w-sm">
            <label :class="labelClass" for="composer-scheduled-at">Дата и время</label>
            <input
              id="composer-scheduled-at"
              v-model="scheduledLocal"
              :class="inputClass"
              class="mt-1.5"
              type="datetime-local"
              required
            />
          </div>
          <p :class="hintClass">
            «Сейчас» ставит публикацию в очередь на ближайшие секунды — воркер отправит её в выбранные сети.
          </p>
        </fieldset>

        <div class="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            :class="primaryButtonClass"
            :disabled="saving"
            :aria-busy="saving"
          >
            {{ saving ? "Сохраняем…" : scheduleMode === "draft" ? "Сохранить черновик" : scheduleMode === "now" ? "Опубликовать сейчас" : "Сохранить и запланировать" }}
          </button>
          <button
            v-if="saveError && generationId"
            type="button"
            :class="secondaryButtonClass"
            :disabled="saving"
            @click="retryAsNewRequest"
          >
            Новая попытка генерации
          </button>
        </div>
      </form>
    </section>

    <section aria-labelledby="queue-title">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <h2 id="queue-title" class="text-lg font-semibold text-slate-950">
          Очередь публикаций
        </h2>
        <div class="flex flex-wrap gap-1.5" role="tablist" aria-label="Фильтр очереди">
          <button
            v-for="filter in ([
              { value: 'all', label: 'Все' },
              { value: 'scheduled', label: `В очереди · ${queuedPosts.length}` },
              { value: 'drafts', label: `Черновики · ${draftPosts.length}` },
              { value: 'failed', label: `Проблемы · ${failedPosts.length}` },
            ] as const)"
            :key="filter.value"
            type="button"
            role="tab"
            :aria-selected="queueFilter === filter.value"
            class="min-h-10 rounded-full px-3.5 text-sm font-semibold"
            :class="queueFilter === filter.value
              ? 'bg-indigo-600 text-white'
              : 'border border-slate-300 bg-white text-slate-800 hover:border-indigo-300'"
            @click="queueFilter = filter.value"
          >
            {{ filter.label }}
          </button>
        </div>
      </div>

      <AppSkeleton v-if="loading && !posts.length" :rows="3" label="Загрузка публикаций…" />
      <AppEmpty
        v-else-if="!visiblePosts.length"
        class="mt-3"
        :title="queueFilter === 'scheduled' ? 'Очередь пуста' : 'Публикаций пока нет'"
        description="Создайте материал выше: выберите сети и время — он появится здесь со значками соцсетей."
      />
      <ul v-else class="mt-3 space-y-3">
        <li
          v-for="post in visiblePosts"
          :key="post.id"
          class="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5"
        >
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div class="min-w-0">
              <NuxtLink
                :to="`/app/posts/${post.id}`"
                class="font-medium text-slate-900 underline-offset-2 hover:underline"
                >{{ post.body.slice(0, 140) }}{{ post.body.length > 140 ? "…" : "" }}</NuxtLink
              >
              <p class="mt-1 text-sm text-slate-500">
                <span v-if="post.scheduledAt">выход {{ formatDateTime(post.scheduledAt) }}</span>
                <span v-else>создан {{ formatDateTime(post.createdAt) }}</span>
                <span> · {{ formatCombinationLabel(postMediaKindsOf(post)) }}</span>
              </p>
            </div>
            <AppStatusBadge
              :status="post.status"
              kind="post"
              :label="POST_STATUS_LABELS[post.status] ?? post.status"
            />
          </div>

          <details v-if="post.body.length > 140" class="mt-3 text-sm text-slate-700">
            <summary class="cursor-pointer font-semibold text-indigo-700">Показать весь текст</summary>
            <p class="mt-2 whitespace-pre-wrap break-words">{{ post.body }}</p>
          </details>

          <div v-if="deliveriesOf(post).length" class="mt-3 flex flex-wrap gap-1.5" aria-label="Соцсети материала">
            <ChannelBadge
              v-for="delivery in deliveriesOf(post)"
              :key="delivery.id"
              :type="delivery.channelType"
              :label="`${channelLabel(delivery.channelId)} — ${DELIVERY_STATUS_LABELS[delivery.status] ?? delivery.status}`"
            />
          </div>
          <p v-else class="mt-2 text-sm text-slate-400">Сети не выбраны — черновик без назначения.</p>

          <ul v-if="deliveriesOf(post).length" class="mt-3 space-y-1.5 text-sm text-slate-600">
            <li v-for="delivery in deliveriesOf(post)" :key="`row-${delivery.id}`" class="flex flex-wrap items-center gap-x-2 gap-y-1">
              <ChannelBadge :type="delivery.channelType" :label="channelLabel(delivery.channelId)" />
              <span aria-hidden="true">→</span>
              <span>{{ DELIVERY_STATUS_LABELS[delivery.status] ?? delivery.status }}</span>
              <span v-if="delivery.scheduledAt" class="text-slate-400">· {{ formatDateTime(delivery.scheduledAt) }}</span>
              <span v-if="delivery.lastError" class="text-red-600">· {{ delivery.lastError }}</span>
            </li>
          </ul>

          <div v-if="post.status === 'scheduled'" class="mt-4 flex flex-wrap items-end gap-2 border-t border-slate-100 pt-4">
            <div>
              <label :class="labelClass" :for="`reschedule-${post.id}`">Перенести на</label>
              <input
                :id="`reschedule-${post.id}`"
                v-model="rescheduleLocal[post.id]"
                :class="inputClass"
                class="mt-1.5 w-56"
                type="datetime-local"
              />
            </div>
            <button
              type="button"
              :class="secondaryButtonClass"
              :disabled="busyPostIds.has(post.id) || !rescheduleLocal[post.id]"
              @click="reschedulePost(post)"
            >
              {{ busyPostIds.has(post.id) ? "Сохраняем…" : "Перенести" }}
            </button>
            <button
              type="button"
              :class="secondaryButtonClass"
              :disabled="busyPostIds.has(post.id)"
              @click="unschedulePost(post)"
            >
              Снять с расписания
            </button>
          </div>

          <NuxtLink
            :to="`/app/posts/${post.id}`"
            class="mt-2 inline-flex min-h-10 items-center text-sm font-semibold text-indigo-700 underline-offset-2 hover:underline"
            >Открыть материал →</NuxtLink
          >

          <!-- Delete straight from the list: no need to open the material
               first when the user already knows they don't need it. -->
          <div v-if="canDeletePost(post)" class="mt-3 border-t border-slate-100 pt-3">
            <template v-if="confirmDeleteId !== post.id">
              <button
                type="button"
                :class="dangerButtonClass"
                :disabled="busyPostIds.has(post.id)"
                @click="confirmDeleteId = post.id"
              >
                🗑 Удалить
              </button>
            </template>
            <template v-else>
              <span class="mr-3 text-sm font-medium text-red-800" role="alert">
                Удалить материал из очереди? Это действие нельзя отменить.
              </span>
              <span class="inline-flex flex-wrap gap-2">
                <button
                  type="button"
                  :class="dangerButtonClass"
                  :disabled="busyPostIds.has(post.id)"
                  @click="deletePost(post)"
                >
                  {{ busyPostIds.has(post.id) ? "Удаляем…" : "Подтвердить удаление" }}
                </button>
                <button
                  type="button"
                  :class="secondaryButtonClass"
                  :disabled="busyPostIds.has(post.id)"
                  @click="confirmDeleteId = null"
                >
                  Отмена
                </button>
              </span>
            </template>
          </div>
        </li>
      </ul>
    </section>
  </div>
</template>
