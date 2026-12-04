import { idbGet, idbSet } from "./idb";
import {
  emptyProgress,
  isImageName,
  PROGRESS_FILE,
  ROOT_FOLDER,
  type FolderInfo,
  type ImageEntry,
  type ProgressFile,
} from "./types";

const HANDLE_KEY = "rootHandle";

export function canPickFolder(): boolean {
  return typeof window !== "undefined" && "showDirectoryPicker" in window;
}

export async function getSavedHandle(): Promise<FileSystemDirectoryHandle | undefined> {
  return idbGet<FileSystemDirectoryHandle>(HANDLE_KEY);
}

export async function saveHandle(handle: FileSystemDirectoryHandle): Promise<void> {
  await idbSet(HANDLE_KEY, handle);
}

export async function ensurePermission(
  handle: FileSystemDirectoryHandle,
  mode: "read" | "readwrite" = "read",
): Promise<boolean> {
  const query = await handle.queryPermission({ mode });
  if (query === "granted") return true;
  const request = await handle.requestPermission({ mode });
  return request === "granted";
}

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError";
}

export async function pickRootFolder(): Promise<FileSystemDirectoryHandle | null> {
  if (!canPickFolder()) return null;
  const attempts: DirectoryPickerOptions[] = [
    { id: "pose-library", mode: "read", startIn: "documents" },
    { mode: "read" },
  ];
  let lastError: unknown;
  for (const options of attempts) {
    try {
      const handle = await window.showDirectoryPicker(options);
      await saveHandle(handle);
      return handle;
    } catch (error) {
      if (isAbortError(error)) return null;
      lastError = error;
    }
  }
  throw lastError instanceof Error
    ? lastError
    : new Error("Could not open that folder.");
}

type RawImage = {
  id: string;
  folder: string;
  name: string;
};

function mimeFromName(name: string): string {
  const ext = name.slice(name.lastIndexOf(".") + 1).toLowerCase();
  if (ext === "jpg" || ext === "jpeg") return "image/jpeg";
  if (ext === "png") return "image/png";
  if (ext === "webp") return "image/webp";
  if (ext === "gif") return "image/gif";
  if (ext === "avif") return "image/avif";
  return "application/octet-stream";
}

async function readImageUrl(
  root: FileSystemDirectoryHandle,
  folder: string,
  name: string,
): Promise<string> {
  const dir =
    folder === ROOT_FOLDER ? root : await root.getDirectoryHandle(folder);
  const fileHandle = await dir.getFileHandle(name);
  const file = await fileHandle.getFile();
  const type = file.type.startsWith("image/") ? file.type : mimeFromName(name);
  const buffer = await file.arrayBuffer();
  return URL.createObjectURL(new Blob([buffer], { type }));
}

function toEntry(root: FileSystemDirectoryHandle, image: RawImage): ImageEntry {
  let cached: string | null = null;
  return {
    id: image.id,
    folder: image.folder,
    name: image.name,
    load: async () => {
      if (!cached) cached = await readImageUrl(root, image.folder, image.name);
      return {
        url: cached,
        revoke: () => undefined,
      };
    },
  };
}

export async function scanFolders(
  root: FileSystemDirectoryHandle,
): Promise<FolderInfo[]> {
  const folders: FolderInfo[] = [];
  const rootImages: RawImage[] = [];

  for await (const entry of root.values()) {
    if (entry.name.startsWith(".")) continue;
    if (entry.name === PROGRESS_FILE) continue;

    if (entry.kind === "file") {
      if (isImageName(entry.name)) {
        rootImages.push({
          id: `${root.name}/${entry.name}`,
          folder: ROOT_FOLDER,
          name: entry.name,
        });
      }
      continue;
    }

    const dir = entry as FileSystemDirectoryHandle;
    const images: RawImage[] = [];
    for await (const child of dir.values()) {
      if (child.kind !== "file") continue;
      if (child.name.startsWith(".")) continue;
      if (!isImageName(child.name)) continue;
      images.push({
        id: `${root.name}/${dir.name}/${child.name}`,
        folder: dir.name,
        name: child.name,
      });
    }
    if (images.length > 0) {
      folders.push({
        name: dir.name,
        images: images.map((image) => toEntry(root, image)),
      });
    }
  }

  if (rootImages.length > 0) {
    folders.push({
      name: ROOT_FOLDER,
      images: rootImages.map((image) => toEntry(root, image)),
    });
  }

  folders.sort((a, b) => {
    if (a.name === ROOT_FOLDER) return -1;
    if (b.name === ROOT_FOLDER) return 1;
    return a.name.localeCompare(b.name);
  });

  return folders;
}

export function parseProgress(data: unknown): ProgressFile {
  if (!data || typeof data !== "object") return emptyProgress();
  const seen = (data as { seen?: unknown }).seen;
  if (!seen || typeof seen !== "object") return emptyProgress();
  const next: Record<string, string> = {};
  for (const [key, value] of Object.entries(seen as Record<string, unknown>)) {
    if (typeof value === "string") next[key] = value;
  }
  return { version: 1, seen: next };
}

export async function fetchProgress(): Promise<ProgressFile> {
  const response = await fetch("/api/progress");
  if (!response.ok) throw new Error("Could not read drawing-progress.json.");
  return parseProgress(await response.json());
}

export async function saveProgress(progress: ProgressFile): Promise<void> {
  const response = await fetch("/api/progress", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(progress, null, 2),
  });
  if (!response.ok) throw new Error("Could not save drawing-progress.json.");
}

export function keysForFolder(folder: FolderInfo): string[] {
  return folder.images.map((image) => image.id);
}

export function resetFolderProgress(
  progress: ProgressFile,
  folder: FolderInfo,
): ProgressFile {
  const remove = new Set(keysForFolder(folder));
  const seen: Record<string, string> = {};
  for (const [key, value] of Object.entries(progress.seen)) {
    if (!remove.has(key)) seen[key] = value;
  }
  return { version: 1, seen };
}

export function selectedImages(
  folders: FolderInfo[],
  selected: string[],
): ImageEntry[] {
  const set = new Set(selected);
  return folders.filter((folder) => set.has(folder.name)).flatMap((folder) => folder.images);
}
