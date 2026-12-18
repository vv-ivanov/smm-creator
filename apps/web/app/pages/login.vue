<script setup lang="ts">
import { authClient } from "~/utils/auth-client";
import { loadAuthSession } from "~/composables/useAuthSession";
import {
  dangerButtonClass,
  hintClass,
  inputClass,
  labelClass,
  primaryButtonClass,
  safeNext,
} from "~/utils/api";

definePageMeta({ layout: "default" });

useSeoMeta({
  title: "Вход — AI Office",
  robots: "noindex, nofollow",
});

const route = useRoute();
const email = ref("");
const password = ref("");
const submitting = ref(false);
const errorMessage = ref("");
const needsVerification = ref(false);
const resending = ref(false);
const resent = ref(false);

async function resendVerification(): Promise<void> {
  if (resending.value || !email.value.trim()) return;
  resending.value = true;
  resent.value = false;
  try {
    await authClient.sendVerificationEmail({
      email: email.value.trim(),
      callbackURL: "/login",
    });
    resent.value = true;
  } catch {
    errorMessage.value =
      "Не удалось отправить письмо повторно. Попробуйте позже.";
  } finally {
    resending.value = false;
  }
}

async function submit(): Promise<void> {
  if (submitting.value) return;
  errorMessage.value = "";
  needsVerification.value = false;
  resent.value = false;
  const normalizedEmail = email.value.trim();
  if (!normalizedEmail || !password.value) {
    errorMessage.value = "Укажите email и пароль.";
    return;
  }
  submitting.value = true;
  try {
    const { error } = await authClient.signIn.email({
      email: normalizedEmail,
      password: password.value,
    });
    if (error) {
      if (error.code === "EMAIL_NOT_VERIFIED") {
        needsVerification.value = true;
        errorMessage.value =
          "Email ещё не подтверждён. Проверьте входящие или отправьте письмо повторно.";
      } else if (
        error.code === "INVALID_EMAIL_OR_PASSWORD" ||
        error.status === 401 ||
        error.status === 403
      ) {
        errorMessage.value =
          "Неверный email или пароль. Проверьте данные и попробуйте ещё раз.";
      } else {
        errorMessage.value =
          error.message || "Не удалось войти. Попробуйте ещё раз чуть позже.";
      }
      return;
    }
    await loadAuthSession();
    await navigateTo(safeNext(route.query.next));
  } catch {
    errorMessage.value =
      "Не удалось выполнить вход. Проверьте соединение и попробуйте ещё раз.";
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <main
    class="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10"
  >
    <div class="w-full max-w-md">
      <div class="mb-6 text-center">
        <NuxtLink
          to="/"
          class="inline-flex min-h-11 items-center gap-2.5 rounded-lg text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
          aria-label="AI Office — на главную"
        >
          <span
            class="flex size-9 items-center justify-center rounded-xl bg-indigo-600 text-sm font-bold text-white"
            aria-hidden="true"
            >AI</span
          >
          <span class="text-lg font-semibold tracking-tight">AI Office</span>
        </NuxtLink>
      </div>

      <section
        aria-labelledby="login-title"
        class="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8"
      >
        <h1
          id="login-title"
          class="text-2xl font-bold tracking-tight text-slate-950"
        >
          Вход в кабинет
        </h1>
        <p class="mt-2 leading-6 text-slate-600">
          Войдите, чтобы открыть настройки бизнеса, сценарии и материалы вашей
          организации.
        </p>

        <form class="mt-6 space-y-5" novalidate @submit.prevent="submit">
          <div>
            <label :class="labelClass" for="login-email">Email</label>
            <input
              id="login-email"
              v-model="email"
              :class="inputClass"
              class="mt-1.5"
              type="email"
              name="email"
              autocomplete="username"
              inputmode="email"
              required
            />
          </div>

          <div>
            <label :class="labelClass" for="login-password">Пароль</label>
            <input
              id="login-password"
              v-model="password"
              :class="inputClass"
              class="mt-1.5"
              type="password"
              name="password"
              autocomplete="current-password"
              required
            />
          </div>

          <AppAlert v-if="errorMessage" tone="error">
            {{ errorMessage }}
          </AppAlert>

          <div v-if="needsVerification" class="space-y-3">
            <button
              type="button"
              :class="dangerButtonClass"
              :disabled="resending || !email.trim()"
              @click="resendVerification"
            >
              {{
                resending
                  ? "Отправляем…"
                  : "Отправить письмо подтверждения ещё раз"
              }}
            </button>
            <p
              v-if="resent"
              class="text-sm font-medium text-emerald-800"
              role="status"
            >
              Письмо отправлено. Проверьте папку «Входящие» и «Спам».
            </p>
          </div>

          <button
            type="submit"
            :class="primaryButtonClass"
            class="w-full"
            :disabled="submitting"
            :aria-busy="submitting"
          >
            {{ submitting ? "Выполняется вход…" : "Войти" }}
          </button>
        </form>

        <p class="mt-6 text-center text-sm leading-6 text-slate-600">
          Ещё нет аккаунта?
          <NuxtLink
            to="/register"
            class="font-semibold text-indigo-700 underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
          >
            Создать аккаунт
          </NuxtLink>
        </p>
        <p :class="hintClass" class="text-center">
          После входа вы попадёте в кабинет организации. Если организация ещё не
          создана, откроется настройка профиля.
        </p>
      </section>
    </div>
  </main>
</template>
