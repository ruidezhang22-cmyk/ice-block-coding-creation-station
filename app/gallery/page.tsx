"use client";
/* eslint-disable @next/next/no-img-element */

import { coursePath } from "../data/courses";
import { useMemo, useState } from "react";
import { Modal } from "../components/Modal";
import PortalShell from "../components/PortalShell";
import { TaskId, taskFor } from "../data/task-catalog";
import { createProject, projectError } from "../features/creative/projects";
import { scopedKey } from "../features/journey/scope";
import { workspaceKey, completedCourses, type CourseSnapshot, type CourseId } from "../features/journey/journey-state";
import { ProjectShelf } from "../features/creative/ProjectShelf";
import { useProjects } from "../features/creative/useProjects";
import { useJourney } from "../features/journey/useJourney";

const baseWorks = [
  { taskId: "trafficLight", type: "实体作品", skill: "顺序 · 时间", story: "我让小路变得更安全了。", date: "8月4日" },
  { taskId: "windmill", type: "网页作品", skill: "循环 · 电机", story: "风越大，风车转得越开心。", date: "7月29日" },
  { taskId: "candyCalculator", type: "网页作品", skill: "输入 · 数值", story: "再多糖果也不会算错啦。", date: "7月22日" },
  { taskId: "treehouseSignal", type: "实体作品", skill: "布尔 · 输出", story: "这是我和朋友的秘密信号。", date: "7月16日" },
  { taskId: "mazeGame", type: "网页作品", skill: "随机 · 调试", story: "每一次入口都不一样。", date: "7月8日" },
] satisfies Array<{ taskId: TaskId; type: string; skill: string; story: string; date: string }>;

export default function GalleryPage() {
  const { state } = useJourney();
  const { projects, refresh } = useProjects();
  const [filter, setFilter] = useState("全部");
  const [opened, setOpened] = useState<TaskId | null>(null);
  const works = useMemo(() => {
    const earned = completedCourses(state).map(course => ({
      courseId: course.id, taskId: course.asset, type: "网页作品", skill: course.skill,
      story: state[course.id].reflection ?? course.goal, date: "已完成",
      href: coursePath("lesson", course.id),
    }));
    return [...earned, ...baseWorks.filter(item => !earned.some(work => work.taskId === item.taskId))];
  }, [state]);
  const visible = useMemo(() => filter === "全部" ? works : works.filter((work) => work.type === filter), [filter, works]);
  const activeWork = opened === null ? null : works.find((work) => work.taskId === opened) ?? null;
  return (
    <PortalShell active="workshop" eyebrow="创作成果" title="我的作品展" subtitle="每一件作品，都记录着一个从好奇到实现的故事。">
      <ProjectShelf projects={projects} refresh={refresh} />
      <div className="gallery-toolbar"><div>{["全部", "网页作品", "实体作品"].map(item => <button type="button" className={filter === item ? "active" : ""} key={item} onClick={() => setFilter(item)}>{item}</button>)}</div><span>课程作品 {visible.filter(work => "href" in work).length} 件</span></div>
      {["我的课程作品", "灵感示例"].map((heading, index) => {
        const group = visible.filter(work => ("href" in work) === (index === 0));
        if (!group.length) return null;
        return (
          <section className="gallery-group" key={heading} aria-label={heading}>
            <h2>{heading}</h2>
            <div className="works-grid">
              {group.map(work => {
                const asset = taskFor(work.taskId);
                return (
                  <button type="button" className="work-card" key={work.taskId} onClick={() => setOpened(work.taskId)}>
                    <div className="work-preview has-task-art">
                      <img src={asset.cardImage} alt={asset.imageAlt} loading="lazy" />
                    </div>
                    <div className="work-copy">
                      <small>{work.type} · {work.date}</small>
                      <h2>{asset.title}</h2>
                      <p>{work.story}</p>
                      <div>{work.skill.split(" · ").map(skill => <span key={skill}>#{skill}</span>)}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        );
      })}
      {activeWork && <Modal label={taskFor(activeWork.taskId).title} close={() => setOpened(null)}>
        <article className="gallery-detail">
          <button aria-label="关闭作品" className="drawer-close" type="button" onClick={() => setOpened(null)}>×</button>
          <img src={taskFor(activeWork.taskId).cardImage} alt={taskFor(activeWork.taskId).imageAlt} />
          <small>{"href" in activeWork ? "本机作品" : "创意示例"} · {activeWork.type}</small>
          <h2>{taskFor(activeWork.taskId).title}</h2>
          <p>“{activeWork.story}”</p>
          {"courseId" in activeWork && state[activeWork.courseId].snapshot &&
            <SnapshotActions id={activeWork.courseId} title={taskFor(activeWork.taskId).title}
              snapshot={state[activeWork.courseId].snapshot!} />}
          {"href" in activeWork && <a className="chunky-button wide" href={activeWork.href}>再次打开作品 <b>➜</b></a>}
        </article>
      </Modal>}
    </PortalShell>
  );
}

function SnapshotActions({ id, title, snapshot }: { id: CourseId; title: string; snapshot: CourseSnapshot }) {
  const [error, setError] = useState("");
  const [original] = useState(() => {
    try {
      return localStorage.getItem(scopedKey(workspaceKey(id)));
    } catch {
      return undefined;
    }
  });

  function copy() {
    try {
      const project = createProject(id, title.slice(0, 26) + " · 通关副本", snapshot.workspace);
      window.location.assign("/workshop?project=" + project.id);
    } catch (cause) {
      setError(projectError(cause));
    }
  }

  function restore() {
    if (!window.confirm("恢复通关原版会替换当前课程草稿。确定继续吗？")) return;
    try {
      const key = scopedKey(workspaceKey(id));
      if (original === undefined || localStorage.getItem(key) !== original) {
        setError("草稿已变化或无法读取，请重新打开作品后再试。");
        return;
      }
      localStorage.setItem(key, JSON.stringify(snapshot));
      window.location.assign(coursePath("workshop", id));
    } catch {
      setError("恢复失败，请检查浏览器存储权限与空间。");
    }
  }

  return <div className="archive-actions">
    <a href={`/workshop?course=${id}&snapshot=1`}>运行通关原版</a>
    <button type="button" onClick={copy}>复制为自由作品</button>
    <button type="button" onClick={restore}>恢复通关原版</button>
    {error && <p role="alert">{error}</p>}
  </div>;
}
