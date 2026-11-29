"use client";
/* eslint-disable @next/next/no-img-element */

import { useMemo, useState } from "react";
import PortalShell from "../components/PortalShell";
import { TaskId, taskFor } from "../data/task-catalog";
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
  const [filter, setFilter] = useState("全部");
  const [opened, setOpened] = useState<TaskId | null>(null);
  const [scope, setScope] = useState("仅自己");
  const [sharePreview, setSharePreview] = useState(false);
  const completed = state.nightlight.stage === "completed";
  const works = useMemo(() => completed ? [
    { taskId: "nightlight" as const, type: "网页作品", skill: "条件 · 传感器", story: state.nightlight.reflection ?? "有人走近时，它会温柔地亮起来。", date: "刚刚完成" },
    ...baseWorks,
  ] : baseWorks, [completed, state.nightlight.reflection]);
  const visible = useMemo(() => filter === "全部" ? works : works.filter((work) => work.type === filter), [filter, works]);
  const activeWork = opened === null ? null : works.find((work) => work.taskId === opened) ?? null;
  return (
    <PortalShell eyebrow="创作成果" title="我的作品展" subtitle="每一件作品，都记录着一个从好奇到实现的故事。">
      <div className="gallery-toolbar"><div>{["全部", "网页作品", "实体作品"].map(item => <button type="button" className={filter === item ? "active" : ""} key={item} onClick={() => setFilter(item)}>{item}</button>)}</div><span>共 {visible.length} 件作品</span></div>
      <section className="works-grid">{visible.map((work) => { const asset = taskFor(work.taskId); return <button type="button" className="work-card" key={work.taskId} onClick={() => { setOpened(work.taskId); setScope("仅自己"); setSharePreview(false); }}><div className="work-preview has-task-art"><img src={asset.cardImage} alt={asset.imageAlt} loading="lazy" /></div><div className="work-copy"><small>{work.type} · {work.date}</small><h2>{asset.title}</h2><p>{work.story}</p><div><span>#{work.skill.split(" · ")[0]}</span><span>#{work.skill.split(" · ")[1]}</span><em>仅自己</em></div></div></button>; })}</section>
      {activeWork && (() => { const asset = taskFor(activeWork.taskId); return <div className="work-drawer-backdrop"><aside className="work-drawer"><button className="drawer-close" type="button" onClick={() => setOpened(null)}>×</button><div className="drawer-preview has-task-art"><img src={asset.cardImage} alt={asset.imageAlt} /></div><small>{activeWork.type} · {activeWork.date}</small><h2>{asset.title}</h2><p>“{activeWork.story}”</p><div className="drawer-skills"><span>#{activeWork.skill.split(" · ")[0]}</span><span>#{activeWork.skill.split(" · ")[1]}</span></div><label>谁可以看到？<div className="scope-switch">{["仅自己", "家庭分享"].map(item => <button type="button" key={item} className={scope === item ? "active" : ""} onClick={() => { setScope(item); setSharePreview(false); }}>{item}</button>)}</div></label>{scope === "家庭分享" && <div className={`privacy-note ${sharePreview ? "share-ready" : ""}`}>{sharePreview ? "✓ 已生成家庭分享演示状态；没有创建公网链接，也没有上传儿童数据。" : "需要监护人确认。比赛 Demo 只展示状态，不会上传作品或生成公网链接。"}</div>}{scope === "家庭分享" && !sharePreview && <button className="family-preview-button" type="button" onClick={() => setSharePreview(true)}>监护人确认 · 预览分享状态</button>}{activeWork.taskId === "nightlight" ? <a className="chunky-button wide" href="/lesson">再次打开作品 <b>➜</b></a> : <button className="chunky-button wide" type="button" disabled>Demo 暂未开放</button>}</aside></div>; })()}
    </PortalShell>
  );
}
