import type { Course } from "../../data/courses.ts";
import { profileForCourse, resolveCourse } from "./blocks.ts";
import type { BlocklyBlock, BlocklyWorkspaceBase, Program } from "./types";

export type CompileResult = {
  program: Program | null;
  errors: string[];
  errorBlockId: string | null;
};

const ALL_BLOCK_TYPES = new Set([
  "ice_start",
  "ice_repeat",
  "ice_compare_distance",
  "ice_compare_time",
  "ice_compare_temp",
  "ice_if_else",
  "ice_set_led",
  "ice_led_off",
  "ice_ring_bell",
  "ice_bell_off",
  "ice_fan_high",
  "ice_fan_low",
  "ice_wait",
]);

export function compileProgram(workspace: BlocklyWorkspaceBase, course?: Course): CompileResult {
  const active = resolveCourse(course);
  const profile = profileForCourse(active);
  const errors: string[] = [];
  let errorBlockId: string | null = null;
  const fail = (message: string, block?: BlocklyBlock | null) => {
    errors.push(message);
    if (!errorBlockId && block) errorBlockId = block.id;
  };
  const byType = (type: string) => workspace.getBlocksByType(type, false);
  const one = (type: string) => byType(type)[0];

  const disabled = workspace
    .getAllBlocks(false)
    .find((block: BlocklyBlock) => ALL_BLOCK_TYPES.has(block.type) && !block.isEnabled());
  if (disabled) {
    fail("工作区里有被禁用的积木，请先重新启用或删掉它，再运行程序。", disabled);
    return { program: null, errors, errorBlockId };
  }

  const starts = byType("ice_start");
  const repeatFound = one("ice_repeat");
  const compareFound = one(profile.compareType);
  const ifElseFound = one("ice_if_else");
  const onFound = one(profile.onType);
  const offFound = one(profile.offType);
  const waitFound = one("ice_wait");

  if (starts.length === 0) fail("需要一块“当程序开始”积木。");
  else if (starts.length > 1) fail("只能保留一块“当程序开始”积木。", starts[1]);
  if (!repeatFound) fail(`把判断放进“一直重复”，${profile.subject}才能持续观察。`);
  if (!ifElseFound || !compareFound) fail(`需要用“如果”和“${profile.sensor}”积木做判断。`, ifElseFound ?? compareFound);
  if (!onFound || !offFound) fail(`“那么”和“否则”里都要有${profile.actionNoun}。`, ifElseFound ?? onFound ?? offFound);
  if (!waitFound) fail("加一块“等待”，让传感器喘口气。");
  if (errors.length) return { program: null, errors, errorBlockId };

  const start = starts[0]!;
  const visited = new Set<string>([start.id]);

  const repeat = start.nextConnection?.targetBlock() ?? null;
  if (!repeat || repeat.type !== "ice_repeat") {
    if (repeat) fail("“当程序开始”后面要接“一直重复”积木。", repeat);
    else fail("“一直重复”还没有接到“当程序开始”后面。", repeatFound);
    return { program: null, errors, errorBlockId };
  }
  visited.add(repeat.id);

  const afterRepeat = repeat.nextConnection?.targetBlock() ?? null;
  if (afterRepeat) {
    fail("“一直重复”自己会反复执行，后面不能再接别的积木。", afterRepeat);
    return { program: null, errors, errorBlockId };
  }

  const insideRepeat = repeat.getInputTargetBlock("DO");
  if (!insideRepeat || insideRepeat.type !== "ice_if_else") {
    if (insideRepeat?.type === "ice_wait") fail("“一直重复”里要先放“如果……否则……”判断，再放“等待”。", insideRepeat);
    else if (insideRepeat) fail("“一直重复”里只支持“如果……否则……”判断积木。", insideRepeat);
    else fail("把“如果……否则……”判断放进“一直重复”里面。", repeat);
    return { program: null, errors, errorBlockId };
  }
  const ifElse = insideRepeat;
  visited.add(ifElse.id);

  const afterIf = ifElse.nextConnection?.targetBlock() ?? null;
  if (!afterIf || afterIf.type !== "ice_wait") {
    if (afterIf) fail("“如果……否则……”后面要接“等待”积木。", afterIf);
    else fail("在判断后面加一块“等待”，让传感器喘口气。", waitFound ?? ifElse);
    return { program: null, errors, errorBlockId };
  }
  const wait = afterIf;
  visited.add(wait.id);

  const afterWait = wait.nextConnection?.targetBlock() ?? null;
  if (afterWait) {
    fail("“等待”后面不能再接别的积木。", afterWait);
    return { program: null, errors, errorBlockId };
  }

  const compare = ifElse.getInputTargetBlock("BOOL");
  if (!compare || compare.type !== profile.compareType) {
    if (compare) fail(`“如果”的条件口只能接“${profile.sensorPhrase}”积木。`, compare);
    else fail(`把“${profile.sensorPhrase}”接到“如果”的条件口上。`, compareFound);
    return { program: null, errors, errorBlockId };
  }
  visited.add(compare.id);

  type BranchResult = { action: "on" | "off"; block: BlocklyBlock };

  const branch = (name: "那么" | "否则", block: BlocklyBlock | null): BranchResult | null => {
    if (!block) {
      fail(`“${name}”里要放一块${profile.actionNoun}积木。`, ifElse);
      return null;
    }
    if (block.type !== profile.onType && block.type !== profile.offType) {
      fail(`“${name}”里只能放“${profile.onLabel}”或“${profile.offLabel}”积木。`, block);
      return null;
    }
    const extra = block.nextConnection?.targetBlock() ?? null;
    if (extra) {
      fail(`“${name}”里只能放一块${profile.actionNoun}，不能继续往上接。`, extra);
      return null;
    }
    visited.add(block.id);
    return { action: block.type === profile.onType ? "on" : "off", block };
  };
  const thenBlock = ifElse.getInputTargetBlock("DO");
  const elseBlock = ifElse.getInputTargetBlock("ELSE");
  const thenResult = branch("那么", thenBlock);
  const elseResult = branch("否则", elseBlock);
  if (thenResult && elseResult && thenResult.action === elseResult.action) {
    fail(profile.sameBranchText, elseBlock);
  }
  if (errors.length || !thenResult || !elseResult) return { program: null, errors, errorBlockId };

  const stray = workspace.getAllBlocks(false).find((block: BlocklyBlock) => ALL_BLOCK_TYPES.has(block.type) && !visited.has(block.id));
  if (stray) {
    fail("工作区里还有没接进主程序的积木，请接好或删掉。", stray);
    return { program: null, errors, errorBlockId };
  }

  const onBlock = thenResult.action === "on" ? thenResult.block : elseResult.block;
  const offBlock = thenResult.action === "off" ? thenResult.block : elseResult.block;
  const brightnessField = onBlock.getField("BRIGHTNESS");
  const colorField = onBlock.getField("COLOR");

  return { errors: [], errorBlockId: null, program: {
    start: start.id, repeat: repeat.id, compare: compare.id, ifElse: ifElse.id,
    setLed: onBlock.id, off: offBlock.id, wait: wait.id,
    operator: compare.getFieldValue("OP") as "LT" | "GT", threshold: Number(compare.getFieldValue(profile.compareField)),
    brightness: brightnessField ? Number(onBlock.getFieldValue("BRIGHTNESS")) : 80,
    color: colorField ? String(onBlock.getFieldValue("COLOR")) : "#FFE15A",
    waitSeconds: Number(wait.getFieldValue("SECONDS")), thenAction: thenResult.action,
  } };
}

export function compileNightlight(workspace: BlocklyWorkspaceBase, course?: Course): CompileResult {
  return compileProgram(workspace, course);
}

export function signature(program: Program | null) {
  if (!program) return null;
  const { operator, threshold, thenAction, brightness, color, waitSeconds } = program;
  return JSON.stringify([operator, threshold, thenAction, brightness, color, waitSeconds]);
}
