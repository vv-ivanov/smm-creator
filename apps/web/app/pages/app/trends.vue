<script setup lang="ts">
import {
  inputClass,
  labelClass,
  orgUrl,
  primaryButtonClass,
  problemFromError,
} from "~/utils/api";

definePageMeta({ layout: "dashboard" });
useSeoMeta({ title: "Тренды и темы — AI Office", robots: "noindex, nofollow" });
type Result = {
  id: string;
  topic: string;
  region: string;
  text: string;
  sources: Array<{ title: string; url: string }>;
  searchedAt?: string;
  createdAt?: string;
};
type SearchQueries = {
  id: string;
  topic: string;
  region: string;
  period: string;
  top: Array<{ query: string; value: string }>;
  rising: Array<{ query: string; value: string }>;
  searchedAt: string;
  cached?: boolean;
};
type PublicTrend = {
  title: string;
  traffic: string;
  publishedAt: string;
  articles: Array<{ title: string; url: string; source: string }>;
};
type PublicFeed = {
  topic: string;
  region: string;
  matches: PublicTrend[];
  other: PublicTrend[];
  fetchedAt: string;
};
const publicFeed = ref<PublicFeed | null>(null);
const publicFeedBusy = ref(false);
const publicFeedError = ref("");
const queryResults = ref<SearchQueries[]>([]);
const queryBusy = ref(false);
const queryError = ref("");
const queryConfigured = ref(false);
const period = ref("today 3-m");
const periods: Record<string, string> = {
  "today 1-m": "30 дней",
  "today 3-m": "90 дней",
  "today 12-m": "12 месяцев",
};
const topic = ref("");
const region = ref("world");
const results = ref<Result[]>([]);
const busy = ref(false);
const loading = ref(true);
const error = ref("");
const regions: Record<string, string> = {
  world: "Весь мир",
  RU: "Россия",
  KZ: "Казахстан",
  US: "США",
  GB: "Великобритания",
  DE: "Германия",
  TR: "Турция",
};
const googleTrendsUrl = computed(() => {
  const params = new URLSearchParams({
    q: topic.value.trim(),
    date: "today 3-m",
  });
  if (region.value !== "world") params.set("geo", region.value);
  return `https://trends.google.com/trends/explore?${params}`;
});
onMounted(async () => {
  try {
    const data = await $fetch<{ defaultTopic: string; searches: Result[] }>(
      orgUrl("/trends"),
    );
    topic.value = data.defaultTopic;
    results.value = data.searches;
    const queries = await $fetch<{
      configured: boolean;
      searches: SearchQueries[];
    }>(orgUrl("/search-queries"));
    queryConfigured.value = queries.configured;
    queryResults.value = queries.searches;
  } catch (e) {
    error.value = problemFromError(
      e,
      "Не удалось загрузить историю поиска.",
    ).message;
  } finally {
    loading.value = false;
  }
});
async function search() {
  if (busy.value || topic.value.trim().length < 2) return;
  busy.value = true;
  error.value = "";
  try {
    const result = await $fetch<Result>(orgUrl("/trends"), {
      method: "POST",
      body: {
        id: crypto.randomUUID(),
        topic: topic.value.trim(),
        region: region.value,
      },
    });
    results.value = [result, ...results.value].slice(0, 10);
  } catch (e) {
    error.value = problemFromError(e, "Не удалось выполнить поиск.").message;
  } finally {
    busy.value = false;
  }
}
async function loadPublicFeed() {
  if (publicFeedBusy.value) return;
  publicFeedError.value = "";
  if (region.value === "world") {
    publicFeedError.value =
      "Выберите конкретную страну: общая лента Google доступна по странам.";
    return;
  }
  publicFeedBusy.value = true;
  try {
    publicFeed.value = await $fetch<PublicFeed>(orgUrl("/public-trends"), {
      query: { region: region.value, topic: topic.value.trim() },
    });
  } catch (e) {
    publicFeedError.value = problemFromError(
      e,
      "Не удалось загрузить ленту Google Trends.",
    ).message;
  } finally {
    publicFeedBusy.value = false;
  }
}
async function searchQueries() {
  if (queryBusy.value || topic.value.trim().length < 2) return;
  queryError.value = "";
  if (topic.value.trim().length > 100 || topic.value.includes(",")) {
    queryError.value =
      "Укажите одну тему не длиннее 100 символов, без запятой.";
    return;
  }
  queryBusy.value = true;
  try {
    const result = await $fetch<SearchQueries>(orgUrl("/search-queries"), {
      method: "POST",
      body: {
        id: crypto.randomUUID(),
        topic: topic.value.trim(),
        region: region.value,
        period: period.value,
      },
    });
    queryResults.value = [
      result,
      ...queryResults.value.filter((x) => x.id !== result.id),
    ].slice(0, 5);
  } catch (e) {
    queryError.value = problemFromError(
      e,
      "Не удалось получить поисковые запросы.",
    ).message;
  } finally {
    queryBusy.value = false;
  }
}
function promptForQuery(query: string): string {
  return `Подготовь пост на тему поискового запроса «${query}» для нашей организации. Не придумывай факты.`;
}
function promptFor(result: Result): string {
  return `Напиши пост на тему «${result.topic}». Используй идеи исследования как ориентир, проверяй факты и не придумывай данные:\n${result.text.slice(0, 2500)}`;
}
</script>

<template>
  <div class="mx-auto max-w-4xl space-y-6">
    <AppPageHeader
      title="Тренды и темы"
      description="Найдите свежие публикации и идеи для соцсетей по теме вашей организации."
    />
    <section
      class="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7"
    >
      <form class="space-y-4" @submit.prevent="search">
        <div>
          <label :class="labelClass" for="trend-topic"
            >Тема или направление бизнеса</label
          ><input
            id="trend-topic"
            v-model="topic"
            :class="inputClass"
            class="mt-1.5"
            maxlength="150"
            required
            placeholder="Например, мебель на заказ"
          />
        </div>
        <div>
          <label :class="labelClass" for="trend-region">Регион поиска</label
          ><select
            id="trend-region"
            v-model="region"
            :class="inputClass"
            class="mt-1.5 max-w-xs"
          >
            <option v-for="(name, code) in regions" :key="code" :value="code">
              {{ name }}
            </option>
          </select>
        </div>
        <div>
          <label :class="labelClass" for="trend-period"
            >Период для поисковых запросов</label
          >
          <select
            id="trend-period"
            v-model="period"
            :class="inputClass"
            class="mt-1.5 max-w-xs"
          >
            <option v-for="(name, code) in periods" :key="code" :value="code">
              {{ name }}
            </option>
          </select>
        </div>
        <p class="text-sm leading-6 text-slate-600">
          Поиск использует интернет и общий AI-бюджет подписки. Результаты
          помогают найти идеи; они не показывают частотность поисковых запросов.
        </p>
        <div class="flex flex-wrap items-center gap-4">
          <button
            type="button"
            :class="primaryButtonClass"
            :disabled="publicFeedBusy || loading"
            @click="loadPublicFeed"
          >
            {{ publicFeedBusy ? "Загружаем ленту…" : "Открыть ленту трендов" }}
          </button>
          <button
            type="button"
            :class="primaryButtonClass"
            :disabled="
              queryBusy ||
              loading ||
              !queryConfigured ||
              topic.trim().length < 2
            "
            @click="searchQueries"
          >
            {{ queryBusy ? "Ищем запросы…" : "Найти поисковые запросы" }}
          </button>
          <button
            :class="primaryButtonClass"
            :disabled="busy || loading || topic.trim().length < 2"
          >
            {{ busy ? "Ищем свежие темы…" : "Найти темы" }}</button><a
            v-if="topic.trim().length >= 2"
            :href="googleTrendsUrl"
            target="_blank"
            rel="noopener noreferrer"
            class="text-sm font-semibold text-indigo-700 underline underline-offset-2"
            >Проверить спрос в Google Trends ↗</a
          >
        </div>
      </form>
      <p
        v-if="!queryConfigured && !loading"
        class="mt-3 text-sm text-amber-800"
      >
        Для автоматических данных Google Trends администратору нужно настроить
        ключ SerpApi. Ссылка на Google Trends доступна выше.
      </p>
      <p class="mt-3 text-sm text-slate-500">
        До 30 поисков запросов в месяц на организацию; повторный поиск тех же
        параметров в течение 6 часов использует сохранённый результат.
      </p>
      <AppAlert v-if="publicFeedError" tone="error" class="mt-4">{{
        publicFeedError
      }}</AppAlert>
      <AppAlert v-if="queryError" tone="error" class="mt-4">{{
        queryError
      }}</AppAlert>
      <AppAlert v-if="error" tone="error" class="mt-4">{{ error }}</AppAlert>
    </section>
    <section v-if="publicFeed" aria-labelledby="public-feed-title">
      <h2 id="public-feed-title" class="text-lg font-semibold">
        Публичная лента Google Trends · {{ regions[publicFeed.region] }}
      </h2>
      <p class="mt-1 text-sm leading-6 text-slate-600">
        Общие актуальные запросы страны, не подборка по бизнесу. Совпадения
        найдены по словам темы «{{ publicFeed.topic || "не указана" }}» и
        заголовкам новостей; смысловая связь не проверялась. Лента загружена
        {{ new Date(publicFeed.fetchedAt).toLocaleString("ru-RU") }}.
      </p>
      <p
        v-if="!publicFeed.matches.length"
        class="mt-3 rounded-xl bg-amber-50 p-4 text-sm text-amber-900"
      >
        Совпадений по словам темы в текущей ленте нет. Ниже показаны все
        доступные тренды страны — попробуйте также другую формулировку темы.
      </p>
      <div
        v-for="group in [
          { label: 'Совпадения по теме', rows: publicFeed.matches },
          { label: 'Другие тренды страны', rows: publicFeed.other },
        ]"
        :key="group.label"
        class="mt-4"
      >
        <h3 v-if="group.rows.length" class="font-semibold text-slate-900">
          {{ group.label }}
        </h3>
        <article
          v-for="item in group.rows"
          :key="item.title"
          class="mt-2 rounded-2xl border border-slate-200 bg-white p-4"
        >
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 class="font-semibold text-slate-900">{{ item.title }}</h4>
              <p class="mt-1 text-xs text-slate-500">
                <span v-if="item.traffic"
                  >Оценка Google: {{ item.traffic }} поисков</span
                ><span v-if="item.publishedAt">
                  ·
                  {{ new Date(item.publishedAt).toLocaleString("ru-RU") }}</span
                >
              </p>
            </div>
            <NuxtLink
              :to="{
                path: '/app/posts',
                query: { topic: promptForQuery(item.title) },
              }"
              class="inline-flex min-h-10 items-center rounded-lg border border-indigo-300 px-3 text-sm font-semibold text-indigo-700 hover:bg-indigo-50"
              >Написать пост →</NuxtLink
            >
          </div>
          <ul v-if="item.articles.length" class="mt-3 space-y-1">
            <li v-for="article in item.articles" :key="article.url">
              <a
                :href="article.url"
                target="_blank"
                rel="noopener noreferrer"
                class="break-words text-sm text-indigo-700 underline underline-offset-2"
                >{{ article.title
                }}<span v-if="article.source"> · {{ article.source }}</span>
                ↗</a
              >
            </li>
          </ul>
        </article>
      </div>
    </section>
    <section v-if="queryResults.length" aria-labelledby="queries-title">
      <h2 id="queries-title" class="text-lg font-semibold">
        Популярные и растущие запросы
      </h2>
      <p class="mt-1 text-sm text-slate-600">
        Источник: Google Trends. Популярность — относительный индекс 0–100, а
        рост — изменение интереса за период; это не количество поисков. Высокий
        рост возможен при низкой исходной популярности.
      </p>
      <article
        v-for="result in queryResults"
        :key="result.id"
        class="mt-4 rounded-2xl border border-slate-200 bg-white p-5"
      >
        <h3 class="font-semibold">
          {{ result.topic }} · {{ regions[result.region] ?? result.region }} ·
          {{ periods[result.period] ?? result.period }}
        </h3>
        <p class="mt-1 text-xs text-slate-500">
          {{ new Date(result.searchedAt).toLocaleString("ru-RU")
          }}{{ result.cached ? " · сохранённый результат" : "" }}
        </p>
        <div
          v-for="group in [
            { label: 'Растущие запросы', rows: result.rising },
            { label: 'Популярные запросы', rows: result.top },
          ]"
          :key="group.label"
          class="mt-5"
        >
          <h4 class="text-sm font-semibold text-slate-900">
            {{ group.label }}
          </h4>
          <p v-if="!group.rows.length" class="mt-2 text-sm text-slate-500">
            Недостаточно данных по этой теме и периоду. Попробуйте более общую
            тему.
          </p>
          <ul v-else class="mt-2 divide-y divide-slate-100">
            <li
              v-for="row in group.rows"
              :key="row.query"
              class="flex flex-wrap items-center justify-between gap-2 py-2"
            >
              <span class="min-w-0 break-words text-sm text-slate-800"
                >{{ row.query }}
                <span class="text-slate-500"
                  >·
                  {{
                    row.value === "Breakout" ? "резкий рост" : row.value
                  }}</span
                ></span
              ><NuxtLink
                :to="{
                  path: '/app/posts',
                  query: { topic: promptForQuery(row.query) },
                }"
                class="inline-flex min-h-10 items-center rounded-lg border border-indigo-300 px-3 text-sm font-semibold text-indigo-700 hover:bg-indigo-50"
                >Написать пост →</NuxtLink
              >
            </li>
          </ul>
        </div>
      </article>
    </section>
    <section aria-labelledby="trend-results">
      <h2 id="trend-results" class="text-lg font-semibold">
        Результаты поиска
      </h2>
      <p v-if="!results.length && !loading" class="mt-3 text-sm text-slate-600">
        Введите тему и запустите поиск. Здесь сохраняются последние 10
        исследований организации.
      </p>
      <div
        v-for="result in results"
        :key="result.id"
        class="mt-4 rounded-2xl border border-slate-200 bg-white p-5"
      >
        <div class="flex flex-wrap items-baseline justify-between gap-2">
          <h3 class="font-semibold">{{ result.topic }}</h3>
          <span class="text-sm text-slate-500"
            >{{ regions[result.region] ?? result.region }} ·
            {{
              new Date(
                result.searchedAt || result.createdAt || "",
              ).toLocaleString("ru-RU")
            }}</span
          >
        </div>
        <p
          class="mt-4 whitespace-pre-wrap break-words text-sm leading-6 text-slate-800"
        >
          {{ result.text }}
        </p>
        <div class="mt-4 border-t border-slate-100 pt-4">
          <h4 class="text-sm font-semibold">Источники поиска</h4>
          <ul v-if="result.sources.length" class="mt-2 space-y-2">
            <li v-for="source in result.sources" :key="source.url">
              <a
                :href="source.url"
                target="_blank"
                rel="noopener noreferrer"
                class="break-all text-sm text-indigo-700 underline underline-offset-2"
                >{{ source.title }} ↗</a
              >
            </li>
          </ul>
          <p v-else class="mt-2 text-sm text-slate-600">
            Поисковый сервис не вернул ссылки. Проверьте факты перед
            публикацией.
          </p>
        </div>
        <NuxtLink
          :to="{ path: '/app/posts', query: { topic: promptFor(result) } }"
          class="mt-4 inline-flex min-h-11 items-center rounded-xl bg-indigo-600 px-4 font-semibold text-white hover:bg-indigo-500"
          >Создать пост по теме →</NuxtLink
        >
      </div>
    </section>
  </div>
</template>
