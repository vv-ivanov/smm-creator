export const PHOTO_VIDEO_RESERVATION_USD = 0.5;
export const PHOTO_VIDEO_LIMITS: Record<string, number> = {
  start: 5,
  business: 15,
  premium: 40,
};

export function photoVideoPayload(
  prompt: string,
  image: string | undefined,
  model = "bytedance/seedance-2.0",
) {
  return {
    model,
    prompt,
    duration: 5,
    resolution: "480p",
    ...(image
      ? {
          frame_images: [
            {
              type: "image_url",
              image_url: { url: image },
              frame_type: "first_frame",
            },
          ],
        }
      : {}),
  };
}

export function validPhoto(data: string): boolean {
  const match =
    /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(data);
  if (!match) return false;
  const bytes = Buffer.from(match[2]!, "base64");
  if (!bytes.length || bytes.length > 5 * 1024 * 1024) return false;
  if (match[1] === "jpeg")
    return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (match[1] === "png")
    return bytes
      .subarray(0, 8)
      .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  return (
    bytes.toString("ascii", 0, 4) === "RIFF" &&
    bytes.toString("ascii", 8, 12) === "WEBP"
  );
}
