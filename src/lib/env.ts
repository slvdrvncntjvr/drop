import { createHash, timingSafeEqual } from "node:crypto";

export function secretsMatch(supplied: string, expected: string) {
  const digest = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(digest(supplied), digest(expected));
}

export function getCredentials() {
  const password = process.env.OWNER_PASSWORD;
  const secret = process.env.NEXTAUTH_SECRET;
  if (!password || password.length < 8 || password === "replace-with-a-strong-password") {
    throw new Error("Set OWNER_PASSWORD to a private password of at least 8 characters.");
  }
  if (!secret || secret.length < 32 || secret.startsWith("replace-with-") || secret === "drop-board-dev-secret-change-me") {
    throw new Error("Set NEXTAUTH_SECRET to a random secret of at least 32 characters.");
  }
  return { password, secret };
}
