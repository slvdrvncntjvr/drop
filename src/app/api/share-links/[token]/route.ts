import { changeBoard, findShare, readBoard } from "@/lib/board";
import { requireOwner, problem, download } from "@/lib/http";

type Context = { params: Promise<{ token: string }> };

export async function GET(request: Request, { params }: Context) {
  const denied = await requireOwner(request);
  if (denied) return denied;
  const { token } = await params;
  const match = findShare(await readBoard(), token);
  return match ? Response.json({ shareLink: match.share, dropFile: match.file }) : problem("Link unavailable.", 410);
}

export async function POST(request: Request, { params }: Context) {
  const denied = await requireOwner(request);
  if (denied) return denied;
  const { token } = await params;
  const file = await changeBoard((board) => {
    const match = findShare(board, token);
    if (!match) return null;
    match.share.accessCount++;
    return match.file;
  });
  return file ? download(file) : problem("Link unavailable.", 410);
}

export async function DELETE(request: Request, { params }: Context) {
  const denied = await requireOwner(request);
  if (denied) return denied;
  const { token } = await params;
  return changeBoard((board) => {
    const index = board.shares.findIndex((link) => link.token === token);
    if (index < 0) return problem("Link not found.", 404);
    board.shares.splice(index, 1);
    return Response.json({ ok: true });
  });
}
