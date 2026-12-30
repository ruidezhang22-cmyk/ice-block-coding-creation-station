import * as Blockly from "blockly";
import { courses, type CourseId } from "../../data/courses.ts";
import { defineIceBlocks } from "./blocks.ts";
import { compileProgram, signature } from "./compiler.ts";
import { findCounterexample } from "./runtime.ts";

// Recompile stored blocks under today's rules before accepting a course result.
export function inspectProgram(id: CourseId, workspace: Record<string, unknown>) {
  defineIceBlocks(Blockly);
  const ws = new Blockly.Workspace();
  try {
    Blockly.serialization.workspaces.load(workspace, ws);
    const { program } = compileProgram(ws, courses[id]);
    return {
      signature: signature(program),
      correct: !!program && findCounterexample(program, courses[id]) === null,
    };
  } finally {
    ws.dispose();
  }
}
