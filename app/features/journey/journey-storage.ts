import { createDefaultJourneyState, JOURNEY_STORAGE_KEY, JourneyState, mergeJourneyState } from "./journey-state";

const LEGACY_PROFILE_KEY = "iceblock-profile";

export function loadJourneyState(): JourneyState {
  const fallback = createDefaultJourneyState();
  try {
    const saved = window.localStorage.getItem(JOURNEY_STORAGE_KEY);
    if (saved) return mergeJourneyState(JSON.parse(saved));
    const legacyProfile = window.localStorage.getItem(LEGACY_PROFILE_KEY);
    if (!legacyProfile) return fallback;
    return { ...fallback, profile: JSON.parse(legacyProfile) };
  } catch {
    return fallback;
  }
}

export function saveJourneyState(state: JourneyState) {
  window.localStorage.setItem(JOURNEY_STORAGE_KEY, JSON.stringify(state));
  if (state.profile) window.localStorage.setItem(LEGACY_PROFILE_KEY, JSON.stringify(state.profile));
}

export function clearJourneyStorage() {
  window.localStorage.removeItem(JOURNEY_STORAGE_KEY);
  window.localStorage.removeItem(LEGACY_PROFILE_KEY);
}

