import type { BlocklyBlock, BlocklyWorkspace, Program } from "./types";

export function compileNightlight(workspace: BlocklyWorkspace): { program: Program | null; errors: string[] } {
  const one = (type: string) => workspace.getBlocksByType(type, false)[0];
  const start = one("ice_start");
  const repeat = one("ice_repeat");
  const compare = one("ice_compare_distance");
  const ifElse = one("ice_if_else");
  const setLed = one("ice_set_led");
  const off = one("ice_led_off");
  const wait = one("ice_wait");
  const errors: string[] = [];
  if (!start) errors.push("需要一块“当程序开始”积木。 ");
  if (!repeat) errors.push("把判断放进“一直重复”，灯才能持续观察。 ");
  if (!ifElse || !compare) errors.push("需要用“如果”和“距离”积木做判断。 ");
  if (!setLed || !off) errors.push("“那么”和“否则”里都要有灯光动作。 ");
  if (!wait) errors.push("加一块“等待”，让传感器喘口气。 ");
  if (errors.length || !start || !repeat || !compare || !ifElse || !setLed || !off || !wait) return { program: null, errors };
  const connected = new Set(start.getDescendants(false).map((block: BlocklyBlock) => block.id));
  for (const block of [repeat, compare, ifElse, setLed, off, wait]) if (!connected.has(block.id)) errors.push(`“${block.toString()}”还没有接到主程序上。`);
  if (errors.length) return { program: null, errors };
  return { errors: [], program: {
    start: start.id, repeat: repeat.id, compare: compare.id, ifElse: ifElse.id, setLed: setLed.id, off: off.id, wait: wait.id,
    operator: compare.getFieldValue("OP") as "LT" | "GT", threshold: Number(compare.getFieldValue("DIST")), brightness: Number(setLed.getFieldValue("BRIGHTNESS")), color: String(setLed.getFieldValue("COLOR")), waitSeconds: Number(wait.getFieldValue("SECONDS")),
  } };
}
