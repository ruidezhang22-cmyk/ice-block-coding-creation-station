"use client";
/* eslint-disable @next/next/no-img-element */

import { useEffect, useRef, useState } from "react";
import PortalNav from "../components/PortalNav";
import PortalShell from "../components/PortalShell";
import { taskFor } from "../data/task-catalog";
import { createWorkshopTheme, defineIceBlocks, makeStarter, WORKSHOP_TOOLBOX } from "../features/workshop/blocks";
import { compileNightlight } from "../features/workshop/compiler";
import { buildRuntimeSteps, distanceToVisitorLeft, evaluateNightlightScenario } from "../features/workshop/runtime";
import type { BlocklyApi, BlocklyWorkspace, Program, RuntimeSnapshot } from "../features/workshop/types";
import { NIGHTLIGHT_WORKSPACE_KEY } from "../features/journey/journey-state";
import { useJourney } from "../features/journey/useJourney";
import "../workshop.css";

export default function WorkshopPage() {
  const nightlightAsset = taskFor("nightlight");
  const { state, ready, enterWorkshop, setProgramValid, recordTest } = useJourney();
  const workshopAllowed = state.nightlight.problemConfirmed || state.nightlight.stage === "completed";
  const blocklyHost = useRef<HTMLDivElement>(null);
  const workspace = useRef<BlocklyWorkspace | null>(null);
  const blockly = useRef<BlocklyApi | null>(null);
  const program = useRef<Program | null>(null);
  const distanceRef = useRef(55);
  const stepRef = useRef(0);
  const history = useRef<RuntimeSnapshot[]>([]);
  const timer = useRef<number | null>(null);
  const runRef = useRef(false);
  const lightRef = useRef(false);
  const messageRef = useRef("先拖动积木，再点运行试试看！");
  const activeRef = useRef<string | null>(null);
  const testedRef = useRef({ near: state.nightlight.nearTestPassed, far: state.nightlight.farTestPassed });
  const [distance, setDistance] = useState(55);
  const [lightOn, setLightOn] = useState(false);
  const [lightColor, setLightColor] = useState("#FFE15A");
  const [brightness, setBrightness] = useState(80);
  const [isRunning, setIsRunning] = useState(false);
  const [message, setMessage] = useState("先拖动积木，再点运行试试看！");
  const [errors, setErrors] = useState<string[]>([]);
  const [saveStatus, setSaveStatus] = useState("正在准备工坊…");
  const [tested, setTested] = useState({ near: state.nightlight.nearTestPassed, far: state.nightlight.farTestPassed });
  const [tab, setTab] = useState<"goal" | "code">("goal");

  const syncSnapshot = (snapshot: RuntimeSnapshot) => {
    stepRef.current = snapshot.step;
    lightRef.current = snapshot.lightOn;
    activeRef.current = snapshot.activeId;
    messageRef.current = snapshot.message;
    setLightOn(snapshot.lightOn);
    setMessage(snapshot.message);
    workspace.current?.highlightBlock(snapshot.activeId);
  };

  const stop = (label?: string) => {
    runRef.current = false;
    setIsRunning(false);
    if (timer.current) window.clearInterval(timer.current);
    timer.current = null;
    if (label) { messageRef.current = label; setMessage(label); }
  };

  const nextStep = () => {
    const compiled = program.current;
    if (!compiled) { stop("积木还没拼完整，看看下方提示吧。"); return; }
    const steps = buildRuntimeSteps(compiled, distanceRef.current);
    if (stepRef.current >= steps.length) stepRef.current = 1;
    const step = steps[stepRef.current];
    history.current.push({ step: stepRef.current, lightOn: lightRef.current, message: messageRef.current, activeId: activeRef.current });
    activeRef.current = step.blockId;
    workspace.current?.highlightBlock(step.blockId);
    messageRef.current = step.label;
    setMessage(step.label);
    if (step.action) {
      const on = step.action === "on";
      lightRef.current = on;
      setLightOn(on);
      setBrightness(compiled.brightness);
      setLightColor(compiled.color);
      const evaluation = evaluateNightlightScenario(distanceRef.current, step.action);
      if (!evaluation.passed) {
        stepRef.current += 1;
        stop(evaluation.scenario === "near" ? "这次靠近后灯没有亮，检查条件方向和距离数值。" : "这次远离后灯仍然亮着，检查“否则”里的关灯积木。");
        return;
      }
      const nextTested = { ...testedRef.current, [evaluation.scenario]: true };
      testedRef.current = nextTested;
      setTested(nextTested);
      recordTest(evaluation.scenario);
    }
    stepRef.current += 1;
  };

  const toggleRun = () => {
    if (runRef.current) { stop("已暂停，可以单步检查。 "); return; }
    if (!program.current) { setMessage("先按照提示把积木接好哦。 "); return; }
    runRef.current = true;
    setIsRunning(true);
    nextStep();
    timer.current = window.setInterval(nextStep, 760);
  };

  const resetRuntime = () => {
    stop("已经复位，从第一步重新开始吧！");
    stepRef.current = 0;
    history.current = [];
    activeRef.current = null;
    lightRef.current = false;
    setLightOn(false);
    workspace.current?.highlightBlock(null);
  };

  const stepBack = () => {
    stop();
    const previous = history.current.pop();
    if (previous) syncSnapshot(previous);
    else setMessage("已经回到程序起点啦。 ");
  };

  useEffect(() => {
    if (ready && workshopAllowed) enterWorkshop();
  }, [ready, workshopAllowed, enterWorkshop]);

  useEffect(() => {
    testedRef.current = { near: state.nightlight.nearTestPassed, far: state.nightlight.farTestPassed };
    setTested(testedRef.current);
  }, [state.nightlight.nearTestPassed, state.nightlight.farTestPassed]);

  useEffect(() => {
    if (!ready || !workshopAllowed) return;
    let alive = true;
    let saveTimer: number | undefined;
    (async () => {
      const Blockly = await import("blockly");
      if (!alive || !blocklyHost.current) return;
      blockly.current = Blockly;
      defineIceBlocks(Blockly);
      const theme = createWorkshopTheme(Blockly);
      const ws = Blockly.inject(blocklyHost.current, {
        theme,
        renderer: "zelos",
        toolbox: WORKSHOP_TOOLBOX,
        grid: { spacing: 26, length: 3, colour: "#BED8D2", snap: true },
        zoom: { controls: true, wheel: true, startScale: 0.82, maxScale: 1.25, minScale: 0.5, scaleSpeed: 1.1 },
        move: { scrollbars: true, drag: true, wheel: true },
        trashcan: true,
      });
      workspace.current = ws;
      const saved = window.localStorage.getItem(NIGHTLIGHT_WORKSPACE_KEY);
      try {
        if (saved) Blockly.serialization.workspaces.load(JSON.parse(saved), ws);
        else makeStarter(ws);
      } catch {
        ws.clear();
        makeStarter(ws);
      }
      const checkAndSave = () => {
        const result = compileNightlight(ws);
        program.current = result.program;
        setErrors(result.errors);
        setProgramValid(Boolean(result.program));
        window.clearTimeout(saveTimer);
        setSaveStatus("正在保存…");
        saveTimer = window.setTimeout(() => {
          window.localStorage.setItem(NIGHTLIGHT_WORKSPACE_KEY, JSON.stringify(Blockly.serialization.workspaces.save(ws)));
          setSaveStatus("已自动保存");
        }, 350);
      };
      checkAndSave();
      ws.addChangeListener((event) => { if (!event.isUiEvent) checkAndSave(); });
      const resize = () => Blockly.svgResize(ws);
      window.addEventListener("resize", resize);
      requestAnimationFrame(resize);
      return () => window.removeEventListener("resize", resize);
    })();
    return () => {
      alive = false;
      window.clearTimeout(saveTimer);
      if (timer.current) window.clearInterval(timer.current);
      workspace.current?.dispose();
      workspace.current = null;
    };
  }, [recordTest, setProgramValid, ready, workshopAllowed]);

  const restoreStarter = () => {
    stop();
    const ws = workspace.current;
    if (!ws) return;
    ws.clear();
    makeStarter(ws);
    setMessage("示例程序已恢复，可以继续修改。 ");
  };

  if (!ready) {
    return <PortalShell eyebrow="创作工坊" title="正在读取任务进度…" subtitle="小冰正在确认你已经走到哪一步。"><section className="hardware-gate"><span>···</span><h2>马上就好</h2></section></PortalShell>;
  }

  if (!workshopAllowed) {
    return <PortalShell eyebrow="创作工坊 · 尚未开启" title="先去场景里发现问题" subtitle="完成观察和问题选择后，工坊才会为你打开。"><section className="hardware-gate"><span>?</span><h2>为什么要制作自动小夜灯？</h2><p>先找到夜晚场景里的三条线索，再决定真正需要解决的问题。这样拼出来的程序才有明确目标。</p><a className="chunky-button" href="/lesson">返回任务序章 <b>➜</b></a></section></PortalShell>;
  }

  return (
    <main className="workshop-shell">
      <header className="workshop-topbar">
        <a href="/lesson" className="workshop-back">‹ <span>任务课</span></a>
        <div className="workshop-title"><span className="mini-bulb" /> <div><small>创作工坊 · 智能生活营</small><h1>自动小夜灯</h1></div></div>
        <div className="workshop-save"><i /> <b>{saveStatus}</b><span>星光小创客</span></div>
      </header>

      <section className="workshop-body">
        <aside className="workshop-brief">
          <div className="brief-tabs"><button className={tab === "goal" ? "active" : ""} onClick={() => setTab("goal")}>任务</button><button className={tab === "code" ? "active" : ""} onClick={() => setTab("code")}>积木</button></div>
          {tab === "goal" ? <>
            <div className="brief-hero"><img src={nightlightAsset.cardImage} alt={nightlightAsset.imageAlt} /><span>挑战目标</span></div>
            <h2>让灯学会<br />自己做决定</h2>
            <p>当距离小于 <b>30 厘米</b>时亮灯，否则关灯。</p>
            <div className="goal-checks"><div className={tested.near ? "done" : ""}><span>{tested.near ? "✓" : "1"}</span><b>靠近时亮灯</b></div><div className={tested.far ? "done" : ""}><span>{tested.far ? "✓" : "2"}</span><b>远离时关灯</b></div></div>
            <div className={`workshop-badge ${tested.near && tested.far ? "earned" : ""}`}><span>✦</span><div><small>{tested.near && tested.far ? "挑战完成" : "通关奖励"}</small><b>智慧生活徽章</b></div></div>
          </> : <>
            <h2>积木小词典</h2>
            <p>点左侧分类，把积木拖到画布中。凹凸口对齐时就能连接。</p>
            <div className="block-legend"><span className="green">循环</span><b>重复观察环境</b><span className="purple">判断</span><b>选择不同动作</b><span className="blue">传感</span><b>获得距离输入</b><span className="red">灯光</span><b>控制输出</b></div>
            <button className="restore-button" type="button" onClick={restoreStarter}>恢复示例程序</button>
          </>}
        </aside>

        <section className="code-studio">
          <div className="studio-toolbar"><div><b>积木程序</b><span>拖一拖，拼出你的想法</span></div><div><button type="button" onClick={() => workspace.current?.undo(false)}>↶ <span>撤销</span></button><button type="button" onClick={() => workspace.current?.undo(true)}>↷ <span>重做</span></button><button type="button" onClick={restoreStarter}>↺ <span>示例</span></button></div></div>
          <div ref={blocklyHost} className="blockly-host" aria-label="积木编程画布" />
          <div className="error-strip" aria-live="polite">{errors.length ? <><span>!</span><b>{errors[0]}</b></> : <><span className="ok">✓</span><b>程序连接正确，可以运行啦！</b></>}</div>
        </section>

        <aside className="simulator-panel">
          <div className="simulator-head"><div><small>实时预览</small><h2>小夜灯实验室</h2></div><span className="live-dot">● LIVE</span></div>
          <div className={`night-room ${lightOn ? "lit" : ""}`} style={{ "--lamp-color": lightColor, "--lamp-power": brightness / 100 } as React.CSSProperties}>
            <i className="room-star one" /><i className="room-star two" /><i className="room-moon">☾</i>
            <div className="table"><div className="lamp"><i /><span /></div></div>
            <div className="visitor" style={{ left: `${distanceToVisitorLeft(distance)}%` }}><span>◆</span><i /></div>
            <div className="sensor-ray" />
            <b className="distance-bubble">{distance} cm</b>
          </div>
          <div className="distance-control"><span><label htmlFor="distance-simulator">模拟人物距离</label><em>{distance < 30 ? "有人靠近" : "距离较远"}</em></span><input id="distance-simulator" type="range" min="5" max="100" value={distance} onChange={(event) => { const value = Number(event.target.value); distanceRef.current = value; setDistance(value); }} /><div><small>近</small><small>远</small></div></div>
          <div className="distance-presets" aria-label="快速测试场景"><button type="button" className={distance === 15 ? "active" : ""} onClick={() => { distanceRef.current = 15; setDistance(15); }}>测试靠近 · 15 cm</button><button type="button" className={distance === 55 ? "active" : ""} onClick={() => { distanceRef.current = 55; setDistance(55); }}>测试远离 · 55 cm</button></div>
          <div className="run-message"><img src={tested.near && tested.far ? "/xiaobing-celebrate.png" : errors.length ? "/xiaobing-reminder.png" : "/xiaobing-thinking.png"} alt="小冰助手" /><p><small>小冰正在观察</small><b>{tested.near && tested.far ? "两种情况都测试成功，太棒啦！" : message}</b></p></div>
          <div className="runtime-controls"><button type="button" onClick={stepBack} title="后退一步">|‹</button><button type="button" className={`run-button ${isRunning ? "pause" : ""}`} onClick={toggleRun}>{isRunning ? "Ⅱ" : "▶"}<span>{isRunning ? "暂停" : "运行"}</span></button><button type="button" onClick={() => { stop(); nextStep(); }} title="前进一步">›|</button><button type="button" onClick={resetRuntime} title="复位">↺</button></div>
        </aside>
      </section>
      {tested.near && tested.far && <a className="workshop-complete-cta" href="/lesson">测试完成，返回任务课收尾 <b>➜</b></a>}
      <div className="landscape-note">把设备横过来，创作空间会更宽敞哦！</div>
      <PortalNav active="workshop" />
    </main>
  );
}
