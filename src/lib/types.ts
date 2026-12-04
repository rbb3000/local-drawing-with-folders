export const ROOT_FOLDER = "__root__";
export const PROGRESS_FILE = "drawing-progress.json";
export const IMAGE_EXTENSIONS = new Set([
  "jpg",
  "jpeg",
  "png",
  "webp",
  "gif",
  "avif",
]);

export type LoadedImage = {
  url: string;
  revoke: () => void;
};

export type ImageEntry = {
  id: string;
  folder: string;
  name: string;
  load: () => Promise<LoadedImage>;
};

export type FolderInfo = {
  name: string;
  images: ImageEntry[];
};

export type ProgressFile = {
  version: 1;
  seen: Record<string, string>;
};

export type RoundInput = {
  count: number;
  seconds: number;
};

export type SessionRound = {
  seconds: number;
  images: ImageEntry[];
};

export type SessionPose = {
  image: ImageEntry;
  seconds: number;
};

export type SessionPlan = {
  rounds: SessionRound[];
  requestedCount: number;
  actualCount: number;
  unseenUsed: number;
  seenReused: number;
  truncated: boolean;
};

export function emptyProgress(): ProgressFile {
  return { version: 1, seen: {} };
}

export function isImageName(name: string): boolean {
  const dot = name.lastIndexOf(".");
  if (dot < 0) return false;
  return IMAGE_EXTENSIONS.has(name.slice(dot + 1).toLowerCase());
}

export function folderLabel(name: string, rootName: string): string {
  if (name === ROOT_FOLDER) return `${rootName} (this folder)`;
  return name;
}

export function seenCount(folder: FolderInfo, seen: Record<string, string>): number {
  let n = 0;
  for (const image of folder.images) {
    if (image.id in seen) n += 1;
  }
  return n;
}

export function percentSeen(folder: FolderInfo, seen: Record<string, string>): number {
  if (folder.images.length === 0) return 0;
  return Math.round((100 * seenCount(folder, seen)) / folder.images.length);
}
