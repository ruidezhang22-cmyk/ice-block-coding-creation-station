import { courses } from "../../data/courses.ts";
import type { CourseId } from "../../data/courses.ts";
import { taskFor } from "../../data/task-catalog.ts";

export type { CourseId };

export type JourneyStage = "not_started" | "learning" | "building" | "tested" | "completed";
export type HardwareGuideStatus = "not_started" | "in_progress" | "skipped" | "completed";

export type JourneyProfile = { nickname: string; avatar: number };
export type JourneyWork = { id: string; title: string; skill: string; image: string; completedAt: string };
export type JourneyPreferences = {
  favorites: CourseId[];
  ageGroup: "6–9 岁" | "10–15 岁";
  soundEnabled: boolean;
  motionEnabled: boolean;
  offlinePackProgress: number;
};

export type CourseSnapshot = { workspace: Record<string, unknown>; signature: string };
export type PracticeResult = { passedAt: string; signature: string };

export type CourseProgress = {
  snapshot: CourseSnapshot | null;
  practiceResults: PracticeResult[];
  stage: JourneyStage;
  sceneClues: string[];
  problemConfirmed: boolean;
  lessonStep: number;
  programValid: boolean;
  programSignature: string | null;
  recentEdits: string[];
  nearTestPassed: boolean;
  farTestPassed: boolean;
  reflection: string | null;
  completedAt: string | null;
  rewardClaimed: boolean;
  hardwareGuideStatus: HardwareGuideStatus;
  hardwareGuideStep: number;
};

export type JourneyState = {
  version: 1;
  profile: JourneyProfile | null;
  activeCourse: CourseId;
  stars: number;
  xp: number;
  badges: string[];
  works: JourneyWork[];
  preferences: JourneyPreferences;
  nightlight: CourseProgress;
  alarm: CourseProgress;
  fan: CourseProgress;
};

export const COURSE_IDS: CourseId[] = ["nightlight", "alarm", "fan"];

export const JOURNEY_STORAGE_KEY = "iceblock-journey-v1";
export const NIGHTLIGHT_WORKSPACE_KEY = "iceblock-workshop-nightlight-v1";
export const BUG_WORKSPACE_KEY = "iceblock-workshop-nightlight-bug-v1";

export function workspaceKey(id: CourseId, challenge = false): string {
  if (id === "nightlight") return challenge ? BUG_WORKSPACE_KEY : NIGHTLIGHT_WORKSPACE_KEY;
  return `${NIGHTLIGHT_WORKSPACE_KEY}:${id}${challenge ? ":challenge" : ""}`;
}

export function createDefaultCourseProgress(): CourseProgress {
  return {
    snapshot: null,
    practiceResults: [],
    stage: "not_started",
    sceneClues: [],
    problemConfirmed: false,
    lessonStep: 0,
    programValid: false,
    programSignature: null,
    recentEdits: [],
    nearTestPassed: false,
    farTestPassed: false,
    reflection: null,
    completedAt: null,
    rewardClaimed: false,
    hardwareGuideStatus: "not_started",
    hardwareGuideStep: 0,
  };
}

export function createDefaultJourneyState(): JourneyState {
  return {
    version: 1,
    profile: null,
    activeCourse: "nightlight",
    stars: 0,
    xp: 0,
    badges: [],
    works: [],
    preferences: { favorites: [], ageGroup: "6–9 岁", soundEnabled: true, motionEnabled: true, offlinePackProgress: 0 },
    nightlight: createDefaultCourseProgress(),
    alarm: createDefaultCourseProgress(),
    fan: createDefaultCourseProgress(),
  };
}

function withCourse(state: JourneyState, id: CourseId, progress: CourseProgress): JourneyState {
  return { ...state, [id]: progress };
}

export function activateCourse(state: JourneyState, id: CourseId = "nightlight"): JourneyState {
  const current = state[id];
  const next = current.stage === "not_started" ? { ...current, stage: "learning" as JourneyStage } : current;
  if (state.activeCourse === id && next === current) return state;
  return { ...withCourse(state, id, next), activeCourse: id };
}

export function discoverNightlightClue(state: JourneyState, clue: string, id: CourseId = "nightlight"): JourneyState {
  const current = state[id];
  if (current.sceneClues.includes(clue)) return state;
  return withCourse(state, id, {
    ...current,
    stage: current.stage === "not_started" ? "learning" : current.stage,
    sceneClues: [...current.sceneClues, clue],
  });
}

export function confirmNightlightProblem(state: JourneyState, id: CourseId = "nightlight"): JourneyState {
  const current = state[id];
  if (current.sceneClues.length < 3) return state;
  return withCourse(state, id, {
    ...current,
    stage: "learning",
    problemConfirmed: true,
    lessonStep: Math.max(0, current.lessonStep),
  });
}

export function updateHardwareGuide(
  state: JourneyState,
  status: HardwareGuideStatus,
  step?: number,
  id: CourseId = "nightlight",
): JourneyState {
  const current = state[id];
  const nextStep = step ?? current.hardwareGuideStep;
  return withCourse(state, id, {
    ...current,
    hardwareGuideStatus: status,
    hardwareGuideStep: Math.max(0, Math.min(5, nextStep)),
  });
}

export function setCourseLessonStep(state: JourneyState, step: number, id: CourseId = "nightlight"): JourneyState {
  const current = state[id];
  if (current.stage === "completed") return state;
  if (!current.problemConfirmed) return state;
  const stage: JourneyStage = step >= 3 ? "building" : "learning";
  return withCourse(state, id, { ...current, stage, lessonStep: Math.max(0, Math.min(5, step)) });
}

export function enterCourseWorkshop(state: JourneyState, id: CourseId = "nightlight"): JourneyState {
  const current = state[id];
  if (current.stage === "completed" || current.stage === "tested" || !current.problemConfirmed) return state;
  return withCourse(state, id, { ...current, stage: "building", lessonStep: Math.max(3, current.lessonStep) });
}

function isCourseId(value: unknown): value is CourseId {
  return typeof value === "string" && (COURSE_IDS as string[]).includes(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function isDateString(value: unknown): value is string {
  return typeof value === "string" && Number.isFinite(Date.parse(value));
}

const JOURNEY_STAGES: JourneyStage[] = ["not_started", "learning", "building", "tested", "completed"];
const HARDWARE_GUIDE_STATUSES: HardwareGuideStatus[] = ["not_started", "in_progress", "skipped", "completed"];

function mergeProfile(value: unknown): JourneyProfile | null {
  if (!isRecord(value) || typeof value.nickname !== "string") return null;
  const avatar = typeof value.avatar === "number" && Number.isInteger(value.avatar)
    && value.avatar >= 0 && value.avatar < avatars.length ? value.avatar : 0;
  return { nickname: value.nickname, avatar };
}

function mergeBadges(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((item): item is string => typeof item === "string"))];
}

function mergeWorks(value: unknown): JourneyWork[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const works: JourneyWork[] = [];
  for (const item of value) {
    if (!isRecord(item)) continue;
    const { id, title, skill, image, completedAt } = item;
    if (typeof id !== "string" || typeof title !== "string" || typeof skill !== "string"
      || typeof image !== "string" || !isDateString(completedAt) || seen.has(id)) continue;
    seen.add(id);
    works.push({ id, title, skill, image, completedAt });
  }
  return works;
}

function mergePreferences(value: unknown): JourneyPreferences {
  const fallback = createDefaultJourneyState().preferences;
  const raw = isRecord(value) ? value : {};
  const favorites = Array.isArray(raw.favorites) ? raw.favorites : [];
  const ageGroup = raw.ageGroup === "6–9 岁" || raw.ageGroup === "10–15 岁" ? raw.ageGroup : fallback.ageGroup;
  const soundEnabled = typeof raw.soundEnabled === "boolean" ? raw.soundEnabled : fallback.soundEnabled;
  const motionEnabled = typeof raw.motionEnabled === "boolean" ? raw.motionEnabled : fallback.motionEnabled;
  const offlinePackProgress = typeof raw.offlinePackProgress === "number"
    && Number.isFinite(raw.offlinePackProgress)
    ? Math.max(0, Math.min(100, Math.floor(raw.offlinePackProgress))) : fallback.offlinePackProgress;
  return {
    favorites: COURSE_IDS.filter(id => favorites.includes(id)),
    ageGroup,
    soundEnabled,
    motionEnabled,
    offlinePackProgress,
  };
}

function mergeCourseProgress(fallback: CourseProgress, value: unknown): CourseProgress {
  const raw = isRecord(value) ? value : {};
  const progress: CourseProgress = { ...fallback };
  progress.stage = JOURNEY_STAGES.includes(raw.stage as JourneyStage) ? raw.stage as JourneyStage : fallback.stage;
  progress.hardwareGuideStatus = HARDWARE_GUIDE_STATUSES.includes(raw.hardwareGuideStatus as HardwareGuideStatus)
    ? raw.hardwareGuideStatus as HardwareGuideStatus : fallback.hardwareGuideStatus;
  progress.snapshot = isRecord(raw.snapshot) && isRecord(raw.snapshot.workspace)
    && typeof raw.snapshot.signature === "string"
    ? { workspace: raw.snapshot.workspace, signature: raw.snapshot.signature } : null;
  progress.practiceResults = Array.isArray(raw.practiceResults)
    ? raw.practiceResults
      .filter((result): result is PracticeResult => isRecord(result)
        && isDateString(result.passedAt) && typeof result.signature === "string" && result.signature.length > 0)
      .map(result => ({ passedAt: result.passedAt, signature: result.signature }))
      .slice(0, 3)
    : [];
  progress.sceneClues = Array.isArray(raw.sceneClues)
    ? raw.sceneClues.filter((item): item is string => typeof item === "string") : [];
  for (const key of ["lessonStep", "hardwareGuideStep"] as const) {
    const step = raw[key];
    progress[key] = typeof step === "number" && Number.isInteger(step) && step >= 0 && step <= 5 ? step : 0;
  }
  progress.recentEdits = Array.isArray(raw.recentEdits)
    ? raw.recentEdits.filter((item): item is string => typeof item === "string").slice(-5) : [];
  progress.problemConfirmed = raw.problemConfirmed === true;
  progress.programValid = raw.programValid === true;
  progress.nearTestPassed = raw.nearTestPassed === true;
  progress.farTestPassed = raw.farTestPassed === true;
  progress.rewardClaimed = raw.rewardClaimed === true;
  progress.reflection = typeof raw.reflection === "string" ? raw.reflection : null;
  progress.completedAt = isDateString(raw.completedAt) ? raw.completedAt : null;
  progress.programSignature = typeof raw.programSignature === "string" ? raw.programSignature : null;
  const legacyCompleted = progress.rewardClaimed === true || progress.stage === "completed";
  if (progress.programSignature === null) {
    progress.nearTestPassed = false;
    progress.farTestPassed = false;
    if (progress.stage === "tested") progress.stage = "building";
    if (!legacyCompleted && progress.lessonStep > 3) progress.lessonStep = 3;
  }
  return progress;
}

export function mergeJourneyState(value: unknown): JourneyState {
  const fallback = createDefaultJourneyState();
  if (!isRecord(value)) return fallback;
  const candidate = value;
  const stars = typeof candidate.stars === "number" && Number.isSafeInteger(candidate.stars) && candidate.stars >= 0
    ? candidate.stars : fallback.stars;
  const xp = typeof candidate.xp === "number" && Number.isSafeInteger(candidate.xp) && candidate.xp >= 0
    ? Math.min(100, candidate.xp) : fallback.xp;
  const merged: JourneyState = {
    version: 1,
    profile: mergeProfile(candidate.profile),
    activeCourse: isCourseId(candidate.activeCourse) ? candidate.activeCourse : fallback.activeCourse,
    stars,
    xp,
    badges: mergeBadges(candidate.badges),
    works: mergeWorks(candidate.works),
    preferences: mergePreferences(candidate.preferences),
    nightlight: mergeCourseProgress(fallback.nightlight, candidate.nightlight),
    alarm: mergeCourseProgress(fallback.alarm, candidate.alarm),
    fan: mergeCourseProgress(fallback.fan, candidate.fan),
  };
  return merged;
}

export function updateProgramValidity(
  state: JourneyState,
  valid: boolean,
  signature: string | null,
  id: CourseId = "nightlight",
): JourneyState {
  const current = state[id];
  const nextSignature = valid && typeof signature === "string" ? signature : null;
  const restored = current.rewardClaimed && nextSignature !== null && current.snapshot?.signature === nextSignature;
  const unchanged = current.programValid === valid && current.programSignature === nextSignature;
  if (unchanged && (!restored || (current.nearTestPassed && current.farTestPassed))) return state;
  const preserveCompleted = current.stage === "completed" || current.rewardClaimed;
  return withCourse(state, id, {
    ...current,
    stage: preserveCompleted ? "completed" : "building",
    lessonStep: preserveCompleted ? current.lessonStep : Math.min(current.lessonStep, 3),
    programValid: valid,
    programSignature: nextSignature,
    nearTestPassed: restored,
    farTestPassed: restored,
  });
}

export function recordNightlightTest(state: JourneyState, mode: "near" | "far", id: CourseId = "nightlight"): JourneyState {
  const current = state[id];
  const key = mode === "near" ? "nearTestPassed" : "farTestPassed";
  if (current[key]) return state;
  const next: CourseProgress = { ...current, [key]: true };
  if (next.stage === "completed") return withCourse(state, id, next);
  next.stage = "building";
  if (next.nearTestPassed && next.farTestPassed) {
    next.stage = "tested";
    next.lessonStep = Math.max(4, next.lessonStep);
  }
  return withCourse(state, id, next);
}

export function completeNightlightJourney(
  state: JourneyState,
  reflection: string,
  completedAt = new Date().toISOString(),
  id: CourseId = "nightlight",
  snapshot?: CourseSnapshot,
): JourneyState {
  const current = state[id];
  if (!current.nearTestPassed || !current.farTestPassed) return state;
  const alreadyGranted = current.rewardClaimed || state.works.some((item) => item.id === id);
  if (alreadyGranted) {
    return withCourse(state, id, {
      ...current,
      stage: "completed",
      lessonStep: 5,
      nearTestPassed: true,
      farTestPassed: true,
      reflection,
      completedAt: current.completedAt ?? completedAt,
      rewardClaimed: true,
    });
  }
  const course = courses[id];
  const task = taskFor(course.asset);
  const work: JourneyWork = { id, title: course.title, skill: course.skill, image: task.cardImage, completedAt };
  const hasBadge = state.badges.includes(course.badge);
  const completed = withCourse(state, id, {
    ...current,
    snapshot: current.snapshot ?? snapshot ?? null,
    stage: "completed",
    lessonStep: 5,
    nearTestPassed: true,
    farTestPassed: true,
    reflection,
    completedAt,
    rewardClaimed: true,
  });
  return {
    ...completed,
    stars: state.stars + course.stars,
    xp: Math.min(100, state.xp + course.xp),
    badges: hasBadge ? state.badges : [...state.badges, course.badge],
    works: state.works.some((item) => item.id === id) ? state.works : [work, ...state.works],
  };
}

export function completedCourses(state: JourneyState) {
  return COURSE_IDS.filter(id => state[id].rewardClaimed || state[id].stage === "completed")
    .map(id => courses[id])
    .sort((a, b) => (state[b.id].completedAt ?? "").localeCompare(state[a.id].completedAt ?? ""));
}


export const avatars = [
  { icon: "🦊", label: "星光狐" },
  { icon: "🐼", label: "竹叶熊" },
  { icon: "🐰", label: "云朵兔" },
  { icon: "🦁", label: "太阳狮" },
];

export function playerTitle(state: JourneyState) {
  return ["新手探险家", "积木探索者", "调试小能手", "星光创作家"][completedCourses(state).length];
}
