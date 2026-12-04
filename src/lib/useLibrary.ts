import { useCallback, useEffect, useRef, useState } from "react";
import {
  canPickFolder,
  ensurePermission,
  fetchProgress,
  getSavedHandle,
  pickRootFolder,
  resetFolderProgress,
  saveProgress,
  scanFolders,
} from "./library";
import {
  emptyProgress,
  type FolderInfo,
  type ProgressFile,
} from "./types";

export type LibraryStatus =
  | "loading"
  | "need-folder"
  | "need-permission"
  | "ready";

export function useLibrary() {
  const [status, setStatus] = useState<LibraryStatus>("loading");
  const [rootName, setRootName] = useState("");
  const [folders, setFolders] = useState<FolderInfo[]>([]);
  const [progress, setProgress] = useState<ProgressFile>(emptyProgress);
  const [error, setError] = useState<string | null>(null);

  const rootRef = useRef<FileSystemDirectoryHandle | null>(null);
  const progressRef = useRef(progress);
  const writeChain = useRef(Promise.resolve());

  progressRef.current = progress;

  const persist = useCallback(async (next: ProgressFile) => {
    await saveProgress(next);
  }, []);

  const queueWrite = useCallback(
    (next: ProgressFile) => {
      writeChain.current = writeChain.current
        .then(() => persist(next))
        .catch((err: unknown) => {
          setError(err instanceof Error ? err.message : "Could not save progress.");
        });
    },
    [persist],
  );

  const loadFromHandle = useCallback(async (handle: FileSystemDirectoryHandle) => {
    const [scanned, stored] = await Promise.all([
      scanFolders(handle),
      fetchProgress(),
    ]);
    rootRef.current = handle;
    setRootName(handle.name);
    setFolders(scanned);
    setProgress(stored);
    progressRef.current = stored;
    setStatus("ready");
    setError(null);
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function init() {
      if (!canPickFolder()) {
        setStatus("need-folder");
        return;
      }
      try {
        const handle = await getSavedHandle();
        if (cancelled) return;
        if (!handle) {
          setStatus("need-folder");
          return;
        }
        rootRef.current = handle;
        setRootName(handle.name);
        const allowed = await handle.queryPermission({ mode: "read" });
        if (cancelled) return;
        if (allowed === "granted") {
          await loadFromHandle(handle);
        } else {
          setStatus("need-permission");
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Could not restore the folder.");
          setStatus("need-folder");
        }
      }
    }

    void init();
    return () => {
      cancelled = true;
    };
  }, [loadFromHandle]);

  const chooseFolder = useCallback(async () => {
    setError(null);
    try {
      const handle = await pickRootFolder();
      if (!handle) {
        if (!canPickFolder()) {
          setError(
            "This browser cannot open a local folder. Use Chrome, Edge, or Brave, and allow file access when asked.",
          );
        }
        return;
      }
      const allowed = await ensurePermission(handle, "read");
      if (!allowed) {
        setError("View access is needed to display images from that folder.");
        return;
      }
      await loadFromHandle(handle);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not open that folder.");
    }
  }, [loadFromHandle]);

  const reconnect = useCallback(async () => {
    const handle = rootRef.current ?? (await getSavedHandle());
    if (!handle) {
      setStatus("need-folder");
      return;
    }
    setError(null);
    try {
      const allowed = await ensurePermission(handle, "read");
      if (!allowed) {
        setError("Permission is needed to continue with this folder.");
        setStatus("need-permission");
        return;
      }
      await loadFromHandle(handle);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not reconnect.");
    }
  }, [loadFromHandle]);

  const refresh = useCallback(async () => {
    const handle = rootRef.current;
    if (!handle) return;
    const [scanned, stored] = await Promise.all([
      scanFolders(handle),
      fetchProgress(),
    ]);
    setFolders(scanned);
    setProgress(stored);
    progressRef.current = stored;
  }, []);

  const markSeen = useCallback(
    (id: string) => {
      if (progressRef.current.seen[id]) return;
      const next: ProgressFile = {
        version: 1,
        seen: {
          ...progressRef.current.seen,
          [id]: new Date().toISOString(),
        },
      };
      progressRef.current = next;
      setProgress(next);
      queueWrite(next);
    },
    [queueWrite],
  );

  const resetFolder = useCallback(
    (folder: FolderInfo) => {
      const next = resetFolderProgress(progressRef.current, folder);
      progressRef.current = next;
      setProgress(next);
      queueWrite(next);
    },
    [queueWrite],
  );

  return {
    status,
    rootName,
    folders,
    progress,
    error,
    chooseFolder,
    reconnect,
    refresh,
    markSeen,
    resetFolder,
  };
}
