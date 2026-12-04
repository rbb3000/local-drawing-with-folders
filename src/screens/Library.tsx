import type { CSSProperties } from "react";
import { plural } from "../lib/format";
import { folderLabel, percentSeen, seenCount, type FolderInfo, type ProgressFile } from "../lib/types";

type LibraryProps = {
  status: "loading" | "need-folder" | "need-permission" | "ready";
  rootName: string;
  folders: FolderInfo[];
  progress: ProgressFile;
  selected: string[];
  error: string | null;
  onChooseFolder: () => void;
  onReconnect: () => void;
  onToggle: (name: string) => void;
  onSelectAll: () => void;
  onSelectNone: () => void;
  onResetFolder: (folder: FolderInfo) => void;
  onStart: () => void;
};

export function Library({
  status,
  rootName,
  folders,
  progress,
  selected,
  error,
  onChooseFolder,
  onReconnect,
  onToggle,
  onSelectAll,
  onSelectNone,
  onResetFolder,
  onStart,
}: LibraryProps) {
  const selectedSet = new Set(selected);
  const selectedFolders = folders.filter((folder) => selectedSet.has(folder.name));
  const selectedImageCount = selectedFolders.reduce(
    (sum, folder) => sum + folder.images.length,
    0,
  );
  const allSelected = folders.length > 0 && selected.length === folders.length;

  return (
    <div className="page">
      <header className="masthead">
        <p className="eyebrow">Local studio</p>
        <h1>Pose</h1>
        <p className="lede">
          Grant view access to a folder on this computer. Pictures stay there
          and are never edited. Seen poses are tagged by filename in this
          project’s <code>drawing-progress.json</code>.
        </p>
      </header>

      {error ? <p className="banner">{error}</p> : null}

      {status === "loading" ? <p className="muted">Restoring your last folder…</p> : null}

      <div className="welcome">
        <button className="btn primary choose" type="button" onClick={onChooseFolder}>
          Choose a folder
        </button>
        {status === "need-permission" ? (
          <button className="btn ghost" type="button" onClick={onReconnect}>
            Reconnect {rootName}
          </button>
        ) : null}
      </div>

      {status === "ready" ? (
        <>
          <div className="library-toolbar">
            <div>
              <p className="eyebrow">Library</p>
              <h2>{rootName}</h2>
            </div>
          </div>

          {folders.length === 0 ? (
            <p className="muted">
              No images found. Put jpg, png, webp, gif, or avif files in this
              folder or in folders inside it.
            </p>
          ) : (
            <>
              <div className="select-row">
                <button className="text-btn" type="button" onClick={allSelected ? onSelectNone : onSelectAll}>
                  {allSelected ? "Select none" : "Select all folders"}
                </button>
              </div>
              <ul className="folder-list">
                {folders.map((folder) => {
                  const seen = seenCount(folder, progress.seen);
                  const total = folder.images.length;
                  const percent = percentSeen(folder, progress.seen);
                  const finished = total > 0 && seen === total;
                  const checked = selectedSet.has(folder.name);
                  return (
                    <li key={folder.name} className={finished ? "folder-row done" : "folder-row"}>
                      <label className="folder-main">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => onToggle(folder.name)}
                        />
                        <span className="folder-copy">
                          <span className="folder-name">
                            {folderLabel(folder.name, rootName)}
                            {finished ? <span className="done-mark">Finished</span> : null}
                          </span>
                          <span className="folder-meta">
                            {seen} / {total} seen · {percent}%
                          </span>
                        </span>
                      </label>
                      <div
                        className="bar"
                        style={{ "--pct": `${percent}%` } as CSSProperties}
                        aria-hidden="true"
                      />
                      {seen > 0 ? (
                        <button
                          className="text-btn reset"
                          type="button"
                          onClick={() => {
                            const ok = window.confirm(
                              `Clear seen history for ${folderLabel(folder.name, rootName)}?`,
                            );
                            if (ok) onResetFolder(folder);
                          }}
                        >
                          Reset
                        </button>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </>
          )}

          <div className="start-bar">
            <p>
              {selectedFolders.length === 0
                ? "Select one or more folders."
                : `${plural(selectedFolders.length, "folder", "folders")} · ${plural(selectedImageCount, "image", "images")}`}
            </p>
            <button
              className="btn primary"
              type="button"
              disabled={selectedImageCount === 0}
              onClick={onStart}
            >
              Start
            </button>
          </div>
        </>
      ) : null}
    </div>
  );
}
