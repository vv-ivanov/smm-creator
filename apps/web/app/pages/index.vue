<script setup lang="ts">
const runtimeConfig = useRuntimeConfig();
const siteUrl = String(
  runtimeConfig.public.siteUrl || "http://localhost:3000",
).replace(/\/$/, "");
const canonicalUrl = `${siteUrl}/`;

useHead({
  htmlAttrs: {
    lang: "ru",
  },
  link: [{ rel: "canonical", href: canonicalUrl }],
});

useSeoMeta({
  title: "AI Office — настройка AI-SMM и AI-продавца для бизнеса",
  description:
    "Профиль бизнеса, сценарии, текстовые черновики, расписание, каналы и журнал операций в одном кабинете. Узнайте, что уже доступно в ранней версии AI Office.",
  ogTitle: "AI Office — настройка AI-SMM и AI-продавца для бизнеса",
  ogDescription:
    "Профиль бизнеса, сценарии, текстовые черновики, расписание, каналы и журнал операций в одном кабинете. Узнайте, что уже доступно в ранней версии AI Office.",
  ogType: "website",
  ogUrl: canonicalUrl,
  twitterCard: "summary",
});
</script>

<template>
  <div
    class="relative min-h-screen bg-white font-sans text-slate-900 antialiased selection:bg-indigo-100"
  >
    <a
      href="#main-content"
      class="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:flex focus:min-h-11 focus:items-center focus:rounded-lg focus:bg-indigo-600 focus:px-4 focus:text-white focus:outline-none focus:ring-2 focus:ring-indigo-300"
    >
      Перейти к содержанию
    </a>

    <LandingHeader />

    <main id="main-content" tabindex="-1" class="focus:outline-none">
      <LandingHero />
      <LandingAvailability />
      <LandingFeatures />
      <LandingHowItWorks />
      <LandingPricing />
      <LandingPrinciples />
      <LandingFaq />
      <LandingCta />
    </main>

    <LandingFooter />
  </div>
</template>
