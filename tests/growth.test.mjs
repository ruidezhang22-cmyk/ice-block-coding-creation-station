import assert from "node:assert/strict";
import test from "node:test";
import { courses } from "../app/data/courses.ts";
import {
  GROWTH_EVENT_NAME,
  GROWTH_STORAGE_KEY,
  MAX_GROWTH_TIMELINE,
  clearGrowth,
  trackChallenge,
  createEmptyGrowth,
  loadGrowth,
  mergeGrowth,
  recordGrowth,
  summarizeGrowth,
} from "../app/features/creative/growth.ts";
import {
  completeNightlightJourney,
  confirmNightlightProblem,
  createDefaultJourneyState,
  discoverNightlightClue,
  recordNightlightTest,
  updateProgramValidity,
} from "../app/features/journey/journey-state.ts";

function withMemoryStorage(initial = [], extras = {}) {
  const store = new Map(initial);
  globalThis.window = {
    localStorage: {
      getItem: (key) => store.get(key) ?? null,
      setItem: (key, value) => store.set(key, String(value)),
      removeItem: (key) => store.delete(key),
    },
    ...extras,
  };
  return store;
}

function cleanupWindow(t) {
  t.after(() => {
    delete globalThis.window;
  });
}

function completedNightlightState(reflection = "距离是输入，判断决定灯光") {
  let state = updateProgramValidity(createDefaultJourneyState(), true, "sig-nightlight", "nightlight");
  state = recordNightlightTest(state, "near", "nightlight");
  state = recordNightlightTest(state, "far", "nightlight");
  return completeNightlightJourney(state, reflection, "2026-12-29T08:00:00.000Z", "nightlight");
}

test("recordGrowth accumulates per course and keeps hint levels bounded and maxed", (t) => {
  cleanupWindow(t);
  withMemoryStorage();

  recordGrowth("nightlight", "hint", 2);
  recordGrowth("nightlight", "hint", 5);
  recordGrowth("nightlight", "hint", 3);
  recordGrowth("nightlight", "bugFixed");
  recordGrowth("alarm", "prediction");
  recordGrowth("alarm", "creativeRun");

  const data = loadGrowth();
  assert.deepEqual(data.courses.nightlight.counts, { hint: 3, bugFixed: 1, prediction: 0, creativeRun: 0 });
  assert.equal(data.courses.nightlight.hintMaxLevel, 5);
  assert.deepEqual(data.courses.alarm.counts, { hint: 0, bugFixed: 0, prediction: 1, creativeRun: 1 });
  assert.deepEqual(data.courses.fan.counts, { hint: 0, bugFixed: 0, prediction: 0, creativeRun: 0 });
  assert.equal(data.timeline.length, 6);
  assert.deepEqual(data.timeline[0], { ...data.timeline[0], courseId: "nightlight", event: "hint", level: 2 });
  assert.equal(data.timeline[4].courseId, "alarm");
  assert.equal(data.timeline[4].event, "prediction");
  assert.equal("level" in data.timeline[4], false);

  recordGrowth("fan", "hint", 99);
  recordGrowth("fan", "hint", -4);
  recordGrowth("fan", "hint", Number.NaN);
  recordGrowth("fan", "hint", "3");
  const fan = loadGrowth().courses.fan;
  assert.equal(fan.counts.hint, 4);
  assert.equal(fan.hintMaxLevel, 5);
  const levels = loadGrowth().timeline.filter((item) => item.courseId === "fan").map((item) => item.level);
  assert.deepEqual(levels, [5, 1, undefined, undefined]);

  const before = window.localStorage.getItem(GROWTH_STORAGE_KEY);
  recordGrowth("unknown", "hint", 2);
  recordGrowth("fan", "bogus");
  assert.equal(window.localStorage.getItem(GROWTH_STORAGE_KEY), before);
});

test("recordGrowth caps the stored timeline while counts keep accumulating", (t) => {
  cleanupWindow(t);
  withMemoryStorage();

  for (let index = 0; index < MAX_GROWTH_TIMELINE + 5; index += 1) {
    recordGrowth("fan", "creativeRun");
  }

  const data = loadGrowth();
  assert.equal(data.timeline.length, MAX_GROWTH_TIMELINE);
  assert.equal(data.courses.fan.counts.creativeRun, MAX_GROWTH_TIMELINE + 5);
  assert.ok(data.timeline.every((item) => item.event === "creativeRun" && item.courseId === "fan"));
});

test("recordGrowth notifies open panels through a guarded custom event", (t) => {
  cleanupWindow(t);
  const dispatched = [];
  withMemoryStorage([], {
    dispatchEvent: (event) => {
      dispatched.push(event.type);
      return true;
    },
  });

  recordGrowth("alarm", "bugFixed");
  assert.deepEqual(dispatched, [GROWTH_EVENT_NAME]);

  const store = withMemoryStorage([], {
    dispatchEvent: () => {
      throw new Error("blocked");
    },
  });
  assert.doesNotThrow(() => recordGrowth("alarm", "bugFixed"));
  assert.equal(store.has(GROWTH_STORAGE_KEY), true);
});

test("clearGrowth removes only the growth key and is safe without storage", (t) => {
  cleanupWindow(t);
  const store = withMemoryStorage([["other-key", "keep-me"]]);
  recordGrowth("nightlight", "prediction");
  assert.equal(store.has(GROWTH_STORAGE_KEY), true);

  clearGrowth();
  assert.equal(store.has(GROWTH_STORAGE_KEY), false);
  assert.equal(store.get("other-key"), "keep-me");
  assert.deepEqual(loadGrowth(), createEmptyGrowth());

  delete globalThis.window;
  assert.doesNotThrow(() => clearGrowth());
  assert.doesNotThrow(() => recordGrowth("nightlight", "hint", 1));
  assert.deepEqual(loadGrowth(), createEmptyGrowth());
});

test("storage failures and malformed saved data fall back to an empty record", (t) => {
  cleanupWindow(t);
  const store = withMemoryStorage([[GROWTH_STORAGE_KEY, "not-json"]]);
  assert.deepEqual(loadGrowth(), createEmptyGrowth());

  recordGrowth("nightlight", "bugFixed");
  assert.equal(loadGrowth().courses.nightlight.counts.bugFixed, 1);
  assert.equal(store.has(GROWTH_STORAGE_KEY), true);

  globalThis.window = {
    localStorage: {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("full");
      },
      removeItem: () => {
        throw new Error("blocked");
      },
    },
  };
  assert.deepEqual(loadGrowth(), createEmptyGrowth());
  assert.doesNotThrow(() => recordGrowth("alarm", "hint", 2));
  assert.doesNotThrow(() => clearGrowth());

  const merged = mergeGrowth({
    version: 99,
    courses: {
      nightlight: {
        counts: { hint: -3, bugFixed: "2", prediction: 2.9, creativeRun: null },
        hintMaxLevel: 99,
      },
      alarm: null,
    },
    timeline: [
      { at: "2026-12-29T09:00:00.000Z", courseId: "nightlight", event: "hint", level: 12 },
      { at: "not-a-date", courseId: "alarm", event: "hint", level: 2 },
      { at: "2026-12-29T09:00:00.000Z", courseId: "unknown", event: "hint" },
      { at: "2026-12-29T09:00:00.000Z", courseId: "fan", event: "unknown" },
      { at: "2026-12-29T09:00:00.000Z", courseId: "fan", event: "prediction", level: 4 },
      null,
    ],
  });
  assert.deepEqual(merged.courses.nightlight.counts, { hint: 0, bugFixed: 0, prediction: 2, creativeRun: 0 });
  assert.equal(merged.courses.nightlight.hintMaxLevel, 5);
  assert.deepEqual(merged.courses.alarm, createEmptyGrowth().courses.alarm);
  assert.equal(merged.timeline.length, 2);
  assert.equal(merged.timeline[0].level, 5);
  assert.equal("level" in merged.timeline[1], false);
  assert.deepEqual(mergeGrowth(null), createEmptyGrowth());
  assert.deepEqual(mergeGrowth([]), createEmptyGrowth());
});

test("summarizeGrowth starts empty with all six dimensions and no invented evidence", () => {
  const summary = summarizeGrowth(createEmptyGrowth(), createDefaultJourneyState(), []);
  assert.deepEqual(summary.dimensions.map((item) => item.name), [
    "逻辑",
    "问题分解",
    "调试",
    "创造",
    "独立学习",
    "表达",
  ]);
  assert.equal(summary.hasActivity, false);
  assert.equal(summary.hasGrowthRecord, false);
  assert.equal(summary.isLegacySave, false);
  assert.equal(summary.completed.length, 0);
  assert.equal(summary.projects.length, 0);
  assert.equal(summary.timeline.length, 0);
  for (const dimension of summary.dimensions) {
    assert.equal(dimension.score, 0);
    assert.deepEqual(dimension.evidence, []);
    assert.ok(dimension.advice.length > 0);
    assert.ok(dimension.parentTip.length > 0);
  }
  assert.match(
    summary.dimensions.find((item) => item.id === "independent").note,
    /不评价/,
  );
});

test("old saves with course progress but no behavior records are presented honestly", () => {
  const state = completedNightlightState();
  const summary = summarizeGrowth(createEmptyGrowth(), state, []);

  assert.equal(summary.hasActivity, true);
  assert.equal(summary.hasGrowthRecord, false);
  assert.equal(summary.isLegacySave, true);
  assert.equal(summary.completed.length, 1);
  assert.equal(summary.completed[0].title, courses.nightlight.title);
  assert.equal(summary.completed[0].badge, courses.nightlight.badge);
  assert.equal(summary.completed[0].reflection, "距离是输入，判断决定灯光");
  assert.equal(summary.completed[0].completedAt, "2026-12-29T08:00:00.000Z");

  assert.equal(summary.counts.hint, 0);
  assert.equal(summary.counts.bugFixed, 0);
  const dimensions = Object.fromEntries(summary.dimensions.map((item) => [item.id, item]));
  assert.deepEqual(dimensions.creativity.evidence, []);
  assert.equal(dimensions.creativity.score, 0);
  assert.ok(dimensions.logic.score >= 2);
  assert.ok(dimensions.decomposition.score > 0);
  assert.equal(dimensions.expression.score, 1);
  assert.ok(dimensions.expression.evidence.includes("写下 1 段课程反思"));

  assert.equal(summary.timeline.length, 1);
  assert.equal(summary.timeline[0].kind, "completed");
  assert.match(summary.timeline[0].title, /完成《/);
  assert.ok(summary.timeline[0].title.includes(courses.nightlight.title));
  assert.ok(summary.timeline[0].detail.includes("距离是输入，判断决定灯光"));
});

test("real events, projects and course results feed dimensions and a sorted timeline", (t) => {
  cleanupWindow(t);
  withMemoryStorage();

  let state = createDefaultJourneyState();
  state = discoverNightlightClue(state, "sky", "nightlight");
  state = discoverNightlightClue(state, "visitor", "nightlight");
  state = discoverNightlightClue(state, "lamp", "nightlight");
  state = confirmNightlightProblem(state, "nightlight");

  recordGrowth("nightlight", "hint", 3);
  recordGrowth("nightlight", "bugFixed");
  recordGrowth("nightlight", "prediction");
  recordGrowth("alarm", "creativeRun");

  const projects = [
    {
      id: "p1",
      title: "会眨眼的灯",
      courseId: "nightlight",
      updatedAt: "2026-12-29T10:00:00.000Z",
      description: "给弟弟做的夜灯",
      edited: true,
    },
    {
      id: "p2",
      title: "未命名",
      courseId: "fan",
      updatedAt: "2026-12-29T09:00:00.000Z",
      description: "   ",
      edited: false,
    },
  ];

  const summary = summarizeGrowth(loadGrowth(), state, projects);
  assert.equal(summary.hasActivity, true);
  assert.equal(summary.hasGrowthRecord, true);
  assert.equal(summary.isLegacySave, false);
  assert.equal(summary.counts.hint, 1);
  assert.equal(summary.counts.bugFixed, 1);
  assert.equal(summary.counts.prediction, 1);
  assert.equal(summary.counts.creativeRun, 1);
  assert.equal(summary.counts.hintMaxLevel, 3);
  assert.equal(summary.totals.clues, 3);
  assert.equal(summary.totals.confirmed, 1);
  assert.equal(summary.totals.describedProjects, 1);
  assert.equal(summary.totals.editedProjects, 1);
  assert.equal(summary.projects.length, 2);

  const dimensions = Object.fromEntries(summary.dimensions.map((item) => [item.id, item]));
  assert.ok(dimensions.logic.evidence.includes("运行前预测 1 次"));
  assert.ok(dimensions.logic.evidence.includes("自由创作运行 1 次"));
  assert.ok(dimensions.logic.score > 0);
  assert.ok(dimensions.decomposition.evidence.includes("找到 3 条场景线索"));
  assert.ok(dimensions.decomposition.evidence.includes("确认 1 个要解决的问题"));
  assert.ok(dimensions.debugging.evidence.includes("修好程序问题 1 次"));
  assert.ok(dimensions.debugging.evidence.some((item) => item.includes("查看提示 1 次")));
  assert.ok(dimensions.debugging.score > 0);
  assert.ok(dimensions.creativity.evidence.includes("自由创作 2 件作品"));
  assert.ok(dimensions.creativity.evidence.includes("其中 1 件有修改痕迹"));
  assert.ok(dimensions.creativity.evidence.includes("运行自己的作品 1 次"));
  assert.ok(dimensions.creativity.score > 0);
  assert.ok(dimensions.independent.evidence.includes("开始学习 1 门课程"));
  assert.ok(dimensions.expression.evidence.includes("为 1 件作品写了说明"));
  for (const dimension of summary.dimensions) {
    assert.ok(dimension.score >= 0 && dimension.score <= 4);
  }
  assert.doesNotMatch(JSON.stringify(summary.dimensions), /独立完成|独自完成/);

  assert.equal(summary.timeline.length, 6);
  const times = summary.timeline.map((item) => Date.parse(item.at));
  assert.deepEqual(times, [...times].sort((a, b) => b - a));
  assert.ok(summary.timeline.some((item) => item.kind === "event" && item.title === "看了第 3 级提示"));
  assert.ok(summary.timeline.some((item) => item.kind === "event" && item.title === "修好了一个程序问题"));
  assert.ok(summary.timeline.some((item) => item.kind === "event" && item.title === "运行了一次自由创作作品"));
  assert.ok(summary.timeline.some((item) => item.kind === "project" && item.title === "作品《会眨眼的灯》有修改"));
  assert.ok(summary.timeline.some((item) => item.kind === "project" && item.detail.includes("还没有写作品说明")));
});

test("summarizeGrowth ignores malformed projects and mismatched counts stay separate from other courses", () => {
  const growth = createEmptyGrowth();
  growth.courses.alarm.counts.bugFixed = 2;
  growth.courses.alarm.hintMaxLevel = 4;
  const summary = summarizeGrowth(growth, createDefaultJourneyState(), [
    { id: "bad", title: "坏的", courseId: "unknown", updatedAt: "2026-12-29T00:00:00.000Z", description: "x", edited: true },
    null,
  ]);

  assert.equal(summary.projects.length, 0);
  assert.equal(summary.counts.bugFixed, 2);
  assert.equal(summary.counts.hintMaxLevel, 4);
  assert.equal(summary.isLegacySave, false);
  assert.equal(summary.hasGrowthRecord, true);
  assert.equal(summary.timeline.length, 0);
  const debugging = summary.dimensions.find((item) => item.id === "debugging");
  assert.ok(debugging.evidence.includes("修好程序问题 2 次"));
});

test("unfinished challenge survives reloading, counts once and respects reset", t => {
  cleanupWindow(t);
  withMemoryStorage();
  trackChallenge("fan", true, false);
  recordGrowth("fan", "prediction");
  assert.equal(loadGrowth().courses.fan.pendingBug, true);
  trackChallenge("alarm", false, true);
  trackChallenge("fan", false, true);
  trackChallenge("fan", false, true);
  assert.equal(loadGrowth().courses.alarm.counts.bugFixed, 0);
  assert.equal(loadGrowth().courses.fan.counts.bugFixed, 1);
  trackChallenge("fan", true, false);
  clearGrowth();
  trackChallenge("fan", false, true);
  assert.equal(loadGrowth().courses.fan.counts.bugFixed, 0);
});
