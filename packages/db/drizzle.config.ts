import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "postgresql",
  schema: ["./src/auth-schema.ts", "./src/app-schema.ts"],
  out: "./migrations",
  schemaFilter: ["auth", "app"],
  dbCredentials: {
    url: process.env.DATABASE_URL ?? "postgresql://ai_office:local-dev-password@localhost:5432/ai_office",
  },
  strict: true,
  verbose: true,
});
