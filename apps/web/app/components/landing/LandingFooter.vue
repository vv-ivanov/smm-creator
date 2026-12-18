<script setup lang="ts">
interface FooterLink {
  label: string;
  href: string;
}

const sectionLinks: readonly FooterLink[] = [
  { label: "Возможности", href: "#features" },
  { label: "Как начать", href: "#how-it-works" },
  { label: "Планируемые тарифы", href: "#pricing" },
  { label: "FAQ", href: "#faq" },
];

const currentYear = new Date().getFullYear();
</script>

<template>
  <footer class="border-t border-slate-800 bg-slate-950 text-slate-300">
    <div class="mx-auto w-full max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <div
        class="flex flex-col gap-10 lg:flex-row lg:items-start lg:justify-between"
      >
        <div class="max-w-sm">
          <p class="flex items-center gap-2.5 text-white">
            <span
              class="flex size-9 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-sm font-bold"
              aria-hidden="true"
            >
              AI
            </span>
            <span class="text-lg font-semibold tracking-tight">AI Office</span>
          </p>
          <p class="mt-4 leading-7 text-slate-400">
            Единый центр управления контентом, сценариями и каналами для малого
            бизнеса.
          </p>
        </div>

        <nav aria-label="Навигация в подвале">
          <h2
            class="text-sm font-semibold uppercase tracking-widest text-slate-400"
          >
            Продукт
          </h2>
          <ul class="mt-4 space-y-1">
            <li v-for="link in sectionLinks" :key="link.href">
              <a
                :href="link.href"
                class="flex min-h-11 items-center rounded-lg text-slate-300 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950 motion-reduce:transition-none"
              >
                {{ link.label }}
              </a>
            </li>
          </ul>
        </nav>

        <nav aria-label="Доступ к аккаунту">
          <h2
            class="text-sm font-semibold uppercase tracking-widest text-slate-400"
          >
            Доступ
          </h2>
          <ul class="mt-4 space-y-1">
            <li>
              <NuxtLink
                to="/login"
                class="flex min-h-11 items-center rounded-lg text-slate-300 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950 motion-reduce:transition-none"
              >
                Войти
              </NuxtLink>
            </li>
            <li>
              <NuxtLink
                to="/register"
                class="flex min-h-11 items-center rounded-lg text-slate-300 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950 motion-reduce:transition-none"
              >
                Создать аккаунт
              </NuxtLink>
            </li>
          </ul>
        </nav>
      </div>

      <div
        class="mt-10 flex flex-col gap-2 border-t border-slate-800 pt-6 text-sm text-slate-400 sm:flex-row sm:items-center sm:justify-between"
      >
        <p>© {{ currentYear }} AI Office. Все права защищены.</p>
        <p>
          Юридические страницы и контакты будут добавлены до публичного запуска.
        </p>
      </div>
    </div>
  </footer>
</template>
