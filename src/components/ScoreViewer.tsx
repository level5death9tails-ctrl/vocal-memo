import { useEffect, useMemo, useRef, useState } from "react";
import { Accidental, Articulation, Formatter, Renderer, Stave, StaveNote } from "vexflow";
import type { NoteEvent, ScoreState } from "../types/score";
import { durationToBeats, durationToVexDuration, pitchToVexKey } from "../utils/music";

type HitTarget = {
  id: string;
  x: number;
  y: number;
  size: number;
};

type ScoreViewerProps = {
  events: ScoreState["events"];
  selectedEventId: string | null;
  timeSignature: ScoreState["timeSignature"];
  keySignature: ScoreState["keySignature"];
  onSelectEvent: (id: string | null) => void;
};

function createMeasureGroups(events: ScoreState["events"], capacity: number) {
  const measures: NoteEvent[][] = [];
  let current: NoteEvent[] = [];
  let used = 0;

  for (const event of events) {
    const beats = durationToBeats(event.duration);
    if (current.length > 0 && used + beats > capacity + 0.001) {
      measures.push(current);
      current = [];
      used = 0;
    }

    current.push(event);
    used += beats;

    if (used >= capacity - 0.001) {
      measures.push(current);
      current = [];
      used = 0;
    }
  }

  if (current.length > 0) {
    measures.push(current);
  }

  return measures;
}

function buildNote(event: NoteEvent) {
  const vexDuration = durationToVexDuration(event.duration, event.type === "rest");
  const note = new StaveNote({
    keys: event.type === "rest" ? ["b/4"] : event.pitch.map((pitch) => pitchToVexKey(pitch)),
    duration: vexDuration,
  });

  if (event.accidental && event.type === "note" && event.pitch.length > 0) {
    const accidental = event.accidental === "sharp" ? "#" : event.accidental === "flat" ? "b" : "n";
    note.addModifier(new Accidental(accidental), 0);
  }

  if (event.articulation) {
    const articulation =
      event.articulation === "staccato"
        ? "a."
        : event.articulation === "accent"
          ? "a>"
          : "a-";
    note.addModifier(new Articulation(articulation), 0);
  }

  note.setStyle({
    fillStyle: "#000000",
    strokeStyle: "#000000",
  });

  return note;
}

export function ScoreViewer({
  events,
  selectedEventId,
  timeSignature,
  keySignature,
  onSelectEvent,
}: ScoreViewerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const svgMountRef = useRef<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(0);
  const [targets, setTargets] = useState<HitTarget[]>([]);

  useEffect(() => {
    const element = containerRef.current;
    if (!element) {
      return undefined;
    }

    const update = () => setWidth(element.clientWidth);
    update();

    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", update);
      return () => window.removeEventListener("resize", update);
    }

    const observer = new ResizeObserver(() => update());
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const measures = useMemo(
    () => createMeasureGroups(events, timeSignature.beats * (4 / timeSignature.beatType)),
    [events, timeSignature.beats, timeSignature.beatType],
  );
  const selectedIndex = selectedEventId ? events.findIndex((event) => event.id === selectedEventId) : -1;
  const nextSelectedEventId = selectedIndex >= 0 ? events[selectedIndex + 1]?.id ?? null : null;

  useEffect(() => {
    const mount = svgMountRef.current;
    if (!mount || width <= 0) {
      setTargets([]);
      return;
    }

    mount.replaceChildren();

    const renderer = new Renderer(mount, Renderer.Backends.SVG);
    const rowHeight = 132;
    const marginX = 16;
    const marginY = 18;
    const noteCountPerMeasure = measures.length > 0 ? Math.max(...measures.map((measure) => measure.length)) : 4;
    const minMeasureWidth = Math.max(220, noteCountPerMeasure * 28 + 60);
    const measureGap = 14;
    const measuresPerRow = Math.max(1, Math.floor((width - marginX * 2 + measureGap) / (minMeasureWidth + measureGap)));
    const measureWidth = (width - marginX * 2 - measureGap * (measuresPerRow - 1)) / measuresPerRow;
    const rows = Math.max(1, Math.ceil(Math.max(measures.length, 1) / measuresPerRow));
    const height = Math.max(rows * rowHeight + marginY * 2, 220);

    renderer.resize(width, height);
    const context = renderer.getContext();
    context.setFont("Arial", 10, "");
    context.setFillStyle("#000000");
    context.setStrokeStyle("#000000");

    const nextTargets: HitTarget[] = [];
    const measureCapacity = timeSignature.beats * (4 / timeSignature.beatType);
    const beatsPerLine = `${timeSignature.beats}/${timeSignature.beatType}`;

    for (let index = 0; index < Math.max(measures.length, 1); index += 1) {
      const rowIndex = Math.floor(index / measuresPerRow);
      const columnIndex = index % measuresPerRow;
      const staveX = marginX + columnIndex * (measureWidth + measureGap);
      const staveY = marginY + rowIndex * rowHeight;
      const stave = new Stave(staveX, staveY, measureWidth);
      if (index === 0) {
        stave.addClef("treble");
        stave.addKeySignature(keySignature);
        stave.addTimeSignature(beatsPerLine);
      }
      stave.setContext(context).draw();

      const measureEvents = measures[index] ?? [];
      const notes = measureEvents.map((event) => {
        const note = buildNote(event);
        if (event.id === selectedEventId) {
          note.setStyle({
            fillStyle: "#f59e0b",
            strokeStyle: "#f59e0b",
          });
        } else if (event.id === nextSelectedEventId) {
          note.setStyle({
            fillStyle: "#93c5fd",
            strokeStyle: "#93c5fd",
          });
        } else {
          note.setStyle({
            fillStyle: "#000000",
            strokeStyle: "#000000",
          });
        }
        return note;
      });

      if (notes.length > 0) {
        Formatter.FormatAndDraw(context, stave, notes);
      }

      measureEvents.forEach((event, eventIndex) => {
        const note = notes[eventIndex];
        const x = note.getAbsoluteX();
        const ys = typeof note.getYs === "function" ? note.getYs() : [];
        const y = ys.length > 0 ? ys.reduce((sum, value) => sum + value, 0) / ys.length : stave.getYForLine(2);
        nextTargets.push({
          id: event.id,
          x: x - 20,
          y: y - 20,
          size: 40,
        });
      });

      const contentBeats = measureEvents.reduce((sum, event) => sum + durationToBeats(event.duration), 0);
      if (contentBeats < measureCapacity && measureEvents.length > 0) {
        const emptySpace = Math.max(0, measureCapacity - contentBeats);
        context.setFillStyle("#000000");
        context.setFont("Arial", 9, "");
        context.fillText(`${emptySpace.toFixed(2)} beats`, staveX + measureWidth - 72, staveY + 18);
      }
    }

    if (measures.length === 0) {
      const stave = new Stave(marginX, marginY, width - marginX * 2);
      stave.addClef("treble");
      stave.addKeySignature(keySignature);
      stave.addTimeSignature(beatsPerLine);
      stave.setContext(context).draw();
      context.setFont("Arial", 16, "");
      context.setFillStyle("#000000");
      context.fillText("Tap the keyboard to add notes", marginX + 16, marginY + 54);
    }

    setTargets(nextTargets);
  }, [events, keySignature, measures, nextSelectedEventId, selectedEventId, timeSignature.beats, timeSignature.beatType, width]);

  return (
    <section
      className="relative min-h-0 overflow-auto rounded-2xl border border-slate-700/80 bg-white text-black shadow-panel"
      style={{ background: "white", color: "black" }}
    >
      <style>{`
        @media print {
          .score-viewer-print-root {
            margin: 0 !important;
            padding: 0 !important;
          }

          .score-viewer-svg,
          .score-viewer-svg svg {
            page-break-inside: avoid !important;
            break-inside: avoid !important;
            margin: 0 !important;
            padding: 0 !important;
          }
        }
      `}</style>
      <div className="flex items-center justify-between border-b border-slate-700/70 px-3 py-2">
        <div className="text-sm font-semibold text-black">Score Viewer</div>
        <div className="text-xs text-black">
          {timeSignature.beats}/{timeSignature.beatType} | Key: {keySignature}
        </div>
      </div>

      <div ref={containerRef} className="score-viewer-print-root relative min-h-[220px] w-full">
        <div ref={svgMountRef} className="score-viewer-svg pointer-events-none min-h-[220px] w-full" />
        {targets.map((target) => {
          const active = target.id === selectedEventId;
          return (
            <button
              key={target.id}
              aria-label="Select note"
              className={[
                "absolute rounded-full border transition",
                active
                  ? "border-amber-300 bg-amber-300/20 shadow-[0_0_0_4px_rgba(251,191,36,0.18)]"
                  : "border-transparent bg-transparent hover:border-sky-300/60 hover:bg-sky-300/10",
              ].join(" ")}
              onClick={() => onSelectEvent(target.id)}
              style={{
                left: `${target.x}px`,
                top: `${target.y}px`,
                width: `${target.size}px`,
                height: `${target.size}px`,
              }}
              type="button"
            />
          );
        })}
      </div>
    </section>
  );
}
