"use client";

import { useEffect, useRef } from "react";
import type { Course } from "../../data/courses";
import "./teaching.css";

export type PredictionChoice = "on" | "off" | "unsure";

const HINT_LEVELS = [1, 2, 3, 4, 5];

export function PredictionDialog({
  course,
  distance,
  onChoose,
  onCancel,
}: {
  course: Course;
  distance: number;
  onChoose: (value: PredictionChoice) => void;
  onCancel: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!dialog.open) {
      if (typeof dialog.showModal === "function") {
        try {
          dialog.showModal();
        } catch {
          dialog.setAttribute("open", "");
        }
      } else {
        dialog.setAttribute("open", "");
      }
    }
    return () => {
      if (dialog.open && typeof dialog.close === "function") dialog.close();
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className="predict-dialog"
      aria-labelledby="predict-title"
      aria-describedby="predict-desc"
      onCancel={(event) => {
        event.preventDefault();
        onCancel();
      }}
    >
      <div className="predict-card">
        {course.id === "nightlight" && <div className="predict-bulb" aria-hidden="true"><i /></div>}
        <p className="predict-eyebrow">运行前 · 先猜一猜</p>
        <h2 id="predict-title">{course.input} {distance} {course.unit} 时，{course.output}会怎样？</h2>
        <p id="predict-desc" className="predict-desc">
          先做出你的预测，再运行程序看看猜得对不对。猜错也没关系，正好找线索！
        </p>
        <div className="predict-choices" role="group" aria-label="选择你的预测">
          <button type="button" className="predict-choice predict-on" onClick={() => onChoose("on")}>
            <span className="predict-icon" aria-hidden="true">{course.id === "nightlight" ? <i /> : course.id === "alarm" ? "♪" : "↻"}</span>
            <b>{course.on}</b>

          </button>
          <button type="button" className="predict-choice predict-off" onClick={() => onChoose("off")}>
            <span className="predict-icon" aria-hidden="true">{course.id === "fan" ? "↻" : "☾"}</span>
            <b>{course.off}</b>

          </button>
          <button type="button" className="predict-choice predict-unsure" onClick={() => onChoose("unsure")}>
            <span className="predict-icon" aria-hidden="true">?</span>
            <b>不确定</b>

          </button>
        </div>
        <button type="button" className="predict-cancel" onClick={onCancel}>
          取消，先不运行
        </button>
      </div>
    </dialog>
  );
}

export function HintPanel({
  level,
  text,
  onNext,
  onClose,
}: {
  level: number;
  text: string;
  onNext: () => void;
  onClose: () => void;
}) {
  if (level <= 0) {
    return (
      <div className="hint-panel hint-idle">
        <button type="button" className="hint-ask" onClick={onNext}>
          <span className="hint-ask-icon" aria-hidden="true">?</span>
          <span className="hint-ask-text">
            <b>需要小冰帮忙吗？</b>
            <small>点一下，小冰会一步一步提示你</small>
          </span>
          <span className="hint-ask-arrow" aria-hidden="true">➜</span>
        </button>
      </div>
    );
  }

  const current = Math.min(5, Math.max(1, level));
  const isLast = current >= 5;

  return (
    <section
      className="hint-panel hint-active"
      aria-label={`小冰提示，第 ${current} 级，共 5 级`}
    >
      <header className="hint-head">
        <div className="hint-title">
          <span className="hint-avatar" aria-hidden="true">?</span>
          <div>
            <small>小冰提示</small>
            <b>第 {current} 级 / 共 5 级</b>
          </div>
        </div>
        <button type="button" className="hint-close" onClick={onClose} aria-label="关闭提示">
          ×
        </button>
      </header>
      <div className="hint-dots" aria-hidden="true">
        {HINT_LEVELS.map((item) => (
          <i key={item} className={item <= current ? "on" : ""} />
        ))}
      </div>
      <p className="hint-text" role="status" aria-live="polite">{text}</p>
      <div className="hint-actions">
        {isLast ? (
          <button type="button" className="hint-next hint-done" onClick={onClose}>
            我明白了
          </button>
        ) : (
          <button type="button" className="hint-next" onClick={onNext}>
            再提示一点点 <span aria-hidden="true">➜</span>
          </button>
        )}
        {!isLast && (
          <button type="button" className="hint-later" onClick={onClose}>
            先自己试试
          </button>
        )}
      </div>
    </section>
  );
}
