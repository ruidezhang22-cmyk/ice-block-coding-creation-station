import type { Course } from "../../data/courses.ts";
import { actionAt, boundaryInputs, targetActionFor } from "./runtime.ts";
import type { Program } from "./types.ts";

export type ObservationCaseKind = "preset" | "boundary";

export type ObservationCase = {
  value: number;
  kinds: ObservationCaseKind[];
  expected: "on" | "off";
  actual: "on" | "off" | null;
  passed: boolean | null;
};

/**
 * Presets and threshold boundaries for the active course. The result is only a
 * preview of the compiled program; loading a case never writes journey scores.
 */
export function observationCases(course: Course, program: Program | null): ObservationCase[] {
  const values = new Map<number, ObservationCaseKind[]>();
  const add = (value: number, kind: ObservationCaseKind) => {
    if (!Number.isFinite(value) || value < course.min || value > course.max) return;
    const kinds = values.get(value) ?? [];
    if (!kinds.includes(kind)) kinds.push(kind);
    values.set(value, kinds);
  };
  for (const value of course.presets) add(value, "preset");
  for (const value of boundaryInputs(course)) add(value, "boundary");
  return [...values.entries()]
    .sort(([a], [b]) => a - b)
    .map(([value, kinds]) => {
      const expected = targetActionFor(value, course);
      const actual = program ? actionAt(program, value) : null;
      return {
        value,
        kinds,
        expected,
        actual,
        passed: actual === null ? null : actual === expected,
      };
    });
}

export function formatCountdown(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms)) return "—";
  const tenths = Math.ceil(Math.max(0, ms) / 100);
  return `${(tenths / 10).toFixed(1)} 秒`;
}

export function observationGuide(course: Course, value: number): string {
  return `已载入 ${value} ${course.unit}：点“运行”或“›|”观察这一轮。`;
}
