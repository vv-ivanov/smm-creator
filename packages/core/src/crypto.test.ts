import { describe, expect, it } from "vitest";
import { decryptSecret, EncryptionKeyRing, encryptSecret } from "./crypto";

const current = "11".repeat(32);
const previous = "22".repeat(32);
const aad = { organizationId: "org-a", integrationId: "channel-a", purpose: "channel-secret" } as const;

describe("AES-256-GCM secret encryption", () => {
  it("uses unique IVs, authenticates AAD and never stores plaintext", () => {
    const ring = new EncryptionKeyRing({ currentKeyHex: current, currentVersion: 2 });
    const first = encryptSecret("canary-secret", aad, ring);
    const second = encryptSecret("canary-secret", aad, ring);
    expect(first.ciphertext).not.toContain("canary-secret");
    expect(first.ciphertext).not.toBe(second.ciphertext);
    expect(first.keyVersion).toBe(2);
    expect(decryptSecret(first.ciphertext, 2, aad, ring)).toBe("canary-secret");
    expect(() => decryptSecret(first.ciphertext, 2, { ...aad, organizationId: "org-b" }, ring)).toThrow();
  });

  it("supports explicit key rotation without decrypting with an unknown version", () => {
    const oldRing = new EncryptionKeyRing({ currentKeyHex: previous, currentVersion: 1 });
    const encrypted = encryptSecret("secret", aad, oldRing);
    const rotated = new EncryptionKeyRing({
      currentKeyHex: current,
      currentVersion: 2,
      previousKeysJson: JSON.stringify({ 1: previous }),
    });
    expect(decryptSecret(encrypted.ciphertext, 1, aad, rotated)).toBe("secret");
    expect(() => decryptSecret(encrypted.ciphertext, 99, aad, rotated)).toThrow("Unknown encryption key version");
  });
});
