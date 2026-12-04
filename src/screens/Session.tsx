import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { formatClock, formatDuration, plural } from "../lib/format";
import { planDuration, queuePoses } from "../lib/session";
import type { LoadedImage, SessionPlan } from "../lib/types";

type SessionProps = {
  plan: SessionPlan;
  onMarkSeen: (id: string) => void;
  onLeave: () => void;
  onDone: () => void;
};

export function Session({ plan, onMarkSeen, onLeave, onDone }: SessionProps) {
  const poses = useMemo(() => queuePoses(plan), [plan]);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [remainingMs, setRemainingMs] = useState(
    (poses[0]?.seconds ?? 0) * 1000,
  );
  const [loaded, setLoaded] = useState<LoadedImage | null>(null);
  const [failed, setFailed] = useState(false);
  const [finished, setFinished] = useState(poses.length === 0);

  const indexRef = useRef(index);
  const pausedRef = useRef(paused);
  const remainingRef = useRef(remainingMs);
  const markSeenRef = useRef(onMarkSeen);
  const finishedRef = useRef(finished);
  indexRef.current = index;
  pausedRef.current = paused;
  remainingRef.current = remainingMs;
  markSeenRef.current = onMarkSeen;
  finishedRef.current = finished;

  const current = poses[index];
  const nextPose = poses[index + 1];

  const goTo = useCallback(
    (nextIndex: number, keepPaused: boolean) => {
      if (nextIndex < 0) return;
      if (nextIndex >= poses.length) {
        setFinished(true);
        setPaused(false);
        return;
      }
      const pose = poses[nextIndex];
      if (!pose) return;
      setIndex(nextIndex);
      setRemainingMs(pose.seconds * 1000);
      if (!keepPaused) setPaused(false);
    },
    [poses],
  );

  const goNext = useCallback(() => {
    goTo(indexRef.current + 1, pausedRef.current);
  }, [goTo]);

  const goPrev = useCallback(() => {
    goTo(indexRef.current - 1, pausedRef.current);
  }, [goTo]);

  useEffect(() => {
    if (finished) return;
    const image = poses[index]?.image;
    if (!image) return;
    let cancelled = false;
    let active: LoadedImage | null = null;
    setLoaded(null);
    setFailed(false);
    image
      .load()
      .then((result) => {
        if (cancelled) {
          result.revoke();
          return;
        }
        active = result;
        setLoaded(result);
        markSeenRef.current(image.id);
      })
      .catch((error: unknown) => {
        console.error(error);
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
      active?.revoke();
    };
  }, [finished, index, poses]);

  useEffect(() => {
    if (finished) return;
    const neighbors = [poses[index - 1]?.image, poses[index + 1]?.image].filter(
      (image): image is NonNullable<typeof image> => Boolean(image),
    );
    const loadedNeighbors: LoadedImage[] = [];
    let cancelled = false;
    for (const image of neighbors) {
      void image.load().then((result) => {
        if (cancelled) {
          result.revoke();
          return;
        }
        loadedNeighbors.push(result);
      });
    }
    return () => {
      cancelled = true;
      for (const item of loadedNeighbors) item.revoke();
    };
  }, [finished, index, poses]);

  useEffect(() => {
    if (finished || paused) return;
    const startedAt = performance.now();
    const initial = remainingRef.current;
    const id = window.setInterval(() => {
      const next = Math.max(0, initial - (performance.now() - startedAt));
      setRemainingMs(next);
      if (next <= 0) {
        window.clearInterval(id);
        queueMicrotask(() => {
          if (!finishedRef.current && !pausedRef.current) {
            goTo(indexRef.current + 1, false);
          }
        });
      }
    }, 100);
    return () => window.clearInterval(id);
  }, [finished, goTo, index, paused]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        if (finishedRef.current) onDone();
        else onLeave();
        return;
      }
      if (finishedRef.current) return;
      if (event.key === " " || event.code === "Space") {
        event.preventDefault();
        setPaused((value) => !value);
        return;
      }
      if (event.key === "ArrowRight") {
        event.preventDefault();
        goNext();
      }
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        goPrev();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [goNext, goPrev, onDone, onLeave]);

  if (finished) {
    return (
      <div className="session done">
        <p className="eyebrow">Session complete</p>
        <h1>{plural(plan.actualCount, "pose", "poses")}</h1>
        <p className="lede">{formatDuration(planDuration(plan))} of drawing.</p>
        <button className="btn primary" type="button" onClick={onDone}>
          Back to folders
        </button>
      </div>
    );
  }

  const secondsLeft = remainingMs / 1000;
  const urgent = secondsLeft <= 5;

  return (
    <div className={`session pose${paused ? " is-paused" : ""}`}>
      <div className="stage">
        {failed ? <p className="banner">This image could not be opened.</p> : null}
        {loaded ? (
          <img
            src={loaded.url}
            alt={current?.image.name ?? "Reference"}
            onError={() => setFailed(true)}
          />
        ) : (
          <div className="stage-wait" />
        )}
        {paused ? <div className="pause-veil">Paused</div> : null}
      </div>

      <p className={`clock${urgent ? " urgent" : ""}`}>
        {formatClock(secondsLeft)}
      </p>
      <footer className="session-bottom">
        <div className="session-actions">
          <button
            className="btn ghost"
            type="button"
            onClick={() => setPaused((value) => !value)}
          >
            {paused ? "Resume" : "Pause"}
          </button>
          <button
            className="btn ghost"
            type="button"
            disabled={index === 0}
            onClick={goPrev}
          >
            Back
          </button>
          <button className="btn ghost" type="button" onClick={goNext}>
            Next
          </button>
          <button className="btn ghost" type="button" onClick={onLeave}>
            Leave
          </button>
        </div>
        {nextPose ? (
          <p className="next-hint">next {formatClock(nextPose.seconds)}</p>
        ) : (
          <p className="next-hint">last pose</p>
        )}
      </footer>
    </div>
  );
}
