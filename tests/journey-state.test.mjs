import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { taskCatalog } from "../app/data/task-catalog.ts";
import { completeNightlightJourney, confirmNightlightProblem, createDefaultJourneyState, discoverNightlightClue, mergeJourneyState, recordNightlightTest, updateHardwareGuide } from "../app/features/journey/journey-state.ts";
import { buildRuntimeSteps, distanceToVisitorLeft, evaluateNightlightScenario } from "../app/features/workshop/runtime.ts";

test("near and far simulations unlock the reflection step", () => {
  const afterNear = recordNightlightTest(createDefaultJourneyState(), "near");
  assert.equal(afterNear.nightlight.stage, "building");
  assert.equal(afterNear.nightlight.nearTestPassed, true);
  const afterFar = recordNightlightTest(afterNear, "far");
  assert.equal(afterFar.nightlight.stage, "tested");
  assert.equal(afterFar.nightlight.lessonStep, 4);
});

test("completion grants reward and work exactly once", () => {
  const tested = recordNightlightTest(recordNightlightTest(createDefaultJourneyState(), "near"), "far");
  const completed = completeNightlightJourney(tested, "用距离判断灯光", "2026-08-09T00:00:00.000Z");
  const completedAgain = completeNightlightJourney(completed, "再次回看", "2026-08-10T00:00:00.000Z");
  assert.equal(completed.stars, 129);
  assert.equal(completed.xp, 80);
  assert.deepEqual(completed.badges, ["智慧生活徽章"]);
  assert.equal(completed.works.length, 1);
  assert.equal(completedAgain.stars, 129);
  assert.equal(completedAgain.works.length, 1);
});

test("completion cannot grant rewards before both scenarios pass", () => {
  const incomplete = recordNightlightTest(createDefaultJourneyState(), "near");
  const unchanged = completeNightlightJourney(incomplete, "还没有测完");
  assert.equal(unchanged.nightlight.stage, "building");
  assert.equal(unchanged.nightlight.rewardClaimed, false);
  assert.equal(unchanged.stars, 126);
  assert.equal(unchanged.works.length, 0);
});

test("stored partial data is safely migrated", () => {
  const restored = mergeJourneyState({ stars: 200, nightlight: { lessonStep: 2 } });
  assert.equal(restored.stars, 200);
  assert.equal(restored.nightlight.lessonStep, 2);
  assert.equal(restored.nightlight.stage, "not_started");
  assert.equal(restored.preferences.ageGroup, "6–9 岁");
  assert.equal(restored.preferences.motionEnabled, true);
});

test("runtime chooses the correct branch for distance", () => {
  const program = { start: "a", repeat: "b", compare: "c", ifElse: "d", setLed: "e", off: "f", wait: "g", operator: "LT", threshold: 30, brightness: 80, color: "#FFE15A", waitSeconds: 1 };
  assert.equal(buildRuntimeSteps(program, 15)[4].action, "on");
  assert.equal(buildRuntimeSteps(program, 55)[4].action, "off");
});

test("scenario credit requires the expected real behavior", () => {
  assert.deepEqual(evaluateNightlightScenario(15, "on"), { scenario: "near", passed: true });
  assert.deepEqual(evaluateNightlightScenario(15, "off"), { scenario: "near", passed: false });
  assert.deepEqual(evaluateNightlightScenario(55, "off"), { scenario: "far", passed: true });
  assert.deepEqual(evaluateNightlightScenario(55, "on"), { scenario: "far", passed: false });
});

test("visitor moves farther from the lamp as distance increases", () => {
  assert.ok(distanceToVisitorLeft(15) < distanceToVisitorLeft(55));
  assert.equal(distanceToVisitorLeft(-10), 34);
  assert.equal(distanceToVisitorLeft(120), 82);
});

test("scene requires three clues before confirming the problem", () => {
  const oneClue = discoverNightlightClue(createDefaultJourneyState(), "sky");
  assert.equal(confirmNightlightProblem(oneClue).nightlight.problemConfirmed, false);
  const allClues = discoverNightlightClue(discoverNightlightClue(oneClue, "visitor"), "lamp");
  assert.equal(confirmNightlightProblem(allClues).nightlight.problemConfirmed, true);
});

test("skipping hardware keeps the online work and reward complete", () => {
  const tested = recordNightlightTest(recordNightlightTest(createDefaultJourneyState(), "near"), "far");
  const completed = completeNightlightJourney(tested, "距离控制灯光");
  const skipped = updateHardwareGuide(completed, "skipped", 2);
  assert.equal(skipped.nightlight.stage, "completed");
  assert.equal(skipped.nightlight.hardwareGuideStatus, "skipped");
  assert.equal(skipped.stars, 129);
  assert.equal(skipped.works.length, 1);
});

test("canonical task artwork exists and non-map cards use canonical names", () => {
  const titles = Object.values(taskCatalog).map((task) => task.title);
  assert.equal(new Set(titles).size, titles.length);
  for (const task of Object.values(taskCatalog)) {
    assert.equal(existsSync(new URL(`../public${task.cardImage}`, import.meta.url)), true, task.cardImage);
  }
  assert.equal(taskCatalog.mazeGame.title, "迷宫小游戏");
  assert.equal(taskCatalog.campPathLights.title, "点亮营地小路");
  assert.equal(taskCatalog.sunriseAlarm.title, "阳光闹钟");
  assert.equal(taskCatalog.smartGarden.title, "智慧菜园");

  const nonMapCards = ["../app/camp/page.tsx", "../app/backpack/page.tsx", "../app/gallery/page.tsx"]
    .map((path) => readFileSync(new URL(path, import.meta.url), "utf8"))
    .join("\n");
  assert.doesNotMatch(nonMapCards, /星光迷宫|声控闹钟|自动浇花器|task-path-lights-v1/);
});
