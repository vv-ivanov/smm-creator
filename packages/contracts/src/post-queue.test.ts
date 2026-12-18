import { describe, expect, it } from "vitest";
import {
  channelRequiresMedia,
  channelSupportsCombination,
  channelSupportsMedia,
} from "./post-queue";

describe("channel content capabilities", () => {
  it("lets text go to Telegram and VK but not to media-first Instagram", () => {
    expect(channelSupportsMedia("telegram", "text")).toBe(true);
    expect(channelSupportsMedia("threads", "text")).toBe(true);
    expect(channelSupportsMedia("threads", "image")).toBe(false);
    expect(channelSupportsMedia("threads", "video")).toBe(false);
    expect(channelSupportsMedia("vk", "text")).toBe(true);
    expect(channelSupportsMedia("instagram", "text")).toBe(false);
  });

  it("disables image/video for text-only platforms", () => {
    expect(channelSupportsMedia("telegram", "image")).toBe(false);
    expect(channelSupportsMedia("telegram", "video")).toBe(false);
  });

  it("enables media formats for Instagram and VK", () => {
    expect(channelSupportsMedia("instagram", "image")).toBe(true);
    expect(channelSupportsMedia("instagram", "video")).toBe(true);
    expect(channelSupportsMedia("vk", "image")).toBe(true);
    expect(channelSupportsMedia("vk", "video")).toBe(true);
  });

  it("rejects the review-only marketplace for publishing", () => {
    expect(channelSupportsMedia("avito", "text")).toBe(false);
  });

  it("marks Instagram as media-required", () => {
    expect(channelRequiresMedia("instagram")).toBe(true);
    expect(channelRequiresMedia("telegram")).toBe(false);
  });

  it("enables a network when it accepts any selected component", () => {
    // text+image: Telegram takes the text part, Instagram the image part.
    expect(channelSupportsCombination("telegram", ["text", "image"])).toBe(
      true,
    );
    expect(channelSupportsCombination("instagram", ["text", "image"])).toBe(
      true,
    );
    // text+video: same story with the video component.
    expect(channelSupportsCombination("vk", ["text", "video"])).toBe(true);
    expect(channelSupportsCombination("instagram", ["text", "video"])).toBe(
      true,
    );
    // all three components.
    expect(
      channelSupportsCombination("telegram", ["text", "image", "video"]),
    ).toBe(true);
    expect(
      channelSupportsCombination("instagram", ["text", "image", "video"]),
    ).toBe(true);
  });

  it("keeps Instagram disabled for pure text and empty combinations", () => {
    expect(channelSupportsCombination("instagram", ["text"])).toBe(false);
    expect(channelSupportsCombination("telegram", [])).toBe(false);
    expect(channelSupportsCombination("instagram", [])).toBe(false);
  });

  it("keeps media-only posts off text-only platforms", () => {
    expect(channelSupportsCombination("telegram", ["image"])).toBe(false);
    expect(channelSupportsCombination("vk", ["video"])).toBe(true);
    expect(channelSupportsCombination("instagram", ["image"])).toBe(true);
  });
});
