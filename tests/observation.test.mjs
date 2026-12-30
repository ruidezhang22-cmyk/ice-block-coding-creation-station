import assert from "node:assert/strict";
import test from "node:test";
import { courses } from "../app/data/courses.ts";
import {
  advanceRuntimeSnapshot,
  boundaryInputs,
  buildRuntimeSteps,
  initialRuntimeSnapshot,
} from "../app/features/workshop/runtime.ts";
import {
  formatCountdown,
  observationCases,
  observationGuide,
} from "../app/features/workshop/observation.ts";

const ALL_COURSES = [courses.nightlight, courses.alarm, courses.fan];

function programFor(course, overrides = {}) {
  return {
    start: "start",
    repeat: "repeat",
    compare: "compare",
    ifElse: "ifElse",
    setLed: "on",
    off: "off",
    wait: "wait",
    operator: course.operator,
    threshold: course.threshold,
    thenAction: "on",
    brightness: 80,
    color: "#FFE15A",
    waitSeconds: 1,
    ...overrides,
  };
}

test("boundary inputs sit on both sides of each course threshold", () => {
  assert.deepEqual(boundaryInputs(courses.nightlight), [29, 30]);
  assert.deepEqual(boundaryInputs(courses.alarm), [29, 30]);
  assert.deepEqual(boundaryInputs(courses.fan), [25, 26]);
});

test("observation cases list presets and boundaries with expected, actual and pass for all courses", () => {
  const expectedValues = {
    nightlight: [15, 29, 30, 55],
    alarm: [29, 30],
    fan: [25, 26],
  };
  for (const course of ALL_COURSES) {
    const cases = observationCases(course, programFor(course));
    assert.deepEqual(cases.map((item) => item.value), expectedValues[course.id], course.id);
    for (const item of cases) {
      const expected = course.operator === "LT"
        ? item.value < course.threshold ? "on" : "off"
        : item.value > course.threshold ? "on" : "off";
      assert.equal(item.expected, expected, `${course.id} ${item.value}`);
      assert.equal(item.actual, expected, `${course.id} ${item.value}`);
      assert.equal(item.passed, true, `${course.id} ${item.value}`);
      assert.ok(item.kinds.length > 0);
    }
  }

  const nightlight = observationCases(courses.nightlight, programFor(courses.nightlight));
  assert.deepEqual(nightlight.find((item) => item.value === 15).kinds, ["preset"]);
  assert.deepEqual(nightlight.find((item) => item.value === 55).kinds, ["preset"]);
  assert.deepEqual(nightlight.find((item) => item.value === 29).kinds, ["boundary"]);
  assert.deepEqual(nightlight.find((item) => item.value === 30).kinds, ["boundary"]);

  for (const course of [courses.alarm, courses.fan]) {
    const cases = observationCases(course, programFor(course));
    for (const item of cases) {
      assert.deepEqual(item.kinds, ["preset", "boundary"], `${course.id} ${item.value}`);
    }
  }
});

test("observation cases expose wrong actions and pending checks without mutating the program", () => {
  const nightlight = courses.nightlight;
  const wrong = programFor(nightlight, { threshold: 20 });
  const snapshot = JSON.stringify(wrong);
  const cases = observationCases(nightlight, wrong);
  const boundary29 = cases.find((item) => item.value === 29);
  assert.equal(boundary29.expected, "on");
  assert.equal(boundary29.actual, "off");
  assert.equal(boundary29.passed, false);
  assert.equal(cases.find((item) => item.value === 15).passed, true);
  assert.equal(cases.find((item) => item.value === 30).passed, true);
  assert.equal(JSON.stringify(wrong), snapshot);

  const swapped = programFor(nightlight, { thenAction: "off" });
  assert.ok(observationCases(nightlight, swapped).every((item) => item.passed === false));

  for (const course of ALL_COURSES) {
    const pending = observationCases(course, null);
    assert.ok(pending.length > 0);
    assert.ok(pending.every((item) => item.actual === null && item.passed === null));
  }
});

test("runtime snapshots track round, locked sample, condition, branch, action and wait", () => {
  const course = courses.nightlight;
  const program = programFor(course, { waitSeconds: 2 });
  const steps = buildRuntimeSteps(program, 15, course);
  assert.deepEqual(steps.map((step) => step.phase), ["start", "repeat", "sample", "judge", "action", "wait"]);
  assert.equal(steps[3].condition, true);
  assert.equal(steps[3].branch, "then");
  assert.equal(steps[4].condition, true);
  assert.equal(steps[4].branch, "then");
  assert.equal(steps[4].action, "on");
  assert.equal(steps[5].delayMs, 2000);

  let snapshot = initialRuntimeSnapshot(course);
  assert.equal(snapshot.phase, "idle");
  assert.equal(snapshot.round, 0);
  for (let index = 0; index < steps.length; index += 1) {
    snapshot = advanceRuntimeSnapshot(snapshot, steps[index], index + 1, 15);
    if (steps[index].phase === "sample") assert.equal(snapshot.sampledInput, 15);
    if (steps[index].phase === "judge") {
      assert.equal(snapshot.condition, true);
      assert.equal(snapshot.branch, "then");
    }
    if (steps[index].phase === "action") {
      assert.equal(snapshot.action, "on");
      assert.equal(snapshot.lightOn, true);
      assert.equal(snapshot.hasOutput, true);
    }
    if (steps[index].phase === "wait") {
      assert.equal(snapshot.waitMs, 2000);
      assert.equal(snapshot.action, "on");
    }
  }
  assert.equal(snapshot.round, 1);

  snapshot = advanceRuntimeSnapshot(snapshot, steps[1], 2, 55);
  assert.equal(snapshot.round, 2);
  assert.equal(snapshot.phase, "repeat");
  assert.equal(snapshot.sampledInput, null);
  assert.equal(snapshot.condition, null);
  assert.equal(snapshot.branch, null);
  assert.equal(snapshot.action, null);
  assert.equal(snapshot.waitMs, null);
  assert.equal(snapshot.lightOn, true);

  const farSteps = buildRuntimeSteps(program, 55, course);
  assert.equal(farSteps[3].condition, false);
  assert.equal(farSteps[3].branch, "else");
  assert.equal(farSteps[4].action, "off");
  const far = advanceRuntimeSnapshot(snapshot, farSteps[2], 3, 55);
  assert.equal(far.sampledInput, 55);
  const judged = advanceRuntimeSnapshot(far, farSteps[3], 4, 55);
  assert.equal(judged.condition, false);
  assert.equal(judged.branch, "else");
  const acted = advanceRuntimeSnapshot(judged, farSteps[4], 5, 55);
  assert.equal(acted.action, "off");
  assert.equal(acted.lightOn, false);
});

test("countdown and guide copy stay concise for each course", () => {
  assert.equal(formatCountdown(null), "—");
  assert.equal(formatCountdown(0), "0.0 秒");
  assert.equal(formatCountdown(1), "0.1 秒");
  assert.equal(formatCountdown(1000), "1.0 秒");
  assert.equal(formatCountdown(2500), "2.5 秒");
  assert.equal(formatCountdown(950), "1.0 秒");

  for (const course of ALL_COURSES) {
    const guide = observationGuide(course, course.presets[0]);
    assert.match(guide, new RegExp(`${course.presets[0]} ${course.unit}`));
    assert.match(guide, /运行/);
    assert.match(guide, /›\|/);
  }
});
