<script setup lang="ts">
import {
  hintClass,
  inputClass,
  labelClass,
  orgUrl,
  problemFromError,
  primaryButtonClass,
  secondaryButtonClass,
  type Scenario,
} from "~/utils/api";

definePageMeta({ layout: "dashboard" });
useSeoMeta({ title: "Отзывы — AI Office", robots: "noindex, nofollow" });

type Platform = "avito" | "vk";
type ChatMessage = { role: "customer" | "assistant"; content: string };
type TestState = { sessionId: string; messages: ChatMessage[]; used: number };

const MAX_TEST_REPLIES = 4;

const instruction = ref("");
const customerMessage = ref("");
const platform = ref<Platform>("avito");
const scenario = ref<Scenario | null>(null);
const loading = ref(true);
const saving = ref(false);
const testing = ref(false);
const errorMessage = ref("");
const saveMessage = ref("");
const testError = ref("");
const testMeta = ref("");
const sessionId = ref("");
const pendingTurnId = ref("");
const messages = ref<ChatMessage[]>([]);
const usedRepliesCount = ref(0);

const remainingReplies = computed(() =>
  Math.max(0, MAX_TEST_REPLIES - usedRepliesCount.value),
);

function saveTestState(): void {
  if (!import.meta.client || !sessionId.value) return;
  const state: TestState = {
    sessionId: sessionId.value,
    messages: messages.value,
    used: usedRepliesCount.value,
  };
  sessionStorage.setItem("ai-office-review-test", JSON.stringify(state));
}

function restoreTestState(): void {
  const freshId = crypto.randomUUID();
  const raw = sessionStorage.getItem("ai-office-review-test");
  if (!raw) {
    sessionId.value = freshId;
    saveTestState();
    return;
  }
  try {
    const saved = JSON.parse(raw) as Partial<TestState>;
    if (
      typeof saved.sessionId === "string" &&
      Array.isArray(saved.messages) &&
      typeof saved.used === "number"
    ) {
      sessionId.value = saved.sessionId;
      messages.value = saved.messages.filter(
        (item): item is ChatMessage =>
          (item.role === "customer" || item.role === "assistant") &&
          typeof item.content === "string",
      );
      usedRepliesCount.value = Math.min(
        MAX_TEST_REPLIES,
        Math.max(0, saved.used),
      );
      return;
    }
  } catch {
    // Discard malformed state held in this browser tab.
  }
  sessionId.value = freshId;
  saveTestState();
}

async function load(): Promise<void> {
  loading.value = true;
  errorMessage.value = "";
  try {
    const scenarios = await $fetch<Scenario[]>(orgUrl("/scenarios"));
    scenario.value =
      scenarios.find((item) => item.type === "customer_replies") ?? null;
    instruction.value = scenario.value?.instruction ?? "";
  } catch (error) {
    errorMessage.value = problemFromError(
      error,
      "Не удалось загрузить правила ответов.",
    ).message;
  } finally {
    loading.value = false;
  }
}

onMounted(() => {
  restoreTestState();
  void load();
});

async function saveInstruction(): Promise<void> {
  errorMessage.value = "";
  saveMessage.value = "";
  const text = instruction.value.trim();
  if (text.length < 3) {
    errorMessage.value = "Опишите правила ответа минимум тремя символами.";
    return;
  }
  saving.value = true;
  try {
    const payload = {
      name: "Ответы на отзывы",
      type: "customer_replies" as const,
      goal: "Готовить ответы на отзывы покупателей по правилам бизнеса",
      instruction: text,
      active: scenario.value?.active ?? false,
    };
    if (scenario.value) {
      scenario.value = await $fetch<Scenario>(
        `${orgUrl("/scenarios")}/${scenario.value.id}`,
        {
          method: "PATCH",
          body: { ...payload, version: scenario.value.version },
        },
      );
    } else {
      scenario.value = await $fetch<Scenario>(orgUrl("/scenarios"), {
        method: "POST",
        body: payload,
      });
    }
    saveMessage.value = "Правила сохранены.";
  } catch (error) {
    errorMessage.value = problemFromError(
      error,
      "Не удалось сохранить правила.",
    ).message;
  } finally {
    saving.value = false;
  }
}

async function testReply(): Promise<void> {
  testError.value = "";
  testMeta.value = "";
  if (remainingReplies.value === 0) {
    testError.value =
      "В этом тесте использованы все четыре ответа. Начните новый тест, чтобы продолжить.";
    return;
  }
  if (instruction.value.trim().length < 3) {
    testError.value = "Сначала опишите, как отвечать на отзывы.";
    return;
  }
  if (!customerMessage.value.trim()) {
    testError.value = "Добавьте пример отзыва или вопроса покупателя.";
    return;
  }

  testing.value = true;
  try {
    pendingTurnId.value ||= crypto.randomUUID();
    const result = await $fetch<{
      answer: string;
      model: string;
      costUsd: number;
      remaining: number;
      reused: boolean;
    }>(`${orgUrl("/reviews")}/test`, {
      method: "POST",
      body: {
        testSessionId: sessionId.value,
        turnId: pendingTurnId.value,
        platform: platform.value,
        instruction: instruction.value.trim(),
        customerMessage: customerMessage.value.trim(),
        history: messages.value,
      },
    });
    messages.value = [
      ...messages.value,
      { role: "customer", content: customerMessage.value.trim() },
      { role: "assistant", content: result.answer },
    ];
    usedRepliesCount.value = MAX_TEST_REPLIES - result.remaining;
    testMeta.value = `${result.model} · $${result.costUsd.toFixed(6)}${result.reused ? " · восстановлено" : ""}`;
    customerMessage.value = "";
    pendingTurnId.value = "";
    saveTestState();
  } catch (error) {
    testError.value = problemFromError(
      error,
      "Не удалось проверить ответ.",
    ).message;
  } finally {
    testing.value = false;
  }
}

function newTest(): void {
  sessionId.value = crypto.randomUUID();
  pendingTurnId.value = "";
  messages.value = [];
  usedRepliesCount.value = 0;
  customerMessage.value = "";
  testMeta.value = "";
  testError.value = "";
  saveTestState();
}
</script>

<template>
  <div class="mx-auto max-w-4xl space-y-7">
    <AppPageHeader
      title="Отзывы"
      description="Опишите правила ответа и проверьте их на примере покупателя."
    />
    <ServicePanel mode="reviews" />

    <AppAlert
      v-if="errorMessage"
      tone="error"
      title="Не удалось выполнить действие"
    >
      {{ errorMessage }}
      <button
        type="button"
        :class="secondaryButtonClass"
        class="mt-3"
        @click="load"
      >
        Повторить загрузку
      </button>
    </AppAlert>
    <AppAlert v-if="saveMessage" tone="success">{{ saveMessage }}</AppAlert>

    <section
      class="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7"
      aria-labelledby="review-rules-title"
    >
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2
            id="review-rules-title"
            class="text-xl font-semibold text-slate-950"
          >
            Как отвечать покупателям?
          </h2>
          <p class="mt-1 text-sm leading-6 text-slate-600">
            Напишите правила обычными словами. Например, какой тон использовать
            и когда передавать вопрос человеку.
          </p>
        </div>
        <span
          v-if="scenario"
          class="rounded-full bg-emerald-50 px-3 py-1 text-sm font-medium text-emerald-800"
          >Правила сохранены</span
        >
      </div>
      <textarea
        id="review-instruction"
        v-model="instruction"
        :class="inputClass"
        class="mt-5 min-h-36"
        maxlength="4000"
        placeholder="Отвечай тепло и коротко. Благодари за отзыв. Если покупатель недоволен, извинись за впечатление и предложи написать в сообщения продавцу. Не спорь и не обещай скидки или возврат."
        rows="5"
        :disabled="loading || saving || testing"
      />
      <div class="mt-3 flex flex-wrap items-center justify-between gap-3">
        <p :class="hintClass">
          Правила используются при тестировании и сохраняются в сценарии
          ответов.
        </p>
        <button
          type="button"
          :class="secondaryButtonClass"
          :disabled="loading || saving || testing"
          @click="saveInstruction"
        >
          {{ saving ? "Сохраняем…" : "Сохранить правила" }}
        </button>
      </div>
    </section>

    <section
      class="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7"
      aria-labelledby="review-test-title"
    >
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2
            id="review-test-title"
            class="text-xl font-semibold text-slate-950"
          >
            Протестировать
          </h2>
          <p class="mt-1 text-sm leading-6 text-slate-600">
            Добавьте пример отзыва — модель покажет черновик ответа.
          </p>
        </div>
        <span
          class="rounded-full bg-indigo-50 px-3 py-1 text-sm font-medium text-indigo-800"
          >Осталось ответов: {{ remainingReplies }} из
          {{ MAX_TEST_REPLIES }}</span
        >
      </div>

      <AppAlert tone="warning" class="mt-4">
        Это только тестовый чат. Отзывы с площадок не загружаются, ответ
        покупателю не отправляется.
      </AppAlert>

      <div class="mt-5 max-w-sm">
        <label :class="labelClass" for="review-platform"
          >Площадка для примера</label
        >
        <select
          id="review-platform"
          v-model="platform"
          :class="inputClass"
          class="mt-1.5"
          :disabled="testing"
        >
          <option value="avito">Avito</option>
          <option value="vk">ВКонтакте</option>
        </select>
      </div>

      <div
        v-if="messages.length"
        class="mt-5 space-y-3"
        aria-live="polite"
        aria-label="Тестовый диалог"
      >
        <div
          v-for="(message, index) in messages"
          :key="`${index}-${message.role}`"
          class="max-w-[90%] rounded-2xl px-4 py-3"
          :class="
            message.role === 'assistant'
              ? 'ml-auto bg-indigo-50 text-indigo-950'
              : 'bg-slate-100 text-slate-900'
          "
        >
          <p
            class="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500"
          >
            {{
              message.role === "assistant" ? "Черновик ответа" : "Покупатель"
            }}
          </p>
          <p class="whitespace-pre-wrap leading-6">{{ message.content }}</p>
        </div>
        <p v-if="testMeta" class="text-right text-xs text-slate-500">
          {{ testMeta }}
        </p>
      </div>

      <AppAlert v-if="testError" tone="error" class="mt-4">{{
        testError
      }}</AppAlert>
      <form class="mt-5 space-y-4" @submit.prevent="testReply">
        <div>
          <label :class="labelClass" for="customer-message"
            >Отзыв или вопрос покупателя</label
          >
          <textarea
            id="customer-message"
            v-model="customerMessage"
            :class="inputClass"
            class="mt-1.5 min-h-24"
            maxlength="2000"
            placeholder="Например: Кружка красивая, но пришла с небольшим сколом."
            rows="3"
            :disabled="testing || remainingReplies === 0"
          />
        </div>
        <div class="flex flex-wrap gap-3">
          <button
            type="submit"
            :class="primaryButtonClass"
            :disabled="testing || remainingReplies === 0"
          >
            {{ testing ? "Готовим ответ…" : "Протестировать ответ" }}
          </button>
          <button
            v-if="remainingReplies === 0"
            type="button"
            :class="secondaryButtonClass"
            @click="newTest"
          >
            Начать новый тест
          </button>
        </div>
      </form>
    </section>
  </div>
</template>
