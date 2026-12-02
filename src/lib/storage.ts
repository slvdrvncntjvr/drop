import { randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import { Readable } from "node:stream";
import { del, get, put, BlobPreconditionFailedError } from "@vercel/blob";

const directory = resolve(/* turbopackIgnore: true */ process.env.DROP_DATA_DIR || ".drop-board");
const fromPublic = relative(resolve("public"), directory);
if (!isAbsolute(fromPublic) && fromPublic !== ".." && !fromPublic.startsWith(".." + sep)) {
  throw new Error("DROP_DATA_DIR must be outside public/.");
}
const indexKey = "board.json";
const prefix = "drop-board/v1/";

export function storageMode() {
  return process.env.VERCEL === "1" ? "vercel-blob" : "local";
}

export function isIndexConflict(error: unknown) {
  return error instanceof BlobPreconditionFailedError || (
    error instanceof Error && /already exists/i.test(error.message)
  );
}

export async function readIndex() {
  try {
    if (storageMode() === "vercel-blob") {
      const data = await get(prefix + indexKey, { access: "private", useCache: false });
      if (!data) return null;
      if (data.statusCode !== 200) throw new Error("Could not read the current board.");
      return { json: await new Response(data.stream).text(), etag: data.blob.etag };
    }
    return { json: await readFile(join(directory, indexKey), "utf8"), etag: undefined };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

export async function writeIndex(json: string, etag?: string) {
  if (storageMode() === "vercel-blob") {
    await put(prefix + indexKey, json, {
      access: "private", addRandomSuffix: false, allowOverwrite: Boolean(etag),
      ifMatch: etag, contentType: "application/json",
    });
    return;
  }
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const temporary = join(directory, `index-${randomUUID()}.tmp`);
  try {
    await writeFile(temporary, json, { mode: 0o600, flag: "wx" });
    await rename(temporary, join(directory, indexKey));
  } finally {
    await rm(temporary, { force: true });
  }
}

function blobKey(id: string) {
  if (!/^[0-9a-f-]{36}$/.test(id)) throw new Error("Invalid asset ID");
  return `blob-${id}`;
}

export async function writeBlob(id: string, file: File) {
  const key = blobKey(id);
  if (storageMode() === "vercel-blob") {
    await put(prefix + key, file, { access: "private", addRandomSuffix: false, contentType: "application/octet-stream" });
  } else {
    await mkdir(directory, { recursive: true, mode: 0o700 });
    await writeFile(join(directory, key), Buffer.from(await file.arrayBuffer()), { flag: "wx", mode: 0o600 });
  }
}

export async function readBlob(id: string) {
  const key = blobKey(id);
  if (storageMode() === "vercel-blob") {
    const data = await get(prefix + key, { access: "private" });
    if (!data || data.statusCode !== 200) throw new Error("Missing file body");
    return data.stream;
  }
  return Readable.toWeb(createReadStream(join(directory, key))) as ReadableStream<Uint8Array>;
}

export async function deleteBlob(id: string) {
  const key = blobKey(id);
  if (storageMode() === "vercel-blob") {
    await del(prefix + key);
  } else {
    await rm(join(directory, key), { force: true });
  }
}
