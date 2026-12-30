import assert from "node:assert/strict";
import test from "node:test";
import * as Blockly from "blockly";
import { courses } from "../app/data/courses.ts";
import { defineIceBlocks, profileForCourse } from "../app/features/workshop/blocks.ts";
import { compileCreative, runCreative } from "../app/features/creative/engine.ts";

defineIceBlocks(Blockly);

const { nightlight: NIGHTLIGHT, alarm: ALARM, fan: FAN } = courses;

function make(workspace, type, fields = {}) {
  const block = workspace.newBlock(type);
  for (const [name, value] of Object.entries(fields)) block.setFieldValue(value, name);
  return block;
}

function connectNext(block, next) {
  block.nextConnection.connect(next.previousConnection);
  return next;
}

function connectChain(first, ...rest) {
  let previous = first;
  for (const block of rest) previous = connectNext(previous, block);
  return previous;
}

function connectStatement(container, inputName, first) {
  container.getInput(inputName).connection.connect(first.previousConnection);
  return first;
}

function compareBlock(workspace, course, { operator = course.operator, threshold = course.threshold } = {}) {
  const profile = profileForCourse(course);
  return make(workspace, profile.compareType, { OP: operator, [profile.compareField]: threshold });
}

function disable(block) {
  block.setDisabledReason(true, "manually_disabled");
  return block;
}

function take(gen, count) {
  const steps = [];
  for (let i = 0; i < count; i += 1) {
    const next = gen.next();
    if (next.done) break;
    steps.push(next.value);
  }
  return steps;
}

function all(program, readInput) {
  const gen = runCreative(program, readInput);
  const steps = [];
  for (let i = 0; i < 200; i += 1) {
    const next = gen.next();
    if (next.done) return steps;
    steps.push(next.value);
  }
  throw new Error("creative program did not finish");
}

test("creative compiles an arbitrary action sequence and runs duplicate actions", () => {
  const workspace = new Blockly.Workspace();
  const start = make(workspace, "ice_start");
  const on1 = make(workspace, "ice_set_led", { BRIGHTNESS: 80, COLOR: "#FFE15A" });
  const on2 = make(workspace, "ice_set_led", { BRIGHTNESS: 35, COLOR: "#56D6F2" });
  const wait1 = make(workspace, "ice_wait", { SECONDS: 1.5 });
  const off1 = make(workspace, "ice_led_off");
  const on3 = make(workspace, "ice_set_led", { BRIGHTNESS: 60, COLOR: "#6BD47C" });
  const off2 = make(workspace, "ice_led_off");
  const wait2 = make(workspace, "ice_wait", { SECONDS: 0.5 });
  connectChain(start, on1, on2, wait1, off1, on3, off2, wait2);

  const result = compileCreative(workspace, NIGHTLIGHT);
  assert.equal(result.error, "");
  assert.equal(result.errorId, null);
  assert.ok(result.program);

  const gen = runCreative(result.program, () => 25);
  const steps = take(gen, 20);
  assert.equal(gen.next().done, true);
  assert.equal(steps.length, 8);
  assert.deepEqual(
    steps.map((step) => step.blockId),
    [start.id, on1.id, on2.id, wait1.id, off1.id, on3.id, off2.id, wait2.id],
  );

  assert.deepEqual(steps[0], { blockId: start.id, label: "程序出发！" });
  assert.deepEqual(steps[1], {
    blockId: on1.id,
    label: "小夜灯亮起 80%",
    action: "on",
    brightness: 80,
    color: "#FFE15A",
  });
  assert.equal(steps[1].delayMs, undefined);
  assert.deepEqual(steps[2], {
    blockId: on2.id,
    label: "小夜灯亮起 35%",
    action: "on",
    brightness: 35,
    color: "#56D6F2",
  });
  assert.deepEqual(steps[3], { blockId: wait1.id, label: "等待 1.5 秒。", delayMs: 1500 });
  assert.deepEqual(steps[4], { blockId: off1.id, label: "关闭小夜灯", action: "off" });
  assert.equal(steps[5].blockId, on3.id);
  assert.equal(steps[5].label, "小夜灯亮起 60%");
  assert.equal(steps[5].brightness, 60);
  assert.equal(steps[5].color, "#6BD47C");
  assert.equal(steps[6].blockId, off2.id);
  assert.equal(steps[6].action, "off");
  assert.deepEqual(steps[7], { blockId: wait2.id, label: "等待 0.5 秒。", delayMs: 500 });
});

test("creative supports chained and nested if branches and runs only the taken path", () => {
  const workspace = new Blockly.Workspace();
  const start = make(workspace, "ice_start");
  const outer = make(workspace, "ice_if_else");
  const outerCompare = compareBlock(workspace, NIGHTLIGHT, { operator: "LT", threshold: 30 });
  const thenOn = make(workspace, "ice_set_led", { BRIGHTNESS: 90, COLOR: "#FFE15A" });
  const thenOff = make(workspace, "ice_led_off");
  const thenWait = make(workspace, "ice_wait", { SECONDS: 1 });
  const inner = make(workspace, "ice_if_else");
  const innerCompare = compareBlock(workspace, NIGHTLIGHT, { operator: "GT", threshold: 60 });
  const innerThenOn = make(workspace, "ice_set_led", { BRIGHTNESS: 20, COLOR: "#56D6F2" });
  const innerThenWait = make(workspace, "ice_wait", { SECONDS: 2 });
  const innerElseOff = make(workspace, "ice_led_off");
  const innerElseOn = make(workspace, "ice_set_led", { BRIGHTNESS: 50, COLOR: "#6BD47C" });
  connectNext(start, outer);
  outer.getInput("BOOL").connection.connect(outerCompare.outputConnection);
  connectChain(connectStatement(outer, "DO", thenOn), thenOff, thenWait);
  connectStatement(outer, "ELSE", inner);
  inner.getInput("BOOL").connection.connect(innerCompare.outputConnection);
  connectChain(connectStatement(inner, "DO", innerThenOn), innerThenWait);
  connectChain(connectStatement(inner, "ELSE", innerElseOff), innerElseOn);

  const result = compileCreative(workspace, NIGHTLIGHT);
  assert.equal(result.error, "");
  assert.equal(result.errorId, null);
  assert.ok(result.program);

  const near = all(result.program, () => 15);
  assert.deepEqual(
    near.map((step) => step.blockId),
    [start.id, outerCompare.id, outer.id, thenOn.id, thenOff.id, thenWait.id],
  );
  assert.equal(near[1].label, "测到距离 15 厘米。");
  assert.equal(near[2].label, "条件成立，走“那么”路线。");
  assert.equal(near[3].action, "on");
  assert.equal(near[3].brightness, 90);
  assert.equal(near[4].action, "off");
  assert.equal(near[5].delayMs, 1000);

  const far = all(result.program, () => 70);
  assert.deepEqual(
    far.map((step) => step.blockId),
    [start.id, outerCompare.id, outer.id, innerCompare.id, inner.id, innerThenOn.id, innerThenWait.id],
  );
  assert.equal(far[1].label, "测到距离 70 厘米。");
  assert.equal(far[2].label, "条件不成立，走“否则”路线。");
  assert.equal(far[3].label, "测到距离 70 厘米。");
  assert.equal(far[4].label, "条件成立，走“那么”路线。");
  assert.equal(far[5].brightness, 20);
  assert.equal(far[6].delayMs, 2000);

  const middle = all(result.program, () => 45);
  assert.deepEqual(
    middle.map((step) => step.blockId),
    [start.id, outerCompare.id, outer.id, innerCompare.id, inner.id, innerElseOff.id, innerElseOn.id],
  );
  assert.equal(middle[4].label, "条件不成立，走“否则”路线。");
  assert.equal(middle[5].action, "off");
  assert.equal(middle[6].action, "on");
  assert.equal(middle[6].brightness, 50);
});

test("creative allows an if block with only one branch and an empty else does nothing", () => {
  const workspace = new Blockly.Workspace();
  const start = make(workspace, "ice_start");
  const ifBlock = make(workspace, "ice_if_else");
  const compare = compareBlock(workspace, NIGHTLIGHT);
  const on = make(workspace, "ice_set_led");
  connectNext(start, ifBlock);
  ifBlock.getInput("BOOL").connection.connect(compare.outputConnection);
  connectStatement(ifBlock, "DO", on);

  const result = compileCreative(workspace, NIGHTLIGHT);
  assert.equal(result.error, "");
  assert.ok(result.program);

  const hit = all(result.program, () => 15);
  assert.deepEqual(hit.map((step) => step.blockId), [start.id, compare.id, ifBlock.id, on.id]);
  const miss = all(result.program, () => 55);
  assert.deepEqual(miss.map((step) => step.blockId), [start.id, compare.id, ifBlock.id]);
  assert.equal(miss[2].label, "条件不成立，走“否则”路线。");
});

test("creative repeat loop reads input live on every iteration", () => {
  const workspace = new Blockly.Workspace();
  const start = make(workspace, "ice_start");
  const repeat = make(workspace, "ice_repeat");
  const ifBlock = make(workspace, "ice_if_else");
  const compare = compareBlock(workspace, ALARM, { operator: "GT", threshold: 29 });
  const ring = make(workspace, "ice_ring_bell");
  const wait = make(workspace, "ice_wait", { SECONDS: 1 });
  const mute = make(workspace, "ice_bell_off");
  connectNext(start, repeat);
  connectStatement(repeat, "DO", ifBlock);
  ifBlock.getInput("BOOL").connection.connect(compare.outputConnection);
  connectChain(connectStatement(ifBlock, "DO", ring), wait);
  connectStatement(ifBlock, "ELSE", mute);

  const result = compileCreative(workspace, ALARM);
  assert.equal(result.error, "");
  assert.ok(result.program);

  const inputs = [29, 30, 45, 10];
  let reads = 0;
  const gen = runCreative(result.program, () => {
    const value = inputs[Math.min(reads, inputs.length - 1)];
    reads += 1;
    return value;
  });
  const steps = take(gen, 18);
  assert.equal(reads, 4);
  assert.deepEqual(
    steps.map((step) => step.blockId),
    [
      start.id, repeat.id, compare.id, ifBlock.id, mute.id,
      repeat.id, compare.id, ifBlock.id, ring.id, wait.id,
      repeat.id, compare.id, ifBlock.id, ring.id, wait.id,
      repeat.id, compare.id, ifBlock.id,
    ],
  );
  assert.equal(steps[2].label, "测到清晨已过 29 分钟。");
  assert.equal(steps[3].label, "条件不成立，走“否则”路线。");
  assert.deepEqual(steps[4], { blockId: mute.id, label: "闹钟静音", action: "off" });
  assert.equal(steps[6].label, "测到清晨已过 30 分钟。");
  assert.equal(steps[7].label, "条件成立，走“那么”路线。");
  assert.deepEqual(steps[8], { blockId: ring.id, label: "闹钟响铃", action: "on" });
  assert.deepEqual(steps[9], { blockId: wait.id, label: "等待 1 秒。", delayMs: 1000 });
  assert.equal(steps[11].label, "测到清晨已过 45 分钟。");
  assert.equal(steps[16].label, "测到清晨已过 10 分钟。");
  assert.equal(steps[17].label, "条件不成立，走“否则”路线。");

  const more = take(gen, 2);
  assert.equal(more[0].blockId, mute.id);
  assert.equal(more[1].blockId, repeat.id);
  gen.return();
});

test("creative allows loops nested inside branches and inside other loops", () => {
  const workspace = new Blockly.Workspace();
  const start = make(workspace, "ice_start");
  const outerRepeat = make(workspace, "ice_repeat");
  const ifBlock = make(workspace, "ice_if_else");
  const compare = compareBlock(workspace, NIGHTLIGHT);
  const wait = make(workspace, "ice_wait", { SECONDS: 1 });
  const innerRepeat = make(workspace, "ice_repeat");
  const on = make(workspace, "ice_set_led", { BRIGHTNESS: 70, COLOR: "#FFE15A" });
  const off = make(workspace, "ice_led_off");
  connectNext(start, outerRepeat);
  connectStatement(outerRepeat, "DO", ifBlock);
  ifBlock.getInput("BOOL").connection.connect(compare.outputConnection);
  connectChain(connectStatement(ifBlock, "DO", wait), innerRepeat);
  connectStatement(innerRepeat, "DO", on);
  connectStatement(ifBlock, "ELSE", off);

  const result = compileCreative(workspace, NIGHTLIGHT);
  assert.equal(result.error, "");
  assert.ok(result.program);

  let reads = 0;
  const gen = runCreative(result.program, () => {
    reads += 1;
    return 15;
  });
  const steps = take(gen, 9);
  assert.equal(reads, 1);
  assert.deepEqual(
    steps.map((step) => step.blockId),
    [start.id, outerRepeat.id, compare.id, ifBlock.id, wait.id, innerRepeat.id, on.id, innerRepeat.id, on.id],
  );
  assert.equal(steps[4].delayMs, 1000);
  assert.equal(steps[5].label, "开始新一轮循环。");
  assert.equal(steps[6].brightness, 70);
  gen.return();
});

test("creative follows each course's sensor, units and device labels", () => {
  for (const course of [NIGHTLIGHT, ALARM, FAN]) {
    const profile = profileForCourse(course);
    const workspace = new Blockly.Workspace();
    const start = make(workspace, "ice_start");
    const repeat = make(workspace, "ice_repeat");
    const ifBlock = make(workspace, "ice_if_else");
    const compare = compareBlock(workspace, course);
    const on = make(workspace, profile.onType);
    const off = make(workspace, profile.offType);
    connectNext(start, repeat);
    connectStatement(repeat, "DO", ifBlock);
    ifBlock.getInput("BOOL").connection.connect(compare.outputConnection);
    connectStatement(ifBlock, "DO", on);
    connectStatement(ifBlock, "ELSE", off);

    const result = compileCreative(workspace, course);
    assert.equal(result.error, "", course.id);
    assert.equal(result.errorId, null, course.id);
    assert.ok(result.program);
    assert.equal(result.program.course.id, course.id);

    const onValue = course.operator === "LT" ? course.threshold - 1 : course.threshold + 1;
    const offValue = course.operator === "LT" ? course.threshold + 1 : course.threshold - 1;

    const onGen = runCreative(result.program, () => onValue);
    const onSteps = take(onGen, 5);
    onGen.return();
    assert.equal(onSteps[2].label, `测到${profile.runtimeSensor} ${onValue} ${course.unit}。`);
    assert.equal(onSteps[3].label, "条件成立，走“那么”路线。");
    assert.equal(onSteps[4].blockId, on.id);
    assert.equal(onSteps[4].action, "on");
    assert.equal(onSteps[4].label, profile.runtimeOn(80));
    if (course.id === "nightlight") {
      assert.equal(onSteps[4].brightness, 80);
      assert.equal(onSteps[4].color, "#FFE15A");
    } else {
      assert.equal(onSteps[4].brightness, undefined);
      assert.equal(onSteps[4].color, undefined);
    }

    const offGen = runCreative(result.program, () => offValue);
    const offSteps = take(offGen, 5);
    offGen.return();
    assert.equal(offSteps[2].label, `测到${profile.runtimeSensor} ${offValue} ${course.unit}。`);
    assert.equal(offSteps[3].label, "条件不成立，走“否则”路线。");
    assert.equal(offSteps[4].blockId, off.id);
    assert.equal(offSteps[4].action, "off");
    assert.equal(offSteps[4].label, profile.runtimeOff);
  }
});

test("creative reports missing start and missing first statement", () => {
  const empty = compileCreative(new Blockly.Workspace(), NIGHTLIGHT);
  assert.equal(empty.program, null);
  assert.equal(empty.errorId, null);
  assert.match(empty.error, /当程序开始/);

  const workspace = new Blockly.Workspace();
  const start = make(workspace, "ice_start");
  const result = compileCreative(workspace, NIGHTLIGHT);
  assert.equal(result.program, null);
  assert.equal(result.errorId, start.id);
  assert.match(result.error, /后面还没有积木/);

  const onlyAction = new Blockly.Workspace();
  make(onlyAction, "ice_led_off");
  const missingStart = compileCreative(onlyAction, NIGHTLIGHT);
  assert.equal(missingStart.program, null);
  assert.equal(missingStart.errorId, null);
  assert.match(missingStart.error, /当程序开始/);
});

test("creative reports empty loops with the loop block highlighted", () => {
  const workspace = new Blockly.Workspace();
  const start = make(workspace, "ice_start");
  const repeat = make(workspace, "ice_repeat");
  connectNext(start, repeat);
  const result = compileCreative(workspace, NIGHTLIGHT);
  assert.equal(result.program, null);
  assert.equal(result.errorId, repeat.id);
  assert.match(result.error, /一直重复/);
  assert.match(result.error, /空/);

  const nested = new Blockly.Workspace();
  const nestedStart = make(nested, "ice_start");
  const ifBlock = make(nested, "ice_if_else");
  const compare = compareBlock(nested, ALARM);
  const innerRepeat = make(nested, "ice_repeat");
  connectNext(nestedStart, ifBlock);
  ifBlock.getInput("BOOL").connection.connect(compare.outputConnection);
  connectStatement(ifBlock, "DO", innerRepeat);
  const nestedResult = compileCreative(nested, ALARM);
  assert.equal(nestedResult.program, null);
  assert.equal(nestedResult.errorId, innerRepeat.id);
  assert.match(nestedResult.error, /空/);
});

test("creative reports if blocks missing a condition", () => {
  const workspace = new Blockly.Workspace();
  const start = make(workspace, "ice_start");
  const ifBlock = make(workspace, "ice_if_else");
  connectNext(start, ifBlock);
  const result = compileCreative(workspace, NIGHTLIGHT);
  assert.equal(result.program, null);
  assert.equal(result.errorId, ifBlock.id);
  assert.match(result.error, /缺少条件/);
  assert.match(result.error, /距离……厘米/);

  const alarmWorkspace = new Blockly.Workspace();
  const alarmStart = make(alarmWorkspace, "ice_start");
  const alarmIf = make(alarmWorkspace, "ice_if_else");
  connectNext(alarmStart, alarmIf);
  const alarmResult = compileCreative(alarmWorkspace, ALARM);
  assert.equal(alarmResult.program, null);
  assert.equal(alarmResult.errorId, alarmIf.id);
  assert.match(alarmResult.error, /清晨已过……分钟/);
});

test("creative reports unreachable blocks after repeat", () => {
  const workspace = new Blockly.Workspace();
  const start = make(workspace, "ice_start");
  const repeat = make(workspace, "ice_repeat");
  const on = make(workspace, "ice_set_led");
  const after = make(workspace, "ice_led_off");
  connectNext(start, repeat);
  connectStatement(repeat, "DO", on);
  connectNext(repeat, after);
  const result = compileCreative(workspace, NIGHTLIGHT);
  assert.equal(result.program, null);
  assert.equal(result.errorId, after.id);
  assert.match(result.error, /一直重复/);
  assert.match(result.error, /轮不到/);

  const nested = new Blockly.Workspace();
  const nestedStart = make(nested, "ice_start");
  const ifBlock = make(nested, "ice_if_else");
  const compare = compareBlock(nested, FAN);
  const innerRepeat = make(nested, "ice_repeat");
  const innerWait = make(nested, "ice_wait");
  const eligible = make(nested, "ice_fan_high");
  connectNext(nestedStart, ifBlock);
  ifBlock.getInput("BOOL").connection.connect(compare.outputConnection);
  connectNext(connectStatement(ifBlock, "DO", innerRepeat), innerWait);
  connectStatement(innerRepeat, "DO", eligible);
  const nestedResult = compileCreative(nested, FAN);
  assert.equal(nestedResult.program, null);
  assert.equal(nestedResult.errorId, innerWait.id);
  assert.match(nestedResult.error, /轮不到/);
});

test("creative reports wrong-device and wrong-sensor blocks", () => {
  const night = new Blockly.Workspace();
  const nightStart = make(night, "ice_start");
  const bell = make(night, "ice_ring_bell");
  connectNext(nightStart, bell);
  const nightResult = compileCreative(night, NIGHTLIGHT);
  assert.equal(nightResult.program, null);
  assert.equal(nightResult.errorId, bell.id);
  assert.match(nightResult.error, /小夜灯/);
  assert.match(nightResult.error, /点亮小夜灯|关闭小夜灯/);

  const alarm = new Blockly.Workspace();
  const ledOff = make(alarm, "ice_led_off");
  const alarmResult = compileCreative(alarm, ALARM);
  assert.equal(alarmResult.program, null);
  assert.equal(alarmResult.errorId, ledOff.id);
  assert.match(alarmResult.error, /闹钟/);
  assert.match(alarmResult.error, /闹钟响铃|闹钟静音/);

  const fan = new Blockly.Workspace();
  const fanStart = make(fan, "ice_start");
  const fanIf = make(fan, "ice_if_else");
  const wrongCompare = make(fan, "ice_compare_distance");
  connectNext(fanStart, fanIf);
  fanIf.getInput("BOOL").connection.connect(wrongCompare.outputConnection);
  const fanResult = compileCreative(fan, FAN);
  assert.equal(fanResult.program, null);
  assert.equal(fanResult.errorId, wrongCompare.id);
  assert.match(fanResult.error, /风车/);
  assert.match(fanResult.error, /温度……℃/);

  const nightCompare = new Blockly.Workspace();
  const nightCompareStart = make(nightCompare, "ice_start");
  const nightIf = make(nightCompare, "ice_if_else");
  const wrongSensor = make(nightCompare, "ice_compare_time");
  connectNext(nightCompareStart, nightIf);
  nightIf.getInput("BOOL").connection.connect(wrongSensor.outputConnection);
  const wrongSensorResult = compileCreative(nightCompare, NIGHTLIGHT);
  assert.equal(wrongSensorResult.program, null);
  assert.equal(wrongSensorResult.errorId, wrongSensor.id);
  assert.match(wrongSensorResult.error, /小夜灯/);
  assert.match(wrongSensorResult.error, /距离……厘米/);
});

test("creative reports stray blocks and duplicate start blocks", () => {
  const workspace = new Blockly.Workspace();
  const start = make(workspace, "ice_start");
  const on = make(workspace, "ice_set_led");
  connectNext(start, on);
  const strayWait = make(workspace, "ice_wait");
  const first = compileCreative(workspace, NIGHTLIGHT);
  assert.equal(first.program, null);
  assert.equal(first.errorId, strayWait.id);
  assert.match(first.error, /没接进主程序/);

  const strayWorkspace = new Blockly.Workspace();
  const strayStart = make(strayWorkspace, "ice_start");
  const strayOn = make(strayWorkspace, "ice_set_led");
  connectNext(strayStart, strayOn);
  const strayCompare = compareBlock(strayWorkspace, NIGHTLIGHT);
  const second = compileCreative(strayWorkspace, NIGHTLIGHT);
  assert.equal(second.program, null);
  assert.equal(second.errorId, strayCompare.id);
  assert.match(second.error, /没接进主程序/);

  const strayActionWorkspace = new Blockly.Workspace();
  const strayActionStart = make(strayActionWorkspace, "ice_start");
  const strayAction = make(strayActionWorkspace, "ice_led_off");
  connectNext(strayActionStart, strayAction);
  const extraOff = make(strayActionWorkspace, "ice_led_off");
  const third = compileCreative(strayActionWorkspace, NIGHTLIGHT);
  assert.equal(third.program, null);
  assert.equal(third.errorId, extraOff.id);
  assert.match(third.error, /没接进主程序/);

  const doubleStart = new Blockly.Workspace();
  const firstStart = make(doubleStart, "ice_start");
  const firstOn = make(doubleStart, "ice_set_led");
  connectNext(firstStart, firstOn);
  const secondStart = make(doubleStart, "ice_start");
  const fourth = compileCreative(doubleStart, NIGHTLIGHT);
  assert.equal(fourth.program, null);
  assert.equal(fourth.errorId, secondStart.id);
  assert.match(fourth.error, /只能保留一块/);
});

test("a statement after two non-returning branches is unreachable", () => {
  const workspace = new Blockly.Workspace();
  const start = make(workspace, "ice_start");
  const branch = make(workspace, "ice_if_else");
  const after = make(workspace, "ice_led_off");
  connectChain(start, branch, after);
  branch.getInput("BOOL").connection.connect(compareBlock(workspace, NIGHTLIGHT).outputConnection);
  for (const input of ["DO", "ELSE"]) {
    const loop = connectStatement(branch, input, make(workspace, "ice_repeat"));
    connectStatement(loop, "DO", make(workspace, "ice_wait"));
  }
  const result = compileCreative(workspace, NIGHTLIGHT);
  assert.equal(result.program, null);
  assert.equal(result.errorId, after.id);
  assert.match(result.error, /一直重复/);
});

test("creative skips disabled statements and ignores disabled stray blocks", () => {
  const workspace = new Blockly.Workspace();
  const start = make(workspace, "ice_start");
  const on = make(workspace, "ice_set_led", { BRIGHTNESS: 80, COLOR: "#FFE15A" });
  const disabledOff = disable(make(workspace, "ice_led_off"));
  const wait = make(workspace, "ice_wait", { SECONDS: 2 });
  const disabledWait = disable(make(workspace, "ice_wait", { SECONDS: 3 }));
  connectChain(start, on, disabledOff, wait, disabledWait);
  disable(make(workspace, "ice_led_off"));

  const result = compileCreative(workspace, NIGHTLIGHT);
  assert.equal(result.error, "");
  assert.equal(result.errorId, null);
  assert.ok(result.program);
  const steps = all(result.program, () => 25);
  assert.deepEqual(steps.map((step) => step.blockId), [start.id, on.id, wait.id]);
});

test("creative skips disabled control flow together with its nested blocks", () => {
  const workspace = new Blockly.Workspace();
  const start = make(workspace, "ice_start");
  const disabledIf = disable(make(workspace, "ice_if_else"));
  const wrongSensor = make(workspace, "ice_compare_time");
  const nestedOn = make(workspace, "ice_set_led");
  const nestedOff = make(workspace, "ice_led_off");
  const disabledRepeat = disable(make(workspace, "ice_repeat"));
  const repeatOn = make(workspace, "ice_set_led");
  const off = make(workspace, "ice_led_off");
  connectChain(start, disabledIf, disabledRepeat, off);
  disabledIf.getInput("BOOL").connection.connect(wrongSensor.outputConnection);
  connectStatement(disabledIf, "DO", nestedOn);
  connectStatement(disabledIf, "ELSE", nestedOff);
  connectStatement(disabledRepeat, "DO", repeatOn);

  const result = compileCreative(workspace, NIGHTLIGHT);
  assert.equal(result.error, "");
  assert.equal(result.errorId, null);
  assert.ok(result.program);
  const steps = all(result.program, () => 15);
  assert.deepEqual(steps.map((step) => step.blockId), [start.id, off.id]);

  const unreachableWorkspace = new Blockly.Workspace();
  const unreachableStart = make(unreachableWorkspace, "ice_start");
  const unreachableRepeat = make(unreachableWorkspace, "ice_repeat");
  const unreachableAfter = make(unreachableWorkspace, "ice_led_off");
  connectNext(unreachableStart, unreachableRepeat);
  connectStatement(unreachableRepeat, "DO", make(unreachableWorkspace, "ice_wait"));
  connectChain(unreachableRepeat, disable(make(unreachableWorkspace, "ice_wait")), unreachableAfter);
  const unreachableResult = compileCreative(unreachableWorkspace, NIGHTLIGHT);
  assert.equal(unreachableResult.program, null);
  assert.equal(unreachableResult.errorId, unreachableAfter.id);
  assert.match(unreachableResult.error, /轮不到/);
});

test("creative repeat skips disabled body statements and rejects an all-disabled loop", () => {
  const workspace = new Blockly.Workspace();
  const start = make(workspace, "ice_start");
  const repeat = make(workspace, "ice_repeat");
  const disabledOn = disable(make(workspace, "ice_set_led"));
  const wait = make(workspace, "ice_wait", { SECONDS: 1 });
  connectNext(start, repeat);
  connectChain(connectStatement(repeat, "DO", disabledOn), wait);

  const result = compileCreative(workspace, NIGHTLIGHT);
  assert.equal(result.error, "");
  assert.ok(result.program);
  const gen = runCreative(result.program, () => 15);
  const steps = take(gen, 5);
  gen.return();
  assert.deepEqual(
    steps.map((step) => step.blockId),
    [start.id, repeat.id, wait.id, repeat.id, wait.id],
  );

  const emptyWorkspace = new Blockly.Workspace();
  const emptyStart = make(emptyWorkspace, "ice_start");
  const emptyRepeat = make(emptyWorkspace, "ice_repeat");
  connectNext(emptyStart, emptyRepeat);
  connectStatement(emptyRepeat, "DO", disable(make(emptyWorkspace, "ice_led_off")));
  const emptyResult = compileCreative(emptyWorkspace, NIGHTLIGHT);
  assert.equal(emptyResult.program, null);
  assert.equal(emptyResult.errorId, emptyRepeat.id);
  assert.match(emptyResult.error, /一直重复/);
  assert.match(emptyResult.error, /没有可以运行/);
});

test("creative rejects an enabled if whose sensor is disabled", () => {
  const workspace = new Blockly.Workspace();
  const start = make(workspace, "ice_start");
  const ifBlock = make(workspace, "ice_if_else");
  const compare = disable(compareBlock(workspace, NIGHTLIGHT));
  const on = make(workspace, "ice_set_led");
  connectNext(start, ifBlock);
  ifBlock.getInput("BOOL").connection.connect(compare.outputConnection);
  connectStatement(ifBlock, "DO", on);

  const result = compileCreative(workspace, NIGHTLIGHT);
  assert.equal(result.program, null);
  assert.equal(result.errorId, compare.id);
  assert.match(result.error, /禁用/);
  assert.match(result.error, /距离……厘米/);
});

test("creative handles disabled start blocks and programs with no effective statements", () => {
  const onlyDisabled = new Blockly.Workspace();
  const disabledStart = disable(make(onlyDisabled, "ice_start"));
  const onlyDisabledResult = compileCreative(onlyDisabled, NIGHTLIGHT);
  assert.equal(onlyDisabledResult.program, null);
  assert.equal(onlyDisabledResult.errorId, disabledStart.id);
  assert.match(onlyDisabledResult.error, /当程序开始/);
  assert.match(onlyDisabledResult.error, /禁用/);

  const mixed = new Blockly.Workspace();
  const enabledStart = make(mixed, "ice_start");
  const enabledOn = make(mixed, "ice_set_led");
  connectNext(enabledStart, enabledOn);
  disable(make(mixed, "ice_start"));
  const mixedResult = compileCreative(mixed, NIGHTLIGHT);
  assert.equal(mixedResult.error, "");
  assert.ok(mixedResult.program);
  assert.deepEqual(
    all(mixedResult.program, () => 15).map((step) => step.blockId),
    [enabledStart.id, enabledOn.id],
  );

  const noEffective = new Blockly.Workspace();
  const noEffectiveStart = make(noEffective, "ice_start");
  const firstDisabled = disable(make(noEffective, "ice_set_led"));
  const secondDisabled = disable(make(noEffective, "ice_led_off"));
  connectChain(noEffectiveStart, firstDisabled, secondDisabled);
  const noEffectiveResult = compileCreative(noEffective, NIGHTLIGHT);
  assert.equal(noEffectiveResult.program, null);
  assert.equal(noEffectiveResult.errorId, firstDisabled.id);
  assert.match(noEffectiveResult.error, /没有可以运行/);
});
