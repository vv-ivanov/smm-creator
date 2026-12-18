<script setup lang="ts">
import {
  hintClass,
  inputClass,
  isConflict,
  labelClass,
  orgUrl,
  problemFromError,
  primaryButtonClass,
  secondaryButtonClass,
  type BusinessProfile,
} from "~/utils/api";

definePageMeta({ layout: "dashboard" });

useSeoMeta({
  title: "Профиль бизнеса — AI Office",
  robots: "noindex, nofollow",
});

const FALLBACK_TIMEZONES = [
  "Europe/Moscow",
  "Europe/Istanbul",
  "Europe/Berlin",
  "Asia/Almaty",
  "Asia/Tashkent",
  "UTC",
];

function detectTimezones(): string[] {
  try {
    const supported = (
      Intl as unknown as { supportedValuesOf?: (key: string) => string[] }
    ).supportedValuesOf?.("timeZone");
    if (supported?.length) return supported;
  } catch {
    // fallback ниже
  }
  return [...FALLBACK_TIMEZONES];
}

const timezoneOptions = detectTimezones();

const form = reactive({
  businessName: "",
  niche: "",
  description: "",
  website: "",
  language: "ru",
  timezone: "Europe/Moscow",
  targetAudience: "",
  offer: "",
  tone: "",
  goals: "",
  forbiddenTopics: "",
  version: 1,
});

const loading = ref(true);
const saving = ref(false);
const loadError = ref("");
const saveError = ref("");
const savedMessage = ref("");
const conflict = ref(false);
const reloadingFresh = ref(false);
const confirmReload = ref(false);
const copied = ref(false);
const snapshot = ref("");
const companyBrief = ref("");

const isDirty = computed(
  () => snapshot.value !== "" && JSON.stringify(form) !== snapshot.value,
);

function applyProfile(profile: BusinessProfile): void {
  const { companyBrief: brief, ...editable } = profile;
  companyBrief.value = brief ?? "";
  Object.assign(form, editable);
  snapshot.value = JSON.stringify(form);
  conflict.value = false;
  confirmReload.value = false;
}

async function load(): Promise<void> {
  loading.value = true;
  loadError.value = "";
  try {
    const profile = await $fetch<BusinessProfile>(orgUrl("/business"));
    applyProfile(profile);
  } catch (error) {
    const problem = problemFromError(
      error,
      "Не удалось загрузить профиль бизнеса.",
    );
    loadError.value =
      problem.status === 403
        ? "Нет прав для просмотра профиля. Доступно владельцу и администратору организации."
        : problem.message;
  } finally {
    loading.value = false;
  }
}

onMounted(load);

function validate(): string {
  if (form.businessName.trim().length < 2)
    return "Название бизнеса — не короче 2 символов.";
  const website = form.website.trim();
  if (website) {
    try {
      const url = new URL(website);
      if (!["http:", "https:"].includes(url.protocol))
        return "Сайт должен начинаться с http:// или https://.";
    } catch {
      return "Укажите корректный URL сайта или оставьте поле пустым.";
    }
  }
  return "";
}

const timezoneExample = computed(() => {
  try {
    return new Intl.DateTimeFormat("ru-RU", {
      timeZone: form.timezone,
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date());
  } catch {
    return "—";
  }
});

async function save(): Promise<void> {
  if (saving.value) return;
  saveError.value = "";
  savedMessage.value = "";
  const validationError = validate();
  if (validationError) {
    saveError.value = validationError;
    return;
  }
  saving.value = true;
  conflict.value = false;
  try {
    const result = await $fetch<{
      success: true;
      version: number;
      companyBrief: string;
    }>(orgUrl("/business"), {
      method: "PUT",
      body: { ...form },
    });
    form.version = result.version;
    snapshot.value = JSON.stringify(form);
    companyBrief.value = result.companyBrief;
    savedMessage.value =
      "Профиль бизнеса сохранён. Справочник обновлён по указанным фактам.";
  } catch (error) {
    if (isConflict(error)) {
      conflict.value = true;
      saveError.value =
        "Запись была изменена в другом окне или вкладке. Ваш ввод в форме сохранён и не потерян.";
    } else {
      const problem = problemFromError(error, "Не удалось сохранить профиль.");
      saveError.value =
        problem.status === 403
          ? "Нет прав для сохранения профиля. Доступно владельцу и администратору организации."
          : problem.message;
    }
  } finally {
    saving.value = false;
  }
}

async function reloadFresh(): Promise<void> {
  if (reloadingFresh.value) return;
  reloadingFresh.value = true;
  conflict.value = false;
  confirmReload.value = false;
  try {
    const profile = await $fetch<BusinessProfile>(orgUrl("/business"));
    applyProfile(profile);
    savedMessage.value =
      "Загружена актуальная версия с сервера. Изменения из формы заменены серверными данными.";
  } catch (error) {
    conflict.value = true;
    const problem = problemFromError(
      error,
      "Не удалось загрузить актуальную версию.",
    );
    saveError.value = problem.message;
  } finally {
    reloadingFresh.value = false;
  }
}

async function copyChanges(): Promise<void> {
  copied.value = false;
  try {
    await navigator.clipboard.writeText(JSON.stringify(form, null, 2));
    copied.value = true;
  } catch {
    saveError.value =
      "Не удалось скопировать изменения автоматически. Выделите текст в полях формы вручную.";
  }
}
</script>

<template>
  <div class="space-y-6">
    <AppPageHeader
      title="Профиль бизнеса"
      description="Основные данные, аудитория, оффер и тон. Сохранение применяется только внутри вашей организации."
    />

    <AppAlert
      v-if="loadError"
      tone="error"
      title="Не удалось загрузить профиль"
    >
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

    <AppSkeleton
      v-else-if="loading"
      :rows="4"
      label="Загрузка профиля бизнеса…"
    />

    <template v-else>
      <AppAlert v-if="conflict" tone="warning" title="Конфликт версий (409)">
        <p>
          Запись уже была изменена: сервер отклонил сохранение со старой
          версией. Ваш ввод в этой форме не потерян. Можно скопировать свои
          изменения, затем загрузить актуальную версию и внести их заново.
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

      <AppAlert v-if="saveError && !conflict" tone="error">
        {{ saveError }}
      </AppAlert>
      <AppAlert v-if="savedMessage" tone="success">
        {{ savedMessage }}
      </AppAlert>

      <form class="space-y-6" novalidate @submit.prevent="save">
        <section
          aria-labelledby="business-main-title"
          class="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6"
        >
          <h2
            id="business-main-title"
            class="text-lg font-semibold text-slate-950"
          >
            Основные данные
          </h2>
          <div class="mt-5 grid gap-5 sm:grid-cols-2">
            <div>
              <label :class="labelClass" for="business-name"
                >Название бизнеса</label
              >
              <input
                id="business-name"
                v-model="form.businessName"
                :class="inputClass"
                class="mt-1.5"
                type="text"
                required
              />
            </div>
            <div>
              <label :class="labelClass" for="business-niche">Ниша</label>
              <input
                id="business-niche"
                v-model="form.niche"
                :class="inputClass"
                class="mt-1.5"
                type="text"
              />
            </div>
            <div class="sm:col-span-2">
              <label :class="labelClass" for="business-website">Сайт</label>
              <input
                id="business-website"
                v-model="form.website"
                :class="inputClass"
                class="mt-1.5"
                type="url"
                placeholder="https://example.com"
              />
            </div>
            <div class="sm:col-span-2">
              <label :class="labelClass" for="business-description"
                >Описание</label
              >
              <textarea
                id="business-description"
                v-model="form.description"
                :class="inputClass"
                class="mt-1.5 min-h-28"
                rows="4"
              />
            </div>
            <div>
              <label :class="labelClass" for="business-language">Язык</label>
              <select
                id="business-language"
                v-model="form.language"
                :class="inputClass"
                class="mt-1.5"
              >
                <option value="ru">Русский</option>
                <option value="en">English</option>
              </select>
            </div>
            <div>
              <label :class="labelClass" for="business-timezone"
                >Часовой пояс</label
              >
              <select
                id="business-timezone"
                v-model="form.timezone"
                :class="inputClass"
                class="mt-1.5"
              >
                <option
                  v-for="option in timezoneOptions"
                  :key="option"
                  :value="option"
                >
                  {{ option }}
                </option>
              </select>
              <p :class="hintClass">
                Сейчас в этом поясе: {{ timezoneExample }}. Расписание
                автоматизаций считается по этому времени.
              </p>
            </div>
          </div>
        </section>

        <section
          aria-labelledby="business-audience-title"
          class="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6"
        >
          <h2
            id="business-audience-title"
            class="text-lg font-semibold text-slate-950"
          >
            Аудитория, оффер и тон
          </h2>
          <div class="mt-5 space-y-5">
            <div>
              <label :class="labelClass" for="business-audience"
                >Целевая аудитория</label
              >
              <textarea
                id="business-audience"
                v-model="form.targetAudience"
                :class="inputClass"
                class="mt-1.5 min-h-24"
                rows="3"
              />
            </div>
            <div>
              <label :class="labelClass" for="business-offer">Оффер</label>
              <textarea
                id="business-offer"
                v-model="form.offer"
                :class="inputClass"
                class="mt-1.5 min-h-24"
                rows="3"
              />
            </div>
            <div>
              <label :class="labelClass" for="business-tone"
                >Фирменный тон</label
              >
              <textarea
                id="business-tone"
                v-model="form.tone"
                :class="inputClass"
                class="mt-1.5 min-h-20"
                rows="2"
              />
            </div>
          </div>
        </section>

        <section
          aria-labelledby="business-goals-title"
          class="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6"
        >
          <h2
            id="business-goals-title"
            class="text-lg font-semibold text-slate-950"
          >
            Цели и ограничения
          </h2>
          <div class="mt-5 space-y-5">
            <div>
              <label :class="labelClass" for="business-goals">Цели</label>
              <textarea
                id="business-goals"
                v-model="form.goals"
                :class="inputClass"
                class="mt-1.5 min-h-20"
                rows="2"
              />
            </div>
            <div>
              <label :class="labelClass" for="business-forbidden"
                >Запрещённые темы</label
              >
              <textarea
                id="business-forbidden"
                v-model="form.forbiddenTopics"
                :class="inputClass"
                class="mt-1.5 min-h-20"
                rows="2"
              />
              <p :class="hintClass">
                Эти темы учитываются настройками сценариев и AI-продавца после
                подключения соответствующих возможностей.
              </p>
            </div>
          </div>
        </section>

        <div class="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            :class="primaryButtonClass"
            :disabled="saving"
            :aria-busy="saving"
          >
            {{ saving ? "Сохраняем…" : "Сохранить профиль" }}
          </button>
          <p class="text-sm text-slate-500" role="status">
            {{ isDirty ? "Есть несохранённые изменения" : "Изменений нет" }} ·
            версия {{ form.version }}
          </p>
        </div>
      </form>
      <section
        v-if="companyBrief"
        class="mt-6 rounded-2xl border border-slate-200 bg-white p-5"
      >
        <h2 class="font-semibold">Справочник для генерации текстов</h2>
        <p class="mt-2 text-sm text-slate-600">
          Проверьте факты. После изменения профиля используется обновлённая
          информация.
        </p>
        <p class="mt-3 whitespace-pre-wrap text-sm text-slate-700">
          {{ companyBrief }}
        </p>
      </section>
    </template>
  </div>
</template>
