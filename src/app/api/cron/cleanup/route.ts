import { active, available, changeBoard, collectGarbage, removeDrop } from "@/lib/board";
import { requireOwner, problem } from "@/lib/http";
import { secretsMatch } from "@/lib/env";

async function cleanup() {
  const result = await changeBoard((board) => {
    const expired = board.files.filter((file) => !active(file));
    const before = board.shares.length;
    for (const file of expired) removeDrop(board, file.id);
    board.shares = board.shares.filter(available);
    const garbage = Object.keys(board.garbage).filter((id) => board.garbage[id] <= Date.now());
    return { removedFiles: expired.length, removedLinks: before - board.shares.length, garbage };
  });
  await collectGarbage(result.garbage);
  return Response.json({ removedFiles: result.removedFiles, removedLinks: result.removedLinks });
}

function cronAuthorized(request: Request) {
  const secret = process.env.CRON_SECRET;
  return secret && secret.length >= 16 && !secret.startsWith("replace-with-") &&
    (secretsMatch(request.headers.get("authorization") || "", `Bearer ${secret}`) ||
     secretsMatch(request.headers.get("x-cron-secret") || "", secret));
}

export async function GET(request: Request) {
  return cronAuthorized(request) ? cleanup() : problem("Unauthorized", 401);
}

export async function POST(request: Request) {
  if (!cronAuthorized(request)) {
    const denied = await requireOwner(request);
    if (denied) return denied;
  }
  return cleanup();
}
