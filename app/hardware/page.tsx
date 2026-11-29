"use client";
/* eslint-disable @next/next/no-img-element */

import { useEffect, useMemo, useState } from "react";
import PortalShell from "../components/PortalShell";
import { useJourney } from "../features/journey/useJourney";

const steps = [
  { short: "准备", title: "找到任务需要的真实冰块", action: "把开始块、循环块、输入块、输出块、数值块、上盖、主控块和 LED 灯放到桌面上。", web: "网页程序中的全部积木", real: ["开始块", "循环开始／结束块", "输入块", "输出块", "数值块", "主控块＋LED灯"], image: "/hardware/nightlight-module-overview.webp", imageAlt: "说明书中的人体感应小夜灯模块总览", sourcePage: 31 },
  { short: "开始", title: "从开始块接出程序", action: "找到开始块，按照箭头方向接出第一块。", web: "程序开始", real: ["开始块"], image: "/hardware/start-controller-blocks.webp", imageAlt: "说明书中的开始块和主控块结构", sourcePage: 4 },
  { short: "判断", title: "拼出循环和距离判断", action: "接上循环开始块，再放入输入块、测距上盖和数值块 30。", web: "循环检测距离 ≤ 30", real: ["循环开始块", "输入块＋测距上盖", "数值块 30"], image: "/hardware/loop-block-pair.webp", imageAlt: "说明书中的循环开始块和循环结束块", sourcePage: 5 },
  { short: "亮灯", title: "把灯亮度设置为 60", action: "接上输出块、灯亮度上盖和数值块 60。", web: "有人靠近 → 灯亮度 60", real: ["输出块＋灯亮度上盖", "数值块 60"], image: "/hardware/output-block.webp", imageAlt: "说明书中的输出块", sourcePage: 6 },
  { short: "熄灯", title: "闭合循环并设置灯灭", action: "检查循环结束块已经闭合，再用第二组输出组合把亮度设置为 0。", web: "循环结束 → 灯亮度 0", real: ["循环结束块", "输出块＋灯亮度上盖", "数值块 0"], image: "/hardware/input-number-blocks.webp", imageAlt: "说明书中的输入块和数值块", sourcePage: 7 },
  { short: "自检", title: "一屏对照，自己检查三项", action: "网站目前不会读取真实设备，请按照画面对照后由自己确认。", web: "程序负责决定什么时候亮", real: ["主控块", "LED 灯模块"], image: "/hardware/nightlight-complete-build.webp", imageAlt: "说明书中的人体感应小夜灯完整程序和机器人结构", sourcePage: 32 },
] as const;

export default function HardwarePage() {
  const { state, ready, setHardwareGuide } = useJourney();
  const [step, setStep] = useState(0);
  const [checked, setChecked] = useState([false, false, false]);
  const [confirmingSkip, setConfirmingSkip] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const current = steps[step];
  const allChecked = checked.every(Boolean);
  const guideCompleted = state.nightlight.hardwareGuideStatus === "completed";
  const programLine = useMemo(() => ["开始", "循环检测距离≤30", "灯亮度60", "循环结束", "灯亮度0"], []);

  useEffect(() => {
    if (!ready || hydrated) return;
    const restoredStep = state.nightlight.hardwareGuideStatus === "completed" ? 5 : state.nightlight.hardwareGuideStep;
    setStep(restoredStep);
    if (state.nightlight.hardwareGuideStatus === "completed") setChecked([true, true, true]);
    setHydrated(true);
  }, [ready, hydrated, state.nightlight.hardwareGuideStatus, state.nightlight.hardwareGuideStep]);

  useEffect(() => {
    if (!hydrated || state.nightlight.stage !== "completed" || state.nightlight.hardwareGuideStatus === "completed") return;
    setHardwareGuide("in_progress", step);
  // Keep progress in sync only when the step changes.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, hydrated]);

  if (!ready || !hydrated) {
    return <PortalShell eyebrow="实体对照" title="正在读取任务进度…" subtitle="小冰正在确认你的线上作品。"><section className="hardware-gate"><span>···</span><h2>马上就好</h2></section></PortalShell>;
  }

  if (state.nightlight.stage !== "completed") {
    return <PortalShell eyebrow="实体对照 · 尚未开启" title="先完成线上作品" subtitle="实体跟搭是完成网页编程后的可选增强体验。"><section className="hardware-gate"><span>▦</span><h2>自动小夜灯还没有完成</h2><p>先去任务序章观察场景、完成网页积木程序和双场景测试。没有实体冰块也能正常完成并领取全部奖励。</p><a className="chunky-button" href="/lesson">继续线上任务 <b>➜</b></a></section></PortalShell>;
  }

  const next = () => {
    if (step < 5) { const nextStep = step + 1; setStep(nextStep); setHardwareGuide("in_progress", nextStep); return; }
    if (!allChecked) return;
    setHardwareGuide("completed", 5);
    window.location.assign("/backpack");
  };
  const skip = () => { setHardwareGuide("skipped", step); window.location.assign("/backpack"); };

  return (
    <PortalShell eyebrow="可选增强体验 · 实体对照" title="照着屏幕搭出来" subtitle="没有实体冰块也没关系；这条路线可以跳过，线上作品与奖励不会受影响。">
      <div className="hardware-guide-head"><div className="hardware-honesty"><span>当前方式</span><b>真实产品图对照＋人工确认</b><small>素材来自《冰块机器人说明书 2026.7.2》；网站暂不连接或读取真实设备</small></div><button type="button" className="skip-hardware" onClick={() => setConfirmingSkip(true)}>暂时跳过</button></div>
      <div className="hardware-stepper hardware-stepper-six">{steps.map((item, index) => <button type="button" key={item.short} className={`${index === step ? "active" : ""} ${index < step ? "done" : ""}`} onClick={() => index <= step && setStep(index)}><span>{index < step ? "✓" : index + 1}</span><b>{item.short}</b></button>)}</div>
      <section className="hardware-layout">
        <article className="hardware-main-card hardware-follow-card">
          <div className="follow-progress"><span>步骤 {step + 1}/6</span><i><b style={{ width: `${((step + 1) / 6) * 100}%` }} /></i></div>
          <span className="card-kicker green">一次只做一个动作</span><h2>{current.title}</h2><p>{current.action}</p>

          {step === 0 ? <div className="comparison-overview"><div><small>网页里的程序</small><div className="mini-program">{programLine.map((item, index) => <span key={item} className={`tone-${index}`}>{item}</span>)}</div><div className="real-brick-set overview-bricks">{current.real.map((item, index) => <span key={item} className={`brick brick-${index % 4}`}><i />{item}</span>)}</div></div><ManualFigure image={current.image} alt={current.imageAlt} page={current.sourcePage} /></div> : <div className="comparison-card"><section><small>网页程序含义</small><div className="web-block-visual">{current.web}</div><div className="real-brick-set compact">{current.real.map((item, index) => <span key={item} className={`brick brick-${(index + step) % 4}`}><i />{item}</span>)}</div></section><span className="compare-arrow">⇄</span><ManualFigure image={current.image} alt={current.imageAlt} page={current.sourcePage} /></div>}

          {step === 5 && <div className="manual-checks"><h3>搭建自检</h3><p>请看一眼你的实物，再逐项确认。</p>{[
            ["拼图闭合", "循环开始块和循环结束块已经配对。"],
            ["数值正确", "距离是 30，亮灯是 60，熄灯是 0。"],
            ["模块对应", "主控块与 LED 灯已按说明书准备。"],
          ].map(([title, copy], index) => <button type="button" key={title} className={checked[index] ? "checked" : ""} onClick={() => setChecked((value) => value.map((item, itemIndex) => itemIndex === index ? !item : item))}><span>{checked[index] ? "✓" : index + 1}</span><div><b>{title}</b><small>{copy}</small></div></button>)}</div>}

          <div className="follow-controls"><button type="button" disabled={step === 0 || guideCompleted} onClick={() => setStep(step - 1)}>上一步</button><button className="chunky-button" type="button" disabled={step === 5 && !allChecked} onClick={next}>{guideCompleted ? "返回成长背包" : step === 5 ? "完成实体跟搭" : "搭好了，下一步"} <b>➜</b></button></div>
        </article>
        <aside className="hardware-side"><img src={step === 5 && allChecked ? "/xiaobing-celebrate.png" : "/xiaobing-thinking.png"} alt="小冰实体跟搭向导" /><div><small>小冰向导</small><b>{step === 0 ? "先把需要的冰块都找齐，不用急着连接。" : step === 5 ? "我不会假装检测设备，请你亲自看一眼再确认。" : "看左边的网页含义，再找右边同名的真实冰块。"}</b></div><span>遇到困难可以暂停；跳过后，背包中会保留“继续实体跟搭”的入口。</span></aside>
      </section>

      {confirmingSkip && <div className="completion-overlay" role="dialog" aria-modal="true" aria-label="确认跳过实体跟搭"><div className="skip-dialog"><span>先完成线上作品也很好</span><h2>要暂时跳过实体跟搭吗？</h2><p>不会扣奖励，也不会改变线上任务完成状态。之后可以从成长背包继续。</p><div><button type="button" onClick={() => setConfirmingSkip(false)}>返回继续搭</button><button type="button" className="confirm-skip" onClick={skip}>确认跳过</button></div></div></div>}
    </PortalShell>
  );
}

function ManualFigure({ image, alt, page }: { image: string; alt: string; page: number }) {
  return <figure className="manual-hardware-figure"><div className="manual-page-badge">真实产品图</div><img src={image} alt={alt} /><figcaption><b>照着这个形状找</b><span>说明书第 {page} 页</span></figcaption></figure>;
}
