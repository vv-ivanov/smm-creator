<script setup lang="ts">
type PanelRowTone = "indigo" | "emerald" | "amber" | "slate";

interface PanelRow {
  title: string;
  detail: string;
  status: string;
  tone: PanelRowTone;
}

const panelRows: readonly PanelRow[] = [
  {
    title: "Профиль бизнеса",
    detail: "Аудитория, оффер и фирменный тон",
    status: "Заполнено",
    tone: "emerald",
  },
  {
    title: "Сценарий «Контент по расписанию»",
    detail: "Регулярная задача обычным языком",
    status: "Настройка",
    tone: "indigo",
  },
  {
    title: "Черновик поста",
    detail: "Проверка перед публикацией",
    status: "На согласовании",
    tone: "amber",
  },
  {
    title: "Публикация по расписанию",
    detail: "Появляется после подключения канала",
    status: "Канал не подключён",
    tone: "slate",
  },
];

const statusClasses: Record<PanelRowTone, string> = {
  indigo: "bg-indigo-50 text-indigo-700 ring-indigo-200",
  emerald: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  amber: "bg-amber-50 text-amber-800 ring-amber-200",
  slate: "bg-slate-100 text-slate-700 ring-slate-200",
};
</script>

<template>
  <section
    class="relative overflow-hidden bg-gradient-to-b from-indigo-50 via-white to-white"
  >
    <div class="pointer-events-none absolute inset-0" aria-hidden="true">
      <div
        class="absolute -left-24 top-16 size-72 rounded-full bg-indigo-300/30 blur-3xl"
      />
      <div
        class="absolute -right-24 top-40 size-80 rounded-full bg-violet-300/25 blur-3xl"
      />
    </div>

    <div
      class="relative mx-auto grid w-full max-w-7xl items-center gap-12 px-4 py-16 sm:px-6 sm:py-20 lg:grid-cols-2 lg:px-8 lg:py-24"
    >
      <div>
        <p
          class="inline-flex items-center rounded-full bg-white px-3 py-1.5 text-sm font-semibold text-indigo-800 ring-1 ring-indigo-200"
        >
          Ранняя версия AI Office
        </p>
        <h1
          class="mt-6 text-4xl font-bold tracking-tight text-balance text-slate-950 sm:text-5xl lg:text-6xl"
        >
          AI-SMM и AI-продавец — в одном кабинете
        </h1>
        <p class="mt-6 max-w-xl text-lg leading-8 text-pretty text-slate-600">
          Настройка профиля бизнеса, сценариев, текстовых черновиков и
          расписания; каналы, лимиты и фактические статусы. AI-генерация и
          публикации выполняются только при активных адаптерах.
        </p>

        <div class="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
          <NuxtLink
            to="/register"
            class="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-6 text-base font-semibold text-white shadow-sm transition-colors hover:bg-indigo-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 motion-reduce:transition-none"
          >
            Создать аккаунт
            <svg
              class="size-5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
              focusable="false"
            >
              <path d="M5 12h14M13 6l6 6-6 6" />
            </svg>
          </NuxtLink>
          <a
            href="#features"
            class="flex min-h-12 items-center justify-center rounded-xl border border-slate-300 bg-white px-6 text-base font-semibold text-slate-800 transition-colors hover:border-indigo-300 hover:text-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 motion-reduce:transition-none"
          >
            Посмотреть возможности
          </a>
        </div>

        <p class="mt-5 text-sm font-medium leading-6 text-slate-700">
          Ранняя версия. Оплата и генеративные медиа пока не подключены.
        </p>
      </div>

      <div class="relative">
        <div
          class="rounded-3xl border border-slate-200 bg-white p-5 shadow-xl shadow-indigo-600/10 sm:p-6"
        >
          <div
            class="flex items-center justify-between gap-4 border-b border-slate-100 pb-4"
          >
            <p class="font-semibold text-slate-900">Кабинет AI Office</p>
            <div class="flex gap-1.5" aria-hidden="true">
              <span class="size-2.5 rounded-full bg-slate-300" />
              <span class="size-2.5 rounded-full bg-slate-300" />
              <span class="size-2.5 rounded-full bg-slate-300" />
            </div>
          </div>

          <ul class="divide-y divide-slate-100">
            <li
              v-for="row in panelRows"
              :key="row.title"
              class="flex flex-wrap items-start justify-between gap-3 py-4"
            >
              <div>
                <p class="font-medium text-slate-900">{{ row.title }}</p>
                <p class="mt-1 text-sm text-slate-600">{{ row.detail }}</p>
              </div>
              <span
                class="rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset"
                :class="statusClasses[row.tone]"
              >
                {{ row.status }}
              </span>
            </li>
          </ul>

          <p
            class="rounded-xl bg-slate-50 px-4 py-3 text-sm leading-6 text-slate-600"
          >
            <strong class="font-semibold text-slate-800">
              Пример интерфейса, демонстрационные данные.
            </strong>
            Фактические статусы появятся в вашем кабинете после входа;
            неподключённый канал не имитируется.
          </p>
        </div>
      </div>
    </div>
  </section>
</template>
