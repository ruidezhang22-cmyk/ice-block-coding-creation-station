import assert from "node:assert/strict";
import test from "node:test";

test("project and history keys follow the active profile and old tabs are invalidated", async () => {
  const data = new Map();
  const localStorage = {
    get length() { return data.size; },
    key: index => [...data.keys()][index],
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: key => data.delete(key),
  };
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: localStorage });
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: { localStorage, dispatchEvent: () => true },
  });
  localStorage.setItem("iceblock:active:v1", "kid-a|session-1");

  const { createProject, listProjects, readProject, saveProject, deleteProject, readHistory } =
    await import("../app/features/creative/projects.ts");
  const project = createProject("nightlight", "我的灯", {});
  const scoped = "iceblock:student:kid-a:iceblock:creative:v1:" + project.id;
  assert.ok(data.has(scoped));
  assert.ok(!data.has("iceblock:creative:v1:" + project.id));
  assert.equal(readProject(project.id).title, "我的灯");
  assert.deepEqual(listProjects().map(item => item.id), [project.id]);

  const next = saveProject(project, { title: "新名字" });
  assert.ok(data.has(scoped + ":history"));
  assert.equal(readHistory(project.id).length, 1);

  // Another profile takes over: this tab can no longer read or write old project keys.
  localStorage.setItem("iceblock:active:v1", "kid-b|session-2");
  assert.deepEqual(listProjects(), []);
  assert.equal(readProject(project.id), null);
  assert.deepEqual(readHistory(project.id), []);
  assert.throws(() => saveProject(next, { title: "偷偷改" }), /档案已切换/);
  assert.throws(() => deleteProject(next), /档案已切换/);
  assert.ok(data.has(scoped));

  delete globalThis.window;
});
