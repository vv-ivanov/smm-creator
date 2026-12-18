import { createHmac, timingSafeEqual } from "node:crypto";
import { isIP } from "node:net";
export function mediaReady(origin: string, key: string) {
  try {
    const u = new URL(origin);
    return (
      key.length >= 32 &&
      u.protocol === "https:" &&
      !u.username &&
      !u.password &&
      u.hostname.includes(".") &&
      !isIP(u.hostname) &&
      !/(^|\.)(localhost|internal|local)$/.test(u.hostname)
    );
  } catch {
    return false;
  }
}
function signature(id: string, expires: string, key: string) {
  return createHmac("sha256", key)
    .update("instagram:" + id + ":" + expires)
    .digest("hex");
}
export function mediaLink(
  id: string,
  origin: string,
  key: string,
  now = Date.now(),
) {
  if (!mediaReady(origin, key)) throw Error("Missing public media origin");
  const expires = String(Math.floor(now / 1000) + 3600);
  return new URL(
    "/api/instagram-file/" +
      id +
      "?expires=" +
      expires +
      "&sig=" +
      signature(id, expires, key),
    origin,
  ).href;
}
export function verifyLink(
  id: string,
  expires: string,
  sig: string,
  key: string,
  now = Date.now(),
) {
  return (
    key.length >= 32 &&
    /^\d{10}$/.test(expires) &&
    Number(expires) > now / 1000 &&
    /^[0-9a-f]{64}$/.test(sig) &&
    timingSafeEqual(Buffer.from(sig), Buffer.from(signature(id, expires, key)))
  );
}
