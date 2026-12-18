<script setup lang="ts">
interface Props {
  id: string;
  eyebrow?: string;
  title: string;
  description?: string;
  tone?: "light" | "dark";
}

withDefaults(defineProps<Props>(), {
  eyebrow: undefined,
  description: undefined,
  tone: "light",
});
</script>

<template>
  <div class="mx-auto max-w-3xl text-center">
    <p
      v-if="eyebrow"
      class="text-sm font-semibold uppercase tracking-widest"
      :class="tone === 'dark' ? 'text-indigo-300' : 'text-indigo-700'"
    >
      {{ eyebrow }}
    </p>
    <h2
      :id="id"
      class="mt-3 text-3xl font-bold tracking-tight text-balance sm:text-4xl"
      :class="tone === 'dark' ? 'text-white' : 'text-slate-950'"
    >
      {{ title }}
    </h2>
    <p
      v-if="description"
      class="mt-4 text-base leading-7 text-pretty sm:text-lg sm:leading-8"
      :class="tone === 'dark' ? 'text-slate-300' : 'text-slate-600'"
    >
      {{ description }}
    </p>
  </div>
</template>
