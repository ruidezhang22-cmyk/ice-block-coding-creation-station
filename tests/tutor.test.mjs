import assert from "node:assert/strict";
import test from "node:test";
import { explainPrediction, getHint } from "../app/features/workshop/tutor.ts";

function program(overrides = {}) {
  return {
    start: "start", repeat: "repeat", compare: "compare", ifElse: "ifElse",
    setLed: "setLed", off: "off", wait: "wait",
    operator: "LT", threshold: 30, brightness: 80, color: "#FFE15A",
    waitSeconds: 1, thenAction: "on",
    ...overrides,
  };
}

const CORRECT = program();
const EQUIVALENT = program({ operator: "GT", threshold: 29, thenAction: "off" });
const BRANCH_REVERSED = program({ thenAction: "off" });
const THRESHOLD_WRONG = program({ threshold: 20 });
const DIRECTION_WRONG = program({ operator: "GT", threshold: 30, thenAction: "off" });
const BOTH_WRONG = program({ threshold: 20, thenAction: "off" });

test("level 0 offers help without revealing a fix, and all five levels are distinct", () => {
  const zero = getHint(BRANCH_REVERSED, "", 0, 25);
  assert.equal(typeof zero, "string");
  assert.ok(zero.length > 0);
  assert.doesNotMatch(zero, /互换|改成|小于30|那么里放/);

  const levels = [1, 2, 3, 4, 5].map((level) => getHint(BRANCH_REVERSED, "", level, 25));
  assert.equal(new Set(levels).size, 5);
  for (const text of levels) {
    assert.equal(typeof text, "string");
    assert.ok(text.length > 0);
  }
});

test("levels are clamped to 0..5 and odd levels do not crash", () => {
  assert.equal(getHint(BRANCH_REVERSED, "", -3, 25), getHint(BRANCH_REVERSED, "", 0, 25));
  assert.equal(getHint(BRANCH_REVERSED, "", 9, 25), getHint(BRANCH_REVERSED, "", 5, 25));
  assert.equal(typeof getHint(BRANCH_REVERSED, "", Number.NaN, 25), "string");
  assert.equal(typeof getHint(CORRECT, "", 2.4, Number.NaN), "string");
});

test("compile failure explains the reported error and scaffolds by level", () => {
  const cases = [
    ["需要一块“当程序开始”积木。", /当程序开始/],
    ["“一直重复”还没有接到“当程序开始”后面。", /一直重复/],
    ["把“距离……厘米”接到“如果”的条件口上。", /距离/],
    ["“那么”里要放一块灯光动作积木。", /那么|否则/],
    ["在判断后面加一块“等待”，让传感器喘口气。", /等待/],
    ["工作区里还有没接进主程序的积木，请接好或删掉。", /工作区|没接进|多余/],
  ];
  for (const [error, target] of cases) {
    const level1 = getHint(null, error, 1, 25);
    assert.match(level1, /还不能运行/);
    assert.ok(level1.includes(error.replace(/。$/, "")));

    const level2 = getHint(null, error, 2, 25);
    assert.match(level2, /想一想/);
    assert.doesNotMatch(level2, /完整顺序是/);

    const level3 = getHint(null, error, 3, 25);
    assert.match(level3, /高亮/);
    assert.match(level3, target);

    const level4 = getHint(null, error, 4, 25);
    assert.match(level4, /小提示/);

    const level5 = getHint(null, error, 5, 25);
    assert.match(level5, /请你自己/);
    assert.match(level5, /运行|试一次|试试/);
  }
});

test("compile failure handles empty and unknown error messages safely", () => {
  const empty = [1, 2, 3, 4, 5].map((level) => getHint(null, "", level, 25));
  assert.match(empty[0], /还不能运行/);
  assert.match(empty[2], /高亮/);
  assert.match(empty[4], /请你自己/);

  const unknown = getHint(null, "积木接法有问题。", 5, 25);
  assert.match(unknown, /请你自己/);
  assert.match(unknown, /当程序开始 → 一直重复/);
});

test("branch reversed program gets phenomenon, branch focus, swap advice and retry", () => {
  const hints = [1, 2, 3, 4, 5].map((level) => getHint(BRANCH_REVERSED, "", level, 29));
  assert.match(hints[0], /29 厘米/);
  assert.match(hints[0], /应该亮/);
  assert.match(hints[0], /关着/);

  assert.match(hints[1], /那么.*否则|放反/);
  assert.match(hints[2], /高亮.*如果……否则/);
  assert.match(hints[3], /那么.*点亮/);
  assert.match(hints[4], /互换/);
  assert.match(hints[4], /请你自己再运行/);
  assert.doesNotMatch(hints[4], /大于29/);

  const farReversed = program({ operator: "GT", threshold: 29, thenAction: "on" });
  const level2 = getHint(farReversed, "", 2, 30);
  assert.match(level2, /大于29厘米/);
  assert.match(level2, /走远/);
  const level5 = getHint(farReversed, "", 5, 30);
  assert.match(level5, /互换/);
});

test("threshold direction and off-by-one boundary are handled separately from branches", () => {
  const wrongThreshold = [1, 2, 3, 4, 5].map((level) => getHint(THRESHOLD_WRONG, "", level, 25));
  assert.match(wrongThreshold[0], /灯的反应不对/);
  assert.match(wrongThreshold[0], /25 厘米/);
  assert.match(wrongThreshold[1], /数字是 20|30/);
  assert.match(wrongThreshold[2], /高亮.*距离.*厘米/);
  assert.match(wrongThreshold[3], /改成 30/);
  assert.match(wrongThreshold[4], /小于30厘米/);
  assert.match(wrongThreshold[4], /请你自己/);
  assert.doesNotMatch(wrongThreshold[4], /互换/);

  const direction = [1, 2, 3, 4, 5].map((level) => getHint(DIRECTION_WRONG, "", level, 30));
  assert.match(direction[0], /30 厘米/);
  assert.match(direction[0], /应该关/);
  assert.match(direction[0], /亮着/);
  assert.match(direction[1], /29/);
  assert.match(direction[2], /大于/);
  assert.match(direction[3], /大于29厘米|小于30厘米/);
  assert.match(direction[4], /大于29厘米/);
  assert.match(direction[4], /请你自己/);

  const farThreshold = program({ operator: "GT", threshold: 20, thenAction: "off" });
  const farHints = [1, 2, 3, 4, 5].map((level) => getHint(farThreshold, "", level, 55));
  assert.match(farHints[1], /大于 20 厘米/);
  assert.match(farHints[4], /改成 29/);
  assert.match(farHints[4], /请你自己/);
});

test("combined threshold and branch mistakes mention both fixes at the final level", () => {
  const hints = [1, 2, 3, 4, 5].map((level) => getHint(BOTH_WRONG, "", level, 29));
  assert.match(hints[0], /应该关|应该亮/);
  assert.match(hints[1], /动作.*数字/);
  assert.match(hints[2], /如果……否则.*距离/);
  assert.match(hints[4], /小于30厘米/);
  assert.match(hints[4], /点亮小夜灯/);
  assert.match(hints[4], /关闭小夜灯/);
  assert.match(hints[4], /请你自己/);
});

test("correct program is never told to change and gets encouragement at every level", () => {
  for (let level = 1; level <= 5; level += 1) {
    const hint = getHint(CORRECT, "", level, 25);
    assert.match(hint, /对|不用改|正确/);
    assert.doesNotMatch(hint, /互换|放反|改成|错误/);
  }
  assert.match(getHint(CORRECT, "", 1, 25), /29 厘米会亮灯，30 厘米会关灯/);
  assert.match(getHint(CORRECT, "", 5, 25), /29 厘米和 30 厘米/);
});

test("complementary program is accepted as complementary, not called equivalent, without asking for changes", () => {
  for (let level = 1; level <= 5; level += 1) {
    const hint = getHint(EQUIVALENT, "", level, 25);
    assert.match(hint, /一样|互补|相反|对的|正确/);
    assert.doesNotMatch(hint, /互换|放反|错误|等价/);
  }
  const first = getHint(EQUIVALENT, "", 1, 25);
  assert.match(first, /小于30厘米亮灯/);
  assert.match(first, /互补条件/);
  assert.match(first, /不用改/);

  // Non-integer boundaries that still behave identically for integer distances.
  const fractionalOpposite = getHint(program({ operator: "GT", threshold: 29.5, thenAction: "off" }), "", 1, 25);
  assert.match(fractionalOpposite, /一样/);
  assert.doesNotMatch(fractionalOpposite, /互补条件/);
  const fractionalSame = getHint(program({ threshold: 29.5 }), "", 1, 25);
  assert.match(fractionalSame, /一样/);
  assert.doesNotMatch(fractionalSame, /互补条件/);
});

test("complementary hints never call the opposite condition equivalent and name the correct branch", () => {
  const direction = [1, 2, 3, 4, 5].map((level) => getHint(DIRECTION_WRONG, "", level, 30));
  assert.match(direction[3], /互补条件/);
  assert.match(direction[3], /对调/);
  assert.match(direction[4], /距离大于29厘米/);
  assert.doesNotMatch(direction.join("|"), /等价/);

  const oppositeWrongNumber = [1, 2, 3, 4, 5].map((level) => getHint(program({ operator: "GT", threshold: 20, thenAction: "off" }), "", level, 25));
  assert.match(oppositeWrongNumber[3], /互补条件/);
  assert.match(oppositeWrongNumber[3], /条件成立时走“那么”/);
  assert.doesNotMatch(oppositeWrongNumber[3], /条件成立时走“否则”/);
  assert.match(oppositeWrongNumber[3], /关闭小夜灯/);
  assert.doesNotMatch(oppositeWrongNumber.join("|"), /等价/);

  const complement = [1, 2, 3, 4, 5].map((level) => getHint(EQUIVALENT, "", level, 25));
  assert.match(complement.join("|"), /互补条件/);
  assert.doesNotMatch(complement.join("|"), /等价/);
  assert.match(complement[3], /走“那么”/);
  assert.match(complement[3], /关灯/);
});

test("hint uses the current distance when it exposes the bug, otherwise the first counterexample", () => {
  const atNear = getHint(BRANCH_REVERSED, "", 1, 15);
  assert.match(atNear, /15 厘米/);
  assert.match(atNear, /应该亮/);

  const passesThere = getHint(program({ threshold: 35 }), "", 1, 55);
  assert.match(passesThere, /30 厘米/);
  assert.match(passesThere, /应该关/);
});

test("explainPrediction celebrates a correct near prediction and explains the branch", () => {
  const text = explainPrediction(CORRECT, 15, "on", "on");
  assert.match(text, /猜对/);
  assert.match(text, /15 厘米比 30 厘米小/);
  assert.match(text, /条件成立/);
  assert.match(text, /那么/);
  assert.match(text, /亮了/);
  assert.doesNotMatch(text, /目标/);
});

test("explainPrediction corrects a wrong prediction with predicted and actual outcomes", () => {
  const text = explainPrediction(CORRECT, 55, "on", "off");
  assert.match(text, /猜错/);
  assert.match(text, /你猜会亮/);
  assert.match(text, /实际/);
  assert.match(text, /关着/);
  assert.match(text, /55 厘米不比 30 厘米小/);
  assert.match(text, /条件不成立/);
  assert.match(text, /否则/);
});

test("explainPrediction handles unsure predictions and mixed actual light states", () => {
  const text = explainPrediction(CORRECT, 29, "unsure", "on");
  assert.match(text, /不确定/);
  assert.match(text, /运行/);
  assert.match(text, /29 厘米比 30 厘米小/);
  assert.match(text, /那么/);
  assert.match(text, /亮了/);

  const far = explainPrediction(CORRECT, 30, "unsure", "off");
  assert.match(far, /不确定/);
  assert.match(far, /30 厘米和 30 厘米一样大/);
  assert.match(far, /不是“小于”/);
  assert.match(far, /条件不成立/);
  assert.match(far, /否则/);
  assert.match(far, /关着/);
});

test("explainPrediction explains GT and equivalent programs accurately at the boundary", () => {
  const eq = explainPrediction(EQUIVALENT, 30, "off", "off");
  assert.match(eq, /猜对/);
  assert.match(eq, /30 厘米比 29 厘米大/);
  assert.match(eq, /条件成立/);
  assert.match(eq, /那么/);
  assert.match(eq, /关着/);

  const gtEdge = explainPrediction(DIRECTION_WRONG, 30, "off", "on");
  assert.match(gtEdge, /猜错/);
  assert.match(gtEdge, /30 厘米和 30 厘米一样大/);
  assert.match(gtEdge, /不是“大于”/);
  assert.match(gtEdge, /条件不成立/);
  assert.match(gtEdge, /亮了/);
});

test("explainPrediction matches actual behavior for a wrong program and notes the goal mismatch", () => {
  const text = explainPrediction(BRANCH_REVERSED, 15, "off", "off");
  assert.match(text, /猜对/);
  assert.match(text, /条件成立/);
  assert.match(text, /那么/);
  assert.match(text, /关着/);
  assert.match(text, /目标/);
  assert.match(text, /应该亮灯/);

  const wrongGuess = explainPrediction(BRANCH_REVERSED, 15, "on", "off");
  assert.match(wrongGuess, /猜错/);
  assert.match(wrongGuess, /你猜会亮/);
  assert.match(wrongGuess, /实际/);
  assert.match(wrongGuess, /关着/);
  assert.match(wrongGuess, /目标/);
});

test("explainPrediction covers off and on guesses for every valid distance boundary", () => {
  for (const distance of [5, 29, 30, 100]) {
    for (const prediction of ["on", "off", "unsure"]) {
      for (const actual of ["on", "off"]) {
        const text = explainPrediction(CORRECT, distance, prediction, actual);
        assert.equal(typeof text, "string");
        assert.ok(text.length > 0);
        assert.match(text, /条件成立|条件不成立/);
        assert.match(text, /那么|否则/);
        if (prediction === "unsure") assert.match(text, /不确定/);
        else if (prediction === actual) assert.match(text, /猜对/);
        else assert.match(text, /猜错/);
      }
    }
  }
});
