import { taskFor } from "../../data/task-catalog.ts";

export type JourneyStage = "not_started" | "learning" | "building" | "tested" | "completed";
export type HardwareGuideStatus = "not_started" | "in_progress" | "skipped" | "completed";

export type JourneyProfile = { nickname: string; avatar: number };
export type JourneyWork = { id: string; title: string; skill: string; image: string; completedAt: string };
export type JourneyPreferences = {
  ageGroup: "6–9 岁" | "10–15 岁";
  soundEnabled: boolean;
  motionEnabled: boolean;
  offlinePackProgress: number;
};

export type JourneyState = {
  version: 1;
  profile: JourneyProfile | null;
  stars: number;
  xp: number;
  badges: string[];
  works: JourneyWork[];
  preferences: JourneyPreferences;
  nightlight: {
    stage: JourneyStage;
    sceneClues: string[];
    problemConfirmed: boolean;
    lessonStep: number;
    programValid: boolean;
    nearTestPassed: boolean;
    farTestPassed: boolean;
    reflection: string | null;
    completedAt: string | null;
    rewardClaimed: boolean;
    hardwareGuideStatus: HardwareGuideStatus;
    hardwareGuideStep: number;
  };
};

export const JOURNEY_STORAGE_KEY = "iceblock-journey-v1";
export const NIGHTLIGHT_WORKSPACE_KEY = "iceblock-workshop-nightlight-v1";

export function createDefaultJourneyState(): JourneyState {
  return {
    version: 1,
    profile: null,
    stars: 126,
    xp: 68,
    badges: [],
    works: [],
    preferences: { ageGroup: "6–9 岁", soundEnabled: true, motionEnabled: true, offlinePackProgress: 0 },
    nightlight: {
      stage: "not_started",
      sceneClues: [],
      problemConfirmed: false,
      lessonStep: 0,
      programValid: false,
      nearTestPassed: false,
      farTestPassed: false,
      reflection: null,
      completedAt: null,
      rewardClaimed: false,
      hardwareGuideStatus: "not_started",
      hardwareGuideStep: 0,
    },
  };
}

export function discoverNightlightClue(state: JourneyState, clue: string): JourneyState {
  if (state.nightlight.sceneClues.includes(clue)) return state;
  return {
    ...state,
    nightlight: {
      ...state.nightlight,
      stage: state.nightlight.stage === "not_started" ? "learning" : state.nightlight.stage,
      sceneClues: [...state.nightlight.sceneClues, clue],
    },
  };
}

export function confirmNightlightProblem(state: JourneyState): JourneyState {
  if (state.nightlight.sceneClues.length < 3) return state;
  return {
    ...state,
    nightlight: { ...state.nightlight, stage: "learning", problemConfirmed: true, lessonStep: Math.max(0, state.nightlight.lessonStep) },
  };
}

export function updateHardwareGuide(state: JourneyState, status: HardwareGuideStatus, step = state.nightlight.hardwareGuideStep): JourneyState {
  return {
    ...state,
    nightlight: {
      ...state.nightlight,
      hardwareGuideStatus: status,
      hardwareGuideStep: Math.max(0, Math.min(5, step)),
    },
  };
}

export function mergeJourneyState(value: unknown): JourneyState {
  const fallback = createDefaultJourneyState();
  if (!value || typeof value !== "object") return fallback;
  const candidate = value as Partial<JourneyState>;
  return {
    ...fallback,
    ...candidate,
    version: 1,
    profile: candidate.profile ?? fallback.profile,
    badges: Array.isArray(candidate.badges) ? candidate.badges : fallback.badges,
    works: Array.isArray(candidate.works) ? candidate.works : fallback.works,
    preferences: { ...fallback.preferences, ...(candidate.preferences ?? {}) },
    nightlight: { ...fallback.nightlight, ...(candidate.nightlight ?? {}) },
  };
}

export function recordNightlightTest(state: JourneyState, mode: "near" | "far"): JourneyState {
  if (state.nightlight.stage === "completed") return state;
  const nightlight = {
    ...state.nightlight,
    stage: "building" as JourneyStage,
    nearTestPassed: state.nightlight.nearTestPassed || mode === "near",
    farTestPassed: state.nightlight.farTestPassed || mode === "far",
  };
  if (nightlight.nearTestPassed && nightlight.farTestPassed) {
    nightlight.stage = "tested";
    nightlight.lessonStep = Math.max(4, nightlight.lessonStep);
  }
  return { ...state, nightlight };
}

export function completeNightlightJourney(state: JourneyState, reflection: string, completedAt = new Date().toISOString()): JourneyState {
  if (!state.nightlight.nearTestPassed || !state.nightlight.farTestPassed) return state;
  if (state.nightlight.rewardClaimed) {
    return { ...state, nightlight: { ...state.nightlight, stage: "completed", lessonStep: 5, reflection } };
  }
  const nightlight = taskFor("nightlight");
  const work: JourneyWork = { id: "nightlight", title: nightlight.title, skill: "条件 · 传感", image: nightlight.cardImage, completedAt };
  return {
    ...state,
    stars: state.stars + 3,
    xp: Math.min(100, state.xp + 12),
    badges: state.badges.includes("智慧生活徽章") ? state.badges : [...state.badges, "智慧生活徽章"],
    works: state.works.some((item) => item.id === work.id) ? state.works : [work, ...state.works],
    nightlight: {
      ...state.nightlight,
      stage: "completed",
      lessonStep: 5,
      nearTestPassed: true,
      farTestPassed: true,
      reflection,
      completedAt,
      rewardClaimed: true,
    },
  };
}
