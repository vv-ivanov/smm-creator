import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  DATABASE_URL: z.url({ protocol: /^postgres(?:ql)?$/ }),
  BETTER_AUTH_SECRET: z.string().min(32),
  BETTER_AUTH_URL: z.url().default("http://localhost:3000"),
  APP_ORIGIN: z.url().default("http://localhost:3000"),
  ENCRYPTION_KEY: z.string().regex(/^[a-fA-F0-9]{64}$/),
  ENCRYPTION_KEY_VERSION: z.coerce.number().int().positive().default(1),
  ENCRYPTION_KEYS_PREVIOUS: z.string().optional(),
  MIGRATION_DATABASE_URL: z.url({ protocol: /^postgres(?:ql)?$/ }).optional(),
  APP_DB_USER: z
    .string()
    .regex(/^[a-z_][a-z0-9_]*$/)
    .default("ai_office_app"),
  LOG_LEVEL: z
    .enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"])
    .default("info"),
  SMTP_HOST: z.string().min(1).default("localhost"),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(1025),
  SMTP_FROM: z.string().min(3).default("AI Office <dev@localhost>"),
  OPENROUTER_API_KEY: z.string().trim().min(10).or(z.literal("")).optional(),
  OPENROUTER_MODEL: z
    .string()
    .trim()
    .min(1)
    .default("deepseek/deepseek-v4.1-flash-1214"),
  OPENROUTER_IMAGE_MODEL: z
    .string()
    .trim()
    .min(1)
    .default("bytedance-seed/seedream-4.5"),
  OPENROUTER_VIDEO_MODEL: z
    .string()
    .trim()
    .min(1)
    .default("bytedance/seedance-2.0"),
  OPENROUTER_IMAGE_RESERVATION_USD: z.coerce.number().positive().default(0.1),
  OPENROUTER_VIDEO_RESERVATION_USD: z.coerce.number().positive().default(0.5),
  OPENROUTER_APP_NAME: z.string().trim().min(1).default("AI Office"),
  WORKER_HEARTBEAT_FILE: z.string().default("/tmp/ai-office-worker-heartbeat"),
});

export type AppEnv = z.infer<typeof envSchema>;

export function readEnv(source: NodeJS.ProcessEnv = process.env): AppEnv {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const issues = result.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid environment configuration: ${issues}`);
  }
  return result.data;
}

let cachedEnv: AppEnv | undefined;

export function getEnv(): AppEnv {
  cachedEnv ??= readEnv();
  return cachedEnv;
}
