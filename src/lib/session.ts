import type {
  ImageEntry,
  RoundInput,
  SessionPlan,
  SessionPose,
  SessionRound,
} from "./types";

export const DEFAULT_ROUNDS: RoundInput[] = [
  { count: 3, seconds: 30 },
  { count: 6, seconds: 120 },
  { count: 2, seconds: 300 },
];

const ROUNDS_KEY = "pose-drawing-rounds-v3";

export function shuffle<T>(items: T[]): T[] {
  const next = [...items];
  for (let i = next.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const current = next[i];
    next[i] = next[j] as T;
    next[j] = current as T;
  }
  return next;
}

export function normalizeRounds(rounds: RoundInput[]): RoundInput[] {
  return rounds.slice(0, 3).map((round) => ({
    count: Math.max(0, Math.floor(Number(round.count) || 0)),
    seconds: Math.max(1, Math.floor(Number(round.seconds) || 1)),
  }));
}

export function loadSavedRounds(): RoundInput[] {
  try {
    const raw = localStorage.getItem(ROUNDS_KEY);
    if (!raw) return DEFAULT_ROUNDS.map((round) => ({ ...round }));
    const parsed = JSON.parse(raw) as RoundInput[];
    if (!Array.isArray(parsed) || parsed.length !== 3) {
      return DEFAULT_ROUNDS.map((round) => ({ ...round }));
    }
    return normalizeRounds(parsed);
  } catch {
    return DEFAULT_ROUNDS.map((round) => ({ ...round }));
  }
}

export function saveRounds(rounds: RoundInput[]): void {
  localStorage.setItem(ROUNDS_KEY, JSON.stringify(normalizeRounds(rounds)));
}

export function buildSession(
  images: ImageEntry[],
  seen: Record<string, string>,
  rounds: RoundInput[],
): SessionPlan {
  const normalized = normalizeRounds(rounds);
  const requestedCount = normalized.reduce((sum, round) => sum + round.count, 0);
  const unseen = shuffle(images.filter((image) => !(image.id in seen)));
  const already = shuffle(images.filter((image) => image.id in seen));
  const pool = [...unseen, ...already];

  let offset = 0;
  const built: SessionRound[] = [];
  let unseenUsed = 0;
  let seenReused = 0;

  for (const round of normalized) {
    if (round.count <= 0) continue;
    const take = pool.slice(offset, offset + round.count);
    offset += take.length;
    if (take.length === 0) continue;
    for (const image of take) {
      if (image.id in seen) seenReused += 1;
      else unseenUsed += 1;
    }
    built.push({ seconds: round.seconds, images: take });
  }

  return {
    rounds: built,
    requestedCount,
    actualCount: built.reduce((sum, round) => sum + round.images.length, 0),
    unseenUsed,
    seenReused,
    truncated: requestedCount > pool.length,
  };
}

export function queuePoses(plan: SessionPlan): SessionPose[] {
  return plan.rounds.flatMap((round) =>
    round.images.map((image) => ({ image, seconds: round.seconds })),
  );
}

export function planDuration(plan: SessionPlan): number {
  return queuePoses(plan).reduce((sum, pose) => sum + pose.seconds, 0);
}
