"use client";

import { useState } from "react";
import type { Course } from "../../data/courses";
import type { Program } from "./types";
import { checkPractice, practiceGuide, practiceHint, practiceStatus } from "./practice";
import type { AgeGroup, PracticeExercise } from "./practice";

export function PracticePanel({
  course,
  exercises,
  index,
  program,
  error,
  distance,
  ageGroup,
  onAdvance,
  onRestart,
}: {
  course: Course;
  exercises: PracticeExercise[];
  index: number;
  program: Program | null;
  error: string;
  distance: number;
  ageGroup: AgeGroup;
  onAdvance: () => void;
  onRestart: () => void;
}) {
  const [showHint, setShowHint] = useState(false);
  if (exercises.length === 0) return null;

  if (index >= exercises.length) {
    return (
      <section className="practice-panel practice-done" aria-label="递进练习完成">
        <div className="practice-head">
          <div>
            <small>递进练习</small>
            <b>三关都完成了！</b>
          </div>
          <span className="practice-age">{ageGroup}</span>
        </div>
        <p className="practice-goal">你完成了本课的全部递进练习，可以继续运行、修改积木，或者回到任务课。</p>
        <button type="button" className="practice-next practice-restart" onClick={onRestart}>
          再练一次
        </button>
      </section>
    );
  }

  const current = exercises[Math.min(index, exercises.length - 1)]!;
  const passed = checkPractice(current, program, course);
  const guide = practiceGuide(current, course, ageGroup);
  const status = practiceStatus(exercises, index, program, course);
  const hint = practiceHint(current, program, error, distance, course, ageGroup);
  const last = index + 1 >= exercises.length;

  return (
    <section
      className={`practice-panel ${passed ? "practice-passed" : ""}`}
      aria-label={`递进练习，第 ${index + 1} 关，共 ${exercises.length} 关`}
    >
      <div className="practice-head">
        <div>
          <small>递进练习 · 第 {index + 1} 关 / 共 {exercises.length} 关</small>
          <b>{current.title}</b>
        </div>
        <span className="practice-age">{ageGroup}</span>
      </div>
      <div className="practice-dots" aria-hidden="true">
        {exercises.map((exercise, position) => (
          <i
            key={exercise.id}
            className={status[position] ? "done" : position === index ? "current" : ""}
          />
        ))}
      </div>
      <p className="practice-goal">{current.goal}</p>
      <div className="practice-guide">
        <small>{guide.badge}</small>
        <ol>
          {guide.steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
        <p>{guide.tip}</p>
      </div>
      <div className="practice-actions">
        <button
          type="button"
          className="practice-hint-button"
          onClick={() => setShowHint((open) => !open)}
          aria-expanded={showHint}
        >
          {showHint ? "收起调试提示" : "调试提示"}
        </button>
        {passed ? (
          <button type="button" className="practice-next" onClick={onAdvance}>
            {last ? "完成练习" : "下一关 ➜"}
          </button>
        ) : (
          <span className="practice-wait">改好积木后自动检查</span>
        )}
      </div>
      {showHint && (
        <p className="practice-hint-text" role="status">
          {hint}
        </p>
      )}
      {passed && (
        <p className="practice-success" role="status">
          ✓ 本关达成！{last ? "点击“完成练习”收下全部三关。" : "点击“下一关”继续挑战。"}
        </p>
      )}
    </section>
  );
}
