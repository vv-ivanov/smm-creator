import { describe, expect, it } from "vitest";
import {
  photoVideoPayload,
  validPhoto,
  PHOTO_VIDEO_LIMITS,
  PHOTO_VIDEO_RESERVATION_USD,
} from "./photo-video";

describe("photo animation", () => {
  it("sends the uploaded image as a five-second first frame", () => {
    const image = "data:image/png;base64,iVBORw0KGgo=";
    expect(validPhoto(image)).toBe(true);
    expect(photoVideoPayload("Slow movement", image)).toMatchObject({
      model: "bytedance/seedance-2.0",
      duration: 5,
      resolution: "480p",
      frame_images: [{ frame_type: "first_frame", image_url: { url: image } }],
    });
    expect(photoVideoPayload("A product on a table", undefined)).toMatchObject({
      model: "bytedance/seedance-2.0",
      prompt: "A product on a table",
      duration: 5,
    });
    expect(validPhoto("data:image/png;base64,SGVsbG8=")).toBe(false);
    expect(validPhoto("https://example.com/image.png")).toBe(false);
  });
  it("keeps animation reservations within half of each plan's AI budget", () => {
    expect(
      PHOTO_VIDEO_LIMITS.start * PHOTO_VIDEO_RESERVATION_USD,
    ).toBeLessThanOrEqual(2.5);
    expect(
      PHOTO_VIDEO_LIMITS.business * PHOTO_VIDEO_RESERVATION_USD,
    ).toBeLessThanOrEqual(7.5);
    expect(
      PHOTO_VIDEO_LIMITS.premium * PHOTO_VIDEO_RESERVATION_USD,
    ).toBeLessThanOrEqual(25);
  });
});
