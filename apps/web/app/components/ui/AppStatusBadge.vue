<script setup lang="ts">
import { CHANNEL_STATUS_LABELS, POST_STATUS_LABELS } from "~/utils/api";

interface Props {
  status: string;
  kind?: "post" | "channel" | "document" | "generic";
  label?: string;
}

const props = withDefaults(defineProps<Props>(), {
  kind: "generic",
  label: undefined,
});

const styles: Record<string, string> = {
  draft: "bg-slate-100 text-slate-700 ring-slate-300",
  review: "bg-amber-50 text-amber-900 ring-amber-200",
  scheduled: "bg-indigo-50 text-indigo-800 ring-indigo-200",
  publishing: "bg-indigo-50 text-indigo-800 ring-indigo-200",
  published: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  failed: "bg-red-50 text-red-800 ring-red-200",
  error: "bg-red-50 text-red-800 ring-red-200",
  unknown: "bg-amber-50 text-amber-900 ring-amber-200",
  cancelled: "bg-slate-100 text-slate-600 ring-slate-300",
  connected: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  unavailable: "bg-slate-100 text-slate-600 ring-slate-300",
  not_connected: "bg-slate-100 text-slate-700 ring-slate-300",
  checking: "bg-indigo-50 text-indigo-800 ring-indigo-200",
  disabled: "bg-slate-100 text-slate-600 ring-slate-300",
  stored: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  success: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  active: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  inactive: "bg-slate-100 text-slate-600 ring-slate-300",
};

const displayLabel = computed(() => {
  if (props.label) return props.label;
  if (props.kind === "post")
    return POST_STATUS_LABELS[props.status] ?? props.status;
  if (props.kind === "channel")
    return CHANNEL_STATUS_LABELS[props.status] ?? props.status;
  if (props.kind === "document")
    return props.status === "stored" ? "Сохранён" : props.status;
  return props.status;
});
</script>

<template>
  <span
    class="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap ring-1 ring-inset"
    :class="styles[status] ?? 'bg-slate-100 text-slate-700 ring-slate-300'"
  >
    <span
      class="size-1.5 shrink-0 rounded-full bg-current"
      aria-hidden="true"
    />
    {{ displayLabel }}
  </span>
</template>
