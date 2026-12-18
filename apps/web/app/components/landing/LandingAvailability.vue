<script setup lang="ts">
interface AvailabilityColumn {
  title: string;
  description: string;
  itemIconPath: string;
  items: readonly string[];
  cardClass: string;
  iconClass: string;
  itemIconClass: string;
}

const columns: readonly AvailabilityColumn[] = [
  {
    title: "Сейчас",
    description: "Доступно в ранней версии и не требует внешних адаптеров.",
    itemIconPath: "m5 13 4 4L19 7",
    items: [
      "Настройки бизнеса и автоматизаций",
      "Сценарии",
      "Текстовые черновики",
      "Расписание",
      "Документы",
      "Реестр каналов",
      "Журнал и лимиты",
    ],
    cardClass: "border-emerald-200 bg-emerald-50/60",
    iconClass: "bg-emerald-600 text-white",
    itemIconClass: "text-emerald-700",
  },
  {
    title: "При активном адаптере",
    description:
      "Выполняется только после подключения и проверки соответствующего адаптера.",
    itemIconPath: "M13 2 3 14h7l-1 8 10-12h-7l1-8z",
    items: [
      "Соответствующая AI-генерация — при подключённом AI-адаптере",
      "Публикация — при активном канале и подтверждении внешней системы",
      "Ответы AI-продавца по документам — после подключения AI и базы знаний",
    ],
    cardClass: "border-indigo-200 bg-indigo-50/60",
    iconClass: "bg-indigo-600 text-white",
    itemIconClass: "text-indigo-700",
  },
  {
    title: "Пока недоступно",
    description: "Эти возможности появятся позже и не имитируются интерфейсом.",
    itemIconPath: "M5 12h14",
    items: [
      "Avito и Instagram",
      "RAG и OCR по документам",
      "Генеративное видео",
      "AI-аватары",
      "Оплата: биллинг и списания",
    ],
    cardClass: "border-slate-300 bg-slate-50",
    iconClass: "bg-slate-600 text-white",
    itemIconClass: "text-slate-500",
  },
];
</script>

<template>
  <section
    id="availability"
    aria-labelledby="availability-title"
    class="bg-white"
  >
    <div class="mx-auto w-full max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
      <LandingSectionHeading
        id="availability-title"
        eyebrow="Доступность функций"
        title="Что уже можно настроить, а что пока недоступно"
        description="Честная граница ранней версии: настройки и планирование доступны сразу, а внешние действия происходят только при активных адаптерах."
      />

      <ul class="mt-12 grid gap-5 md:grid-cols-3">
        <li
          v-for="column in columns"
          :key="column.title"
          class="min-w-0 rounded-3xl border p-6 sm:p-7"
          :class="column.cardClass"
        >
          <div class="flex items-start gap-3">
            <span
              class="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full"
              :class="column.iconClass"
              aria-hidden="true"
            >
              <svg
                class="size-5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
                focusable="false"
              >
                <path :d="column.itemIconPath" />
              </svg>
            </span>
            <div class="min-w-0">
              <h3 class="text-lg font-semibold text-slate-950">
                {{ column.title }}
              </h3>
              <p class="mt-1 text-sm leading-6 text-slate-600">
                {{ column.description }}
              </p>
            </div>
          </div>

          <ul class="mt-5 space-y-2.5 border-t border-slate-900/10 pt-5">
            <li
              v-for="item in column.items"
              :key="item"
              class="flex items-start gap-2.5 text-slate-800"
            >
              <svg
                class="mt-1 size-4 shrink-0"
                :class="column.itemIconClass"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2.5"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
                focusable="false"
              >
                <path :d="column.itemIconPath" />
              </svg>
              <span class="leading-6">{{ item }}</span>
            </li>
          </ul>
        </li>
      </ul>

      <p
        class="mx-auto mt-8 max-w-3xl text-center text-sm leading-6 text-slate-600"
      >
        Для AI-продавца уже настраиваются цели, разрешённые действия и эскалация
        человеку. Без активного адаптера публикация или ответ не считаются
        успешными — интерфейс показывает фактический статус.
      </p>
    </div>
  </section>
</template>
