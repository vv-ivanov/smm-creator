<template>
  <section aria-labelledby="cta-title" class="bg-white">
    <div class="mx-auto w-full max-w-7xl px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
      <div
        class="relative overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-700 via-indigo-800 to-slate-950 px-6 py-12 text-center shadow-xl sm:px-12 sm:py-16"
      >
        <div class="pointer-events-none absolute inset-0" aria-hidden="true">
          <div
            class="absolute -left-16 -top-16 size-64 rounded-full bg-white/10 blur-3xl"
          />
          <div
            class="absolute -bottom-20 -right-10 size-72 rounded-full bg-violet-400/20 blur-3xl"
          />
        </div>

        <div class="relative mx-auto max-w-2xl">
          <h2
            id="cta-title"
            class="text-3xl font-bold tracking-tight text-balance text-white sm:text-4xl"
          >
            Начните с профиля бизнеса и первого сценария
          </h2>
          <p class="mt-4 leading-7 text-pretty text-indigo-100">
            Создайте организацию, заполните профиль бизнеса и настройте сценарии
            и правила автоматизаций. Внешние публикации и ответы появятся только
            при активных адаптерах.
          </p>

          <div class="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
            <NuxtLink
              to="/register"
              class="flex min-h-12 items-center justify-center rounded-xl bg-white px-6 text-base font-semibold text-indigo-800 shadow-sm transition-colors hover:bg-indigo-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-indigo-800 motion-reduce:transition-none"
            >
              Создать аккаунт
            </NuxtLink>
            <NuxtLink
              to="/login"
              class="flex min-h-12 items-center justify-center rounded-xl border border-white/40 px-6 text-base font-semibold text-white transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-indigo-800 motion-reduce:transition-none"
            >
              Войти
            </NuxtLink>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>
