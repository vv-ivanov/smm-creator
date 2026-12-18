<script setup lang="ts">
const principles: readonly string[] = [
  "Вы управляете задачами человеческим языком.",
  "Система показывает фактический статус каждой операции.",
  "Сложные ситуации можно передать человеку.",
  "Дорогие генерации будут ограничены понятными лимитами до подключения.",
  "Данные организаций изолированы.",
];
</script>

<template>
  <section
    id="principles"
    aria-labelledby="principles-title"
    class="bg-slate-950"
  >
    <div class="mx-auto w-full max-w-7xl px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
      <LandingSectionHeading
        id="principles-title"
        eyebrow="Принципы"
        title="Автоматизация, которой можно управлять"
        tone="dark"
      />

      <ul class="mt-12 grid gap-4 sm:grid-cols-2 lg:mt-16 lg:grid-cols-3">
        <li
          v-for="principle in principles"
          :key="principle"
          class="flex items-start gap-3 rounded-2xl border border-white/10 bg-white/5 p-5"
        >
          <span
            class="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-indigo-500/20 text-indigo-300"
            aria-hidden="true"
          >
            <svg
              class="size-4"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2.5"
              stroke-linecap="round"
              stroke-linejoin="round"
              focusable="false"
            >
              <path d="m5 13 4 4L19 7" />
            </svg>
          </span>
          <span class="leading-7 text-slate-200">{{ principle }}</span>
        </li>
      </ul>
    </div>
  </section>
</template>
