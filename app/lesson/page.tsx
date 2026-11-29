"use client";
/* eslint-disable @next/next/no-img-element */

import { useEffect, useState } from "react";
import PortalShell from "../components/PortalShell";
import { taskFor } from "../data/task-catalog";
import { useJourney } from "../features/journey/useJourney";

const steps = ["理解问题", "认识输入和输出", "进入工坊拼程序", "双场景运行测试", "说说你是怎么做到的"];
const clues = {
  sky: { title: "天色变暗了", detail: "现在是夜晚，路面看不清。" },
  visitor: { title: "有人正在靠近", detail: "来的人离小夜灯越来越近。" },
  lamp: { title: "小夜灯还没亮", detail: "它需要知道什么时候该行动。" },
} as const;

export default function LessonPage() {
  const nightlightAsset = taskFor("nightlight");
  const { state, startNightlight, discoverClue, confirmProblem, setLessonStep, enterWorkshop, completeNightlight } = useJourney();
  const [flipped, setFlipped] = useState(false);
  const [help, setHelp] = useState(false);
  const [problemHint, setProblemHint] = useState("");
  const [showCompletionChoice, setShowCompletionChoice] = useState(false);
  const testsPassed = state.nightlight.nearTestPassed && state.nightlight.farTestPassed;
  const completed = state.nightlight.stage === "completed";
  const active = Math.min(4, state.nightlight.lessonStep);
  const foundClues = state.nightlight.sceneClues;

  useEffect(() => { startNightlight(); }, [startNightlight]);

  const chooseProblem = (answer: "near" | "always" | "pretty") => {
    if (answer !== "near") {
      setProblemHint(answer === "always" ? "一直亮会浪费电，再看看“有人靠近”这条线索。" : "颜色很有趣，但先解决夜路看不清的问题。 ");
      return;
    }
    setProblemHint("");
    confirmProblem();
  };

  const advance = () => {
    if (active === 0) { setLessonStep(1); return; }
    if (active === 1) { setFlipped(true); setLessonStep(2); }
  };
  const openWorkshop = () => { enterWorkshop(); window.location.assign("/workshop"); };
  const finish = (reflection: string) => { completeNightlight(reflection); setShowCompletionChoice(true); };

  if (!state.nightlight.problemConfirmed) {
    return (
      <PortalShell eyebrow="智能生活营 · 任务序章" title="自动小夜灯" subtitle="先观察场景、找出线索，再决定真正要解决的问题。">
        <section className="scene-prologue">
          <div className="scene-stage">
            <img src={nightlightAsset.sceneImage} alt="夜晚小路上有人走近，一盏小夜灯还没有亮起" />
            {(Object.keys(clues) as Array<keyof typeof clues>).map((id) => (
              <button key={id} type="button" className={`scene-hotspot hotspot-${id} ${foundClues.includes(id) ? "found" : ""}`} onClick={() => discoverClue(id)} aria-label={`观察线索：${clues[id].title}`}>
                <span>{foundClues.includes(id) ? "✓" : "?"}</span>
              </button>
            ))}
            <div className="scene-counter"><b>{foundClues.length}/3</b><span>已找到线索</span></div>
          </div>
          <aside className="scene-clue-panel">
            <span className="card-kicker blue">环节 A · 看一看</span>
            <h2>{foundClues.length < 3 ? "画面里发生了什么？" : "线索找齐了！"}</h2>
            <p>点击画面中轻轻跳动的三个位置。小冰不会直接给答案。</p>
            <div className="scene-clue-list">{(Object.keys(clues) as Array<keyof typeof clues>).map((id, index) => {
              const found = foundClues.includes(id);
              return <div key={id} className={found ? "found" : ""}><span>{found ? "✓" : index + 1}</span><div><b>{found ? clues[id].title : "等待发现"}</b><small>{found ? clues[id].detail : "去画面里找一找"}</small></div></div>;
            })}</div>
            {foundClues.length === 3 && <div className="problem-picker"><small>环节 C · 选问题</small><h3>我们最需要解决什么？</h3><button type="button" onClick={() => chooseProblem("always")}>让灯整晚一直亮着</button><button type="button" className="recommended" onClick={() => chooseProblem("near")}>有人靠近时，自动亮起来</button><button type="button" onClick={() => chooseProblem("pretty")}>把灯换成更多颜色</button>{problemHint && <p>{problemHint}</p>}</div>}
          </aside>
        </section>
      </PortalShell>
    );
  }

  return (
    <PortalShell eyebrow="智能生活营 · 项目课" title="自动小夜灯" subtitle="从刚才发现的问题出发，把生活里的变化变成程序。">
      <section className="lesson-layout">
        <div className="lesson-story-column">
          <article className="story-card story-card-image"><img src={nightlightAsset.sceneImage} alt="自动小夜灯任务场景" /><div><span className="card-kicker blue">你发现的问题</span><h2>有人靠近时，让小夜灯自动亮起来</h2><p>距离是环境给程序的输入；灯亮或灯灭，是程序做出的输出。</p></div></article>
          <button type="button" className={`knowledge-card ${flipped ? "flipped" : ""}`} onClick={() => setFlipped(!flipped)}><div><small>输入 · 感知</small><b>{flipped ? "传感器把距离告诉程序" : "有人靠近？"}</b></div><span>➜</span><div><small>输出 · 行动</small><b>{flipped ? "程序命令灯执行动作" : "灯亮起来！"}</b></div><em>{flipped ? "点击收起" : "点击翻开解释"}</em></button>
          <article className={`lesson-xiaobing ${help ? "show-help" : ""}`}><img src={testsPassed ? "/xiaobing-celebrate.png" : help ? "/xiaobing-reminder.png" : "/xiaobing-thinking.png"} alt="小冰提示" /><div><small>小冰提示</small><b>{testsPassed ? "靠近会亮、远离会灭，两种情况都验证成功啦！" : help ? "先找到“有人靠近”这个输入，再用“如果”积木做判断。" : "输入和输出之间，需要一个判断哦！"}</b><button type="button" onClick={() => setHelp(!help)}>{help ? "我明白了" : "我卡住了"}</button></div></article>
        </div>

        <div className="lesson-steps-card">
          <div className="lesson-progress-ring"><b>{completed ? 5 : active + 1}</b><span>/5</span></div><small className="card-kicker yellow">任务路线</small><h2>{completed ? "线上作品已经完成" : "一步一步完成挑战"}</h2>
          <div className="step-list">{steps.map((step, index) => {
            const done = completed || index < active || (index === 3 && testsPassed);
            return <button type="button" key={step} className={`${index === active && !completed ? "active" : ""} ${done ? "done" : ""}`} disabled><span>{done ? "✓" : index + 1}</span><div><small>{done ? "已完成" : index === active ? "当前步骤" : "尚未开启"}</small><b>{step}</b>{index === active && !completed && <p>{index === 2 ? "进入创作工坊，把判断逻辑拼出来。" : index === 3 ? "分别模拟人物靠近和远离。" : index === 4 ? "选一句话总结你的办法。" : "完成左侧内容，再继续下一步。"}</p>}</div><em>›</em></button>;
          })}</div>
          {!completed && active < 2 && <button className="chunky-button wide" type="button" onClick={advance}>完成这一步 <b>➜</b></button>}
          {!completed && (active === 2 || active === 3) && <button className="chunky-button wide" type="button" onClick={openWorkshop}>{testsPassed ? "查看测试结果" : "进入创作工坊"} <b>➜</b></button>}
          {!completed && active === 4 && testsPassed && <div className="reflection-choices"><b>我是这样做到的：</b><button type="button" onClick={() => finish("我用距离作为输入，再用条件判断控制灯光。")}>距离是输入，判断决定灯光</button><button type="button" onClick={() => finish("我先运行，再测试靠近和远离，发现问题就调整。")}>运行、测试，再调整程序</button></div>}
          {!completed && active === 4 && !testsPassed && <button className="chunky-button wide" type="button" onClick={openWorkshop}>还差两种测试，去工坊 <b>➜</b></button>}
          {completed && !showCompletionChoice && <a className="chunky-button wide" href="/backpack">查看新徽章和作品 <b>➜</b></a>}
        </div>
      </section>

      {showCompletionChoice && <div className="completion-overlay" role="dialog" aria-modal="true" aria-label="选择作品完成方式"><div className="completion-dialog"><img src="/xiaobing-celebrate.png" alt="小冰庆祝" /><span className="card-kicker green">线上任务完成</span><h2>你的程序已经是一件完整作品！</h2><p>没有实体冰块也能获得全部奖励。想继续的话，可以照着屏幕把同一套逻辑搭出来。</p><div><a className="online-choice" href="/backpack"><b>完成线上作品</b><span>领取奖励并收入背包</span></a><a className="hardware-choice" href="/hardware"><b>照着屏幕搭出来</b><span>可随时跳过，之后还能继续</span></a></div></div></div>}
    </PortalShell>
  );
}
