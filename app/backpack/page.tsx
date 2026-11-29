"use client";
/* eslint-disable @next/next/no-img-element */

import { useState } from "react";
import PortalShell from "../components/PortalShell";
import { TaskId, taskFor } from "../data/task-catalog";
import { useJourney } from "../features/journey/useJourney";

const skills = ["顺序", "循环", "条件", "输入输出", "数值", "布尔", "随机数", "传感器", "声音", "电机", "Wi-Fi", "AI 责任"];
const augustWorks = [
  { id: "trafficLight", skill: "循环" },
  { id: "smartGarden", skill: "传感" },
  { id: "sunriseAlarm", skill: "声音" },
] satisfies Array<{ id: TaskId; skill: string }>;
const julyWorks = [
  { id: "windmill", skill: "循环" },
  { id: "mazeGame", skill: "随机" },
  { id: "treehouseSignal", skill: "输出" },
] satisfies Array<{ id: TaskId; skill: string }>;

export default function BackpackPage() {
  const { state } = useJourney();
  const [skill, setSkill] = useState("循环");
  const [month, setMonth] = useState("八月");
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
  const monthWorks = month === "八月"
    ? completed ? [{ id: "nightlight" as const, skill: "条件" }, ...augustWorks] : augustWorks
    : julyWorks;
  return (
    <PortalShell active="backpack" eyebrow="成长记录" title="我的成长背包" subtitle="这里装着你学会的本领、完成的作品和坚持的每一步。">
      <section className={`growth-banner ${completed ? "journey-completed" : ""}`}><div><span>{completed ? "新徽章已收入背包" : "探险家"}</span><h2>{completed ? "智慧生活徽章" : "Lv.4"}</h2><p>{completed ? "自动小夜灯已完成，星辰碎片与经验已到账" : `当前经验 ${state.xp}%，继续创作就能升级`}</p><div><i style={{ width: `${state.xp}%` }} /></div></div><div className="badge-stack"><span>✦</span><span>⌁</span><span>{completed ? "✓" : "·"}</span></div><a href="/gallery">查看我的作品 ➜</a></section>
      <section className="backpack-grid">
        <article className="skill-map-card"><div className="card-head"><div><small>掌握的技能</small><h2>技能图谱</h2></div><b>已解锁 7 / 12</b></div><div className="skill-map">{skills.map((item, index) => <button type="button" key={item} className={`${index < 7 ? "unlocked" : "locked"} ${skill === item ? "active" : ""}`} onClick={() => index < 7 && setSkill(item)}><span>{index < 7 ? "✦" : "•"}</span><b>{item}</b></button>)}</div><div className="skill-detail"><span>当前技能</span><b>{skill}</b><p>{skill === "循环" ? "你已经会让动作重复执行，风车和灯光都能用到它。" : `你已经在项目任务中掌握了“${skill}”。`}</p></div><a className="next-skill" href="/lesson">下一个技能：传感器 <b>去解锁 ➜</b></a></article>
        <article className="relay-card"><span className="card-kicker green">{completed ? "下一次接力" : "进行中的接力"}</span><h2>小夜灯升级计划</h2><p>{completed ? "基础挑战已完成" : "第 3 周 / 共 4 周"}</p><div className="relay-line"><i className="done">1</i><span /><i className="done">2</i><span /><i className={completed ? "done" : "active"}>3</i><span /><i className={completed ? "active" : ""}>4</i></div><div className="relay-task"><small>{completed ? "进阶任务" : "本周任务"}</small><b>给小夜灯加一个手动开关</b><p>让自动模式和手动模式都能使用。</p></div><a className="chunky-button" href="/lesson">{completed ? "回看作品" : "去完成"} <b>➜</b></a></article>
      </section>
      <section className="month-card"><div className="card-head"><div><small>本月轨迹</small><h2>{month}的{monthWorks.length}次创作</h2></div><div className="month-switch"><button type="button" aria-label="查看上个月" disabled={month === "七月"} onClick={() => setMonth("七月")}>‹</button><b>{month}</b><button type="button" aria-label="查看下个月" disabled={month === "八月"} onClick={() => setMonth("八月")}>›</button></div></div><div className="creation-track">{monthWorks.map((item, index) => { const asset = taskFor(item.id); return <div key={item.id} className={item.id === "nightlight" ? "new-work" : ""}><span>{index + 1}</span><img src={asset.cardImage} alt={asset.imageAlt} loading="lazy" /><b>{asset.title}</b><small>{item.id === "nightlight" ? "刚刚完成 · 条件" : item.skill}</small></div>; })}</div></section>
      <section className={`real-world-card hardware-status-${hardwareStatus}`}><div><small>{hardwareCopy.kicker}</small><h2>{hardwareCopy.title}</h2><p>{hardwareCopy.text}</p></div><div className="physical-status-card"><span>{hardwareStatus === "completed" ? "✓" : hardwareStatus === "skipped" ? "↗" : "▦"}</span><b>{!completed ? "线上任务进行中" : hardwareStatus === "completed" ? "实体跟搭完成" : "线上作品完成"}</b><small>{!completed ? "完成后开启实体选项" : hardwareStatus === "completed" ? "人工自检 3/3" : "全部奖励已领取"}</small></div><a href={completed ? "/hardware" : "/lesson"}>{hardwareCopy.action} ➜</a></section>
    </PortalShell>
  );
}
