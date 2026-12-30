"use client";
/* eslint-disable @next/next/no-img-element */

import { avatars, playerTitle } from "../features/journey/journey-state";
import { ReactNode, useState } from "react";
import PortalNav, { PortalNavKey } from "./PortalNav";
import { completedCourses } from "../features/journey/journey-state";
import MapIcon from "./MapIcon";
import { useJourney } from "../features/journey/useJourney";

export default function PortalShell({
  active = "none",
  eyebrow,
  title,
  subtitle,
  children,
}: {
  active?: PortalNavKey;
  eyebrow: string;
  title: ReactNode;
  subtitle: string;
  children: ReactNode;
}) {
  const { state } = useJourney();
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [assistantText, setAssistantText] = useState("选一个问题，我只提示下一步，不会替你完成哦！");

  const ask = (text: string) => {
    setAssistantText(text);
  };

  return (
    <main className="portal-shell">
      <div className="portal-clouds" aria-hidden="true"><i /><i /><i /></div>
      <header className="portal-topbar">
        <a className="portal-brand" href="/camp" aria-label="返回学生首页"><span className="ice-cube-mark" aria-hidden="true"><i /></span><div><b>冰块编程</b><small>创 想 站</small></div></a>
        <div className="portal-player"><span>{avatars[state.profile?.avatar ?? 0]?.icon ?? "🦊"}</span><div><b>{state.profile?.nickname ?? "星光小创客"}</b><small>{playerTitle(state)}</small></div><em>{completedCourses(state).length} 门通关</em></div>
        <div className="portal-actions"><span className="star-balance">✦ <b>{state.stars}</b></span><a href="/settings" aria-label="设置"><MapIcon name="settings" /></a></div>
      </header>

      <section className="portal-content">
        <div className="portal-heading">
          <div><small>{eyebrow}</small><h1>{title}</h1><p>{subtitle}</p></div>
          <div className="portal-level"><span>课程进度</span><b>{completedCourses(state).length}</b><small>门已完成</small></div>
        </div>
        {children}
      </section>

      <PortalNav active={active} />

      <div className={`portal-assistant ${assistantOpen ? "open" : ""}`}>
        {assistantOpen && (
          <section className="portal-assistant-panel" aria-label="小冰助手">
            <button aria-label="关闭小冰助手" className="assistant-close" type="button" onClick={() => setAssistantOpen(false)}>×</button>
            <div className="assistant-title"><img src="/xiaobing-thinking.webp" alt="小冰正在思考" /><div><small>小冰助手</small><b>我来陪你想办法</b></div></div>
            <p>{assistantText}</p>
            <div className="assistant-questions">
              <button type="button" onClick={() => ask("先看看当前卡片上最亮的按钮，它就是你现在最适合做的下一步。")}>我下一步做什么？</button>
              <button type="button" onClick={() => ask("别急，先把问题拆成一个输入和一个输出，再找中间需要的判断。")}>我卡住了</button>
              <button type="button" onClick={() => ask("作品会自动保存在这台设备上，完成任务后还能放进成长背包。")}>怎么保存作品？</button>
            </div>
          </section>
        )}
        {!assistantOpen && <span className="portal-assistant-tip">需要帮助吗？</span>}
        <button className="portal-bot" type="button" onClick={() => setAssistantOpen(!assistantOpen)} aria-expanded={assistantOpen} aria-label={assistantOpen ? "收起小冰助手" : "打开小冰助手"}><img src={assistantOpen ? "/xiaobing-thinking.webp" : "/xiaobing-welcome.jpg"} alt="" /></button>
      </div>
    </main>
  );
}
