import assert from "node:assert/strict";
import test from "node:test";
import * as Blockly from "blockly";
import { courses } from "../app/data/courses.ts";
import { defineIceBlocks, makeStarter, profileForCourse } from "../app/features/workshop/blocks.ts";
import { compileProgram, signature } from "../app/features/workshop/compiler.ts";
import { createProject, saveProject, projectExportText, parseProjectExport, PROJECT_PREFIX } from "../app/features/creative/projects.ts";
import { createEmptyGrowth, GROWTH_STORAGE_KEY } from "../app/features/creative/growth.ts";
import { createDefaultJourneyState, COURSE_IDS, JOURNEY_STORAGE_KEY, workspaceKey } from "../app/features/journey/journey-state.ts";
import { ACTIVE_PROFILE } from "../app/features/journey/scope.ts";
import { exportBackup, parseBackup, restoreBackup } from "../app/features/journey/backup.ts";

const store = new Map();
let failKey;
const storage = {
  get length() { return store.size; },
  getItem: key => store.get(key) ?? null,
  key: i => [...store.keys()][i],
  removeItem: key => store.delete(key),
  setItem(key, value) {
    if (failKey && key.endsWith(failKey)) throw new Error("quota");
    store.set(key, value);
  },
};
Object.defineProperty(globalThis, "localStorage", { value: storage });
globalThis.window = { localStorage: storage };
defineIceBlocks(Blockly);

test("a canvas with only workspace comments can round-trip", () => {
  const workspaceComments = [{ id: "note", text: "温度", x: 4, y: 8, height: 80, width: 120, collapsed: false }];
  const project = createProject("fan", "风车", { workspaceComments });
  assert.deepEqual(parseProjectExport(projectExportText(project)).workspace.workspaceComments, workspaceComments);
  assert.throws(() => createProject("fan", "风车", { workspaceComments: [{ text: {} }] }));
});

test("deep editor programs and large comments survive save, export, history and profile backup", () => {
  store.clear();
  const ws = new Blockly.Workspace();
  const start = ws.newBlock("ice_start");
  let connection = start.nextConnection;
  for (let depth = 0; depth < 17; depth++) {
    const loop = ws.newBlock("ice_repeat");
    connection.connect(loop.previousConnection);
    connection = loop.getInput("DO").connection;
  }
  connection.connect(ws.newBlock("ice_wait").previousConnection);
  const canvas = Blockly.serialization.workspaces.save(ws);
  ws.dispose();
  canvas.workspaceComments = Array.from({ length: 101 }, (_, i) => ({ id: "note-" + i, text: "温度".repeat(500) }));
  const project = saveProject(createProject("fan", "深层画布", {}), { workspace: canvas });
  const roundTrip = parseProjectExport(projectExportText(project));
  assert.deepEqual(roundTrip.workspace, JSON.parse(JSON.stringify(canvas)));
  saveProject(project, { title: "改名" });
  store.set(workspaceKey("fan"), JSON.stringify({ workspace: canvas, signature: null }));
  const data = parseBackup(exportBackup());
  assert.deepEqual(data.drafts[0].workspace, roundTrip.workspace);
  assert.deepEqual(data.projects[0].history[0].workspace, roundTrip.workspace);
});

test("legacy empty drafts normalize only in the backup, including wrapped and challenge saves", () => {
  store.clear();
  store.set(workspaceKey("nightlight"), "{}");
  store.set(workspaceKey("alarm", true), '{"workspace":{}}');
  const before = new Map(store);
  const data = parseBackup(exportBackup());
  assert.deepEqual(store, before);
  assert.equal(data.drafts.length, 2);
  for (const draft of data.drafts) assert.deepEqual(draft.workspace.blocks.blocks, []);
  store.set(workspaceKey("nightlight"), '{"unknown":true}');
  assert.throws(() => exportBackup());
});

test("whole-profile recovery validates before writes, rolls back and isolates all records", async () => {
  store.clear();
  const state = createDefaultJourneyState();
  const growth = createEmptyGrowth();
  growth.courses.fan.counts.hint = 3;
  store.set(GROWTH_STORAGE_KEY, JSON.stringify(growth));
  for (const id of COURSE_IDS) {
    const course = courses[id];
    const profile = profileForCourse(course);
    for (const challenge of [false, true]) {
      const ws = new Blockly.Workspace();
      makeStarter(ws, challenge, course);
      ws.getBlocksByType(profile.compareType)[0].setFieldValue(course.threshold, profile.compareField);
      const draft = { workspace: Blockly.serialization.workspaces.save(ws), signature: signature(compileProgram(ws, course).program) };
      store.set(workspaceKey(id, challenge), JSON.stringify(draft));
      if (!challenge) {
        state[id].stage = "completed";
        state[id].programSignature = draft.signature;
        state[id].programValid = true;
        state[id].nearTestPassed = state[id].farTestPassed = true;
        state[id].snapshot = draft;
        state[id].rewardClaimed = true;
        state[id].practiceResults = [{ passedAt: new Date().toISOString(), signature: draft.signature }];
      }
      ws.dispose();
    }
  }
  const disabled = JSON.parse(store.get(workspaceKey("alarm")));
  disabled.workspace.blocks.blocks[0].disabledReasons = ["MANUALLY_DISABLED"];
  store.set(workspaceKey("alarm"), JSON.stringify(disabled));
  store.set(JOURNEY_STORAGE_KEY, JSON.stringify(state));
  const project = createProject("fan", "原作品", {});
  saveProject(project, { title: "新作品" });
  const text = exportBackup();
  const data = parseBackup(text);
  const before = new Map(store);
  assert.equal(data.drafts.length, 6);
  assert.throws(() => parseBackup("{"));
  for (const breakData of [
    copy => copy.journey.stars = {},
    copy => copy.projects[0].history[0].workspace = { unknown: true },
    copy => copy.drafts[0].id = "other",
    copy => copy.growth.timeline.push({}),
    copy => copy.journey.fan.practiceResults[0].passedAt = "x",
    copy => copy.drafts.push(copy.drafts[0]),
  ]) {
    const copy = JSON.parse(text);
    breakData(copy);
    assert.throws(() => parseBackup(JSON.stringify(copy)));
  }
  const altered = parseBackup(text);
  altered.journey.fan.snapshot.signature = "wrong";
  await assert.rejects(restoreBackup(altered, "恢复"));
  assert.deepEqual(store, before);
  for (failKey of [workspaceKey("alarm"), ":history", JOURNEY_STORAGE_KEY, ACTIVE_PROFILE]) {
    await assert.rejects(restoreBackup(data, "恢复"), /quota/);
    assert.deepEqual(store, before);
  }
  failKey = null;
  await restoreBackup(data, "恢复");
  const prefix = "iceblock:student:" + store.get(ACTIVE_PROFILE).split("|")[0] + ":";
  const restored = JSON.parse(store.get(prefix + JOURNEY_STORAGE_KEY));
  assert.equal(restored.profile.nickname, "恢复");
  assert.deepEqual(restored.fan, JSON.parse(before.get(JOURNEY_STORAGE_KEY)).fan);
  assert.deepEqual(JSON.parse(store.get(prefix + GROWTH_STORAGE_KEY)), growth);
  for (const { id, challenge } of data.drafts) {
    const key = workspaceKey(id, challenge);
    const expected = JSON.parse(before.get(key));
    if (id === "alarm" && !challenge) {
      expected.signature = null;
      assert.equal(restored.alarm.nearTestPassed, false);
      assert.equal(restored.alarm.programValid, false);
      assert.ok(restored.alarm.snapshot);
    }
    assert.deepEqual(JSON.parse(store.get(prefix + key)), expected);
  }
  const key = [...store.keys()].find(k => k.startsWith(prefix + PROJECT_PREFIX));
  assert.notEqual(JSON.parse(store.get(key)).id, project.id);
  assert.equal(JSON.parse(store.get(key + ":history"))[0].title, "原作品");
  for (const [key, raw] of before) assert.equal(store.get(key), raw);
});
