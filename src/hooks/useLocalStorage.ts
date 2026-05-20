import { useCallback } from "react";
import type { ScoreState } from "../types/score";

export function useLocalStorageScore(key = "scoreData") {
  const loadScore = useCallback((): ScoreState | null => {
    if (typeof window === "undefined") {
      return null;
    }
    const raw = window.localStorage.getItem(key);
    if (!raw) {
      return null;
    }
    try {
      return JSON.parse(raw) as ScoreState;
    } catch {
      return null;
    }
  }, [key]);

  const saveScore = useCallback(
    (score: ScoreState) => {
      if (typeof window === "undefined") {
        return;
      }
      window.localStorage.setItem(key, JSON.stringify(score));
    },
    [key],
  );

  return { loadScore, saveScore };
}
