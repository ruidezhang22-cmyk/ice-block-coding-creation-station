import { courses, type CourseId } from "../../data/courses.ts";
import { createEmptyGrowth, GROWTH_EVENTS, GROWTH_STORAGE_KEY, MAX_GROWTH_TIMELINE, mergeGrowth, type GrowthData } from "../creative/growth.ts";
import { MAX_DESCRIPTION, MAX_HISTORY, PROJECT_PREFIX, validateEditorWorkspace, type Project, type ProjectVersion } from "../creative/projects.ts";
import { avatars, COURSE_IDS, createDefaultJourneyState, JOURNEY_STORAGE_KEY, mergeJourneyState, updateProgramValidity, workspaceKey, type JourneyState } from "./journey-state.ts";
import { loadJourneyState } from "./journey-storage.ts";
import { createProfile, listProfiles, scopedKey } from "./scope.ts";

export const MAX_BACKUP_BYTES = 16 * 1024 * 1024;
type Draft = { id: CourseId; challenge: boolean; workspace: Record<string, unknown>; signature: string | null };
type Backup = {
  format: "iceblock-profile";
  version: 1;
  journey: JourneyState;
  growth: GrowthData;
  drafts: Draft[];
  projects: { project: Project; history: ProjectVersion[] }[];
};

function check(condition: unknown): asserts condition {
  if (!condition) throw new Error("档案内容不完整或版本不兼容，请重新选择备份。");
}

function count(value: number, max = Number.MAX_SAFE_INTEGER) {
  return Number.isSafeInteger(value) && value >= 0 && value <= max;
}

function date(value: unknown): value is string {
  return typeof value === "string" && Number.isFinite(Date.parse(value));
}

function strings(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(item => typeof item === "string");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function checkJourney(state: JourneyState) {
  check(state.version === 1 && COURSE_IDS.includes(state.activeCourse) && count(state.stars) && count(state.xp, 100));
  check(state.profile === null || (typeof state.profile.nickname === "string" && count(state.profile.avatar, avatars.length - 1)));
  check(strings(state.badges) && Array.isArray(state.works));
  for (const work of state.works) {
    check(strings([work.id, work.title, work.skill, work.image]) && date(work.completedAt));
  }
  const prefs = state.preferences;
  check(strings(prefs.favorites) && prefs.favorites.every(id => COURSE_IDS.includes(id))
    && ["6–9 岁", "10–15 岁"].includes(prefs.ageGroup) && typeof prefs.motionEnabled === "boolean"
    && typeof prefs.soundEnabled === "boolean" && count(prefs.offlinePackProgress, 100));
  for (const id of COURSE_IDS) {
    const p = state[id];
    check(["not_started", "learning", "building", "tested", "completed"].includes(p.stage)
      && ["not_started", "in_progress", "skipped", "completed"].includes(p.hardwareGuideStatus)
      && count(p.lessonStep, 5) && count(p.hardwareGuideStep, 5) && strings(p.sceneClues) && strings(p.recentEdits)
      && [p.problemConfirmed, p.programValid, p.nearTestPassed, p.farTestPassed, p.rewardClaimed].every(v => typeof v === "boolean")
      && (p.completedAt === null || date(p.completedAt)) && (p.reflection === null || typeof p.reflection === "string")
      && (p.programSignature === null || typeof p.programSignature === "string"));
    check(Array.isArray(p.practiceResults) && p.practiceResults.length <= 3
      && p.practiceResults.every(result => date(result.passedAt) && typeof result.signature === "string" && result.signature));
    if (p.snapshot !== null) {
      check(p.rewardClaimed && typeof p.snapshot.signature === "string" && p.snapshot.signature);
      validateEditorWorkspace(p.snapshot.workspace, id);
    }
  }
}

function checkGrowth(data: GrowthData) {
  check(data.version === 1 && Array.isArray(data.timeline) && data.timeline.length <= MAX_GROWTH_TIMELINE);
  for (const id of COURSE_IDS) {
    const item = data.courses[id];
    check(GROWTH_EVENTS.every(event => count(item.counts[event])) && count(item.hintMaxLevel, 5)
      && (item.pendingBug === undefined || typeof item.pendingBug === "boolean"));
  }
  for (const entry of data.timeline) {
    check(date(entry.at) && COURSE_IDS.includes(entry.courseId) && GROWTH_EVENTS.includes(entry.event)
      && (entry.level === undefined || count(entry.level, 5)));
  }
}

function checkBackup(data: Backup) {
  check(data.format === "iceblock-profile" && data.version === 1);
  checkJourney(data.journey);
  checkGrowth(data.growth);
  check(Array.isArray(data.projects) && Array.isArray(data.drafts));
  const ids = new Set<string>();
  for (const { project, history } of data.projects) {
    check(typeof project.id === "string" && project.id && !ids.has(project.id) && COURSE_IDS.includes(project.courseId)
      && date(project.createdAt) && date(project.updatedAt) && typeof project.edited === "boolean");
    ids.add(project.id);
    check(Array.isArray(history) && history.length <= MAX_HISTORY);
    let last = Infinity;
    for (const item of [project, ...history]) {
      check(count(item.revision) && item.revision > 0 && item.revision < last
        && typeof item.title === "string" && item.title.trim() && item.title.length <= 32
        && typeof item.description === "string" && item.description.length <= MAX_DESCRIPTION);
      last = item.revision;
      validateEditorWorkspace(item.workspace, project.courseId);
    }
    check(history.every(item => date(item.savedAt)));
  }
  const keys = new Set<string>();
  for (const draft of data.drafts) {
    check(COURSE_IDS.includes(draft.id) && typeof draft.challenge === "boolean"
      && (draft.signature === null || typeof draft.signature === "string"));
    const key = workspaceKey(draft.id, draft.challenge);
    check(!keys.has(key) && Array.isArray((draft.workspace.blocks as { blocks?: unknown[] })?.blocks));
    keys.add(key);
    validateEditorWorkspace(draft.workspace, draft.id);
  }
}

export type ProfileIssue = {
  key: string;
  label: string;
  reason: string;
  raw: string;
};

function issue(key: string, label: string, reason: string, raw: string): ProfileIssue {
  return { key, label, reason, raw };
}

function readRaw(key: string): string | null {
  return window.localStorage.getItem(scopedKey(key));
}

function isValidWork(value: unknown) {
  return isRecord(value) && typeof value.id === "string" && typeof value.title === "string"
    && typeof value.skill === "string" && typeof value.image === "string" && date(value.completedAt);
}

function courseFieldReasons(id: string, value: unknown): string[] {
  if (!isRecord(value)) return [`${id} 不是对象`];
  const p = value;
  const reasons: string[] = [];
  if (p.stage !== undefined && !["not_started", "learning", "building", "tested", "completed"].includes(p.stage as string)) {
    reasons.push(`${id}.stage 无效`);
  }
  if (p.hardwareGuideStatus !== undefined
    && !["not_started", "in_progress", "skipped", "completed"].includes(p.hardwareGuideStatus as string)) {
    reasons.push(`${id}.hardwareGuideStatus 无效`);
  }
  for (const key of ["lessonStep", "hardwareGuideStep"]) {
    const step = p[key];
    if (step !== undefined && !(typeof step === "number" && Number.isInteger(step) && step >= 0 && step <= 5)) {
      reasons.push(`${id}.${key} 无效`);
    }
  }
  for (const key of ["sceneClues", "recentEdits"]) {
    if (p[key] !== undefined && !strings(p[key])) reasons.push(`${id}.${key} 不是文字列表`);
  }
  for (const key of ["problemConfirmed", "programValid", "nearTestPassed", "farTestPassed", "rewardClaimed"]) {
    if (p[key] !== undefined && typeof p[key] !== "boolean") reasons.push(`${id}.${key} 不是布尔值`);
  }
  if (p.completedAt !== undefined && p.completedAt !== null && !date(p.completedAt)) reasons.push(`${id}.completedAt 无效`);
  if (p.reflection !== undefined && p.reflection !== null && typeof p.reflection !== "string") {
    reasons.push(`${id}.reflection 无效`);
  }
  if (p.programSignature !== undefined && p.programSignature !== null && typeof p.programSignature !== "string") {
    reasons.push(`${id}.programSignature 无效`);
  }
  if (p.practiceResults !== undefined && (!Array.isArray(p.practiceResults) || p.practiceResults.length > 3
    || !p.practiceResults.every(item => isRecord(item) && date(item.passedAt)
      && typeof item.signature === "string" && item.signature))) {
    reasons.push(`${id}.practiceResults 无效`);
  }
  if (p.snapshot !== undefined && p.snapshot !== null && (!isRecord(p.snapshot)
    || !isRecord(p.snapshot.workspace) || typeof p.snapshot.signature !== "string" || !p.snapshot.signature)) {
    reasons.push(`${id}.snapshot 无效`);
  }
  return reasons;
}

function journeyFieldReasons(value: unknown): string[] {
  if (!isRecord(value)) return ["数据结构不是对象"];
  const raw = value;
  const reasons: string[] = [];
  if (raw.version !== undefined && raw.version !== 1) reasons.push("version 不受支持");
  if (raw.activeCourse !== undefined && !(COURSE_IDS as string[]).includes(raw.activeCourse as string)) {
    reasons.push("activeCourse 无效");
  }
  if (raw.stars !== undefined && !count(raw.stars as number)) reasons.push("stars 不是非负整数");
  if (raw.xp !== undefined && !count(raw.xp as number, 100)) reasons.push("xp 不是 0 到 100 的整数");
  if (raw.badges !== undefined && !strings(raw.badges)) reasons.push("badges 不是文字列表");
  if (raw.works !== undefined && (!Array.isArray(raw.works) || !raw.works.every(isValidWork))) {
    reasons.push("works 含有不完整的作品记录");
  }
  if (raw.profile !== undefined && raw.profile !== null
    && !(isRecord(raw.profile) && typeof raw.profile.nickname === "string"
      && count(raw.profile.avatar as number, avatars.length - 1))) {
    reasons.push("profile 格式异常");
  }
  if (raw.preferences !== undefined) {
    if (!isRecord(raw.preferences)) {
      reasons.push("preferences 不是对象");
    } else {
      const prefs = raw.preferences;
      if (prefs.favorites !== undefined
        && !(strings(prefs.favorites) && prefs.favorites.every(id => (COURSE_IDS as string[]).includes(id)))) {
        reasons.push("preferences.favorites 无效");
      }
      if (prefs.ageGroup !== undefined && !["6–9 岁", "10–15 岁"].includes(prefs.ageGroup as string)) {
        reasons.push("preferences.ageGroup 无效");
      }
      if (prefs.soundEnabled !== undefined && typeof prefs.soundEnabled !== "boolean") {
        reasons.push("preferences.soundEnabled 不是布尔值");
      }
      if (prefs.motionEnabled !== undefined && typeof prefs.motionEnabled !== "boolean") {
        reasons.push("preferences.motionEnabled 不是布尔值");
      }
      if (prefs.offlinePackProgress !== undefined && !count(prefs.offlinePackProgress as number, 100)) {
        reasons.push("preferences.offlinePackProgress 无效");
      }
    }
  }
  for (const id of COURSE_IDS) {
    if (raw[id] !== undefined) reasons.push(...courseFieldReasons(id, raw[id]));
  }
  return reasons;
}

function legacyProfileIssue(): ProfileIssue | null {
  const raw = readRaw("iceblock-profile");
  if (raw === null) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return issue("iceblock-profile", "旧版档案信息", "JSON 格式损坏，无法解析", raw);
  }
  if (!isRecord(parsed) || typeof parsed.nickname !== "string"
    || (parsed.avatar !== undefined && !count(parsed.avatar as number, avatars.length - 1))) {
    return issue("iceblock-profile", "旧版档案信息", "档案昵称或头像格式异常", raw);
  }
  return null;
}

async function collectJourney(issues: ProfileIssue[]): Promise<JourneyState> {
  const legacyIssue = legacyProfileIssue();
  if (legacyIssue) issues.push(legacyIssue);
  const raw = readRaw(JOURNEY_STORAGE_KEY);
  let parsed: unknown = createDefaultJourneyState();
  if (raw !== null) {
    try {
      parsed = JSON.parse(raw);
    } catch {
      issues.push(issue(JOURNEY_STORAGE_KEY, "学习进度", "JSON 格式损坏，无法解析", raw));
    }
  }
  const reasons = journeyFieldReasons(parsed);
  let journey = mergeJourneyState(parsed);
  if (!journey.profile && !legacyIssue) {
    const legacyRaw = readRaw("iceblock-profile");
    if (legacyRaw !== null) {
      const { profile } = mergeJourneyState({ profile: JSON.parse(legacyRaw) });
      journey = { ...journey, profile };
    }
  }
  for (const id of COURSE_IDS) {
    const progress = journey[id];
    if (!progress.snapshot) continue;
    let valid = progress.rewardClaimed && progress.snapshot.signature.length > 0;
    if (valid) {
      const { inspectProgram } = await import("../workshop/verify-program.ts");
      try {
        const workspace = validateEditorWorkspace(progress.snapshot.workspace, id);
        const result = inspectProgram(id, workspace);
        valid = result.correct && result.signature === progress.snapshot.signature;
      } catch {
        valid = false;
      }
    }
    if (!valid) {
      journey = { ...journey, [id]: { ...progress, snapshot: null } };
      reasons.push(`${id}.snapshot 无法随健康备份恢复`);
    }
  }
  if (reasons.length && raw !== null) {
    issues.push(issue(JOURNEY_STORAGE_KEY, "学习进度", "部分字段异常，已保留健康数据：" + reasons.join("、"), raw));
  }
  return journey;
}

function growthProblem(value: unknown): string | null {
  if (!isRecord(value) || value.version !== 1) return "版本或结构不兼容";
  if (!Array.isArray(value.timeline) || value.timeline.length > MAX_GROWTH_TIMELINE) return "时间线格式异常";
  if (!isRecord(value.courses)) return "课程成长数据缺失";
  for (const id of COURSE_IDS) {
    const item = value.courses[id];
    if (!isRecord(item) || !isRecord(item.counts)) return "课程成长数据格式异常";
    const counts = item.counts;
    if (!GROWTH_EVENTS.every(event => count(counts[event] as number))
      || !count(item.hintMaxLevel as number, 5)
      || (item.pendingBug !== undefined && typeof item.pendingBug !== "boolean")) {
      return "课程成长数据格式异常";
    }
  }
  for (const entry of value.timeline) {
    if (!isRecord(entry) || !date(entry.at) || !(COURSE_IDS as string[]).includes(entry.courseId as string)
      || !(GROWTH_EVENTS as unknown[]).includes(entry.event)
      || (entry.level !== undefined && !count(entry.level as number, 5))) {
      return "时间线条目格式异常";
    }
  }
  return null;
}

function collectGrowth(issues: ProfileIssue[]): GrowthData {
  const raw = readRaw(GROWTH_STORAGE_KEY);
  if (raw === null) return createEmptyGrowth();
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    issues.push(issue(GROWTH_STORAGE_KEY, "成长记录", "JSON 格式损坏，无法解析", raw));
    return createEmptyGrowth();
  }
  const problem = growthProblem(parsed);
  const growth = mergeGrowth(parsed);
  if (problem) issues.push(issue(GROWTH_STORAGE_KEY, "成长记录", problem + "，已保留可读取的成长数据", raw));
  return growth;
}

function collectDrafts(issues: ProfileIssue[]): Draft[] {
  const drafts: Draft[] = [];
  for (const id of COURSE_IDS) {
    for (const challenge of [false, true]) {
      const key = workspaceKey(id, challenge);
      const raw = readRaw(key);
      if (raw === null) continue;
      const label = `草稿：${courses[id].title}${challenge ? "（调试挑战）" : ""}`;
      let parsed: unknown;
      try {
        parsed = JSON.parse(raw);
      } catch {
        issues.push(issue(key, label, "JSON 格式损坏，无法解析", raw));
        continue;
      }
      if (!isRecord(parsed)) {
        issues.push(issue(key, label, "草稿结构损坏，不是对象", raw));
        continue;
      }
      let workspace: Record<string, unknown>;
      try {
        workspace = validateEditorWorkspace(parsed.workspace ?? parsed, id);
      } catch (error) {
        issues.push(issue(key, label, error instanceof Error ? error.message : "画布格式不正确", raw));
        continue;
      }
      let signature: string | null = null;
      if (parsed.signature !== undefined && parsed.signature !== null) {
        if (typeof parsed.signature === "string") signature = parsed.signature;
        else issues.push(issue(key, label, "草稿签名格式异常，已按未签名草稿保留画布", raw));
      }
      drafts.push({ id, challenge, workspace, signature });
    }
  }
  return drafts;
}

function projectProblem(value: unknown, expectedId: string): string | null {
  if (!isRecord(value)) return "作品数据不是对象";
  if (value.id !== expectedId) return "作品编号与存储位置不一致";
  if (!(COURSE_IDS as string[]).includes(value.courseId as string)) return "作品课程无效";
  if (!date(value.createdAt) || !date(value.updatedAt)) return "作品时间无效";
  if (typeof value.edited !== "boolean") return "作品编辑标记无效";
  if (!count(value.revision as number) || (value.revision as number) <= 0) return "作品版本号无效";
  if (typeof value.title !== "string" || !value.title.trim() || value.title.length > 32) return "作品标题无效";
  if (typeof value.description !== "string" || value.description.length > MAX_DESCRIPTION) return "作品说明无效";
  try {
    validateEditorWorkspace(value.workspace, value.courseId as CourseId);
  } catch (error) {
    return error instanceof Error ? error.message : "作品画布格式不正确";
  }
  return null;
}

function versionProblem(value: unknown, courseId: CourseId): string | null {
  if (!isRecord(value)) return "历史版本不是对象";
  if (!count(value.revision as number) || (value.revision as number) <= 0) return "历史版本号无效";
  if (typeof value.title !== "string" || !value.title.trim() || value.title.length > 32) return "历史版本标题无效";
  if (typeof value.description !== "string" || value.description.length > MAX_DESCRIPTION) return "历史版本说明无效";
  if (!date(value.savedAt)) return "历史版本时间无效";
  try {
    validateEditorWorkspace(value.workspace, courseId);
  } catch (error) {
    return error instanceof Error ? error.message : "历史版本画布格式不正确";
  }
  return null;
}

function collectProjects(issues: ProfileIssue[]): { project: Project; history: ProjectVersion[] }[] {
  const base = scopedKey(PROJECT_PREFIX);
  const storageKeys: string[] = [];
  for (let i = 0; i < window.localStorage.length; i++) {
    const key = window.localStorage.key(i);
    if (key?.startsWith(base)) storageKeys.push(key);
  }
  storageKeys.sort();
  const projectKeys = new Map<string, string>();
  const historyKeys = new Map<string, string>();
  for (const storageKey of storageKeys) {
    const logical = storageKey.slice(base.length);
    if (!logical) {
      issues.push(issue(PROJECT_PREFIX, "未知作品项", "缺少作品编号", window.localStorage.getItem(storageKey) ?? ""));
      continue;
    }
    if (logical.endsWith(":history")) {
      const id = logical.slice(0, -":history".length);
      if (!id || id.includes(":")) {
        const raw = window.localStorage.getItem(storageKey) ?? "";
        issues.push(issue(PROJECT_PREFIX + logical, "未知作品历史项", "存储键格式异常，无法识别所属作品", raw));
      } else {
        historyKeys.set(id, storageKey);
      }
    } else if (logical.includes(":")) {
      const raw = window.localStorage.getItem(storageKey) ?? "";
      issues.push(issue(PROJECT_PREFIX + logical, "未知作品项", "存储键格式异常，无法识别作品", raw));
    } else {
      projectKeys.set(logical, storageKey);
    }
  }
  const result: { project: Project; history: ProjectVersion[] }[] = [];
  const handledHistory = new Set<string>();
  for (const [id, storageKey] of projectKeys) {
    const raw = window.localStorage.getItem(storageKey) ?? "";
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      issues.push(issue(PROJECT_PREFIX + id, `自由作品（${id}）`, "JSON 格式损坏，无法解析", raw));
      continue;
    }
    const title = isRecord(parsed) && typeof parsed.title === "string" && parsed.title.trim()
      ? parsed.title.trim().slice(0, 32) : null;
    const label = `自由作品${title ? "「" + title + "」" : "（" + id + "）"}`;
    const problem = projectProblem(parsed, id);
    if (problem) {
      issues.push(issue(PROJECT_PREFIX + id, label, problem, raw));
      continue;
    }
    const project = parsed as Project;
    const history: ProjectVersion[] = [];
    const historyStorageKey = historyKeys.get(id);
    if (historyStorageKey) {
      handledHistory.add(id);
      const historyRaw = window.localStorage.getItem(historyStorageKey) ?? "";
      const historyLabel = `作品历史：${project.title}`;
      let historyParsed: unknown;
      try {
        historyParsed = JSON.parse(historyRaw);
      } catch {
        issues.push(issue(PROJECT_PREFIX + id + ":history", historyLabel, "JSON 格式损坏，无法解析", historyRaw));
        historyParsed = undefined;
      }
      if (historyParsed !== undefined) {
        if (!Array.isArray(historyParsed)) {
          issues.push(issue(PROJECT_PREFIX + id + ":history", historyLabel, "历史版本结构损坏，不是列表", historyRaw));
        } else {
          let last = project.revision;
          let dropped = 0;
          const reasons: string[] = [];
          for (const item of historyParsed) {
            if (history.length >= MAX_HISTORY) {
              dropped += 1;
              if (reasons.length < 2) reasons.push("超出最多 10 条");
              continue;
            }
            const itemProblem = versionProblem(item, project.courseId);
            if (itemProblem) {
              dropped += 1;
              if (reasons.length < 2) reasons.push(itemProblem);
              continue;
            }
            const version = item as ProjectVersion;
            if (version.revision >= last) {
              dropped += 1;
              if (reasons.length < 2) reasons.push("版本顺序异常");
              continue;
            }
            last = version.revision;
            history.push(version);
          }
          if (dropped > 0) {
            issues.push(issue(PROJECT_PREFIX + id + ":history", historyLabel,
              `有 ${dropped} 条历史版本异常已跳过（${reasons.join("；") || "格式不正确"}），健康版本仍可恢复`, historyRaw));
          }
        }
      }
    }
    result.push({ project, history });
  }
  for (const [id, storageKey] of historyKeys) {
    if (handledHistory.has(id)) continue;
    const raw = window.localStorage.getItem(storageKey) ?? "";
    const label = `作品历史（${id}）`;
    const reason = projectKeys.has(id)
      ? "对应的自由作品已损坏，历史版本无法随备份恢复"
      : "找不到对应的自由作品，历史版本无法随备份恢复";
    issues.push(issue(PROJECT_PREFIX + id + ":history", label, reason, raw));
  }
  return result;
}

async function collectHealthyProfile(): Promise<{ data: Backup; issues: ProfileIssue[] }> {
  const issues: ProfileIssue[] = [];
  const growth = collectGrowth(issues);
  const drafts = collectDrafts(issues);
  const projects = collectProjects(issues);
  const journey = await collectJourney(issues);
  return {
    data: { format: "iceblock-profile", version: 1, journey, growth, drafts, projects },
    issues,
  };
}

export async function scanProfileIssues() {
  return (await collectHealthyProfile()).issues;
}

export async function exportHealthyBackup() {
  const { data, issues } = await collectHealthyProfile();
  const text = JSON.stringify(data);
  parseBackup(text);
  return { text, issues };
}

export function parseBackup(text: string): Backup {
  if (new Blob([text]).size > MAX_BACKUP_BYTES) throw new Error("档案超过 16 MB，请选择较小的备份。");
  try {
    const data = JSON.parse(text);
    checkBackup(data);
    return data;
  } catch (error) {
    if (error instanceof SyntaxError || error instanceof TypeError) throw new Error("无法读取档案，请选择完整的 JSON 备份。");
    throw error;
  }
}

export function exportBackup() {
  const journey = loadJourneyState(true);
  const growth = localStorage.getItem(scopedKey(GROWTH_STORAGE_KEY));
  const data: Backup = {
    format: "iceblock-profile", version: 1, journey, growth: growth === null ? createEmptyGrowth() : JSON.parse(growth),
    drafts: [], projects: [],
  };
  for (const id of COURSE_IDS) {
    for (const challenge of [false, true]) {
      const raw = localStorage.getItem(scopedKey(workspaceKey(id, challenge)));
      if (raw === null) continue;
      const draft = JSON.parse(raw);
      // Older Blockly saves omitted blocks entirely for an empty canvas.
      // Normalize only the copy, leaving the original recovery prompt intact.
      const workspace = validateEditorWorkspace(draft.workspace ?? draft, id);
      data.drafts.push({ id, challenge, workspace, signature: draft.signature ?? null });
    }
  }
  const base = scopedKey(PROJECT_PREFIX);
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (!key?.startsWith(base) || key.endsWith(":history")) continue;
    const project = JSON.parse(localStorage.getItem(key) ?? "null");
    check(project && key === base + project.id);
    data.projects.push({ project, history: JSON.parse(localStorage.getItem(key + ":history") ?? "[]") });
  }
  const text = JSON.stringify(data);
  parseBackup(text);
  return text;
}

async function verifyPrograms(data: Backup) {
  const { inspectProgram } = await import("../workshop/verify-program.ts");
  let journey = data.journey;
  const drafts = data.drafts.map(draft => {
    const result = inspectProgram(draft.id, draft.workspace);
    if (!draft.challenge) {
      const current = journey[draft.id];
      const valid = result.signature !== null;
      if (!result.correct && (current.nearTestPassed || current.farTestPassed)) {
        journey = updateProgramValidity(journey, false, null, draft.id);
      }
      journey = updateProgramValidity(journey, valid, result.signature, draft.id);
    }
    return { ...draft, signature: result.signature };
  });
  for (const id of COURSE_IDS) {
    const snapshot = journey[id].snapshot;
    if (snapshot) {
      const result = inspectProgram(id, snapshot.workspace);
      check(result.correct && result.signature === snapshot.signature);
    }
    if (!drafts.some(draft => draft.id === id && !draft.challenge) && journey[id].programSignature) {
      journey = updateProgramValidity(journey, false, null, id);
    }
  }
  return { journey, drafts };
}

export async function restoreBackup(data: Backup, name: string) {
  checkBackup(data);
  const nickname = name.trim();
  if (nickname.length < 2 || nickname.length > 10) throw new Error("请填写 2 到 10 个字的新昵称。");
  const { journey, drafts } = await verifyPrograms(data);
  if (listProfiles(JOURNEY_STORAGE_KEY).some(item => item.nickname === nickname)) throw new Error("昵称已使用，请换一个昵称。");
  const records = new Map<string, string>();
  records.set(GROWTH_STORAGE_KEY, JSON.stringify(data.growth));
  for (const { id, challenge, workspace, signature } of drafts) {
    records.set(workspaceKey(id, challenge), JSON.stringify({ workspace, signature }));
  }
  for (const { project, history } of data.projects) {
    const id = crypto.randomUUID();
    records.set(PROJECT_PREFIX + id, JSON.stringify({ ...project, id }));
    if (history.length) records.set(PROJECT_PREFIX + id + ":history", JSON.stringify(history));
  }
  const profile = { nickname, avatar: data.journey.profile?.avatar ?? 0 };
  createProfile(JOURNEY_STORAGE_KEY, { ...journey, profile }, records);
}
