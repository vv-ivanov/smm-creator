<script setup lang="ts">
import { CHANNEL_TYPE_LABELS } from "~/utils/api";

interface Props {
  type: string;
  label?: string;
  selected?: boolean;
  disabled?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  label: undefined,
  selected: false,
  disabled: false,
});

const displayLabel = computed(
  () => props.label ?? CHANNEL_TYPE_LABELS[props.type] ?? props.type,
);

const paths: Record<string, string> = {
  telegram:
    "M21.9 4.6a1 1 0 0 0-1-1.4L3.6 7.1a1 1 0 0 0-.7 1.2l1.6 4.6a1 1 0 0 0 .8.6l15.4-6.2-5.5 8.9-4.4-3.8a1 1 0 0 1-.9-.1l-2.6 1.5a1 1 0 0 0-1.3-.7l-1-2.8a1 1 0 0 1 .43-1.83l16-6.9Z",
  vk: "M12.7 17.3c5 0 7.3-3.4 7.6-8.2h2.3c-.2 4.9-2.2 7.6-4.4 9.4 2.3 1.6 3.5 4.2 3.9 6.8h-2.4c-.5-2.4-1.7-4.6-3.7-5.8-2 .9-5 1.2-8.1 1.2-3.2 0-6.5-2.8-7.3-6.6H3c.3 2.9 1.6 5.6 4 6.9V9.1C4.2 7.8 2.5 6.6 2.5 6.6c.4-2.8 2.1-4.9 4.2-5.6 0-.2-.1-.4-.1-.6 0-1.3 1.1-2.4 2.4-2.4s2.4 1.1 2.4 2.4c0 .2-.1.4-.1.6 1.9.3 3.3 1.8 3.6 4l2.4-1.1c-.3-1.9-1.6-3.2-3.1-3.9l-2-3.5Z",
  instagram:
    "M12 2.2c3.2 0 3.6 0 4.8.1 3.3.1 4.8 1.7 4.9 4.9.1 1.3.1 1.6.1 4.8s0 3.6-.1 4.8c-.1 3.2-1.7 4.8-4.9 4.9-1.3.1-1.6.1-4.8.1s-3.6 0-4.8-.1c-3.2-.1-4.8-1.7-4.9-4.9C2.2 15.6 2.2 15.2 2.2 12s0-3.6.1-4.8C2.4 4 4 2.4 7.2 2.3 8.4 2.2 8.8 2.2 12 2.2Zm0 3.6a6.2 6.2 0 1 0 0 12.4 6.2 6.2 0 0 0 0-12.4Zm0 10.2a4 4 0 1 1 0-8 4 4 0 0 1 0 8Zm6.4-10.5a1.4 1.4 0 1 0-2.9 0 1.4 1.4 0 0 0 2.9 0Z",
  avito:
    "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm-1.2 5.2a1.3 1.3 0 1 1 0 2.6H9a1.3 1.3 0 1 1 0-2.6h1.8Zm2.4 0a1.3 1.3 0 1 1 0 2.6 1.3 1.3 0 0 1 0-2.6Zm-4 4.9c.2.9 1.4 1.4 2.8 1.4s2.6-.5 2.8-1.4c.1-.5.1-1 .1-1H17c0 3-2.2 5-5 5s-5-2-5-5h2.2c0 0 0 .6 0 1Z",
  facebook:
    "M13.5 21v-7h2.4l.4-3h-2.8V9.1c0-.9.3-1.5 1.6-1.5h1.3V4.9c-.3 0-1.1-.1-2-.1-2 0-3.4 1.2-3.4 3.5V11H8.5v3H11v7h2.5Z",
  tiktok:
    "M16.6 3c.4 2.2 1.9 3.7 4.4 4v3c-1.7 0-3.2-.5-4.4-1.4v6.7a5.9 5.9 0 1 1-5.9-5.9c.3 0 .7 0 1 .1v3.2a2.7 2.7 0 1 0 1.9 2.6V3h3Z",
};
</script>

<template>
  <span
    class="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap ring-1 ring-inset"
    :class="[
      selected
        ? 'bg-indigo-600 text-white ring-indigo-600'
        : disabled
          ? 'bg-slate-100 text-slate-500 ring-slate-200'
          : 'bg-white text-slate-700 ring-slate-300',
    ]"
    :title="displayLabel"
  >
    <svg
      v-if="paths[type]"
      class="size-3.5 shrink-0"
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
    >
      <path :d="paths[type]" />
    </svg>
    <span v-else aria-hidden="true" class="size-1.5 rounded-full bg-current" />
    {{ displayLabel }}
  </span>
</template>
