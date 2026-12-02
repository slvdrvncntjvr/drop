import { active, changeBoard, newShare } from "@/lib/board";
import { requireOwner, problem } from "@/lib/http";
import { shareLinkCreateSchema } from "@/lib/validation";

export async function POST(request: Request) {
  const denied = await requireOwner(request);
  if (denied) return denied;
  const data = shareLinkCreateSchema.safeParse(await request.json().catch(() => null));
  if (!data.success) return problem("Invalid link settings.");
  const { dropFileId, expiresInHours, maxAccessCount } = data.data;
  return changeBoard((board) => {
    const file = board.files.find((row) => row.id === dropFileId && active(row));
    if (!file) return problem("File not found.", 404);
    const shareLink = newShare(file, new Date(Date.now() + expiresInHours * 3600_000).toISOString(), maxAccessCount ?? null);
    board.shares.unshift(shareLink);
    return Response.json({ shareLink });
  });
}
