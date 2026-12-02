import { changeBoard, collectGarbage } from "@/lib/board";
import { requireOwner, problem } from "@/lib/http";
import { bridgeItemPatchSchema } from "@/lib/validation";

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Context) {
  const denied = await requireOwner(request);
  if (denied) return denied;
  const { id } = await params;
  const parsed = bridgeItemPatchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return problem("Invalid update.");
  return changeBoard((board) => {
    const item = board.clips.find((row) => row.id === id);
    if (!item) return problem("Item not found.", 404);
    if (parsed.data.content && ["link", "image"].includes(item.type) && !/^https?:\/\//i.test(parsed.data.content)) return problem("Use an HTTP or HTTPS URL.");
    Object.assign(item, parsed.data, { updatedAt: new Date().toISOString() });
    return Response.json({ item });
  });
}

export async function DELETE(request: Request, { params }: Context) {
  const denied = await requireOwner(request);
  if (denied) return denied;
  const { id } = await params;
  const item = await changeBoard((board) => {
    const index = board.clips.findIndex((row) => row.id === id);
    if (index < 0) return null;
    const [clip] = board.clips.splice(index, 1);
    if (clip.asset) board.garbage[clip.asset.id] = 0;
    return clip;
  });
  if (!item) return problem("Item not found.", 404);
  if (item.asset) await collectGarbage([item.asset.id]);
  return Response.json({ ok: true });
}
