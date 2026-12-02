import { randomUUID } from "node:crypto";
import type { z } from "zod";
import type { bridgeItemInputSchema } from "./validation";
import { deleteBlob, isIndexConflict, readIndex, writeBlob, writeIndex } from "./storage";

export type Asset = { id: string; originalName: string; mimeType: string; sizeBytes: number };
type Entry = { id: string; createdAt: string; updatedAt: string };
export type Clip = Entry & z.infer<typeof bridgeItemInputSchema> & {
  noteId: string | null;
  asset?: Asset;
  note?: { id: string; title: string; content: string; tags: string[]; sourceDevice: string };
};
export type Drop = Entry & Asset & { uploadedByDevice: string; expiresAt: string };
export type Share = { id: string; token: string; fileId: string; expiresAt: string; accessCount: number; maxAccessCount: number | null };

type Board = {
  clips: Clip[];
  files: Drop[];
  shares: Share[];
  garbage: Record<string, number>;
};

async function snapshot() {
  const stored = await readIndex();
  const board: Board = stored ? JSON.parse(stored.json) : { clips: [], files: [], shares: [], garbage: {} };
  return { board, etag: stored?.etag };
}

export async function readBoard() {
  return (await snapshot()).board;
}

// Route bundles share one writer in a single Node process. Object storage additionally
// uses ETags so concurrent instances retry against the latest committed snapshot.
const shared = globalThis as typeof globalThis & { dropBoardWriter?: Promise<void> };
export function changeBoard<T>(edit: (board: Board) => T): Promise<T> {
  const run = (shared.dropBoardWriter ?? Promise.resolve()).then(async () => {
    for (let attempt = 0; ; attempt++) {
      const { board, etag } = await snapshot();
      const result = edit(board);
      try {
        await writeIndex(JSON.stringify(board), etag);
        return result;
      } catch (error) {
        if (!isIndexConflict(error) || attempt >= 12) throw error;
        await new Promise((resolve) => setTimeout(resolve, 10 + Math.random() * 80));
      }
    }
  });
  shared.dropBoardWriter = run.then(() => {}, () => {});
  return run;
}

export function newAsset(file: File): Asset {
  return { id: randomUUID(), originalName: file.name, sizeBytes: file.size, mimeType: file.type || "application/octet-stream" };
}

export async function addAssets<T>(uploads: { asset: Asset; file: File }[], commit: (board: Board) => T) {
  if (uploads.length) {
    // Interrupted uploads become eligible for cleanup after the writer has timed out.
    await changeBoard((board) => {
      for (const { asset } of uploads) board.garbage[asset.id] = Date.now() + 3600_000;
    });
    for (const { asset, file } of uploads) await writeBlob(asset.id, file);
  }
  return changeBoard((board) => {
    for (const { asset } of uploads) {
      if (!(board.garbage[asset.id] > Date.now())) throw new Error("Upload timed out");
      delete board.garbage[asset.id];
    }
    return commit(board);
  });
}

export function active(entry: { expiresAt: string }) {
  return Date.parse(entry.expiresAt) > Date.now();
}

export function newShare(file: Drop, expiresAt: string, limit: number | null): Share {
  return { id: randomUUID(), token: randomUUID(), fileId: file.id, expiresAt: expiresAt < file.expiresAt ? expiresAt : file.expiresAt, accessCount: 0, maxAccessCount: limit };
}

export function available(share: Share) {
  return active(share) && (share.maxAccessCount === null || share.accessCount < share.maxAccessCount);
}

export function findShare(board: Board, token: string) {
  const share = board.shares.find((row) => row.token === token && available(row));
  const file = share && board.files.find((row) => row.id === share.fileId && active(row));
  return file && share ? { share, file } : null;
}

export function removeDrop(board: Board, id: string) {
  board.files = board.files.filter((file) => file.id !== id);
  board.shares = board.shares.filter((share) => share.fileId !== id);
  board.garbage[id] = 0;
}

export async function collectGarbage(ids: string[]) {
  if (!ids.length) return;
  for (const id of ids) await deleteBlob(id);
  await changeBoard((board) => {
    for (const id of ids) delete board.garbage[id];
  });
}

export function fileView(board: Board, file: Drop) {
  return {
    ...file, storageKey: file.id, publicUrl: `/api/files/${file.id}`, revokedAt: null,
    shareLink: board.shares.find((share) => share.fileId === file.id && available(share)) ?? null,
  };
}
