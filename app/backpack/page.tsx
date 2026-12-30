"use client";

import { courses, coursePath } from "../data/courses";
import { GrowthPanel } from "../features/creative/GrowthPanel";
import { useProjects } from "../features/creative/useProjects";
import PortalShell from "../components/PortalShell";
import { completedCourses, COURSE_IDS } from "../features/journey/journey-state";
import { useJourney } from "../features/journey/useJourney";

export default function BackpackPage() {
  const { state } = useJourney();
  const { projects } = useProjects();
  const completed = state.nightlight.stage === "completed";
  const hardwareStatus = state.nightlight.hardwareGuideStatus;
  const hardwareCopy = !completed
    ? { kicker: "实体跟搭尚未开启", title: "先完成自动小夜灯线上作品", text: "完成网页编程和双场景测试后，可以选择是否照着屏幕搭实体。", action: "继续线上任务" }
    : hardwareStatus === "completed"
    ? { kicker: "实体跟搭完成", title: "自动小夜灯 · 屏幕与实体已对照", text: "三项人工自检已经确认，可以随时回看对照卡。", action: "回看实体跟搭" }
    : hardwareStatus === "in_progress"
      ? { kicker: `实体跟搭 ${state.nightlight.hardwareGuideStep + 1}/6`, title: "上次搭到这里", text: "线上作品已经完成，实体跟搭可以从上次步骤继续。", action: "继续实体跟搭" }
      : hardwareStatus === "skipped"
        ? { kicker: "线上作品已完整保存", title: "实体跟搭已暂时跳过", text: "不影响奖励与作品；有实体冰块时再继续即可。", action: "继续实体跟搭" }
        : { kicker: "可选增强体验", title: "把屏幕里的创意带到身边", text: "有实体冰块时，可以用对照卡照着屏幕搭出来。", action: "开始实体跟搭" };
  const earned = completedCourses(state);
  const latest = earned[0];
  return (
    <PortalShell active="backpack" eyebrow="成长记录" title="我的成长背包" subtitle="这里装着你学会的本领、完成的作品和坚持的每一步。">
      <section className={`growth-banner ${latest ? "journey-completed" : ""}`}>
        <div>
          <span>{latest ? "最近获得" : "我的第一枚徽章"}</span>
          <h2>{latest?.badge ?? "完成课程，点亮徽章"}</h2>
          <p>已完成 {earned.length} / {COURSE_IDS.length} 门课程</p>
          <div><i style={{ width: `${earned.length / COURSE_IDS.length * 100}%` }} /></div>
        </div>
        <div className="badge-stack">{earned.map(course => <span key={course.id} title={course.badge}>✓</span>)}</div>
        <a href="/gallery">查看我的作品 ➜</a>
      </section>
      {state.preferences.favorites.length > 0 && <section className="student-list" aria-label="收藏的任务">
        {state.preferences.favorites.map(id => <a key={id} className="chunky-button" href={coursePath("lesson", id)}>♥ {courses[id].title}</a>)}
      </section>}
      <GrowthPanel state={state} projects={projects} />
      <section className={`real-world-card hardware-status-${hardwareStatus}`}><div><small>{hardwareCopy.kicker}</small><h2>{hardwareCopy.title}</h2><p>{hardwareCopy.text}</p></div><div className="physical-status-card"><span>{hardwareStatus === "completed" ? "✓" : hardwareStatus === "skipped" ? "↗" : "▦"}</span><b>{!completed ? "线上任务进行中" : hardwareStatus === "completed" ? "实体跟搭完成" : "线上作品完成"}</b><small>{!completed ? "完成后开启实体选项" : hardwareStatus === "completed" ? "人工自检 3/3" : "全部奖励已领取"}</small></div><a href={completed ? "/hardware" : "/lesson"}>{hardwareCopy.action} ➜</a></section>
    </PortalShell>
  );
}
