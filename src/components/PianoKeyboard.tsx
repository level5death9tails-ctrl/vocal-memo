import { useState } from "react";
import type { NoteEvent } from "../types/score";
import { buildKeyboardKeys, displayPitchLabel } from "../utils/music";

type PianoKeyboardProps = {
  selectedDuration: NoteEvent["duration"];
  restMode: boolean;
  onAddEvent: (pitch: string[]) => void;
};

const keyboardKeys = buildKeyboardKeys();
const whiteKeys = keyboardKeys.filter((key) => !key.black);
const blackKeys = keyboardKeys.filter((key) => key.black);

const blackKeyPositions: Record<string, number> = {
  "C#3": (0 + 1) * (100 / 14),
  "D#3": (1 + 1) * (100 / 14),
  "F#3": (3 + 1) * (100 / 14),
  "G#3": (4 + 1) * (100 / 14),
  "A#3": (5 + 1) * (100 / 14),
  "C#4": (7 + 1) * (100 / 14),
  "D#4": (8 + 1) * (100 / 14),
  "F#4": (10 + 1) * (100 / 14),
  "G#4": (11 + 1) * (100 / 14),
  "A#4": (12 + 1) * (100 / 14),
};

export function PianoKeyboard({ selectedDuration, restMode, onAddEvent }: PianoKeyboardProps) {
  const [pressedPitches, setPressedPitches] = useState<Set<string>>(() => new Set());

  const addPressedPitch = (pitch: string) => {
    setPressedPitches((current) => {
      const next = new Set(current);
      next.add(pitch);
      return next;
    });
  };

  const flushPressedPitches = () => {
    setPressedPitches((current) => {
      if (current.size === 0) {
        return current;
      }

      onAddEvent([...current]);
      return new Set();
    });
  };

  return (
    <section className="no-print flex min-h-0 flex-col overflow-hidden rounded-2xl border border-slate-700/80 bg-slate-900/70 shadow-panel">
      <div className="flex items-center justify-between border-b border-slate-700/70 px-3 py-2">
        <div className="text-sm font-semibold text-slate-200">Piano Keyboard</div>
        <div className="text-xs text-slate-400">{restMode ? "Rest mode" : `Duration: ${selectedDuration}`}</div>
      </div>

      <div className="relative flex min-h-0 flex-1 select-none overflow-hidden bg-slate-200">
        <div className="relative flex h-full w-full">
          {whiteKeys.map((key) => (
            <button
              key={key.pitch}
              className="relative flex h-full flex-1 items-end justify-center border-r border-slate-300 bg-gradient-to-b from-white to-slate-100 pb-2 text-xs font-semibold text-slate-700 transition active:bg-amber-100"
              onPointerDown={(event) => {
                event.preventDefault();
                if (!restMode) {
                  addPressedPitch(key.pitch);
                }
              }}
              onPointerUp={() => {
                if (!restMode) {
                  flushPressedPitches();
                }
              }}
              onPointerLeave={() => {
                if (!restMode) {
                  flushPressedPitches();
                }
              }}
              type="button"
            >
              <span className="pointer-events-none whitespace-nowrap">{displayPitchLabel(key.pitch)}</span>
            </button>
          ))}
        </div>

        <div className="pointer-events-none absolute inset-0">
          {blackKeys.map((key) => (
            <button
              key={key.pitch}
              className="pointer-events-auto absolute top-0 z-10 flex h-[62%] w-[3.9%] -translate-x-1/2 items-end justify-center rounded-b-xl bg-slate-950 pb-2 text-[11px] font-semibold text-slate-100 shadow-lg transition active:bg-amber-500"
              onPointerDown={(event) => {
                event.preventDefault();
                if (!restMode) {
                  addPressedPitch(key.pitch);
                }
              }}
              onPointerUp={() => {
                if (!restMode) {
                  flushPressedPitches();
                }
              }}
              onPointerLeave={() => {
                if (!restMode) {
                  flushPressedPitches();
                }
              }}
              style={{ left: `${blackKeyPositions[key.pitch]}%` }}
              type="button"
            >
              <span className="pointer-events-none whitespace-nowrap">{displayPitchLabel(key.pitch)}</span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
