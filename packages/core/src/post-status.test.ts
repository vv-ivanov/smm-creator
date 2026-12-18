import { describe, expect, it } from "vitest";
import { ConflictError } from "./errors";
import { assertPostTransition, assertScheduleTime, canTransitionPost } from "./post-status";

describe("post status state machine", () => {
  it("allows the scheduling path", () => {
    expect(canTransitionPost("draft", "scheduled")).toBe(true);
    expect(canTransitionPost("scheduled", "publishing")).toBe(true);
    expect(canTransitionPost("publishing", "published")).toBe(true);
  });

  it("does not allow editing or republishing a terminal post", () => {
    expect(() => assertPostTransition("published", "scheduled")).toThrow(ConflictError);
    expect(canTransitionPost("cancelled", "draft")).toBe(false);
  });

  it("rejects past and invalid schedule times", () => {
    const now = new Date("2026-12-17T12:00:00.000Z");
    expect(() => assertScheduleTime(new Date("2026-12-17T11:59:59.000Z"), now)).toThrow(ConflictError);
    expect(() => assertScheduleTime(new Date("invalid"), now)).toThrow(ConflictError);
    expect(() => assertScheduleTime(new Date("2026-12-17T12:00:01.000Z"), now)).not.toThrow();
  });
});
