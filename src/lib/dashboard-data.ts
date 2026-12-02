import { active, fileView, readBoard, type Clip } from "./board";

function clipsFor(clips: Clip[], query: URLSearchParams) {
  const search = (query.get("q") || query.get("search") || "").toLowerCase();
  const type = query.get("type");
  return clips.filter((clip) => (!type || type === "all" || clip.type === type)
    && (query.get("pinned") !== "true" || clip.isPinned)
    && (query.get("favorite") !== "true" || clip.isFavorite)
    && [clip.title, clip.content, ...clip.tags].some((value) => value.toLowerCase().includes(search)))
    .sort((a, b) => Number(b.isPinned) - Number(a.isPinned) || b.createdAt.localeCompare(a.createdAt));
}

export async function getBridgeBoardData(query = new URLSearchParams()) {
  return clipsFor((await readBoard()).clips, query).slice(0, 100);
}

export async function getDropBoardData() {
  const board = await readBoard();
  return board.files.filter(active).slice(0, 100).map((file) => fileView(board, file));
}

export async function getInboxBoardData(query = new URLSearchParams()) {
  const board = await readBoard();
  const filter = query.get("filter") || "all";
  const search = (query.get("search") || "").toLowerCase();
  const types: Record<string, string> = { links: "link", images: "image", code: "code", text: "text" };
  return {
    bridgeItems: clipsFor(board.clips, query).filter((clip) => filter === "all" || clip.type === types[filter] || (filter === "pinned" && clip.isPinned)).slice(0, 100),
    dropFiles: board.files.filter((file) => active(file) && file.originalName.toLowerCase().includes(search) && (
      filter === "all" || filter === "files" || (filter === "images" && file.mimeType.startsWith("image/"))
      || (filter === "expiring-soon" && Date.parse(file.expiresAt) - Date.now() < 6 * 3600_000)
    )).slice(0, 100).map((file) => fileView(board, file)),
  };
}
