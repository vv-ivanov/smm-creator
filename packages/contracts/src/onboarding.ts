import { z } from "zod";

export function isValidTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

export const timeZoneSchema = z
  .string()
  .trim()
  .max(100)
  .refine(isValidTimeZone, "Unknown IANA time zone");

export const onboardingInputSchema = z.object({
  organizationName: z.string().trim().min(2).max(120),
  businessName: z.string().trim().min(2).max(160),
  niche: z.string().trim().max(160).default(""),
  description: z.string().trim().max(5000).default(""),
  targetAudience: z.string().trim().max(3000).default(""),
  offer: z.string().trim().max(3000).default(""),
  tone: z.string().trim().max(1000).default(""),
  goals: z.string().trim().max(3000).default(""),
  forbiddenTopics: z.string().trim().max(3000).default(""),
  language: z.string().trim().min(2).max(20).default("ru"),
  timezone: timeZoneSchema.default("Europe/Moscow"),
});

export type OnboardingInput = z.infer<typeof onboardingInputSchema>;
