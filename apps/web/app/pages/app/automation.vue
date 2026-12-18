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
  type AutomationSettings,
} from "~/utils/api";

definePageMeta({ layout: "dashboard" });

useSeoMeta({
  title: "Автоматизация — AI Office",
  robots: "noindex, nofollow",
});

const DAY_OPTIONS: ReadonlyArray<{ value: number; label: string }> = [
  { value: 1, label: "Пн" },
  { value: 2, label: "Вт" },
  { value: 3, label: "Ср" },
  { value: 4, label: "Чт" },
  { value: 5, label: "Пт" },
  { value: 6, label: "Сб" },
  { value: 0, label: "Вс" },
];

function safeDefaults(): AutomationSettings {
  return {
    sellerEnabled: false,
    sellerMode: "disabled",
    sellerGoal: "",
    leadAction: "",
    escalationRules: "",
    followUpLimit: 0,
    smmEnabled: false,
    smmMode: "approval",
    postsPerWeek: 3,
    scheduleDays: [1, 3, 5],
    scheduleStart: "09:00",
    scheduleEnd: "18:00",
    contentTopics: "",
    videoEnabled: false,
    videoLimit: 0,
    version: 1,
  };
}

const form = reactive<AutomationSettings>(safeDefaults());

const loading = ref(true);
const saving = ref(false);
const loadError = ref("");
const saveError = ref("");
const savedMessage = ref("");
const conflict = ref(false);
const reloadingFresh = ref(false);
const confirmReload = ref(false);
const copied = ref(false);
const confirmDangerous = ref(false);
const snapshot = ref("");

const isDirty = computed(
  () => snapshot.value !== "" && JSON.stringify(form) !== snapshot.value,
);

const dangerousEnable = computed(
  () => form.sellerMode === "safe_auto" || form.smmMode === "auto",
);

function applySettings(settings: AutomationSettings): void {
  Object.assign(form, { ...safeDefaults(), ...settings });
  snapshot.value = JSON.stringify(form);
  conflict.value = false;
  confirmReload.value = false;
  confirmDangerous.value = false;
}

async function load(): Promise<void> {
  loading.value = true;
  loadError.value = "";
  try {
    const settings = await $fetch<AutomationSettings>(orgUrl("/automation"));
    applySettings(settings);
  } catch (error) {
    const problem = problemFromError(
      error,
      "Не удалось загрузить настройки автоматизации.",
    );
    loadError.value =
      problem.status === 403
        ? "Нет прав для просмотра настроек. Доступно владельцу и администратору организации."
        : problem.message;
  } finally {
    loading.value = false;
  }
}

onMounted(load);

function validate(): string {
  if (form.sellerMode === "safe_auto" && !form.escalationRules.trim()) {
    return "Для режима безопасных автоответов обязательны правила эскалации человеку.";
  }
  if (form.scheduleStart >= form.scheduleEnd) {
    return "Время окончания окна должно быть позже времени начала.";
  }
  if (form.smmEnabled && form.scheduleDays.length === 0) {
    return "Выберите хотя бы один день недели для AI-SMM или выключите AI-SMM.";
  }
  if (form.followUpLimit < 0 || form.followUpLimit > 20)
    return "Лимит последующих касаний — от 0 до 20.";
  if (form.postsPerWeek < 1 || form.postsPerWeek > 50)
    return "Публикаций в неделю — от 1 до 50.";
  if (!form.videoEnabled && form.videoLimit !== 0) {
    // Сервер не запрещает лимит при выключенном видео, но UI держит безопасный ноль.
    form.videoLimit = 0;
  }
  if (form.videoLimit < 0) return "Лимит видео не может быть отрицательным.";
  return "";
}

async function saveConfirmed(): Promise<void> {
  if (saving.value) return;
  saveError.value = "";
  savedMessage.value = "";
  const validationError = validate();
  if (validationError) {
    saveError.value = validationError;
    confirmDangerous.value = false;
    return;
  }
  saving.value = true;
  conflict.value = false;
  confirmDangerous.value = false;
  try {
    await $fetch(orgUrl("/automation"), {
      method: "PUT",
      body: { ...form },
    });
    // PUT не возвращает новую версию — перечитываем настройки с сервера.
    const fresh = await $fetch<AutomationSettings>(orgUrl("/automation"));
    applySettings(fresh);
    savedMessage.value = "Настройки автоматизации сохранены.";
  } catch (error) {
    if (isConflict(error)) {
      conflict.value = true;
      saveError.value =
        "Запись была изменена в другом окне или вкладке. Ваш ввод в форме сохранён и не потерян.";
    } else {
      const problem = problemFromError(
        error,
        "Не удалось сохранить настройки автоматизации.",
      );
      saveError.value =
        problem.status === 403
          ? "Нет прав для сохранения настроек. Доступно владельцу и администратору организации."
          : problem.message;
    }
  } finally {
    saving.value = false;
  }
}

function requestSave(): void {
  if (saving.value) return;
  saveError.value = "";
  savedMessage.value = "";
  const validationError = validate();
  if (validationError) {
    saveError.value = validationError;
    return;
  }
  if (dangerousEnable.value) {
    confirmDangerous.value = true;
    return;
  }
  void saveConfirmed();
}

async function reloadFresh(): Promise<void> {
  if (reloadingFresh.value) return;
  reloadingFresh.value = true;
  conflict.value = false;
  confirmReload.value = false;
  try {
    const settings = await $fetch<AutomationSettings>(orgUrl("/automation"));
    applySettings(settings);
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

function toggleDay(day: number, checked: boolean): void {
  const days = new Set(form.scheduleDays);
  if (checked) {
    days.add(day);
  } else {
    days.delete(day);
  }
  form.scheduleDays = [...days].sort((a, b) => a - b);
}
</script>

<template>
  <div class="space-y-6">
    <AppPageHeader
      title="Автоматизация"
      description="AI-продавец и AI-SMM настраиваются отдельно. Сохранение настроек само по себе не запускает внешние публикации или ответы: для этого нужен активный адаптер и включённые правила."
    />

    <AppAlert
      v-if="loadError"
      tone="error"
      title="Не удалось загрузить настройки"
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
      label="Загрузка настроек автоматизации…"
    />

    <template v-else>
      <AppAlert v-if="conflict" tone="warning" title="Конфликт версий (409)">
        <p>
          Настройки были изменены в другом окне или вкладке. Ваш ввод сохранён в
          этой форме и не потерян. Можно скопировать свои изменения, затем
          загрузить актуальную версию и внести их заново.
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

      <AppAlert
        v-if="confirmDangerous"
        tone="warning"
        title="Подтвердите включение автоматических действий"
      >
        <p>
          Вы сохраняете режим без ручного подтверждения:
          <strong v-if="form.sellerMode === 'safe_auto'"
            >безопасные автоответы AI-продавца</strong
          >
          <strong
            v-if="form.sellerMode === 'safe_auto' && form.smmMode === 'auto'"
          >
            и
          </strong>
          <strong v-if="form.smmMode === 'auto'">автопубликацию AI-SMM</strong>.
          Действия будут возможны только при активном адаптере канала и по вашим
          правилам эскалации.
        </p>
        <div class="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            :class="primaryButtonClass"
            :disabled="saving"
            @click="saveConfirmed"
          >
            {{ saving ? "Сохраняем…" : "Подтвердить и сохранить" }}
          </button>
          <button
            type="button"
            :class="secondaryButtonClass"
            @click="confirmDangerous = false"
          >
            Отмена
          </button>
        </div>
      </AppAlert>

      <form class="space-y-6" novalidate @submit.prevent="requestSave">
        <section
          aria-labelledby="automation-seller-title"
          class="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6"
        >
          <h2
            id="automation-seller-title"
            class="text-lg font-semibold text-slate-950"
          >
            AI-продавец
          </h2>
          <p class="mt-1 leading-6 text-slate-600">
            По умолчанию выключен. Режим «безопасные автоответы» требует
            заполненных правил эскалации; ответы по документам появятся только
            после подключения AI и базы знаний.
          </p>

          <div class="mt-5 space-y-5">
            <label
              class="flex min-h-11 cursor-pointer items-center gap-3 text-base font-medium text-slate-900"
            >
              <input
                v-model="form.sellerEnabled"
                type="checkbox"
                class="size-5 shrink-0 accent-indigo-600"
              />
              AI-продавец включён
            </label>

            <div>
              <label :class="labelClass" for="seller-mode">Режим ответов</label>
              <select
                id="seller-mode"
                v-model="form.sellerMode"
                :class="inputClass"
                class="mt-1.5"
              >
                <option value="disabled">Отключено</option>
                <option value="drafts">Только черновики ответов</option>
                <option value="safe_auto">
                  Автоматические ответы только на безопасные вопросы
                </option>
              </select>
              <p v-if="form.sellerMode === 'safe_auto'" :class="hintClass">
                Обязательны правила эскалации ниже. Без активного адаптера
                автоматические ответы не отправляются.
              </p>
            </div>

            <div>
              <label :class="labelClass" for="seller-goal">Цель диалога</label>
              <textarea
                id="seller-goal"
                v-model="form.sellerGoal"
                :class="inputClass"
                class="mt-1.5 min-h-20"
                rows="2"
              />
            </div>

            <div>
              <label :class="labelClass" for="seller-lead-action"
                >Действие при получении заявки</label
              >
              <textarea
                id="seller-lead-action"
                v-model="form.leadAction"
                :class="inputClass"
                class="mt-1.5 min-h-20"
                rows="2"
              />
            </div>

            <div>
              <label :class="labelClass" for="seller-escalation"
                >Правила эскалации человеку</label
              >
              <textarea
                id="seller-escalation"
                v-model="form.escalationRules"
                :class="inputClass"
                class="mt-1.5 min-h-24"
                rows="3"
              />
              <p :class="hintClass">
                Опишите, при каких вопросах диалог передаётся человеку.
                Обязательно для режима безопасных автоответов.
              </p>
            </div>

            <div class="max-w-xs">
              <label :class="labelClass" for="seller-followup"
                >Лимит последующих касаний</label
              >
              <input
                id="seller-followup"
                v-model.number="form.followUpLimit"
                :class="inputClass"
                class="mt-1.5"
                type="number"
                min="0"
                max="20"
                step="1"
              />
              <p :class="hintClass">
                По умолчанию 0 — дополнительные касания отключены.
              </p>
            </div>
          </div>
        </section>

        <section
          aria-labelledby="automation-smm-title"
          class="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6"
        >
          <h2
            id="automation-smm-title"
            class="text-lg font-semibold text-slate-950"
          >
            AI-SMM
          </h2>
          <p class="mt-1 leading-6 text-slate-600">
            По умолчанию выключен, режим по умолчанию — согласование.
            Автопубликация возможна только при активном совместимом канале и
            отдельном подтверждении при сохранении.
          </p>

          <div class="mt-5 space-y-5">
            <label
              class="flex min-h-11 cursor-pointer items-center gap-3 text-base font-medium text-slate-900"
            >
              <input
                v-model="form.smmEnabled"
                type="checkbox"
                class="size-5 shrink-0 accent-indigo-600"
              />
              AI-SMM включён
            </label>

            <div>
              <label :class="labelClass" for="smm-mode">Режим публикаций</label>
              <select
                id="smm-mode"
                v-model="form.smmMode"
                :class="inputClass"
                class="mt-1.5"
              >
                <option value="disabled">Отключено</option>
                <option value="approval">Согласование материалов</option>
                <option value="auto">Автопубликация</option>
              </select>
              <p :class="hintClass">
                Часовой пояс берётся из профиля бизнеса. Смена пояса влияет на
                дни и окно ниже.
              </p>
            </div>

            <div class="grid gap-5 sm:grid-cols-3">
              <div>
                <label :class="labelClass" for="smm-per-week"
                  >Публикаций в неделю</label
                >
                <input
                  id="smm-per-week"
                  v-model.number="form.postsPerWeek"
                  :class="inputClass"
                  class="mt-1.5"
                  type="number"
                  min="1"
                  max="50"
                  step="1"
                />
              </div>
              <div>
                <label :class="labelClass" for="smm-start">Окно: начало</label>
                <input
                  id="smm-start"
                  v-model="form.scheduleStart"
                  :class="inputClass"
                  class="mt-1.5"
                  type="time"
                />
              </div>
              <div>
                <label :class="labelClass" for="smm-end">Окно: окончание</label>
                <input
                  id="smm-end"
                  v-model="form.scheduleEnd"
                  :class="inputClass"
                  class="mt-1.5"
                  type="time"
                />
              </div>
            </div>

            <fieldset>
              <legend :class="labelClass">Дни публикаций</legend>
              <div class="mt-2 flex flex-wrap gap-2">
                <label
                  v-for="day in DAY_OPTIONS"
                  :key="day.value"
                  class="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-slate-300 px-3.5 font-medium text-slate-800 has-checked:border-indigo-500 has-checked:bg-indigo-50"
                >
                  <input
                    type="checkbox"
                    class="size-5 accent-indigo-600"
                    :checked="form.scheduleDays.includes(day.value)"
                    @change="
                      toggleDay(
                        day.value,
                        ($event.target as HTMLInputElement).checked,
                      )
                    "
                  />
                  {{ day.label }}
                </label>
              </div>
            </fieldset>

            <div>
              <label :class="labelClass" for="smm-topics">Темы контента</label>
              <textarea
                id="smm-topics"
                v-model="form.contentTopics"
                :class="inputClass"
                class="mt-1.5 min-h-20"
                rows="2"
              />
            </div>

            <div class="border-t border-slate-100 pt-5">
              <label
                class="flex min-h-11 cursor-pointer items-center gap-3 text-base font-medium text-slate-900"
              >
                <input
                  v-model="form.videoEnabled"
                  type="checkbox"
                  class="size-5 shrink-0 accent-indigo-600"
                />
                Генеративное видео разрешено
              </label>
              <p :class="hintClass">
                Сейчас генеративное видео недоступно. При выключенном разрешении
                лимит принудительно равен нулю.
              </p>
              <div class="mt-3 max-w-xs">
                <label :class="labelClass" for="smm-video-limit"
                  >Лимит видео за период</label
                >
                <input
                  id="smm-video-limit"
                  v-model.number="form.videoLimit"
                  :class="inputClass"
                  class="mt-1.5"
                  type="number"
                  min="0"
                  step="1"
                  :disabled="!form.videoEnabled"
                />
              </div>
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
            {{ saving ? "Сохраняем…" : "Сохранить настройки автоматизации" }}
          </button>
          <p class="text-sm text-slate-500" role="status">
            {{ isDirty ? "Есть несохранённые изменения" : "Изменений нет" }} ·
            версия {{ form.version }}
          </p>
        </div>
      </form>
    </template>
  </div>
</template>
