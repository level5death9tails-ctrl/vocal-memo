import { keySignatureOptions, timeSignatureOptions } from "../utils/music";
import type { ScoreState } from "../types/score";

type HeaderProps = {
  title: string;
  keySignature: ScoreState["keySignature"];
  timeSignature: ScoreState["timeSignature"];
  paletteSide: "left" | "right";
  onTitleChange: (value: string) => void;
  onKeySignatureChange: (value: ScoreState["keySignature"]) => void;
  onTimeSignatureChange: (value: ScoreState["timeSignature"]) => void;
  onSave: () => void;
  onPrint: () => void;
  onTogglePaletteSide: () => void;
};

export function Header({
  title,
  keySignature,
  timeSignature,
  paletteSide,
  onTitleChange,
  onKeySignatureChange,
  onTimeSignatureChange,
  onSave,
  onPrint,
  onTogglePaletteSide,
}: HeaderProps) {
  const activeTime = `${timeSignature.beats}/${timeSignature.beatType}`;

  return (
    <header className="no-print shrink-0 border-b border-slate-700/70 bg-slate-950/80 px-3 py-2 backdrop-blur">
      <div className="flex min-h-20 items-center gap-2 overflow-x-auto">
        <div className="min-w-[220px] flex-1">
          <label className="mb-1 block text-xs font-medium uppercase tracking-[0.18em] text-slate-400">
            曲タイトル
          </label>
          <input
            className="tap-target w-full rounded-xl border border-slate-700 bg-slate-900/80 px-3 text-lg text-slate-100 outline-none transition focus:border-amber-400 focus:ring-2 focus:ring-amber-400/30"
            value={title}
            onChange={(event) => onTitleChange(event.target.value)}
          />
        </div>

        <div className="min-w-[120px]">
          <label className="mb-1 block text-xs font-medium uppercase tracking-[0.18em] text-slate-400">
            調号
          </label>
          <select
            className="tap-target rounded-xl border border-slate-700 bg-slate-900/80 px-3 text-base text-slate-100 outline-none transition focus:border-amber-400 focus:ring-2 focus:ring-amber-400/30"
            value={keySignature}
            onChange={(event) => onKeySignatureChange(event.target.value as ScoreState["keySignature"])}
          >
            {keySignatureOptions.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </div>

        <div className="min-w-[140px]">
          <label className="mb-1 block text-xs font-medium uppercase tracking-[0.18em] text-slate-400">
            拍子
          </label>
          <select
            className="tap-target rounded-xl border border-slate-700 bg-slate-900/80 px-3 text-base text-slate-100 outline-none transition focus:border-amber-400 focus:ring-2 focus:ring-amber-400/30"
            value={activeTime}
            onChange={(event) => {
              const selected = timeSignatureOptions.find((item) => item.label === event.target.value);
              if (selected) {
                onTimeSignatureChange({ beats: selected.beats, beatType: selected.beatType });
              }
            }}
          >
            {timeSignatureOptions.map((option) => (
              <option key={option.label} value={option.label}>
                {option.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-end gap-2">
          <button
            className="tap-target rounded-xl bg-amber-400 px-4 font-semibold text-slate-950 transition hover:bg-amber-300"
            onClick={onSave}
            type="button"
          >
            保存
          </button>
          <button
            className="tap-target rounded-xl border border-slate-700 bg-slate-900/80 px-4 font-semibold text-slate-100 transition hover:border-slate-500 hover:bg-slate-800"
            onClick={onPrint}
            type="button"
          >
            印刷
          </button>
          <button
            className="tap-target rounded-xl border border-slate-700 bg-slate-900/80 px-4 font-semibold text-slate-100 transition hover:border-slate-500 hover:bg-slate-800"
            onClick={onTogglePaletteSide}
            type="button"
          >
            {paletteSide === "left" ? "パレット右" : "パレット左"}
          </button>
        </div>
      </div>
    </header>
  );
}
