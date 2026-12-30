import assert from "node:assert/strict";
import test from "node:test";
import * as Blockly from "blockly";
import { courses } from "../app/data/courses.ts";
import { defineIceBlocks, makeStarter, profileForCourse } from "../app/features/workshop/blocks.ts";
import { compileProgram } from "../app/features/workshop/compiler.ts";
import { buildRuntimeSteps, complementaryCondition, evaluateScenario, findCounterexample } from "../app/features/workshop/runtime.ts";
import {
  checkPractice,
  practiceExercises,
  practiceGuide,
  practiceHint,
  practiceStatus,
} from "../app/features/workshop/practice.ts";

defineIceBlocks(Blockly);

const ALL_COURSES = [courses.nightlight, courses.alarm, courses.fan];

function starterWorkspace(course) {
  const workspace = new Blockly.Workspace();
  makeStarter(workspace, false, course);
  return workspace;
}

function blockByType(workspace, type) {
  return workspace.getBlocksByType(type, false)[0];
}

function fixThreshold(workspace, course) {
  const profile = profileForCourse(course);
  blockByType(workspace, profile.compareType).setFieldValue(String(course.threshold), profile.compareField);
}

function swapBranches(workspace, course) {
  const profile = profileForCourse(course);
  const ifElse = blockByType(workspace, "ice_if_else");
  const on = blockByType(workspace, profile.onType);
  const off = blockByType(workspace, profile.offType);
  ifElse.getInput("DO").connection.disconnect();
  ifElse.getInput("ELSE").connection.disconnect();
  ifElse.getInput("DO").connection.connect(off.previousConnection);
  ifElse.getInput("ELSE").connection.connect(on.previousConnection);
}

function makeComplement(workspace, course) {
  const profile = profileForCourse(course);
  const complement = complementaryCondition(course);
  const compare = blockByType(workspace, profile.compareType);
  compare.setFieldValue(complement.operator, "OP");
  compare.setFieldValue(String(complement.threshold), profile.compareField);
  swapBranches(workspace, course);
}

test("three courses have distinct progressive practice plans", () => {
  const plans = ALL_COURSES.map((course) => practiceExercises(course));
  for (const plan of plans) {
    assert.equal(plan.length, 3);
    assert.equal(plan[0].kind, "correct");
    assert.ok(plan.every((exercise) => exercise.goal.length > 10));
  }
  const ids = plans.flat().map((exercise) => exercise.id);
  assert.equal(new Set(ids).size, 9);
  assert.notEqual(plans[0][1].kind, plans[1][1].kind);
  assert.equal(plans[0][1].kind, "brightness");
  assert.equal(plans[1][1].kind, "wait");
  assert.equal(plans[2][1].kind, "complement");
  for (const course of ALL_COURSES) {
    const text = practiceExercises(course).map((exercise) => exercise.goal).join("|");
    assert.ok(text.includes(course.unit));
  }
});

test("real block edits progress each course through every exercise", () => {
  for (const course of ALL_COURSES) {
    const plan = practiceExercises(course);
    const workspace = starterWorkspace(course);
    let compiled = compileProgram(workspace, course);
    assert.ok(compiled.program);
    assert.equal(checkPractice(plan[0], compiled.program, course), false);

    fixThreshold(workspace, course);
    compiled = compileProgram(workspace, course);
    assert.ok(compiled.program);
    assert.equal(findCounterexample(compiled.program, course), null);
    assert.equal(checkPractice(plan[0], compiled.program, course), true);

    for (const preset of course.presets) {
      const steps = buildRuntimeSteps(compiled.program, preset, course);
      const actionStep = steps.find((step) => step.action);
      assert.ok(actionStep);
      assert.equal(evaluateScenario(preset, actionStep.action, course).passed, true);
    }

    for (let index = 1; index < plan.length; index += 1) {
      const exercise = plan[index];
      assert.equal(checkPractice(exercise, compiled.program, course), false);
      if (exercise.kind === "brightness") {
        const profile = profileForCourse(course);
        blockByType(workspace, profile.onType).setFieldValue(String(exercise.minBrightness), "BRIGHTNESS");
      } else if (exercise.kind === "wait") {
        const seconds = exercise.maxWait !== undefined ? exercise.maxWait : exercise.minWait;
        blockByType(workspace, "ice_wait").setFieldValue(String(seconds), "SECONDS");
      } else if (exercise.kind === "complement") {
        makeComplement(workspace, course);
      }
      compiled = compileProgram(workspace, course);
      assert.ok(compiled.program);
      assert.equal(findCounterexample(compiled.program, course), null);
      assert.match(practiceHint(exercise, compiled.program, "", course.initial, course), /已经通过/);
      assert.equal(checkPractice(exercise, compiled.program, course), true, `${course.id} ${exercise.id}`);
    }
    assert.equal(practiceStatus(plan, plan.length - 1, compiled.program, course).every(Boolean), true);
  }
});

test("complement exercises require the opposite condition and swapped branches together", () => {
  for (const course of ALL_COURSES) {
    const exercise = practiceExercises(course).find((item) => item.kind === "complement");
    assert.ok(exercise);
    const workspace = starterWorkspace(course);
    fixThreshold(workspace, course);
    const profile = profileForCourse(course);
    const complement = complementaryCondition(course);
    const compare = blockByType(workspace, profile.compareType);
    compare.setFieldValue(complement.operator, "OP");
    compare.setFieldValue(String(complement.threshold), profile.compareField);

    let compiled = compileProgram(workspace, course);
    assert.ok(compiled.program);
    assert.notEqual(findCounterexample(compiled.program, course), null);
    assert.equal(checkPractice(exercise, compiled.program, course), false);

    swapBranches(workspace, course);
    compiled = compileProgram(workspace, course);
    assert.ok(compiled.program);
    assert.equal(findCounterexample(compiled.program, course), null);
    assert.equal(checkPractice(exercise, compiled.program, course), true);
  }
});

test("practice guides adapt steps and tips to both age groups for every course", () => {
  for (const course of ALL_COURSES) {
    for (const exercise of practiceExercises(course)) {
      const young = practiceGuide(exercise, course, "6–9 岁");
      const older = practiceGuide(exercise, course, "10–15 岁");
      assert.match(young.badge, /6–9 岁/);
      assert.match(older.badge, /10–15 岁/);
      assert.notDeepEqual(young.steps, older.steps);
      assert.ok(young.steps.length >= 2 && older.steps.length >= 2);
      assert.notEqual(young.tip, older.tip);
      const youngText = `${young.steps.join("|")}${young.tip}`;
      const olderText = `${older.steps.join("|")}${older.tip}`;
      assert.match(youngText, /点|找到|把/);
      assert.match(olderText, /想一想|为什么|哪个|什么|？/);
    }
  }
});

test("practice hints point at the missing edit and use age-appropriate debugging tone", () => {
  const nightlight = courses.nightlight;
  const nightPlan = practiceExercises(nightlight);
  const brightness = nightPlan[1];
  const workspace = starterWorkspace(nightlight);
  const starter = compileProgram(workspace, nightlight).program;
  assert.ok(starter);

  const youngWrong = practiceHint(brightness, starter, "", 25, nightlight, "6–9 岁");
  const olderWrong = practiceHint(brightness, starter, "", 25, nightlight, "10–15 岁");
  assert.notEqual(youngWrong, olderWrong);
  assert.match(youngWrong, /先让程序通过全部检查/);
  assert.match(olderWrong, /先想一想/);

  fixThreshold(workspace, nightlight);
  const correct = compileProgram(workspace, nightlight).program;
  assert.ok(correct);
  const youngBright = practiceHint(brightness, correct, "", 25, nightlight, "6–9 岁");
  const olderBright = practiceHint(brightness, correct, "", 25, nightlight, "10–15 岁");
  assert.match(youngBright, /亮度/);
  assert.match(youngBright, /90/);
  assert.match(olderBright, /亮度/);
  assert.notEqual(youngBright, olderBright);

  const alarm = courses.alarm;
  const alarmWait = practiceExercises(alarm)[1];
  const alarmWorkspace = starterWorkspace(alarm);
  fixThreshold(alarmWorkspace, alarm);
  const alarmProgram = compileProgram(alarmWorkspace, alarm).program;
  assert.ok(alarmProgram);
  const waitYoung = practiceHint(alarmWait, alarmProgram, "", 45, alarm, "6–9 岁");
  const waitOlder = practiceHint(alarmWait, alarmProgram, "", 45, alarm, "10–15 岁");
  assert.match(waitYoung, /等待/);
  assert.match(waitYoung, /0\.5/);
  assert.match(waitOlder, /间隔/);
  assert.notEqual(waitYoung, waitOlder);

  const fan = courses.fan;
  const fanComplement = practiceExercises(fan)[1];
  const fanWorkspace = starterWorkspace(fan);
  fixThreshold(fanWorkspace, fan);
  const fanProgram = compileProgram(fanWorkspace, fan).program;
  assert.ok(fanProgram);
  const complementYoung = practiceHint(fanComplement, fanProgram, "", 35, fan, "6–9 岁");
  const complementOlder = practiceHint(fanComplement, fanProgram, "", 35, fan, "10–15 岁");
  assert.match(complementYoung, /温度小于26℃/);
  assert.match(complementYoung, /互换/);
  assert.match(complementOlder, /温度小于26℃/);
  assert.match(complementOlder, /对调/);
  assert.notEqual(complementYoung, complementOlder);

  const error = "把“温度……℃”接到“如果”的条件口上。";
  const brokenYoung = practiceHint(brightness, null, error, 35, fan, "6–9 岁");
  const brokenOlder = practiceHint(brightness, null, error, 35, fan, "10–15 岁");
  assert.match(brokenYoung, /还不能运行/);
  assert.match(brokenYoung, /新手操作/);
  assert.match(brokenOlder, /先修好连接问题/);
  assert.notEqual(brokenYoung, brokenOlder);

  assert.match(practiceHint(nightPlan[0], correct, "", 25, nightlight, "6–9 岁"), /已经通过/);
});
