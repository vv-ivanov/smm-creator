<script setup lang="ts">
import {
  dangerButtonClass,
  formatDateTime,
  formatSize,
  hintClass,
  inputClass,
  labelClass,
  orgUrl,
  problemFromError,
  primaryButtonClass,
  secondaryButtonClass,
  type DocItem,
} from "~/utils/api";

definePageMeta({ layout: "dashboard" });

useSeoMeta({
  title: "Документы — AI Office",
  robots: "noindex, nofollow",
});

const MAX_SIZE = 10 * 1024 * 1024;
const ALLOWED_EXTENSIONS = ["pdf", "txt", "md"] as const;

const documents = ref<DocItem[]>([]);
const loading = ref(true);
const loadError = ref("");

const fileInput = ref<HTMLInputElement | null>(null);
const selectedFile = ref<File | null>(null);
const uploading = ref(false);
const uploadError = ref("");
const uploadSuccess = ref("");

const busyIds = reactive(new Set<string>());
const confirmDeleteId = ref<string | null>(null);
const listError = ref("");

async function load(): Promise<void> {
  loading.value = true;
  loadError.value = "";
  try {
    documents.value = await $fetch<DocItem[]>(orgUrl("/documents"));
  } catch (error) {
    const problem = problemFromError(error, "Не удалось загрузить документы.");
    loadError.value =
      problem.status === 403
        ? "Нет прав для просмотра документов. Доступно владельцу и администратору организации."
        : problem.message;
  } finally {
    loading.value = false;
  }
}

onMounted(load);

function extensionOf(name: string): string {
  return name.toLowerCase().split(".").pop() ?? "";
}

function validateFile(file: File): string {
  if (file.size === 0) return "Пустой файл загрузить нельзя.";
  if (file.size > MAX_SIZE) return "Файл больше лимита 10 МБ.";
  if (
    !ALLOWED_EXTENSIONS.includes(
      extensionOf(file.name) as (typeof ALLOWED_EXTENSIONS)[number],
    )
  ) {
    return "Разрешены только файлы PDF, TXT и MD.";
  }
  return "";
}

function onFileChange(event: Event): void {
  uploadError.value = "";
  uploadSuccess.value = "";
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0] ?? null;
  selectedFile.value = file;
  if (file) {
    const error = validateFile(file);
    if (error) {
      uploadError.value = error;
      selectedFile.value = null;
      input.value = "";
    }
  }
}

async function upload(): Promise<void> {
  if (uploading.value) return;
  uploadError.value = "";
  uploadSuccess.value = "";
  if (!selectedFile.value) {
    uploadError.value = "Выберите файл PDF, TXT или MD.";
    return;
  }
  const validationError = validateFile(selectedFile.value);
  if (validationError) {
    uploadError.value = validationError;
    return;
  }
  uploading.value = true;
  try {
    const formData = new FormData();
    formData.append("file", selectedFile.value);
    const created = await $fetch<DocItem>(orgUrl("/documents"), {
      method: "POST",
      body: formData,
    });
    documents.value = [created, ...documents.value];
    selectedFile.value = null;
    if (fileInput.value) fileInput.value.value = "";
    uploadSuccess.value = `Документ «${created.originalName}» сохранён. AI пока не использует файлы — ответы по документам появятся после подключения базы знаний.`;
  } catch (error) {
    const problem = problemFromError(error, "Не удалось загрузить документ.");
    uploadError.value =
      problem.status === 403
        ? "Нет прав для загрузки документов. Доступно владельцу и администратору организации."
        : problem.status === 413
          ? "Файл больше лимита 10 МБ."
          : problem.status === 400
            ? "Сервер отклонил файл: проверяются расширение, тип содержимого и сигнатура PDF. Выберите корректный PDF, TXT или MD."
            : problem.message;
  } finally {
    uploading.value = false;
  }
}

async function removeDocument(document: DocItem): Promise<void> {
  if (busyIds.has(document.id)) return;
  listError.value = "";
  busyIds.add(document.id);
  try {
    await $fetch(`${orgUrl("/documents")}/${document.id}`, {
      method: "DELETE",
    });
    documents.value = documents.value.filter((item) => item.id !== document.id);
    confirmDeleteId.value = null;
  } catch (error) {
    confirmDeleteId.value = null;
    const problem = problemFromError(error, "Не удалось удалить документ.");
    listError.value =
      problem.status === 403
        ? "Нет прав для удаления документов. Доступно владельцу и администратору организации."
        : problem.message;
  } finally {
    busyIds.delete(document.id);
  }
}
</script>

<template>
  <div class="space-y-6">
    <AppPageHeader
      title="Документы"
      description="Файлы организации хранятся вне публичной директории и доступны только её участникам с соответствующими правами."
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

    <AppAlert tone="info" title="AI пока не использует файлы">
      Документ можно загрузить и хранить в организации, но сейчас он не
      индексируется и не влияет на ответы AI. Ложного статуса «проиндексирован»
      здесь нет: отображаются только фактические состояния загрузки и хранения.
    </AppAlert>

    <AppAlert
      v-if="loadError"
      tone="error"
      title="Не удалось загрузить документы"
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

    <section
      aria-labelledby="document-upload-title"
      class="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6"
    >
      <h2
        id="document-upload-title"
        class="text-lg font-semibold text-slate-950"
      >
        Загрузить документ
      </h2>
      <p :class="hintClass">
        Разрешены PDF, TXT и MD до 10 МБ. Пустые файлы и файлы с неподходящим
        содержимым сервер отклоняет.
      </p>

      <AppAlert v-if="uploadError" tone="error" class="mt-4">
        {{ uploadError }}
      </AppAlert>
      <AppAlert v-if="uploadSuccess" tone="success" class="mt-4">
        {{ uploadSuccess }}
      </AppAlert>

      <form class="mt-5 space-y-4" novalidate @submit.prevent="upload">
        <div class="max-w-xl">
          <label :class="labelClass" for="document-file">Файл</label>
          <input
            id="document-file"
            ref="fileInput"
            :class="inputClass"
            class="mt-1.5"
            type="file"
            accept=".pdf,.txt,.md,application/pdf,text/plain,text/markdown"
            @change="onFileChange"
          />
          <p
            v-if="selectedFile"
            class="mt-2 text-sm text-slate-600"
            role="status"
          >
            Выбрано: {{ selectedFile.name }} ·
            {{ formatSize(selectedFile.size) }}
          </p>
        </div>
        <button
          type="submit"
          :class="primaryButtonClass"
          :disabled="uploading || !selectedFile"
          :aria-busy="uploading"
        >
          {{ uploading ? "Загружаем…" : "Загрузить документ" }}
        </button>
      </form>
    </section>

    <AppAlert v-if="listError" tone="error">
      {{ listError }}
    </AppAlert>

    <AppSkeleton
      v-if="loading && !documents.length"
      :rows="2"
      label="Загрузка документов…"
    />

    <section v-else aria-labelledby="document-list-title">
      <h2 id="document-list-title" class="text-lg font-semibold text-slate-950">
        Документы организации
      </h2>

      <AppEmpty
        v-if="!documents.length"
        class="mt-4"
        title="Документов пока нет"
        description="Загрузите первый PDF, TXT или MD выше. Файл сохранится в организации, но AI начнёт использовать его только после подключения базы знаний."
      />

      <ul v-else class="mt-4 space-y-3">
        <li
          v-for="document in documents"
          :key="document.id"
          class="rounded-2xl border border-slate-200 bg-white p-5"
        >
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div class="min-w-0">
              <p class="font-semibold break-words text-slate-950">
                {{ document.originalName }}
              </p>
              <p class="mt-0.5 text-sm text-slate-500">
                {{ document.mimeType }} · {{ formatSize(document.sizeBytes) }} ·
                {{ formatDateTime(document.createdAt) }}
              </p>
            </div>
            <AppStatusBadge :status="document.status" kind="document" />
          </div>

          <div class="mt-4 border-t border-slate-100 pt-4">
            <template v-if="confirmDeleteId !== document.id">
              <button
                type="button"
                :class="dangerButtonClass"
                :disabled="busyIds.has(document.id)"
                @click="confirmDeleteId = document.id"
              >
                Удалить
              </button>
            </template>
            <template v-else>
              <span class="mr-3 text-sm font-medium text-red-800" role="alert">
                Удалить документ «{{ document.originalName }}»? Файл будет
                удалён безвозвратно.
              </span>
              <span class="inline-flex flex-wrap gap-2">
                <button
                  type="button"
                  :class="dangerButtonClass"
                  :disabled="busyIds.has(document.id)"
                  @click="removeDocument(document)"
                >
                  {{
                    busyIds.has(document.id)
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
              </span>
            </template>
          </div>
        </li>
      </ul>
    </section>
  </div>
</template>
