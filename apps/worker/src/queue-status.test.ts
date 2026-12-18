import { describe, expect, it } from "vitest";
import { aggregatePostStatus } from "./queue-status";

describe("queue status rollup", () => {
  it("stays scheduled while any delivery is pending", () => {
    expect(aggregatePostStatus(["pending"])).toBe("scheduled");
    expect(aggregatePostStatus(["pending", "published"])).toBe("scheduled");
  });

  it("publishes only when every delivery published", () => {
    expect(aggregatePostStatus(["published"])).toBe("published");
    expect(aggregatePostStatus(["published", "published"])).toBe("published");
  });

  it("surfaces unknown above everything else", () => {
    expect(aggregatePostStatus(["published", "unknown"])).toBe("unknown");
    expect(aggregatePostStatus(["failed", "unknown"])).toBe("unknown");
  });

  it("fails the post when a delivery failed and none are pending", () => {
    expect(aggregatePostStatus(["failed"])).toBe("failed");
    expect(aggregatePostStatus(["published", "failed"])).toBe("failed");
  });

  it("shows publishing while a delivery is in flight", () => {
    expect(aggregatePostStatus(["publishing", "published"])).toBe("publishing");
  });

  it("falls back to draft for an empty queue", () => {
    expect(aggregatePostStatus([])).toBe("draft");
  });
});
