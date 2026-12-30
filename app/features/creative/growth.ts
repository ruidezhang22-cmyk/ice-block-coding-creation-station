import { GROWTH_STORAGE_KEY, scopedKey } from "../journey/scope.ts";
import { courses } from "../../data/courses.ts";
import type { CourseId } from "../../data/courses.ts";
import { COURSE_IDS, completedCourses } from "../journey/journey-state.ts";
import type { JourneyState } from "../journey/journey-state.ts";

export type GrowthEvent = "hint" | "bugFixed" | "prediction" | "creativeRun";

export const GROWTH_EVENTS: GrowthEvent[] = ["hint", "bugFixed", "prediction", "creativeRun"];
export { GROWTH_STORAGE_KEY };
export const GROWTH_EVENT_NAME = "iceblock-growth-change";
export const MAX_GROWTH_TIMELINE = 100;
const MAX_HINT_LEVEL = 5;

export type GrowthEventCounts = {
  hint: number;
  bugFixed: number;
  prediction: number;
  creativeRun: number;
};

export type CourseGrowth = {
  pendingBug?: boolean;
  counts: GrowthEventCounts;
  hintMaxLevel: number;
};

export type GrowthRecordEvent = {
  at: string;
  courseId: CourseId;
  event: GrowthEvent;
  level?: number;
};

export type GrowthData = {
  version: 1;
  courses: Record<CourseId, CourseGrowth>;
  timeline: GrowthRecordEvent[];
};

export type GrowthProject = {
  id: string;
  title: string;
  courseId: CourseId;
  updatedAt: string;
  description: string;
  edited: boolean;
};

export type GrowthDimensionId = "logic" | "decomposition" | "debugging" | "creativity" | "independent" | "expression";

export type GrowthDimension = {
  id: GrowthDimensionId;
  name: string;
  icon: string;
  tagline: string;
  score: number;
  evidence: string[];
  advice: string;
  parentTip: string;
  note?: string;
};

export type GrowthTimelineItem = {
  key: string;
  at: string;
  kind: "event" | "completed" | "project";
  title: string;
  detail: string;
};

export type CompletedGrowthCourse = {
  id: CourseId;
  title: string;
  badge: string;
  skill: string;
  reflection: string | null;
  completedAt: string | null;
};

export type GrowthSummary = {
  dimensions: GrowthDimension[];
  completed: CompletedGrowthCourse[];
  projects: GrowthProject[];
  timeline: GrowthTimelineItem[];
  counts: GrowthEventCounts & { hintMaxLevel: number };
  totals: {
    clues: number;
    confirmed: number;
    testsPassed: number;
    validPrograms: number;
    reflections: number;
    describedProjects: number;
    editedProjects: number;
    startedCourses: number;
  };
  hasActivity: boolean;
  hasGrowthRecord: boolean;
  isLegacySave: boolean;
};

function emptyCounts(): GrowthEventCounts {
  return { hint: 0, bugFixed: 0, prediction: 0, creativeRun: 0 };
}

export function createEmptyGrowth(): GrowthData {
  const perCourse = () => ({ counts: emptyCounts(), hintMaxLevel: 0 });
  return {
    version: 1,
    courses: {
      nightlight: perCourse(),
      alarm: perCourse(),
      fan: perCourse(),
    },
    timeline: [],
  };
}

function isCourseId(value: unknown): value is CourseId {
  return typeof value === "string" && (COURSE_IDS as string[]).includes(value);
}

function isGrowthEvent(value: unknown): value is GrowthEvent {
  return typeof value === "string" && (GROWTH_EVENTS as string[]).includes(value);
}

function normalizeCount(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0 && value <= Number.MAX_SAFE_INTEGER ? Math.floor(value) : 0;
}

function normalizeHintLevel(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return Math.min(MAX_HINT_LEVEL, Math.max(1, Math.round(value)));
}

function normalizeStoredLevel(value: unknown): number | null {
  return normalizeHintLevel(value);
}

export function mergeGrowth(value: unknown): GrowthData {
  const empty = createEmptyGrowth();
  if (!value || typeof value !== "object" || Array.isArray(value)) return empty;
  const raw = value as Record<string, unknown>;
  const rawCourses =
    raw.courses && typeof raw.courses === "object" && !Array.isArray(raw.courses)
      ? (raw.courses as Record<string, unknown>)
      : {};

  for (const id of COURSE_IDS) {
    const entry = rawCourses[id];
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) continue;
    const record = entry as Record<string, unknown>;
    const rawCounts =
      record.counts && typeof record.counts === "object" && !Array.isArray(record.counts)
        ? (record.counts as Record<string, unknown>)
        : {};
    empty.courses[id] = {
      ...(record.pendingBug === true ? { pendingBug: true } : {}),
      counts: {
        hint: normalizeCount(rawCounts.hint),
        bugFixed: normalizeCount(rawCounts.bugFixed),
        prediction: normalizeCount(rawCounts.prediction),
        creativeRun: normalizeCount(rawCounts.creativeRun),
      },
      hintMaxLevel: Math.min(MAX_HINT_LEVEL, normalizeCount(record.hintMaxLevel)),
    };
  }

  if (Array.isArray(raw.timeline)) {
    const timeline: GrowthRecordEvent[] = [];
    for (const item of raw.timeline) {
      if (!item || typeof item !== "object" || Array.isArray(item)) continue;
      const record = item as Record<string, unknown>;
      if (!isCourseId(record.courseId) || !isGrowthEvent(record.event)) continue;
      if (typeof record.at !== "string" || Number.isNaN(Date.parse(record.at))) continue;
      const normalized: GrowthRecordEvent = {
        at: record.at,
        courseId: record.courseId,
        event: record.event,
      };
      if (record.event === "hint") {
        const level = normalizeStoredLevel(record.level);
        if (level !== null) normalized.level = level;
      }
      timeline.push(normalized);
    }
    empty.timeline = timeline.slice(-MAX_GROWTH_TIMELINE);
  }

  return empty;
}

export function loadGrowth(): GrowthData {
  if (typeof window === "undefined") return createEmptyGrowth();
  try {
    const saved = window.localStorage.getItem(scopedKey(GROWTH_STORAGE_KEY));
    if (!saved) return createEmptyGrowth();
    return mergeGrowth(JSON.parse(saved));
  } catch {
    return createEmptyGrowth();
  }
}

function saveGrowth(data: GrowthData): boolean {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.setItem(scopedKey(GROWTH_STORAGE_KEY), JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

function notifyGrowthChanged() {
  if (typeof window === "undefined") return;
  if (typeof window.dispatchEvent !== "function" || typeof Event !== "function") return;
  try {
    window.dispatchEvent(new Event(GROWTH_EVENT_NAME));
  } catch {
    // Event dispatching is a convenience for open panels; never fail recording.
  }
}

export function recordGrowth(id: CourseId, event: GrowthEvent, level?: number): void {
  if (!isCourseId(id) || !isGrowthEvent(event)) return;
  const growth = loadGrowth();
  const current = growth.courses[id];
  const nextCourse: CourseGrowth = {
    ...(current.pendingBug && event !== "bugFixed" ? { pendingBug: true } : {}),
    counts: { ...current.counts, [event]: current.counts[event] + 1 },
    hintMaxLevel: current.hintMaxLevel,
  };

  const nextEvent: GrowthRecordEvent = {
    at: new Date().toISOString(),
    courseId: id,
    event,
  };
  if (event === "hint") {
    const normalized = normalizeHintLevel(level);
    if (normalized !== null) {
      nextEvent.level = normalized;
      nextCourse.hintMaxLevel = Math.max(nextCourse.hintMaxLevel, normalized);
    }
  }

  const next: GrowthData = {
    version: 1,
    courses: { ...growth.courses, [id]: nextCourse },
    timeline: [...growth.timeline, nextEvent].slice(-MAX_GROWTH_TIMELINE),
  };
  if (saveGrowth(next)) notifyGrowthChanged();
}

// The challenge draft survives a reload. Keep its pending fix with the
// same course, and consume it in the same write as the completion event.
export function trackChallenge(id: CourseId, hasBug: boolean, passed: boolean) {
  const growth = loadGrowth();
  if (hasBug && !growth.courses[id].pendingBug) {
    growth.courses[id].pendingBug = true;
    saveGrowth(growth);
  } else if (!hasBug && passed && growth.courses[id].pendingBug) {
    recordGrowth(id, "bugFixed");
  }
}

export function clearGrowth(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(scopedKey(GROWTH_STORAGE_KEY));
  } catch {
    // Ignore storage access errors during reset.
  }
  notifyGrowthChanged();
}

function eventTitle(event: GrowthRecordEvent): string {
  switch (event.event) {
    case "hint":
      return event.level ? `看了第 ${event.level} 级提示` : "查看了一次提示";
    case "bugFixed":
      return "修好了一个程序问题";
    case "prediction":
      return "运行前先做了预测";
    case "creativeRun":
      return "运行了一次自由创作作品";
  }
}

function timestamp(value: string): number {
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? 0 : parsed;
}

export function summarizeGrowth(
  growth: GrowthData,
  state: JourneyState,
  projects: GrowthProject[],
): GrowthSummary {
  const safeProjects: GrowthProject[] = Array.isArray(projects)
    ? projects.filter((item): item is GrowthProject =>
        !!item && typeof item === "object" && typeof item.id === "string" && isCourseId(item.courseId))
    : [];

  const counts: GrowthEventCounts & { hintMaxLevel: number } = { ...emptyCounts(), hintMaxLevel: 0 };
  for (const id of COURSE_IDS) {
    const course = growth.courses[id];
    if (!course) continue;
    counts.hint += normalizeCount(course.counts.hint);
    counts.bugFixed += normalizeCount(course.counts.bugFixed);
    counts.prediction += normalizeCount(course.counts.prediction);
    counts.creativeRun += normalizeCount(course.counts.creativeRun);
    counts.hintMaxLevel = Math.max(counts.hintMaxLevel, Math.min(MAX_HINT_LEVEL, normalizeCount(course.hintMaxLevel)));
  }

  let clues = 0;
  let confirmed = 0;
  let testsPassed = 0;
  let validPrograms = 0;
  let startedCourses = 0;
  let reflections = 0;
  for (const id of COURSE_IDS) {
    const progress = state?.[id];
    if (!progress) continue;
    const courseClues = Array.isArray(progress.sceneClues) ? progress.sceneClues.length : 0;
    clues += courseClues;
    if (progress.problemConfirmed) confirmed += 1;
    if (progress.nearTestPassed) testsPassed += 1;
    if (progress.farTestPassed) testsPassed += 1;
    if (progress.programValid && progress.nearTestPassed && progress.farTestPassed) validPrograms += 1;
    if (progress.stage !== "not_started" || courseClues > 0) startedCourses += 1;
    if (typeof progress.reflection === "string" && progress.reflection.trim()) reflections += 1;
  }

  const completed: CompletedGrowthCourse[] = completedCourses(state).map((course) => {
    const progress = state[course.id];
    const reflection = progress?.reflection;
    return {
      id: course.id,
      title: course.title,
      badge: course.badge,
      skill: course.skill,
      reflection: typeof reflection === "string" && reflection.trim() ? reflection.trim() : null,
      completedAt: typeof progress?.completedAt === "string" && progress.completedAt ? progress.completedAt : null,
    };
  });

  const editedProjects = safeProjects.filter((item) => item.edited === true).length;
  const describedProjects = safeProjects.filter(
    (item) => typeof item.description === "string" && item.description.trim().length > 0,
  ).length;

  const dimensions: GrowthDimension[] = [];

  // 逻辑：把输入、条件和结果连起来，有课程验证、预测或创作运行才记证据。
  {
    const evidence: string[] = [];
    if (completed.length > 0) evidence.push(`完成 ${completed.length} 门课程`);
    if (validPrograms > 0) evidence.push(`${validPrograms} 个程序验证通过`);
    if (counts.prediction > 0) evidence.push(`运行前预测 ${counts.prediction} 次`);
    if (counts.creativeRun > 0) evidence.push(`自由创作运行 ${counts.creativeRun} 次`);
    const score = Math.min(4, completed.length * 2 + validPrograms + (counts.prediction > 0 ? 1 : 0));
    dimensions.push({
      id: "logic",
      name: "逻辑",
      icon: "◇",
      tagline: "找到输入、条件和结果之间的关系",
      score,
      evidence,
      advice:
        completed.length === 0
          ? "从一门课开始，先找出输入和输出，再想想它们之间怎样互相影响。"
          : counts.prediction === 0
            ? "下次运行前先猜一猜结果，再对照实际输出，逻辑会越来越清楚。"
            : "试着改一个数值或条件，说说程序为什么会这样变化。",
      parentTip: "可以请孩子解释：程序里哪个部分决定了结果？",
    });
  }

  // 问题分解：用场景线索、确认的问题和完成的课程作为证据。
  {
    const evidence: string[] = [];
    if (clues > 0) evidence.push(`找到 ${clues} 条场景线索`);
    if (confirmed > 0) evidence.push(`确认 ${confirmed} 个要解决的问题`);
    if (completed.length > 0) evidence.push(`完成 ${completed.length} 门完整任务`);
    const score = Math.min(4, (clues > 0 ? 1 : 0) + (confirmed > 0 ? 1 : 0) + completed.length);
    dimensions.push({
      id: "decomposition",
      name: "问题分解",
      icon: "⌁",
      tagline: "把大问题拆成看得懂的小线索",
      score,
      evidence,
      advice:
        score === 0
          ? "遇到任务先别急着搭积木，找一找场景里缺了什么、谁需要帮助。"
          : confirmed === 0
            ? "线索找到后，试着用一句话说出“我要解决什么问题”。"
            : "把任务拆成“先找线索、再定问题、最后搭程序”三步，看看哪一步最花时间。",
      parentTip: "可以问：这件事里，哪一小部分是你最先弄明白的？",
    });
  }

  // 调试：只统计真实的修问题记录和模拟测试结果，提示次数仅展示为求助过程。
  {
    const evidence: string[] = [];
    if (counts.bugFixed > 0) evidence.push(`修好程序问题 ${counts.bugFixed} 次`);
    if (testsPassed > 0) evidence.push(`通过模拟测试 ${testsPassed} 次`);
    if (counts.hint > 0) {
      const levelText = counts.hintMaxLevel > 0 ? `（最高第 ${counts.hintMaxLevel} 级）` : "";
      evidence.push(`查看提示 ${counts.hint} 次${levelText}`);
    }
    const score = Math.min(4, Math.min(3, counts.bugFixed) + (testsPassed > 0 ? 1 : 0));
    dimensions.push({
      id: "debugging",
      name: "调试",
      icon: "⟳",
      tagline: "对照预测和实际输出找原因",
      score,
      evidence,
      advice:
        counts.bugFixed === 0 && testsPassed === 0
          ? "程序没按预期运行时，先把实际输出和预测比一比，再只改一个地方试试。"
          : testsPassed < 2
            ? "除了常用的例子，再试一个靠近边界的数值，看看程序是不是也通过。"
            : "把一次修问题的经过讲出来：原来哪里不对？改了哪一块？",
      parentTip: "可以问：出错的时候，你是怎么发现原因的？",
    });
  }

  // 创造：只统计作品、作品修改和自由创作运行。
  {
    const evidence: string[] = [];
    if (safeProjects.length > 0) evidence.push(`自由创作 ${safeProjects.length} 件作品`);
    if (editedProjects > 0) evidence.push(`其中 ${editedProjects} 件有修改痕迹`);
    if (counts.creativeRun > 0) evidence.push(`运行自己的作品 ${counts.creativeRun} 次`);
    const score = Math.min(
      4,
      (safeProjects.length > 0 ? 1 : 0) +
        (editedProjects > 0 ? 1 : 0) +
        (counts.creativeRun > 0 ? 1 : 0) +
        (safeProjects.length >= 3 ? 1 : 0),
    );
    dimensions.push({
      id: "creativity",
      name: "创造",
      icon: "✦",
      tagline: "把自己的想法做成能运行的作品",
      score,
      evidence,
      advice:
        score === 0
          ? "去作品工坊试一试：可以空白开始、用模板，或复制已经完成的课程作品继续改。"
          : counts.creativeRun === 0
            ? "打开自己的作品运行一次，看看实际输出是不是你想要的效果。"
            : "给作品加一个说明，或者把想法改成和原来不一样的效果。",
      parentTip: "可以问：你最想让这件作品帮谁做什么？",
    });
  }

  // 独立学习：只展示学习过程，不判断是否独自完成；提示记录不作为扣分。
  {
    const evidence: string[] = [];
    if (startedCourses > 0) evidence.push(`开始学习 ${startedCourses} 门课程`);
    if (clues > 0) evidence.push(`发现场景线索 ${clues} 条`);
    if (confirmed > 0) evidence.push(`确认问题 ${confirmed} 个`);
    if (counts.hint > 0) evidence.push(`查看提示 ${counts.hint} 次`);
    const score = Math.min(4, startedCourses + (confirmed > 0 ? 1 : 0) + (completed.length > 0 ? 1 : 0));
    dimensions.push({
      id: "independent",
      name: "独立学习",
      icon: "◈",
      tagline: "先想再试，也学会找帮助",
      score,
      evidence,
      advice:
        counts.hint === 0 && startedCourses > 0
          ? "已经留下学习记录；试试先写下自己的猜想，再动手验证。"
          : "先自己想一想，再看提示；看了提示也没关系，它记录的是你当时怎样找办法。",
      parentTip: "别把提示次数当扣分项，可以问：“你当时是怎么想到这个办法的？”",
      note: "这里只记录学习过程，不评价孩子是否靠自己完成。",
    });
  }

  // 表达：用课程反思和作品说明作为证据。
  {
    const evidence: string[] = [];
    if (reflections > 0) evidence.push(`写下 ${reflections} 段课程反思`);
    if (describedProjects > 0) evidence.push(`为 ${describedProjects} 件作品写了说明`);
    const score = Math.min(4, reflections + Math.min(2, describedProjects) + (reflections >= 2 ? 1 : 0));
    dimensions.push({
      id: "expression",
      name: "表达",
      icon: "✎",
      tagline: "用反思和说明讲清自己的想法",
      score,
      evidence,
      advice:
        score === 0
          ? "完成课程后写一句自己的发现，或者给作品加一句说明。"
          : reflections === 0
            ? "下次完成课程时，用自己的话说说“我发现了什么”。"
            : "试着说出这件作品帮助了谁，以及你为什么要这样设计。",
      parentTip: "可以问：如果讲给朋友听，你会怎么介绍自己的作品？",
    });
  }

  const timeline: GrowthTimelineItem[] = [];
  growth.timeline.forEach((event, index) => {
    const course = courses[event.courseId];
    timeline.push({
      key: `event-${index}-${event.at}-${event.event}`,
      at: event.at,
      kind: "event",
      title: eventTitle(event),
      detail: course ? course.title : event.courseId,
    });
  });
  for (const item of completed) {
    if (!item.completedAt || Number.isNaN(Date.parse(item.completedAt))) continue;
    timeline.push({
      key: `completed-${item.id}`,
      at: item.completedAt,
      kind: "completed",
      title: `完成《${item.title}》`,
      detail: item.reflection ? `获得${item.badge} · 反思：${item.reflection}` : `获得${item.badge}`,
    });
  }
  for (const project of safeProjects) {
    if (!project.updatedAt || Number.isNaN(Date.parse(project.updatedAt))) continue;
    const course = courses[project.courseId];
    const title = project.title.trim() || "未命名作品";
    const description = project.description.trim();
    timeline.push({
      key: `project-${project.id}`,
      at: project.updatedAt,
      kind: "project",
      title: `作品《${title}》${project.edited ? "有修改" : "已保存"}`,
      detail: description
        ? `${course ? course.title : project.courseId} · ${description}`
        : `${course ? course.title : project.courseId} · 还没有写作品说明`,
    });
  }
  timeline.sort((a, b) => timestamp(b.at) - timestamp(a.at));

  const totalEvents = counts.hint + counts.bugFixed + counts.prediction + counts.creativeRun;
  const hasActivity =
    completed.length > 0 ||
    safeProjects.length > 0 ||
    totalEvents > 0 ||
    startedCourses > 0 ||
    clues > 0 ||
    confirmed > 0 ||
    testsPassed > 0;

  return {
    dimensions,
    completed,
    projects: safeProjects,
    timeline,
    counts,
    totals: {
      clues,
      confirmed,
      testsPassed,
      validPrograms,
      reflections,
      describedProjects,
      editedProjects,
      startedCourses,
    },
    hasActivity,
    hasGrowthRecord: totalEvents > 0,
    isLegacySave: completed.length > 0 && totalEvents === 0,
  };
}
