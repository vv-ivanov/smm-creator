<script setup lang="ts">
interface Props {
  tone?: "error" | "warning" | "success" | "info";
  title?: string;
}

withDefaults(defineProps<Props>(), {
  tone: "info",
  title: undefined,
});

const toneClasses: Record<NonNullable<Props["tone"]>, string> = {
  error: "border-red-200 bg-red-50 text-red-900",
  warning: "border-amber-200 bg-amber-50 text-amber-900",
  success: "border-emerald-200 bg-emerald-50 text-emerald-900",
  info: "border-indigo-200 bg-indigo-50 text-indigo-900",
};
</script>

<template>
  <div
    class="rounded-2xl border px-4 py-3.5 text-sm leading-6 sm:px-5"
    :class="toneClasses[tone]"
    :role="tone === 'error' ? 'alert' : 'status'"
  >
    <p v-if="title" class="font-semibold">
      {{ title }}
    </p>
    <div :class="title ? 'mt-1' : undefined">
      <slot />
    </div>
  </div>
</template>
