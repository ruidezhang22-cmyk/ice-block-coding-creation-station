"use client";

import { useMemo, useState } from "react";
import type { Course } from "../../data/courses";
import { formatCountdown, observationCases, observationGuide, type ObservationCaseKind } from "./observation";
import type { RunSpeed } from "./simulation-timer";
import type { Program, RuntimeSnapshot } from "./types";

const FLOW: { phase: RuntimeSnapshot["phase"]; label: string }[] = [
  { phase: "start", label: "开始" },
  { phase: "repeat", label: "重复" },
  { phase: "sample", label: "采样" },
  { phase: "judge", label: "判断" },
  { phase: "action", label: "动作" },
  { phase: "wait", label: "等待" },
];

const SPEEDS: { value: RunSpeed; label: string }[] = [
  { value: 0.5, label: "0.5×" },
  { value: 1, label: "1×" },
  { value: 2, label: "2×" },
];

const TAGS: Record<ObservationCaseKind, string> = {
  preset: "预设",
  boundary: "边界",
};

function actionLabel(course: Course, action: "on" | "off" | null) {
  if (action === null) return "—";
  return action === "on" ? course.on : course.off;
}

export function ObservationWindow({
  course,
  program,
  snapshot,
  liveInput,
  speed,
  countdownMs,
  onSpeedChange,
  onLoadCase,
}: {
  course: Course;
  program: Program | null;
  snapshot: RuntimeSnapshot;
  liveInput: number;
  speed: RunSpeed;
  countdownMs: number | null;
  onSpeedChange: (speed: RunSpeed) => void;
  onLoadCase: (value: number) => void;
}) {
  const [open, setOpen] = useState(true);
  const [loaded, setLoaded] = useState<number | null>(null);
  const cases = useMemo(() => observationCases(course, program), [course, program]);
  const activeIndex = FLOW.findIndex((item) => item.phase === snapshot.phase);

  return (
    <section className={`observation-window ${open ? "is-open" : ""}`} aria-label="小冰观察窗">
      <button
        type="button"
        className="observation-toggle"
        aria-expanded={open}
        aria-controls="observation-body"
        onClick={() => setOpen((value) => !value)}
      >
        <span className="observation-title">小冰观察窗</span>
        <span className="observation-toggle-meta">
          {snapshot.round > 0 ? `第 ${snapshot.round} 轮` : "待运行"} · {speed}×
        </span>
        <span className="observation-chevron" aria-hidden="true">{open ? "▾" : "▸"}</span>
      </button>
      {open && (
        <div className="observation-body" id="observation-body">
          <ol className="observation-flow" aria-label="执行流程">
            {FLOW.map((item, index) => {
              const active = snapshot.phase === item.phase;
              const done = activeIndex > index;
              return (
                <li
                  key={item.phase}
                  data-phase={item.phase}
                  className={`${active ? "is-active" : ""} ${done ? "is-done" : ""}`}
                  aria-current={active ? "step" : undefined}
                >
                  {item.label}
                </li>
              );
            })}
          </ol>

          <dl className="observation-meters">
            <div className="observation-meter">
              <dt>实时采样</dt>
              <dd className="observation-live">{liveInput} {course.unit}</dd>
            </div>
            <div className="observation-meter">
              <dt>锁定采样</dt>
              <dd className="observation-locked">
                {snapshot.sampledInput === null ? "—" : `${snapshot.sampledInput} ${course.unit}`}
              </dd>
            </div>
            <div className={`observation-meter ${snapshot.condition === null ? "" : snapshot.condition ? "is-true" : "is-false"}`}>
              <dt>条件{program && snapshot.sampledInput !== null && ` ${snapshot.sampledInput} ${program.operator === "LT" ? "<" : ">"} ${program.threshold}`}</dt>
              <dd className="observation-condition">
                {snapshot.condition === null ? "—" : snapshot.condition ? "真" : "假"}
              </dd>
            </div>
            <div className="observation-meter">
              <dt>分支</dt>
              <dd className="observation-branch">
                {snapshot.branch === "then" ? "那么" : snapshot.branch === "else" ? "否则" : "—"}
              </dd>
            </div>
            <div className="observation-meter">
              <dt>动作</dt>
              <dd className="observation-action">{actionLabel(course, snapshot.action)}</dd>
            </div>
            <div className="observation-meter">
              <dt>轮次</dt>
              <dd className="observation-round">{snapshot.round > 0 ? `第 ${snapshot.round} 轮` : "—"}</dd>
            </div>
            <div className="observation-meter observation-wait">
              <dt>等待倒计时</dt>
              <dd className="observation-countdown">
                {snapshot.waitMs === null ? "—" : formatCountdown(countdownMs ?? snapshot.waitMs)}
              </dd>
            </div>
          </dl>

          <div className="observation-speed" role="group" aria-label="运行速度">
            <span>速度</span>
            {SPEEDS.map((item) => (
              <button
                key={item.value}
                type="button"
                data-speed={item.value}
                className={speed === item.value ? "is-active" : ""}
                aria-pressed={speed === item.value}
                aria-label={`${item.value} 倍速`}
                onClick={() => onSpeedChange(item.value)}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="observation-cases-wrap">
            <div className="observation-cases-title">
              <span>预设与边界用例</span>
              <small>点击载入，运行后才记分</small>
            </div>
            <div className="observation-case-head" aria-hidden="true">
              <span>输入</span>
              <span>预期</span>
              <span>推演</span>
              <span>结果</span>
            </div>
            <div className="observation-cases" role="group" aria-label="预设和边界用例">
              {cases.map((item) => {
                const expectedLabel = actionLabel(course, item.expected);
                const actualLabel = actionLabel(course, item.actual);
                const resultLabel = item.passed === null ? "待运行" : item.passed ? "通过" : "未通过";
                const tags = item.kinds.map((kind) => TAGS[kind]).join("·");
                return (
                  <button
                    key={item.value}
                    type="button"
                    data-value={item.value}
                    data-pass={item.passed === null ? "pending" : item.passed ? "true" : "false"}
                    className={`observation-case ${loaded === liveInput && loaded === item.value ? "is-selected" : ""} ${item.passed === null ? "is-pending" : item.passed ? "is-pass" : "is-fail"}`}
                    aria-label={`${tags} ${item.value} ${course.unit}，预期${expectedLabel}，实际${actualLabel}，${resultLabel}`}
                    onClick={() => {
                      setLoaded(item.value);
                      onLoadCase(item.value);
                    }}
                  >
                    <span className="case-input">
                      <b>{item.value} {course.unit}</b>
                      <small className="case-tag">{tags}</small>
                    </span>
                    <span>{expectedLabel}</span>
                    <span>{actualLabel}</span>
                    <span className={`case-result ${item.passed === null ? "is-pending" : item.passed ? "is-pass" : "is-fail"}`}>
                      {resultLabel}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {loaded === liveInput && snapshot.phase === "idle" && (
            <p className="observation-guide" role="status">{observationGuide(course, loaded)}</p>
          )}
        </div>
      )}
    </section>
  );
}
