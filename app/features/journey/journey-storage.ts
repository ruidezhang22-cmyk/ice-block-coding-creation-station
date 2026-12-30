import { ACTIVE_PROFILE, scopedKey } from "../journey/scope.ts";
import {
  COURSE_IDS,
  createDefaultJourneyState,
  JOURNEY_STORAGE_KEY,
  mergeJourneyState,
  workspaceKey,
} from "./journey-state.ts";
import type { CourseId, JourneyState } from "./journey-state.ts";

const LEGACY_PROFILE_KEY = "iceblock-profile";

export function loadJourneyState(strict = false): JourneyState {
  const fallback = createDefaultJourneyState();
  try {
    const saved = window.localStorage.getItem(scopedKey(JOURNEY_STORAGE_KEY));
    const current = saved === null ? fallback : mergeJourneyState(JSON.parse(saved));
    if (current.profile) return current;
    const legacyProfile = window.localStorage.getItem(scopedKey(LEGACY_PROFILE_KEY));
    if (!legacyProfile) return current;
    try {
      const { profile } = mergeJourneyState({ profile: JSON.parse(legacyProfile) });
      return { ...current, profile };
    } catch (error) {
      if (strict) throw error;
      return current;
    }
  } catch (error) {
    if (strict) throw error;
    return fallback;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

// Decide what a cross-tab storage event means for this page: a profile switch
// invalidates the page, a same-profile journey save should be reloaded, and
// unrelated keys are ignored.
export function journeyStorageAction(key: string | null): "scope" | "sync" | "ignore" {
  if (key === null || key === ACTIVE_PROFILE) return "scope";
  try {
    return key === scopedKey(JOURNEY_STORAGE_KEY) ? "sync" : "ignore";
  } catch {
    return "scope";
  }
}

export function verifiedDraft(signature: string | null, id: CourseId = "nightlight") {
  if (!signature) return null;
  try {
    const saved = loadJourneyState();
    const draft = window.localStorage.getItem(scopedKey(workspaceKey(id, false)));
    if (!draft) return null;
    const parsed = JSON.parse(draft);
    if (!isRecord(parsed) || parsed.signature !== signature || !isRecord(parsed.workspace)) return null;
    const task = saved[id];
    if (!task || !task.programValid || task.programSignature !== signature) return null;
    if (!task.nearTestPassed || !task.farTestPassed) return null;
    return { saved, snapshot: { signature, workspace: parsed.workspace } };
  } catch {
    return null;
  }
}

export function verifiedJourney(signature: string | null, id: CourseId = "nightlight"): JourneyState | null {
  return verifiedDraft(signature, id)?.saved ?? null;
}

export function saveJourneyState(state: JourneyState) {
  try {
    window.localStorage.setItem(scopedKey(JOURNEY_STORAGE_KEY), JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function clearCourseStorage(id: CourseId = "nightlight") {
  for (const key of [workspaceKey(id, false), workspaceKey(id, true)]) {
    try {
      window.localStorage.removeItem(scopedKey(key));
    } catch {
      // Ignore storage access errors during reset.
    }
  }
}

export function journeyKeys() {
  return [
    JOURNEY_STORAGE_KEY,
    LEGACY_PROFILE_KEY,
    ...COURSE_IDS.flatMap((id) => [workspaceKey(id, false), workspaceKey(id, true)]),
  ];
}

export function clearJourneyStorage() {
  for (const key of journeyKeys()) {
    try {
      window.localStorage.removeItem(scopedKey(key));
    } catch {
      // Ignore storage access errors during reset.
    }
  }
}
