import { describe, expect, it } from "vitest";
import { readEnv } from "./env";

const required = {
  DATABASE_URL: "postgresql://user:password@localhost:5432/ai_office",
  BETTER_AUTH_SECRET: "local-development-secret-change-me-32-chars",
  ENCRYPTION_KEY:
    "0000000000000000000000000000000000000000000000000000000000000000",
};

describe("readEnv OpenRouter configuration", () => {
  it("allows local environments to omit the optional API key", () => {
    expect(readEnv(required).OPENROUTER_API_KEY).toBeUndefined();
  });

  it("accepts an empty key passed through Docker Compose", () => {
    expect(
      readEnv({ ...required, OPENROUTER_API_KEY: "" }).OPENROUTER_API_KEY,
    ).toBe("");
  });

  it("reads a configured key and the default model server-side", () => {
    const config = readEnv({
      ...required,
      OPENROUTER_API_KEY: "sk-or-test-key-long-enough",
    });
    expect(config.OPENROUTER_API_KEY).toBe("sk-or-test-key-long-enough");
    expect(config.OPENROUTER_MODEL).toBe("deepseek/deepseek-v4.1-flash-1214");
    expect(config.OPENROUTER_IMAGE_MODEL).toBe("bytedance-seed/seedream-4.5");
    expect(config.OPENROUTER_VIDEO_MODEL).toBe("bytedance/seedance-2.0");
  });
});
