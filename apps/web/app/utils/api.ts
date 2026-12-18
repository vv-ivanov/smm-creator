import { useAuthSession } from "~/composables/useAuthSession";

export interface BusinessProfile {
  companyBrief?: string;
  businessName: string;
  niche: string;
  description: string;
  website: string;
  language: string;
  timezone: string;
  targetAudience: string;
  offer: string;
  tone: string;
  goals: string;
  forbiddenTopics: string;
  version: number;
}

export interface AutomationSettings {
  sellerEnabled: boolean;
  sellerMode: "drafts" | "safe_auto" | "disabled";
  sellerGoal: string;
  leadAction: string;
  escalationRules: string;
  followUpLimit: number;
  smmEnabled: boolean;
  smmMode: "approval" | "auto" | "disabled";
  postsPerWeek: number;
  scheduleDays: number[];
  scheduleStart: string;
  scheduleEnd: string;
  contentTopics: string;
  videoEnabled: boolean;
  videoLimit: number;
  version: number;
}

export interface Scenario {
  id: string;
  name: string;
  type: "scheduled_content" | "customer_replies" | "weekly_report";
  goal: string;
  instruction: string;
  active: boolean;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface Channel {
  id: string;
  type:
    | "telegram"
    | "avito"
    | "instagram"
    | "vk"
    | "facebook"
    | "tiktok"
    | "threads";
  title: string;
  externalRef: string | null;
  status: string;
  lastCheckedAt: string | null;
  createdAt: string;
}

export interface PostDelivery {
  id: string;
  channelId: string;
  channelType: string;
  status: string;
  scheduledAt: string | null;
  publishedAt: string | null;
  lastError: string | null;
}

export interface Post {
  id: string;
  body: string;
  status: string;
  origin: string;
  channelId: string | null;
  mediaKind: string | null;
  mediaKinds?: string[];
  mediaPrompt?: string;
  mediaUrl: string | null;
  scheduledAt: string | null;
  publishedAt: string | null;
  externalMessageId: string | null;
  attempts: number;
  lastError: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
  deliveries?: PostDelivery[];
}

export interface DocItem {
  id: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  status: string;
  createdAt: string;
}

export interface ActivityEvent {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  status: string;
  description: string;
  requestId: string | null;
  createdAt: string;
}

export interface Overview {
  organization: { id: string; name: string };
  onboardingCompleted: boolean;
  counts: {
    activeScenarios: number;
    scheduledPosts: number;
    connectedChannels: number;
  };
  usage: Array<{ metric: string; used: number; limit: number }>;
  recentEvents: Array<{
    id: string;
    action: string;
    status: string;
    description: string;
    createdAt: string;
  }>;
}

export const POST_STATUS_LABELS: Record<string, string> = {
  draft: "Черновик",
  review: "На согласовании",
  scheduled: "Запланирован",
  publishing: "Публикуется",
  published: "Опубликован",
  failed: "Ошибка",
  unknown: "Неизвестно — нужна проверка",
  cancelled: "Отменён",
};

export const CHANNEL_STATUS_LABELS: Record<string, string> = {
  unavailable: "Недоступно",
  not_connected: "Не подключён",
  checking: "Проверяется",
  connected: "Подключён",
  error: "Ошибка подключения",
  disabled: "Отключён",
};

export const CHANNEL_TYPE_LABELS: Record<string, string> = {
  telegram: "Telegram",
  avito: "Avito",
  instagram: "Instagram",
  vk: "VK",
  facebook: "Facebook",
  tiktok: "TikTok",
  threads: "Threads",
};

export type PostMediaKind = "text" | "image" | "video";

export const POST_MEDIA_KIND_LABELS: Record<PostMediaKind, string> = {
  text: "Текст",
  image: "Изображение",
  video: "Видео",
};

export const DELIVERY_STATUS_LABELS: Record<string, string> = {
  pending: "В очереди",
  publishing: "Публикуется",
  published: "Опубликован",
  failed: "Ошибка",
  unknown: "Нужна проверка",
  cancelled: "Отменён",
};

/**
 * Mirrors `CHANNEL_CONTENT_CAPABILITIES` from contracts so the composer can
 * disable network buttons the chosen components cannot be sent to. A
 * network stays available when it accepts at least one selected component.
 */
export const CHANNEL_CONTENT_CAPABILITIES: Record<
  string,
  { text: boolean; image: boolean; video: boolean; mediaRequired: boolean }
> = {
  telegram: { text: true, image: false, video: false, mediaRequired: false },
  vk: { text: true, image: true, video: true, mediaRequired: false },
  instagram: { text: false, image: true, video: true, mediaRequired: true },
  facebook: { text: true, image: true, video: true, mediaRequired: false },
  threads: { text: true, image: false, video: false, mediaRequired: false },
  tiktok: { text: false, image: false, video: true, mediaRequired: true },
  avito: { text: false, image: false, video: false, mediaRequired: false },
};

export function channelSupportsMedia(
  channelType: string,
  mediaKind: PostMediaKind,
): boolean {
  const capability = CHANNEL_CONTENT_CAPABILITIES[channelType];
  if (!capability) return false;
  return mediaKind === "text" ? capability.text : capability[mediaKind];
}

export function channelSupportsCombination(
  channelType: string,
  mediaKinds: readonly PostMediaKind[],
): boolean {
  if (mediaKinds.length === 0) return false;
  return mediaKinds.some((kind) => channelSupportsMedia(channelType, kind));
}

export function postMediaKindsOf(post: Post): PostMediaKind[] {
  if (post.mediaKinds && post.mediaKinds.length > 0) {
    return post.mediaKinds.filter((kind) =>
      (["text", "image", "video"] as const).includes(kind as PostMediaKind),
    ) as PostMediaKind[];
  }
  if (post.mediaKind === "image" || post.mediaKind === "video") {
    return ["text", post.mediaKind];
  }
  return ["text"];
}

export function formatCombinationLabel(
  kinds: readonly PostMediaKind[],
): string {
  return kinds.map((kind) => POST_MEDIA_KIND_LABELS[kind]).join(" + ");
}

export function channelRequiresMedia(channelType: string): boolean {
  return Boolean(CHANNEL_CONTENT_CAPABILITIES[channelType]?.mediaRequired);
}

export const PUBLISHABLE_CHANNEL_TYPES = [
  "telegram",
  "vk",
  "instagram",
  "facebook",
  "tiktok",
  "threads",
];

export const SCENARIO_TYPE_LABELS: Record<string, string> = {
  scheduled_content: "Контент по расписанию",
  customer_replies: "Ответы покупателям",
  weekly_report: "Еженедельный отчёт",
};

export const USAGE_METRIC_LABELS: Record<string, string> = {
  ai_replies: "AI-ответы",
  posts: "Посты",
  videos: "Видео",
};

export function orgId(): string {
  const session = useAuthSession();
  return session.value.organization?.id ?? "";
}

export function orgUrl(path: string): string {
  return `/api/orgs/${orgId()}${path}`;
}

export interface ApiProblem {
  status: number | null;
  code: string | null;
  message: string;
  requestId: string | null;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null
    ? (value as Record<string, unknown>)
    : null;
}

export function problemFromError(
  error: unknown,
  fallback = "Не удалось выполнить запрос. Попробуйте ещё раз.",
): ApiProblem {
  const record = asRecord(error);
  const data = asRecord(record?.data);
  const status =
    typeof record?.statusCode === "number"
      ? record.statusCode
      : typeof record?.status === "number"
        ? record.status
        : null;
  const nested = asRecord(data?.data);
  const code =
    typeof data?.code === "string"
      ? data.code
      : typeof nested?.code === "string"
        ? nested.code
        : null;
  const message =
    (typeof data?.statusMessage === "string" && data.statusMessage) ||
    (typeof data?.message === "string" && data.message) ||
    (typeof record?.statusMessage === "string" && record.statusMessage) ||
    (typeof record?.message === "string" && record.message) ||
    fallback;
  let requestId: string | null;
  try {
    const h = (
      record?.response as
        { headers?: { get?: (name: string) => string | null } } | undefined
    )?.headers;
    requestId = h?.get?.("x-request-id") ?? null;
  } catch {
    requestId = null;
  }
  return { status, code, message: String(message), requestId };
}

export function isConflict(error: unknown): boolean {
  return problemFromError(error).status === 409;
}

const dateTimeFormatter = new Intl.DateTimeFormat("ru-RU", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

export function formatDateTime(
  value: string | Date | null | undefined,
): string {
  if (!value) return "—";
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : dateTimeFormatter.format(date);
}

export function formatSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "—";
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024)
    return `${(bytes / 1024).toFixed(1).replace(".", ",")} КБ`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} МБ`;
}

export function safeNext(value: unknown, fallback = "/app"): string {
  if (typeof value !== "string") return fallback;
  const candidate = value.trim();
  if (
    !candidate.startsWith("/") ||
    candidate.startsWith("//") ||
    candidate.includes("\\")
  )
    return fallback;
  if (candidate.startsWith("/login") || candidate.startsWith("/register"))
    return fallback;
  return candidate;
}

export const inputClass =
  "w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200 disabled:bg-slate-100 disabled:text-slate-500";
export const labelClass = "block text-sm font-medium text-slate-800";
export const hintClass = "mt-1.5 text-sm leading-6 text-slate-500";
export const primaryButtonClass =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 text-base font-semibold text-white shadow-sm transition-colors hover:bg-indigo-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-slate-300 motion-reduce:transition-none";
export const secondaryButtonClass =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 transition-colors hover:border-indigo-300 hover:text-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:text-slate-400 motion-reduce:transition-none";
export const dangerButtonClass =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-red-200 bg-white px-4 text-sm font-semibold text-red-700 transition-colors hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:text-slate-400 motion-reduce:transition-none";
