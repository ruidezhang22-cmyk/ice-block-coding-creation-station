"use client";

import { courses, type CourseId } from "../../data/courses";
import { COURSE_IDS, type JourneyState } from "../journey/journey-state";
import type { GrowthData } from "./growth";

const questions = {
  nightlight: "从 29 厘米退到 30 厘米，灯为什么会变？",
  alarm: "如果只在早上六点判断一次，半小时后会响吗？",
  fan: "从 26 ℃ 降到 25 ℃ 时，电机会换到哪一档？",
};

function nextStep(state: JourneyState, id: CourseId) {
  const progress = state[id];
  if (progress.nearTestPassed && progress.farTestPassed) return questions[id];
  if (!progress.problemConfirmed) return "一起找找场景里的三个线索，哪个数字会发生变化？";
  const course = courses[id];
  const input = course.presets[progress.nearTestPassed ? 1 : 0];
  return "把" + course.input + "设为 " + input + " " + course.unit + "，先猜结果，再运行对照。";
}

export function LearningReport({ state, growth }: { state: JourneyState; growth: GrowthData }) {
  const active = COURSE_IDS.filter(id => state[id].stage !== "not_started" ||
    Object.values(growth.courses[id].counts).some(value => value > 0));
  if (!active.length) return null;
  return (
    <section className="growth-card learning-report" aria-label="家庭学习报告">
      <div className="growth-card-head">
        <div><small>给家长的学习报告</small><h2>和孩子一起回顾</h2></div>
        <button type="button" onClick={() => window.print()}>打印报告</button>
      </div>
      <p>{state.profile?.nickname ?? "小创客"} · 当前档案累计记录</p>
      {active.map(id => {
        const progress = state[id];
        const counts = growth.courses[id].counts;
        const passed = Number(progress.nearTestPassed) + Number(progress.farTestPassed);
        return <article key={id}>
          <h3>{courses[id].title} · {courses[id].skill}</h3>
          <p>当前程序通过 {passed}/2 个场景。预测 {counts.prediction} 次，查看提示 {counts.hint} 次，修复挑战 {counts.bugFixed} 次，自由运行 {counts.creativeRun} 次。</p>
          {progress.recentEdits.length > 0 && <p>最近的修改：{progress.recentEdits.join("、")}</p>}
          {progress.reflection && <p>课程反思：{progress.reflection}</p>}
          <p><b>一起试试</b> {nextStep(state, id)}</p>
        </article>;
      })}
    </section>
  );
}
