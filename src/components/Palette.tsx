import type { NoteEvent } from "../types/score";
import { durationLabels, paletteLabels } from "../utils/music";

type PaletteSide = "left" | "right";

type PaletteProps = {
  selectedDuration: NoteEvent["duration"];
  restMode: boolean;
  paletteSide: PaletteSide;
  onSelectDuration: (duration: NoteEvent["duration"]) => void;
  onToggleRest: () => void;
};

function WholeNoteIcon() {
  return (
    <svg viewBox="0 0 64 64" className="h-10 w-10">
      <ellipse cx="28" cy="34" rx="12" ry="8" fill="none" stroke="currentColor" strokeWidth="4" />
      <path d="M40 18v24" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}

function HalfNoteIcon() {
  return (
    <svg viewBox="0 0 64 64" className="h-10 w-10">
      <ellipse cx="26" cy="34" rx="11" ry="8" fill="none" stroke="currentColor" strokeWidth="4" />
      <path d="M37 14v30" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}

function QuarterNoteIcon() {
  return (
    <svg viewBox="0 0 64 64" className="h-10 w-10">
      <ellipse cx="26" cy="34" rx="11" ry="8" fill="currentColor" />
      <path d="M37 12v32" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}

function EighthNoteIcon() {
  return (
    <svg viewBox="0 0 64 64" className="h-10 w-10">
      <ellipse cx="25" cy="34" rx="10" ry="8" fill="currentColor" />
      <path d="M35 12v30" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
      <path d="M35 14c10 2 12 8 10 15c-5-4-8-5-10-5" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function SixteenthNoteIcon() {
  return (
    <svg viewBox="0 0 64 64" className="h-10 w-10">
      <ellipse cx="24" cy="34" rx="10" ry="8" fill="currentColor" />
      <path d="M34 12v30" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
      <path d="M34 14c10 2 12 8 10 15c-5-4-8-5-10-5" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M34 24c10 2 12 8 10 15c-5-4-8-5-10-5" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function RestIcon() {
  return (
    <svg viewBox="0 0 64 64" className="h-10 w-10">
      <path
        d="M18 14h14l-6 10l12 10l-6 10h14"
        fill="none"
        stroke="currentColor"
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function IconForDuration({ duration }: { duration: NoteEvent["duration"] }) {
  switch (duration) {
    case "1":
      return <WholeNoteIcon />;
    case "2":
      return <HalfNoteIcon />;
    case "4":
      return <QuarterNoteIcon />;
    case "8":
      return <EighthNoteIcon />;
    case "16":
      return <SixteenthNoteIcon />;
    default:
      return null;
  }
}

export function Palette({
  selectedDuration,
  restMode,
  paletteSide,
  onSelectDuration,
  onToggleRest,
}: PaletteProps) {
  return (
    <aside
      className={[
        "no-print flex h-full w-28 shrink-0 flex-col gap-2 border-slate-700/80 bg-slate-950/70 p-2 backdrop-blur",
        paletteSide === "left" ? "border-r" : "border-l",
      ].join(" ")}
    >
      <div className="rounded-2xl border border-slate-700/70 bg-slate-900/70 p-2 shadow-panel">
        <div className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">
          パレット
        </div>
        <div className="flex flex-col gap-2">
          {(["1", "2", "4", "8", "16"] as NoteEvent["duration"][]).map((duration) => {
            const active = !restMode && selectedDuration === duration;
            return (
              <button
                key={duration}
                className={[
                  "tap-target flex flex-col items-center justify-center rounded-2xl border px-2 py-2 text-xs font-semibold transition",
                  active
                    ? "border-amber-300 bg-amber-400 text-slate-950"
                    : "border-slate-700 bg-slate-800 text-slate-100 hover:border-slate-500",
                ].join(" ")}
                onClick={() => onSelectDuration(duration)}
                type="button"
              >
                <span className="mb-1">
                  <IconForDuration duration={duration} />
                </span>
                <span>{durationLabels[duration]}</span>
              </button>
            );
          })}

          <button
            className={[
              "tap-target flex flex-col items-center justify-center rounded-2xl border px-2 py-2 text-xs font-semibold transition",
              restMode
                ? "border-amber-300 bg-amber-400 text-slate-950"
                : "border-slate-700 bg-slate-800 text-slate-100 hover:border-slate-500",
            ].join(" ")}
            onClick={onToggleRest}
            type="button"
          >
            <span className="mb-1">
              <RestIcon />
            </span>
            <span>{paletteLabels.rest}</span>
          </button>
        </div>
      </div>
    </aside>
  );
}
