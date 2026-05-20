export type NoteEvent = {
  id: string;
  type: "note" | "rest";
  pitch: string[];
  duration: "1" | "2" | "4" | "8" | "16";
  accidental?: "sharp" | "flat" | "natural";
  articulation?: "staccato" | "accent" | "tenuto";
};

export type ScoreState = {
  title: string;
  timeSignature: { beats: number; beatType: number };
  keySignature: string;
  events: NoteEvent[];
  selectedEventId: string | null;
};

export type ScoreAction =
  | { type: "ADD_EVENT"; payload: Omit<NoteEvent, "id"> }
  | { type: "ADD_PITCH_TO_EVENT"; payload: { id: string; pitches: string[] } }
  | { type: "DELETE_EVENT"; payload: { id: string } }
  | { type: "SELECT_EVENT"; payload: { id: string | null } }
  | { type: "CHANGE_DURATION"; payload: { id: string; duration: NoteEvent["duration"] } }
  | { type: "CHANGE_PITCH"; payload: { id: string; pitch: string[] } }
  | { type: "UNDO" }
  | { type: "LOAD_SCORE"; payload: ScoreState };
