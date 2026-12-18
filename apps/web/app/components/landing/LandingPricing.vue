<script setup lang="ts">
interface PricingFeature {
  label: string;
  /** Медиафункции появятся по мере запуска генераций и не входят в доступную сейчас функциональность. */
  planned?: boolean;
}

interface PricingPlan {
  name: string;
  price: string;
  description: string;
  features: readonly PricingFeature[];
}

const plans: readonly PricingPlan[] = [
  {
    name: "Start",
    price: "$199",
    description: "Для малого бизнеса и проверки автоматизации.",
    features: [
      { label: "1 500 AI-ответов" },
      { label: "30 постов с изображениями", planned: true },
      { label: "12 программных роликов", planned: true },
      { label: "2 видео с AI-аватаром", planned: true },
      { label: "2 Seedance-видео", planned: true },
      { label: "3 канала" },
    ],
  },
  {
    name: "Business",
    price: "$399",
    description: "Для регулярного ведения продаж и соцсетей.",
    features: [
      { label: "3 500 AI-ответов" },
      { label: "40 постов с изображениями", planned: true },
      { label: "20 программных роликов", planned: true },
      { label: "4 видео с AI-аватаром", planned: true },
      { label: "5 Seedance-видео", planned: true },
      { label: "5 каналов" },
    ],
  },
  {
    name: "Premium",
    price: "$699",
    description: "Для интенсивного производства контента.",
    features: [
      { label: "6 000 AI-ответов" },
      { label: "80 постов с изображениями", planned: true },
      { label: "40 программных роликов", planned: true },
      { label: "6 видео с AI-аватаром", planned: true },
      { label: "8 Seedance-видео", planned: true },
      { label: "10 каналов" },
    ],
  },
];
</script>

<template>
  <section id="pricing" aria-labelledby="pricing-title" class="bg-white">
    <div class="mx-auto w-full max-w-7xl px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
      <LandingSectionHeading
        id="pricing-title"
        eyebrow="Планируемые тарифы"
        title="Планируемые тарифы"
        description="$199, $399 и $699 в месяц — планируемая комплектация после запуска оплаты. Лимиты ограничивают объём, а не являются обещанием безлимитной генерации."
      />

      <p
        class="mx-auto mt-8 max-w-3xl rounded-2xl bg-amber-50 px-5 py-4 text-center text-sm leading-6 text-amber-900 ring-1 ring-amber-200 ring-inset"
      >
        <strong class="font-semibold">Биллинга и списаний пока нет.</strong>
        Оплата не подключена, карту вводить не нужно. Кнопки ниже ведут только
        на создание аккаунта в ранней версии и не оформляют платный тариф.
      </p>

      <ul class="mt-12 grid items-stretch gap-6 lg:mt-16 lg:grid-cols-3">
        <li
          v-for="plan in plans"
          :key="plan.name"
          class="flex min-w-0 flex-col rounded-3xl border border-slate-200 bg-white p-7 shadow-sm sm:p-8"
        >
          <h3 class="text-lg font-semibold text-slate-950">{{ plan.name }}</h3>
          <p class="mt-2 min-h-12 leading-6 text-slate-600">
            {{ plan.description }}
          </p>

          <p class="mt-5">
            <span class="text-4xl font-bold tracking-tight text-slate-950">{{
              plan.price
            }}</span>
            <span class="ml-1 text-slate-600">в месяц</span>
          </p>

          <ul class="mt-7 flex-1 space-y-3 border-t border-slate-100 pt-6">
            <li
              v-for="feature in plan.features"
              :key="feature.label"
              class="flex items-start gap-2.5 text-slate-700"
            >
              <svg
                class="mt-0.5 size-5 shrink-0 text-indigo-700"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
                focusable="false"
              >
                <path d="m5 13 4 4L19 7" />
              </svg>
              <span class="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span>{{ feature.label }}</span>
                <span
                  v-if="feature.planned"
                  class="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold whitespace-nowrap text-slate-700 ring-1 ring-slate-200 ring-inset"
                >
                  по мере запуска
                </span>
              </span>
            </li>
          </ul>

          <NuxtLink
            to="/register"
            class="mt-8 flex min-h-12 items-center justify-center rounded-xl border border-slate-300 px-6 text-center text-base font-semibold text-slate-800 transition-colors hover:border-indigo-300 hover:text-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 motion-reduce:transition-none"
          >
            Создать аккаунт в ранней версии
          </NuxtLink>
        </li>
      </ul>

      <p
        class="mx-auto mt-10 max-w-3xl rounded-2xl bg-slate-50 px-5 py-4 text-center text-sm leading-6 text-slate-600 ring-1 ring-slate-200 ring-inset"
      >
        Отметка «по мере запуска» означает, что медиа и аватары появятся после
        подключения генераций и сейчас не входят в доступную функциональность.
        До запуска оплаты будут определены единицы лимитов, период, правила
        повторных генераций, исчерпания лимита, доплат, отмены, возврата,
        налогов и валюты.
      </p>
    </div>
  </section>
</template>
