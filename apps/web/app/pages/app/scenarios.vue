<script setup lang="ts">
import {
  dangerButtonClass,
  formatDateTime,
  hintClass,
  inputClass,
  isConflict,
  labelClass,
  orgUrl,
  problemFromError,
  primaryButtonClass,
  SCENARIO_TYPE_LABELS,
  secondaryButtonClass,
  type Scenario,
} from "~/utils/api";

definePageMeta({ layout: "dashboard" });

useSeoMeta({
  title: "Сценарии — AI Office",
  robots: "noindex, nofollow",
});

type ScenarioType = Scenario["type"];

interface ScenarioForm {
  name: string;
  type: ScenarioType;
  goal: string;
  instruction: string;
  active: boolean;
}

interface TemplatePreset {
  key: string;
  title: string;
  description: string;
  form: ScenarioForm;
}

const TEMPLATES: readonly TemplatePreset[] = [
  {
    key: "scheduled-content",
    title: "Контент по расписанию",
    description: "Регулярные текстовые материалы по расписанию организации.",
    form: {
      name: "Контент по расписанию",
      type: "scheduled_content",
      goal: "Регулярные публикации по расписанию организации",
      instruction:
        "Проверьте профиль бизнеса и запланируйте текстовый черновик по теме недели. Не публикуйте без активного канала: если канал не подключён, оставьте материал черновиком и сообщите об этом.",
      active: false,
    },
  },
  {
    key: "customer-replies",
    title: "Ответы покупателям",
    description: "Инструкция для диалогов с правилами эскалации человеку.",
    form: {
      name: "Ответы покупателям",
      type: "customer_replies",
      goal: "Отвечать на частые вопросы покупателей в рамках разрешённых тем",
      instruction:
        "Отвечайте только в рамках разрешённых тем и правил эскалации из профиля бизнеса. При вопросах вне правил передавайте диалог человеку. Не обещайте сроки, цены и условия, которых нет в профиле.",
      active: false,
    },
  },
  {
    key: "weekly-report",
    title: "Еженедельный отчёт",
    description: "Сводка фактических статусов за неделю без выдуманных метрик.",
    form: {
      name: "Еженедельный отчёт",
      type: "weekly_report",
      goal: "Сводка фактических статусов операций за неделю",
      instruction:
        "Соберите фактические статусы последних операций и количество активных сценариев, запланированных материалов и подключённых каналов. Не добавляйте метрики, которых нет в кабинете.",
      active: false,
    },
  },
];

function emptyForm(): ScenarioForm {
  return {
    name: "",
    type: "scheduled_content",
    goal: "",
    instruction: "",
    active: false,
  };
}

const scenarios = ref<Scenario[]>([]);
const loading = ref(true);
const loadError = ref("");

const form = reactive<ScenarioForm>(emptyForm());
const editingId = ref<string | null>(null);
const editingVersion = ref<number | undefined>(undefined);
const submitting = ref(false);
const formError = ref("");
const formSuccess = ref("");
const formConflict = ref(false);
const confirmReloadForm = ref(false);

const busyIds = reactive(new Set<string>());
const confirmDeleteId = ref<string | null>(null);
const listError = ref("");

const isEditing = computed(() => editingId.value !== null);

async function load(): Promise<void> {
  loading.value = true;
  loadError.value = "";
  try {
    scenarios.value = await $fetch<Scenario[]>(orgUrl("/scenarios"));
  } catch (error) {
    const problem = problemFromError(error, "Не удалось загрузить сценарии.");
    loadError.value =
      problem.status === 403
        ? "Нет прав для просмотра сценариев. Доступно владельцу и администратору организации."
        : problem.message;
  } finally {
    loading.value = false;
  }
}

onMounted(load);

function resetForm(): void {
  Object.assign(form, emptyForm());
  editingId.value = null;
  editingVersion.value = undefined;
  formConflict.value = false;
  confirmReloadForm.value = false;
}

function applyTemplate(template: TemplatePreset): void {
  Object.assign(form, { ...template.form, active: false });
  editingId.value = null;
  editingVersion.value = undefined;
  formError.value = "";
  formSuccess.value = "";
  formConflict.value = false;
  confirmReloadForm.value = false;
}

function startEdit(scenario: Scenario): void {
  Object.assign(form, {
    name: scenario.name,
    type: scenario.type,
    goal: scenario.goal,
    instruction: scenario.instruction,
    active: scenario.active,
  });
  editingId.value = scenario.id;
  editingVersion.value = scenario.version;
  formError.value = "";
  formSuccess.value = "";
  formConflict.value = false;
  confirmReloadForm.value = false;
  document.getElementById("scenario-name")?.focus();
}

function validate(): string {
  if (form.name.trim().length < 2)
    return "Название сценария — не короче 2 символов.";
  if (!form.instruction.trim()) return "Инструкция обязательна.";
  if (form.instruction.length > 20_000)
    return "Инструкция не должна быть длиннее 20 000 символов.";
  return "";
}

async function submit(): Promise<void> {
  if (submitting.value) return;
  formError.value = "";
  formSuccess.value = "";
  const validationError = validate();
  if (validationError) {
    formError.value = validationError;
    return;
  }
  submitting.value = true;
  formConflict.value = false;
  try {
    if (isEditing.value && editingId.value) {
      const updated = await $fetch<Scenario>(
        `${orgUrl("/scenarios")}/${editingId.value}`,
        {
          method: "PATCH",
          body: { ...form, version: editingVersion.value },
        },
      );
      scenarios.value = scenarios.value.map((item) =>
        item.id === updated.id ? updated : item,
      );
      formSuccess.value = `Сценарий «${updated.name}» обновлён.`;
      resetForm();
    } else {
      const created = await $fetch<Scenario>(orgUrl("/scenarios"), {
        method: "POST",
        body: { ...form },
      });
      scenarios.value = [created, ...scenarios.value];
      formSuccess.value = `Сценарий «${created.name}» создан${created.active ? "" : " (выключен)"} — его можно включить списком ниже.`;
      resetForm();
    }
    confirmDeleteId.value = null;
  } catch (error) {
    if (isConflict(error)) {
      formConflict.value = true;
      formError.value =
        "Сценарий был изменён в другом окне или вкладке. Ваш ввод в форме сохранён и не потерян.";
    } else {
      const problem = problemFromError(error, "Не удалось сохранить сценарий.");
      formError.value =
        problem.status === 403
          ? "Нет прав для изменения сценариев. Доступно владельцу и администратору организации."
          : problem.message;
    }
  } finally {
    submitting.value = false;
  }
}

async function reloadEditingFresh(): Promise<void> {
  if (!editingId.value || loading.value) return;
  loading.value = true;
  try {
    const fresh = await $fetch<Scenario[]>(orgUrl("/scenarios"));
    scenarios.value = fresh;
    const current = fresh.find((item) => item.id === editingId.value);
    if (current) {
      startEdit(current);
      formSuccess.value = "Загружена актуальная версия сценария с сервера.";
    } else {
      resetForm();
      formError.value =
        "Сценарий больше не существует на сервере. Форма очищена.";
    }
  } catch (error) {
    formError.value = problemFromError(
      error,
      "Не удалось загрузить актуальную версию.",
    ).message;
  } finally {
    loading.value = false;
    confirmReloadForm.value = false;
  }
}

async function toggleActive(scenario: Scenario): Promise<void> {
  if (busyIds.has(scenario.id)) return;
  listError.value = "";
  busyIds.add(scenario.id);
  try {
    const updated = await $fetch<Scenario>(
      `${orgUrl("/scenarios")}/${scenario.id}`,
      {
        method: "PATCH",
        body: {
          name: scenario.name,
          type: scenario.type,
          goal: scenario.goal,
          instruction: scenario.instruction,
          active: !scenario.active,
          version: scenario.version,
        },
      },
    );
    scenarios.value = scenarios.value.map((item) =>
      item.id === updated.id ? updated : item,
    );
    if (editingId.value === updated.id) {
      editingVersion.value = updated.version;
      form.active = updated.active;
    }
  } catch (error) {
    if (isConflict(error)) {
      listError.value = `Сценарий «${scenario.name}» был изменён в другом окне. Обновите список перед повторным действием.`;
      await load();
    } else {
      const problem = problemFromError(
        error,
        "Не удалось изменить активность сценария.",
      );
      listError.value =
        problem.status === 403
          ? "Нет прав для изменения сценариев. Доступно владельцу и администратору организации."
          : problem.message;
    }
  } finally {
    busyIds.delete(scenario.id);
  }
}

async function removeScenario(scenario: Scenario): Promise<void> {
  if (busyIds.has(scenario.id)) return;
  listError.value = "";
  busyIds.add(scenario.id);
  try {
    await $fetch(`${orgUrl("/scenarios")}/${scenario.id}`, {
      method: "DELETE",
    });
    scenarios.value = scenarios.value.filter((item) => item.id !== scenario.id);
    confirmDeleteId.value = null;
    if (editingId.value === scenario.id) resetForm();
  } catch (error) {
    confirmDeleteId.value = null;
    const problem = problemFromError(error, "Не удалось удалить сценарий.");
    listError.value =
      problem.status === 403
        ? "Нет прав для удаления сценариев. Доступно владельцу и администратору организации."
        : problem.message;
  } finally {
    busyIds.delete(scenario.id);
  }
}
</script>

<template>
  <div class="space-y-6">
    <AppPageHeader
      title="Сценарии"
      description="Регулярные задачи обычным языком: название, тип, цель и инструкция. Новый сценарий всегда создаётся выключенным."
    />

    <AppAlert
      v-if="loadError"
      tone="error"
      title="Не удалось загрузить сценарии"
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
      v-else-if="loading && !scenarios.length"
      :rows="3"
      label="Загрузка сценариев…"
    />

    <template v-else>
      <section
        aria-labelledby="scenario-templates-title"
        class="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6"
      >
        <h2
          id="scenario-templates-title"
          class="text-lg font-semibold text-slate-950"
        >
          Шаблоны
        </h2>
        <p class="mt-1 leading-6 text-slate-600">
          Шаблон заполняет форму локальной копией — запись создастся только
          после сохранения и будет выключена.
        </p>
        <ul class="mt-4 grid gap-3 sm:grid-cols-3">
          <li
            v-for="template in TEMPLATES"
            :key="template.key"
            class="rounded-xl border border-slate-200 p-4"
          >
            <p class="font-semibold text-slate-900">
              {{ template.title }}
            </p>
            <p class="mt-1 text-sm leading-6 text-slate-600">
              {{ template.description }}
            </p>
            <button
              type="button"
              :class="secondaryButtonClass"
              class="mt-3"
              @click="applyTemplate(template)"
            >
              Использовать как основу
            </button>
          </li>
        </ul>
      </section>

      <section
        aria-labelledby="scenario-form-title"
        class="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6"
      >
        <h2
          id="scenario-form-title"
          class="text-lg font-semibold text-slate-950"
        >
          {{ isEditing ? "Редактирование сценария" : "Новый сценарий" }}
        </h2>

        <AppAlert
          v-if="formConflict"
          tone="warning"
          title="Конфликт версий (409)"
          class="mt-4"
        >
          <p>
            Сценарий был изменён в другом окне или вкладке. Ваш ввод в форме не
            потерян. Загрузите актуальную версию (текущий ввод будет заменён)
            или скопируйте текст полей вручную перед перезагрузкой.
          </p>
          <div class="mt-3 flex flex-wrap gap-2">
            <button
              v-if="!confirmReloadForm"
              type="button"
              :class="secondaryButtonClass"
              @click="confirmReloadForm = true"
            >
              Загрузить новую версию…
            </button>
            <template v-else>
              <button
                type="button"
                :class="primaryButtonClass"
                @click="reloadEditingFresh"
              >
                Заменить мой ввод версией с сервера
              </button>
              <button
                type="button"
                :class="secondaryButtonClass"
                @click="confirmReloadForm = false"
              >
                Отмена
              </button>
            </template>
          </div>
        </AppAlert>
        <AppAlert v-else-if="formError" tone="error" class="mt-4">
          {{ formError }}
        </AppAlert>
        <AppAlert v-if="formSuccess" tone="success" class="mt-4">
          {{ formSuccess }}
        </AppAlert>

        <form class="mt-5 space-y-5" novalidate @submit.prevent="submit">
          <div class="grid gap-5 sm:grid-cols-2">
            <div>
              <label :class="labelClass" for="scenario-name">Название</label>
              <input
                id="scenario-name"
                v-model="form.name"
                :class="inputClass"
                class="mt-1.5"
                type="text"
                required
              />
            </div>
            <div>
              <label :class="labelClass" for="scenario-type">Тип</label>
              <select
                id="scenario-type"
                v-model="form.type"
                :class="inputClass"
                class="mt-1.5"
              >
                <option
                  v-for="(label, value) in SCENARIO_TYPE_LABELS"
                  :key="value"
                  :value="value"
                >
                  {{ label }}
                </option>
              </select>
            </div>
          </div>

          <div>
            <label :class="labelClass" for="scenario-goal">Цель</label>
            <textarea
              id="scenario-goal"
              v-model="form.goal"
              :class="inputClass"
              class="mt-1.5 min-h-20"
              rows="2"
            />
          </div>

          <div>
            <label :class="labelClass" for="scenario-instruction"
              >Инструкция</label
            >
            <textarea
              id="scenario-instruction"
              v-model="form.instruction"
              :class="inputClass"
              class="mt-1.5 min-h-36"
              rows="5"
              required
            />
            <p :class="hintClass">
              Опишите задачу обычными словами: что сделать, какие данные
              использовать и когда передавать ситуацию человеку.
            </p>
          </div>

          <label
            class="flex min-h-11 cursor-pointer items-center gap-3 text-base font-medium text-slate-900"
          >
            <input
              v-model="form.active"
              type="checkbox"
              class="size-5 shrink-0 accent-indigo-600"
            />
            Сценарий активен после сохранения
          </label>
          <p :class="hintClass">
            Новый сценарий по умолчанию выключен: включение — отдельное
            осознанное действие.
          </p>

          <div class="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              :class="primaryButtonClass"
              :disabled="submitting"
              :aria-busy="submitting"
            >
              {{
                submitting
                  ? "Сохраняем…"
                  : isEditing
                    ? "Сохранить изменения"
                    : "Создать сценарий"
              }}
            </button>
            <button
              v-if="isEditing"
              type="button"
              :class="secondaryButtonClass"
              @click="resetForm"
            >
              Отменить редактирование
            </button>
          </div>
        </form>
      </section>

      <AppAlert v-if="listError" tone="error">
        {{ listError }}
      </AppAlert>

      <section aria-labelledby="scenario-list-title">
        <h2
          id="scenario-list-title"
          class="text-lg font-semibold text-slate-950"
        >
          Список сценариев
        </h2>
        <AppEmpty
          v-if="!scenarios.length"
          class="mt-4"
          title="Сценариев пока нет"
          description="Создайте первый сценарий вручную или используйте один из шаблонов выше. Новый сценарий будет выключен до явного включения."
        />
        <ul v-else class="mt-4 space-y-3">
          <li
            v-for="scenario in scenarios"
            :key="scenario.id"
            class="rounded-2xl border border-slate-200 bg-white p-5"
          >
            <div class="flex flex-wrap items-start justify-between gap-3">
              <div class="min-w-0">
                <p class="text-lg font-semibold text-slate-950">
                  {{ scenario.name }}
                </p>
                <p class="mt-0.5 text-sm text-slate-500">
                  {{ SCENARIO_TYPE_LABELS[scenario.type] ?? scenario.type }} ·
                  обновлён {{ formatDateTime(scenario.updatedAt) }}
                </p>
              </div>
              <AppStatusBadge
                :status="scenario.active ? 'active' : 'inactive'"
                kind="generic"
                :label="scenario.active ? 'Активен' : 'Выключен'"
              />
            </div>

            <p v-if="scenario.goal" class="mt-3 leading-6 text-slate-700">
              <strong class="font-semibold">Цель:</strong> {{ scenario.goal }}
            </p>
            <p class="mt-2 leading-7 whitespace-pre-wrap text-slate-700">
              {{ scenario.instruction }}
            </p>

            <div
              class="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4"
            >
              <button
                type="button"
                :class="secondaryButtonClass"
                :disabled="busyIds.has(scenario.id)"
                @click="startEdit(scenario)"
              >
                Редактировать
              </button>
              <button
                type="button"
                :class="secondaryButtonClass"
                :disabled="busyIds.has(scenario.id)"
                @click="toggleActive(scenario)"
              >
                {{
                  busyIds.has(scenario.id)
                    ? "Выполняется…"
                    : scenario.active
                      ? "Выключить"
                      : "Включить"
                }}
              </button>
              <template v-if="confirmDeleteId !== scenario.id">
                <button
                  type="button"
                  :class="dangerButtonClass"
                  :disabled="busyIds.has(scenario.id)"
                  @click="confirmDeleteId = scenario.id"
                >
                  Удалить
                </button>
              </template>
              <template v-else>
                <span class="text-sm font-medium text-red-800" role="alert">
                  Удалить сценарий «{{ scenario.name }}» безвозвратно?
                </span>
                <button
                  type="button"
                  :class="dangerButtonClass"
                  :disabled="busyIds.has(scenario.id)"
                  @click="removeScenario(scenario)"
                >
                  {{
                    busyIds.has(scenario.id)
                      ? "Удаляем…"
                      : "Подтвердить удаление"
                  }}
                </button>
                <button
                  type="button"
                  :class="secondaryButtonClass"
                  @click="confirmDeleteId = null"
                >
                  Отмена
                </button>
              </template>
            </div>
          </li>
        </ul>
      </section>
    </template>
  </div>
</template>
