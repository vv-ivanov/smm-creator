<script setup lang="ts">
import { ref } from "vue";

interface NavigationLink {
  label: string;
  href: string;
}

const navigationLinks: readonly NavigationLink[] = [
  { label: "Возможности", href: "#features" },
  { label: "Как начать", href: "#how-it-works" },
  { label: "Планируемые тарифы", href: "#pricing" },
  { label: "FAQ", href: "#faq" },
];

const isMenuOpen = ref(false);
const menuButtonRef = ref<HTMLButtonElement | null>(null);

function closeMenu(): void {
  isMenuOpen.value = false;
}

function onHeaderKeydown(event: KeyboardEvent): void {
  if (event.key === "Escape" && isMenuOpen.value) {
    closeMenu();
    menuButtonRef.value?.focus();
  }
}
</script>

<template>
  <header
    class="sticky top-0 z-40 border-b border-slate-200/80 bg-white/85 backdrop-blur"
    @keydown="onHeaderKeydown"
  >
    <div
      class="mx-auto flex w-full max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8"
    >
      <NuxtLink
        to="/"
        class="flex min-h-11 items-center gap-2.5 rounded-lg text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2"
        aria-label="AI Office — на главную"
      >
        <span
          class="flex size-9 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-sm font-bold text-white"
          aria-hidden="true"
        >
          AI
        </span>
        <span class="text-lg font-semibold tracking-tight">AI Office</span>
      </NuxtLink>

      <nav aria-label="Основная навигация" class="hidden lg:block">
        <ul class="flex items-center gap-1">
          <li v-for="link in navigationLinks" :key="link.href">
            <a
              :href="link.href"
              class="flex min-h-11 items-center rounded-lg px-3 text-sm font-medium text-slate-700 transition-colors hover:text-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 motion-reduce:transition-none"
            >
              {{ link.label }}
            </a>
          </li>
        </ul>
      </nav>

      <div class="flex items-center gap-2">
        <NuxtLink
          to="/login"
          class="hidden min-h-11 items-center rounded-lg px-3 text-sm font-semibold text-slate-800 transition-colors hover:text-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 lg:flex motion-reduce:transition-none"
        >
          Войти
        </NuxtLink>
        <NuxtLink
          to="/register"
          class="hidden min-h-11 items-center rounded-lg bg-indigo-600 px-4 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 lg:flex motion-reduce:transition-none"
        >
          Создать аккаунт
        </NuxtLink>

        <button
          ref="menuButtonRef"
          type="button"
          class="flex size-11 items-center justify-center rounded-lg text-slate-800 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 lg:hidden motion-reduce:transition-none"
          :aria-expanded="isMenuOpen"
          aria-controls="landing-mobile-navigation"
          :aria-label="isMenuOpen ? 'Закрыть меню' : 'Открыть меню'"
          @click="isMenuOpen = !isMenuOpen"
        >
          <svg
            v-if="!isMenuOpen"
            class="size-6"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            aria-hidden="true"
            focusable="false"
          >
            <path d="M4 6h16M4 12h16M4 18h16" />
          </svg>
          <svg
            v-else
            class="size-6"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            aria-hidden="true"
            focusable="false"
          >
            <path d="M18 6 6 18M6 6l12 12" />
          </svg>
        </button>
      </div>
    </div>

    <div
      v-if="isMenuOpen"
      id="landing-mobile-navigation"
      class="border-t border-slate-200 bg-white lg:hidden"
    >
      <nav
        aria-label="Мобильная навигация"
        class="mx-auto w-full max-w-7xl px-4 py-3 sm:px-6"
      >
        <ul class="space-y-1">
          <li v-for="link in navigationLinks" :key="link.href">
            <a
              :href="link.href"
              class="flex min-h-11 items-center rounded-lg px-3 text-base font-medium text-slate-800 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2"
              @click="closeMenu"
            >
              {{ link.label }}
            </a>
          </li>
        </ul>
        <div class="mt-3 grid grid-cols-2 gap-2 border-t border-slate-200 pt-4">
          <NuxtLink
            to="/login"
            class="flex min-h-11 items-center justify-center rounded-lg border border-slate-300 px-4 text-sm font-semibold text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2"
            @click="closeMenu"
          >
            Войти
          </NuxtLink>
          <NuxtLink
            to="/register"
            class="flex min-h-11 items-center justify-center rounded-lg bg-indigo-600 px-4 text-sm font-semibold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2"
            @click="closeMenu"
          >
            Создать аккаунт
          </NuxtLink>
        </div>
      </nav>
    </div>
  </header>
</template>
