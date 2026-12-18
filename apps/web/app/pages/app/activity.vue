<script setup lang="ts">
import {
  formatDateTime,
  orgUrl,
  problemFromError,
  secondaryButtonClass,
  type ActivityEvent,
} from "~/utils/api";

definePageMeta({ layout: "dashboard" });

useSeoMeta({
  title: "Журнал операций — AI Office",
  robots: "noindex, nofollow",
});

const events = ref<ActivityEvent[]>([]);
const loading = ref(true);
const errorMessage = ref("");
const forbidden = ref(false);

async function load(): Promise<void> {
  loading.value = true;
  errorMessage.value = "";
  forbidden.value = false;
  try {
    events.value = await $fetch<ActivityEvent[]>(orgUrl("/activity"));
  } catch (error) {
    const problem = problemFromError(
      error,
      "Не удалось загрузить журнал операций.",
    );
    if (problem.status === 403) {
      forbidden.value = true;
      errorMessage.value =
        "Журнал доступен владельцу и администратору организации. Обратитесь к владельцу, если вам нужен доступ.";
    } else {
      errorMessage.value = problem.message;
    }
  } finally {
    loading.value = false;
  }
}

onMounted(load);
</script>

<template>
  <div class="space-y-6">
    <AppPageHeader
      title="Журнал операций"
      description="Кто и что сделал в организации: действие, объект, время и фактический статус. Секреты и содержимое документов сюда не попадают."
    >
      <button
        type="button"
        :class="secondaryButtonClass"
        :disabled="loading"
        @click="load"
      >
        {{ loading ? "Обновляем…" : "Обновить журнал" }}
      </button>
    </AppPageHeader>

    <AppAlert v-if="errorMessage" :tone="forbidden ? 'warning' : 'error'">
      {{ errorMessage }}
    </AppAlert>

    <AppSkeleton
      v-else-if="loading && !events.length"
      :rows="4"
      label="Загрузка журнала операций…"
    />

    <AppEmpty
      v-else-if="!events.length"
      title="Операций пока не было"
      description="Изменения профиля, автоматизаций, сценариев, материалов, каналов и документов появятся здесь после сохранения."
    />

    <section
      v-else
      aria-labelledby="activity-list-title"
      class="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6"
    >
      <h2 id="activity-list-title" class="sr-only">Последние операции</h2>
      <ul class="divide-y divide-slate-100">
        <li
          v-for="event in events"
          :key="event.id"
          class="flex flex-wrap items-start justify-between gap-3 py-4 first:pt-0 last:pb-0"
        >
          <div class="min-w-0">
            <p class="font-medium text-slate-900">
              {{ event.description }}
            </p>
            <p class="mt-0.5 text-sm break-all text-slate-500">
              {{ event.action }} · {{ event.entityType
              }}<span v-if="event.entityId"> · {{ event.entityId }}</span>
            </p>
            <p class="mt-0.5 text-sm text-slate-500">
              {{ formatDateTime(event.createdAt) }}
              <span v-if="event.requestId">
                · request id: {{ event.requestId }}</span
              >
            </p>
          </div>
          <AppStatusBadge :status="event.status" kind="generic" />
        </li>
      </ul>
    </section>
  </div>
</template>
