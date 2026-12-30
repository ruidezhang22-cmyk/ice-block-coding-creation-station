import assert from "node:assert/strict";
import test from "node:test";
import { workspaceKey } from "../app/features/journey/journey-state.ts";
import {
  clearProjects, courseDraft, createProject, deleteProject, listProjects, readProject, saveProject,
} from "../app/features/creative/projects.ts";

function storage() {
  const data = new Map();
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: {
    get length() { return data.size; },
    key: index => [...data.keys()][index],
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
    removeItem: key => data.delete(key),
  } });
  return data;
}

test("a stale canvas cannot overwrite a renamed project or revive a deletion", () => {
  storage();
  const first = createProject("alarm", "闹钟", {});
  const renamed = saveProject(first, { title: "日出提醒" });
  assert.throws(() => saveProject(first, { workspace: { changed: true } }));
  assert.throws(() => deleteProject(first));
  assert.equal(readProject(first.id).title, "日出提醒");
  deleteProject(renamed);
  assert.throws(() => saveProject(renamed, { edited: true }));
  assert.deepEqual(listProjects(), []);
});

test("editing and clearing a remix leaves its course and the other copy intact", () => {
  const data = storage();
  const key = workspaceKey("nightlight");
  const original = JSON.stringify({ workspace: { blocks: { blocks: [{ type: "ice_start" }] } } });
  data.set(key, original);
  const first = createProject("nightlight", "走廊灯", courseDraft("nightlight"));
  const copy = createProject("nightlight", "副本", first.workspace);
  saveProject(first, { workspace: {}, edited: true });
  assert.deepEqual(readProject(copy.id).workspace, courseDraft("nightlight"));
  assert.equal(listProjects().length, 2);
  clearProjects();
  assert.equal(data.get(key), original);
  assert.equal(data.size, 1);
});

import * as Blockly from "blockly";
import { defineIceBlocks } from "../app/features/workshop/blocks.ts";
import { BLOCK_CATALOG } from "../app/features/creative/block-catalog.ts";
import {
  importProject, MAX_HISTORY, MAX_IMPORT_BLOCKS, MAX_IMPORT_BYTES, MAX_IMPORT_DEPTH,
  readHistory, restoreProjectVersion, validateWorkspace,
} from "../app/features/creative/projects.ts";

defineIceBlocks(Blockly);

function nightlightWorkspace() {
  const ws = new Blockly.Workspace();
  try {
    const start = ws.newBlock("ice_start");
    const repeat = ws.newBlock("ice_repeat");
    start.nextConnection.connect(repeat.previousConnection);
    const decide = ws.newBlock("ice_if_else");
    repeat.getInput("DO").connection.connect(decide.previousConnection);
    const compare = ws.newBlock("ice_compare_distance");
    compare.setFieldValue("LT", "OP");
    compare.setFieldValue(30, "DIST");
    decide.getInput("BOOL").connection.connect(compare.outputConnection);
    const on = ws.newBlock("ice_set_led");
    on.setFieldValue(80, "BRIGHTNESS");
    on.setFieldValue("#FFE15A", "COLOR");
    decide.getInput("DO").connection.connect(on.previousConnection);
    const off = ws.newBlock("ice_led_off");
    decide.getInput("ELSE").connection.connect(off.previousConnection);
    return Blockly.serialization.workspaces.save(ws);
  } finally {
    ws.dispose();
  }
}

function exportText(workspace, overrides = {}) {
  return JSON.stringify({
    format: "iceblock", version: 1, id: "legacy-id", revision: 4, courseId: "nightlight",
    title: "走廊灯", description: "有人来就亮", createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-02T00:00:00.000Z", edited: true, workspace, ...overrides,
  });
}

test("importing an exported project creates a new validated project", () => {
  const data = storage();
  const workspace = nightlightWorkspace();
  const project = importProject(exportText(workspace));
  assert.notEqual(project.id, "legacy-id");
  assert.equal(project.revision, 1);
  assert.equal(project.courseId, "nightlight");
  assert.equal(project.title, "走廊灯");
  assert.equal(project.description, "有人来就亮");
  assert.equal(project.edited, true);
  assert.equal(JSON.stringify(project.workspace), JSON.stringify(workspace));
  assert.ok(data.has("iceblock:creative:v1:" + project.id));
  assert.ok(!data.has("iceblock:creative:v1:legacy-id"));
  assert.deepEqual(listProjects().map(item => item.id), [project.id]);

  const again = importProject(exportText(workspace));
  assert.notEqual(again.id, project.id);
  assert.equal(listProjects().length, 2);

  // Older exports without a version field (or optional description/edited) still import.
  const legacy = JSON.parse(exportText(workspace));
  delete legacy.version;
  delete legacy.description;
  delete legacy.edited;
  const old = importProject(JSON.stringify(legacy));
  assert.equal(old.title, "走廊灯");
  assert.equal(old.description, "");
  assert.equal(old.edited, true);
});

test("import rejects oversized, malformed and unsafe exports with clear errors", () => {
  storage();
  const workspace = nightlightWorkspace();
  assert.throws(() => importProject(exportText(workspace) + " ".repeat(MAX_IMPORT_BYTES)), /文件太大/);
  assert.throws(() => importProject("{"), /JSON/);
  assert.throws(() => importProject(JSON.stringify({ format: "other", version: 1 })), /不是冰块编程/);
  assert.throws(() => importProject(exportText(workspace, { version: 2 })), /版本/);
  assert.throws(() => importProject(exportText(workspace, { courseId: "toaster" })), /设备/);
  assert.throws(() => importProject(exportText(workspace, { title: "  " })), /名字/);
  assert.throws(() => importProject(exportText(workspace, { description: "x".repeat(241) })), /说明太长/);
  assert.throws(() => importProject(exportText(workspace, { edited: "yes" })), /格式不正确/);
  assert.throws(() => importProject(exportText({ blocks: { languageVersion: 0, blocks: [{ type: "ice_hack", id: "x" }] } })), /不认识的积木/);
  assert.throws(() => importProject(exportText({ blocks: { languageVersion: 0, blocks: [{ type: "ice_set_led", id: "x" }] } }, { courseId: "alarm" })), /不属于当前设备/);
  assert.throws(() => importProject(exportText({ blocks: { languageVersion: 0, blocks: [{ type: "ice_compare_temp", id: "x" }] } }, { courseId: "nightlight" })), /不属于当前设备/);
  assert.throws(() => importProject(exportText({ blocks: { languageVersion: 0, blocks: [{ type: "ice_wait", id: "x", fields: { SECONDS: 99 } }] } })), /字段/);
  assert.throws(() => importProject(exportText({ blocks: { languageVersion: 0, blocks: [{ type: "ice_compare_distance", id: "x", fields: { OP: "EQ", DIST: 30 } }] } })), /字段/);
  assert.throws(() => importProject(exportText({ blocks: { languageVersion: 0, blocks: [{ type: "ice_start", id: "x", evil: true }] } })), /不安全/);
  assert.throws(() => importProject(exportText({ blocks: { languageVersion: 0, blocks: [{ type: "ice_wait", id: "x" }, { type: "ice_wait", id: "x" }] } })), /重复/);
  assert.throws(() => importProject(exportText({ blocks: { languageVersion: 0, blocks: [{ type: "ice_if_else", id: "i", inputs: { BOOL: { block: { type: "ice_wait", id: "w" } } } }] } })), /连接方式/);
  assert.throws(() => importProject(exportText({ blocks: { languageVersion: 0, blocks: [{ type: "ice_wait", id: "x", fields: { SECONDS: 1 }, inputs: {} }] } })), /连接方式/);
  assert.throws(() => importProject(exportText({ blocks: { languageVersion: 0, blocks: [] }, extra: 1 })), /不支持的设置/);
  assert.throws(() => importProject(exportText({ blocks: { languageVersion: 1, blocks: [] } })), /版本/);
  assert.throws(() => importProject(exportText({ blocks: { languageVersion: 0, blocks: [] }, variables: [{ name: "x" }] })), /变量/);
});

test("import enforces block count and nesting limits", () => {
  storage();
  let inner = { type: "ice_wait", id: "w", fields: { SECONDS: 1 } };
  for (let i = 0; i < MAX_IMPORT_DEPTH + 1; i += 1) {
    inner = { type: "ice_repeat", id: "r" + i, inputs: { DO: { block: inner } } };
  }
  assert.throws(() => importProject(exportText({ blocks: { languageVersion: 0, blocks: [inner] } })), /嵌套太深/);
  const many = Array.from({ length: MAX_IMPORT_BLOCKS + 1 }, (_, i) => ({
    type: "ice_wait", id: "w" + i, fields: { SECONDS: 1 },
  }));
  assert.throws(() => importProject(exportText({ blocks: { languageVersion: 0, blocks: many } })), /数量太多/);
});

test("import accepts each device's own compare and output blocks", () => {
  storage();
  const cases = [
    { courseId: "nightlight", blocks: [
      { type: "ice_compare_distance", id: "c", fields: { OP: "LT", DIST: 30 } },
      { type: "ice_set_led", id: "o", fields: { BRIGHTNESS: 80, COLOR: "#FFE15A" } },
      { type: "ice_led_off", id: "f" },
    ] },
    { courseId: "alarm", blocks: [
      { type: "ice_compare_time", id: "c", fields: { OP: "GT", MINUTES: 30 } },
      { type: "ice_ring_bell", id: "o" }, { type: "ice_bell_off", id: "f" },
    ] },
    { courseId: "fan", blocks: [
      { type: "ice_compare_temp", id: "c", fields: { OP: "GT", TEMP: 25 } },
      { type: "ice_fan_high", id: "o" }, { type: "ice_fan_low", id: "f" },
    ] },
  ];
  for (const item of cases) {
    const project = importProject(exportText(
      { blocks: { languageVersion: 0, blocks: item.blocks } }, { courseId: item.courseId },
    ));
    assert.equal(project.courseId, item.courseId);
  }
});

test("version history is bounded and restores an earlier workspace", () => {
  const data = storage();
  let project = createProject("nightlight", "灯", { blocks: { languageVersion: 0, blocks: [] } });
  for (let i = 1; i <= 12; i += 1) {
    project = saveProject(project, {
      workspace: { blocks: { languageVersion: 0, blocks: [{ type: "ice_wait", id: "w" + i }] } },
    });
  }
  const history = readHistory(project.id);
  assert.equal(history.length, MAX_HISTORY);
  assert.equal(history[0].revision, 12);
  assert.equal(history.at(-1).revision, 3);
  assert.equal(project.revision, 13);

  const restored = restoreProjectVersion(project, 3);
  assert.equal(restored.revision, 14);
  assert.deepEqual(restored.workspace, { blocks: { languageVersion: 0, blocks: [{ type: "ice_wait", id: "w2" }] } });
  assert.equal(restored.edited, true);
  assert.equal(readProject(project.id).revision, 14);
  assert.equal(readHistory(project.id)[0].revision, 13);
  assert.throws(() => restoreProjectVersion(project, 3));
  assert.throws(() => restoreProjectVersion(restored, 999), /不存在/);

  deleteProject(restored);
  assert.equal(readHistory(project.id).length, 0);
  assert.equal(data.has("iceblock:creative:v1:" + project.id), false);

  const kept = createProject("alarm", "闹钟", {});
  saveProject(kept, { title: "闹钟二" });
  assert.equal(readHistory(kept.id).length, 1);
  clearProjects();
  assert.equal(readHistory(kept.id).length, 0);
  assert.equal(data.size, 0);
});

test("block catalog lists every block type used by the three devices", () => {
  const types = BLOCK_CATALOG.flatMap(group => group.items.map(item => item.type));
  assert.equal(new Set(types).size, types.length);
  assert.equal(types.length, 13);
  for (const item of BLOCK_CATALOG.flatMap(group => group.items)) {
    assert.ok(item.label && item.hint);
  }
});

test("empty canvases and manually disabled blocks round-trip through export and import", () => {
  storage();
  const emptyWs = new Blockly.Workspace();
  const empty = Blockly.serialization.workspaces.save(emptyWs);
  emptyWs.dispose();
  assert.equal(Object.keys(empty).length, 0);
  assert.deepEqual(validateWorkspace(empty, "nightlight"), { blocks: { languageVersion: 0, blocks: [] } });
  const emptyProject = importProject(exportText(empty));
  assert.deepEqual(emptyProject.workspace, { blocks: { languageVersion: 0, blocks: [] } });

  const ws = new Blockly.Workspace();
  let workspace;
  try {
    const start = ws.newBlock("ice_start");
    start.setDisabledReason(true, "MANUALLY_DISABLED");
    const wait = ws.newBlock("ice_wait");
    start.nextConnection.connect(wait.previousConnection);
    wait.setDisabledReason(true, "MANUALLY_DISABLED");
    workspace = Blockly.serialization.workspaces.save(ws);
  } finally {
    ws.dispose();
  }
  assert.deepEqual(workspace.blocks.blocks[0].disabledReasons, ["MANUALLY_DISABLED"]);
  const project = importProject(exportText(workspace));
  assert.equal(JSON.stringify(project.workspace), JSON.stringify(workspace));
  const loaded = new Blockly.Workspace();
  try {
    Blockly.serialization.workspaces.load(project.workspace, loaded);
    const blocks = loaded.getAllBlocks(false);
    assert.equal(blocks.length, 2);
    assert.ok(blocks.every(block => !block.isEnabled()));
  } finally {
    loaded.dispose();
  }
});

test("validateWorkspace enforces device compatibility and all safety limits", () => {
  storage();
  assert.throws(() => validateWorkspace({}, "toaster"), /设备/);
  assert.throws(() => validateWorkspace(null, "nightlight"), /画布/);
  assert.throws(() => validateWorkspace({
    blocks: { languageVersion: 0, blocks: [{ type: "ice_wait", id: "x", disabledReasons: "MANUALLY_DISABLED" }] },
  }, "nightlight"), /设置/);
  assert.throws(() => validateWorkspace({
    blocks: { languageVersion: 0, blocks: [{ type: "ice_compare_temp", id: "x" }] },
  }, "nightlight"), /不属于当前设备/);
  assert.throws(() => validateWorkspace({
    blocks: { languageVersion: 0, blocks: [{ type: "ice_wait", id: "x", data: "x".repeat(MAX_IMPORT_BYTES) }] },
  }, "nightlight"), /太大/);
  const many = Array.from({ length: MAX_IMPORT_BLOCKS + 1 }, (_, i) => ({ type: "ice_wait", id: "w" + i }));
  assert.throws(() => validateWorkspace({ blocks: { languageVersion: 0, blocks: many } }, "nightlight"), /数量太多/);
  let deep = { type: "ice_wait", id: "w" };
  for (let i = 0; i < MAX_IMPORT_DEPTH + 1; i += 1) {
    deep = { type: "ice_repeat", id: "r" + i, inputs: { DO: { block: deep } } };
  }
  assert.throws(() => validateWorkspace({ blocks: { languageVersion: 0, blocks: [deep] } }, "nightlight"), /嵌套太深/);
});

test("restoring history backs up the current canvas first and never overwrites on write failure", () => {
  storage();
  let project = createProject("nightlight", "灯", { blocks: { languageVersion: 0, blocks: [] } });
  project = saveProject(project, {
    workspace: { blocks: { languageVersion: 0, blocks: [{ type: "ice_wait", id: "w1" }] } },
  });
  assert.equal(project.revision, 2);
  const ls = globalThis.localStorage;
  const original = ls.setItem;
  try {
    ls.setItem = (key, value) => {
      if (key.endsWith(":history")) throw new Error("quota");
      original(key, value);
    };
    assert.throws(() => restoreProjectVersion(project, 1), /备份/);
    assert.equal(readProject(project.id).revision, 2);
    assert.deepEqual(readProject(project.id).workspace, project.workspace);
    assert.equal(readHistory(project.id)[0].revision, 1);

    ls.setItem = (key, value) => {
      if (!key.endsWith(":history")) throw new Error("quota");
      original(key, value);
    };
    assert.throws(() => restoreProjectVersion(project, 1), /没有被覆盖/);
    assert.equal(readProject(project.id).revision, 2);
    assert.deepEqual(readProject(project.id).workspace, project.workspace);
    assert.deepEqual(readHistory(project.id).map(item => item.revision), [1]);
  } finally {
    ls.setItem = original;
  }
  const restored = restoreProjectVersion(project, 1);
  assert.equal(restored.revision, 3);
  assert.deepEqual(restored.workspace, { blocks: { languageVersion: 0, blocks: [] } });
  assert.equal(readHistory(project.id)[0].revision, 2);
});

test("restoring history refuses an incompatible version and saving rejects unsafe canvases", () => {
  const data = storage();
  let project = createProject("nightlight", "灯", { blocks: { languageVersion: 0, blocks: [] } });
  project = saveProject(project, {
    workspace: { blocks: { languageVersion: 0, blocks: [{ type: "ice_wait", id: "w1" }] } },
  });
  data.set("iceblock:creative:v1:" + project.id + ":history", JSON.stringify([{
    revision: 1, title: "旧版", description: "",
    workspace: { blocks: { languageVersion: 0, blocks: [{ type: "ice_compare_temp", id: "c" }] } },
    savedAt: "2026-12-01T00:00:00.000Z",
  }]));
  assert.throws(() => restoreProjectVersion(project, 1), /无法恢复/);
  assert.equal(readProject(project.id).revision, 2);
  assert.deepEqual(readProject(project.id).workspace, project.workspace);

  assert.throws(() => saveProject(project, {
    workspace: { blocks: { languageVersion: 0, blocks: [{ type: "ice_hack", id: "x" }] } },
  }), /不认识的积木/);
  assert.equal(readProject(project.id).revision, 2);
});
