"use client";
/* eslint-disable @next/next/no-html-link-for-pages, @next/next/no-img-element */

import { useState } from "react";
import PortalShell from "../components/PortalShell";
import { TaskId, taskFor } from "../data/task-catalog";
import { useJourney } from "../features/journey/useJourney";

const tasks = [
  { id: "campPathLights", tone: "yellow", camp: "星光起步营", skill: "顺序 · 输出", time: "20 分钟", stars: 1 },
  { id: "windmill", tone: "blue", camp: "智能生活营", skill: "循环 · 电机", time: "25 分钟", stars: 2 },
  { id: "treehouseSignal", tone: "green", camp: "山野小创客营", skill: "条件 · 传感", time: "30 分钟", stars: 3 },
] satisfies Array<{ id: TaskId; tone: string; camp: string; skill: string; time: string; stars: number }>;

export default function CampPage() {
  const { state, startNightlight } = useJourney();
  const [selected, setSelected] = useState(0);
  const completed = state.nightlight.stage === "completed";
  const progressStep = completed ? 5 : Math.min(4, state.nightlight.lessonStep);
  const progress = progressStep * 20;
  const continueHref = state.nightlight.stage === "building" ? "/workshop" : "/lesson";
  const continueLabel = completed ? "回看任务" : state.nightlight.stage === "tested" ? "完成任务收尾" : state.nightlight.stage === "building" ? "继续调试" : "继续任务";
  const nightlight = taskFor("nightlight");
  return (
    <PortalShell active="camp" eyebrow="今日营地" title={<>晚上好，<span>{state.profile?.nickname ?? "星光小创客"}！</span></>} subtitle="小冰已经为你准备好今天的冒险。">
      <section className="camp-dashboard">
        <article className="continue-card">
          <div className="continue-art"><img src={nightlight.cardImage} alt={nightlight.imageAlt} /></div>
          <div className="continue-copy"><span className="card-kicker blue">{completed ? "挑战成果" : "继续冒险"}</span><h2>{nightlight.title}</h2><p>{completed ? "程序已经通过远近测试，并收藏进成长背包。" : "让小灯学会在有人靠近时自动亮起来。"}</p><div className="big-progress"><i style={{ width: `${progress}%` }} /></div><div className="progress-copy"><b>已完成 {progressStep} / 5 步</b><span>{completed ? "全部完成" : `还差 ${5 - progressStep} 步`}</span></div><a className="chunky-button" href={continueHref} onClick={startNightlight}>{continueLabel} <b>➜</b></a></div>
        </article>

        <aside className={`daily-card ${completed ? "completed" : ""}`}>
          <span className="card-kicker yellow">今日挑战</span><div className="daily-star">✦</div><h2>{completed ? "挑战完成！" : "完成自动小夜灯"}</h2><p>{completed ? "3 颗星辰碎片已经放进背包。" : "完成课程、编程、远近测试与反思"}</p><div className="daily-progress"><i style={{ width: `${progress}%` }} /></div><a className="chunky-button" href={completed ? "/backpack" : continueHref} onClick={startNightlight}>{completed ? "查看已领取奖励" : "去完成挑战"}</a>
        </aside>
      </section>

      <div className="section-title"><div><small>小冰精选</small><h2>下一站去哪儿？</h2></div><a href="/">查看完整地图 ➜</a></div>
      <section className="task-grid">
        {tasks.map((task, index) => { const asset = taskFor(task.id); return <button type="button" key={task.id} className={`task-card tone-${task.tone} ${selected === index ? "selected" : ""}`} onClick={() => setSelected(index)} aria-label={`${asset.title}，Demo 暂未开放`}><div className="task-thumb"><img src={asset.cardImage} alt={asset.imageAlt} loading="lazy" /></div><span className="task-number">0{index + 1}</span><small>{task.camp}</small><h3>{asset.title}</h3><p>{task.skill}</p><div className="task-meta"><span>{"★".repeat(task.stars)}{"☆".repeat(3 - task.stars)}</span><b>{task.time}</b></div><em>Demo 暂未开放</em></button>; })}
      </section>

      <section className="quick-grid">
        <a href="/gallery"><span>▧</span><div><small>我的成果</small><b>打开作品展</b></div><em>{completed ? "6 件作品" : "5 件作品"}</em></a>
        <a href={completed ? "/hardware" : "/lesson"}><span>⌁</span><div><small>屏幕走向现实</small><b>实体跟搭</b></div><em>{completed ? state.nightlight.hardwareGuideStatus === "completed" ? "已完成" : "可选体验" : "完成线上任务后开启"}</em></a>
        <a href="/backpack"><span>✦</span><div><small>本周成长</small><b>查看成长背包</b></div><em>解锁 7 / 12</em></a>
      </section>
    </PortalShell>
  );
}
