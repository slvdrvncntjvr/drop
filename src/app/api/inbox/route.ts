import { requireOwner } from "@/lib/http";
import { getInboxBoardData } from "@/lib/dashboard-data";

export async function GET(request: Request) {
  const denied = await requireOwner(request);
  if (denied) return denied;
  return Response.json(await getInboxBoardData(new URL(request.url).searchParams));
}
