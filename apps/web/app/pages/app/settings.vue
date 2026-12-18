<script setup lang="ts">
definePageMeta({ layout: "dashboard" });

useSeoMeta({ title: "Настройки — AI Office", robots: "noindex, nofollow" });

const sections = [
  {
    title: "Профиль бизнеса",
    description: "Информация, на которой строятся тексты и ответы.",
    to: "/app/business",
  },
  {
    title: "Подключения",
    description: "Telegram и доступность других площадок.",
    to: "/app/channels",
  },
  {
    title: "Правила и автоматизация",
    description: "Расширенные сценарии и расписание работы.",
    to: "/app/scenarios",
  },
  {
    title: "Документы",
    description: "Материалы и справочная информация о бизнесе.",
    to: "/app/documents",
  },
  {
    title: "История операций",
    description: "Статусы публикаций и действий кабинета.",
    to: "/app/activity",
  },
];
</script>

<template>
  <div class="mx-auto max-w-3xl space-y-6">
    <AppPageHeader
      title="Настройки"
      description="Подключения и подробные параметры кабинета."
    />
    <ServicePanel mode="billing" />
    <ul
      class="divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white"
    >
      <li v-for="section in sections" :key="section.to">
        <NuxtLink
          :to="section.to"
          class="flex min-h-20 items-center justify-between gap-4 px-5 py-4 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-600"
        >
          <span>
            <span class="block font-semibold text-slate-950">{{
              section.title
            }}</span>
            <span class="mt-1 block text-sm text-slate-600">{{
              section.description
            }}</span>
          </span>
          <span class="text-xl text-slate-400" aria-hidden="true">→</span>
        </NuxtLink>
      </li>
    </ul>
  </div>
</template>
