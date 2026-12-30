import type { Course } from "../../data/courses.ts";
import { profileForCourse, resolveCourse } from "./blocks.ts";
import type { Program, RuntimeBranch, RuntimeSnapshot, RuntimeStep } from "./types";

export const TARGET_THRESHOLD = 30;
const SIMULATOR_MIN_DISTANCE = 5;
const SIMULATOR_MAX_DISTANCE = 100;
const VISITOR_NEAR_LEFT = 34;
const VISITOR_FAR_LEFT = 82;

export function distanceToVisitorLeft(distance: number) {
  const clampedDistance = Math.min(SIMULATOR_MAX_DISTANCE, Math.max(SIMULATOR_MIN_DISTANCE, distance));
  const progress = (clampedDistance - SIMULATOR_MIN_DISTANCE) / (SIMULATOR_MAX_DISTANCE - SIMULATOR_MIN_DISTANCE);
  return VISITOR_NEAR_LEFT + progress * (VISITOR_FAR_LEFT - VISITOR_NEAR_LEFT);
}

export function targetConditionAt(course: Course, value: number) {
  return course.operator === "LT" ? value < course.threshold : value > course.threshold;
}

/**
 * The condition that is true exactly when the target condition is false over
 * the course's integer input range. It is the target's complement, not an
 * equivalent condition: a program using it must also swap its branches.
 */
export function complementaryCondition(course?: Course): { operator: "LT" | "GT"; threshold: number } {
  const active = resolveCourse(course);
  return active.operator === "LT"
    ? { operator: "GT", threshold: active.threshold - 1 }
    : { operator: "LT", threshold: active.threshold + 1 };
}

export function targetActionFor(value: number, course?: Course): "on" | "off" {
  return targetConditionAt(resolveCourse(course), value) ? "on" : "off";
}

export function evaluateScenario(value: number, action: "on" | "off", course?: Course) {
  const active = resolveCourse(course);
  const scenario = targetConditionAt(active, value) ? "near" as const : "far" as const;
  const passed = action === (scenario === "near" ? "on" : "off");
  return { scenario, passed };
}

export function evaluateNightlightScenario(distance: number, action: "on" | "off") {
  return evaluateScenario(distance, action);
}

export function resolveThenAction(program: Program): "on" | "off" {
  return program.thenAction === "off" ? "off" : "on";
}

function branchAction(program: Program, condition: boolean): "on" | "off" {
  const thenAction = resolveThenAction(program);
  const elseAction = thenAction === "on" ? "off" : "on";
  return condition ? thenAction : elseAction;
}

export function conditionAt(program: Program, distance: number) {
  return program.operator === "LT" ? distance < program.threshold : distance > program.threshold;
}

export function actionAt(program: Program, distance: number) {
  return branchAction(program, conditionAt(program, distance));
}

export function buildRuntimeSteps(program: Program, distance: number, course?: Course): RuntimeStep[] {
  const active = resolveCourse(course);
  const profile = profileForCourse(active);
  const condition = conditionAt(program, distance);
  const branch: RuntimeBranch = condition ? "then" : "else";
  const action = branchAction(program, condition);
  const actionText = action === "on" ? profile.runtimeOn(program.brightness) : profile.runtimeOff;
  const actionStep: RuntimeStep = action === "on"
    ? {
      blockId: program.setLed,
      label: `${condition ? "条件成立" : "条件不成立"}，${actionText}！`,
      phase: "action",
      action: "on",
      condition,
      branch,
    }
    : {
      blockId: program.off,
      label: `${condition ? "条件成立" : "条件不成立"}，${actionText}。`,
      phase: "action",
      action: "off",
      condition,
      branch,
    };
  return [
    { blockId: program.start, label: "程序出发！", phase: "start" },
    { blockId: program.repeat, label: "开始新一轮观察。", phase: "repeat" },
    { blockId: program.compare, label: `测到${profile.runtimeSensor} ${distance} ${active.unit}。`, phase: "sample" },
    { blockId: program.ifElse, label: condition ? "条件成立，走“那么”路线。" : "条件不成立，走“否则”路线。", phase: "judge", condition, branch },
    actionStep,
    { blockId: program.wait, label: `等待 ${program.waitSeconds} 秒，再观察一次。`, phase: "wait", delayMs: Math.round(program.waitSeconds * 1000) },
  ];
}

export function boundaryInputs(course?: Course): number[] {
  const active = resolveCourse(course);
  const neighbor = active.operator === "LT" ? active.threshold - 1 : active.threshold + 1;
  return [...new Set([active.threshold, neighbor])]
    .filter((value) => Number.isInteger(value) && value >= active.min && value <= active.max)
    .sort((a, b) => a - b);
}

export function initialRuntimeSnapshot(course?: Course): RuntimeSnapshot {
  const profile = profileForCourse(resolveCourse(course));
  return {
    sampledInput: null,
    feedback: "",
    step: 0,
    lightOn: false,
    hasOutput: false,
    message: profile.initialMessage,
    activeId: null,
    round: 0,
    phase: "idle",
    condition: null,
    branch: null,
    action: null,
    waitMs: null,
  };
}

export function advanceRuntimeSnapshot(
  previous: RuntimeSnapshot,
  step: RuntimeStep,
  stepNumber: number,
  input: number,
): RuntimeSnapshot {
  const freshRound = step.phase === "start" || step.phase === "repeat";
  return {
    ...previous,
    step: stepNumber,
    sampledInput: step.phase === "repeat" ? null : step.phase === "sample" ? input : previous.sampledInput,
    activeId: step.blockId,
    message: step.label,
    round: step.phase === "repeat" ? previous.round + 1 : previous.round,
    phase: step.phase,
    condition: freshRound ? null : step.condition ?? previous.condition,
    branch: freshRound ? null : step.branch ?? previous.branch,
    action: freshRound ? null : step.action ?? previous.action,
    waitMs: step.phase === "wait" ? step.delayMs ?? null : null,
    hasOutput: previous.hasOutput || Boolean(step.action),
    lightOn: step.action ? step.action === "on" : previous.lightOn,
  };
}

export function findCounterexample(program: Program, course?: Course): number | null {
  const active = resolveCourse(course);
  const candidates: number[] = [];
  for (const boundary of [active.threshold - 1, active.threshold, active.threshold + 1]) {
    if (
      Number.isInteger(boundary) &&
      boundary >= active.min &&
      boundary <= active.max &&
      !candidates.includes(boundary)
    ) {
      candidates.push(boundary);
    }
  }
  for (let value = active.min; value <= active.max; value += 1) {
    if (!candidates.includes(value)) candidates.push(value);
  }
  for (const value of candidates) {
    const action = actionAt(program, value);
    if (!evaluateScenario(value, action, active).passed) return value;
  }
  return null;
}
