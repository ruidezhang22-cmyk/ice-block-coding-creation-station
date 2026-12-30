import { taskFor } from "./task-catalog.ts";

export type CourseId = "nightlight" | "alarm" | "fan";
export type Course = {
  id: CourseId;
  asset: "nightlight" | "sunriseAlarm" | "windmill";
  title: string;
  scene: string;
  skill: string;
  badge: string;
  stars: number;
  xp: number;
  input: string;
  unit: string;
  output: string;
  on: string;
  off: string;
  min: number;
  max: number;
  operator: "LT" | "GT";
  threshold: number;
  starter: number;
  initial: number;
  presets: [number, number];
  goal: string;
  challenge: string;
  clues: Record<string, [string, string]>;
  choices: [string, string, string];
  answer: number;
  reflection: string;
};

export const courses: Record<CourseId, Course> = {
  nightlight: {
    id: "nightlight", asset: "nightlight", title: taskFor("nightlight").title,
    scene: taskFor("nightlight").sceneImage, skill: "条件 · 传感", badge: "智慧生活徽章", stars: 3, xp: 12,
    input: "距离", unit: "厘米", output: "灯光", on: "亮灯", off: "关灯",
    min: 5, max: 100, operator: "LT", threshold: 30, starter: 20, initial: 25, presets: [15, 55],
    goal: "距离小于 30 厘米时亮灯，否则关灯。", challenge: "反着亮的灯",
    clues: {
      sky: ["天色变暗了", "现在是夜晚，路面看不清。"],
      visitor: ["有人正在靠近", "来的人离小夜灯越来越近。"],
      lamp: ["小夜灯还没亮", "它需要知道什么时候该行动。"],
    },
    choices: ["让灯整晚一直亮着", "有人靠近时，自动亮起来", "把灯换成更多颜色"], answer: 1,
    reflection: "距离是输入，判断决定灯光",
  },
  alarm: {
    id: "alarm", asset: "sunriseAlarm", title: taskFor("sunriseAlarm").title,
    scene: taskFor("sunriseAlarm").cardImage, skill: "循环 · 时间", badge: "守时小达人徽章", stars: 3, xp: 12,
    input: "已过时间", unit: "分钟", output: "闹钟", on: "响铃", off: "静音",
    min: 0, max: 60, operator: "GT", threshold: 29, starter: 19, initial: 25, presets: [30, 29],
    goal: "从早上 6 点开始计时，满 30 分钟就持续响铃，之前保持静音。", challenge: "提前响的闹钟",
    clues: {
      sky: ["太阳升起了", "早上 6 点，计时器从 0 分钟开始走。"],
      visitor: ["小镇还在睡觉", "大家想睡到 6 点半。"],
      lamp: ["闹钟在等指令", "每过一分钟，都要重新看看是否该响铃。"],
    },
    choices: ["太阳一出来就响铃", "只在开始时看一次时间", "不断看时间，到 6 点半再响铃"], answer: 2,
    reflection: "循环读取已过分钟数，满半小时才响铃",
  },
  fan: {
    id: "fan", asset: "windmill", title: taskFor("windmill").title,
    scene: taskFor("windmill").cardImage, skill: "循环 · 电机", badge: "机械之心徽章", stars: 2, xp: 8,
    input: "温度", unit: "℃", output: "电机", on: "高速转动", off: "低速转动",
    min: 0, max: 40, operator: "GT", threshold: 25, starter: 30, initial: 28, presets: [26, 25],
    goal: "温度大于 25 ℃ 时高速转动，其他时候低速转动。", challenge: "越热转得越慢",
    clues: {
      sky: ["阳光越来越强", "午后气温升到了 28 ℃。"],
      visitor: ["小镇需要凉风", "超过 25 ℃，大家就需要更大的风。"],
      lamp: ["电机有两档", "天气凉快时，低速转动就够了。"],
    },
    choices: ["气温升高时自动加快转速", "一直用最高速度", "天越热转得越慢"], answer: 0,
    reflection: "用温度和设定值比较，控制电机快慢",
  },
};

export function coursePath(page: "lesson" | "workshop", id: CourseId) {
  return id === "nightlight" ? `/${page}` : `/${page}?course=${id}`;
}

export function courseFromSearch(search: string) {
  const id = new URLSearchParams(search).get("course");
  return courses[id === "alarm" || id === "fan" ? id : "nightlight"];
}
