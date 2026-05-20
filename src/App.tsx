import { useEffect, useMemo, useState, type CSSProperties } from "react";

type VoiceStyle = "clear" | "falsetto" | "mix" | "whisper" | "edge";
type Technique = "breath" | "scoop" | "fall" | "vibrato" | "accent";
type Tool = { kind: "voice"; value: VoiceStyle } | { kind: "technique"; value: Technique };

type CharacterMark = {
  voice: VoiceStyle;
  techniques: Technique[];
};

type LyricToken = {
  id: string;
  char: string;
  lineBreak: boolean;
};

type VocalMemo = {
  id: string;
  title: string;
  lyrics: string;
  marks: CharacterMark[];
  fontSize: number;
  updatedAt: number;
};

type SavedLibrary = {
  activeId: string;
  memos: VocalMemo[];
};

type LegacySavedMemo = {
  lyrics?: string;
  marks?: CharacterMark[];
  fontSize?: number;
};

const storageKey = "vocal-memo-state";
const sampleLyrics = "\u3042\u306e\u65e5 \u898b\u4e0a\u3052\u305f \u7a7a\u306b\n\u305d\u3063\u3068 \u58f0\u3092 \u91cd\u306d\u3066";

const text = {
  appTitle: "\u6b4c\u5531\u8868\u73fe\u30e1\u30e2",
  title: "\u30bf\u30a4\u30c8\u30eb",
  lyrics: "\u6b4c\u8a5e",
  newMemo: "\u65b0\u898f",
  deleteMemo: "\u524a\u9664",
  saveNow: "\u4fdd\u5b58",
  saved: "\u81ea\u52d5\u4fdd\u5b58\u6e08\u307f",
  png: "PNG",
  clear: "\u30af\u30ea\u30a2",
  fontSize: "\u6587\u5b57\u30b5\u30a4\u30ba",
  emptyMessage: "\u6b4c\u8a5e\u3092\u5165\u529b\u3059\u308b\u3068\u30011\u6587\u5b57\u305a\u3064\u30bf\u30c3\u30d7\u3067\u304d\u308b\u30d6\u30ed\u30c3\u30af\u306b\u306a\u308a\u307e\u3059\u3002",
  lyricsPlaceholder: "\u6b4c\u8a5e\u3092\u5165\u529b\u307e\u305f\u306f\u8cbc\u308a\u4ed8\u3051",
  memoSelect: "\u30e1\u30e2\u9078\u629e",
  blankMemo: "\u65b0\u898f\u30e1\u30e2",
  sampleTitle: "\u30b5\u30f3\u30d7\u30eb",
  untitled: "\u7121\u984c",
  space: "\u7a7a\u767d",
  decoration: "\u306e\u88c5\u98fe",
  voiceGroup: "\u58f0\u8272",
  techniqueGroup: "\u6b4c\u5531\u30c6\u30af\u30cb\u30c3\u30af",
  toolPalette: "\u6b4c\u5531\u8868\u73fe\u30c4\u30fc\u30eb",
};

const voiceTools: Array<{ id: VoiceStyle; label: string; short: string }> = [
  { id: "clear", label: "\u5730\u58f0", short: "\u5730" },
  { id: "falsetto", label: "\u88cf\u58f0", short: "\u88cf" },
  { id: "mix", label: "\u30df\u30c3\u30af\u30b9", short: "M" },
  { id: "whisper", label: "\u30a6\u30a3\u30b9\u30d1\u30fc", short: "W" },
  { id: "edge", label: "\u30a8\u30c3\u30b8", short: "E" },
];

const techniqueTools: Array<{ id: Technique; label: string; mark: string }> = [
  { id: "breath", label: "\u30d6\u30ec\u30b9", mark: "V" },
  { id: "scoop", label: "\u3057\u3083\u304f\u308a", mark: "\u2934" },
  { id: "fall", label: "\u30d5\u30a9\u30fc\u30eb", mark: "\u2935" },
  { id: "vibrato", label: "\u30d3\u30d6\u30e9\u30fc\u30c8", mark: "\u301c" },
  { id: "accent", label: "\u30a2\u30af\u30bb\u30f3\u30c8", mark: ">" },
];

const voiceColors: Record<VoiceStyle, { background: string; color: string }> = {
  clear: { background: "transparent", color: "#18212f" },
  falsetto: { background: "#e2f1ff", color: "#1769a7" },
  mix: { background: "#ffe1ee", color: "#c43e77" },
  whisper: { background: "#eceff2", color: "#66717c" },
  edge: { background: "transparent", color: "#9d1f1f" },
};

const techniqueColors: Record<Technique, string> = {
  breath: "#258c57",
  scoop: "#d06a19",
  fall: "#2374c6",
  vibrato: "#8b49c8",
  accent: "#d82e2e",
};

function splitLyrics(lyrics: string): LyricToken[] {
  const tokens: LyricToken[] = [];
  for (const [index, char] of Array.from(lyrics).entries()) {
    tokens.push({ id: char === "\n" ? `${index}-break` : `${index}-${char}`, char, lineBreak: char === "\n" });
  }
  return tokens;
}

function createEmptyMarks(tokens: LyricToken[]): CharacterMark[] {
  return tokens.map(() => ({ voice: "clear", techniques: [] }));
}

function normalizeMarks(tokens: LyricToken[], marks: CharacterMark[]): CharacterMark[] {
  return tokens.map((_, index) => marks[index] ?? { voice: "clear", techniques: [] });
}

function makeId() {
  return `memo-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function firstLyricLine(lyrics: string) {
  return lyrics.split("\n").find((line) => line.trim())?.trim() ?? "";
}

function getMemoLabel(memo: VocalMemo, index: number) {
  return memo.title.trim() || firstLyricLine(memo.lyrics).slice(0, 24) || `${text.untitled} ${index + 1}`;
}

function createMemo(title: string, lyrics = ""): VocalMemo {
  const tokens = splitLyrics(lyrics);
  return {
    id: makeId(),
    title,
    lyrics,
    marks: createEmptyMarks(tokens),
    fontSize: 14,
    updatedAt: Date.now(),
  };
}

function loadLibrary(): SavedLibrary {
  try {
    const saved = window.localStorage.getItem(storageKey);
    if (!saved) {
      const memo = createMemo(text.sampleTitle, sampleLyrics);
      return { activeId: memo.id, memos: [memo] };
    }

    const parsed = JSON.parse(saved) as Partial<SavedLibrary> & LegacySavedMemo;
    if (Array.isArray(parsed.memos) && parsed.memos.length > 0) {
      const memos = parsed.memos.map((memo, index) => {
        const lyrics = memo.lyrics ?? "";
        return {
          id: memo.id || makeId(),
          title: memo.title ?? `${text.untitled} ${index + 1}`,
          lyrics,
          marks: normalizeMarks(splitLyrics(lyrics), memo.marks ?? []),
          fontSize: memo.fontSize ?? 24,
          updatedAt: memo.updatedAt ?? Date.now(),
        };
      });
      return {
        activeId: memos.some((memo) => memo.id === parsed.activeId) ? (parsed.activeId as string) : memos[0].id,
        memos,
      };
    }

    const lyrics = parsed.lyrics ?? sampleLyrics;
    const legacyMemo: VocalMemo = {
      id: makeId(),
      title: text.sampleTitle,
      lyrics,
      marks: normalizeMarks(splitLyrics(lyrics), parsed.marks ?? []),
      fontSize: parsed.fontSize ?? 24,
      updatedAt: Date.now(),
    };
    return { activeId: legacyMemo.id, memos: [legacyMemo] };
  } catch {
    const memo = createMemo(text.sampleTitle, sampleLyrics);
    return { activeId: memo.id, memos: [memo] };
  }
}

function drawRoundedRect(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
) {
  context.beginPath();
  context.moveTo(x + radius, y);
  context.arcTo(x + width, y, x + width, y + height, radius);
  context.arcTo(x + width, y + height, x, y + height, radius);
  context.arcTo(x, y + height, x, y, radius);
  context.arcTo(x, y, x + width, y, radius);
  context.closePath();
  context.fill();
}

function drawWavyUnderline(context: CanvasRenderingContext2D, x: number, y: number, width: number, color: string) {
  context.beginPath();
  context.strokeStyle = color;
  context.lineWidth = 3;
  for (let offset = 0; offset <= width; offset += 4) {
    const waveY = y + Math.sin(offset / 4) * 3;
    if (offset === 0) context.moveTo(x + offset, waveY);
    else context.lineTo(x + offset, waveY);
  }
  context.stroke();
}

function exportMemoImage(memo: VocalMemo, tokens: LyricToken[], marks: CharacterMark[]) {
  const exportWidth = 1200;
  const padding = 72;
  const fontSize = memo.fontSize;
  const charWidth = Math.round(fontSize * 1.75);
  const charHeight = Math.round(fontSize * 2.4);
  const gapX = Math.round(fontSize * 0.35);
  const gapY = Math.round(fontSize * 0.7);
  const maxX = exportWidth - padding;
  const rows: Array<Array<{ token: LyricToken; mark: CharacterMark }>> = [[]];

  for (const [index, token] of tokens.entries()) {
    if (token.lineBreak) {
      rows.push([]);
      continue;
    }
    const currentRow = rows[rows.length - 1];
    const projectedWidth = padding + currentRow.length * (charWidth + gapX) + charWidth;
    if (currentRow.length > 0 && projectedWidth > maxX) {
      rows.push([{ token, mark: marks[index] ?? { voice: "clear", techniques: [] } }]);
    } else {
      currentRow.push({ token, mark: marks[index] ?? { voice: "clear", techniques: [] } });
    }
  }

  const exportHeight = Math.max(360, padding * 2 + rows.length * charHeight + Math.max(0, rows.length - 1) * gapY);
  const canvas = document.createElement("canvas");
  canvas.width = exportWidth;
  canvas.height = exportHeight;
  const context = canvas.getContext("2d");
  if (!context) return;

  context.fillStyle = "#fffaf2";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = "#557064";
  context.font = "700 24px 'Segoe UI', 'Noto Sans JP', sans-serif";
  context.fillText(memo.title.trim() || "Vocal Memo", padding, 38);
  context.textAlign = "center";
  context.textBaseline = "middle";

  rows.forEach((row, rowIndex) => {
    row.forEach(({ token, mark }, columnIndex) => {
      const x = padding + columnIndex * (charWidth + gapX);
      const y = padding + rowIndex * (charHeight + gapY);
      const voice = voiceColors[mark.voice];
      if (voice.background !== "transparent") {
        context.fillStyle = voice.background;
        drawRoundedRect(context, x, y, charWidth, charHeight, 10);
      }

      context.fillStyle = voice.color;
      context.font = `${mark.voice === "edge" ? "900" : "700"} ${fontSize}px 'Segoe UI', 'Noto Sans JP', sans-serif`;
      context.fillText(token.char.trim() ? token.char : "", x + charWidth / 2, y + charHeight / 2);

      if (mark.voice === "whisper") {
        context.strokeStyle = "#8f99a3";
        context.setLineDash([7, 5]);
        context.lineWidth = 3;
        context.beginPath();
        context.moveTo(x + 8, y + charHeight - 11);
        context.lineTo(x + charWidth - 8, y + charHeight - 11);
        context.stroke();
        context.setLineDash([]);
      }
      if (mark.voice === "edge") drawWavyUnderline(context, x + 7, y + charHeight - 11, charWidth - 14, "#d62929");

      context.font = `900 ${Math.max(18, Math.round(fontSize * 0.52))}px 'Segoe UI', sans-serif`;
      if (mark.techniques.includes("breath")) {
        context.fillStyle = techniqueColors.breath;
        context.fillText("V", x + 12, y + 12);
      }
      if (mark.techniques.includes("scoop")) {
        context.fillStyle = techniqueColors.scoop;
        context.fillText("\u2934", x + 12, y + charHeight - 11);
      }
      if (mark.techniques.includes("fall")) {
        context.fillStyle = techniqueColors.fall;
        context.fillText("\u2935", x + charWidth - 12, y + charHeight - 11);
      }
      if (mark.techniques.includes("vibrato")) {
        context.fillStyle = techniqueColors.vibrato;
        context.fillText("\u301c", x + charWidth - 12, y + 12);
      }
      if (mark.techniques.includes("accent")) {
        context.fillStyle = techniqueColors.accent;
        context.fillText(">", x + charWidth / 2, y - 8);
      }
    });
  });

  const fileName = (memo.title.trim() || firstLyricLine(memo.lyrics).slice(0, 18) || "vocal-memo").replace(/[\\/:*?"<>|]/g, "_");
  const link = document.createElement("a");
  link.download = `${fileName}.png`;
  link.href = canvas.toDataURL("image/png");
  link.click();
}

function App() {
  const initialLibrary = useMemo(() => loadLibrary(), []);
  const [memos, setMemos] = useState<VocalMemo[]>(initialLibrary.memos);
  const [activeId, setActiveId] = useState(initialLibrary.activeId);
  const [selectedTool, setSelectedTool] = useState<Tool>({ kind: "voice", value: "falsetto" });
  const [saveMessage, setSaveMessage] = useState(text.saved);

  const activeMemo = useMemo(() => memos.find((memo) => memo.id === activeId) ?? memos[0], [activeId, memos]);
  const tokens = useMemo(() => splitLyrics(activeMemo.lyrics), [activeMemo.lyrics]);
  const normalizedMarks = useMemo(() => normalizeMarks(tokens, activeMemo.marks), [activeMemo.marks, tokens]);

  useEffect(() => {
    window.localStorage.setItem(storageKey, JSON.stringify({ activeId: activeMemo.id, memos } satisfies SavedLibrary));
    setSaveMessage(text.saved);
  }, [activeMemo.id, activeId, memos]);

  const updateActiveMemo = (updater: (memo: VocalMemo) => VocalMemo) => {
    setMemos((current) => current.map((memo) => (memo.id === activeMemo.id ? updater(memo) : memo)));
  };

  const handleNewMemo = () => {
    const nextMemo = createMemo(`${text.blankMemo} ${memos.length + 1}`);
    setMemos((current) => [...current, nextMemo]);
    setActiveId(nextMemo.id);
  };

  const handleDeleteMemo = () => {
    if (memos.length <= 1) {
      const nextMemo = createMemo(text.blankMemo);
      setMemos([nextMemo]);
      setActiveId(nextMemo.id);
      return;
    }

    const activeIndex = memos.findIndex((memo) => memo.id === activeMemo.id);
    const nextMemos = memos.filter((memo) => memo.id !== activeMemo.id);
    setMemos(nextMemos);
    setActiveId(nextMemos[Math.max(0, activeIndex - 1)]?.id ?? nextMemos[0].id);
  };

  const handleLyricsChange = (value: string) => {
    const nextTokens = splitLyrics(value);
    updateActiveMemo((memo) => ({
      ...memo,
      lyrics: value,
      marks: normalizeMarks(nextTokens, memo.marks),
      updatedAt: Date.now(),
    }));
  };

  const handleCharacterTap = (index: number) => {
    if (tokens[index]?.lineBreak) return;

    updateActiveMemo((memo) => ({
      ...memo,
      marks: tokens.map((_, tokenIndex) => {
        const previous = memo.marks[tokenIndex] ?? { voice: "clear", techniques: [] };
        if (tokenIndex !== index) return previous;
        if (selectedTool.kind === "voice") {
          return { ...previous, voice: previous.voice === selectedTool.value ? "clear" : selectedTool.value };
        }
        const hasTechnique = previous.techniques.includes(selectedTool.value);
        return {
          ...previous,
          techniques: hasTechnique
            ? previous.techniques.filter((technique) => technique !== selectedTool.value)
            : [...previous.techniques, selectedTool.value],
        };
      }),
      updatedAt: Date.now(),
    }));
  };

  const handleClear = () => {
    updateActiveMemo((memo) => ({ ...memo, marks: createEmptyMarks(tokens), updatedAt: Date.now() }));
  };

  const handleSave = () => {
    window.localStorage.setItem(storageKey, JSON.stringify({ activeId: activeMemo.id, memos } satisfies SavedLibrary));
    setSaveMessage(text.saved);
  };

  return (
    <main className="vocal-app">
      <section className="composer" aria-label="Vocal Memo editor">
        <header className="app-header">
          <div>
            <p className="eyebrow">Vocal Memo</p>
            <h1>{text.appTitle}</h1>
          </div>
          <div className="header-actions">
            <button className="action-button" type="button" onClick={handleNewMemo}>
              {text.newMemo}
            </button>
            <button className="delete-button" type="button" onClick={handleDeleteMemo}>
              {text.deleteMemo}
            </button>
            <button className="action-button" type="button" onClick={handleSave}>
              {text.saveNow}
            </button>
            <button className="action-button" type="button" onClick={() => exportMemoImage(activeMemo, tokens, normalizedMarks)}>
              {text.png}
            </button>
            <button className="clear-button" type="button" onClick={handleClear}>
              {text.clear}
            </button>
          </div>
        </header>

        <div className="memo-controls">
          <label className="memo-select-label" htmlFor="memo-select">
            <span>{text.memoSelect}</span>
            <select id="memo-select" value={activeMemo.id} onChange={(event) => setActiveId(event.target.value)}>
              {memos.map((memo, index) => (
                <option key={memo.id} value={memo.id}>
                  {getMemoLabel(memo, index)}
                </option>
              ))}
            </select>
          </label>
          <label className="memo-title-label" htmlFor="memo-title">
            <span>{text.title}</span>
            <input
              id="memo-title"
              type="text"
              value={activeMemo.title}
              onChange={(event) =>
                updateActiveMemo((memo) => ({ ...memo, title: event.target.value, updatedAt: Date.now() }))
              }
            />
          </label>
        </div>

        <div className="control-panel">
          <label className="font-size-control" htmlFor="font-size">
            <span>{text.fontSize}</span>
            <input
              id="font-size"
              type="range"
              min="10"
              max="42"
              step="1"
              value={activeMemo.fontSize}
              onChange={(event) =>
                updateActiveMemo((memo) => ({ ...memo, fontSize: Number(event.target.value), updatedAt: Date.now() }))
              }
            />
            <output>{activeMemo.fontSize}px</output>
          </label>
          {saveMessage && <p className="save-message">{saveMessage}</p>}
        </div>

        <label className="lyrics-input-label" htmlFor="lyrics-input">
          {text.lyrics}
        </label>
        <textarea
          id="lyrics-input"
          className="lyrics-input"
          value={activeMemo.lyrics}
          onChange={(event) => handleLyricsChange(event.target.value)}
          placeholder={text.lyricsPlaceholder}
          rows={4}
        />

        <div className="lyrics-stage" aria-label="lyrics decoration area">
          <div className="lyrics-grid" style={{ "--lyric-font-size": `${activeMemo.fontSize}px` } as CSSProperties}>
            {tokens.length === 0 ? (
              <p className="empty-message">{text.emptyMessage}</p>
            ) : (
              tokens.map((token, index) => {
                const mark = normalizedMarks[index] ?? { voice: "clear", techniques: [] };
                if (token.lineBreak) return <span key={token.id} className="line-break" aria-hidden="true" />;
                const displayChar = token.char === " " || token.char === "\u3000" ? "\u00a0" : token.char;

                return (
                  <button
                    key={token.id}
                    className={`lyric-char voice-${mark.voice}`}
                    type="button"
                    aria-label={`${token.char.trim() || text.space}${text.decoration}`}
                    onClick={() => handleCharacterTap(index)}
                  >
                    {mark.techniques.includes("breath") && <span className="tech tech-breath">V</span>}
                    {mark.techniques.includes("scoop") && <span className="tech tech-scoop">{"\u2934"}</span>}
                    {mark.techniques.includes("fall") && <span className="tech tech-fall">{"\u2935"}</span>}
                    {mark.techniques.includes("vibrato") && <span className="tech tech-vibrato">{"\u301c"}</span>}
                    {mark.techniques.includes("accent") && <span className="tech tech-accent">&gt;</span>}
                    <span className="char-text">{displayChar}</span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      </section>

      <nav className="tool-palette" aria-label={text.toolPalette}>
        <div className="tool-row" aria-label={text.voiceGroup}>
          {voiceTools.map((tool) => (
            <button
              key={tool.id}
              className={`tool-button voice-tool voice-${tool.id} ${
                selectedTool.kind === "voice" && selectedTool.value === tool.id ? "is-active" : ""
              }`}
              type="button"
              title={tool.label}
              aria-pressed={selectedTool.kind === "voice" && selectedTool.value === tool.id}
              aria-label={tool.label}
              onClick={() => setSelectedTool({ kind: "voice", value: tool.id })}
            >
              <span className="tool-swatch">{tool.short}</span>
            </button>
          ))}
        </div>

        <div className="tool-row" aria-label={text.techniqueGroup}>
          {techniqueTools.map((tool) => (
            <button
              key={tool.id}
              className={`tool-button technique-tool technique-${tool.id} ${
                selectedTool.kind === "technique" && selectedTool.value === tool.id ? "is-active" : ""
              }`}
              type="button"
              title={tool.label}
              aria-pressed={selectedTool.kind === "technique" && selectedTool.value === tool.id}
              aria-label={tool.label}
              onClick={() => setSelectedTool({ kind: "technique", value: tool.id })}
            >
              <span className="tool-symbol">{tool.mark}</span>
            </button>
          ))}
        </div>
      </nav>
    </main>
  );
}

export default App;
