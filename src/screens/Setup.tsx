import { formatDuration, plural } from "../lib/format";
import { planDuration } from "../lib/session";
import type { RoundInput, SessionPlan } from "../lib/types";

type SetupProps = {
  rounds: RoundInput[];
  plan: SessionPlan;
  unseenCount: number;
  poolCount: number;
  onChange: (index: number, field: keyof RoundInput, value: number) => void;
  onBack: () => void;
  onBegin: () => void;
};

export function Setup({
  rounds,
  plan,
  unseenCount,
  poolCount,
  onChange,
  onBack,
  onBegin,
}: SetupProps) {
  return (
    <div className="page setup-page">
      <button className="btn ghost" type="button" onClick={onBack}>
        Back
      </button>
      <header className="masthead compact">
        <p className="eyebrow">Session</p>
        <h1>How long will you draw?</h1>
        <p className="lede">
          {unseenCount} not yet seen of {plural(poolCount, "image", "images")} in
          the folders you picked. Unseen poses go first.
        </p>
      </header>

      <ol className="round-list">
        {rounds.map((round, index) => (
          <li key={index} className="round-card">
            <p className="round-label">Round {index + 1}</p>
            <div className="round-fields">
              <label>
                <span>Poses</span>
                <input
                  type="number"
                  min={0}
                  step={1}
                  value={round.count}
                  onChange={(event) =>
                    onChange(index, "count", Number(event.target.value))
                  }
                />
              </label>
              <label>
                <span>Seconds each</span>
                <input
                  type="number"
                  min={1}
                  step={1}
                  value={round.seconds}
                  onChange={(event) =>
                    onChange(index, "seconds", Number(event.target.value))
                  }
                />
              </label>
            </div>
            <p className="muted small">
              {round.count === 0
                ? "Skipped"
                : `${plural(round.count, "pose", "poses")} · ${round.seconds}s`}
            </p>
          </li>
        ))}
      </ol>

      <div className="plan-notes">
        {plan.actualCount === 0 ? (
          <p className="banner">Add at least one drawing to a round.</p>
        ) : null}
        {plan.truncated ? (
          <p className="banner">
            Only {plan.actualCount} images in this selection, so the session is
            shortened from {plan.requestedCount}.
          </p>
        ) : null}
        {plan.seenReused > 0 ? (
          <p className="banner quiet">
            {plural(plan.seenReused, "pose", "poses")} will be ones you have
            already seen.
          </p>
        ) : null}
        {plan.actualCount > 0 ? (
          <p className="total">
            {plural(plan.actualCount, "pose", "poses")} ·{" "}
            {formatDuration(planDuration(plan))}
          </p>
        ) : null}
      </div>

      <button
        className="btn primary wide"
        type="button"
        disabled={plan.actualCount === 0}
        onClick={onBegin}
      >
        Begin session
      </button>
    </div>
  );
}
