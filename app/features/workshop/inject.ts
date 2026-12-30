import { MAX_IMPORT_BLOCKS } from "../creative/projects.ts";
import * as zhHans from "blockly/msg/zh-hans";
import type { Course } from "../../data/courses.ts";
import { createWorkshopTheme, createWorkshopToolbox, defineIceBlocks } from "./blocks.ts";
import type { BlocklyApi } from "./types";

const ZH_HANS = zhHans as unknown as Record<string, string>;

/**
 * Blockly's built-in messages (including the mobile "Change value" prompt)
 * default to English. Apply the bundled Simplified Chinese locale before the
 * workspace is injected so both the course workshop and creative studio share
 * the same Chinese UI.
 */
export function applyWorkshopLocale(Blockly: BlocklyApi) {
  if (Blockly.Msg?.CHANGE_VALUE_TITLE !== ZH_HANS.CHANGE_VALUE_TITLE) {
    Blockly.setLocale(ZH_HANS);
  }
}

export function resolveStartScale(hostWidth: number, requested?: number): number {
  if (typeof requested === "number" && Number.isFinite(requested)) return requested;
  if (hostWidth > 0 && hostWidth < 430) return 0.6;
  if (hostWidth > 0 && hostWidth < 620) return 0.7;
  return 0.82;
}

export function createWorkshopOptions(Blockly: BlocklyApi, course: Course, startScale = 0.82) {
  return {
    theme: createWorkshopTheme(Blockly),
    renderer: "zelos",
    sounds: false,
    maxBlocks: MAX_IMPORT_BLOCKS,
    media: "/blockly/",
    modalInputs: true,
    toolbox: createWorkshopToolbox(course),
    grid: { spacing: 26, length: 3, colour: "#BED8D2", snap: true },
    zoom: { controls: true, wheel: true, pinch: true, startScale, maxScale: 1.5, minScale: 0.45, scaleSpeed: 1.1 },
    move: { scrollbars: true, drag: true, wheel: true },
    trashcan: true,
  };
}

export function injectWorkspace(Blockly: BlocklyApi, host: HTMLDivElement, course: Course, startScale?: number) {
  applyWorkshopLocale(Blockly);
  defineIceBlocks(Blockly);
  const hostWidth = host.clientWidth || (typeof window !== "undefined" ? window.innerWidth : 0);
  return Blockly.inject(host, createWorkshopOptions(Blockly, course, resolveStartScale(hostWidth, startScale)));
}
