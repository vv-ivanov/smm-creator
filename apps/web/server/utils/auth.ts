import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { organization } from "better-auth/plugins/organization";
import argon2 from "argon2";
import nodemailer from "nodemailer";
import { createDatabase, schema } from "@ai-office/db";
import { getEnv } from "@ai-office/config";

let instance: ReturnType<typeof createAuth> | undefined;

function createAuth() {
  const env = getEnv();
  const { db } = createDatabase(env.DATABASE_URL);
  const mailer = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: false,
  });

  return betterAuth({
    secret: env.BETTER_AUTH_SECRET,
    baseURL: env.BETTER_AUTH_URL,
    trustedOrigins: [env.APP_ORIGIN],
    database: drizzleAdapter(db, { provider: "pg", schema }),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 15,
      maxPasswordLength: 128,
      requireEmailVerification: true,
      revokeSessionsOnPasswordReset: true,
      password: {
        hash: async (password) => argon2.hash(password, {
          type: argon2.argon2id,
          memoryCost: 19_456,
          timeCost: 2,
          parallelism: 1,
        }),
        verify: async ({ hash, password }) => argon2.verify(hash, password),
      },
    },
    emailVerification: {
      sendOnSignUp: true,
      autoSignInAfterVerification: true,
      sendVerificationEmail: async ({ user, url }) => {
        await mailer.sendMail({
          from: env.SMTP_FROM,
          to: user.email,
          subject: "Подтвердите email — AI Office",
          text: `Здравствуйте, ${user.name}!\n\nПодтвердите email для входа в AI Office:\n${url}\n\nЕсли вы не создавали аккаунт, проигнорируйте письмо.`,
        });
      },
    },
    session: {
      expiresIn: 60 * 60 * 24 * 7,
      updateAge: 60 * 60 * 24,
      freshAge: 60 * 15,
    },
    rateLimit: {
      enabled: true,
      storage: "database",
      customRules: {
        "/sign-in/email": { window: 60, max: 5 },
        "/request-password-reset": { window: 600, max: 3 },
        "/send-verification-email": { window: 600, max: 3 },
      },
    },
    advanced: {
      useSecureCookies: env.NODE_ENV === "production",
    },
    plugins: [organization({ requireEmailVerificationOnInvitation: true })],
  });
}

export function getAuth() {
  instance ??= createAuth();
  return instance;
}
