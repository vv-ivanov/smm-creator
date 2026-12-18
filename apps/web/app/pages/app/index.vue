<script setup lang="ts">
definePageMeta({ layout: "dashboard" });

useSeoMeta({ title: "Кабинет — AI Office", robots: "noindex, nofollow" });
</script>

<template>
  <div class="mx-auto max-w-5xl space-y-8">
    <AppPageHeader
      title="Что делаем сегодня?"
      description="Выберите задачу — AI подготовит ответ или контент, а вы проверите результат."
    />

    <div class="grid gap-5 md:grid-cols-2">
      <NuxtLink
        to="/app/reviews"
        class="group rounded-3xl border border-slate-200 bg-white p-6 shadow-sm transition hover:border-indigo-300 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 sm:p-8"
      >
        <span
          class="flex size-12 items-center justify-center rounded-2xl bg-amber-100 text-2xl"
          aria-hidden="true"
          >💬</span
        >
        <h2 class="mt-5 text-2xl font-semibold tracking-tight text-slate-950">
          Отзывы
        </h2>
        <p class="mt-2 leading-6 text-slate-600">
          Опишите, как отвечать покупателям, и проверьте инструкцию в тестовом
          чате.
        </p>
        <span
          class="mt-6 inline-flex min-h-11 items-center font-semibold text-indigo-700 group-hover:underline"
        >
          Настроить ответы <span class="ml-2" aria-hidden="true">→</span>
        </span>
      </NuxtLink>

      <NuxtLink
        to="/app/posts"
        class="group rounded-3xl border border-slate-200 bg-white p-6 shadow-sm transition hover:border-indigo-300 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 sm:p-8"
      >
        <span
          class="flex size-12 items-center justify-center rounded-2xl bg-indigo-100 text-2xl"
          aria-hidden="true"
          >✍️</span
        >
        <h2 class="mt-5 text-2xl font-semibold tracking-tight text-slate-950">
          Соцсети
        </h2>
        <p class="mt-2 leading-6 text-slate-600">
          Задайте тему, получите текст публикации и подготовьте её к расписанию.
        </p>
        <span
          class="mt-6 inline-flex min-h-11 items-center font-semibold text-indigo-700 group-hover:underline"
        >
          Создать публикацию <span class="ml-2" aria-hidden="true">→</span>
        </span>
      </NuxtLink>
    </div>

    <p class="text-sm text-slate-500">
      Подключения и данные о бизнесе находятся в
      <NuxtLink
        to="/app/settings"
        class="font-medium text-indigo-700 underline underline-offset-2"
        >настройках</NuxtLink
      >.
    </p>
  </div>
</template>
