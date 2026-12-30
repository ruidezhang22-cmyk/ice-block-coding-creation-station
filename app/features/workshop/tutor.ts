import type { Course } from "../../data/courses.ts";
import { NIGHTLIGHT_COURSE, profileForCourse, resolveCourse } from "./blocks.ts";
import { actionAt, complementaryCondition, conditionAt, findCounterexample, resolveThenAction, targetActionFor } from "./runtime.ts";
import type { Program } from "./types";

type Action = "on" | "off";
type Prediction = "on" | "off" | "unsure";

function opWord(op: "LT" | "GT"): string {
  return op === "LT" ? "小于" : "大于";
}

function expectedThresholdFor(operator: "LT" | "GT", course: Course): number {
  if (operator === course.operator) return course.threshold;
  return complementaryCondition(course).threshold;
}

function boundaryValues(course: Course) {
  return {
    onValue: course.operator === "LT" ? course.threshold - 1 : course.threshold + 1,
    offValue: course.threshold,
  };
}

function conditionBlockPhrase(course: Course, op: "LT" | "GT", threshold: number): string {
  const profile = profileForCourse(course);
  return `${profile.sensor}${opWord(op)}${threshold}${course.unit}`;
}

function standardConditionPhrase(course: Course): string {
  return conditionBlockPhrase(course, course.operator, course.threshold);
}

function complementaryConditionPhrase(course: Course): string {
  const complement = complementaryCondition(course);
  return conditionBlockPhrase(course, complement.operator, complement.threshold);
}

function isComplementaryProgram(program: Program, course: Course): boolean {
  const complement = complementaryCondition(course);
  return (
    program.operator === complement.operator &&
    program.threshold === complement.threshold &&
    resolveThenAction(program) === "off"
  );
}

function isWrongAt(program: Program, value: number, course: Course): boolean {
  return actionAt(program, value) !== targetActionFor(value, course);
}

function clampLevel(level: number): number {
  if (!Number.isFinite(level)) return 0;
  return Math.min(5, Math.max(0, Math.round(level)));
}

type CompileTarget = {
  think: string;
  highlight: string;
  partial: string;
  full: string;
};

function compileTargetFor(error: string, course: Course): CompileTarget {
  const profile = profileForCourse(course);
  const standard = standardConditionPhrase(course);
  if (/一直重复/.test(error)) {
    return {
      think: `程序要一直观察${profile.sensor}，哪块积木能让它重复执行？`,
      highlight: "请找到高亮的“一直重复”积木，看看里面是不是放着“如果……否则……”，后面再接“等待”。",
      partial: "在“当程序开始”下面接“一直重复”，把“如果……否则……”放进“一直重复”的大嘴里。",
      full: `完整顺序是：当程序开始 → 一直重复 [如果（${standard}）那么${profile.onLabel}，否则${profile.offLabel} → 等待1秒]。拼好后请你自己再运行一次！`,
    };
  }
  if (/等待/.test(error)) {
    return {
      think: "一直重复跑得很快，是不是该让传感器喘口气？",
      highlight: "请找到高亮的“等待”积木，把它接在“如果……否则……”后面。",
      partial: "在判断后面接一块“等待 1 秒”，而且“等待”后面不要再接别的积木。",
      full: "完整顺序是：如果……否则…… 后面接“等待 1 秒”。请你自己把它接好，再试一次！",
    };
  }
  if (/那么|否则|灯光|点亮|关闭|响铃|铃声|高速|低速|动作/.test(error)) {
    return {
      think: `条件成立时走“那么”，不成立时走“否则”。两边分别该放“${profile.onLabel}”还是“${profile.offLabel}”？`,
      highlight: `请找到高亮的“如果……否则……”积木，检查“那么”和“否则”里各放了一块${profile.actionNoun}积木。`,
      partial: `“那么”里放“${profile.onLabel}”，“否则”里放“${profile.offLabel}”，每边只放一块。`,
      full: `完整拼法：“那么”里放“${profile.onLabel}”，“否则”里放“${profile.offLabel}”。请你自己改好后再运行一遍！`,
    };
  }
  if (/如果|距离|条件|时间|温度/.test(error)) {
    return {
      think: `程序怎么知道${profile.sensorGoal}？哪块积木能读出“${profile.sensor}”？`,
      highlight: `请找到高亮的“${profile.sensorPhrase}”积木，把它接到“如果”的条件口上。`,
      partial: `把“${profile.sensor} ${opWord(course.operator)} ${course.threshold} ${course.unit}”接到“如果”后面的小圆口里。`,
      full: `完整判断是：如果（${standard}）那么${profile.onLabel}，否则${profile.offLabel}。请你自己把条件接好，再运行试试！`,
    };
  }
  if (/当程序开始/.test(error)) {
    return {
      think: "整个程序要从哪一块积木出发？是不是只留一块“当程序开始”？",
      highlight: "请找到高亮的“当程序开始”积木，看看它下面有没有接好“一直重复”。",
      partial: "先放一块“当程序开始”，再把“一直重复”接在它下面，程序里只留一块开始积木。",
      full: "完整顺序是：当程序开始 → 一直重复 →（如果……否则…… → 等待）。拼好后请你自己再运行一次！",
    };
  }
  if (/工作区|没接进|多余/.test(error)) {
    return {
      think: "工作区里有没有多出来、没接进主程序的积木？",
      highlight: "请找到高亮的多余积木，检查它是不是没接进主程序。",
      partial: `主程序只留：当程序开始、一直重复、如果……否则……、${profile.sensor}、${profile.onLabel}、${profile.offLabel}、等待各一块。`,
      full: "把没接进主程序的积木删掉或接好，让主程序保持上面这条完整顺序。整理好后请你自己再运行一次！",
    };
  }
  return {
    think: "把积木从头到尾看一遍：当程序开始 → 一直重复 → 如果……否则…… → 等待。",
    highlight: "请找到高亮的积木，看看它是不是接错了位置。",
    partial: "检查主程序顺序：当程序开始 → 一直重复（如果……否则…… → 等待）。",
    full: `完整顺序是：当程序开始 → 一直重复 [如果（${standard}）那么${profile.onLabel}，否则${profile.offLabel} → 等待1秒]。请你自己拼好后再试一次！`,
  };
}

function compileFailureHint(error: string, level: number, course: Course): string {
  const message = error.trim();
  if (level === 1) {
    return message ? `程序现在还不能运行：${message}` : "程序现在还不能运行，积木还没有按顺序接好。";
  }
  const target = compileTargetFor(message, course);
  if (level === 2) return `先想一想：${target.think}`;
  if (level === 3) return target.highlight;
  if (level === 4) return `小提示：${target.partial}`;
  return target.full;
}

function correctHint(program: Program, level: number, course: Course): string {
  const profile = profileForCourse(course);
  const unit = course.unit;
  const { onValue, offValue } = boundaryValues(course);
  const standard = program.operator === course.operator && program.threshold === course.threshold;
  if (!standard) {
    const programPhrase = conditionBlockPhrase(course, program.operator, program.threshold);
    const standardPhrase = standardConditionPhrase(course);
    const demoCondition = conditionAt(program, course.threshold);
    const demoAction = actionAt(program, course.threshold);
    const demoBranch = demoCondition ? "那么" : "否则";
    const demoActionProse = demoAction === "on" ? profile.onProse : profile.offProse;
    const demo = `${course.threshold} ${unit} → “${programPhrase}”${demoCondition ? "成立" : "不成立"} → 走“${demoBranch}” → ${profile.device}${demoActionProse}。`;
    if (isComplementaryProgram(program, course)) {
      const phrases = [
        `现在的程序是对的，不用改！你写的“${programPhrase}”是“${standardPhrase}”的互补条件（条件正好相反），再把“那么”和“否则”对调，整个程序效果就和“${standardPhrase}${profile.onProse}”一样。${onValue} ${unit}会${profile.onProse}，${offValue} ${unit}会${profile.offProse}。`,
        `程序是对的。先想一想：为什么“${programPhrase}”是“${standardPhrase}”的互补条件，再把“那么”和“否则”对调，效果就和“${standardPhrase}${profile.onProse}”一样？因为条件正好反过来，分支也对调一次，两次反过来就回到原来的效果。`,
        `程序是对的，不用改程序。运行一次，看看小冰高亮的“${profile.sensor}”和“如果”积木，确认条件相反、分支也对调后两条路都走对了。`,
        `程序是对的。示范：${demo}`,
        `程序已经正确，效果和标准写法一样，不需要再改啦。请你自己试试 ${onValue} ${unit}和 ${offValue} ${unit}，确认效果一样！`,
      ];
      return phrases[level - 1] ?? phrases[0]!;
    }
    const phrases = [
      `现在的程序效果和标准写法一样，也是对的，不用改！${onValue} ${unit}会${profile.onProse}，${offValue} ${unit}会${profile.offProse}。`,
      `程序是对的。先想一想：为什么“${programPhrase}”和“${standardPhrase}${profile.onProse}”效果一样？因为${profile.sensor}只取整数，“${programPhrase}”和“${standardPhrase}”分出的范围正好相同。`,
      `程序是对的，不用改程序。运行一次，看看小冰高亮的“${profile.sensor}”和“如果”积木，确认两条分支都走对了。`,
      `程序是对的。示范：${demo}`,
      `程序已经正确，效果和标准写法一样，不需要再改啦。请你自己试试 ${onValue} ${unit}和 ${offValue} ${unit}，确认效果一样！`,
    ];
    return phrases[level - 1] ?? phrases[0]!;
  }
  const phrases = [
    `现在的程序是对的，不用改！${onValue} ${unit}会${profile.onProse}，${offValue} ${unit}会${profile.offProse}。`,
    `程序是对的。先想一想：为什么 ${onValue} ${unit}${profile.onProse}、${offValue} ${unit}${profile.offProse}？因为 ${offValue} ${unit}是边界，${standardConditionPhrase(course)}才算目标条件。`,
    `程序是对的，不用改程序。运行一次，看看小冰高亮走到“${profile.sensor}”和“如果”时，${profile.subject}是怎么反应的。`,
    `程序是对的。示范：${onValue} ${unit} → ${opWord(course.operator)} ${course.threshold} ${unit} → 条件成立 → 走“那么” → ${profile.device}${profile.onProse}。`,
    `程序已经完整正确，不需要再改啦。请你自己试试 ${onValue} ${unit}和 ${offValue} ${unit}，确认${profile.nearMeaning}时${profile.onProse}、${profile.farMeaning}时${profile.offProse}！`,
  ];
  return phrases[level - 1] ?? phrases[0]!;
}

type BugKind = "branch" | "threshold" | "both";

function wrongProgramHints(program: Program, kind: BugKind, level: number, value: number, course: Course): string {
  const focusValue = isWrongAt(program, value, course) ? value : findCounterexample(program, course) ?? course.threshold;
  return buildWrongHint(program, kind, level, focusValue, course);
}

function buildWrongHint(program: Program, kind: BugKind, level: number, value: number, course: Course): string {
  const profile = profileForCourse(course);
  const unit = course.unit;
  const expected = targetActionFor(value, course) === "on" ? profile.expectOn : profile.expectOff;
  const actual = actionAt(program, value) === "on" ? profile.onObserved : profile.offObserved;
  const naturalThen: Action = program.operator === course.operator ? "on" : "off";
  const condPhrase = conditionBlockPhrase(course, program.operator, program.threshold);

  if (level === 1) {
    return `现在运行，${profile.subject}的反应不对：在 ${value} ${unit}时，${profile.subject}${expected}，它却${actual}。`;
  }

  if (kind === "branch") {
    const meaning = program.operator === course.operator ? profile.nearMeaning : profile.farMeaning;
    if (level === 2) {
      return `先想一想：条件写的是“${condPhrase}”，条件成立时${meaning}，这时${profile.subject}应该${profile.onChoice}还是${profile.offChoice}？现在“那么”和“否则”里的动作是不是放反了？`;
    }
    if (level === 3) {
      return `请跟着小冰看高亮的“如果……否则……”积木，检查“那么”和“否则”里的两块${profile.actionNoun}积木。`;
    }
    if (level === 4) {
      return `小提示：条件成立走“那么”，不成立走“否则”。现在的条件写成“${condPhrase}”，条件成立时应该${naturalThen === "on" ? `放“${profile.onLabel}”` : `放“${profile.offLabel}”`}。`;
    }
    return `把“那么”和“否则”里的两块${profile.actionNoun}积木互换位置，让${profile.nearMeaning}时${profile.onProse}、${profile.farMeaning}时${profile.offProse}。最稳的写法是：如果（${standardConditionPhrase(course)}），那么里放“${profile.onLabel}”，否则里放“${profile.offLabel}”。改好后请你自己再运行一遍！`;
  }

  if (kind === "both") {
    const { onValue, offValue } = boundaryValues(course);
    if (level === 2) {
      return `先想一想：${standardConditionPhrase(course)}是目标条件，目标条件成立时${profile.device}要${profile.onProse}。现在“那么”和“否则”里的动作放对了吗？比较的数字写对了吗？`;
    }
    if (level === 3) {
      return `请先看小冰高亮的“如果……否则……”积木，再对照旁边的“${profile.sensorPhrase}”积木，两处都要检查。`;
    }
    if (level === 4) {
      return `小提示：目标是“${standardConditionPhrase(course)}”；“那么”放“${profile.onLabel}”，“否则”放“${profile.offLabel}”。`;
    }
    return `把条件改成“${standardConditionPhrase(course)}”，“那么”里放“${profile.onLabel}”，“否则”里放“${profile.offLabel}”。改好后请你自己再运行一次，分别试 ${onValue} 和 ${offValue} ${unit}！`;
  }

  const expectedOpp = complementaryCondition(course).threshold;
  const complementPhrase = complementaryConditionPhrase(course);
  const standardPhrase = standardConditionPhrase(course);
  const complementThenLabel = naturalThen === "on" ? profile.onLabel : profile.offLabel;
  const complementElseLabel = naturalThen === "on" ? profile.offLabel : profile.onLabel;

  // Opposite direction with the target's own boundary number: off-by-one.
  if (program.operator !== course.operator && program.threshold === course.threshold) {
    if (level === 2) {
      return `先想一想：${course.threshold} ${unit}时应该${profile.offProse}。可是“${opWord(program.operator)}${course.threshold}${unit}”不包括 ${course.threshold} ${unit}本身，${course.threshold} ${unit}时会走哪条路？边界该写 ${course.threshold} 还是 ${expectedOpp}？`;
    }
    if (level === 3) {
      return `请找到小冰高亮的“${profile.sensorPhrase}”积木，检查“${opWord(program.operator)}”和后面的数字。`;
    }
    if (level === 4) {
      return `小提示：目标条件是“${standardPhrase}”；“${complementPhrase}”是它的互补条件，要把“那么”和“否则”里的动作也对调，整个程序才和标准写法效果一样。`;
    }
    return `把条件改成“${complementPhrase}”，那么里放“${complementThenLabel}”，否则里放“${complementElseLabel}”；或者改成“${standardPhrase}”，那么里放“${profile.onLabel}”，否则里放“${profile.offLabel}”。改好后请你自己运行 ${boundaryValues(course).onValue} ${unit}和 ${boundaryValues(course).offValue} ${unit}试试！`;
  }

  // Opposite direction with a wrong number.
  if (program.operator !== course.operator) {
    if (level === 2) {
      const region = course.operator === "LT" ? "及以上" : "及以下";
      return `先想一想：现在写的是“${opWord(program.operator)} ${program.threshold} ${unit}”。要让 ${course.threshold} ${unit}${region}${profile.offProse}，数字应该写 ${expectedOpp}，还是 ${course.threshold}？`;
    }
    if (level === 3) {
      return `请找到小冰高亮的“${profile.sensorPhrase}”积木，看看“${opWord(program.operator)}”后面的数字。`;
    }
    if (level === 4) {
      return `小提示：“${complementPhrase}”是“${standardPhrase}”的互补条件，不是同一个条件。条件成立时走“那么”，放“${complementThenLabel}”；其余情况走“否则”，放“${complementElseLabel}”，整个程序效果才和标准写法一样。`;
    }
    return `把数字改成 ${expectedOpp}，条件写成“${complementPhrase}”，那么里放“${complementThenLabel}”，否则里放“${complementElseLabel}”。改好后请你自己再运行一遍！`;
  }

  // Same direction, wrong number.
  const { onValue, offValue } = boundaryValues(course);
  if (level === 2) {
    return `先想一想：目标的边界是 ${course.threshold} ${unit}，${onValue} ${unit}${profile.onProse}、${offValue} ${unit}${profile.offProse}。现在数字是 ${program.threshold}，会发生什么？`;
  }
  if (level === 3) {
    return `请找到小冰高亮的“${profile.sensorPhrase}”积木，检查“${opWord(program.operator)}”后面的数字。`;
  }
  if (level === 4) {
    return `小提示：把数字改成 ${course.threshold}，让“${standardPhrase}”${profile.standardMeaning}。`;
  }
  return `把“${condPhrase}”改成“${standardPhrase}”，“那么”里保持${program.thenAction === "on" ? profile.onProse : profile.offProse}，“否则”里保持${program.thenAction === "on" ? profile.offProse : profile.onProse}。改好后请你自己运行 ${onValue} ${unit}和 ${offValue} ${unit}验证！`;
}

export function getHint(
  program: Program | null,
  error: string,
  level: number,
  distance: number,
  course: Course = NIGHTLIGHT_COURSE,
): string {
  const active = resolveCourse(course);
  const safeLevel = clampLevel(level);
  if (safeLevel === 0) {
    return "需要帮助时，点一下小冰的求助按钮，我会一步一步陪你找答案。";
  }
  if (!program) return compileFailureHint(error, safeLevel, active);

  const hintValue = Number.isFinite(distance) ? distance : active.initial;
  if (findCounterexample(program, active) === null) return correctHint(program, safeLevel, active);

  const thenAction = resolveThenAction(program);
  const naturalThen: Action = program.operator === active.operator ? "on" : "off";
  const branchReversed = thenAction !== naturalThen;
  const expectedThreshold = expectedThresholdFor(program.operator, active);
  const thresholdWrong = program.threshold !== expectedThreshold;
  const kind: BugKind = branchReversed && thresholdWrong ? "both" : branchReversed ? "branch" : "threshold";
  return wrongProgramHints(program, kind, safeLevel, hintValue, active);
}

export function explainPrediction(
  program: Program,
  distance: number,
  prediction: Prediction | null,
  actual: Action,
  course: Course = NIGHTLIGHT_COURSE,
): string {
  const active = resolveCourse(course);
  const profile = profileForCourse(active);
  const threshold = program.threshold;
  const condition = conditionAt(program, distance);
  const unit = active.unit;
  let conditionText: string;
  if (program.operator === "LT") {
    if (distance < threshold) conditionText = `${distance} ${unit}比 ${threshold} ${unit}小，条件成立`;
    else if (distance === threshold) conditionText = `${distance} ${unit}和 ${threshold} ${unit}一样大，不是“小于”，条件不成立`;
    else conditionText = `${distance} ${unit}不比 ${threshold} ${unit}小，条件不成立`;
  } else if (distance > threshold) {
    conditionText = `${distance} ${unit}比 ${threshold} ${unit}大，条件成立`;
  } else if (distance === threshold) {
    conditionText = `${distance} ${unit}和 ${threshold} ${unit}一样大，不是“大于”，条件不成立`;
  } else {
    conditionText = `${distance} ${unit}不比 ${threshold} ${unit}大，条件不成立`;
  }

  const branch = condition ? "那么" : "否则";
  const actualVerb = actual === "on" ? profile.onState : profile.offState;
  const reason = `${conditionText}，走“${branch}”，${profile.device}${actualVerb}。`;
  const expected = targetActionFor(distance, active);
  const targetWrong = actual !== expected;
  const targetNote = targetWrong
    ? `不过目标和它不一样：${distance} ${unit}时应该${expected === "on" ? profile.targetOn : profile.targetOff}。`
    : "";

  if (prediction === null) return reason + targetNote;
  if (prediction === "unsure") {
    return `不确定也没关系，运行看看就知道啦！${reason}${targetNote}`;
  }
  if (prediction === actual) {
    return `猜对啦！${reason}${targetNote}`;
  }
  const predictedWord = prediction === "on" ? profile.predictOnWord : profile.predictOffWord;
  return `猜错啦，没关系。你猜会${predictedWord}，实际${profile.device}${actualVerb}。${reason}${targetNote}`;
}
