import assert from "node:assert/strict";
import test from "node:test";
import * as Blockly from "blockly";
import { defineIceBlocks } from "../app/features/workshop/blocks.ts";
import { compileNightlight } from "../app/features/workshop/compiler.ts";
import { buildRuntimeSteps, evaluateNightlightScenario, findCounterexample } from "../app/features/workshop/runtime.ts";

defineIceBlocks(Blockly);

function makeNightlightWorkspace({ swapBranches = false } = {}) {
  const workspace = new Blockly.Workspace();
  const make = (type) => workspace.newBlock(type);
  const start = make("ice_start");
  const repeat = make("ice_repeat");
  const compare = make("ice_compare_distance");
  const ifElse = make("ice_if_else");
  const light = make("ice_set_led");
  const off = make("ice_led_off");
  const wait = make("ice_wait");
  start.nextConnection.connect(repeat.previousConnection);
  repeat.getInput("DO").connection.connect(ifElse.previousConnection);
  ifElse.getInput("BOOL").connection.connect(compare.outputConnection);
  if (swapBranches) {
    ifElse.getInput("DO").connection.connect(off.previousConnection);
    ifElse.getInput("ELSE").connection.connect(light.previousConnection);
  } else {
    ifElse.getInput("DO").connection.connect(light.previousConnection);
    ifElse.getInput("ELSE").connection.connect(off.previousConnection);
  }
  ifElse.nextConnection.connect(wait.previousConnection);
  return { workspace, make, start, repeat, compare, ifElse, light, off, wait };
}

test("compiles the starter wiring into a passing program", () => {
  const { workspace } = makeNightlightWorkspace();
  const result = compileNightlight(workspace);
  assert.equal(result.errors.length, 0);
  assert.equal(result.errorBlockId, null);
  assert.ok(result.program);
  assert.equal(result.program.thenAction, "on");
  assert.equal(findCounterexample(result.program), null);
});

test("swapped light branches compile and fail first at 29 cm", () => {
  const { workspace, light, off } = makeNightlightWorkspace({ swapBranches: true });
  const result = compileNightlight(workspace);
  assert.equal(result.errors.length, 0);
  assert.ok(result.program);
  assert.equal(result.program.thenAction, "off");
  assert.equal(findCounterexample(result.program), 29);

  const nearSteps = buildRuntimeSteps(result.program, 15);
  assert.equal(nearSteps[4].action, "off");
  assert.equal(nearSteps[4].blockId, off.id);
  assert.equal(evaluateNightlightScenario(15, nearSteps[4].action).passed, false);
  const farSteps = buildRuntimeSteps(result.program, 55);
  assert.equal(farSteps[4].action, "on");
  assert.equal(farSteps[4].blockId, light.id);
  assert.equal(evaluateNightlightScenario(55, farSteps[4].action).passed, false);
});

test("runtime keeps step indexes, highlights real action blocks and exposes wait delay", () => {
  const { workspace, start, repeat, compare, ifElse, light, off, wait } = makeNightlightWorkspace();
  wait.setFieldValue(2.5, "SECONDS");
  const { program } = compileNightlight(workspace);
  assert.ok(program);
  assert.equal(program.waitSeconds, 2.5);

  const near = buildRuntimeSteps(program, 29);
  assert.equal(near.length, 6);
  assert.equal(near[0].blockId, start.id);
  assert.equal(near[1].blockId, repeat.id);
  assert.equal(near[2].blockId, compare.id);
  assert.equal(near[3].blockId, ifElse.id);
  assert.equal(near[4].blockId, light.id);
  assert.equal(near[4].action, "on");
  assert.equal(near[5].blockId, wait.id);
  assert.equal(near[5].delayMs, 2500);
  assert.equal(near[4].delayMs, undefined);

  const far = buildRuntimeSteps(program, 30);
  assert.equal(far[4].blockId, off.id);
  assert.equal(far[4].action, "off");
});

test("findCounterexample checks 29 and 30 first and covers every integer from 5 to 100", () => {
  const wrongThreshold = {
    start: "a", repeat: "b", compare: "c", ifElse: "d", setLed: "e", off: "f", wait: "g",
    operator: "LT", threshold: 29, brightness: 80, color: "#FFE15A", waitSeconds: 1, thenAction: "on",
  };
  assert.equal(findCounterexample(wrongThreshold), 29);

  const invertedOperator = {
    ...wrongThreshold, operator: "GT", threshold: 30, thenAction: "off",
  };
  assert.equal(findCounterexample(invertedOperator), 30);

  const farThreshold = {
    ...wrongThreshold, operator: "LT", threshold: 35, thenAction: "on",
  };
  assert.equal(findCounterexample(farThreshold), 30);

  const correct = { ...wrongThreshold, threshold: 30 };
  assert.equal(findCounterexample(correct), null);

  for (const threshold of [5, 29, 30, 100]) {
    for (const operator of ["LT", "GT"]) {
      for (const thenAction of ["on", "off"]) {
        const result = findCounterexample({ ...wrongThreshold, operator, threshold, thenAction });
        if (result !== null) {
          assert.ok(Number.isInteger(result));
          assert.ok(result >= 5 && result <= 100);
        }
      }
    }
  }
});

test("compiler rejects missing and unsupported structures with errors and a highlight block", () => {
  const empty = compileNightlight(new Blockly.Workspace());
  assert.equal(empty.program, null);
  assert.ok(empty.errors.length > 0);
  assert.equal(empty.errorBlockId, null);

  {
    const { workspace, ifElse, wait } = makeNightlightWorkspace();
    ifElse.nextConnection.disconnect();
    const result = compileNightlight(workspace);
    assert.equal(result.program, null);
    assert.ok(result.errors.length > 0);
    assert.equal(result.errorBlockId, wait.id);
  }

  {
    const { workspace, make, light } = makeNightlightWorkspace();
    const extra = make("ice_led_off");
    light.nextConnection.connect(extra.previousConnection);
    const result = compileNightlight(workspace);
    assert.equal(result.program, null);
    assert.ok(result.errors.length > 0);
    assert.equal(result.errorBlockId, extra.id);
  }

  {
    const { workspace, repeat, ifElse, wait } = makeNightlightWorkspace();
    ifElse.nextConnection.disconnect();
    repeat.nextConnection.connect(wait.previousConnection);
    const result = compileNightlight(workspace);
    assert.equal(result.program, null);
    assert.ok(result.errors.length > 0);
    assert.equal(result.errorBlockId, wait.id);
  }

  {
    const { workspace, ifElse, compare } = makeNightlightWorkspace();
    ifElse.getInput("BOOL").connection.disconnect();
    const result = compileNightlight(workspace);
    assert.equal(result.program, null);
    assert.ok(result.errors.length > 0);
    assert.equal(result.errorBlockId, compare.id);
  }

  {
    const { workspace, make, ifElse } = makeNightlightWorkspace();
    ifElse.getInput("ELSE").connection.disconnect();
    const light2 = make("ice_set_led");
    ifElse.getInput("ELSE").connection.connect(light2.previousConnection);
    const result = compileNightlight(workspace);
    assert.equal(result.program, null);
    assert.ok(result.errors.length > 0);
    assert.equal(result.errorBlockId, light2.id);
  }

  {
    const { workspace, make } = makeNightlightWorkspace();
    const extraStart = make("ice_start");
    const result = compileNightlight(workspace);
    assert.equal(result.program, null);
    assert.ok(result.errors.length > 0);
    assert.equal(result.errorBlockId, extraStart.id);
  }

  {
    const { workspace, make } = makeNightlightWorkspace();
    const strayWait = make("ice_wait");
    const result = compileNightlight(workspace);
    assert.equal(result.program, null);
    assert.ok(result.errors.length > 0);
    assert.equal(result.errorBlockId, strayWait.id);
  }
});

test("disabled blocks block course compilation with an explicit highlighted error", () => {
  for (const key of ["start", "repeat", "compare", "ifElse", "light", "off", "wait"]) {
    const { workspace, [key]: target } = makeNightlightWorkspace();
    target.setDisabledReason(true, "manually_disabled");
    const result = compileNightlight(workspace);
    assert.equal(result.program, null, key);
    assert.ok(result.errors.length > 0, key);
    assert.equal(result.errorBlockId, target.id, key);
    assert.match(result.errors.join("|"), /禁用/, key);
  }

  const { workspace, make } = makeNightlightWorkspace();
  const stray = make("ice_wait");
  stray.setDisabledReason(true, "manually_disabled");
  const result = compileNightlight(workspace);
  assert.equal(result.program, null);
  assert.equal(result.errorBlockId, stray.id);
  assert.match(result.errors.join("|"), /禁用/);
});
