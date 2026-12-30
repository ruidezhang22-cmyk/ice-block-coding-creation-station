import type { Course, CourseId } from "../../data/courses.ts";
import { profileForCourse, resolveCourse } from "./blocks.ts";
import { complementaryCondition, findCounterexample, resolveThenAction } from "./runtime.ts";
import { getHint } from "./tutor.ts";
import type { Program } from "./types";

export type AgeGroup = "6–9 岁" | "10–15 岁";
export type PracticeKind = "correct" | "brightness" | "wait" | "complement";

export type PracticeExercise = {
  id: string;
  title: string;
  goal: string;
  kind: PracticeKind;
  minBrightness?: number;
  minWait?: number;
  maxWait?: number;
};

export type PracticeGuide = {
  badge: string;
  steps: string[];
  tip: string;
};

export const PRACTICE_PLANS: Record<CourseId, PracticeExercise[]> = {
  nightlight: [
    {
      id: "nightlight-1",
      title: "修好边界",
      goal: "让距离小于 30 厘米时亮灯、其他时候关灯，并通过全部距离检查。",
      kind: "correct",
    },
    {
      id: "nightlight-2",
      title: "更亮的灯",
      goal: "保持判断正确，把“点亮小夜灯”的亮度调到 90% 或更高。",
      kind: "brightness",
      minBrightness: 90,
    },
    {
      id: "nightlight-3",
      title: "相反的条件",
      goal: "把条件改成“距离大于 29 厘米”，并把“那么/否则”里的动作对调，让程序效果不变。",
      kind: "complement",
    },
  ],
  alarm: [
    {
      id: "alarm-1",
      title: "准时响铃",
      goal: "满 30 分钟就响铃、之前静音，并通过全部时间检查。",
      kind: "correct",
    },
    {
      id: "alarm-2",
      title: "灵敏的闹钟",
      goal: "保持判断正确，把“等待”改成 0.5 秒或更短，让闹钟更快重新看时间。",
      kind: "wait",
      maxWait: 0.5,
    },
    {
      id: "alarm-3",
      title: "相反的条件",
      goal: "把条件改成“时间小于 30 分钟”，并把“那么/否则”里的动作对调，让程序效果不变。",
      kind: "complement",
    },
  ],
  fan: [
    {
      id: "fan-1",
      title: "按温度调速",
      goal: "温度大于 25 ℃ 时高速转动，其他时候低速转动，并通过全部温度检查。",
      kind: "correct",
    },
    {
      id: "fan-2",
      title: "相反的条件",
      goal: "把条件改成“温度小于 26 ℃”，并把“那么/否则”里的动作对调，让程序效果不变。",
      kind: "complement",
    },
    {
      id: "fan-3",
      title: "慢慢观察",
      goal: "保持判断正确，把“等待”改成 2 秒或更长，让风车每 2 秒再观察一次。",
      kind: "wait",
      minWait: 2,
    },
  ],
};

function opWord(op: "LT" | "GT"): string {
  return op === "LT" ? "小于" : "大于";
}

function conditionPhrase(course: Course, op: "LT" | "GT", threshold: number): string {
  const profile = profileForCourse(course);
  return `${profile.sensor}${opWord(op)}${threshold}${course.unit}`;
}

function boundaryValues(course: Course) {
  return {
    onValue: course.operator === "LT" ? course.threshold - 1 : course.threshold + 1,
    offValue: course.threshold,
  };
}

export function practiceExercises(course?: Course): PracticeExercise[] {
  return PRACTICE_PLANS[resolveCourse(course).id];
}

export function checkPractice(exercise: PracticeExercise, program: Program | null, course?: Course): boolean {
  if (!program) return false;
  const active = resolveCourse(course);
  if (findCounterexample(program, active) !== null) return false;
  switch (exercise.kind) {
    case "correct":
      return true;
    case "brightness":
      return Number.isFinite(program.brightness) && program.brightness >= (exercise.minBrightness ?? 0);
    case "wait": {
      if (!Number.isFinite(program.waitSeconds)) return false;
      if (exercise.minWait !== undefined && program.waitSeconds < exercise.minWait) return false;
      if (exercise.maxWait !== undefined && program.waitSeconds > exercise.maxWait) return false;
      return true;
    }
    case "complement": {
      const complement = complementaryCondition(active);
      return (
        program.operator === complement.operator &&
        program.threshold === complement.threshold &&
        resolveThenAction(program) === "off"
      );
    }
    default:
      return false;
  }
}

export function practiceStatus(
  exercises: PracticeExercise[],
  index: number,
  program: Program | null,
  course?: Course,
): boolean[] {
  return exercises.map((exercise, position) => (
    position < index || (position === index && checkPractice(exercise, program, course))
  ));
}

export function practiceGuide(exercise: PracticeExercise, course?: Course, ageGroup: AgeGroup = "6–9 岁"): PracticeGuide {
  const active = resolveCourse(course);
  const profile = profileForCourse(active);
  const young = ageGroup === "6–9 岁";
  const standard = conditionPhrase(active, active.operator, active.threshold);
  const complement = complementaryCondition(active);
  const complementText = conditionPhrase(active, complement.operator, complement.threshold);
  const { onValue, offValue } = boundaryValues(active);
  const badge = young ? "6–9 岁 · 跟着步骤做" : "10–15 岁 · 先想一想";
  let steps: string[];
  let tip: string;

  switch (exercise.kind) {
    case "correct":
      steps = young ? [
        "点小冰的求助按钮，从第 1 级提示开始看。",
        "检查积木顺序：当程序开始 → 一直重复 → 如果……否则…… → 等待。",
        `运行前先猜一猜，再拖动${active.input}滑块测试两个场景。`,
      ] : [
        `先运行一次，找出${profile.subject}反应不对的${active.input}。`,
        `想一想：条件应该是“${standard}”吗？“那么”和“否则”里的动作放对了吗？`,
        `修好后用 ${onValue} ${active.unit}和 ${offValue} ${active.unit}验证两种场景。`,
      ];
      tip = young ? "慢慢来，每改一块积木就运行看看。" : "先找出反例，再针对反例修改条件或分支。";
      break;
    case "brightness": {
      const min = exercise.minBrightness ?? 90;
      steps = young ? [
        "找到红色的“点亮小夜灯”积木。",
        `把“亮度”后面的数字改成 ${min} 或更大。`,
        "点“运行”，看看灯是不是更亮了。",
      ] : [
        `判断已经正确。想一想：${profile.onLabel}里的哪个数字控制亮度？`,
        `把它调到 ${min}% 以上，同时保持条件判断不变。`,
        "改完再运行两种距离，确认程序仍然通过。",
      ];
      tip = young ? "数字点一下就能修改。" : "亮度是输出参数，不会改变条件判断。";
      break;
    }
    case "wait": {
      const target = exercise.maxWait !== undefined ? `${exercise.maxWait} 秒或更短` : `${exercise.minWait} 秒或更长`;
      steps = young ? [
        "找到蓝色的“等待”积木。",
        `把秒数改成 ${target}。`,
        "再运行一次，确认判断还是正确的。",
      ] : [
        `想一想：观察节奏由哪块积木决定？把它改成 ${target}。`,
        `保持条件“${standard}”和两个分支动作不变。`,
        "重新运行两种场景，确认没有破坏判断。",
      ];
      tip = young ? "等待太长或太短都会让设备反应变慢或太快。" : "等待只影响重新观察的间隔，不影响判断对错。";
      break;
    }
    case "complement":
    default:
      steps = young ? [
        `把条件里的“${opWord(active.operator)}”换成“${opWord(complement.operator)}”，数字改成 ${complement.threshold}。`,
        "把“那么”和“否则”里的两块动作积木互换。",
        `运行 ${onValue} ${active.unit}和 ${offValue} ${active.unit}，确认效果和原来一样。`,
      ] : [
        `目标条件“${standard}”的反面是什么？试着写成“${complementText}”。`,
        "条件反过来了，分支要怎么处理才能保持效果不变？",
        `改好后用边界值 ${onValue} ${active.unit}和 ${offValue} ${active.unit}验证。`,
      ];
      tip = young ? "条件反过来，分支也要跟着对调，两次反过来效果才一样。" : "注意：互补条件本身不是目标条件，必须配合分支对调，整个程序效果才和标准写法一样。";
      break;
  }

  return { badge, steps, tip };
}

export function practiceHint(
  exercise: PracticeExercise,
  program: Program | null,
  error: string,
  distance: number,
  course?: Course,
  ageGroup: AgeGroup = "6–9 岁",
): string {
  const active = resolveCourse(course);
  const profile = profileForCourse(active);
  const young = ageGroup === "6–9 岁";

  if (!program) {
    const message = error.trim();
    if (message) {
      return young
        ? `程序还不能运行：${message} 先点“新手操作”看看怎么接积木。`
        : `先修好连接问题：${message}`;
    }
    return "先把积木接完整，再回来挑战这一关。";
  }

  if (checkPractice(exercise, program, active)) return "本关已经通过！可以继续下一步了。";

  if (findCounterexample(program, active) !== null) {
    const base = getHint(program, error, young ? 4 : 2, distance, active);
    return young ? `先让程序通过全部检查：${base}` : `先想一想程序为什么没通过：${base}`;
  }

  switch (exercise.kind) {
    case "correct":
      return "这一关已经通过啦，去试试下一关吧！";
    case "brightness": {
      const min = exercise.minBrightness ?? 90;
      return young
        ? `判断已经对了！找到“${profile.onLabel}”积木，把亮度数字改到 ${min} 或更大。`
        : `判断正确了。观察“${profile.onLabel}”积木里的亮度数字，把它调到 ${min}% 以上。`;
    }
    case "wait": {
      const target = exercise.maxWait !== undefined ? `${exercise.maxWait} 秒或更短` : `${exercise.minWait} 秒或更长`;
      return young
        ? `判断已经对了！找到“等待”积木，把秒数改成 ${target}。`
        : `判断正确了。想一想：哪块积木决定重新观察的间隔？把它改成 ${target}。`;
    }
    case "complement":
    default: {
      const complement = complementaryCondition(active);
      const complementText = conditionPhrase(active, complement.operator, complement.threshold);
      return young
        ? `判断已经对了！把条件改成“${complementText}”，再把“那么”和“否则”里的动作互换。`
        : `判断正确了。要让条件变成“${complementText}”还能保持效果，条件成立时应该走哪条分支？把“那么”和“否则”里的动作对调试试。`;
    }
  }
}
