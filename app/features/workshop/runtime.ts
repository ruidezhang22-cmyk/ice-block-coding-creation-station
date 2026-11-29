import type { Program, RuntimeStep } from "./types";

const SIMULATOR_MIN_DISTANCE = 5;
const SIMULATOR_MAX_DISTANCE = 100;
const VISITOR_NEAR_LEFT = 34;
const VISITOR_FAR_LEFT = 82;

export function distanceToVisitorLeft(distance: number) {
  const clampedDistance = Math.min(SIMULATOR_MAX_DISTANCE, Math.max(SIMULATOR_MIN_DISTANCE, distance));
  const progress = (clampedDistance - SIMULATOR_MIN_DISTANCE) / (SIMULATOR_MAX_DISTANCE - SIMULATOR_MIN_DISTANCE);
  return VISITOR_NEAR_LEFT + progress * (VISITOR_FAR_LEFT - VISITOR_NEAR_LEFT);
}

export function evaluateNightlightScenario(distance: number, action: "on" | "off") {
  const scenario = distance < 30 ? "near" as const : "far" as const;
  const passed = action === (scenario === "near" ? "on" : "off");
  return { scenario, passed };
}

export function buildRuntimeSteps(program: Program, distance: number): RuntimeStep[] {
  const near = program.operator === "LT" ? distance < program.threshold : distance > program.threshold;
  return [
    { blockId: program.start, label: "程序出发！" },
    { blockId: program.repeat, label: "开始新一轮观察。" },
    { blockId: program.compare, label: `测到距离 ${distance} 厘米。` },
    { blockId: program.ifElse, label: near ? "条件成立，走“那么”路线。" : "条件不成立，走“否则”路线。" },
    near ? { blockId: program.setLed, label: `有人靠近，小夜灯亮起 ${program.brightness}%！`, action: "on" } : { blockId: program.off, label: "距离较远，小夜灯保持关闭。", action: "off" },
    { blockId: program.wait, label: `等待 ${program.waitSeconds} 秒，再观察一次。` },
  ];
}
