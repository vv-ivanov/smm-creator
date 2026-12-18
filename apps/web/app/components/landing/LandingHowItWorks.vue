<script setup lang="ts">
interface Step {
  number: string;
  title: string;
  description: string;
}

const steps: readonly Step[] = [
  {
    number: "01",
    title: "Создайте организацию и расскажите о бизнесе",
    description:
      "Заполните профиль компании: нишу, аудиторию, оффер и фирменный тон.",
  },
  {
    number: "02",
    title: "Настройте AI-продавца, контент и сценарии",
    description:
      "Задайте цели, правила эскалации человеку, расписание и шаблоны регулярных задач.",
  },
  {
    number: "03",
    title: "Проверьте реестр каналов и поставьте регулярную задачу",
    description:
      "Доступность каждого адаптера видна в кабинете. Публикация возможна только при активном адаптере канала.",
  },
  {
    number: "04",
    title: "Проверяйте материалы и статусы операций в одном месте",
    description:
      "Согласовывайте черновики и следите за фактическими статусами. Заявки и внешние публикации появятся только при активных адаптерах.",
  },
];
</script>

<template>
  <section
    id="how-it-works"
    aria-labelledby="how-it-works-title"
    class="bg-slate-50"
  >
    <div class="mx-auto w-full max-w-7xl px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
      <LandingSectionHeading
        id="how-it-works-title"
        eyebrow="Как начать"
        title="От регистрации до регулярных задач — четыре шага"
      />

      <ol class="mt-12 grid gap-6 sm:grid-cols-2 lg:mt-16 lg:grid-cols-4">
        <li
          v-for="step in steps"
          :key="step.number"
          class="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-7"
        >
          <p
            class="text-sm font-bold tracking-widest text-indigo-700"
            aria-hidden="true"
          >
            {{ step.number }}
          </p>
          <h3 class="mt-4 text-lg font-semibold leading-7 text-slate-950">
            <span class="sr-only">Шаг {{ step.number }}. </span>{{ step.title }}
          </h3>
          <p class="mt-3 leading-7 text-slate-600">
            {{ step.description }}
          </p>
        </li>
      </ol>

      <div class="mt-10 text-center">
        <NuxtLink
          to="/register"
          class="inline-flex min-h-12 items-center justify-center rounded-xl bg-indigo-600 px-6 text-base font-semibold text-white shadow-sm transition-colors hover:bg-indigo-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 motion-reduce:transition-none"
        >
          Создать организацию
        </NuxtLink>
      </div>
    </div>
  </section>
</template>
