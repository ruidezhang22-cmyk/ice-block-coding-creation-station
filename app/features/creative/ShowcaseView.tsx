"use client";

import { useEffect, useRef, useState } from "react";
import PortalNav from "../../components/PortalNav";
import { courses } from "../../data/courses";
import { applyWorkshopLocale } from "../workshop/inject";
import { createWorkshopTheme, defineIceBlocks } from "../workshop/blocks";
import { DevicePreview } from "../workshop/DevicePreview";
import type { BlocklyWorkspace } from "../workshop/types";
import { compileCreative } from "./engine";
import type { Project } from "./projects";
import { useCreativeRunner } from "./useCreativeRunner";

type DisplayProject = Pick<Project, "courseId" | "title" | "description" | "workspace"> & { id?: string };

export function ShowcaseView({ project }: { project: DisplayProject }) {
  const course = courses[project.courseId];
  const host = useRef<HTMLDivElement>(null);
  const ws = useRef<BlocklyWorkspace | null>(null);
  const input = useRef(course.initial);
  const [value, setValue] = useState(course.initial);
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState("");
  const [loaded, setLoaded] = useState(false);
  const { running, output, message, advance, toggle, reset } = useCreativeRunner({
    workspace: ws,
    input,
    course,
    initialMessage: "点击运行，看看这件作品怎样工作。",
    resetMessage: "准备运行",
    endMessage: "运行结束，可以换个输入再运行一次。",
    onError: setError,
  });

  useEffect(() => {
    let alive = true;
    let dispose: (() => void) | undefined;
    async function setup() {
      const Blockly = await import("blockly");
      if (!alive || !host.current) return;
      applyWorkshopLocale(Blockly);
      defineIceBlocks(Blockly);
      const canvas = Blockly.inject(host.current, {
        theme: createWorkshopTheme(Blockly),
        renderer: "zelos",
        readOnly: true,
        sounds: false,
        media: "/blockly/",
        grid: { spacing: 26, length: 3, colour: "#BED8D2", snap: true },
        zoom: {
          controls: true, wheel: true, startScale: window.innerWidth < 500 ? 0.61 : 0.82,
          maxScale: 1.25, minScale: 0.5, scaleSpeed: 1.1,
        },
        move: { scrollbars: true, drag: true, wheel: true },
      });
      ws.current = canvas;
      try {
        Blockly.serialization.workspaces.load(project.workspace, canvas);
      } catch {
        canvas.dispose();
        ws.current = null;
        if (alive) setLoadError("这件作品的积木画布无法显示，请返回作品展重新打开。");
        return;
      }
      const result = compileCreative(canvas, course);
      setError(result.error);
      canvas.highlightBlock(result.errorId);
      setLoaded(true);
      const resize = () => Blockly.svgResize(canvas);
      window.addEventListener("resize", resize);
      dispose = () => {
        window.removeEventListener("resize", resize);
        canvas.dispose();
        ws.current = null;
      };
    }
    setup().catch(() => {
      if (alive) setLoadError("展示画布读取失败，请返回作品展重新打开。");
    });
    return () => {
      alive = false;
      dispose?.();
    };
  }, [course, project]);

  return (
    <main className="workshop-shell creative-studio showcase-studio">
      <header className="workshop-topbar">
        <a className="workshop-back" href="/gallery">‹ <span>作品展</span></a>
        <div className="workshop-title"><div><small>作品展示 · {course.title}</small><h1>{project.title}</h1></div></div>
        <div className="showcase-actions">
          {project.id && <a className="showcase-edit" href={`/workshop?project=${project.id}`}>继续编辑</a>}
        </div>
      </header>
      <section className="workshop-body">
        <section className="code-studio">
          <div className="studio-toolbar showcase-toolbar">
            <span className="showcase-pill">展示模式</span>
            <b>只读画布 · 可以运行互动</b>
          </div>
          <div ref={host} className="blockly-host" aria-label="作品积木展示" />
          <div className="error-strip" role="status"><b>{loadError || error || "点击运行，看看这件作品怎样工作。"}</b></div>
        </section>
        <aside className="simulator-panel">
          <div className="simulator-head"><h2>{course.title}实验室</h2><span className="live-dot">展示中</span></div>
          <DevicePreview course={course} distance={value} lightOn={output?.action === "on"} hasOutput={!!output}
            brightness={output?.brightness} color={output?.color} />
          <div className="distance-control">
            <span><label htmlFor="showcase-input">模拟{course.input}</label><em>{value} {course.unit}</em></span>
            <input id="showcase-input" type="range" min={course.min} max={course.max} value={value}
              onChange={event => { input.current = Number(event.target.value); setValue(input.current); }} />
          </div>
          <div className="runtime-controls">
            <button type="button" disabled={!loaded || !!error || !!loadError}
              className={running ? "run-button pause" : "run-button"} onClick={toggle}>
              {running ? "暂停" : "运行"}
            </button>
            <button type="button" disabled={!loaded || !!error || !!loadError} onClick={() => advance(false)}>单步</button>
            <button type="button" onClick={reset}>复位</button>
          </div>
          <p className="creative-message" role="status">{loadError || error || message}</p>
          {project.description && <p className="creative-description">{project.description}</p>}
        </aside>
      </section>
      <PortalNav active="workshop" />
    </main>
  );
}
