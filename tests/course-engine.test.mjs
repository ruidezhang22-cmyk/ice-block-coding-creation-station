import assert from "node:assert/strict";
import test from "node:test";
import { courses } from "../app/data/courses.ts";
import * as Blockly from "blockly";
import { createWorkshopToolbox, defineIceBlocks, makeStarter, profileForCourse } from "../app/features/workshop/blocks.ts";
import { compileProgram } from "../app/features/workshop/compiler.ts";
import { buildRuntimeSteps, evaluateScenario, findCounterexample } from "../app/features/workshop/runtime.ts";
import { explainPrediction, getHint } from "../app/features/workshop/tutor.ts";

defineIceBlocks(Blockly);

const { nightlight: NIGHTLIGHT, alarm: ALARM, fan: FAN } = courses;

function makeWorkspace(course, { operator = course.operator, threshold = course.threshold, swapBranches = false, waitSeconds } = {}) {
  const profile = profileForCourse(course);
  const workspace = new Blockly.Workspace();
  const make = (type) => workspace.newBlock(type);
  const start = make("ice_start");
  const repeat = make("ice_repeat");
  const compare = make(profile.compareType);
  const ifElse = make("ice_if_else");
  const on = make(profile.onType);
  const off = make(profile.offType);
  const wait = make("ice_wait");
  compare.setFieldValue(operator, "OP");
  compare.setFieldValue(String(threshold), profile.compareField);
  if (waitSeconds !== undefined) wait.setFieldValue(String(waitSeconds), "SECONDS");
  start.nextConnection.connect(repeat.previousConnection);
  repeat.getInput("DO").connection.connect(ifElse.previousConnection);
  ifElse.getInput("BOOL").connection.connect(compare.outputConnection);
  if (swapBranches) {
    ifElse.getInput("DO").connection.connect(off.previousConnection);
    ifElse.getInput("ELSE").connection.connect(on.previousConnection);
  } else {
    ifElse.getInput("DO").connection.connect(on.previousConnection);
    ifElse.getInput("ELSE").connection.connect(off.previousConnection);
  }
  ifElse.nextConnection.connect(wait.previousConnection);
  return { workspace, start, repeat, compare, ifElse, on, off, wait };
}

function programFor(course, overrides = {}) {
  return {
    start: "start", repeat: "repeat", compare: "compare", ifElse: "ifElse",
    setLed: "on", off: "off", wait: "wait",
    operator: course.operator, threshold: course.threshold, thenAction: "on",
    brightness: 80, color: "#FFE15A", waitSeconds: 1,
    ...overrides,
  };
}

function targetAction(value, course) {
  const condition = course.operator === "LT" ? value < course.threshold : value > course.threshold;
  return condition ? "on" : "off";
}

function bruteForceCounterexample(program, course) {
  for (let value = course.min; value <= course.max; value += 1) {
    const condition = program.operator === "LT" ? value < program.threshold : value > program.threshold;
    const action = condition ? program.thenAction : (program.thenAction === "on" ? "off" : "on");
    if (action !== targetAction(value, course)) return value;
  }
  return null;
}

test("blocks and toolboxes expose per-course labels", () => {
  const workspace = new Blockly.Workspace();
  assert.match(workspace.newBlock("ice_compare_distance").toString(), /距离.*厘米/);
  assert.match(workspace.newBlock("ice_compare_time").toString(), /清晨已过.*分钟/);
  assert.match(workspace.newBlock("ice_compare_temp").toString(), /温度.*℃/);
  assert.match(workspace.newBlock("ice_ring_bell").toString(), /响铃/);
  assert.match(workspace.newBlock("ice_bell_off").toString(), /闹钟静音/);
  assert.match(workspace.newBlock("ice_fan_high").toString(), /风车高速转动/);
  assert.match(workspace.newBlock("ice_fan_low").toString(), /风车低速转动/);

  const alarmToolbox = JSON.stringify(createWorkshopToolbox(ALARM));
  assert.match(alarmToolbox, /ice_compare_time/);
  assert.match(alarmToolbox, /ice_ring_bell/);
  assert.match(alarmToolbox, /ice_bell_off/);
  assert.doesNotMatch(alarmToolbox, /ice_set_led|ice_compare_temp/);

  const fanToolbox = JSON.stringify(createWorkshopToolbox(FAN));
  assert.match(fanToolbox, /ice_compare_temp/);
  assert.match(fanToolbox, /ice_fan_high/);
  assert.match(fanToolbox, /ice_fan_low/);
  assert.doesNotMatch(fanToolbox, /ice_ring_bell|ice_compare_time/);

  const nightToolbox = JSON.stringify(createWorkshopToolbox());
  assert.match(nightToolbox, /ice_compare_distance/);
  assert.match(nightToolbox, /ice_set_led/);
});

test("wrong starter and reverse challenge compile for each course", () => {
  for (const course of [NIGHTLIGHT, ALARM, FAN]) {
    const starterWs = new Blockly.Workspace();
    makeStarter(starterWs, false, course);
    const starter = compileProgram(starterWs, course);
    assert.equal(starter.errors.length, 0);
    assert.ok(starter.program);
    assert.equal(starter.program.operator, course.operator);
    assert.equal(starter.program.threshold, course.starter);
    assert.equal(starter.program.thenAction, "on");
    const starterBug = findCounterexample(starter.program, course);
    assert.ok(starterBug !== null && Number.isInteger(starterBug));
    assert.ok(starterBug >= course.min && starterBug <= course.max);

    const challengeWs = new Blockly.Workspace();
    makeStarter(challengeWs, true, course);
    const challenge = compileProgram(challengeWs, course);
    assert.equal(challenge.errors.length, 0);
    assert.ok(challenge.program);
    assert.equal(challenge.program.operator, course.operator);
    assert.equal(challenge.program.threshold, course.threshold);
    assert.equal(challenge.program.thenAction, "off");
    const challengeBug = findCounterexample(challenge.program, course);
    assert.ok(challengeBug !== null && Number.isInteger(challengeBug));
    assert.ok(challengeBug >= course.min && challengeBug <= course.max);
  }
});

test("connection diagnostics use course labels and highlight the offending block", () => {
  const alarm = makeWorkspace(ALARM);
  alarm.ifElse.getInput("BOOL").connection.disconnect();
  const alarmResult = compileProgram(alarm.workspace, ALARM);
  assert.equal(alarmResult.program, null);
  assert.equal(alarmResult.errorBlockId, alarm.compare.id);
  assert.match(alarmResult.errors.join("|"), /清晨已过……分钟/);

  const fan = makeWorkspace(FAN);
  fan.ifElse.getInput("ELSE").connection.disconnect();
  const wrongType = fan.workspace.newBlock("ice_led_off");
  fan.ifElse.getInput("ELSE").connection.connect(wrongType.previousConnection);
  const fanResult = compileProgram(fan.workspace, FAN);
  assert.equal(fanResult.program, null);
  assert.equal(fanResult.errorBlockId, wrongType.id);
  assert.match(fanResult.errors.join("|"), /风车高速转动/);
  assert.match(fanResult.errors.join("|"), /风车低速转动/);

  const emptyAlarm = compileProgram(new Blockly.Workspace(), ALARM);
  assert.equal(emptyAlarm.program, null);
  assert.match(emptyAlarm.errors.join("|"), /闹钟/);
  assert.match(emptyAlarm.errors.join("|"), /时间/);

  const emptyFan = compileProgram(new Blockly.Workspace(), FAN);
  assert.match(emptyFan.errors.join("|"), /风车/);
  assert.match(emptyFan.errors.join("|"), /温度/);
});

test("runtime scenarios and step labels follow each course", () => {
  assert.deepEqual(evaluateScenario(30, "on", ALARM), { scenario: "near", passed: true });
  assert.deepEqual(evaluateScenario(29, "off", ALARM), { scenario: "far", passed: true });
  assert.deepEqual(evaluateScenario(0, "on", ALARM), { scenario: "far", passed: false });
  assert.deepEqual(evaluateScenario(60, "on", ALARM), { scenario: "near", passed: true });
  assert.deepEqual(evaluateScenario(26, "on", FAN), { scenario: "near", passed: true });
  assert.deepEqual(evaluateScenario(25, "off", FAN), { scenario: "far", passed: true });
  assert.deepEqual(evaluateScenario(26, "off", FAN), { scenario: "near", passed: false });
  assert.deepEqual(evaluateScenario(25, "on", FAN), { scenario: "far", passed: false });
  assert.deepEqual(evaluateScenario(29, "on"), { scenario: "near", passed: true });
  assert.deepEqual(evaluateScenario(30, "off"), { scenario: "far", passed: true });

  const alarm = makeWorkspace(ALARM);
  const alarmProgram = compileProgram(alarm.workspace, ALARM).program;
  assert.ok(alarmProgram);
  const alarmNear = buildRuntimeSteps(alarmProgram, 45, ALARM);
  assert.equal(alarmNear.length, 6);
  assert.match(alarmNear[2].label, /清晨已过 45 分钟/);
  assert.equal(alarmNear[4].action, "on");
  assert.equal(alarmNear[4].blockId, alarm.on.id);
  assert.match(alarmNear[4].label, /闹钟响铃/);
  const alarmFar = buildRuntimeSteps(alarmProgram, 29, ALARM);
  assert.equal(alarmFar[4].action, "off");
  assert.equal(alarmFar[4].blockId, alarm.off.id);
  assert.match(alarmFar[4].label, /闹钟静音/);

  const fan = makeWorkspace(FAN);
  const fanProgram = compileProgram(fan.workspace, FAN).program;
  assert.ok(fanProgram);
  const fanNear = buildRuntimeSteps(fanProgram, 35, FAN);
  assert.match(fanNear[2].label, /温度 35 ℃/);
  assert.equal(fanNear[4].action, "on");
  assert.equal(fanNear[4].blockId, fan.on.id);
  assert.match(fanNear[4].label, /风车高速转动/);
  const fanFar = buildRuntimeSteps(fanProgram, 25, FAN);
  assert.equal(fanFar[4].action, "off");
  assert.match(fanFar[4].label, /风车低速转动/);
});

test("findCounterexample validates the full integer domain for every course", () => {
  const base = {
    start: "a", repeat: "b", compare: "c", ifElse: "d", setLed: "e", off: "f", wait: "g",
    brightness: 80, color: "#FFE15A", waitSeconds: 1,
  };
  const cases = [
    { course: ALARM, thresholds: [0, 1, 28, 29, 30, 31, 59, 60, 61] },
    { course: FAN, thresholds: [0, 1, 24, 25, 26, 27, 39, 40, 41] },
    { course: NIGHTLIGHT, thresholds: [5, 6, 29, 30, 31, 99, 100, 101] },
  ];
  for (const { course, thresholds } of cases) {
    for (const threshold of thresholds) {
      for (const operator of ["LT", "GT"]) {
        for (const thenAction of ["on", "off"]) {
          const program = { ...base, operator, threshold, thenAction };
          const brute = bruteForceCounterexample(program, course);
          const found = findCounterexample(program, course);
          if (brute === null) {
            assert.equal(found, null);
          } else {
            assert.ok(Number.isInteger(found), `expected integer counterexample for ${course.id}`);
            assert.ok(found >= course.min && found <= course.max);
            const condition = operator === "LT" ? found < threshold : found > threshold;
            const action = condition ? thenAction : (thenAction === "on" ? "off" : "on");
            assert.notEqual(action, targetAction(found, course));
          }
        }
      }
    }
  }

  assert.equal(findCounterexample({ ...base, operator: "GT", threshold: 30, thenAction: "on" }, ALARM), 30);
  assert.equal(findCounterexample({ ...base, operator: "GT", threshold: 26, thenAction: "on" }, FAN), 26);
  assert.equal(findCounterexample({ ...base, operator: "LT", threshold: 29, thenAction: "on" }, NIGHTLIGHT), 29);
  assert.equal(findCounterexample({ ...base, operator: "GT", threshold: 29, thenAction: "on" }, ALARM), null);
  assert.equal(findCounterexample({ ...base, operator: "GT", threshold: 25, thenAction: "on" }, FAN), null);
});

test("five-level hints, complementary acceptance and compile failure follow each course", () => {
  const alarmReversed = programFor(ALARM, { thenAction: "off" });
  assert.doesNotMatch(getHint(alarmReversed, "", 0, 45, ALARM), /29|响铃|打开闹钟|互换/);
  const alarmLevels = [1, 2, 3, 4, 5].map((level) => getHint(alarmReversed, "", level, 45, ALARM));
  assert.equal(new Set(alarmLevels).size, 5);
  assert.match(alarmLevels[0], /45 分钟/);
  assert.match(alarmLevels[0], /闹钟应该响铃/);
  assert.match(alarmLevels[0], /它却没响/);
  assert.match(alarmLevels[1], /时间大于29分钟/);
  assert.match(alarmLevels[1], /放反/);
  assert.match(alarmLevels[2], /高亮.*如果……否则/);
  assert.match(alarmLevels[3], /闹钟响铃/);
  assert.match(alarmLevels[4], /互换/);
  assert.match(alarmLevels[4], /闹钟响铃/);
  assert.match(alarmLevels[4], /闹钟静音/);
  assert.match(alarmLevels[4], /请你自己再运行/);

  const fanReversed = programFor(FAN, { thenAction: "off" });
  const fanLevels = [1, 2, 3, 4, 5].map((level) => getHint(fanReversed, "", level, 35, FAN));
  assert.equal(new Set(fanLevels).size, 5);
  assert.match(fanLevels[0], /35 ℃/);
  assert.match(fanLevels[0], /风车应该高速转动/);
  assert.match(fanLevels[0], /低速转着/);
  assert.match(fanLevels[1], /温度大于25℃/);
  assert.match(fanLevels[1], /温度比较高/);
  assert.match(fanLevels[2], /高亮.*如果……否则/);
  assert.match(fanLevels[3], /风车高速转动/);
  assert.match(fanLevels[4], /互换/);
  assert.match(fanLevels[4], /风车高速转动/);
  assert.match(fanLevels[4], /风车低速转动/);
  assert.match(fanLevels[4], /请你自己再运行/);

  const alarmThreshold = programFor(ALARM, { threshold: 20 });
  const alarmThresholdHints = [1, 2, 3, 4, 5].map((level) => getHint(alarmThreshold, "", level, 25, ALARM));
  assert.match(alarmThresholdHints[0], /25 分钟/);
  assert.match(alarmThresholdHints[1], /29 分钟/);
  assert.match(alarmThresholdHints[1], /数字是 20/);
  assert.match(alarmThresholdHints[2], /高亮.*清晨已过……分钟/);
  assert.match(alarmThresholdHints[3], /改成 29/);
  assert.match(alarmThresholdHints[4], /时间大于29分钟/);
  assert.match(alarmThresholdHints[4], /请你自己/);

  const fanThreshold = programFor(FAN, { threshold: 15 });
  const fanThresholdHints = [1, 2, 3, 4, 5].map((level) => getHint(fanThreshold, "", level, 20, FAN));
  assert.match(fanThresholdHints[0], /20 ℃/);
  assert.match(fanThresholdHints[1], /数字是 15/);
  assert.match(fanThresholdHints[2], /高亮.*温度……℃/);
  assert.match(fanThresholdHints[3], /改成 25/);
  assert.match(fanThresholdHints[4], /温度大于25℃/);
  assert.match(fanThresholdHints[4], /26 ℃和 25 ℃/);

  const correctCases = [
    [ALARM, programFor(ALARM), "分钟", "响铃", "静音", 30, 29],
    [FAN, programFor(FAN), "℃", "高速转动", "低速转动", 26, 25],
    [NIGHTLIGHT, programFor(NIGHTLIGHT), "厘米", "亮灯", "关灯", 29, 30],
  ];
  for (const [course, program, unit, onProse, offProse, onValue, offValue] of correctCases) {
    for (let level = 1; level <= 5; level += 1) {
      const hint = getHint(program, "", level, course.initial, course);
      assert.match(hint, /对|不用改|正确/);
      assert.doesNotMatch(hint, /互换|放反|改成|错误/);
    }
    const first = getHint(program, "", 1, course.initial, course);
    assert.ok(first.includes(`${onValue} ${unit}会${onProse}，${offValue} ${unit}会${offProse}`));
  }

  const alarmEquivalent = programFor(ALARM, { operator: "LT", threshold: 30, thenAction: "off" });
  assert.equal(findCounterexample(alarmEquivalent, ALARM), null);
  const alarmEqHint = getHint(alarmEquivalent, "", 1, 45, ALARM);
  assert.match(alarmEqHint, /时间大于29分钟响铃/);
  assert.match(alarmEqHint, /互补条件/);
  assert.match(alarmEqHint, /不用改/);
  assert.match(alarmEqHint, /一样/);
  assert.doesNotMatch(alarmEqHint, /等价/);

  const fanEquivalent = programFor(FAN, { operator: "LT", threshold: 26, thenAction: "off" });
  assert.equal(findCounterexample(fanEquivalent, FAN), null);
  const fanEqHint = getHint(fanEquivalent, "", 1, 35, FAN);
  assert.match(fanEqHint, /温度大于25℃高速转动/);
  assert.match(fanEqHint, /互补条件/);
  assert.match(fanEqHint, /一样/);
  assert.doesNotMatch(fanEqHint, /等价/);

  const alarmErrors = [
    "把判断放进“一直重复”，闹钟才能持续观察。",
    "把“清晨已过……分钟”接到“如果”的条件口上。",
    "“那么”里要放一块闹钟动作积木。",
  ];
  for (const error of alarmErrors) {
    const level1 = getHint(null, error, 1, 45, ALARM);
    const level2 = getHint(null, error, 2, 45, ALARM);
    const level3 = getHint(null, error, 3, 45, ALARM);
    const level4 = getHint(null, error, 4, 45, ALARM);
    const level5 = getHint(null, error, 5, 45, ALARM);
    assert.match(level1, /还不能运行/);
    assert.match(level2, /想一想/);
    assert.match(level3, /高亮/);
    assert.match(level4, /小提示/);
    assert.match(level5, /请你自己/);
    assert.match(level5, /运行|试一次|试试/);
  }
  assert.match(getHint(null, alarmErrors[0], 5, 45, ALARM), /闹钟响铃/);
  assert.match(getHint(null, alarmErrors[2], 5, 45, ALARM), /闹钟响铃/);
  assert.match(getHint(null, "把“温度……℃”接到“如果”的条件口上。", 3, 35, FAN), /温度……℃/);
  assert.match(getHint(null, "把判断放进“一直重复”，风车才能持续观察。", 5, 35, FAN), /风车高速转动/);
});

test("prediction explanations use each course's units, actions and targets", () => {
  const alarmCorrect = programFor(ALARM);
  const alarmOn = explainPrediction(alarmCorrect, 45, "on", "on", ALARM);
  assert.match(alarmOn, /猜对/);
  assert.match(alarmOn, /45 分钟比 29 分钟大/);
  assert.match(alarmOn, /条件成立/);
  assert.match(alarmOn, /那么/);
  assert.match(alarmOn, /闹钟响了/);
  assert.doesNotMatch(alarmOn, /目标/);

  const alarmOff = explainPrediction(alarmCorrect, 29, "off", "off", ALARM);
  assert.match(alarmOff, /29 分钟和 29 分钟一样大/);
  assert.match(alarmOff, /不是“大于”/);
  assert.match(alarmOff, /条件不成立/);
  assert.match(alarmOff, /否则/);
  assert.match(alarmOff, /闹钟没响/);

  const fanOn = explainPrediction(programFor(FAN), 26, "off", "on", FAN);
  assert.match(fanOn, /猜错/);
  assert.match(fanOn, /你猜会低速转/);
  assert.match(fanOn, /实际风车高速转着/);
  assert.match(fanOn, /26 ℃比 25 ℃大/);
  assert.match(fanOn, /条件成立/);
  assert.match(fanOn, /那么/);
  assert.match(fanOn, /风车高速转着/);

  const fanUnsure = explainPrediction(programFor(FAN), 25, "unsure", "off", FAN);
  assert.match(fanUnsure, /不确定/);
  assert.match(fanUnsure, /25 ℃和 25 ℃一样大/);
  assert.match(fanUnsure, /不是“大于”/);
  assert.match(fanUnsure, /风车低速转着/);

  const fanReversed = programFor(FAN, { thenAction: "off" });
  const fanWrong = explainPrediction(fanReversed, 35, "off", "off", FAN);
  assert.match(fanWrong, /猜对/);
  assert.match(fanWrong, /条件成立/);
  assert.match(fanWrong, /那么/);
  assert.match(fanWrong, /风车低速转着/);
  assert.match(fanWrong, /目标/);
  assert.match(fanWrong, /应该高速转动/);

  const alarmReversed = programFor(ALARM, { thenAction: "off" });
  const alarmWrongGuess = explainPrediction(alarmReversed, 45, "on", "off", ALARM);
  assert.match(alarmWrongGuess, /猜错/);
  assert.match(alarmWrongGuess, /你猜会响/);
  assert.match(alarmWrongGuess, /实际闹钟没响/);
  assert.match(alarmWrongGuess, /目标/);
  assert.match(alarmWrongGuess, /应该响铃/);

  const nightReversed = programFor(NIGHTLIGHT, { thenAction: "off" });
  const nightDefault = explainPrediction(nightReversed, 15, "off", "off");
  assert.match(nightDefault, /小夜灯关着/);
  assert.match(nightDefault, /应该亮灯/);
  assert.match(getHint(nightReversed, "", 1, 15), /15 厘米/);
});
