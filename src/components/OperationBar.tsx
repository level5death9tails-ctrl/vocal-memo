import type { NoteEvent } from "../types/score";
import { durationLabels, durationOptions } from "../utils/music";

type OperationBarProps = {
  selectedEvent: NoteEvent | null;
  canUndo: boolean;
  onUndo: () => void;
  onDelete: () => void;
  onChangeDuration: (duration: NoteEvent["duration"]) => void;
};

export function OperationBar({ selectedEvent, canUndo, onUndo, onDelete, onChangeDuration }: OperationBarProps) {
  return (
    <section className="no-print flex shrink-0 items-center gap-2 rounded-2xl border border-slate-700/80 bg-slate-900/70 px-3 py-2 shadow-panel backdrop-blur">
      <button
        className="tap-target rounded-xl border border-slate-700 bg-slate-800 px-4 font-semibold text-slate-100 transition hover:border-slate-500 disabled:cursor-not-allowed disabled:opacity-40"
        disabled={!canUndo}
        onClick={onUndo}
        type="button"
      >
        Undo
      </button>

      <button
        className="tap-target rounded-xl border border-slate-700 bg-slate-800 px-4 font-semibold text-slate-100 transition hover:border-slate-500 disabled:cursor-not-allowed disabled:opacity-40"
        disabled={!selectedEvent}
        onClick={onDelete}
        type="button"
      >
        削除
      </button>

      <div className="flex min-w-0 flex-wrap items-center gap-2">
        {durationOptions.map((duration) => (
          <button
            key={duration}
            className={[
              "tap-target rounded-xl px-3 font-semibold transition",
              selectedEvent
                ? selectedEvent.duration === duration
                  ? "border border-amber-300 bg-amber-400 text-slate-950"
                  : "border border-slate-700 bg-slate-800 text-slate-100 hover:border-slate-500"
                : "border border-slate-700 bg-slate-800 text-slate-100 opacity-40",
            ].join(" ")}
            disabled={!selectedEvent}
            onClick={() => onChangeDuration(duration)}
            type="button"
          >
            {durationLabels[duration]}
          </button>
        ))}
      </div>
    </section>
  );
}
