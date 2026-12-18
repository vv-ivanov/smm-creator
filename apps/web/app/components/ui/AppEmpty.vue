<script setup lang="ts">
interface Props {
  title: string;
  description?: string;
}

withDefaults(defineProps<Props>(), {
  description: undefined,
});
</script>

<template>
  <div
    class="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-10 text-center"
  >
    <p class="text-base font-semibold text-slate-900">
      {{ title }}
    </p>
    <p
      v-if="description"
      class="mx-auto mt-2 max-w-md leading-6 text-slate-600"
    >
      {{ description }}
    </p>
    <div
      v-if="$slots.default"
      class="mt-5 flex flex-wrap items-center justify-center gap-3"
    >
      <slot />
    </div>
  </div>
</template>
