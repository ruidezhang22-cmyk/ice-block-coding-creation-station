"use client";
/* eslint-disable @next/next/no-img-element */

import { useCallback, useEffect, useRef, useState } from "react";
import PortalNav from "../components/PortalNav";
import PortalShell from "../components/PortalShell";
import { taskFor } from "../data/task-catalog";
import { findCounterexample } from "../features/workshop/runtime";
import { DevicePreview } from "../features/workshop/DevicePreview";
import { ShowcaseView } from "../features/creative/ShowcaseView";
import { CreativeStudio } from "../features/creative/CreativeStudio";
import { recordGrowth, trackChallenge } from "../features/creative/growth";
import { useSimulation } from "../features/workshop/useSimulation";
import { signature as programSignature } from "../features/workshop/compiler";
import { useWorkspace } from "../features/workshop/useWorkspace";
import { HintPanel, PredictionDialog } from "../features/workshop/TeachingPanel";
import { BeginnerGuideDialog, BlockCatalogDialog } from "../features/workshop/WorkshopHelp";
import { PracticePanel } from "../features/workshop/PracticePanel";
import { ObservationWindow } from "../features/workshop/ObservationWindow";
import { practiceExercises } from "../features/workshop/practice";
import { getHint } from "../features/workshop/tutor";
import { courseFromSearch, coursePath, type Course } from "../data/courses";
import { workspaceKey } from "../features/journey/journey-state";
import { useJourney } from "../features/journey/useJourney";
import "../workshop.css";

export default function WorkshopPage() {
  const { state, ready, startNightlight, enterWorkshop } = useJourney();
  const [challenge, setChallenge] = useState(false);
  const search = ready ? window.location.search : "";
  const params = new URLSearchParams(search);
  const projectId = params.get("project");
  const snapshotMode = params.get("snapshot") === "1";
  const course = courseFromSearch(search);
  const progress = state[course.id];
  const workshopAllowed = progress.problemConfirmed || progress.stage === "completed";
  useEffect(() => {
    if (!ready || projectId !== null || snapshotMode || !workshopAllowed) return;
    startNightlight(course.id);
    enterWorkshop(course.id);
  }, [ready, projectId, snapshotMode, workshopAllowed, startNightlight, enterWorkshop, course.id]);

  if (!ready) {
    return <PortalShell active="workshop" eyebrow="创作工坊" title="正在读取任务进度…" subtitle="小冰正在确认你已经走到哪一步。"><section className="hardware-gate"><span>···</span><h2>马上就好</h2></section></PortalShell>;
  }

  if (projectId !== null) return <CreativeStudio key={projectId} id={projectId} />;

  if (snapshotMode && progress.snapshot) {
    return <ShowcaseView project={{
      courseId: course.id, title: course.title + " · 通关原版",
      workspace: progress.snapshot.workspace, description: progress.reflection ?? "",
    }} />;
  }

  if (!workshopAllowed) {
    return <PortalShell active="workshop" eyebrow="创作工坊 · 尚未开启" title="先去场景里发现问题" subtitle="完成观察和问题选择后，工坊才会为你打开。"><section className="hardware-gate"><span>?</span><h2>为什么要制作{course.title}？</h2><p>先找到场景里的三条线索，再决定真正需要解决的问题。这样拼出来的程序才有明确目标。</p><a className="chunky-button" href={coursePath("lesson", course.id)}>返回任务序章 <b>➜</b></a></section></PortalShell>;
  }

  return <Studio course={course} key={course.id + challenge} challenge={challenge} switchMode={() => setChallenge(!challenge)} />;
}

function Studio({ course, challenge, switchMode }: { course: Course; challenge: boolean; switchMode: () => void }) {
  const { state, setProgramValid, recordTest, savePractice } = useJourney();
  const ageGroup = state.preferences.ageGroup;
  const [tab, setTab] = useState<"goal" | "code">("goal");
  const [debugTests, setDebugTests] = useState({ near: false, far: false });
  const [help, setHelp] = useState<"blocks" | "guide" | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [pseudoFullscreen, setPseudoFullscreen] = useState(false);
  const practiceIndex = state[course.id].practiceResults.length;
  const shellRef = useRef<HTMLElement>(null);
  const blocklyHost = useRef<HTMLDivElement>(null);
  const asset = taskFor(course.asset);
  const { id, presets, unit, input, output } = course;
  const exercises = practiceExercises(course);
  const simulation = useSimulation((scenario, signature) => {
    if (challenge) setDebugTests(previous => ({ ...previous, [scenario]: true }));
    else recordTest(scenario, id, signature);
  }, course);
  const updateProgram = useCallback((valid: boolean, signature: string | null, edit?: string) => {
    if (challenge) setDebugTests({ near: false, far: false });
    else setProgramValid(valid, signature, id, edit);
  }, [challenge, setProgramValid, id]);
  const storageKey = workspaceKey(id, challenge);
  const { error, errorId, level, setLevel, saveStatus, restore } = useWorkspace(
    blocklyHost, simulation, storageKey, challenge, updateProgram, course
  );
  const { workspace, distance, move, snapshot, running, pending, program, feedback, speed, setSpeed, countdownMs } = simulation;
  const { lightOn, message } = snapshot;
  const matchesSaved = !!program && programSignature(program) === state[id].programSignature;
  const tested = challenge ? debugTests : {
    near: matchesSaved && state[id].nearTestPassed, far: matchesSaved && state[id].farTestPassed,
  };
  const passed = tested.near && tested.far && !!program;
  const isFullscreen = fullscreen || pseudoFullscreen;

  useEffect(() => {
    const sync = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);

  useEffect(() => {
    if (challenge && program) trackChallenge(id, findCounterexample(program, course) !== null, passed);
  }, [challenge, id, passed, course, program]);

  async function toggleFullscreen() {
    const shell = shellRef.current;
    if (!shell) return;
    if (pseudoFullscreen) {
      setPseudoFullscreen(false);
      return;
    }
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
        return;
      }
      if (typeof shell.requestFullscreen === "function") {
        await shell.requestFullscreen();
        return;
      }
    } catch {
      // Fall back to a CSS-only fullscreen layout on browsers that reject it.
    }
    setPseudoFullscreen((value) => !value);
  }

  function hint(next: number) {
    if (next > 0) recordGrowth(id, "hint", next);
    simulation.stop();
    setLevel(next);
    const reversed = program && program.thenAction !== (program.operator === course.operator ? "on" : "off");
    const focus = reversed ? program.ifElse : program?.compare;
    workspace.current?.highlightBlock(next >= 3 ? focus ?? errorId : null);
  }

  return (
    <main ref={shellRef} className={`workshop-shell ${isFullscreen ? "is-fullscreen" : ""}`}>
      <header className="workshop-topbar">
        <a href={coursePath("lesson", course.id)} className="workshop-back">‹ <span>任务课</span></a>
        <div className="workshop-title">{id === "nightlight" ? <span className="mini-bulb" /> : <img width="44" height="44" style={{ borderRadius: 14, objectFit: "cover" }} src={asset.cardImage} alt="" />} <div><small>创作工坊 · 智能生活营</small><h1>{challenge ? `找 Bug · ${course.challenge}` : course.title}</h1></div></div>
        <div className="workshop-actions">
          <button type="button" className="workshop-fullscreen" onClick={toggleFullscreen} aria-pressed={isFullscreen} aria-label={isFullscreen ? "退出全屏" : "全屏"} title={isFullscreen ? "退出全屏" : "全屏显示"}>
            <span aria-hidden="true">{isFullscreen ? "⤢" : "⛶"}</span><b>{isFullscreen ? "退出全屏" : "全屏"}</b>
          </button>
          <div className="workshop-save"><i /> <b>{saveStatus}</b><span>{state.profile?.nickname ?? "星光小创客"}</span></div>
        </div>
      </header>

      <section className="workshop-body">
        <aside className="workshop-brief">
          <div className="brief-tabs"><button className={tab === "goal" ? "active" : ""} onClick={() => setTab("goal")}>任务</button><button className={tab === "code" ? "active" : ""} onClick={() => setTab("code")}>积木</button></div>
          {tab === "goal" ? <>
            <div className="brief-hero"><img src={asset.cardImage} alt={asset.imageAlt} /><span>挑战目标</span></div>
            <h2>{challenge ? course.challenge : course.choices[course.answer]}</h2>
            {challenge && <p>先观察运行结果，再检查两个分支。挑战在独立画布上进行。</p>}
            <p>{course.goal}</p>
            <div className="goal-checks"><div className={tested.near ? "done" : ""}><span>{tested.near ? "✓" : "1"}</span><b>{course.on}</b></div><div className={tested.far ? "done" : ""}><span>{tested.far ? "✓" : "2"}</span><b>{course.off}</b></div></div>
            <div className={`workshop-badge ${tested.near && tested.far ? "earned" : ""}`}><span>✦</span><div><small>{tested.near && tested.far ? "挑战完成" : "通关奖励"}</small><b>{challenge ? "找 Bug 挑战" : course.badge}</b></div></div>
          </> : <>
            <h2>积木小词典</h2>
            <p>点左侧分类，把积木拖到画布中。凹凸口对齐时就能连接。</p>
            <div className="block-legend"><span className="green">循环</span><b>重复观察环境</b><span className="purple">判断</span><b>选择不同动作</b><span className="blue">传感</span><b>读取{input}</b><span className="red">{output}</span><b>控制输出</b></div>
            <button className="restore-button" type="button" onClick={restore}>重新开始练习</button>
          </>}
        </aside>

        <section className="code-studio">
          <div className="studio-toolbar">
            <button className="debug-switch" onClick={switchMode}>{challenge ? "‹ 返回我的作品" : "找 Bug 挑战"}</button>
            <div className="studio-tools">
              <button type="button" onClick={() => workspace.current?.undo(false)} title="撤销">↶ <span>撤销</span></button>
              <button type="button" onClick={() => workspace.current?.undo(true)} title="重做">↷ <span>重做</span></button>
              <button type="button" onClick={restore} title="重置">↺ <span>重置</span></button>
              <button type="button" className="toolbar-help" onClick={() => setHelp("blocks")} title="查看全部积木" aria-label="查看全部积木"><span aria-hidden="true">▦</span> <span>查看全部积木</span></button>
              <button type="button" className="toolbar-help" onClick={() => setHelp("guide")} title="新手操作" aria-label="新手操作"><span aria-hidden="true">?</span> <span>新手操作</span></button>
            </div>
          </div>
          <div ref={blocklyHost} className="blockly-host" aria-label="积木编程画布" />
          <div className="error-strip" aria-live="polite">{error ? <><span>!</span><b>{error}</b></> : <><span className="ok">✓</span><b>{course.goal}</b></>}</div>
        </section>

        <aside className="simulator-panel">
          <div className="simulator-head"><div><small>实时预览</small><h2>{course.title}实验室</h2></div><span className="live-dot">● LIVE</span></div>
          <DevicePreview course={course} distance={distance} lightOn={lightOn} hasOutput={snapshot.hasOutput}
            color={program?.color} brightness={program?.brightness} />
          <div className="distance-control"><span><label htmlFor="distance-simulator">模拟{input}</label><em>{distance} {unit}</em></span><input id="distance-simulator" type="range" min={course.min} max={course.max} value={distance} onChange={(event) => move(Number(event.target.value))} /><div><small>{course.min}</small><small>{course.max}</small></div></div>
          <div className="distance-presets" aria-label="快速测试场景">
            <button className={distance === presets[0] ? "active" : ""} onClick={() => simulation.selectScenario(presets[0])}>{tested.near && "✓ "}{id === "nightlight" && "靠近 · "}{presets[0]} {unit}</button>
            <button className={distance === presets[1] ? "active" : ""} onClick={() => simulation.selectScenario(presets[1])}>{tested.far && "✓ "}{id === "nightlight" && "远离 · "}{presets[1]} {unit}</button>
          </div>
          <div className="runtime-controls">
            <button disabled={!snapshot.activeId} onClick={simulation.back} title="后退一步">|‹</button>
            <button disabled={!program} className={`run-button ${running ? "pause" : ""}`}
              onClick={() => running ? simulation.stop() : simulation.start("run")}>
              {running ? "Ⅱ" : "▶"}<span>{running ? "暂停" : "运行"}</span>
            </button>
            <button disabled={!program} onClick={() => simulation.start("step")} title="前进一步">›|</button>
            <button onClick={simulation.reset} title="复位">↺</button>
          </div>
          <div className="run-message">
            <img src={passed ? "/xiaobing-celebrate.webp" : error ? "/xiaobing-reminder.webp" : "/xiaobing-thinking.webp"} alt="小冰助手" />
            <p><small>{passed ? "两种场景都通过了！" : "小冰正在观察"}</small><b>{error || message}</b></p>
          </div>
          {feedback && <p className="prediction-result" role="status">{feedback}</p>}
          <ObservationWindow
            course={course}
            program={program}
            snapshot={snapshot}
            liveInput={distance}
            speed={speed}
            countdownMs={countdownMs}
            onSpeedChange={setSpeed}
            onLoadCase={simulation.selectScenario}
          />
          {!challenge && (
            <PracticePanel
              key={`${course.id}-${practiceIndex}`}
              course={course}
              exercises={exercises}
              index={practiceIndex}
              program={program}
              error={error}
              distance={distance}
              ageGroup={ageGroup}
              onAdvance={() => savePractice(id, practiceIndex, programSignature(program))}
              onRestart={() => savePractice(id, practiceIndex, null)}
            />
          )}
          <HintPanel level={level} text={getHint(program, error, level, distance, course)}
            onNext={() => hint(Math.min(5, level + 1))} onClose={() => hint(0)} />
          {passed && (challenge
            ? <button className="workshop-complete-cta" onClick={switchMode}>修好了！返回我的作品</button>
            : <a className="workshop-complete-cta" href={coursePath("lesson", course.id)}>测试完成，返回任务课 ➜</a>)}
        </aside>
      </section>
      {pending && <PredictionDialog course={course} distance={distance} onChoose={answer => {
        if (answer !== "unsure") recordGrowth(id, "prediction");
        simulation.start(pending, answer);
      }}
        onCancel={() => simulation.setPending(null)} />}
      {help === "blocks" && <BlockCatalogDialog course={course} onClose={() => setHelp(null)} />}
      {help === "guide" && <BeginnerGuideDialog course={course} onClose={() => setHelp(null)} />}
      <PortalNav active="workshop" />
    </main>
  );
}
