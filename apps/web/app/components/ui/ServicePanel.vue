<script setup lang="ts">
import {
  orgUrl,
  inputClass,
  primaryButtonClass,
  type Channel,
} from "~/utils/api";
const props = defineProps<{
  mode: string;
  postId?: string;
  mediaPrompt?: string;
}>();
const emit = defineEmits(["connected"]);
const busy = ref(false),
  notice = ref(""),
  account = reactive({ type: "vk", externalRef: "", title: "", secret: "" });
const channels = ref<Channel[]>([]),
  channelId = ref(""),
  rows = ref<
    Array<{ id: string; text: string; rating: number; answer?: string }>
  >([]);
const photo = ref<string>("");
const photoMode = ref(false);
const prompt = ref(""),
  kind = ref("image");
const info = ref<{
  url?: string;
  provider?: string;
  status?: string;
  demo?: boolean;
  priceUsd?: number;
  usedUsd?: number;
  limitUsd?: number;
  code?: string;
  until?: string;
  cost?: number;
  kind?: string;
}>({});
let timer: ReturnType<typeof setTimeout> | undefined;
let alive = true;
onBeforeUnmount(() => {
  alive = false;
  clearTimeout(timer);
});
async function selectPhoto(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0];
  photo.value = "";
  if (!file) return;
  if (
    !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
    file.size > 5 * 1024 * 1024
  ) {
    notice.value = "Выберите JPEG, PNG или WebP размером до 5 МиБ.";
    return;
  }
  photo.value = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
  notice.value = "";
}
async function run(action?: string, id?: string, text?: string) {
  if (busy.value) return;
  if (id && !window.confirm("Отправить ответ покупателю?\n" + text)) return;
  busy.value = true;
  notice.value = "";
  try {
    if (props.mode === "channels") {
      await $fetch(orgUrl("/channels"), {
        method: "POST",
        body: { ...account },
      });
      account.secret = "";
      notice.value = "Доступ проверен";
      emit("connected");
    } else if (props.mode === "reviews") {
      if (!channelId.value) {
        channels.value = (await $fetch<Channel[]>(orgUrl("/channels"))).filter(
          (c) => c.status === "connected" && ["avito"].includes(c.type),
        );
        channelId.value = channels.value[0]?.id ?? "";
        return;
      }
      rows.value = await $fetch<typeof rows.value>(orgUrl("/reviews/live"), {
        method: "POST",
        body: {
          channelId: channelId.value,
          ...(id ? { reply: { id, text, confirmed: true } } : {}),
        },
      });
      notice.value = id
        ? "Ответ отправлен"
        : rows.value.length
          ? ""
          : "Нет новых отзывов";
    } else if (props.mode === "billing") {
      info.value = await $fetch(orgUrl("/billing"), {
        method: "POST",
        body: { plan: action },
      });
      if (info.value.url?.startsWith("https://checkout.stripe.com/"))
        window.location.assign(info.value.url);
    } else {
      clearTimeout(timer);
      const usePhotoVideo = Boolean(action && photoMode.value);
      info.value = await $fetch(
        orgUrl(usePhotoVideo ? "/photo-video" : "/media"),
        {
          method: "POST",
          body: {
            postId: props.postId,
            ...(action
              ? {
                  start: {
                    id: crypto.randomUUID(),
                    kind: kind.value,
                    ...(usePhotoVideo && photo.value
                      ? { image: photo.value }
                      : {}),
                    ...(usePhotoVideo &&
                    (prompt.value.trim() || props.mediaPrompt?.trim())
                      ? {
                          prompt:
                            prompt.value.trim() || props.mediaPrompt?.trim(),
                        }
                      : {}),
                    // Empty prompt means "use the one stored on the post"
                    // (typed next to the image/video toggles in the composer).
                    ...(prompt.value.trim()
                      ? { prompt: prompt.value.trim() }
                      : {}),
                  },
                }
              : {}),
          },
        },
      );
      if (usePhotoVideo) info.value.provider = "photo_video";
      if (
        alive &&
        [
          "submitted",
          "pending",
          "in_progress",
          "IN_QUEUE",
          "IN_PROGRESS",
        ].includes(info.value.status ?? "")
      )
        timer = setTimeout(() => run(), 8000);
    }
  } catch (e) {
    notice.value =
      (e as { statusCode?: number }).statusCode === 429
        ? "Лимит исчерпан"
        : id
          ? "Отправка не подтверждена. Проверьте ответ на площадке."
          : "Не удалось выполнить запрос. Проверьте права, настройки и статус операции.";
  } finally {
    busy.value = false;
  }
}
onMounted(() => {
  if (props.mode !== "channels") void run();
});
</script>
<template>
  <section class="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
    <fieldset :disabled="busy" class="space-y-3">
      <template v-if="mode === 'channels'">
        <h2 class="font-semibold">Подключить площадку</h2>
        <select
          v-model="account.type"
          :class="inputClass"
          aria-label="Площадка"
          @change="account.secret = ''"
        >
          <option value="vk">VK · стена сообщества</option>
          <option value="instagram">
            Instagram · профессиональный аккаунт
          </option>
          <option value="facebook">Facebook · страница</option>
          <option value="threads">Threads · текстовые публикации</option>
          <option value="tiktok">TikTok · видео</option>
          <option value="avito">Avito · требуется разрешение сервера</option>
        </select>
        <p
          v-if="account.type === 'threads'"
          class="text-sm leading-6 text-slate-600"
        >
          Числовой ID профиля Threads и Threads User Access Token с правами
          threads_basic и threads_content_publish. Публикуется только текст.
        </p>
        <p
          v-else-if="account.type === 'vk'"
          class="text-sm leading-6 text-slate-600"
        >
          Укажите ID сообщества и ключ сообщества с правами публикации на стене,
          загрузки фото и видео. Для медиа серверу также нужен публичный HTTPS
          origin и ключ подписи.
        </p>
        <p
          v-else-if="account.type === 'instagram'"
          class="text-sm leading-6 text-slate-600"
        >
          Профессиональный Instagram ID и Meta access token с правами публикации
          контента. Для медиа дополнительно настройте публичный HTTPS origin и
          ключ подписи на сервере.
        </p>
        <p
          v-else-if="account.type === 'facebook'"
          class="text-sm leading-6 text-slate-600"
        >
          Числовой ID страницы и Page access token (право pages_manage_posts).
        </p>
        <p
          v-else-if="account.type === 'tiktok'"
          class="text-sm leading-6 text-slate-600"
        >
          Open_id автора и refresh_token из OAuth приложения TikTok (скоупы
          video.upload, video.publish). Приложение должно быть настроено на
          сервере (TIKTOK_CLIENT_KEY/SECRET).
        </p>
        <input
          v-model="account.title"
          :class="inputClass"
          placeholder="Название в кабинете"
        />
        <input
          v-model="account.externalRef"
          :class="inputClass"
          placeholder="Числовой ID сообщества, аккаунта или продавца"
        />
        <input
          v-model="account.secret"
          type="password"
          autocomplete="off"
          :class="inputClass"
          placeholder="Токен доступа или API-ключ"
        />
        <button :class="primaryButtonClass" @click="run()">
          Проверить и подключить
        </button>
      </template>
      <template v-else-if="mode === 'reviews'">
        <h2 class="font-semibold">Отзывы с площадок</h2>
        <p v-if="!channels.length">
          Подключите Avito в каналах. Отзывы VK недоступны.
        </p>
        <template v-else>
          <select
            v-model="channelId"
            :class="inputClass"
            aria-label="Продавец"
            @change="rows = []"
          >
            <option v-for="c in channels" :key="c.id" :value="c.id">
              {{ c.title }}
            </option>
          </select>
          <button :class="primaryButtonClass" @click="run()">
            Загрузить до 50 отзывов
          </button>
          <article
            v-for="r in rows"
            :key="r.id"
            class="space-y-2 border-t pt-3"
          >
            <p>{{ r.rating }} ★ · {{ r.text }}</p>
            <textarea
              v-model="r.answer"
              :class="inputClass"
              placeholder="Ваш ответ"
            /><button
              :class="primaryButtonClass"
              :disabled="!r.answer?.trim()"
              @click="run('reply', r.id, r.answer)"
            >
              Проверить и отправить
            </button>
          </article>
        </template>
      </template>
      <template v-else-if="mode === 'billing'">
        <div v-if="info.demo && info.status === 'active'" class="space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h2 class="text-xl font-semibold">
              Business · ${{ info.priceUsd }} в месяц
            </h2>
            <span
              class="rounded-full bg-emerald-50 px-3 py-1 text-sm font-medium text-emerald-800"
              >Активен · демо</span
            >
          </div>
          <p class="text-sm text-slate-600">
            До {{ new Date(info.until!).toLocaleDateString("ru-RU") }} · без
            списаний и автопродления
          </p>
          <div>
            <p class="font-medium">Бюджет AI · ${{ info.limitUsd }} в месяц</p>
            <progress
              class="my-2 h-2 w-full accent-indigo-600"
              aria-label="Расход AI"
              :max="info.limitUsd"
              :value="info.usedUsd ?? 0"
            />
            <p class="text-sm text-slate-600">
              Использовано ${{ (info.usedUsd ?? 0).toFixed(4) }} · тексты,
              ответы, изображения и видео
            </p>
          </div>
        </div>
        <template v-else>
          <h2 class="font-semibold">Подписка · Stripe в тестовом режиме</h2>
          <p>Без реальных списаний. Бюджет AI на месяц — $5, $15 или $50.</p>
          <p>
            {{ info.status }} {{ info.code }}
            {{ info.until ? new Date(info.until).toLocaleDateString() : "" }}
          </p>
          <div class="flex flex-wrap gap-2">
            <button
              v-for="(price, plan) in {
                start: 150,
                business: 300,
                premium: 500,
              }"
              :key="plan"
              :disabled="!!info.until"
              :class="primaryButtonClass"
              @click="run(plan)"
            >
              {{ plan }} · {{ price }} $/мес.
            </button>
          </div>
        </template>
        <button @click="run()">Проверить подписку</button>
      </template>
      <template v-else>
        <h2 class="font-semibold">Медиа черновика</h2>
        <label class="flex items-center gap-2"
          ><input v-model="photoMode" type="checkbox" /> Использовать фото как
          первый кадр видео</label
        >
        <template v-if="photoMode">
          <p class="text-sm text-slate-600">
            По желанию загрузите JPEG, PNG или WebP до 5 МиБ. Без фото видео
            создаётся по текстовому описанию. Длительность — 5 секунд.
          </p>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            @change="selectPhoto"
          />
        </template>
        <p>
          Сначала сохраните черновик. Готовое медиа появится здесь и в
          предпросмотре поста; затем его можно запланировать для VK или
          Instagram. Генерация учитывается в месячном AI-бюджете.
        </p>
        <p v-if="mediaPrompt" class="text-sm text-slate-600">
          Подставится описание из композитора: «{{ mediaPrompt }}» — его можно
          уточнить ниже или оставить как есть.
        </p>
        <select
          v-if="!photoMode"
          v-model="kind"
          :class="inputClass"
          aria-label="Формат"
        >
          <option value="image">Изображение</option>
          <option value="video">Видео</option>
        </select>
        <textarea
          v-model="prompt"
          :class="inputClass"
          placeholder="Опишите сюжет"
        />
        <button
          :class="primaryButtonClass"
          :disabled="
            (prompt.trim().length < 3 && !mediaPrompt) ||
            [
              'submitted',
              'pending',
              'in_progress',
              'IN_QUEUE',
              'IN_PROGRESS',
              'unknown',
            ].includes(info.status ?? '')
          "
          @click="run('start')"
        >
          Создать
        </button>
        <button class="ml-3" @click="run()">Проверить статус</button>
        <p>{{ info.status }} {{ info.cost ? "· оценка $" + info.cost : "" }}</p>
        <img
          v-if="info.url && info.kind === 'image'"
          :src="info.url"
          alt="Сгенерированное изображение"
          class="max-h-96 w-full rounded-xl object-contain"
        />
        <video
          v-if="info.url && info.kind === 'video'"
          :src="info.url"
          controls
          class="max-h-96 w-full rounded-xl"
        />
        <a
          v-if="info.url"
          :href="info.url"
          target="_blank"
          rel="noreferrer"
          class="underline"
          >Открыть файл</a
        >
      </template>
    </fieldset>
    <p role="status">{{ busy ? "Проверяем…" : notice }}</p>
  </section>
</template>
