"use client";
/* eslint-disable @next/next/no-img-element */

import { useRef, useState, type ChangeEvent } from "react";
import { courses, type CourseId } from "../../data/courses";
import { taskFor } from "../../data/task-catalog";
import { useJourney } from "../journey/useJourney";
import { defineIceBlocks, profileForCourse } from "../workshop/blocks";
import {
  courseDraft, createProject, deleteProject, downloadProject, importProject, MAX_IMPORT_BYTES,
  projectError, saveProject, type Project,
} from "./projects";

type Source = "empty" | "template" | "course";

async function startingCanvas(id: CourseId, source: Source) {
  if (source === "course") return courseDraft(id);
  const Blockly = await import("blockly");
  defineIceBlocks(Blockly);
  const ws = new Blockly.Workspace();
  try {
    const start = ws.newBlock("ice_start");
    start.moveBy(26, 30);
    if (source === "template") {
      const profile = profileForCourse(courses[id]);
      const loop = ws.newBlock("ice_repeat");
      start.nextConnection!.connect(loop.previousConnection!);
      let connection = loop.getInput("DO")!.connection!;
      for (const type of [profile.onType, "ice_wait", profile.offType, "ice_wait"]) {
        const block = ws.newBlock(type);
        connection.connect(block.previousConnection!);
        connection = block.nextConnection!;
      }
    }
    return Blockly.serialization.workspaces.save(ws);
  } finally {
    ws.dispose();
  }
}

export function ProjectShelf({ projects, refresh }: { projects: Project[]; refresh: () => void }) {
  const { state } = useJourney();
  const dialog = useRef<HTMLDialogElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [selected, setSelected] = useState<Project | null>(null);
  const [device, setDevice] = useState<CourseId>("nightlight");
  const [source, setSource] = useState<Source>("template");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  function open(project?: Project, courseId = state.activeCourse, remix = false) {
    setSelected(project ?? null);
    setDevice(project?.courseId ?? courseId);
    setSource(remix ? "course" : "template");
    setTitle(project?.title ?? (remix ? courses[courseId].title + "改编" : ""));
    setDescription(project?.description ?? "");
    setError("");
    dialog.current?.showModal();
  }

  async function submit() {
    if (busy) return;
    setBusy(true);
    try {
      if (selected) {
        saveProject(selected, { title, description: description.trim() });
        refresh();
        dialog.current?.close();
      } else {
        const data = await startingCanvas(device, source);
        const project = createProject(device, title, data, description);
        window.location.assign("/workshop?project=" + project.id);
      }
    } catch (cause) {
      setError(projectError(cause));
    } finally {
      setBusy(false);
    }
  }

  async function importFile(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = "";
    if (!file || busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (file.size > MAX_IMPORT_BYTES) {
        throw new Error(`作品文件太大，请选择 ${MAX_IMPORT_BYTES / 1024 / 1024} MB 以内的导出文件。`);
      }
      const project = importProject(await file.text());
      refresh();
      setNotice(`已导入为新作品「${project.title}」，可以在下面继续编辑或展示。`);
    } catch (cause) {
      setError(projectError(cause));
    } finally {
      setBusy(false);
    }
  }

  function exportFile(project: Project) {
    try {
      downloadProject(project);
      setError("");
      setNotice(`已导出「${project.title}」。`);
    } catch (cause) {
      setNotice("");
      setError(projectError(cause));
    }
  }

  function manage(project: Project, remove: boolean) {
    if (remove && !window.confirm(`确定删除「${project.title}」？删除后无法恢复。`)) return;
    try {
      if (remove) deleteProject(project);
      else createProject(project.courseId, project.title.slice(0, 27) + " 副本", project.workspace, project.description);
      setError("");
      setNotice("");
      refresh();
    } catch (cause) {
      setError(projectError(cause));
    }
  }

  return (
    <section className="project-shelf">
      <div className="shelf-head">
        <h2>自由创作 · {projects.length}</h2>
        <div className="shelf-actions">
          <button className="chunky-button ghost-button" disabled={busy} onClick={() => fileInput.current?.click()}>导入 JSON</button>
          <button className="chunky-button" onClick={() => open()}>＋ 新建作品</button>
        </div>
        <input ref={fileInput} className="import-input" type="file" accept=".json,.iceblock.json,application/json"
          aria-label="导入作品 JSON 文件" onChange={event => { void importFile(event); }} />
      </div>
      <div className="remix-list">
        {Object.values(courses).map(course => state[course.id].stage === "completed" && (
          <button key={course.id} onClick={() => open(undefined, course.id, true)}>改编《{course.title}》</button>
        ))}
      </div>
      {!projects.length && <p>选一个设备，从空白画布或交替动作模板开始。作品会保存在这个浏览器里，也可以导入以前导出的 JSON。</p>}
      {notice && <p className="shelf-notice" role="status">{notice}</p>}
      {error && <p role="alert">{error}</p>}
      <div className="project-grid">
        {projects.map(project => (
          <article key={project.id}>
            <a href={`/workshop?project=${project.id}`}>
              <img src={taskFor(courses[project.courseId].asset).cardImage} alt="" />
              <div><small>{courses[project.courseId].title} · {new Date(project.updatedAt).toLocaleDateString("zh-CN")}</small>
                <h3>{project.title}</h3><span>继续编辑 ➜</span></div>
            </a>
            {project.description && <p>{project.description}</p>}
            <div className="project-tools">
              <a href={`/workshop?project=${project.id}&showcase=1`}>展示</a>
              <button onClick={() => open(project)}>改名与说明</button>
              <button onClick={() => manage(project, false)}>复制</button>
              <button onClick={() => exportFile(project)}>导出</button>
              <button onClick={() => manage(project, true)}>删除</button>
            </div>
          </article>
        ))}
      </div>
      <dialog className="project-dialog" ref={dialog} onCancel={event => { if (busy) event.preventDefault(); }} onClose={() => setError("")}>
        <form onSubmit={event => { event.preventDefault(); void submit(); }}>
          <h2>{selected ? "改名与说明" : "新建自由作品"}</h2>
          <label>作品名称<input maxLength={32} required value={title} placeholder="给作品取个名字" onChange={e => setTitle(e.target.value)} /></label>
          {!selected && <>
            <label>选择设备<select value={device} onChange={e => { setDevice(e.target.value as CourseId); setSource("template"); }}>
              {Object.values(courses).map(course => <option key={course.id} value={course.id}>{course.title}</option>)}
            </select></label>
            <label>从哪里开始<select value={source} onChange={e => setSource(e.target.value as Source)}>
              <option value="template">交替动作模板</option>
              <option value="empty">空白画布 · 只有开始积木</option>
              {state[device].stage === "completed" && <option value="course">复制我的课程画布</option>}
            </select></label>
          </>}
          <label>作品说明<textarea rows={3} maxLength={240} placeholder="我想让它怎样运行？" value={description} onChange={e => setDescription(e.target.value)} /></label>
          {error && <p role="alert">{error}</p>}
          <div><button type="button" disabled={busy} onClick={() => dialog.current?.close()}>取消</button>
            <button className="chunky-button" disabled={busy || !title.trim()}>{selected ? "保存修改" : "开始创作"}</button></div>
        </form>
      </dialog>
    </section>
  );
}
