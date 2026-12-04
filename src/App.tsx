import { useMemo, useState } from "react";
import { selectedImages } from "./lib/library";
import { buildSession, loadSavedRounds, saveRounds } from "./lib/session";
import type { RoundInput, SessionPlan } from "./lib/types";
import { useLibrary } from "./lib/useLibrary";
import { Library } from "./screens/Library";
import { Session } from "./screens/Session";
import { Setup } from "./screens/Setup";

type Screen = "library" | "setup" | "session";

export default function App() {
  const library = useLibrary();
  const [screen, setScreen] = useState<Screen>("library");
  const [selected, setSelected] = useState<string[]>([]);
  const [rounds, setRounds] = useState<RoundInput[]>(() => loadSavedRounds());
  const [sessionPlan, setSessionPlan] = useState<SessionPlan | null>(null);

  const pool = useMemo(
    () => selectedImages(library.folders, selected),
    [library.folders, selected],
  );

  const plan = useMemo(
    () => buildSession(pool, library.progress.seen, rounds),
    [library.progress.seen, pool, rounds],
  );

  const unseenCount = pool.filter((image) => !(image.id in library.progress.seen)).length;

  function syncSelection(folders: typeof library.folders, previous: string[]) {
    const names = new Set(folders.map((folder) => folder.name));
    const kept = previous.filter((name) => names.has(name));
    if (kept.length > 0) return kept;
    return folders.map((folder) => folder.name);
  }

  const folderKey = library.folders.map((folder) => folder.name).join("|");
  const [lastFolderKey, setLastFolderKey] = useState("");
  if (folderKey !== lastFolderKey) {
    setLastFolderKey(folderKey);
    setSelected(syncSelection(library.folders, selected));
  }

  function onToggle(name: string) {
    setSelected((current) =>
      current.includes(name)
        ? current.filter((item) => item !== name)
        : [...current, name],
    );
  }

  function onChangeRound(index: number, field: keyof RoundInput, value: number) {
    const parsed = Number.isFinite(value)
      ? value
      : field === "count"
        ? 0
        : 1;
    const clamped = field === "count" ? Math.max(0, parsed) : Math.max(1, parsed);
    setRounds((current) => {
      const next = current.map((round, roundIndex) =>
        roundIndex === index ? { ...round, [field]: clamped } : round,
      );
      saveRounds(next);
      return next;
    });
  }

  async function returnToSetup() {
    setSessionPlan(null);
    setScreen("setup");
    await library.refresh();
  }

  async function returnToLibrary() {
    setSessionPlan(null);
    setScreen("library");
    await library.refresh();
  }

  if (screen === "session" && sessionPlan) {
    return (
      <Session
        plan={sessionPlan}
        onMarkSeen={library.markSeen}
        onLeave={() => {
          void returnToSetup();
        }}
        onDone={() => {
          void returnToLibrary();
        }}
      />
    );
  }

  if (screen === "setup") {
    return (
      <Setup
        rounds={rounds}
        plan={plan}
        unseenCount={unseenCount}
        poolCount={pool.length}
        onChange={onChangeRound}
        onBack={() => setScreen("library")}
        onBegin={() => {
          saveRounds(rounds);
          const next = buildSession(pool, library.progress.seen, rounds);
          if (next.actualCount === 0) return;
          setSessionPlan(next);
          setScreen("session");
        }}
      />
    );
  }

  return (
    <Library
      status={library.status}
      rootName={library.rootName}
      folders={library.folders}
      progress={library.progress}
      selected={selected}
      error={library.error}
      onChooseFolder={() => {
        void library.chooseFolder();
      }}
      onReconnect={() => {
        void library.reconnect();
      }}
      onToggle={onToggle}
      onSelectAll={() => setSelected(library.folders.map((folder) => folder.name))}
      onSelectNone={() => setSelected([])}
      onResetFolder={library.resetFolder}
      onStart={() => setScreen("setup")}
    />
  );
}
