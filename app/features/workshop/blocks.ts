import type { BlocklyApi, BlocklyWorkspace } from "./types";

export function defineIceBlocks(Blockly: BlocklyApi) {
  if (Blockly.Blocks.ice_start) return;
  Blockly.defineBlocksWithJsonArray([
    { type: "ice_start", message0: "🚩 当程序开始", nextStatement: null, style: "event_blocks", hat: "cap", tooltip: "程序从这里出发" },
    { type: "ice_repeat", message0: "一直重复", message1: "执行 %1", args1: [{ type: "input_statement", name: "DO" }], previousStatement: null, nextStatement: null, style: "loop_blocks", tooltip: "反复执行里面的积木" },
    { type: "ice_if_else", message0: "如果 %1", args0: [{ type: "input_value", name: "BOOL", check: "Boolean" }], message1: "那么 %1", args1: [{ type: "input_statement", name: "DO" }], message2: "否则 %1", args2: [{ type: "input_statement", name: "ELSE" }], previousStatement: null, nextStatement: null, style: "logic_blocks", tooltip: "根据条件选择一条路" },
    { type: "ice_compare_distance", message0: "距离 %1 %2 厘米", args0: [{ type: "field_dropdown", name: "OP", options: [["小于", "LT"], ["大于", "GT"]] }, { type: "field_number", name: "DIST", value: 30, min: 1, max: 100, precision: 1 }], output: "Boolean", style: "sensor_blocks", tooltip: "读取距离传感器" },
    { type: "ice_set_led", message0: "点亮小夜灯 亮度 %1 %% 颜色 %2", args0: [{ type: "field_number", name: "BRIGHTNESS", value: 80, min: 1, max: 100, precision: 1 }, { type: "field_dropdown", name: "COLOR", options: [["月光黄", "#FFE15A"], ["冰晶蓝", "#56D6F2"], ["森林绿", "#6BD47C"]] }], previousStatement: null, nextStatement: null, style: "output_blocks", tooltip: "设置灯光" },
    { type: "ice_led_off", message0: "关闭小夜灯", previousStatement: null, nextStatement: null, style: "output_blocks", tooltip: "让灯熄灭" },
    { type: "ice_wait", message0: "等待 %1 秒", args0: [{ type: "field_number", name: "SECONDS", value: 1, min: 0.1, max: 10, precision: 0.1 }], previousStatement: null, nextStatement: null, style: "time_blocks", tooltip: "等待一小会儿" },
  ]);
}

export function makeStarter(workspace: BlocklyWorkspace) {
  const make = (type: string) => {
    const block = workspace.newBlock(type);
    block.initSvg();
    return block;
  };
  const start = make("ice_start");
  const repeat = make("ice_repeat");
  const decide = make("ice_if_else");
  const compare = make("ice_compare_distance");
  const light = make("ice_set_led");
  const off = make("ice_led_off");
  const wait = make("ice_wait");
  start.nextConnection?.connect(repeat.previousConnection!);
  repeat.getInput("DO")?.connection?.connect(decide.previousConnection!);
  decide.getInput("BOOL")?.connection?.connect(compare.outputConnection!);
  decide.getInput("DO")?.connection?.connect(light.previousConnection!);
  decide.getInput("ELSE")?.connection?.connect(off.previousConnection!);
  decide.nextConnection?.connect(wait.previousConnection!);
  [start, repeat, decide, compare, light, off, wait].forEach((block) => block.render());
  start.moveBy(72, 46);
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

export const WORKSHOP_TOOLBOX = { kind: "categoryToolbox", contents: [
  { kind: "category", name: "开始", colour: "#FFB63F", contents: [{ kind: "block", type: "ice_start" }] },
  { kind: "category", name: "控制", colour: "#67C96B", contents: [{ kind: "block", type: "ice_repeat" }, { kind: "block", type: "ice_if_else" }, { kind: "block", type: "ice_wait" }] },
  { kind: "category", name: "传感", colour: "#38BBD8", contents: [{ kind: "block", type: "ice_compare_distance" }] },
  { kind: "category", name: "灯光", colour: "#FF7C70", contents: [{ kind: "block", type: "ice_set_led" }, { kind: "block", type: "ice_led_off" }] },
] };
