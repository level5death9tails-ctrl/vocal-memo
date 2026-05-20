import type { ScoreAction, ScoreState } from "../types/score";
import { initialState } from "./initialState";

export type ScoreRuntimeState = ScoreState & {
  history: ScoreState[];
};

export const initialRuntimeState = (base: ScoreState = initialState): ScoreRuntimeState => ({
  ...cloneScoreState(base),
  history: [],
});

const HISTORY_LIMIT = 30;

function cloneScoreState(state: ScoreState): ScoreState {
  return {
    title: state.title,
    timeSignature: {
      beats: state.timeSignature.beats,
      beatType: state.timeSignature.beatType,
    },
    keySignature: state.keySignature,
    events: state.events.map((event) => ({
      ...event,
      pitch: [...event.pitch],
    })),
    selectedEventId: state.selectedEventId,
  };
}

function sanitizeSelectedEventId(events: ScoreState["events"], selectedEventId: string | null) {
  if (selectedEventId && events.some((event) => event.id === selectedEventId)) {
    return selectedEventId;
  }
  return null;
}

function pushHistory(state: ScoreRuntimeState): ScoreRuntimeState {
  return {
    ...state,
    history: [cloneScoreState(state), ...state.history].slice(0, HISTORY_LIMIT),
  };
}

function replaceScore(state: ScoreRuntimeState, nextScore: ScoreState): ScoreRuntimeState {
  return {
    ...cloneScoreState(nextScore),
    history: state.history,
    selectedEventId: sanitizeSelectedEventId(nextScore.events, nextScore.selectedEventId),
  };
}

export function scoreReducer(state: ScoreRuntimeState, action: ScoreAction): ScoreRuntimeState {
  switch (action.type) {
    case "ADD_EVENT": {
      const next = pushHistory(state);
      const id = crypto.randomUUID();
      const nextEvents = [
        ...next.events,
        {
          id,
          ...action.payload,
          pitch: [...action.payload.pitch],
        },
      ];
      return {
        ...next,
        events: nextEvents,
        selectedEventId: id,
      };
    }

    case "ADD_PITCH_TO_EVENT": {
      const exists = state.events.some((event) => event.id === action.payload.id);
      if (!exists) {
        return state;
      }

      const next = pushHistory(state);
      const nextEvents = next.events.map((event) => {
        if (event.id !== action.payload.id) {
          return event;
        }

        const merged = new Set(event.pitch);
        for (const pitch of action.payload.pitches) {
          merged.add(pitch);
        }

        return {
          ...event,
          pitch: [...merged],
        };
      });

      return {
        ...next,
        events: nextEvents,
      };
    }

    case "DELETE_EVENT": {
      const target = state.events.find((event) => event.id === action.payload.id);
      if (!target) {
        return state;
      }
      const next = pushHistory(state);
      const nextEvents = next.events.filter((event) => event.id !== action.payload.id);
      return {
        ...next,
        events: nextEvents,
        selectedEventId:
          next.selectedEventId === action.payload.id
            ? nextEvents[nextEvents.length - 1]?.id ?? null
            : sanitizeSelectedEventId(nextEvents, next.selectedEventId),
      };
    }

    case "SELECT_EVENT":
      return {
        ...state,
        selectedEventId: action.payload.id,
      };

    case "CHANGE_DURATION": {
      const exists = state.events.some((event) => event.id === action.payload.id);
      if (!exists) {
        return state;
      }
      const next = pushHistory(state);
      return {
        ...next,
        events: next.events.map((event) =>
          event.id === action.payload.id ? { ...event, duration: action.payload.duration } : event,
        ),
      };
    }

    case "CHANGE_PITCH": {
      const exists = state.events.some((event) => event.id === action.payload.id);
      if (!exists) {
        return state;
      }
      const next = pushHistory(state);
      return {
        ...next,
        events: next.events.map((event) =>
          event.id === action.payload.id ? { ...event, pitch: [...action.payload.pitch] } : event,
        ),
      };
    }

    case "UNDO": {
      const [previous, ...rest] = state.history;
      if (!previous) {
        return state;
      }
      const restored = cloneScoreState(previous);
      return {
        ...restored,
        history: rest,
        selectedEventId: sanitizeSelectedEventId(restored.events, restored.selectedEventId),
      };
    }

    case "LOAD_SCORE":
      return replaceScore(state, action.payload);

    default:
      return state;
  }
}
