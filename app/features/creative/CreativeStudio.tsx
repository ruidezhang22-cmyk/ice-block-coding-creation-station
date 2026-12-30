"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import PortalNav from "../../components/PortalNav";
import PortalShell from "../../components/PortalShell";
import { courses } from "../../data/courses";
import { DevicePreview } from "../workshop/DevicePreview";
import { injectWorkspace } from "../workshop/inject";
import type { BlocklyWorkspace } from "../workshop/types";
import { BLOCK_CATALOG } from "./block-catalog";
import { compileCreative } from "./engine";
import { recordGrowth } from "./growth";
import {
  downloadProject, MAX_HISTORY, projectError, readHistory, readProject, restoreProjectVersion, saveProject,
  validateEditorWorkspace, type CanvasData, type Project, type ProjectVersion,
} from "./projects";
import { ShowcaseView } from "./ShowcaseView";
import { useCreativeRunner } from "./useCreativeRunner";

export function CreativeStudio({ id }: { id: string }) {
  const [project] = useState(() => readProject(id));
  const [showcase] = useState(
    () => typeof window !== "undefined" && new URLSearchParams(window.location.search).get("showcase") === "1",
  );
  if (!project) {
    return <PortalShell eyebrow="自由创作" title="找不到这件作品" subtitle="请在保存作品的浏览器里打开。">
      <a className="chunky-button" href="/gallery">返回作品展</a>
    </PortalShell>;
  }
  return showcase ? <ShowcaseView project={project} /> : <Editor project={project} />;
}

function Editor({ project }: { project: Project }) {
  const course = courses[project.courseId];
  const host = useRef<HTMLDivElement>(null);
  const ws = useRef<BlocklyWorkspace | null>(null);
  const flush = useRef<() => Project | null>(() => null);
  const exportCanvas = useRef<() => void>(() => {});
  const restoreVersion = useRef<(revision: number) => void>(() => {});
  const savedRef = useRef(project);
  const historyDialog = useRef<HTMLDialogElement>(null);
  const blocksDialog = useRef<HTMLDialogElement>(null);
  const input = useRef(course.initial);
  const [value, setValue] = useState(course.initial);
  const [saveStatus, setSaveStatus] = useState("读取作品中…");
  const [error, setError] = useState("");
  const [canvasError, setCanvasError] = useState("");
  const [historyError, setHistoryError] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [metadata, setMetadata] = useState({ title: project.title, description: project.description });
  const [revision, setRevision] = useState(project.revision);
  const [versions, setVersions] = useState<ProjectVersion[]>(() => readHistory(project.id));
  const [historyOpen, setHistoryOpen] = useState(false);
  const [blocksOpen, setBlocksOpen] = useState(false);
  const recordRun = useCallback(() => recordGrowth(course.id, "creativeRun"), [course.id]);
  const runner = useCreativeRunner({
    workspace: ws,
    input,
    course,
    initialMessage: "点击运行，观察积木怎样控制设备。",
    resetMessage: "准备运行",
    endMessage: "运行结束，试试换个输入再运行。",
    onError: setError,
    onRun: recordRun,
  });
  const { running, output, message, setMessage, advance, toggle, reset } = runner;

  useEffect(() => {
    const dialog = historyDialog.current;
    if (!dialog) return;
    if (historyOpen && !dialog.open) dialog.showModal();
    else if (!historyOpen && dialog.open) dialog.close();
  }, [historyOpen]);

  useEffect(() => {
    const dialog = blocksDialog.current;
    if (!dialog) return;
    if (blocksOpen && !dialog.open) dialog.showModal();
    else if (!blocksOpen && dialog.open) dialog.close();
  }, [blocksOpen]);

  useEffect(() => {
    let alive = true;
    let dispose: (() => void) | undefined;
    async function setup() {
      const Blockly = await import("blockly");
      if (!alive || !host.current) return;
      const canvas = injectWorkspace(Blockly, host.current, course, window.innerWidth < 500 ? 0.61 : 0.82);
      ws.current = canvas;
      try {
        Blockly.serialization.workspaces.load(project.workspace, canvas);
      } catch (cause) {
        canvas.dispose();
        ws.current = null;
        throw cause;
      }
      let saved = project;
      savedRef.current = project;
      const serialize = () => Blockly.serialization.workspaces.save(canvas);
      const validated = () => validateEditorWorkspace(serialize(), course.id);
      const initialRaw = serialize();
      let inspected = JSON.stringify(initialRaw);
      let previous = inspected;
      let lastSaveFailure = "";
      try {
        previous = JSON.stringify(validateEditorWorkspace(initialRaw, course.id));
      } catch {
        // Keep the raw snapshot so the first save reports the exact validation error.
      }
      const checkCanvas = () => {
        try {
          validateEditorWorkspace(serialize(), course.id);
          setCanvasError("");
          return "";
        } catch (cause) {
          const message = projectError(cause);
          setCanvasError(message);
          return message;
        }
      };
      const syncMeta = () => {
        if (!alive) return;
        setVersions(readHistory(project.id));
        setRevision(saved.revision);
      };
      const save = () => {
        let workspace: CanvasData;
        try {
          workspace = validated();
        } catch (cause) {
          const message = projectError(cause);
          lastSaveFailure = message;
          setSaveStatus(message);
          setCanvasError(message);
          return null;
        }
        const next = JSON.stringify(workspace);
        if (next === previous) {
          lastSaveFailure = "";
          setCanvasError("");
          return saved;
        }
        try {
          saved = saveProject(saved, { workspace, edited: true });
          savedRef.current = saved;
          previous = next;
          lastSaveFailure = "";
          setCanvasError("");
          setSaveStatus("已自动保存");
          syncMeta();
          return saved;
        } catch (cause) {
          const message = projectError(cause);
          lastSaveFailure = message;
          setSaveStatus(message);
          return null;
        }
      };
      flush.current = save;
      exportCanvas.current = () => {
        let workspace: CanvasData;
        try {
          workspace = validated();
        } catch (cause) {
          const message = projectError(cause);
          lastSaveFailure = message;
          setCanvasError(message);
          setSaveStatus(message);
          return;
        }
        const current = save();
        try {
          downloadProject(current ?? {
            ...saved, workspace, edited: true, updatedAt: new Date().toISOString(),
          });
          if (current) setSaveStatus("已导出 JSON");
        } catch (cause) {
          const message = projectError(cause);
          lastSaveFailure = message;
          setCanvasError(message);
          setSaveStatus(message);
        }
      };
      let programIdentity: string | undefined;
      function inspect() {
        const invalid = checkCanvas();
        const result = compileCreative(canvas, course);
        // Positions and comments are saved, but do not change execution.
        const identity = JSON.stringify(result.program);
        const changed = identity !== programIdentity;
        if (programIdentity !== undefined && (changed || invalid)) reset();
        if (changed || !result.program) canvas.highlightBlock(result.errorId);
        programIdentity = identity;
        setError(result.error);
      }
      restoreVersion.current = (target: number) => {
        setHistoryError("");
        // Flush unsaved edits first so the restore backs up what the learner sees.
        const current = save();
        if (!current) {
          setHistoryError(lastSaveFailure || "当前画布还没有保存成功，请先处理保存问题再恢复。");
          return;
        }
        try {
          const next = restoreProjectVersion(savedRef.current, target);
          saved = next;
          savedRef.current = next;
          reset();
          Blockly.Events.disable();
          try {
            Blockly.serialization.workspaces.load(next.workspace, canvas);
          } finally {
            Blockly.Events.enable();
          }
          const raw = JSON.stringify(serialize());
          inspected = raw;
          try {
            previous = JSON.stringify(validateEditorWorkspace(serialize(), course.id));
          } catch {
            previous = raw;
          }
          inspect();
          if (alive) {
            setVersions(readHistory(project.id));
            setRevision(next.revision);
            setMetadata({ title: next.title, description: next.description });
            setSaveStatus("已恢复历史版本");
            setMessage("已恢复旧版本，可以继续修改或再次恢复。");
            setHistoryError("");
            setHistoryOpen(false);
          }
        } catch (cause) {
          if (alive) setHistoryError(projectError(cause));
        }
      };
      inspect();
      setLoaded(true);
      setSaveStatus(checkCanvas() || "已保存到本机");
      canvas.addChangeListener(event => {
        if (!alive || event.isUiEvent || event.type === Blockly.Events.FINISHED_LOADING) return;
        const snapshot = JSON.stringify(serialize());
        if (snapshot === inspected) return;
        inspected = snapshot;
        inspect();
        save();
      });
      const resize = () => Blockly.svgResize(canvas);
      const beforeLeave = (event: BeforeUnloadEvent) => {
        if (!save()) event.preventDefault();
      };
      window.addEventListener("resize", resize);
      window.addEventListener("beforeunload", beforeLeave);
      window.addEventListener("pagehide", save);
      document.addEventListener("visibilitychange", save);
      dispose = () => {
        window.removeEventListener("resize", resize);
        window.removeEventListener("beforeunload", beforeLeave);
        window.removeEventListener("pagehide", save);
        document.removeEventListener("visibilitychange", save);
        save();
        canvas.dispose();
        ws.current = null;
      };
    }
    setup().catch(() => {
      if (alive) setSaveStatus("画布读取失败，请返回作品展重新打开。");
    });
    return () => {
      alive = false;
      dispose?.();
    };
  }, [course, project, reset, setMessage]);

  return (
    <main className="workshop-shell creative-studio">
      <header className="workshop-topbar">
        <a className="workshop-back" href="/gallery">‹ <span>作品展</span></a>
        <div className="workshop-title"><div><small>自由创作 · {course.title} · 第 {revision} 版</small><h1>{metadata.title}</h1></div></div>
        <div className="workshop-save" role="status">{saveStatus}</div>
      </header>
      <section className="workshop-body">
        <section className="code-studio">
          <div className="studio-toolbar creative-toolbar">
            <div className="toolbar-group">
              <button type="button" className="debug-switch" disabled={!loaded} onClick={() => {
                const saved = flush.current();
                if (saved) setSaveStatus("已保存到本机");
              }}>保存作品</button>
              <button type="button" disabled={!loaded} onClick={() => { setHistoryError(""); setHistoryOpen(true); }}>
                版本历史{versions.length ? ` ${versions.length}` : ""}
              </button>
              <button type="button" onClick={() => setBlocksOpen(true)}>全部积木</button>
            </div>
            <div className="toolbar-group">
              <button type="button" onClick={() => ws.current?.undo(false)}>↶ 撤销</button>
              <button type="button" onClick={() => ws.current?.undo(true)}>↷ 重做</button>
              <button type="button" disabled={!loaded} onClick={() => exportCanvas.current()}>导出 JSON</button>
              <a className="toolbar-link" href={`/workshop?project=${project.id}&showcase=1`}>展示</a>
            </div>
          </div>
          <div ref={host} className="blockly-host" aria-label="自由积木画布" />
          <div className="error-strip" role="status"><b>{canvasError || error || "从「当程序开始」接出动作，可以加入等待、判断和循环。"}</b></div>
        </section>
        <aside className="simulator-panel">
          <div className="simulator-head"><h2>{course.title}实验室</h2></div>
          <DevicePreview course={course} distance={value} lightOn={output?.action === "on"} hasOutput={!!output}
            brightness={output?.brightness} color={output?.color} />
          <div className="distance-control">
            <span><label htmlFor="creative-input">模拟{course.input}</label><em>{value} {course.unit}</em></span>
            <input id="creative-input" type="range" min={course.min} max={course.max} value={value}
              onChange={event => { input.current = Number(event.target.value); setValue(input.current); }} />
          </div>
          <div className="runtime-controls">
            <button type="button" disabled={!loaded || !!error || !!canvasError} className={running ? "run-button pause" : "run-button"} onClick={toggle}>
              {running ? "暂停" : "运行"}
            </button>
            <button type="button" disabled={!loaded || !!error || !!canvasError} onClick={() => advance(false)}>单步</button>
            <button type="button" onClick={reset}>复位</button>
          </div>
          <p className="creative-message" role="status">{error || message}</p>
          {metadata.description && <p className="creative-description">{metadata.description}</p>}
        </aside>
      </section>
      <dialog ref={historyDialog} className="creative-dialog" aria-label="版本历史" onClose={() => { setHistoryOpen(false); setHistoryError(""); }}>
        <header>
          <h2>版本历史</h2>
          <button type="button" onClick={() => setHistoryOpen(false)} aria-label="关闭版本历史">×</button>
        </header>
        <p>每次保存前会自动留下一份记录，最多保留最近 {MAX_HISTORY} 个版本。恢复前也会先保存当前画布，可以再恢复回来。</p>
        {historyError && <p role="alert">{historyError}</p>}
        {versions.length ? (
          <ol className="version-list">
            {versions.map(version => (
              <li key={version.revision}>
                <div>
                  <b>第 {version.revision} 版</b>
                  <small>{new Date(version.savedAt).toLocaleString("zh-CN")}</small>
                  <span>{version.title}{version.description ? ` · ${version.description}` : ""}</span>
                </div>
                <button type="button" onClick={() => restoreVersion.current(version.revision)}>恢复此版本</button>
              </li>
            ))}
          </ol>
        ) : <p className="version-empty">还没有历史版本。修改画布并保存后，旧版本会出现在这里。</p>}
      </dialog>
      <dialog ref={blocksDialog} className="creative-dialog blocks-dialog" aria-label="全部积木" onClose={() => setBlocksOpen(false)}>
        <header>
          <h2>全部积木</h2>
          <button type="button" onClick={() => setBlocksOpen(false)} aria-label="关闭全部积木">×</button>
        </header>
        <p>不同设备使用各自的传感和动作积木。当前作品是{course.title}，下面是全部积木，可以先在这里认识它们。</p>
        <div className="block-catalog">
          {BLOCK_CATALOG.map(group => (
            <section key={group.name} className={`catalog-group ${group.tone}`}>
              <h3>{group.name}</h3>
              <ul>
                {group.items.map(item => (
                  <li key={item.type}>
                    <b>{item.label}</b>
                    <span>{item.hint}{item.device ? `（${item.device}）` : ""}</span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </dialog>
      <PortalNav active="workshop" />
    </main>
  );
}
