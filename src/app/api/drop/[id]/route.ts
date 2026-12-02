import { active, changeBoard, collectGarbage, fileView, removeDrop, available } from "@/lib/board";
import { requireOwner, problem } from "@/lib/http";

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Context) {
  const denied = await requireOwner(request);
  if (denied) return denied;
  const { id } = await params;
  const body = await request.json().catch(() => null);
  const hours = Number(body?.extendHours);
  if (!Number.isInteger(hours) || hours < 1 || hours > 168) return problem("Choose 1 to 168 hours.");
  return changeBoard((board) => {
    const file = board.files.find((row) => row.id === id && active(row));
    if (!file) return problem("File not found.", 404);
    file.expiresAt = new Date(Date.parse(file.expiresAt) + hours * 3600_000).toISOString();
    file.updatedAt = new Date().toISOString();
    for (const share of board.shares) {
      if (share.fileId === id && available(share)) share.expiresAt = file.expiresAt;
    }
    return Response.json({ item: fileView(board, file) });
  });
}

export async function DELETE(request: Request, { params }: Context) {
  const denied = await requireOwner(request);
  if (denied) return denied;
  const { id } = await params;
  const removed = await changeBoard((board) => {
    if (!board.files.some((file) => file.id === id)) return false;
    removeDrop(board, id);
    return true;
  });
  if (!removed) return problem("File not found.", 404);
  await collectGarbage([id]);
  return Response.json({ ok: true });
}
