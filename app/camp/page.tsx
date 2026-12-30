"use client";
/* eslint-disable @next/next/no-html-link-for-pages, @next/next/no-img-element */

import PortalShell from "../components/PortalShell";
import { courses, coursePath } from "../data/courses";
import { taskFor } from "../data/task-catalog";
import { useProjects } from "../features/creative/useProjects";
import { completedCourses } from "../features/journey/journey-state";
import MapIcon from "../components/MapIcon";
import { useJourney } from "../features/journey/useJourney";
import { missions } from "../data/missions";

const tasks = [missions.night, missions.alarm, missions.fan];

export default function CampPage() {
  const { state } = useJourney();
  const { projects } = useProjects();
  const id = state.activeCourse;
  const course = courses[id];
  const progressState = state[id];
  const hardwareReady = state.nightlight.stage === "completed";
  const completed = progressState.stage === "completed";
  const progressStep = completed ? 5 : Math.min(4, progressState.lessonStep);
  const progress = progressStep * 20;
  const continueHref = coursePath(progressState.stage === "building" ? "workshop" : "lesson", id);
  const continueLabel = completed ? "回看任务" : progressState.stage === "tested" ? "完成任务收尾" : progressState.stage === "building" ? "继续调试" : progressStep ? "继续任务" : "开始第一步";
  const art = taskFor(course.asset);
  return (
    <PortalShell active="camp" eyebrow="今日营地" title={<>你好，<span>{state.profile?.nickname ?? "星光小创客"}！</span></>} subtitle={progressStep ? "小冰已经为你准备好今天的冒险。" : "第一次来？点进任务，找到三个跳动的线索，再去工坊拼积木。"}>
      <section className="camp-dashboard">
        <article className="continue-card">
          <div className="continue-art"><img src={art.cardImage} alt={art.imageAlt} /></div>
          <div className="continue-copy"><span className="card-kicker blue">{completed ? "挑战成果" : "继续冒险"}</span><h2>{art.title}</h2><p>{completed ? "程序已经通过双场景测试，并收藏进成长背包。" : course.goal}</p><div className="big-progress"><i style={{ width: `${progress}%` }} /></div><div className="progress-copy"><b>已完成 {progressStep} / 5 步</b><span>{completed ? "全部完成" : `还差 ${5 - progressStep} 步`}</span></div><a className="chunky-button" href={continueHref}>{continueLabel} <b>➜</b></a></div>
        </article>

        <aside className={`daily-card ${completed ? "completed" : ""}`}>
          <span className="card-kicker yellow">今日挑战</span><div className="daily-star">✦</div><h2>{completed ? "挑战完成！" : "完成" + course.title}</h2><p>{completed ? course.stars + " 颗星辰碎片已经放进背包。" : "完成课程、编程、双场景测试与反思"}</p><div className="daily-progress"><i style={{ width: `${progress}%` }} /></div><a className="chunky-button" href={completed ? "/backpack" : continueHref}>{completed ? "查看已领取奖励" : "去完成挑战"}</a>
        </aside>
      </section>

      <div className="section-title"><div><small>小冰精选</small><h2>下一站去哪儿？</h2></div><a href="/">查看完整地图 ➜</a></div>
      <section className="task-grid">
        {tasks.map((task, index) => {
          const target = courses[task.course!];
          const asset = taskFor(target.asset);
          return (
            <button type="button" key={task.id} className={`task-card tone-blue ${id === target.id ? "selected" : ""}`}
              onClick={() => window.location.assign(coursePath("lesson", target.id))}>
              <div className="task-thumb"><img src={asset.cardImage} alt={asset.imageAlt} loading="lazy" /></div>
              <span className="task-number">0{index + 1}</span><small>{task.camp}</small>
              <h3>{asset.title}</h3><p>{target.skill}</p>
              <div className="task-meta"><span>{"★".repeat(task.stars)}{"☆".repeat(3 - task.stars)}</span><b>{task.duration}</b></div>
              <em>{state[target.id].stage === "completed" ? "回看任务" : "进入任务"}</em>
            </button>
          );
        })}
      </section>

      <section className="quick-grid">
        <a href="/gallery"><span><MapIcon name="gallery" /></span><div><small>我的成果</small><b>打开作品展</b></div><em>{completedCourses(state).length + projects.length} 件作品</em></a>
        <a href={hardwareReady ? "/hardware" : "/lesson"}><span><MapIcon name="device" /></span><div><small>屏幕走向现实</small><b>实体跟搭</b></div><em>{hardwareReady ? state.nightlight.hardwareGuideStatus === "completed" ? "已完成" : "可选体验" : "完成线上任务后开启"}</em></a>
        <a href="/backpack"><span><MapIcon name="growth" /></span><div><small>我的成长</small><b>查看成长背包</b></div><em>查看成长档案</em></a>
      </section>
    </PortalShell>
  );
}
