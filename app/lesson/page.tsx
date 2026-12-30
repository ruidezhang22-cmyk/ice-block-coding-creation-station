"use client";
/* eslint-disable @next/next/no-img-element */

import { useEffect, useState } from "react";
import { Modal } from "../components/Modal";
import PortalShell from "../components/PortalShell";
import { courseFromSearch, coursePath } from "../data/courses";
import { useJourney } from "../features/journey/useJourney";

const steps = ["理解问题", "认识输入和输出", "进入工坊拼程序", "双场景运行测试", "说说你是怎么做到的"];
export default function LessonPage() {
  const { state, ready, startNightlight, discoverClue, confirmProblem, setLessonStep, enterWorkshop, completeNightlight } = useJourney();
  const course = courseFromSearch(ready ? window.location.search : "");
  const { id, clues, goal, input, output, title } = course;
  const progress = state[id];
  const [flipped, setFlipped] = useState(false);
  const [help, setHelp] = useState(false);
  const [problemHint, setProblemHint] = useState("");
  const [needsRetest, setNeedsRetest] = useState(false);
  const [showCompletionChoice, setShowCompletionChoice] = useState(false);
  const testsPassed = progress.nearTestPassed && progress.farTestPassed;
  const completed = progress.stage === "completed";
  const active = Math.min(4, progress.lessonStep);
  const foundClues = progress.sceneClues;

  useEffect(() => {
    if (ready) startNightlight(id);
  }, [ready, id, startNightlight]);

  function chooseProblem(index: number) {
    if (index !== course.answer) {
      setProblemHint(Object.values(clues)[1][1] + "再想一想，什么时候需要行动？");
      return;
    }
    setProblemHint("");
    confirmProblem(id);
  }

  const advance = () => {
    if (active === 0) { setLessonStep(1, id); return; }
    if (active === 1) { setFlipped(true); setLessonStep(2, id); }
  };
  const openWorkshop = () => { enterWorkshop(id); window.location.assign(coursePath("workshop", id)); };
  const finish = async (reflection: string) => {
    if (await completeNightlight(reflection, id)) setShowCompletionChoice(true);
    else setNeedsRetest(true);
  };

  if (!progress.problemConfirmed && !completed) {
    return (
      <PortalShell active="camp" eyebrow="智能生活营 · 任务序章" title={title} subtitle="先观察场景、找出线索，再决定真正要解决的问题。">
        <section className="scene-prologue">
          <div className="scene-stage">
            <img src={course.scene} alt={title} />
            {(Object.keys(clues) as Array<keyof typeof clues>).map((id) => (
              <button key={id} type="button" className={`scene-hotspot hotspot-${id} ${foundClues.includes(id) ? "found" : ""}`} disabled={!ready} onClick={() => discoverClue(id, course.id)} aria-label={`观察线索：${clues[id][0]}`}>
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
              return <div key={id} className={found ? "found" : ""}><span>{found ? "✓" : index + 1}</span><div><b>{found ? clues[id][0] : "等待发现"}</b><small>{found ? clues[id][1] : "去画面里找一找"}</small></div></div>;
            })}</div>
            {foundClues.length === 3 && <div className="problem-picker"><small>环节 C · 选问题</small><h3>我们最需要解决什么？</h3>{course.choices.map((choice, index) => (
              <button type="button" key={choice} onClick={() => chooseProblem(index)}>{choice}</button>
            ))}{problemHint && <p>{problemHint}</p>}</div>}
          </aside>
        </section>
      </PortalShell>
    );
  }

  return (
    <PortalShell active="camp" eyebrow="智能生活营 · 项目课" title={title} subtitle="从刚才发现的问题出发，把生活里的变化变成程序。">
      <section className="lesson-layout">
        <div className="lesson-story-column">
          <article className="story-card story-card-image"><img src={course.scene} alt={title} /><div><span className="card-kicker blue">你发现的问题</span><h2>{course.choices[course.answer]}</h2><p>{goal}</p></div></article>
          <button type="button" className={`knowledge-card ${flipped ? "flipped" : ""}`} onClick={() => setFlipped(!flipped)}><div><small>输入 · 感知</small><b>{flipped ? `程序读取${input}` : input}</b></div><span>➜</span><div><small>输出 · 行动</small><b>{flipped ? `程序控制${output}` : output}</b></div><em>{flipped ? "点击收起" : "点击翻开解释"}</em></button>
          <article className={`lesson-xiaobing ${help ? "show-help" : ""}`}><img src={testsPassed ? "/xiaobing-celebrate.webp" : help ? "/xiaobing-reminder.webp" : "/xiaobing-thinking.webp"} alt="小冰提示" /><div><small>小冰提示</small><b>{testsPassed ? "两种情况都验证成功啦！" : help ? `用“如果”判断${input}，再选择${output}的动作。` : "输入和输出之间，需要一个判断哦！"}</b><button type="button" onClick={() => setHelp(!help)}>{help ? "我明白了" : "我卡住了"}</button></div></article>
        </div>

        <div className="lesson-steps-card">
          <div className="lesson-progress-ring"><b>{completed ? 5 : active + 1}</b><span>/5</span></div><small className="card-kicker yellow">任务路线</small><h2>{completed ? "线上作品已经完成" : "一步一步完成挑战"}</h2>
          <div className="step-list">{steps.map((step, index) => {
            const done = completed || index < active || (index === 3 && testsPassed);
            return <button type="button" key={step} className={`${index === active && !completed ? "active" : ""} ${done ? "done" : ""}`} disabled><span>{done ? "✓" : index + 1}</span><div><small>{done ? "已完成" : index === active ? "当前步骤" : "尚未开启"}</small><b>{step}</b>{index === active && !completed && <p>{index === 2 ? "进入创作工坊，把判断逻辑拼出来。" : index === 3 ? `试试 ${course.presets.join(" 和 ")} ${course.unit}。` : index === 4 ? "选一句话总结你的办法。" : "完成左侧内容，再继续下一步。"}</p>}</div><em>›</em></button>;
          })}</div>
          {!completed && active < 2 && <button className="chunky-button wide" type="button" onClick={advance}>完成这一步 <b>➜</b></button>}
          {!completed && (active === 2 || active === 3) && <button className="chunky-button wide" type="button" onClick={openWorkshop}>{testsPassed ? "查看测试结果" : "进入创作工坊"} <b>➜</b></button>}
          {!completed && active === 4 && testsPassed && !needsRetest && <div className="reflection-choices"><b>我是这样做到的：</b><button type="button" onClick={() => finish(course.reflection)}>{course.reflection}</button><button type="button" onClick={() => finish("我先运行，再测试两种情况，发现问题就调整。")}>运行、测试，再调整程序</button></div>}
          {!completed && active === 4 && (!testsPassed || needsRetest) && <button className="chunky-button wide" type="button" onClick={openWorkshop}>{needsRetest ? "作品或进度已变化，返回工坊核对" : "返回工坊完成测试"} <b>➜</b></button>}
          {completed && <button className="chunky-button wide" type="button" onClick={openWorkshop}>回到工坊</button>}
          {completed && !showCompletionChoice && <a className="chunky-button wide" href="/backpack">查看新徽章和作品 <b>➜</b></a>}
        </div>
      </section>

      {showCompletionChoice && <Modal label="选择作品完成方式" close={() => setShowCompletionChoice(false)}><div className="completion-dialog"><img src="/xiaobing-celebrate.webp" alt="小冰庆祝" /><span className="card-kicker green">线上任务完成</span><h2>你的程序已经是一件完整作品！</h2><p>{title}已收入背包，你获得了{course.badge}。</p><div><a className="online-choice" href="/backpack"><b>完成线上作品</b><span>查看奖励和作品</span></a>{id === "nightlight" ? <a className="hardware-choice" href="/hardware"><b>照着屏幕搭出来</b><span>可随时跳过，之后还能继续</span></a> : <a className="hardware-choice" href="/camp"><b>返回营地</b><span>选择下一个挑战</span></a>}</div></div></Modal>}
    </PortalShell>
  );
}
