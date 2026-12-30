import type { Course } from "../../data/courses.ts";
import { profileForCourse } from "../workshop/blocks.ts";
import type { BlocklyBlock, BlocklyWorkspaceBase } from "../workshop/types";

export type CreativeStep = {
  blockId: string;
  label: string;
  delayMs?: number;
  action?: "on" | "off";
  brightness?: number;
  color?: string;
};

export type CreativeCondition = {
  blockId: string;
  operator: "LT" | "GT";
  threshold: number;
};

export type CreativeActionNode = {
  kind: "action";
  blockId: string;
  action: "on" | "off";
  brightness?: number;
  color?: string;
};

export type CreativeWaitNode = {
  kind: "wait";
  blockId: string;
  seconds: number;
};

export type CreativeIfNode = {
  kind: "if";
  blockId: string;
  condition: CreativeCondition;
  thenBody: CreativeNode[];
  elseBody: CreativeNode[];
};

export type CreativeRepeatNode = {
  kind: "repeat";
  blockId: string;
  body: CreativeNode[];
};

export type CreativeNode = CreativeActionNode | CreativeWaitNode | CreativeIfNode | CreativeRepeatNode;

export type CreativeProgram = {
  start: string;
  course: Course;
  body: CreativeNode[];
};

export type CreativeCompileResult = {
  program: CreativeProgram | null;
  error: string;
  errorId: string | null;
};

const CONTROL_TYPES = new Set(["ice_start", "ice_repeat", "ice_if_else", "ice_wait"]);
const COMPARE_TYPES = new Set(["ice_compare_distance", "ice_compare_time", "ice_compare_temp"]);
const OUTPUT_TYPES = new Set([
  "ice_set_led",
  "ice_led_off",
  "ice_ring_bell",
  "ice_bell_off",
  "ice_fan_high",
  "ice_fan_low",
]);
const ALL_BLOCK_TYPES = new Set([...CONTROL_TYPES, ...COMPARE_TYPES, ...OUTPUT_TYPES]);

type CompileFailure = {
  program: null;
  error: string;
  errorId: string | null;
};

function neverReturns(node: CreativeNode | undefined): boolean {
  if (node?.kind === "repeat") return true;
  return node?.kind === "if" && neverReturns(node.thenBody.at(-1)) && neverReturns(node.elseBody.at(-1));
}

function isActive(block: BlocklyBlock): boolean {
  return block.isEnabled() && !block.getInheritedDisabled();
}

function nextStatement(block: BlocklyBlock): BlocklyBlock | null {
  return block.nextConnection?.targetBlock() ?? null;
}

export function compileCreative(workspace: BlocklyWorkspaceBase, course: Course): CreativeCompileResult {
  const profile = profileForCourse(course);
  const fail = (message: string, block: BlocklyBlock | null): CompileFailure => ({
    program: null,
    error: message,
    errorId: block ? block.id : null,
  });

  const allowedOutputTypes = new Set([profile.onType, profile.offType]);
  for (const block of workspace.getAllBlocks(false)) {
    if (!ALL_BLOCK_TYPES.has(block.type) || !isActive(block)) continue;
    if (COMPARE_TYPES.has(block.type) && block.type !== profile.compareType) {
      return fail(`当前是${profile.device}，只能用“${profile.sensorPhrase}”积木做判断。`, block);
    }
    if (OUTPUT_TYPES.has(block.type) && !allowedOutputTypes.has(block.type)) {
      return fail(`这块积木不是${profile.device}用的，请换成“${profile.onLabel}”或“${profile.offLabel}”积木。`, block);
    }
  }

  const allStarts = workspace.getBlocksByType("ice_start", false);
  const starts = allStarts.filter(isActive);
  if (starts.length === 0) {
    const disabledStart = allStarts.find((block) => !block.isEnabled()) ?? null;
    if (disabledStart) return fail("“当程序开始”被禁用了，请重新启用它。", disabledStart);
    return fail("需要一块“当程序开始”积木。", null);
  }
  if (starts.length > 1) return fail("只能保留一块“当程序开始”积木。", starts[1]!);
  const start = starts[0]!;
  const first = nextStatement(start);
  if (!first) return fail("“当程序开始”后面还没有积木，先把动作或循环接上去。", start);

  let failure: CompileFailure | null = null;
  const visited = new Set<string>([start.id]);
  const failAt = (message: string, block: BlocklyBlock) => {
    if (!failure) failure = { program: null, error: message, errorId: block.id };
  };

  function compileChain(head: BlocklyBlock | null): CreativeNode[] {
    const nodes: CreativeNode[] = [];
    let current = head;
    while (current && !failure) {
      if (!current.isEnabled()) {
        visited.add(current.id);
        current = nextStatement(current);
        continue;
      }
      if (visited.has(current.id)) {
        failAt("同一块积木不能重复接进程序里。", current);
        break;
      }
      const node = compileStatement(current);
      if (!node || failure) break;
      nodes.push(node);
      if (neverReturns(node)) {
        let after = nextStatement(current);
        while (after && !after.isEnabled()) {
          visited.add(after.id);
          after = nextStatement(after);
        }
        if (after) failAt("程序会停留在“一直重复”里，后面的积木永远轮不到。", after);
        break;
      }
      current = nextStatement(current);
    }
    return nodes;
  }

  function compileStatement(block: BlocklyBlock): CreativeNode | null {
    if (block.type === profile.onType || block.type === profile.offType) {
      visited.add(block.id);
      if (block.type === profile.onType) {
        const node: CreativeActionNode = { kind: "action", blockId: block.id, action: "on" };
        if (block.getField("BRIGHTNESS")) node.brightness = Number(block.getFieldValue("BRIGHTNESS"));
        if (block.getField("COLOR")) node.color = String(block.getFieldValue("COLOR"));
        return node;
      }
      return { kind: "action", blockId: block.id, action: "off" };
    }

    if (block.type === "ice_wait") {
      visited.add(block.id);
      const seconds = Number(block.getFieldValue("SECONDS"));
      if (!Number.isFinite(seconds) || seconds <= 0) {
        failAt("“等待”的秒数要大于 0。", block);
        return null;
      }
      return { kind: "wait", blockId: block.id, seconds };
    }

    if (block.type === "ice_if_else") {
      visited.add(block.id);
      const conditionBlock = block.getInputTargetBlock("BOOL");
      if (!conditionBlock) {
        failAt(`“如果”缺少条件，请把“${profile.sensorPhrase}”积木接上去。`, block);
        return null;
      }
      if (!isActive(conditionBlock)) {
        failAt(`“如果”的条件积木被禁用了，请重新启用“${profile.sensorPhrase}”积木。`, conditionBlock);
        return null;
      }
      if (conditionBlock.type !== profile.compareType) {
        failAt(`“如果”的条件口只能接“${profile.sensorPhrase}”积木。`, conditionBlock);
        return null;
      }
      if (visited.has(conditionBlock.id)) {
        failAt("同一块积木不能重复接进程序里。", conditionBlock);
        return null;
      }
      visited.add(conditionBlock.id);
      const operator = String(conditionBlock.getFieldValue("OP")) === "GT" ? "GT" : "LT";
      const threshold = Number(conditionBlock.getFieldValue(profile.compareField));
      if (!Number.isFinite(threshold)) {
        failAt(`“${profile.sensorPhrase}”里的数字不对，请重新填一个数。`, conditionBlock);
        return null;
      }
      const thenBody = compileChain(block.getInputTargetBlock("DO"));
      const elseBody = compileChain(block.getInputTargetBlock("ELSE"));
      if (failure) return null;
      return {
        kind: "if",
        blockId: block.id,
        condition: { blockId: conditionBlock.id, operator, threshold },
        thenBody,
        elseBody,
      };
    }

    if (block.type === "ice_repeat") {
      visited.add(block.id);
      const head = block.getInputTargetBlock("DO");
      if (!head) {
        failAt("“一直重复”里面还是空的，先放一些积木进去。", block);
        return null;
      }
      const body = compileChain(head);
      if (failure) return null;
      if (body.length === 0) {
        failAt("“一直重复”里面没有可以运行的积木，请启用或放一些积木进去。", block);
        return null;
      }
      return { kind: "repeat", blockId: block.id, body };
    }

    failAt("这块积木不能放在这里。", block);
    return null;
  }

  const body = compileChain(first);
  if (failure) return failure;
  if (body.length === 0) {
    return fail("“当程序开始”后面没有可以运行的积木，请启用或接上积木。", first);
  }

  const stray = workspace
    .getAllBlocks(false)
    .find((block) => ALL_BLOCK_TYPES.has(block.type) && !visited.has(block.id) && isActive(block)) ?? null;
  if (stray) return fail("工作区里还有没接进主程序的积木，请接好或删掉。", stray);

  return { program: { start: start.id, course, body }, error: "", errorId: null };
}

function conditionHolds(condition: CreativeCondition, value: number) {
  return condition.operator === "LT" ? value < condition.threshold : value > condition.threshold;
}

function* runRepeat(
  node: CreativeRepeatNode,
  program: CreativeProgram,
  readInput: () => number,
): Generator<CreativeStep> {
  for (;;) {
    yield { blockId: node.blockId, label: "开始新一轮循环。" };
    yield* runNodes(node.body, program, readInput);
  }
}

function* runNode(
  node: CreativeNode,
  program: CreativeProgram,
  readInput: () => number,
): Generator<CreativeStep> {
  const profile = profileForCourse(program.course);
  switch (node.kind) {
    case "action": {
      if (node.action === "on") {
        const step: CreativeStep = {
          blockId: node.blockId,
          label: profile.runtimeOn(node.brightness ?? 80),
          action: "on",
        };
        if (node.brightness !== undefined) step.brightness = node.brightness;
        if (node.color !== undefined) step.color = node.color;
        yield step;
      } else {
        yield { blockId: node.blockId, label: profile.runtimeOff, action: "off" };
      }
      return;
    }
    case "wait":
      yield { blockId: node.blockId, label: `等待 ${node.seconds} 秒。`, delayMs: Math.round(node.seconds * 1000) };
      return;
    case "if": {
      const value = readInput();
      const holds = conditionHolds(node.condition, value);
      yield {
        blockId: node.condition.blockId,
        label: `测到${profile.runtimeSensor} ${value} ${program.course.unit}。`,
      };
      yield {
        blockId: node.blockId,
        label: holds ? "条件成立，走“那么”路线。" : "条件不成立，走“否则”路线。",
      };
      yield* runNodes(holds ? node.thenBody : node.elseBody, program, readInput);
      return;
    }
    case "repeat":
      yield* runRepeat(node, program, readInput);
      return;
  }
}

function* runNodes(
  nodes: CreativeNode[],
  program: CreativeProgram,
  readInput: () => number,
): Generator<CreativeStep> {
  for (const node of nodes) {
    yield* runNode(node, program, readInput);
  }
}

export function* runCreative(program: CreativeProgram, readInput: () => number): Generator<CreativeStep> {
  yield { blockId: program.start, label: "程序出发！" };
  yield* runNodes(program.body, program, readInput);
}
