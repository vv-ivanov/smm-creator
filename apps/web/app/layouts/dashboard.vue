<script setup lang="ts">
import { authClient } from "~/utils/auth-client";
import { useAuthSession } from "~/composables/useAuthSession";

const session = useAuthSession();
const route = useRoute();

interface NavItem {
  to: string;
  label: string;
  match: (path: string) => boolean;
}

const navItems: readonly NavItem[] = [
  {
    to: "/app/reviews",
    label: "Отзывы",
    match: (path) => path.startsWith("/app/reviews"),
  },
  {
    to: "/app/posts",
    label: "Соцсети",
    match: (path) => path.startsWith("/app/posts"),
  },
  {
    to: "/app/trends",
    label: "Тренды",
    match: (path) => path.startsWith("/app/trends"),
  },
  {
    to: "/app/settings",
    label: "Настройки",
    match: (path) =>
      path.startsWith("/app/settings") ||
      [
        "/app/business",
        "/app/channels",
        "/app/scenarios",
        "/app/automation",
        "/app/documents",
        "/app/activity",
      ].some((prefix) => path.startsWith(prefix)),
  },
];

const signingOut = ref(false);

async function signOut(): Promise<void> {
  if (signingOut.value) return;
  signingOut.value = true;
  try {
    await authClient.signOut();
  } catch {
    // Сессию очищаем локально в любом случае: серверная cookie могла уже истечь.
  } finally {
    session.value = { user: null, organization: null, organizations: [] };
    await navigateTo("/login");
  }
}

function linkClass(item: NavItem): string {
  const base =
    "flex min-h-11 items-center rounded-xl px-3.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 motion-reduce:transition-none";
  return item.match(route.path)
    ? `${base} bg-indigo-600 text-white shadow-sm hover:bg-indigo-500`
    : `${base} text-slate-700 hover:bg-slate-100 hover:text-slate-950`;
}
</script>

<template>
  <div class="min-h-screen bg-slate-50 text-slate-900">
    <a
      href="#dashboard-content"
      class="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:flex focus:min-h-11 focus:items-center focus:rounded-lg focus:bg-indigo-600 focus:px-4 focus:text-white focus:outline-none focus:ring-2 focus:ring-indigo-300"
    >
      Перейти к содержанию
    </a>

    <aside
      class="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-slate-200 bg-white lg:flex"
    >
      <div class="border-b border-slate-200 px-5 py-5">
        <NuxtLink
          to="/app"
          class="flex min-h-11 items-center gap-2.5 rounded-lg text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
          aria-label="AI Office — обзор кабинета"
        >
          <span
            class="flex size-9 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-sm font-bold text-white"
            aria-hidden="true"
          >
            AI
          </span>
          <span class="text-lg font-semibold tracking-tight">AI Office</span>
        </NuxtLink>
        <p
          v-if="session.organization"
          class="mt-3 truncate text-sm font-medium text-slate-700"
          :title="session.organization.name"
        >
          {{ session.organization.name }}
        </p>
        <p v-else class="mt-3 text-sm text-slate-500">Организация не выбрана</p>
        <p
          v-if="session.user"
          class="truncate text-sm text-slate-500"
          :title="session.user.email"
        >
          {{ session.user.email }}
        </p>
      </div>

      <nav aria-label="Кабинет" class="flex-1 overflow-y-auto px-3 py-4">
        <ul class="space-y-1">
          <li v-for="item in navItems" :key="item.to">
            <NuxtLink
              :to="item.to"
              :class="linkClass(item)"
              :aria-current="item.match(route.path) ? 'page' : undefined"
            >
              {{ item.label }}
            </NuxtLink>
          </li>
        </ul>
      </nav>

      <div class="border-t border-slate-200 px-4 py-4">
        <button
          type="button"
          :disabled="signingOut"
          class="flex min-h-11 w-full items-center justify-center rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-800 transition-colors hover:border-red-300 hover:text-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:text-slate-400 motion-reduce:transition-none"
          @click="signOut"
        >
          {{ signingOut ? "Выход…" : "Выйти" }}
        </button>
      </div>
    </aside>

    <div class="lg:pl-64">
      <header
        class="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur lg:hidden"
      >
        <div class="flex items-center justify-between gap-3 px-4 py-3">
          <NuxtLink
            to="/app"
            class="flex min-h-11 items-center gap-2.5 rounded-lg text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
            aria-label="AI Office — обзор кабинета"
          >
            <span
              class="flex size-9 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-sm font-bold text-white"
              aria-hidden="true"
            >
              AI
            </span>
            <span class="text-base font-semibold tracking-tight"
              >AI Office</span
            >
          </NuxtLink>
          <button
            type="button"
            :disabled="signingOut"
            class="min-h-11 rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 disabled:text-slate-400"
            @click="signOut"
          >
            {{ signingOut ? "Выход…" : "Выйти" }}
          </button>
        </div>
        <p
          v-if="session.organization"
          class="truncate px-4 pb-2 text-sm text-slate-600"
        >
          {{ session.organization.name }}
          <span v-if="session.user" class="text-slate-400"
            >· {{ session.user.email }}</span
          >
        </p>
        <nav aria-label="Кабинет" class="overflow-x-auto px-3 pb-3">
          <ul class="flex gap-1.5">
            <li v-for="item in navItems" :key="item.to" class="shrink-0">
              <NuxtLink
                :to="item.to"
                :class="linkClass(item)"
                :aria-current="item.match(route.path) ? 'page' : undefined"
              >
                {{ item.label }}
              </NuxtLink>
            </li>
          </ul>
        </nav>
      </header>

      <main
        id="dashboard-content"
        tabindex="-1"
        class="mx-auto w-full max-w-5xl px-4 py-6 focus:outline-none sm:px-6 sm:py-8"
      >
        <slot />
      </main>
    </div>
  </div>
</template>
