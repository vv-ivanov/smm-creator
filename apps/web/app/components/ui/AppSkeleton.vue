<script setup lang="ts">
interface Props {
  rows?: number;
  label?: string;
}

withDefaults(defineProps<Props>(), {
  rows: 3,
  label: "Загрузка…",
});
</script>

<template>
  <div role="status" :aria-label="label" class="space-y-3">
    <div
      v-for="index in rows"
      :key="index"
      class="animate-pulse rounded-2xl border border-slate-200 bg-white px-5 py-4 motion-reduce:animate-none"
      aria-hidden="true"
    >
      <div class="h-4 w-1/3 rounded bg-slate-200" />
      <div class="mt-3 h-4 w-2/3 rounded bg-slate-100" />
      <div class="mt-2 h-4 w-1/2 rounded bg-slate-100" />
    </div>
    <span class="sr-only">{{ label }}</span>
  </div>
</template>
