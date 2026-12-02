import { randomUUID } from "node:crypto";
import { addAssets, newAsset } from "@/lib/board";
import { getBridgeBoardData } from "@/lib/dashboard-data";
import { problem, readForm, requireOwner, uploadLimit } from "@/lib/http";
import { bridgeItemInputSchema, fileMimeAllowList } from "@/lib/validation";

export async function GET(request: Request) {
  const denied = await requireOwner(request);
  if (denied) return denied;
  return Response.json(await getBridgeBoardData(new URL(request.url).searchParams));
}

export async function POST(request: Request) {
  const denied = await requireOwner(request);
  if (denied) return denied;
  const form = await readForm(request, Math.min(uploadLimit, 25 * 1024 * 1024) + 64 * 1024);
  if (form instanceof Response) return form;
  const upload = form.get("file");
  const file = upload instanceof File && upload.size > 0 ? upload : null;
  if (file && (!fileMimeAllowList.has(file.type) || !file.type.startsWith("image/") || file.size > Math.min(uploadLimit, 25 * 1024 * 1024))) {
    return problem("Choose a JPEG, PNG, WebP or GIF within the upload limit.");
  }
  const asset = file ? newAsset(file) : undefined;
  const content = asset ? `/api/files/${asset.id}` : String(form.get("content") || "");
  const data = bridgeItemInputSchema.safeParse({
    type: file ? "image" : form.get("type") || "text",
    title: form.get("title") || file?.name || content.trim().slice(0, 80),
    content, sourceDevice: form.get("sourceDevice") || "Unknown device",
    tags: String(form.get("tags") || "").split(",").map((tag) => tag.trim()).filter(Boolean),
    isPinned: form.get("isPinned") === "true", isFavorite: form.get("isFavorite") === "true",
  });
  if (!data.success) return problem(data.error.issues[0].message);
  if (!asset && ["link", "image"].includes(data.data.type) && !/^https?:\/\//i.test(data.data.content)) return problem("Use an HTTP or HTTPS URL.");
  const now = new Date().toISOString();
  const item = { ...data.data, id: randomUUID(), createdAt: now, updatedAt: now, noteId: null, asset };
  await addAssets(asset && file ? [{ asset, file }] : [], (board) => board.clips.unshift(item));
  return Response.json({ item });
}
