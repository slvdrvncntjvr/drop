import { active, readBoard } from "@/lib/board";
import { requireOwner, problem, download } from "@/lib/http";

export async function GET(request: Request, { params }: { params: Promise<{ storageKey: string[] }> }) {
  const denied = await requireOwner(request);
  if (denied) return denied;
  const { storageKey } = await params;
  if (storageKey.length !== 1) return problem("File not found.", 404);
  const [id] = storageKey;
  const board = await readBoard();
  const asset = board.files.find((file) => file.id === id && active(file))
    ?? board.clips.find((clip) => clip.asset?.id === id)?.asset;
  return asset ? download(asset) : problem("File not found.", 404);
}
