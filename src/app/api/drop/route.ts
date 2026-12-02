import { type Asset, addAssets, fileView, newAsset, newShare } from "@/lib/board";
import { getDropBoardData } from "@/lib/dashboard-data";
import { problem, readForm, requireOwner, uploadLimit } from "@/lib/http";
import { dropUploadSchema, fileMimeAllowList } from "@/lib/validation";

export async function GET(request: Request) {
  const denied = await requireOwner(request);
  if (denied) return denied;
  return Response.json(await getDropBoardData());
}

export async function POST(request: Request) {
  const denied = await requireOwner(request);
  if (denied) return denied;
  const form = await readForm(request);
  if (form instanceof Response) return form;
  const parsed = dropUploadSchema.safeParse({
    uploadedByDevice: form.get("uploadedByDevice") ?? "Unknown device",
    expiresInHours: form.get("expiresInHours") ?? 24,
    oneTime: form.get("oneTime") ?? "false",
  });
  if (!parsed.success) return problem(parsed.error.issues[0].message);
  const uploads: { asset: Asset; file: File }[] = [];
  for (const file of form.getAll("files")) {
    if (!(file instanceof File) || !file.size || !fileMimeAllowList.has(file.type)) return problem("Choose a supported, nonempty file.");
    const limitMiB = file.type.startsWith("video/") ? 200 : file.type.startsWith("image/") ? 25 : 50;
    if (file.size > Math.min(uploadLimit, limitMiB * 1024 * 1024)) return problem("File exceeds the upload limit.", 413);
    uploads.push({ file, asset: newAsset(file) });
  }
  if (!uploads.length) return problem("Choose at least one file.");
  const { expiresInHours, uploadedByDevice, oneTime } = parsed.data;
  const now = new Date().toISOString();
  const expiresAt = new Date(Date.now() + expiresInHours * 3600_000).toISOString();
  const items = await addAssets(uploads, (board) => uploads.map(({ asset }) => {
    const file = { ...asset, createdAt: now, updatedAt: now, expiresAt, uploadedByDevice };
    board.files.unshift(file);
    board.shares.unshift(newShare(file, expiresAt, oneTime ? 1 : null));
    return fileView(board, file);
  }));
  return Response.json({ item: items[0], items });
}
