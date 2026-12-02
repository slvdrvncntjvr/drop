import { createHmac } from "node:crypto";
import { getServerSession, type NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import { getCredentials, secretsMatch } from "@/lib/env";

let failures = 0;
let resetAt = 0;

export function getAuthOptions(): NextAuthOptions {
  const { password, secret } = getCredentials();
  return {
    secret: createHmac("sha256", secret).update(password).digest("hex"),
    session: { strategy: "jwt", maxAge: 7 * 24 * 3600 },
    pages: { signIn: "/login" },
    providers: [
      CredentialsProvider({
        credentials: { password: { label: "Password", type: "password" } },
        async authorize(credentials) {
          if (Date.now() >= resetAt) {
            failures = 0;
            resetAt = Date.now() + 10 * 60_000;
          }
          if (failures >= 10) return null;
          const input = credentials?.password ?? "";
          if (input.length > 1024 || !secretsMatch(input, password)) {
            failures++;
            return null;
          }
          failures = 0;
          return { id: "owner", name: "Owner", email: process.env.OWNER_EMAIL || null, role: "OWNER" };
        },
      }),
    ],
    callbacks: {
      async session({ session, token }) {
        session.user.id = token.sub === "owner" ? "owner" : "";
        session.user.role = "OWNER";
        return session;
      },
    },
  };
}

export function getAuthSession() {
  return getServerSession(getAuthOptions());
}
