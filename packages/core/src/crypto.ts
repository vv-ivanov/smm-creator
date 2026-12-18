import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

export interface SecretAad {
  organizationId: string;
  integrationId: string;
  purpose: "channel-secret";
}

export interface EncryptionKeyRingOptions {
  currentKeyHex: string;
  currentVersion: number;
  previousKeysJson?: string;
}

export class EncryptionKeyRing {
  readonly currentVersion: number;
  private readonly keys: ReadonlyMap<number, Buffer>;

  constructor(options: EncryptionKeyRingOptions) {
    if (!Number.isInteger(options.currentVersion) || options.currentVersion < 1) {
      throw new Error("Encryption key version must be a positive integer");
    }
    const keys = new Map<number, Buffer>();
    keys.set(options.currentVersion, parseKey(options.currentKeyHex));
    if (options.previousKeysJson) {
      const previous: unknown = JSON.parse(options.previousKeysJson);
      if (!previous || typeof previous !== "object" || Array.isArray(previous)) {
        throw new Error("ENCRYPTION_KEYS_PREVIOUS must be a JSON object");
      }
      for (const [version, key] of Object.entries(previous)) {
        const numericVersion = Number(version);
        if (!Number.isInteger(numericVersion) || numericVersion < 1 || typeof key !== "string") {
          throw new Error("Invalid previous encryption key entry");
        }
        if (numericVersion === options.currentVersion) {
          throw new Error("Current encryption key must not be repeated as previous");
        }
        keys.set(numericVersion, parseKey(key));
      }
    }
    this.currentVersion = options.currentVersion;
    this.keys = keys;
  }

  key(version: number): Buffer {
    const key = this.keys.get(version);
    if (!key) {
      throw new Error("Unknown encryption key version");
    }
    return key;
  }
}

function parseKey(value: string): Buffer {
  if (!/^[a-fA-F0-9]{64}$/.test(value)) {
    throw new Error("Encryption keys must contain exactly 32 bytes in hex format");
  }
  return Buffer.from(value, "hex");
}

function aadBytes(aad: SecretAad): Buffer {
  return Buffer.from(JSON.stringify([aad.organizationId, aad.integrationId, aad.purpose]), "utf8");
}

export function encryptSecret(
  plaintext: string,
  aad: SecretAad,
  keyRing: EncryptionKeyRing,
): { ciphertext: string; keyVersion: number } {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyRing.key(keyRing.currentVersion), iv);
  cipher.setAAD(aadBytes(aad));
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    keyVersion: keyRing.currentVersion,
    ciphertext: ["v1", iv.toString("base64url"), tag.toString("base64url"), encrypted.toString("base64url")].join("."),
  };
}

export function decryptSecret(
  payload: string,
  keyVersion: number,
  aad: SecretAad,
  keyRing: EncryptionKeyRing,
): string {
  const [format, ivValue, tagValue, ciphertextValue, ...extra] = payload.split(".");
  if (format !== "v1" || !ivValue || !tagValue || !ciphertextValue || extra.length > 0) {
    throw new Error("Invalid encrypted secret format");
  }
  const iv = Buffer.from(ivValue, "base64url");
  const tag = Buffer.from(tagValue, "base64url");
  if (iv.length !== 12 || tag.length !== 16) {
    throw new Error("Invalid encrypted secret parameters");
  }
  const decipher = createDecipheriv("aes-256-gcm", keyRing.key(keyVersion), iv);
  decipher.setAAD(aadBytes(aad));
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(Buffer.from(ciphertextValue, "base64url")), decipher.final()]).toString("utf8");
}
