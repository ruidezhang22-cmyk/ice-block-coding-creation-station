import { courses } from "../../data/courses.ts";
import type { Course, CourseId } from "../../data/courses.ts";
import type { BlocklyApi, BlocklyWorkspace } from "./types";

export type CourseProfile = {
  compareType: string;
  compareField: string;
  onType: string;
  offType: string;
  outputCategory: string;
  sensor: string;
  sensorPhrase: string;
  runtimeSensor: string;
  unit: string;
  subject: string;
  device: string;
  actionNoun: string;
  onLabel: string;
  offLabel: string;
  onProse: string;
  offProse: string;
  onChoice: string;
  offChoice: string;
  onState: string;
  offState: string;
  onObserved: string;
  offObserved: string;
  expectOn: string;
  expectOff: string;
  nearMeaning: string;
  farMeaning: string;
  sensorGoal: string;
  predictOnWord: string;
  predictOffWord: string;
  targetOn: string;
  targetOff: string;
  initialMessage: string;
  checkLabel: string;
  standardMeaning: string;
  sameBranchText: string;
  runtimeOn: (brightness: number) => string;
  runtimeOff: string;
};

export const NIGHTLIGHT_COURSE: Course = courses.nightlight;

export const COURSE_PROFILES: Record<CourseId, CourseProfile> = {
  nightlight: {
    compareType: "ice_compare_distance",
    compareField: "DIST",
    onType: "ice_set_led",
    offType: "ice_led_off",
    outputCategory: "灯光",
    sensor: "距离",
    sensorPhrase: "距离……厘米",
    runtimeSensor: "距离",
    unit: "厘米",
    subject: "灯",
    device: "小夜灯",
    actionNoun: "灯光动作",
    onLabel: "点亮小夜灯",
    offLabel: "关闭小夜灯",
    onProse: "亮灯",
    offProse: "关灯",
    onChoice: "亮",
    offChoice: "关",
    onState: "亮了",
    offState: "关着",
    onObserved: "亮着",
    offObserved: "关着",
    expectOn: "应该亮",
    expectOff: "应该关",
    nearMeaning: "有人靠近",
    farMeaning: "人已经走远",
    sensorGoal: "有人靠近",
    predictOnWord: "亮",
    predictOffWord: "关",
    targetOn: "亮灯",
    targetOff: "关灯",
    initialMessage: "先猜猜灯会怎样，再运行看看。",
    checkLabel: "距离",
    standardMeaning: "表示有人靠近",
    sameBranchText: "“那么”和“否则”里要分别放“点亮”和“关闭”，灯才能有人时亮、没人时灭。",
    runtimeOn: (brightness) => `小夜灯亮起 ${brightness}%`,
    runtimeOff: "关闭小夜灯",
  },
  alarm: {
    compareType: "ice_compare_time",
    compareField: "MINUTES",
    onType: "ice_ring_bell",
    offType: "ice_bell_off",
    outputCategory: "闹钟",
    sensor: "时间",
    sensorPhrase: "清晨已过……分钟",
    runtimeSensor: "清晨已过",
    unit: "分钟",
    subject: "闹钟",
    device: "闹钟",
    actionNoun: "闹钟动作",
    onLabel: "闹钟响铃",
    offLabel: "闹钟静音",
    onProse: "响铃",
    offProse: "静音",
    onChoice: "响铃",
    offChoice: "静音",
    onState: "响了",
    offState: "没响",
    onObserved: "响了",
    offObserved: "没响",
    expectOn: "应该响铃",
    expectOff: "应该静音",
    nearMeaning: "时间到了",
    farMeaning: "时间还没到",
    sensorGoal: "时间到了",
    predictOnWord: "响",
    predictOffWord: "安静",
    targetOn: "响铃",
    targetOff: "静音",
    initialMessage: "先猜猜闹钟会怎样，再运行看看。",
    checkLabel: "时间",
    standardMeaning: "表示时间到了",
    sameBranchText: "“那么”和“否则”里要分别放“响铃”和“静音”，闹钟才能到点响铃、没到点静音。",
    runtimeOn: () => "闹钟响铃",
    runtimeOff: "闹钟静音",
  },
  fan: {
    compareType: "ice_compare_temp",
    compareField: "TEMP",
    onType: "ice_fan_high",
    offType: "ice_fan_low",
    outputCategory: "风车",
    sensor: "温度",
    sensorPhrase: "温度……℃",
    runtimeSensor: "温度",
    unit: "℃",
    subject: "风车",
    device: "风车",
    actionNoun: "风车动作",
    onLabel: "风车高速转动",
    offLabel: "风车低速转动",
    onProse: "高速转动",
    offProse: "低速转动",
    onChoice: "高速转动",
    offChoice: "低速转动",
    onState: "高速转着",
    offState: "低速转着",
    onObserved: "高速转着",
    offObserved: "低速转着",
    expectOn: "应该高速转动",
    expectOff: "应该低速转动",
    nearMeaning: "温度比较高",
    farMeaning: "温度比较低",
    sensorGoal: "温度高低",
    predictOnWord: "高速转",
    predictOffWord: "低速转",
    targetOn: "高速转动",
    targetOff: "低速转动",
    initialMessage: "先猜猜风车会怎样，再运行看看。",
    checkLabel: "温度",
    standardMeaning: "表示温度比较高",
    sameBranchText: "“那么”和“否则”里要分别放“高速转动”和“低速转动”，风车才能热时高速转、凉时低速转。",
    runtimeOn: () => "风车高速转动",
    runtimeOff: "风车低速转动",
  },
};

export function resolveCourse(course?: Course): Course {
  return course ?? NIGHTLIGHT_COURSE;
}

export function profileForCourse(course?: Course): CourseProfile {
  return COURSE_PROFILES[resolveCourse(course).id];
}

export function defineIceBlocks(Blockly: BlocklyApi) {
  if (Blockly.Blocks.ice_start) return;
  Blockly.defineBlocksWithJsonArray([
    { type: "ice_start", message0: "🚩 当程序开始", nextStatement: null, style: "event_blocks", hat: "cap", tooltip: "程序从这里出发" },
    { type: "ice_repeat", message0: "一直重复", message1: "执行 %1", args1: [{ type: "input_statement", name: "DO" }], previousStatement: null, nextStatement: null, style: "loop_blocks", tooltip: "反复执行里面的积木" },
    { type: "ice_if_else", message0: "如果 %1", args0: [{ type: "input_value", name: "BOOL", check: "Boolean" }], message1: "那么 %1", args1: [{ type: "input_statement", name: "DO" }], message2: "否则 %1", args2: [{ type: "input_statement", name: "ELSE" }], previousStatement: null, nextStatement: null, style: "logic_blocks", tooltip: "根据条件选择一条路" },
    { type: "ice_compare_distance", message0: "距离 %1 %2 厘米", args0: [{ type: "field_dropdown", name: "OP", options: [["小于", "LT"], ["大于", "GT"]] }, { type: "field_number", name: "DIST", value: 30, min: 1, max: 100, precision: 1 }], output: "Boolean", style: "sensor_blocks", tooltip: "读取距离传感器" },
    { type: "ice_compare_time", message0: "清晨已过 %1 %2 分钟", args0: [{ type: "field_dropdown", name: "OP", options: [["小于", "LT"], ["大于", "GT"]] }, { type: "field_number", name: "MINUTES", value: courses.alarm.threshold, min: courses.alarm.min, max: courses.alarm.max, precision: 1 }], output: "Boolean", style: "sensor_blocks", tooltip: "读取清晨已经过去的分钟数" },
    { type: "ice_compare_temp", message0: "温度 %1 %2 ℃", args0: [{ type: "field_dropdown", name: "OP", options: [["小于", "LT"], ["大于", "GT"]] }, { type: "field_number", name: "TEMP", value: courses.fan.threshold, min: courses.fan.min, max: courses.fan.max, precision: 1 }], output: "Boolean", style: "sensor_blocks", tooltip: "读取当前温度" },
    { type: "ice_set_led", message0: "点亮小夜灯 亮度 %1 %% 颜色 %2", args0: [{ type: "field_number", name: "BRIGHTNESS", value: 80, min: 1, max: 100, precision: 1 }, { type: "field_dropdown", name: "COLOR", options: [["月光黄", "#FFE15A"], ["冰晶蓝", "#56D6F2"], ["森林绿", "#6BD47C"]] }], previousStatement: null, nextStatement: null, style: "output_blocks", tooltip: "设置灯光" },
    { type: "ice_led_off", message0: "关闭小夜灯", previousStatement: null, nextStatement: null, style: "output_blocks", tooltip: "让灯熄灭" },
    { type: "ice_ring_bell", message0: "闹钟响铃", previousStatement: null, nextStatement: null, style: "output_blocks", tooltip: "让闹钟响起来" },
    { type: "ice_bell_off", message0: "闹钟静音", previousStatement: null, nextStatement: null, style: "output_blocks", tooltip: "让闹钟安静下来" },
    { type: "ice_fan_high", message0: "风车高速转动", previousStatement: null, nextStatement: null, style: "output_blocks", tooltip: "让风车转得快" },
    { type: "ice_fan_low", message0: "风车低速转动", previousStatement: null, nextStatement: null, style: "output_blocks", tooltip: "让风车转得慢" },
    { type: "ice_wait", message0: "等待 %1 秒", args0: [{ type: "field_number", name: "SECONDS", value: 1, min: 0.1, max: 10, precision: 0.1 }], previousStatement: null, nextStatement: null, style: "time_blocks", tooltip: "等待一小会儿" },
  ]);
}

export function makeStarter(workspace: BlocklyWorkspace, challenge = false, course?: Course) {
  const active = resolveCourse(course);
  const profile = profileForCourse(active);
  const make = (type: string) => {
    const block = workspace.newBlock(type);
    block.initSvg?.();
    return block;
  };
  const start = make("ice_start");
  const repeat = make("ice_repeat");
  const decide = make("ice_if_else");
  const compare = make(profile.compareType);
  const on = make(profile.onType);
  const off = make(profile.offType);
  const wait = make("ice_wait");
  compare.setFieldValue(active.operator, "OP");
  compare.setFieldValue(String(challenge ? active.threshold : active.starter), profile.compareField);
  start.nextConnection?.connect(repeat.previousConnection!);
  repeat.getInput("DO")?.connection?.connect(decide.previousConnection!);
  decide.getInput("BOOL")?.connection?.connect(compare.outputConnection!);
  decide.getInput("DO")?.connection?.connect((challenge ? off : on).previousConnection!);
  decide.getInput("ELSE")?.connection?.connect((challenge ? on : off).previousConnection!);
  decide.nextConnection?.connect(wait.previousConnection!);
  [start, repeat, decide, compare, on, off, wait].forEach((block) => {
    block.render?.();
  });
  if (workspace.rendered) start.moveBy(26, 30);
}

export function createWorkshopTheme(Blockly: BlocklyApi) {
  return Blockly.Theme.defineTheme("iceblock", {
    name: "iceblock",
    base: Blockly.Themes.Classic,
    blockStyles: {
      event_blocks: { colourPrimary: "#FFB63F", colourSecondary: "#E99819", colourTertiary: "#C97908" },
      loop_blocks: { colourPrimary: "#67C96B", colourSecondary: "#42A64A", colourTertiary: "#31863A" },
      logic_blocks: { colourPrimary: "#8A72E8", colourSecondary: "#6A51C9", colourTertiary: "#523DA6" },
      sensor_blocks: { colourPrimary: "#38BBD8", colourSecondary: "#1598B6", colourTertiary: "#087993" },
      output_blocks: { colourPrimary: "#FF7C70", colourSecondary: "#DF594E", colourTertiary: "#B83E36" },
      time_blocks: { colourPrimary: "#5C91E7", colourSecondary: "#3F70C3", colourTertiary: "#2C55A0" },
    },
    componentStyles: { workspaceBackgroundColour: "#F8FCF3", toolboxBackgroundColour: "#EAF7F5", toolboxForegroundColour: "#244A61", flyoutBackgroundColour: "#F7FBF4", flyoutForegroundColour: "#244A61", flyoutOpacity: 0.98, scrollbarColour: "#9ECACB", insertionMarkerColour: "#FFD74A", insertionMarkerOpacity: 0.45, cursorColour: "#F3B62D" },
    fontStyle: { family: "Arial Rounded MT Bold, PingFang SC, sans-serif", weight: "bold", size: 13 },
  });
}

export function createWorkshopToolbox(course?: Course) {
  const active = resolveCourse(course);
  const profile = profileForCourse(active);
  return { kind: "categoryToolbox", contents: [
    { kind: "category", name: "开始", colour: "#FFB63F", contents: [{ kind: "block", type: "ice_start" }] },
    { kind: "category", name: "控制", colour: "#67C96B", contents: [{ kind: "block", type: "ice_repeat" }, { kind: "block", type: "ice_if_else" }, { kind: "block", type: "ice_wait" }] },
    { kind: "category", name: "传感", colour: "#38BBD8", contents: [{ kind: "block", type: profile.compareType }] },
    { kind: "category", name: profile.outputCategory, colour: "#FF7C70", contents: [{ kind: "block", type: profile.onType }, { kind: "block", type: profile.offType }] },
  ] };
}

export const WORKSHOP_TOOLBOX = createWorkshopToolbox();
