"use client";

import { useEffect, useRef } from "react";
import type { Course } from "../../data/courses";
import { beginnerGuideSteps, courseBlockCatalog } from "./help";

function useModalDialog() {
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

  return dialogRef;
}

export function BlockCatalogDialog({ course, onClose }: { course: Course; onClose: () => void }) {
  const dialogRef = useModalDialog();
  const groups = courseBlockCatalog(course);

  return (
    <dialog
      ref={dialogRef}
      className="workshop-dialog"
      aria-labelledby="block-catalog-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <div className="workshop-dialog-card">
        <header className="workshop-dialog-head">
          <div>
            <small>积木小词典</small>
            <h2 id="block-catalog-title">{course.title} · 查看全部积木</h2>
          </div>
          <button type="button" className="workshop-dialog-close" onClick={onClose} aria-label="关闭全部积木">
            ×
          </button>
        </header>
        <p className="workshop-dialog-desc">点左侧分类，把积木拖到画布。凹凸口对齐时就会自动连接。</p>
        <div className="block-catalog">
          {groups.map((group) => (
            <section key={group.name} className="block-catalog-group">
              <h3>
                <span style={{ background: group.colour }} aria-hidden="true" />
                {group.name}
              </h3>
              <ul>
                {group.blocks.map((block) => (
                  <li key={block.type}>
                    <b>{block.label}</b>
                    <span>{block.purpose}</span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
        <button type="button" className="workshop-dialog-done" onClick={onClose}>
          知道了
        </button>
      </div>
    </dialog>
  );
}

export function BeginnerGuideDialog({ course, onClose }: { course: Course; onClose: () => void }) {
  const dialogRef = useModalDialog();
  const steps = beginnerGuideSteps(course);

  return (
    <dialog
      ref={dialogRef}
      className="workshop-dialog"
      aria-labelledby="beginner-guide-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <div className="workshop-dialog-card">
        <header className="workshop-dialog-head">
          <div>
            <small>第一次用也不怕</small>
            <h2 id="beginner-guide-title">新手操作</h2>
          </div>
          <button type="button" className="workshop-dialog-close" onClick={onClose} aria-label="关闭新手操作">
            ×
          </button>
        </header>
        <ol className="beginner-steps">
          {steps.map((step, index) => (
            <li key={step.title}>
              <span aria-hidden="true">{index + 1}</span>
              <div>
                <b>{step.title}</b>
                <p>{step.text}</p>
              </div>
            </li>
          ))}
        </ol>
        <button type="button" className="workshop-dialog-done" onClick={onClose}>
          开始动手试试
        </button>
      </div>
    </dialog>
  );
}
