<script setup lang="ts">
import { authClient } from "~/utils/auth-client";
import { loadAuthSession, useAuthSession } from "~/composables/useAuthSession";
import {
  hintClass,
  inputClass,
  labelClass,
  primaryButtonClass,
  problemFromError,
} from "~/utils/api";

definePageMeta({ layout: "default" });

useSeoMeta({
  title: "Настройка организации — AI Office",
  robots: "noindex, nofollow",
});

const session = useAuthSession();

const FALLBACK_TIMEZONES = [
  "Europe/Moscow",
  "Europe/Istanbul",
  "Europe/Berlin",
  "Asia/Almaty",
  "Asia/Tashkent",
  "UTC",
];

function detectTimezones(): { options: string[]; initial: string } {
  let options: string[] = [...FALLBACK_TIMEZONES];
  try {
    const supported = (
      Intl as unknown as { supportedValuesOf?: (key: string) => string[] }
    ).supportedValuesOf?.("timeZone");
    if (supported?.length) options = supported;
  } catch {
    options = [...FALLBACK_TIMEZONES];
  }
  const local = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const initial = options.includes(local)
    ? local
    : options.includes("Europe/Moscow")
      ? "Europe/Moscow"
      : (options[0] ?? "Europe/Moscow");
  return { options, initial };
}

const timezones = detectTimezones();

const organizationName = ref("");
const businessName = ref("");
const niche = ref("");
const description = ref("");
const targetAudience = ref("");
const offer = ref("");
const tone = ref("");
const goals = ref("");
const forbiddenTopics = ref("");
const language = ref("ru");
const timezone = ref(timezones.initial);

const submitting = ref(false);
const errorMessage = ref("");
const warningMessage = ref("");
const createdOrganizationId = ref<string | null>(null);

const alreadyHasOrganization = computed(() =>
  Boolean(session.value.organization),
);

function validate(): string {
  if (organizationName.value.trim().length < 2)
    return "Название организации — не короче 2 символов.";
  if (businessName.value.trim().length < 2)
    return "Название бизнеса — не короче 2 символов.";
  return "";
}

const CYRILLIC_MAP: Record<string, string> = {
  а: "a",
  б: "b",
  в: "v",
  г: "g",
  д: "d",
  е: "e",
  ё: "yo",
  ж: "zh",
  з: "z",
  и: "i",
  й: "y",
  к: "k",
  л: "l",
  м: "m",
  н: "n",
  о: "o",
  п: "p",
  р: "r",
  с: "s",
  т: "t",
  у: "u",
  ф: "f",
  х: "h",
  ц: "ts",
  ч: "ch",
  ш: "sh",
  щ: "shch",
  ъ: "",
  ы: "y",
  ь: "",
  э: "e",
  ю: "yu",
  я: "ya",
};

function slugifyOrganizationName(name: string): string {
  const transliterated = name
    .toLowerCase()
    .split("")
    .map((char) => CYRILLIC_MAP[char] ?? char)
    .join("");
  const base = transliterated
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/g, "");
  const suffix = Math.random().toString(36).slice(2, 8);
  return base ? `${base}-${suffix}` : `org-${suffix}`;
}

async function submit(): Promise<void> {
  if (submitting.value) return;
  errorMessage.value = "";
  warningMessage.value = "";
  const validationError = validate();
  if (validationError) {
    errorMessage.value = validationError;
    return;
  }
  submitting.value = true;
  try {
    if (!createdOrganizationId.value) {
      const { data, error } = await authClient.organization.create({
        name: organizationName.value.trim(),
        slug: slugifyOrganizationName(organizationName.value),
      });
      if (error || !data?.id) {
        errorMessage.value =
          error?.message ||
          "Не удалось создать организацию. Попробуйте другое название.";
        return;
      }
      createdOrganizationId.value = data.id;
    }
    try {
      await $fetch(`/api/orgs/${createdOrganizationId.value}/onboarding`, {
        method: "POST",
        body: {
          organizationName: organizationName.value.trim(),
          businessName: businessName.value.trim(),
          niche: niche.value.trim(),
          description: description.value.trim(),
          targetAudience: targetAudience.value.trim(),
          offer: offer.value.trim(),
          tone: tone.value.trim(),
          goals: goals.value.trim(),
          forbiddenTopics: forbiddenTopics.value.trim(),
          language: language.value,
          timezone: timezone.value,
        },
      });
    } catch (error) {
      const problem = problemFromError(
        error,
        "Организация создана, но профиль не сохранился. Повторите отправку — организация повторно создана не будет.",
      );
      warningMessage.value =
        problem.status === 403
          ? "Организация создана, но у текущего аккаунта нет прав для завершения настройки. Обратитесь к владельцу организации."
          : problem.message;
      return;
    }
    await loadAuthSession();
    await navigateTo("/app");
  } catch {
    errorMessage.value =
      "Не удалось завершить настройку. Проверьте соединение и попробуйте ещё раз.";
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <main
    class="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10"
  >
    <div class="w-full max-w-xl">
      <div class="mb-6 text-center">
        <span class="inline-flex min-h-11 items-center gap-2.5 text-slate-900">
          <span
            class="flex size-9 items-center justify-center rounded-xl bg-indigo-600 text-sm font-bold text-white"
            aria-hidden="true"
            >AI</span
          >
          <span class="text-lg font-semibold tracking-tight">AI Office</span>
        </span>
      </div>

      <section
        aria-labelledby="onboarding-title"
        class="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8"
      >
        <template v-if="alreadyHasOrganization">
          <h1
            id="onboarding-title"
            class="text-2xl font-bold tracking-tight text-slate-950"
          >
            Организация уже создана
          </h1>
          <p class="mt-3 leading-7 text-slate-700">
            У вашего аккаунта уже есть организация
            <strong class="font-semibold text-slate-900">{{
              session.organization?.name
            }}</strong>. Настройка завершена раньше — открывайте кабинет.
          </p>
          <NuxtLink to="/app" :class="primaryButtonClass" class="mt-6 w-full">
            Открыть кабинет
          </NuxtLink>
        </template>

        <template v-else>
          <h1
            id="onboarding-title"
            class="text-2xl font-bold tracking-tight text-slate-950"
          >
            Настройте организацию и бизнес
          </h1>
          <p class="mt-2 leading-7 text-slate-600">
            Сначала создаётся организация, затем сохраняются базовые данные
            бизнеса. Канал и документы можно подключить позже в кабинете.
          </p>

          <form class="mt-6 space-y-5" novalidate @submit.prevent="submit">
            <div>
              <label :class="labelClass" for="onboarding-organization"
                >Название организации</label
              >
              <input
                id="onboarding-organization"
                v-model="organizationName"
                :class="inputClass"
                class="mt-1.5"
                type="text"
                required
              />
              <p :class="hintClass">
                Это рабочее пространство команды. Его видят только участники
                организации.
              </p>
            </div>

            <div>
              <label :class="labelClass" for="onboarding-business"
                >Название бизнеса</label
              >
              <input
                id="onboarding-business"
                v-model="businessName"
                :class="inputClass"
                class="mt-1.5"
                type="text"
                required
              />
            </div>

            <div>
              <label :class="labelClass" for="onboarding-niche"
                >Ниша
                <span class="font-normal text-slate-500"
                  >(необязательно)</span
                ></label
              >
              <input
                id="onboarding-niche"
                v-model="niche"
                :class="inputClass"
                class="mt-1.5"
                type="text"
              />
            </div>

            <div>
              <label :class="labelClass" for="onboarding-description"
                >Описание бизнеса
                <span class="font-normal text-slate-500"
                  >(необязательно)</span
                ></label
              >
              <textarea
                id="onboarding-description"
                v-model="description"
                :class="inputClass"
                class="mt-1.5 min-h-28"
                rows="4"
              />
            </div>

            <p :class="hintClass">
              Эти сведения помогут составить справочник компании для создания
              текстов. Все поля ниже можно заполнить позже.
            </p>
            <div>
              <label :class="labelClass" for="onboarding-audience"
                >Кто ваши клиенты
                <span class="font-normal text-slate-500"
                  >(необязательно)</span
                ></label
              >
              <textarea
                id="onboarding-audience"
                v-model="targetAudience"
                :maxlength="3000"
                :class="inputClass"
                class="mt-1.5"
                rows="2"
              />
            </div>
            <div>
              <label :class="labelClass" for="onboarding-offer"
                >Что вы предлагаете
                <span class="font-normal text-slate-500"
                  >(необязательно)</span
                ></label
              >
              <textarea
                id="onboarding-offer"
                v-model="offer"
                :maxlength="3000"
                :class="inputClass"
                class="mt-1.5"
                rows="2"
              />
            </div>
            <div>
              <label :class="labelClass" for="onboarding-tone"
                >Какой тон общения вам подходит
                <span class="font-normal text-slate-500"
                  >(необязательно)</span
                ></label
              >
              <textarea
                id="onboarding-tone"
                v-model="tone"
                :maxlength="1000"
                :class="inputClass"
                class="mt-1.5"
                rows="2"
              />
            </div>
            <div>
              <label :class="labelClass" for="onboarding-goals"
                >Цели публикаций
                <span class="font-normal text-slate-500"
                  >(необязательно)</span
                ></label
              >
              <textarea
                id="onboarding-goals"
                v-model="goals"
                :maxlength="3000"
                :class="inputClass"
                class="mt-1.5"
                rows="2"
              />
            </div>
            <div>
              <label :class="labelClass" for="onboarding-forbidden"
                >Каких тем следует избегать
                <span class="font-normal text-slate-500"
                  >(необязательно)</span
                ></label
              >
              <textarea
                id="onboarding-forbidden"
                v-model="forbiddenTopics"
                :maxlength="3000"
                :class="inputClass"
                class="mt-1.5"
                rows="2"
              />
            </div>
            <div class="grid gap-5 sm:grid-cols-2">
              <div>
                <label :class="labelClass" for="onboarding-language"
                  >Язык</label
                >
                <select
                  id="onboarding-language"
                  v-model="language"
                  :class="inputClass"
                  class="mt-1.5"
                >
                  <option value="ru">Русский</option>
                  <option value="en">English</option>
                </select>
              </div>
              <div>
                <label :class="labelClass" for="onboarding-timezone"
                  >Часовой пояс</label
                >
                <select
                  id="onboarding-timezone"
                  v-model="timezone"
                  :class="inputClass"
                  class="mt-1.5"
                >
                  <option
                    v-for="option in timezones.options"
                    :key="option"
                    :value="option"
                  >
                    {{ option }}
                  </option>
                </select>
              </div>
            </div>

            <AppAlert
              v-if="warningMessage"
              tone="warning"
              title="Организация создана, настройка не сохранена"
            >
              {{ warningMessage }}
            </AppAlert>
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
              {{
                submitting
                  ? "Сохраняем…"
                  : createdOrganizationId
                    ? "Повторить сохранение профиля"
                    : "Создать организацию и продолжить"
              }}
            </button>
          </form>
        </template>
      </section>
    </div>
  </main>
</template>
