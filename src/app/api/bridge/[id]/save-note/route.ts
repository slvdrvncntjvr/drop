import { randomUUID } from "node:crypto";
import { changeBoard } from "@/lib/board";
import { requireOwner, problem } from "@/lib/http";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await requireOwner(request);
  if (denied) return denied;
  const { id } = await params;
  return changeBoard((board) => {
    const clip = board.clips.find((row) => row.id === id);
    if (!clip) return problem("Item not found.", 404);
    clip.noteId ??= randomUUID();
    clip.note = { id: clip.noteId, title: clip.title, content: clip.content, tags: clip.tags, sourceDevice: clip.sourceDevice };
    return Response.json({ savedNote: clip.note });
  });
}
