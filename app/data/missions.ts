import { courses, coursePath, type CourseId } from "./courses";

export type Mission = {
  course?: CourseId;
  id: string;
  title: string;
  camp: string;
  campClass: string;
  icon: string;
  status: "done" | "ready" | "locked";
  stars: number;
  skills: string[];
  duration: string;
  reward: string;
  prompt: string;
  route: string | null;
};

export const missions: Record<string, Mission> = {
  light: { id: "light", title: "点亮彩色小灯", camp: "星光起步营", campClass: "camp-yellow", icon: "💡", status: "locked", stars: 1, skills: ["顺序", "输出"], duration: "20 分钟", reward: "星辰碎片 × 2", prompt: "让三盏小灯按照你的节奏依次亮起来。", route: null },
  candy: { id: "candy", title: "糖果店计算器", camp: "星光起步营", campClass: "camp-yellow", icon: "🍬", status: "locked", stars: 2, skills: ["输入", "数值"], duration: "25 分钟", reward: "数字魔法徽章", prompt: "帮糖果店老板算出每位客人的糖果总数。", route: null },
  alarm: { id: "alarm", course: "alarm", title: courses.alarm.title, camp: "智能生活营", campClass: "camp-blue", icon: "⏰", status: "ready", stars: 3, skills: ["循环", "时间"], duration: "30 分钟", reward: "星辰碎片 × 3", prompt: "清晨到了，怎样让闹钟准时唤醒沉睡的小镇？", route: coursePath("lesson", "alarm") },
  fan: { id: "fan", course: "fan", title: courses.fan.title, camp: "智能生活营", campClass: "camp-blue", icon: "🌀", status: "ready", stars: 2, skills: ["循环", "电机"], duration: "25 分钟", reward: "机械之心徽章", prompt: "让齿轮风车平稳旋转，为小镇送去清凉的风。", route: coursePath("lesson", "fan") },
  night: { id: "night", course: "nightlight", title: courses.nightlight.title, camp: "智能生活营", campClass: "camp-blue", icon: "🌙", status: "ready", stars: 3, skills: ["条件", "传感"], duration: "35 分钟", reward: "智慧生活徽章", prompt: "天黑了，怎样让小夜灯自动亮起来？", route: coursePath("lesson", "nightlight") },
  garden: { id: "garden", title: "智慧菜园", camp: "山野小创客营", campClass: "camp-green", icon: "🌱", status: "locked", stars: 3, skills: ["分解", "参数"], duration: "35 分钟", reward: "山野观察家徽章", prompt: "观察泥土的变化，设计一个会提醒浇水的小帮手。", route: null },
  bridge: { id: "bridge", title: "山路安全灯", camp: "山野小创客营", campClass: "camp-green", icon: "🌉", status: "locked", stars: 4, skills: ["随机", "调试"], duration: "40 分钟", reward: "勇气徽章", prompt: "为雾气中的山路设计一盏可靠的安全灯。", route: null },
  classify: { id: "classify", title: "云端分类师", camp: "AI 未来营", campClass: "camp-purple", icon: "🔮", status: "locked", stars: 4, skills: ["数据", "AI 原理"], duration: "40 分钟", reward: "未来之眼徽章", prompt: "教会水晶塔分辨不同形状，认识 AI 如何学习。", route: null },
};

// Percentages on the illustrated map. Trails follow the same anchors as the pins.
export const nodePositions = [
  ["light", 16, 51], ["candy", 27, 59], ["alarm", 38, 67], ["fan", 47, 73],
  ["night", 56, 62], ["garden", 54, 39], ["bridge", 65, 29], ["classify", 81, 32],
] as const;
