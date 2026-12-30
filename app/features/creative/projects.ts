import { courses, type CourseId } from "../../data/courses.ts";
import { scopedKey } from "../journey/scope.ts";
import { workspaceKey } from "../journey/journey-state.ts";
import { profileForCourse } from "../workshop/blocks.ts";

export type CanvasData = Record<string, unknown>;
export type Project = {
  id: string;
  revision: number;
  courseId: CourseId;
  title: string;
  description: string;
  createdAt: string;
  updatedAt: string;
  edited: boolean;
  workspace: CanvasData;
};

export type ProjectVersion = {
  revision: number;
  title: string;
  description: string;
  workspace: CanvasData;
  savedAt: string;
};

export type ImportedProject = {
  courseId: CourseId;
  title: string;
  description: string;
  workspace: CanvasData;
  edited: boolean;
};

export const PROJECT_PREFIX = "iceblock:creative:v1:";
export const PROJECTS_EVENT_NAME = "iceblock-projects-change";
export const MAX_IMPORT_BYTES = 16 * 1024 * 1024;
const MAX_WORKSPACE_COMMENTS = 1000;
export const MAX_IMPORT_BLOCKS = 100;
// A learner can nest every block allowed by the editor.
export const MAX_IMPORT_DEPTH = MAX_IMPORT_BLOCKS;
export const MAX_HISTORY = 10;
export const MAX_DESCRIPTION = 240;

function projectKey(id: string) {
  return scopedKey(PROJECT_PREFIX + id);
}

function historyKey(id: string) {
  return scopedKey(PROJECT_PREFIX + id + ":history");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function parseStoredProject(id: string, raw: string | null): Project | null {
  try {
    const project = JSON.parse(raw ?? "null");
    if (!project || !id || project.id !== id || !Object.hasOwn(courses, project.courseId)
      || !Number.isSafeInteger(project.revision) || typeof project.title !== "string"
      || typeof project.description !== "string" || typeof project.updatedAt !== "string"
      || !isRecord(project.workspace)) return null;
    return project as Project;
  } catch {
    return null;
  }
}

export function readProject(id: string): Project | null {
  try {
    if (!id || id.includes(":")) return null;
    return parseStoredProject(id, localStorage.getItem(projectKey(id)));
  } catch {
    return null;
  }
}

function projectPrefix() {
  return scopedKey(PROJECT_PREFIX);
}

function storedProjectKeys() {
  const base = projectPrefix();
  const result: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key?.startsWith(base)) result.push(key);
  }
  return { base, keys: result };
}

export function listProjects() {
  try {
    const { base, keys } = storedProjectKeys();
    return keys.map(key => key.slice(base.length))
      .filter(id => id && !id.includes(":"))
      .map(id => readProject(id))
      .filter((item): item is Project => !!item)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch {
    return [];
  }
}

export function clearProjects() {
  try {
    const { keys } = storedProjectKeys();
    for (const key of keys) localStorage.removeItem(key);
  } catch {
    // Continue resetting in-memory progress when browser storage is blocked.
  }
  notifyProjectsChanged();
}

export function courseDraft(id: CourseId): CanvasData {
  const saved = JSON.parse(localStorage.getItem(scopedKey(workspaceKey(id))) ?? "null");
  const data = saved?.workspace ?? saved;
  if (!data?.blocks?.blocks?.length) throw new Error("找不到课程积木，请先打开课程工坊保存一次。");
  return data;
}

function name(value: string) {
  const title = value.trim();
  if (!title || title.length > 32) throw new Error("请给作品取一个 1 到 32 字的名字。");
  return title;
}

export function createProject(courseId: CourseId, title: string, workspace: CanvasData, description = "") {
  const stamp = new Date().toISOString();
  const project: Project = {
    id: crypto.randomUUID(), courseId, title: name(title), description: description.trim(),
    createdAt: stamp, updatedAt: stamp, revision: 1, edited: false,
    workspace: validateEditorWorkspace(workspace, courseId),
  };
  localStorage.setItem(projectKey(project.id), JSON.stringify(project));
  notifyProjectsChanged();
  return project;
}

function verifyRevision(project: Project) {
  const current = parseStoredProject(project.id, localStorage.getItem(projectKey(project.id)));
  if (current?.revision !== project.revision) {
    throw new Error("作品已在其他页面更改或删除，可先导出当前画布，再重新打开。");
  }
}

function isVersion(value: unknown): value is ProjectVersion {
  return isRecord(value) && Number.isSafeInteger(value.revision) && (value.revision as number) > 0
    && typeof value.title === "string" && typeof value.description === "string"
    && typeof value.savedAt === "string" && isRecord(value.workspace);
}

export function readHistory(id: string): ProjectVersion[] {
  if (!id || id.includes(":")) return [];
  try {
    const raw = JSON.parse(localStorage.getItem(historyKey(id)) ?? "null");
    if (!Array.isArray(raw)) return [];
    return raw.filter(isVersion).slice(0, MAX_HISTORY);
  } catch {
    return [];
  }
}

function snapshotOf(project: Project): ProjectVersion {
  return {
    revision: project.revision,
    title: project.title,
    description: project.description,
    workspace: project.workspace,
    savedAt: project.updatedAt,
  };
}

function recordVersion(project: Project) {
  try {
    const history = [snapshotOf(project), ...readHistory(project.id)].slice(0, MAX_HISTORY);
    localStorage.setItem(historyKey(project.id), JSON.stringify(history));
  } catch {
    // History is auxiliary: never lose the current project if it cannot be written.
  }
}

export function saveProject(project: Project, changes: Partial<Pick<Project, "title" | "description" | "workspace" | "edited">>) {
  verifyRevision(project);
  const next: Project = {
    ...project, ...changes, title: name(changes.title ?? project.title),
    workspace: changes.workspace === undefined ? project.workspace
      : validateEditorWorkspace(changes.workspace, project.courseId),
    revision: project.revision + 1, updatedAt: new Date().toISOString(),
  };
  localStorage.setItem(projectKey(project.id), JSON.stringify(next));
  recordVersion(project);
  notifyProjectsChanged();
  return next;
}

function backupCurrentCanvas(project: Project) {
  const history = [snapshotOf(project), ...readHistory(project.id)].slice(0, MAX_HISTORY);
  try {
    localStorage.setItem(historyKey(project.id), JSON.stringify(history));
  } catch {
    throw new Error("无法备份当前画布，已取消恢复。请检查浏览器存储空间和权限。");
  }
}

export function restoreProjectVersion(project: Project, revision: number): Project {
  verifyRevision(project);
  const version = readHistory(project.id).find(item => item.revision === revision);
  if (!version) throw new Error("这个历史版本已经不存在，请刷新后再试。");
  const title = name(version.title);
  let workspace: CanvasData;
  try {
    workspace = validateEditorWorkspace(version.workspace, project.courseId);
  } catch (cause) {
    throw new Error("这个历史版本的画布无法恢复：" + (cause instanceof Error ? cause.message : "格式不正确"));
  }
  // Back up the current canvas first. If this write fails, never overwrite the project.
  const key = historyKey(project.id);
  const previous = localStorage.getItem(key);
  backupCurrentCanvas(project);
  const next: Project = {
    ...project,
    title,
    description: version.description,
    workspace,
    revision: project.revision + 1,
    updatedAt: new Date().toISOString(),
    edited: true,
  };
  try {
    localStorage.setItem(projectKey(project.id), JSON.stringify(next));
  } catch {
    if (previous !== null) localStorage.setItem(key, previous);
    throw new Error("无法写入恢复后的作品，当前画布没有被覆盖。请检查浏览器存储空间和权限。");
  }
  notifyProjectsChanged();
  return next;
}

export function deleteProject(project: Project) {
  verifyRevision(project);
  localStorage.removeItem(projectKey(project.id));
  try {
    localStorage.removeItem(historyKey(project.id));
  } catch {
    // Removing the project itself already hides it.
  }
  notifyProjectsChanged();
}

export function projectExportText(project: Project) {
  let workspace: CanvasData;
  try {
    workspace = validateWorkspace(project.workspace, project.courseId);
  } catch (cause) {
    throw new Error("作品画布无法导出：" + (cause instanceof Error ? cause.message : "格式不正确"));
  }
  const title = name(project.title);
  if (typeof project.description !== "string" || project.description.length > MAX_DESCRIPTION) {
    throw new Error(`作品说明太长，最多 ${MAX_DESCRIPTION} 字。`);
  }
  const data = JSON.stringify({
    format: "iceblock", version: 1, ...project, title, description: project.description.trim(), workspace,
  });
  if (byteLength(data) > MAX_IMPORT_BYTES) {
    throw new Error(`作品文件太大，超过 ${MAX_IMPORT_BYTES / 1024 / 1024} MB，无法导出。请删减积木后再试。`);
  }
  return data;
}

export function downloadProject(project: Project) {
  const data = projectExportText(project);
  const url = URL.createObjectURL(new Blob([data], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = project.title + ".iceblock.json";
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function notifyProjectsChanged() {
  if (typeof window === "undefined") return;
  if (typeof window.dispatchEvent !== "function" || typeof Event !== "function") return;
  try {
    window.dispatchEvent(new Event(PROJECTS_EVENT_NAME));
  } catch {
    // Notifying open shelves is a convenience; never fail a save for it.
  }
}

export function projectError(error: unknown) {
  return error instanceof Error && !(error instanceof DOMException) && !(error instanceof SyntaxError)
    ? error.message : "无法读写作品，请检查浏览器存储空间和权限。";
}

/* ---------- Safe import ---------- */

const BLOCK_KEYS = new Set([
  "type", "id", "x", "y", "fields", "inputs", "next",
  "deletable", "movable", "enabled", "disabledReasons", "editable", "collapsed", "inline", "data", "icons",
]);

const CONTROL_TYPES = new Set(["ice_start", "ice_repeat", "ice_if_else", "ice_wait"]);
const COMPARE_TYPES = new Set(["ice_compare_distance", "ice_compare_time", "ice_compare_temp"]);
const OUTPUT_TYPES = new Set([
  "ice_set_led", "ice_led_off", "ice_ring_bell", "ice_bell_off", "ice_fan_high", "ice_fan_low",
]);
const ALLOWED_BLOCK_TYPES = new Set([...CONTROL_TYPES, ...COMPARE_TYPES, ...OUTPUT_TYPES]);

const COMPARE_FIELDS: Record<string, { field: string; min: number; max: number }> = {
  ice_compare_distance: { field: "DIST", min: 1, max: 100 },
  ice_compare_time: { field: "MINUTES", min: courses.alarm.min, max: courses.alarm.max },
  ice_compare_temp: { field: "TEMP", min: courses.fan.min, max: courses.fan.max },
};

const BLOCK_FIELDS: Record<string, Set<string>> = {
  ice_compare_distance: new Set(["OP", "DIST"]),
  ice_compare_time: new Set(["OP", "MINUTES"]),
  ice_compare_temp: new Set(["OP", "TEMP"]),
  ice_set_led: new Set(["BRIGHTNESS", "COLOR"]),
  ice_wait: new Set(["SECONDS"]),
};

const INPUT_KINDS: Record<string, Record<string, "value" | "statement">> = {
  ice_repeat: { DO: "statement" },
  ice_if_else: { BOOL: "value", DO: "statement", ELSE: "statement" },
};

const LED_COLORS = new Set(["#FFE15A", "#56D6F2", "#6BD47C"]);

function fail(message: string): never {
  throw new Error(message);
}

function byteLength(text: string) {
  if (typeof TextEncoder !== "undefined") return new TextEncoder().encode(text).length;
  return text.length * 3;
}

function inRange(value: unknown, min: number, max: number) {
  return typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;
}

function validateFields(type: string, fields: Record<string, unknown>) {
  const allowed = BLOCK_FIELDS[type] ?? new Set<string>();
  for (const key of Object.keys(fields)) {
    if (!allowed.has(key)) fail("积木的字段设置不正确，无法导入。");
  }
  if (allowed.has("OP") && fields.OP !== undefined && fields.OP !== "LT" && fields.OP !== "GT") {
    fail("积木的字段设置不正确，无法导入。");
  }
  const compare = COMPARE_FIELDS[type];
  if (compare && fields[compare.field] !== undefined && !inRange(fields[compare.field], compare.min, compare.max)) {
    fail("积木的字段设置不正确，无法导入。");
  }
  if (type === "ice_set_led") {
    if (fields.BRIGHTNESS !== undefined && !inRange(fields.BRIGHTNESS, 1, 100)) {
      fail("积木的字段设置不正确，无法导入。");
    }
    if (fields.COLOR !== undefined && (typeof fields.COLOR !== "string" || !LED_COLORS.has(fields.COLOR))) {
      fail("积木的字段设置不正确，无法导入。");
    }
  }
  if (type === "ice_wait" && fields.SECONDS !== undefined && !inRange(fields.SECONDS, 0.1, 10)) {
    fail("积木的字段设置不正确，无法导入。");
  }
}

type ValidateState = { count: number; ids: Set<string> };

type BlockContext = "top" | "statement" | "value";

function validateBlock(
  value: unknown,
  depth: number,
  context: BlockContext,
  profile: ReturnType<typeof profileForCourse>,
  state: ValidateState,
) {
  if (!isRecord(value)) fail("积木结构不正确，无法导入。");
  if (depth > MAX_IMPORT_DEPTH) fail("积木嵌套太深，无法导入。");
  state.count += 1;
  if (state.count > MAX_IMPORT_BLOCKS) fail(`积木数量太多，最多支持 ${MAX_IMPORT_BLOCKS} 块积木。`);
  for (const key of Object.keys(value)) {
    if (!BLOCK_KEYS.has(key)) fail("作品画布里包含不安全的积木设置，无法导入。");
  }
  const type = value.type;
  if (typeof type !== "string" || !ALLOWED_BLOCK_TYPES.has(type)) {
    fail("作品画布里包含不认识的积木，无法导入。");
  }
  if (COMPARE_TYPES.has(type) && type !== profile.compareType) {
    fail("这块传感积木不属于当前设备，无法导入。");
  }
  if (OUTPUT_TYPES.has(type) && type !== profile.onType && type !== profile.offType) {
    fail("这块动作积木不属于当前设备，无法导入。");
  }
  if (context === "value" && !COMPARE_TYPES.has(type)) {
    fail("积木的连接方式不正确，无法导入。");
  }
  if (context === "statement" && (type === "ice_start" || COMPARE_TYPES.has(type))) {
    fail("积木的连接方式不正确，无法导入。");
  }
  if (value.id !== undefined) {
    if (typeof value.id !== "string" || !value.id || value.id.length > 64) {
      fail("积木编号格式不正确，无法导入。");
    }
    if (state.ids.has(value.id)) fail("作品里出现了重复的积木编号，无法导入。");
    state.ids.add(value.id);
  }
  for (const key of ["x", "y"] as const) {
    if (value[key] !== undefined && (typeof value[key] !== "number" || !Number.isFinite(value[key]))) {
      fail("积木的位置设置不正确，无法导入。");
    }
  }
  for (const key of ["deletable", "movable", "enabled", "editable", "collapsed", "inline"] as const) {
    if (value[key] !== undefined && typeof value[key] !== "boolean") {
      fail("积木的设置不正确，无法导入。");
    }
  }
  if (value.disabledReasons !== undefined) {
    const reasons = value.disabledReasons;
    if (!Array.isArray(reasons) || reasons.length > 8
      || reasons.some(reason => typeof reason !== "string" || !reason || reason.length > 64)) {
      fail("积木的设置不正确，无法导入。");
    }
  }
  if (value.data !== undefined && typeof value.data !== "string") fail("积木的设置不正确，无法导入。");
  if (value.icons !== undefined) {
    if (!isRecord(value.icons) || Object.keys(value.icons).some(key => key !== "comment")) fail("积木图标无效。");
    const comment = value.icons.comment;
    if (comment !== undefined) {
      if (!isRecord(comment)) fail("积木注释格式不正确。");
      for (const [key, field] of Object.entries(comment)) {
        if (key === "text" && typeof field === "string") continue;
        if (key === "pinned" && typeof field === "boolean") continue;
        if (["x", "y", "width", "height"].includes(key) && Number.isFinite(field)) continue;
        fail("积木注释设置无效。");
      }
    }
  }

  if (value.fields !== undefined) {
    if (!isRecord(value.fields)) fail("积木的字段设置不正确，无法导入。");
    validateFields(type, value.fields);
  }

  if (value.inputs !== undefined) {
    if (!isRecord(value.inputs)) fail("积木的连接方式不正确，无法导入。");
    const kinds = INPUT_KINDS[type];
    if (!kinds) fail("积木的连接方式不正确，无法导入。");
    for (const [inputName, input] of Object.entries(value.inputs)) {
      const kind = kinds[inputName];
      if (!kind) fail("积木的连接方式不正确，无法导入。");
      if (!isRecord(input) || Object.keys(input).some(key => key !== "block") || input.block === undefined) {
        fail("积木的连接方式不正确，无法导入。");
      }
      if (kind === "statement") {
        validateChain(input.block, depth + 1, "statement", profile, state);
      } else {
        validateBlock(input.block, depth + 1, "value", profile, state);
        if (isRecord(input.block) && input.block.next !== undefined) {
          fail("积木的连接方式不正确，无法导入。");
        }
      }
    }
  }
  if (context === "value" && value.next !== undefined) {
    fail("积木的连接方式不正确，无法导入。");
  }
}

function validateChain(
  first: unknown,
  depth: number,
  context: "top" | "statement",
  profile: ReturnType<typeof profileForCourse>,
  state: ValidateState,
) {
  let current: unknown = first;
  let blockContext: BlockContext = context;
  while (current !== undefined) {
    validateBlock(current, depth, blockContext, profile, state);
    const block = current as Record<string, unknown>;
    const next = block.next;
    if (next === undefined) break;
    if (COMPARE_TYPES.has(block.type as string)) fail("积木的连接方式不正确，无法导入。");
    if (!isRecord(next) || Object.keys(next).some(key => key !== "block") || next.block === undefined) {
      fail("积木的连接方式不正确，无法导入。");
    }
    current = next.block;
    blockContext = "statement";
  }
}

export function validateWorkspace(value: unknown, courseId: CourseId): CanvasData {
  if (!isRecord(value)) fail("作品缺少画布数据，无法导入。");
  let encoded = "";
  try {
    encoded = JSON.stringify(value);
  } catch {
    fail("作品画布格式不正确，无法导入。");
  }
  if (byteLength(encoded) > MAX_IMPORT_BYTES) {
    fail(`作品画布太大，最多支持 ${MAX_IMPORT_BYTES / 1024 / 1024} MB。`);
  }
  return validateEditorWorkspace(value, courseId);
}

// Local autosave checks the Blockly schema without serializing a second time
// or applying the file transport budget to a live edit.
export function validateEditorWorkspace(value: unknown, courseId: CourseId): CanvasData {
  if (typeof courseId !== "string" || !Object.hasOwn(courses, courseId)) fail("作品使用的设备不受支持。");
  if (!isRecord(value)) fail("作品缺少画布数据，无法导入。");
  for (const key of Object.keys(value)) {
    if (key !== "blocks" && key !== "variables" && key !== "workspaceComments") fail("作品画布包含不支持的设置，无法导入。");
  }
  if (value.variables !== undefined) {
    if (!Array.isArray(value.variables) || value.variables.length > 0) {
      fail("作品画布包含不支持的变量设置，无法导入。");
    }
  }
  if (value.workspaceComments !== undefined) {
    const comments = value.workspaceComments;
    const ids = new Set<string>();
    if (!Array.isArray(comments) || comments.length > MAX_WORKSPACE_COMMENTS) fail("画布注释数量异常。");
    for (const comment of comments) {
      if (!isRecord(comment)) fail("画布注释格式不正确。");
      for (const [key, field] of Object.entries(comment)) {
        if (key === "id") {
          if (typeof field !== "string" || !field || field.length > 64 || ids.has(field)) fail("注释编号无效。");
          ids.add(field);
        } else if (key === "text") {
          if (typeof field !== "string") fail("注释文字无效。");
        } else if (["width", "height", "x", "y"].includes(key)) {
          if (!Number.isFinite(field)) fail("注释位置无效。");
        } else if (!["editable", "movable", "deletable", "collapsed"].includes(key) || typeof field !== "boolean") {
          fail("注释设置无效。");
        }
      }
    }
  }
  // Blockly omits the blocks entry entirely when the canvas is empty.
  if (value.blocks === undefined) return { ...value, blocks: { languageVersion: 0, blocks: [] } };
  const blocks = value.blocks;
  if (!isRecord(blocks)) fail("作品缺少画布数据，无法导入。");
  for (const key of Object.keys(blocks)) {
    if (key !== "languageVersion" && key !== "blocks") fail("作品画布包含不支持的设置，无法导入。");
  }
  if (blocks.languageVersion !== undefined && blocks.languageVersion !== 0) {
    fail("作品画布版本不受支持，请重新导出后再试。");
  }
  if (blocks.blocks !== undefined && !Array.isArray(blocks.blocks)) fail("作品缺少画布数据，无法导入。");
  const list = blocks.blocks ?? [];
  const profile = profileForCourse(courses[courseId]);
  const state: ValidateState = { count: 0, ids: new Set() };
  for (const block of list) validateChain(block, 1, "top", profile, state);
  if (blocks.blocks === undefined) return { ...value, blocks: { languageVersion: 0, blocks: [] } };
  return value;
}

export function parseProjectExport(text: string): ImportedProject {
  if (typeof text !== "string" || !text.trim()) fail("文件是空的，请选择从作品展导出的作品文件。");
  if (byteLength(text) > MAX_IMPORT_BYTES) {
    fail(`作品文件太大，请选择 ${MAX_IMPORT_BYTES / 1024 / 1024} MB 以内的导出文件。`);
  }
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    fail("文件不是有效的作品 JSON，请选择从作品展导出的 .iceblock.json 文件。");
  }
  if (!isRecord(raw) || raw.format !== "iceblock") {
    fail("这不是冰块编程导出的作品文件。");
  }
  if (raw.version !== undefined && raw.version !== 1) {
    fail("不支持的作品文件版本，请重新导出后再试。");
  }
  const courseId = raw.courseId;
  if (typeof courseId !== "string" || !Object.hasOwn(courses, courseId)) {
    fail("作品使用的设备不受支持。");
  }
  if (typeof raw.title !== "string") fail("作品缺少名称，无法导入。");
  const title = name(raw.title);
  if (raw.description !== undefined && typeof raw.description !== "string") {
    fail("作品说明格式不正确，无法导入。");
  }
  const description = (raw.description ?? "").trim();
  if (description.length > MAX_DESCRIPTION) fail(`作品说明太长，最多 ${MAX_DESCRIPTION} 字。`);
  if (raw.edited !== undefined && typeof raw.edited !== "boolean") {
    fail("作品文件格式不正确，无法导入。");
  }
  const workspace = validateWorkspace(raw.workspace, courseId as CourseId);
  return {
    courseId: courseId as CourseId,
    title,
    description,
    workspace,
    edited: typeof raw.edited === "boolean" ? raw.edited : true,
  };
}

export function importProject(text: string): Project {
  const parsed = parseProjectExport(text);
  const stamp = new Date().toISOString();
  const project: Project = {
    id: crypto.randomUUID(),
    revision: 1,
    courseId: parsed.courseId,
    title: parsed.title,
    description: parsed.description,
    createdAt: stamp,
    updatedAt: stamp,
    edited: parsed.edited,
    workspace: parsed.workspace,
  };
  localStorage.setItem(projectKey(project.id), JSON.stringify(project));
  notifyProjectsChanged();
  return project;
}
