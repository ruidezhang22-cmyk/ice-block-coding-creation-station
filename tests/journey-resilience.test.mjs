import assert from "node:assert/strict";
import test from "node:test";
import { completedCourses, JOURNEY_STORAGE_KEY, mergeJourneyState, playerTitle, workspaceKey } from "../app/features/journey/journey-state.ts";
import { createEmptyGrowth, GROWTH_STORAGE_KEY } from "../app/features/creative/growth.ts";
import { createProject, PROJECT_PREFIX, saveProject } from "../app/features/creative/projects.ts";
import { ACTIVE_PROFILE } from "../app/features/journey/scope.ts";
import { exportHealthyBackup, parseBackup, scanProfileIssues } from "../app/features/journey/backup.ts";

const store = new Map();
const storage = {
  get length() { return store.size; },
  getItem: key => store.get(key) ?? null,
  key: index => [...store.keys()][index],
  removeItem: key => store.delete(key),
  setItem: (key, value) => store.set(key, String(value)),
};
Object.defineProperty(globalThis, "localStorage", { configurable: true, value: storage });
Object.defineProperty(globalThis, "window", { configurable: true, value: { localStorage: storage } });

function scoped(key) {
  return "iceblock:student:kid-a:" + key;
}

test("corrupt top-level fields are sanitized without losing healthy progress", () => {
  const healthyWork = { id: "fan", title: "风车", skill: "循环 · 电机", image: "/x.png", completedAt: "2026-12-29T00:00:00.000Z" };
  const merged = mergeJourneyState({
    version: 1,
    stars: { bad: true },
    xp: -5,
    badges: [1, "智慧生活徽章", null, "智慧生活徽章"],
    works: [healthyWork, null, { id: "alarm", title: 3, skill: "", image: "", completedAt: "x" }, { ...healthyWork, title: "重复" }],
    preferences: { favorites: ["fan", 3, "bogus", "fan"], ageGroup: "成年", soundEnabled: "no", motionEnabled: 0, offlinePackProgress: 250 },
    profile: { nickname: "小星", avatar: 99 },
    activeCourse: "alarm",
    nightlight: {
      stage: "broken", lessonStep: 2, hardwareGuideStatus: "weird", hardwareGuideStep: 99,
      problemConfirmed: "yes", programValid: 1, nearTestPassed: "true", farTestPassed: 0, rewardClaimed: "yes",
      sceneClues: ["sky", 5, null], recentEdits: ["a", {}, "b"], completedAt: "not-a-date", reflection: { x: 1 },
      programSignature: 12,
      practiceResults: [
        { passedAt: "x", signature: "sig" },
        { passedAt: "2026-12-29T00:00:00.000Z", signature: "" },
        { passedAt: "2026-12-29T00:00:00.000Z", signature: "ok" },
      ],
      snapshot: { signature: "sig", workspace: "bad" },
    },
    alarm: { stage: "learning", lessonStep: 4, problemConfirmed: true, sceneClues: ["sky"], snapshot: { signature: "sig", workspace: {} } },
    fan: null,
  });
  assert.equal(merged.stars, 0);
  assert.equal(merged.xp, 0);
  assert.deepEqual(merged.badges, ["智慧生活徽章"]);
  assert.deepEqual(merged.works, [healthyWork]);
  assert.deepEqual(merged.preferences, { favorites: ["fan"], ageGroup: "6–9 岁", soundEnabled: true, motionEnabled: true, offlinePackProgress: 100 });
  assert.deepEqual(merged.profile, { nickname: "小星", avatar: 0 });
  assert.equal(merged.activeCourse, "alarm");
  assert.equal(merged.nightlight.stage, "not_started");
  assert.equal(merged.nightlight.lessonStep, 2);
  assert.equal(merged.nightlight.hardwareGuideStatus, "not_started");
  assert.equal(merged.nightlight.hardwareGuideStep, 0);
  assert.equal(merged.nightlight.problemConfirmed, false);
  assert.equal(merged.nightlight.programValid, false);
  assert.equal(merged.nightlight.nearTestPassed, false);
  assert.equal(merged.nightlight.farTestPassed, false);
  assert.equal(merged.nightlight.rewardClaimed, false);
  assert.deepEqual(merged.nightlight.sceneClues, ["sky"]);
  assert.deepEqual(merged.nightlight.recentEdits, ["a", "b"]);
  assert.equal(merged.nightlight.completedAt, null);
  assert.equal(merged.nightlight.reflection, null);
  assert.equal(merged.nightlight.programSignature, null);
  assert.deepEqual(merged.nightlight.practiceResults, [{ passedAt: "2026-12-29T00:00:00.000Z", signature: "ok" }]);
  assert.equal(merged.nightlight.snapshot, null);
  assert.equal(merged.alarm.stage, "learning");
  assert.equal(merged.alarm.lessonStep, 3);
  assert.equal(merged.alarm.problemConfirmed, true);
  assert.deepEqual(merged.alarm.sceneClues, ["sky"]);
  assert.deepEqual(merged.alarm.snapshot, { signature: "sig", workspace: {} });
  assert.equal(merged.fan.stage, "not_started");
});

test("non-object and primitive values never crash derived helpers", () => {
  for (const bad of [null, undefined, "x", 42, [], { stars: [], xp: {}, badges: {}, works: "x", preferences: "x", profile: 7, nightlight: "x", alarm: [], fan: 0 }]) {
    const state = mergeJourneyState(bad);
    assert.equal(state.stars, 0);
    assert.equal(state.xp, 0);
    assert.equal(completedCourses(state).length, 0);
    assert.equal(playerTitle(state), "新手探险家");
  }
  const healthy = mergeJourneyState({
    stars: 42, xp: 100,
    nightlight: { stage: "completed", rewardClaimed: true, completedAt: "2026-12-29T00:00:00.000Z" },
  });
  assert.equal(healthy.stars, 42);
  assert.equal(healthy.xp, 100);
  assert.equal(completedCourses(healthy).length, 1);
});

test("scan locates corrupt journey, growth, draft, project and history data and healthy backup restores valid parts", async () => {
  store.clear();
  store.set(ACTIVE_PROFILE, "kid-a|session");
  const healthyWork = { id: "fan", title: "风车", skill: "循环 · 电机", image: "/x.png", completedAt: "2026-12-29T00:00:00.000Z" };
  store.set(scoped(JOURNEY_STORAGE_KEY), JSON.stringify({
    version: 1,
    activeCourse: "alarm",
    stars: {},
    xp: "bad",
    badges: [1, "徽章"],
    works: [healthyWork, { id: "broken" }],
    preferences: { favorites: ["fan", "nope"], motionEnabled: "yes" },
    nightlight: { stage: "learning", sceneClues: ["sky"], lessonStep: 2, problemConfirmed: true },
    alarm: { stage: "learning", lessonStep: 4 },
  }));
  store.set(scoped(GROWTH_STORAGE_KEY), "{broken");
  store.set(scoped(workspaceKey("alarm")), JSON.stringify({ workspace: {}, signature: "sig-alarm" }));
  store.set(scoped(workspaceKey("nightlight")), "{broken");
  store.set(scoped(workspaceKey("fan", true)), JSON.stringify({ workspace: { unknown: true }, signature: null }));
  const project = createProject("fan", "健康作品", {});
  saveProject(project, { title: "健康作品2" });
  const validVersion = JSON.parse(store.get(scoped(PROJECT_PREFIX + project.id + ":history")))[0];
  store.set(scoped(PROJECT_PREFIX + project.id + ":history"), JSON.stringify([validVersion, { revision: "bad" }]));
  store.set(scoped(PROJECT_PREFIX + "bad-project"), "{broken");
  store.set(scoped(PROJECT_PREFIX + "orphan:history"), "[]");
  store.set("iceblock:student:kid-b:" + GROWTH_STORAGE_KEY, "{broken");

  const issues = await scanProfileIssues();
  const byKey = new Map(issues.map(item => [item.key, item]));
  const journeyIssue = byKey.get(JOURNEY_STORAGE_KEY);
  for (const field of ["stars", "xp", "badges", "works", "preferences"]) {
    assert.ok(journeyIssue.reason.includes(field), field);
  }
  assert.equal(byKey.get(GROWTH_STORAGE_KEY).label, "成长记录");
  assert.equal(byKey.get(GROWTH_STORAGE_KEY).raw, "{broken");
  assert.ok(byKey.get(workspaceKey("nightlight")).label.includes("草稿"));
  assert.equal(byKey.get(workspaceKey("nightlight")).raw, "{broken");
  assert.ok(byKey.get(workspaceKey("fan", true)).reason.length > 0);
  const historyIssue = byKey.get(PROJECT_PREFIX + project.id + ":history");
  assert.ok(historyIssue.reason.includes("跳过"));
  assert.ok(historyIssue.raw.includes("bad"));
  assert.ok(byKey.get(PROJECT_PREFIX + "bad-project").label.includes("自由作品"));
  assert.ok(byKey.has(PROJECT_PREFIX + "orphan:history"));
  assert.equal(issues.filter(item => item.key === GROWTH_STORAGE_KEY).length, 1);

  const before = new Map(store);
  const { text, issues: exportIssues } = await exportHealthyBackup();
  assert.deepEqual(store, before);
  assert.equal(exportIssues.length, issues.length);
  const data = parseBackup(text);
  assert.equal(data.journey.activeCourse, "alarm");
  assert.equal(data.journey.stars, 0);
  assert.deepEqual(data.journey.works, [healthyWork]);
  assert.deepEqual(data.journey.nightlight.sceneClues, ["sky"]);
  assert.equal(data.journey.nightlight.lessonStep, 2);
  assert.equal(data.journey.alarm.lessonStep, 3);
  assert.equal(data.growth.version, 1);
  assert.deepEqual(data.growth.timeline, []);
  assert.equal(data.drafts.length, 1);
  assert.equal(data.drafts[0].id, "alarm");
  assert.equal(data.drafts[0].signature, "sig-alarm");
  assert.equal(data.projects.length, 1);
  assert.equal(data.projects[0].project.title, "健康作品2");
  assert.equal(data.projects[0].history.length, 1);
  assert.equal(data.projects[0].history[0].revision, 1);
});

test("corrupt journey JSON falls back to healthy defaults and raw download is available", async () => {
  store.clear();
  store.set(ACTIVE_PROFILE, "kid-a|session");
  store.set(scoped(JOURNEY_STORAGE_KEY), "{broken");
  const issues = await scanProfileIssues();
  assert.equal(issues.length, 1);
  assert.equal(issues[0].key, JOURNEY_STORAGE_KEY);
  assert.equal(issues[0].raw, "{broken");
  const { text, issues: exportIssues } = await exportHealthyBackup();
  assert.equal(exportIssues.length, 1);
  const data = parseBackup(text);
  assert.equal(data.journey.stars, 0);
  assert.deepEqual(data.drafts, []);
});

test("growth with invalid entries keeps healthy counts and reports location", async () => {
  store.clear();
  store.set(ACTIVE_PROFILE, "kid-a|session");
  const growth = createEmptyGrowth();
  growth.courses.fan.counts.hint = 3;
  growth.courses.fan.counts.prediction = 1e30;
  growth.timeline.push({ at: "bad", courseId: "fan", event: "hint", level: 99 });
  store.set(scoped(GROWTH_STORAGE_KEY), JSON.stringify(growth));
  const issues = await scanProfileIssues();
  assert.equal(issues.length, 1);
  assert.equal(issues[0].key, GROWTH_STORAGE_KEY);
  const data = parseBackup((await exportHealthyBackup()).text);
  assert.equal(data.growth.courses.fan.counts.hint, 3);
  assert.equal(data.growth.courses.fan.counts.prediction, 0);
  assert.equal(data.growth.timeline.length, 0);
});

test("healthy legacy profile survives a broken journey and missing project id is reported", async () => {
  store.clear();
  store.set(ACTIVE_PROFILE, "kid-a|session");
  store.set(scoped(JOURNEY_STORAGE_KEY), "{broken");
  store.set(scoped("iceblock-profile"), JSON.stringify({ nickname: "小星", avatar: 0 }));
  store.set(scoped(PROJECT_PREFIX), "data");
  const { text, issues } = await exportHealthyBackup();
  assert.equal(parseBackup(text).journey.profile.nickname, "小星");
  assert.ok(issues.some(item => item.key === PROJECT_PREFIX && item.raw === "data"));
});

test("a snapshot that cannot pass recompilation is isolated before download", async () => {
  store.clear();
  store.set(ACTIVE_PROFILE, "kid-a|session");
  const raw = JSON.stringify({
    stars: 6,
    fan: { stage: "completed", rewardClaimed: true, snapshot: { signature: "stale", workspace: {} } },
  });
  store.set(scoped(JOURNEY_STORAGE_KEY), raw);
  const { text, issues } = await exportHealthyBackup();
  assert.equal(issues.find(item => item.key === JOURNEY_STORAGE_KEY).raw, raw);
  const { journey } = parseBackup(text);
  assert.equal(journey.fan.snapshot, null);
  assert.equal(journey.stars, 6);
  assert.equal(store.get(scoped(JOURNEY_STORAGE_KEY)), raw);
});
