import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

/* Locks the tokens platforms give us, with AES-256-GCM. `about` says whose it is, so one copied to another business won't open. */

export function seal(key: Buffer, about: string, secret: string): Buffer {
  const iv = randomBytes(12);
  const lock = createCipheriv("aes-256-gcm", key, iv).setAAD(Buffer.from(about));
  const body = Buffer.concat([lock.update(secret, "utf8"), lock.final()]);
  return Buffer.concat([iv, lock.getAuthTag(), body]);
}

export function unseal(key: Buffer, about: string, sealed: Buffer): string {
  const lock = createDecipheriv("aes-256-gcm", key, sealed.subarray(0, 12), { authTagLength: 16 }).setAAD(Buffer.from(about));
  lock.setAuthTag(sealed.subarray(12, 28));
  return Buffer.concat([lock.update(sealed.subarray(28)), lock.final()]).toString("utf8");
}
