import assert from "node:assert/strict";
import test from "node:test";
import { courses } from "../app/data/courses.ts";
import { taskFor } from "../app/data/task-catalog.ts";
import {
  activateCourse,
  BUG_WORKSPACE_KEY,
  completeNightlightJourney,
  confirmNightlightProblem,
  COURSE_IDS,
  createDefaultJourneyState,
  discoverNightlightClue,
  enterCourseWorkshop,
  JOURNEY_STORAGE_KEY,
  mergeJourneyState,
  NIGHTLIGHT_WORKSPACE_KEY,
  recordNightlightTest,
  updateProgramValidity,
  workspaceKey,
} from "../app/features/journey/journey-state.ts";
import {
  clearCourseStorage,
  clearJourneyStorage,
  loadJourneyState,
  saveJourneyState,
  verifiedJourney,
} from "../app/features/journey/journey-storage.ts";

function stateWithTestsPassed(id, signature) {
  let state = updateProgramValidity(createDefaultJourneyState(), true, signature, id);
  state = recordNightlightTest(state, "near", id);
  state = recordNightlightTest(state, "far", id);
  return state;
}

function withMemoryStorage(initial = []) {
  const store = new Map(initial);
  globalThis.window = {
    localStorage: {
      getItem: (key) => store.get(key) ?? null,
      setItem: (key, value) => store.set(key, value),
      removeItem: (key) => store.delete(key),
    },
  };
  return store;
}

test("default state shares one progress shape across all courses and starts on nightlight", () => {
  const state = createDefaultJourneyState();
  assert.equal(state.activeCourse, "nightlight");
  const keys = Object.keys(state.nightlight).sort();
  for (const id of COURSE_IDS) {
    assert.equal(state[id].stage, "not_started");
    assert.equal(state[id].programSignature, null);
    assert.deepEqual(Object.keys(state[id]).sort(), keys, id);
  }
});

test("workspace keys are distinct per course and keep legacy nightlight keys", () => {
  assert.equal(workspaceKey("nightlight", false), NIGHTLIGHT_WORKSPACE_KEY);
  assert.equal(workspaceKey("nightlight", true), BUG_WORKSPACE_KEY);
  const keys = COURSE_IDS.flatMap((id) => [workspaceKey(id, false), workspaceKey(id, true)]);
  assert.equal(new Set(keys).size, keys.length);
  for (const key of keys) {
    assert.notEqual(key, JOURNEY_STORAGE_KEY);
    assert.notEqual(key, "iceblock-profile");
  }
});

test("starting a course activates it and keeps other courses untouched", () => {
  let state = createDefaultJourneyState();
  state = activateCourse(state, "alarm");
  assert.equal(state.activeCourse, "alarm");
  assert.equal(state.alarm.stage, "learning");
  assert.equal(state.nightlight.stage, "not_started");
  assert.equal(state.fan.stage, "not_started");

  state = discoverNightlightClue(state, "sky", "fan");
  assert.equal(state.fan.sceneClues.length, 1);
  assert.equal(state.fan.stage, "learning");
  assert.equal(state.alarm.sceneClues.length, 0);
  assert.equal(state.activeCourse, "alarm");
});

test("per-course learning, workshop, program and test progress stay isolated", () => {
  let state = createDefaultJourneyState();
  for (const clue of Object.keys(courses.alarm.clues)) state = discoverNightlightClue(state, clue, "alarm");
  state = confirmNightlightProblem(state, "alarm");
  assert.equal(state.alarm.problemConfirmed, true);
  assert.equal(state.nightlight.problemConfirmed, false);
  assert.equal(state.fan.problemConfirmed, false);

  state = enterCourseWorkshop(state, "alarm");
  assert.equal(state.alarm.stage, "building");
  assert.equal(state.alarm.lessonStep, 3);
  assert.equal(state.nightlight.stage, "not_started");

  state = updateProgramValidity(state, true, "alarm-sig", "alarm");
  state = recordNightlightTest(state, "near", "alarm");
  state = recordNightlightTest(state, "far", "alarm");
  assert.equal(state.alarm.stage, "tested");
  assert.equal(state.alarm.lessonStep, 4);
  assert.equal(state.nightlight.nearTestPassed, false);
  assert.equal(state.nightlight.programSignature, null);
  assert.equal(state.fan.nearTestPassed, false);

  state = updateProgramValidity(state, true, "fan-sig", "fan");
  assert.equal(state.fan.programSignature, "fan-sig");
  assert.equal(state.alarm.programSignature, "alarm-sig");
  assert.equal(state.alarm.nearTestPassed, true);
});

test("reflection verification checks the draft and signature of the matching course only", () => {
  const store = withMemoryStorage();
  try {
    const alarmTested = stateWithTestsPassed("alarm", "sig-A");
    let state = { ...alarmTested, nightlight: stateWithTestsPassed("nightlight", "sig-N").nightlight };
    saveJourneyState(state);

    store.set(workspaceKey("alarm", false), JSON.stringify({ signature: "sig-A", workspace: {} }));
    assert.deepEqual(verifiedJourney("sig-A", "alarm"), state);
    assert.equal(verifiedJourney("sig-A"), null);
    assert.equal(verifiedJourney("sig-A", "fan"), null);
    assert.equal(verifiedJourney("sig-A", "nightlight"), null);

    store.set(workspaceKey("alarm", true), JSON.stringify({ signature: "sig-A", workspace: {} }));
    store.delete(workspaceKey("alarm", false));
    assert.equal(verifiedJourney("sig-A", "alarm"), null);

    store.set(workspaceKey("nightlight", false), JSON.stringify({ signature: "sig-N", workspace: {} }));
    assert.deepEqual(verifiedJourney("sig-N"), state);
    assert.equal(verifiedJourney("sig-A", "nightlight"), null);

    const changed = updateProgramValidity(state, true, "sig-B", "alarm");
    saveJourneyState(changed);
    store.set(workspaceKey("alarm", false), JSON.stringify({ signature: "sig-A", workspace: {} }));
    assert.equal(verifiedJourney("sig-A", "alarm"), null);
  } finally {
    delete globalThis.window;
  }
});

test("legacy saves without course fields migrate to nightlight and default other courses", () => {
  const legacy = mergeJourneyState({
    stars: 140,
    xp: 90,
    nightlight: {
      stage: "tested",
      lessonStep: 4,
      programValid: true,
      nearTestPassed: true,
      farTestPassed: true,
    },
  });
  assert.equal(legacy.activeCourse, "nightlight");
  assert.equal(legacy.stars, 140);
  assert.equal(legacy.nightlight.programSignature, null);
  assert.equal(legacy.nightlight.nearTestPassed, false);
  assert.equal(legacy.nightlight.farTestPassed, false);
  assert.equal(legacy.nightlight.stage, "building");
  assert.equal(legacy.nightlight.lessonStep, 3);
  assert.equal(legacy.alarm.stage, "not_started");
  assert.equal(legacy.fan.stage, "not_started");
  assert.deepEqual(legacy.alarm.sceneClues, []);

  const bogusActive = mergeJourneyState({ activeCourse: "unknown", nightlight: { lessonStep: 2 } });
  assert.equal(bogusActive.activeCourse, "nightlight");

  const malformed = mergeJourneyState({ activeCourse: "fan", alarm: "broken", fan: null });
  assert.equal(malformed.activeCourse, "fan");
  assert.equal(malformed.alarm.stage, "not_started");
  assert.equal(malformed.fan.stage, "not_started");
});

test("legacy completed course keeps rewards while unsigned tests are cleared", () => {
  const legacy = mergeJourneyState({
    stars: 129,
    xp: 80,
    badges: ["智慧生活徽章"],
    works: [{ id: "nightlight", title: "自动小夜灯", skill: "条件 · 传感", image: "/x.png", completedAt: "2026-08-09T00:00:00.000Z" }],
    nightlight: {
      stage: "completed",
      lessonStep: 5,
      programValid: true,
      nearTestPassed: true,
      farTestPassed: true,
      rewardClaimed: true,
      completedAt: "2026-08-09T00:00:00.000Z",
      reflection: "旧版完成",
    },
  });
  assert.equal(legacy.nightlight.stage, "completed");
  assert.equal(legacy.nightlight.rewardClaimed, true);
  assert.equal(legacy.nightlight.nearTestPassed, false);
  assert.equal(legacy.nightlight.farTestPassed, false);
  assert.equal(legacy.works.length, 1);
  assert.equal(legacy.alarm.stage, "not_started");
});

test("completion grants each course reward once and keeps works ids equal to course ids", () => {
  const alarmTested = stateWithTestsPassed("alarm", "alarm-sig");
  const alarmCompleted = completeNightlightJourney(alarmTested, "等到半小时再响", "2026-12-29T01:00:00.000Z", "alarm");
  const alarmCourse = courses.alarm;
  assert.equal(alarmCompleted.alarm.stage, "completed");
  assert.equal(alarmCompleted.alarm.rewardClaimed, true);
  assert.equal(alarmCompleted.alarm.completedAt, "2026-12-29T01:00:00.000Z");
  assert.equal(alarmCompleted.stars, alarmCourse.stars);
  assert.equal(alarmCompleted.xp, Math.min(100, alarmCourse.xp));
  assert.deepEqual(alarmCompleted.badges, [alarmCourse.badge]);
  assert.equal(alarmCompleted.works.length, 1);
  assert.deepEqual(alarmCompleted.works[0], {
    id: "alarm",
    title: alarmCourse.title,
    skill: alarmCourse.skill,
    image: taskFor(alarmCourse.asset).cardImage,
    completedAt: "2026-12-29T01:00:00.000Z",
  });
  assert.equal(alarmCompleted.nightlight.stage, "not_started");
  assert.equal(alarmCompleted.nightlight.rewardClaimed, false);

  const repeated = completeNightlightJourney(alarmCompleted, "再次总结", "2026-12-30T01:00:00.000Z", "alarm");
  assert.equal(repeated.stars, alarmCompleted.stars);
  assert.equal(repeated.xp, alarmCompleted.xp);
  assert.deepEqual(repeated.badges, alarmCompleted.badges);
  assert.equal(repeated.works.length, 1);
  assert.equal(repeated.alarm.completedAt, "2026-12-29T01:00:00.000Z");
  assert.equal(repeated.alarm.reflection, "再次总结");

  const fanTested = stateWithTestsPassed("fan", "fan-sig");
  const both = completeNightlightJourney(
    { ...repeated, fan: fanTested.fan },
    "温度高就转快",
    "2026-12-31T01:00:00.000Z",
    "fan",
  );
  assert.equal(both.stars, alarmCompleted.stars + courses.fan.stars);
  assert.equal(both.xp, Math.min(100, alarmCompleted.xp + courses.fan.xp));
  assert.deepEqual(both.badges, [alarmCourse.badge, courses.fan.badge]);
  assert.deepEqual(both.works.map((work) => work.id), ["fan", "alarm"]);

  const fanRetested = recordNightlightTest(
    recordNightlightTest(updateProgramValidity(both, true, "fan-sig-2", "fan"), "near", "fan"),
    "far",
    "fan",
  );
  const stressAgain = completeNightlightJourney(fanRetested, "再来一次", "2027-01-01T01:00:00.000Z", "fan");
  assert.equal(stressAgain.stars, both.stars);
  assert.equal(stressAgain.works.length, 2);
  assert.equal(stressAgain.fan.completedAt, "2026-12-31T01:00:00.000Z");

  const notTested = completeNightlightJourney(createDefaultJourneyState(), "没测完", undefined, "alarm");
  assert.equal(notTested.stars, 0);
  assert.equal(notTested.works.length, 0);
  assert.equal(notTested.alarm.stage, "not_started");
});

test("rewards are not granted twice even if works already contain the course after progress reset", () => {
  const completed = completeNightlightJourney(
    stateWithTestsPassed("fan", "fan-sig"),
    "第一次",
    "2026-12-31T01:00:00.000Z",
    "fan",
  );
  const recovered = {
    ...completed,
    fan: { ...completed.fan, rewardClaimed: false, stage: "building" },
  };
  const finished = completeNightlightJourney(recovered, "第二次", "2027-02-01T01:00:00.000Z", "fan");
  assert.equal(finished.fan.stage, "completed");
  assert.equal(finished.fan.rewardClaimed, true);
  assert.equal(finished.fan.completedAt, "2026-12-31T01:00:00.000Z");
  assert.equal(finished.stars, completed.stars);
  assert.equal(finished.works.length, 1);
});

test("save and load keep the active course and every course's latest progress", () => {
  const store = withMemoryStorage();
  try {
    let state = createDefaultJourneyState();
    state = activateCourse(state, "fan");
    state = discoverNightlightClue(state, "sky", "fan");
    state = updateProgramValidity(state, true, "fan-sig", "fan");
    state = updateProgramValidity(state, true, "alarm-sig", "alarm");
    saveJourneyState(state);
    const restored = loadJourneyState();
    assert.equal(restored.activeCourse, "fan");
    assert.equal(restored.fan.sceneClues.length, 1);
    assert.equal(restored.fan.programSignature, "fan-sig");
    assert.equal(restored.alarm.programSignature, "alarm-sig");
    assert.equal(store.has(JOURNEY_STORAGE_KEY), true);
  } finally {
    delete globalThis.window;
  }
});

test("clearing one course workspace leaves other courses and journey progress untouched", () => {
  const store = withMemoryStorage();
  try {
    const entries = [
      JOURNEY_STORAGE_KEY,
      "iceblock-profile",
      ...COURSE_IDS.flatMap((id) => [workspaceKey(id, false), workspaceKey(id, true)]),
    ];
    for (const key of entries) store.set(key, "{}");
    clearCourseStorage("alarm");
    assert.equal(store.has(workspaceKey("alarm", false)), false);
    assert.equal(store.has(workspaceKey("alarm", true)), false);
    for (const key of entries.filter((key) => !key.startsWith(workspaceKey("alarm")))) {
      assert.equal(store.has(key), true, key);
    }
  } finally {
    delete globalThis.window;
  }
});

test("full reset clears every course workspace, journey state and legacy profile", () => {
  const store = withMemoryStorage();
  try {
    const entries = [
      JOURNEY_STORAGE_KEY,
      "iceblock-profile",
      ...COURSE_IDS.flatMap((id) => [workspaceKey(id, false), workspaceKey(id, true)]),
    ];
    for (const key of entries) store.set(key, "{}");
    clearJourneyStorage();
    for (const key of entries) assert.equal(store.has(key), false, key);
    const fresh = loadJourneyState();
    assert.equal(fresh.activeCourse, "nightlight");
    assert.equal(fresh.stars, 0);
    assert.equal(fresh.alarm.stage, "not_started");
    assert.equal(fresh.fan.stage, "not_started");
  } finally {
    delete globalThis.window;
  }
});

test("只有已通关的原版签名恢复双测，兼容已丢失标记的存档", () => {
  const snapshot = { signature: "original", workspace: {} };
  const completed = completeNightlightJourney(
    stateWithTestsPassed("fan", snapshot.signature), "调速", undefined, "fan", snapshot,
  );
  const edited = updateProgramValidity(completed, true, "different", "fan");
  assert.equal(edited.fan.nearTestPassed || edited.fan.farTestPassed, false);
  const restored = updateProgramValidity(edited, true, snapshot.signature, "fan");
  assert.deepEqual(restored, completed);
  const legacy = { ...restored, fan: { ...restored.fan, farTestPassed: false } };
  assert.deepEqual(updateProgramValidity(legacy, true, snapshot.signature, "fan"), completed);
});
