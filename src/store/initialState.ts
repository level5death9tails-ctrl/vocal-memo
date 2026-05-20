import type { ScoreState } from "../types/score";

export const initialState: ScoreState = {
  title: "Untitled Score",
  timeSignature: { beats: 4, beatType: 4 },
  keySignature: "C",
  events: [],
  selectedEventId: null,
};
