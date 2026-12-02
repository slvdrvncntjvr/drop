import { getAuthSession } from "@/auth";
import { readBlob } from "./storage";
import type { Asset } from "./board";

export function problem(message: string, status = 400) {
  return Response.json({ error: message }, { status });
}

export async function requireOwner(request: Request) {
  if (!(await getAuthSession())?.user?.id) return problem("Sign in to continue.", 401);
  const origin = request.headers.get("origin");
  const wrongOrigin = origin && origin !== new URL(process.env.NEXTAUTH_URL || request.url).origin;
  if (request.method !== "GET" && (wrongOrigin || request.headers.get("sec-fetch-site") === "cross-site")) {
    return problem("Cross-origin request refused.", 403);
  }
}

export const uploadLimit = process.env.VERCEL ? 4 * 1024 * 1024 : 200 * 1024 * 1024;

// Enforce the limit during reads as well as on requests that advertise their length.
export async function readForm(request: Request, limit = uploadLimit + 64 * 1024) {
  if (Number(request.headers.get("content-length")) > limit) return problem("Upload is too large.", 413);
  const reader = request.body?.getReader();
  if (!reader) return problem("Missing upload.");
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let size = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) {
        await reader.cancel();
        return problem("Upload is too large.", 413);
      }
      chunks.push(new Uint8Array(value));
    }
    return await new Response(new Blob(chunks), { headers: request.headers }).formData();
  } catch {
    return problem("Invalid upload.");
  } finally {
    reader.releaseLock();
  }
}

export async function download(asset: Asset) {
  const encodedName = encodeURIComponent(asset.originalName.toWellFormed()).replace(/['()*]/g, (c) => "%" + c.charCodeAt(0).toString(16));
  return new Response(await readBlob(asset.id), {
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodedName}`,
      "Content-Length": String(asset.sizeBytes),
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "sandbox",
    },
  });
}
