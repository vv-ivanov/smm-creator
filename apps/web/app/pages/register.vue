<script setup lang="ts">
import { authClient } from "~/utils/auth-client";
import {
  hintClass,
  inputClass,
  labelClass,
  primaryButtonClass,
  secondaryButtonClass,
} from "~/utils/api";

definePageMeta({ layout: "default" });

useSeoMeta({
  title: "Регистрация — AI Office",
  robots: "noindex, nofollow",
});

const MIN_PASSWORD_LENGTH = 15;

const name = ref("");
const email = ref("");
const password = ref("");
const passwordConfirmation = ref("");
const submitting = ref(false);
const errorMessage = ref("");
const registered = ref(false);
const resending = ref(false);
const resent = ref(false);

function validate(): string {
  if (name.value.trim().length < 2)
    return "Укажите имя — не короче 2 символов.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.value.trim()))
    return "Укажите корректный адрес email.";
  if (password.value.length < MIN_PASSWORD_LENGTH)
    return `Пароль должен быть не короче ${MIN_PASSWORD_LENGTH} символов.`;
  if (password.value.length > 128)
    return "Пароль не должен быть длиннее 128 символов.";
  if (password.value !== passwordConfirmation.value)
    return "Пароли не совпадают.";
  return "";
}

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
  const validationError = validate();
  if (validationError) {
    errorMessage.value = validationError;
    return;
  }
  submitting.value = true;
  try {
    const { error } = await authClient.signUp.email({
      name: name.value.trim(),
      email: email.value.trim(),
      password: password.value,
    });
    if (error) {
      if (
        error.code === "USER_ALREADY_EXISTS" ||
        error.code === "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL"
      ) {
        registered.value = true;
        errorMessage.value = "";
        return;
      }
      errorMessage.value =
        error.message || "Не удалось создать аккаунт. Попробуйте ещё раз.";
      return;
    }
    registered.value = true;
  } catch {
    errorMessage.value =
      "Не удалось создать аккаунт. Проверьте соединение и попробуйте ещё раз.";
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
        aria-labelledby="register-title"
        class="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8"
      >
        <template v-if="!registered">
          <h1
            id="register-title"
            class="text-2xl font-bold tracking-tight text-slate-950"
          >
            Создать аккаунт
          </h1>
          <p class="mt-2 leading-6 text-slate-600">
            Ранняя версия AI Office доступна без оплаты: биллинг пока не
            подключён, карта не требуется.
          </p>

          <form class="mt-6 space-y-5" novalidate @submit.prevent="submit">
            <div>
              <label :class="labelClass" for="register-name">Имя</label>
              <input
                id="register-name"
                v-model="name"
                :class="inputClass"
                class="mt-1.5"
                type="text"
                name="name"
                autocomplete="name"
                required
              />
            </div>

            <div>
              <label :class="labelClass" for="register-email">Email</label>
              <input
                id="register-email"
                v-model="email"
                :class="inputClass"
                class="mt-1.5"
                type="email"
                name="email"
                autocomplete="email"
                inputmode="email"
                required
              />
            </div>

            <div>
              <label :class="labelClass" for="register-password">Пароль</label>
              <input
                id="register-password"
                v-model="password"
                :class="inputClass"
                class="mt-1.5"
                type="password"
                name="new-password"
                :autocomplete="'new-password'"
                :minlength="MIN_PASSWORD_LENGTH"
                required
              />
              <p :class="hintClass">
                Не короче {{ MIN_PASSWORD_LENGTH }} символов. После регистрации
                придёт письмо со ссылкой подтверждения email.
              </p>
            </div>

            <div>
              <label :class="labelClass" for="register-password-confirmation"
                >Пароль ещё раз</label
              >
              <input
                id="register-password-confirmation"
                v-model="passwordConfirmation"
                :class="inputClass"
                class="mt-1.5"
                type="password"
                name="password-confirmation"
                autocomplete="new-password"
                :minlength="MIN_PASSWORD_LENGTH"
                required
              />
            </div>

            <AppAlert v-if="errorMessage" tone="error">
              {{ errorMessage }}
            </AppAlert>

            <button
              type="submit"
              :class="primaryButtonClass"
              class="w-full"
              :disabled="submitting"
              :aria-busy="submitting"
            >
              {{ submitting ? "Создаём аккаунт…" : "Создать аккаунт" }}
            </button>
          </form>

          <p class="mt-6 text-center text-sm leading-6 text-slate-600">
            Уже есть аккаунт?
            <NuxtLink
              to="/login"
              class="font-semibold text-indigo-700 underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
            >
              Войти
            </NuxtLink>
          </p>
        </template>

        <template v-else>
          <h1
            id="register-title"
            class="text-2xl font-bold tracking-tight text-slate-950"
          >
            Подтвердите email
          </h1>
          <p class="mt-3 leading-7 text-slate-700">
            Мы отправили письмо со ссылкой подтверждения на
            <strong class="font-semibold text-slate-900">{{
              email.trim() || "ваш адрес"
            }}</strong>. Откройте ссылку из письма, чтобы завершить регистрацию
            и войти в кабинет.
          </p>
          <p class="mt-3 leading-7 text-slate-600">
            Если письма нет, проверьте папку «Спам». Если аккаунт с этим email
            уже существует, подтверждение также могло прийти раньше — попробуйте
            войти после проверки почты.
          </p>

          <div class="mt-6 space-y-3">
            <button
              type="button"
              :class="secondaryButtonClass"
              class="w-full"
              :disabled="resending"
              @click="resendVerification"
            >
              {{ resending ? "Отправляем…" : "Отправить письмо ещё раз" }}
            </button>
            <p
              v-if="resent"
              class="text-sm font-medium text-emerald-800"
              role="status"
            >
              Письмо отправлено повторно.
            </p>
            <NuxtLink to="/login" :class="primaryButtonClass" class="w-full">
              Перейти ко входу
            </NuxtLink>
          </div>
        </template>
      </section>
    </div>
  </main>
</template>
