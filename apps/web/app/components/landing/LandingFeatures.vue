<script setup lang="ts">
interface Feature {
  title: string;
  description: string;
  iconPaths: readonly string[];
  accentClass: string;
}

const features: readonly Feature[] = [
  {
    title: "Продажи и поддержка",
    description:
      "Настройте цель диалога, разрешённые действия и правила передачи человеку. Ответы по документам появятся только после подключения AI и базы знаний.",
    iconPaths: [
      "M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z",
    ],
    accentClass: "bg-indigo-50 text-indigo-700",
  },
  {
    title: "Контент под ваш бизнес",
    description:
      "Профиль компании, аудитория, тон и регулярные задания сохраняются в одном месте и используются настройками и сценариями вашей организации.",
    iconPaths: [
      "M12 20h9",
      "M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z",
    ],
    accentClass: "bg-violet-50 text-violet-700",
  },
  {
    title: "Публикации по расписанию",
    description:
      "Создавайте текстовые черновики и расписание заранее. Публикация выполняется только при активном адаптере канала; без него операция не считается успешной и получает честный статус.",
    iconPaths: [
      "M8 2v4",
      "M16 2v4",
      "M3 10h18",
      "M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z",
      "M12 13v3l2 2",
    ],
    accentClass: "bg-emerald-50 text-emerald-700",
  },
  {
    title: "Контроль и прозрачность",
    description:
      "Статусы операций, лимиты, история изменений и фактические ошибки — без скрытых действий и имитации результата.",
    iconPaths: [
      "M12 22s8-3.6 8-10V5l-8-3-8 3v7c0 6.4 8 10 8 10z",
      "m9 12 2 2 4-4",
    ],
    accentClass: "bg-amber-50 text-amber-800",
  },
];
</script>

<template>
  <section id="features" aria-labelledby="features-title" class="bg-white">
    <div class="mx-auto w-full max-w-7xl px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
      <LandingSectionHeading
        id="features-title"
        eyebrow="Возможности"
        title="Что настраивается уже сейчас"
        description="Настройки бизнеса и автоматизаций, сценарии, черновики и расписание — в одном кабинете, с правилами, лимитами и видимыми статусами каждой операции."
      />

      <ul class="mt-12 grid gap-6 sm:grid-cols-2 lg:mt-16">
        <li
          v-for="feature in features"
          :key="feature.title"
          class="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm motion-safe:transition motion-safe:duration-300 motion-safe:hover:-translate-y-1 hover:shadow-lg sm:p-8 motion-reduce:transition-none"
        >
          <div
            class="flex size-12 items-center justify-center rounded-2xl"
            :class="feature.accentClass"
            aria-hidden="true"
          >
            <svg
              class="size-6"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              focusable="false"
            >
              <path v-for="path in feature.iconPaths" :key="path" :d="path" />
            </svg>
          </div>
          <h3 class="mt-5 text-xl font-semibold tracking-tight text-slate-950">
            {{ feature.title }}
          </h3>
          <p class="mt-3 leading-7 text-pretty text-slate-600">
            {{ feature.description }}
          </p>
        </li>
      </ul>
    </div>
  </section>
</template>
