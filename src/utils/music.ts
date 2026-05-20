import type { NoteEvent } from "../types/score";

export const durationOptions: NoteEvent["duration"][] = ["1", "2", "4", "8", "16"];

export const durationLabels: Record<NoteEvent["duration"], string> = {
  "1": "Whole",
  "2": "Half",
  "4": "Quarter",
  "8": "Eighth",
  "16": "16th",
};

export const durationBeats: Record<NoteEvent["duration"], number> = {
  "1": 4,
  "2": 2,
  "4": 1,
  "8": 0.5,
  "16": 0.25,
};

export const paletteLabels = {
  rest: "Rest",
};

export const keySignatureOptions = ["C", "G", "D", "A", "F", "Bb", "Eb"] as const;
export const timeSignatureOptions = [
  { label: "4/4", beats: 4, beatType: 4 },
  { label: "3/4", beats: 3, beatType: 4 },
  { label: "2/4", beats: 2, beatType: 4 },
  { label: "6/8", beats: 6, beatType: 8 },
] as const;

const WHITE_KEY_PATTERN = ["C", "D", "E", "F", "G", "A", "B"] as const;

export type KeyboardKey = {
  label: string;
  pitch: string;
  black?: boolean;
  whiteIndex?: number;
};

export function pitchToVexKey(pitch: string) {
  const match = /^([A-G])([#b]?)(\d)$/.exec(pitch);
  if (!match) {
    return "c/4";
  }
  const [, note, accidental, octave] = match;
  return `${note.toLowerCase()}${accidental.toLowerCase()}/${octave}`;
}

export function durationToVexDuration(duration: NoteEvent["duration"], isRest: boolean) {
  const prefix = duration === "1" ? "w" : duration === "2" ? "h" : duration === "4" ? "q" : duration;
  return isRest ? `${prefix}r` : prefix;
}

export function durationToBeats(duration: NoteEvent["duration"]) {
  return durationBeats[duration];
}

export function buildKeyboardKeys() {
  const keys: KeyboardKey[] = [];
  const whitePitches: string[] = [];
  for (let octave = 3; octave <= 4; octave += 1) {
    for (const name of WHITE_KEY_PATTERN) {
      whitePitches.push(`${name}${octave}`);
    }
  }

  whitePitches.forEach((pitch, index) => {
    keys.push({ label: pitch, pitch, whiteIndex: index });
  });

  const blackPitches = [
    "C#3",
    "D#3",
    "F#3",
    "G#3",
    "A#3",
    "C#4",
    "D#4",
    "F#4",
    "G#4",
    "A#4",
  ];

  for (const pitch of blackPitches) {
    keys.push({ label: pitch, pitch, black: true });
  }

  return keys;
}

export function displayPitchLabel(pitch: string) {
  return pitch;
}
