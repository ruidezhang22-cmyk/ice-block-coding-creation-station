import assert from "node:assert/strict";
import test from "node:test";
import {
  BUG_WORKSPACE_KEY,
  completeNightlightJourney,
  createDefaultJourneyState,
  JOURNEY_STORAGE_KEY,
  mergeJourneyState,
  NIGHTLIGHT_WORKSPACE_KEY,
  recordNightlightTest,
  updateProgramValidity,
} from "../app/features/journey/journey-state.ts";
import { clearJourneyStorage, loadJourneyState, saveJourneyState, verifiedJourney } from "../app/features/journey/journey-storage.ts";

function stateWithTestsPassed(signature) {
  let state = updateProgramValidity(createDefaultJourneyState(), true, signature);
  state = recordNightlightTest(state, "near");
  state = recordNightlightTest(state, "far");
  return state;
}

function completedState(signature) {
  return completeNightlightJourney(stateWithTestsPassed(signature), "用距离判断灯光", "2026-08-09T00:00:00.000Z");
}

test("default state starts with no program signature and exports a distinct bug workspace key", () => {
  const state = createDefaultJourneyState();
  assert.equal(state.nightlight.programSignature, null);
  assert.equal(typeof BUG_WORKSPACE_KEY, "string");
  assert.ok(BUG_WORKSPACE_KEY.length > 0);
  assert.notEqual(BUG_WORKSPACE_KEY, NIGHTLIGHT_WORKSPACE_KEY);
  assert.notEqual(BUG_WORKSPACE_KEY, JOURNEY_STORAGE_KEY);
});

test("same logical signature keeps test results while a changed signature clears both tests", () => {
  const tested = stateWithTestsPassed("sig-A");
  assert.equal(tested.nightlight.programSignature, "sig-A");
  assert.equal(tested.nightlight.nearTestPassed, true);
  assert.equal(tested.nightlight.farTestPassed, true);
  assert.equal(tested.nightlight.stage, "tested");

  const unchanged = updateProgramValidity(tested, true, "sig-A");
  assert.equal(unchanged.nightlight.nearTestPassed, true);
  assert.equal(unchanged.nightlight.farTestPassed, true);
  assert.equal(unchanged.nightlight.stage, "tested");

  const changed = updateProgramValidity(tested, true, "sig-B");
  assert.equal(changed.nightlight.programSignature, "sig-B");
  assert.equal(changed.nightlight.programValid, true);
  assert.equal(changed.nightlight.nearTestPassed, false);
  assert.equal(changed.nightlight.farTestPassed, false);
  assert.equal(changed.nightlight.stage, "building");
});

test("an invalid program clears both current tests and its signature", () => {
  const tested = stateWithTestsPassed("sig-A");
  const invalid = updateProgramValidity(tested, false, null);
  assert.equal(invalid.nightlight.programValid, false);
  assert.equal(invalid.nightlight.programSignature, null);
  assert.equal(invalid.nightlight.nearTestPassed, false);
  assert.equal(invalid.nightlight.farTestPassed, false);
  assert.equal(invalid.nightlight.stage, "building");
});

test("changing a claimed program preserves completion and historical rewards and allows retesting", () => {
  const completed = completedState("sig-A");
  const changed = updateProgramValidity(completed, true, "sig-B");

  assert.equal(changed.nightlight.stage, "completed");
  assert.equal(changed.nightlight.rewardClaimed, true);
  assert.equal(changed.nightlight.completedAt, "2026-08-09T00:00:00.000Z");
  assert.equal(changed.nightlight.reflection, "用距离判断灯光");
  assert.equal(changed.nightlight.programSignature, "sig-B");
  assert.equal(changed.nightlight.nearTestPassed, false);
  assert.equal(changed.nightlight.farTestPassed, false);
  assert.equal(changed.stars, completed.stars);
  assert.equal(changed.xp, completed.xp);
  assert.deepEqual(changed.badges, completed.badges);
  assert.deepEqual(changed.works, completed.works);

  const near = recordNightlightTest(changed, "near");
  assert.equal(near.nightlight.nearTestPassed, true);
  assert.equal(near.nightlight.farTestPassed, false);
  assert.equal(near.nightlight.stage, "completed");

  const far = recordNightlightTest(near, "far");
  assert.equal(far.nightlight.nearTestPassed, true);
  assert.equal(far.nightlight.farTestPassed, true);
  assert.equal(far.nightlight.stage, "completed");

  const finishedAgain = completeNightlightJourney(far, "重新测试后仍然正确", "2026-08-11T00:00:00.000Z");
  assert.equal(finishedAgain.nightlight.stage, "completed");
  assert.equal(finishedAgain.nightlight.rewardClaimed, true);
  assert.equal(finishedAgain.nightlight.completedAt, "2026-08-09T00:00:00.000Z");
  assert.equal(finishedAgain.nightlight.reflection, "重新测试后仍然正确");
  assert.equal(finishedAgain.stars, completed.stars);
  assert.equal(finishedAgain.xp, completed.xp);
  assert.equal(finishedAgain.works.length, 1);
});

test("legacy incomplete saves lose unsigned test results", () => {
  const legacy = mergeJourneyState({
    stars: 140,
    nightlight: {
      stage: "tested",
      lessonStep: 4,
      programValid: true,
      nearTestPassed: true,
      farTestPassed: true,
    },
  });
  assert.equal(legacy.stars, 140);
  assert.equal(legacy.nightlight.programSignature, null);
  assert.equal(legacy.nightlight.nearTestPassed, false);
  assert.equal(legacy.nightlight.farTestPassed, false);
  assert.equal(legacy.nightlight.stage, "building");
  assert.equal(legacy.nightlight.lessonStep, 3);
});

test("legacy completed saves keep rewards but require fresh tests on unsigned drafts", () => {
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

  const adopted = updateProgramValidity(legacy, true, "saved-signature");
  assert.equal(adopted.nightlight.programSignature, "saved-signature");
  assert.equal(adopted.nightlight.nearTestPassed, false);
  assert.equal(adopted.nightlight.farTestPassed, false);
  assert.equal(adopted.nightlight.stage, "completed");

  const edited = updateProgramValidity(adopted, true, "edited-signature");
  assert.equal(edited.nightlight.stage, "completed");
  assert.equal(edited.nightlight.rewardClaimed, true);
  assert.equal(edited.nightlight.nearTestPassed, false);
  assert.equal(edited.nightlight.farTestPassed, false);
  assert.equal(edited.works.length, 1);
  assert.equal(edited.stars, 129);
});

test("reset clears the bug workspace key together with journey and workshop storage", () => {
  const store = new Map([
    [JOURNEY_STORAGE_KEY, "{}"],
    [NIGHTLIGHT_WORKSPACE_KEY, "{}"],
    [BUG_WORKSPACE_KEY, "{}"],
    ["iceblock-profile", "{}"],
  ]);
  globalThis.window = {
    localStorage: {
      getItem: (key) => store.get(key) ?? null,
      setItem: (key, value) => store.set(key, value),
      removeItem: (key) => store.delete(key),
    },
  };
  try {
    clearJourneyStorage();
    assert.equal(store.has(JOURNEY_STORAGE_KEY), false);
    assert.equal(store.has(NIGHTLIGHT_WORKSPACE_KEY), false);
    assert.equal(store.has(BUG_WORKSPACE_KEY), false);
    assert.equal(store.has("iceblock-profile"), false);
    assert.equal(loadJourneyState().stars, 0);
  } finally {
    delete globalThis.window;
  }
});

test("localStorage write and clear failures do not throw", () => {
  globalThis.window = {
    localStorage: {
      getItem: () => { throw new Error("blocked"); },
      setItem: () => { throw new Error("quota"); },
      removeItem: () => { throw new Error("blocked"); },
    },
  };
  try {
    assert.doesNotThrow(() => saveJourneyState(createDefaultJourneyState()));
    assert.doesNotThrow(() => clearJourneyStorage());
    assert.equal(loadJourneyState().stars, 0);
  } finally {
    delete globalThis.window;
  }
});

test("reflection requires both latest scores and the saved draft to match the tested program", () => {
  const store = new Map();
  globalThis.window = { localStorage: {
    getItem: key => store.get(key) ?? null,
    setItem: (key, value) => store.set(key, value),
  } };
  try {
    const tested = stateWithTestsPassed("original");
    saveJourneyState(tested);
    assert.equal(verifiedJourney("original"), null);
    store.set(NIGHTLIGHT_WORKSPACE_KEY, JSON.stringify({ signature: "original", workspace: {} }));
    assert.deepEqual(verifiedJourney("original"), tested);
    store.set(NIGHTLIGHT_WORKSPACE_KEY, JSON.stringify({ signature: "modified", workspace: {} }));
    assert.equal(verifiedJourney("original"), null);
    assert.equal(verifiedJourney("modified"), null);
    saveJourneyState(updateProgramValidity(tested, true, "modified"));
    assert.equal(verifiedJourney("modified"), null);
  } finally {
    delete globalThis.window;
  }
});
