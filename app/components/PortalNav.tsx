"use client";
/* eslint-disable @next/next/no-html-link-for-pages */

import MapIcon from "./MapIcon";
import { useRef } from "react";
import { coursePath } from "../data/courses";
import { useJourney } from "../features/journey/useJourney";

export type PortalNavKey = "camp" | "map" | "workshop" | "backpack" | "none";

export default function PortalNav({ active = "none", onCreate }: { active?: PortalNavKey; onCreate?: () => void }) {
  const { state } = useJourney();
  const menu = useRef<HTMLDialogElement>(null);
  const id = state.activeCourse;
  const openCreation = () => {
    if (onCreate) { onCreate(); return; }
    if (state[id].stage === "building" || state[id].stage === "tested" || state[id].stage === "completed") {
      window.location.assign(coursePath("workshop", id));
      return;
    }
    window.location.assign(coursePath("lesson", id));
  };
  return (
    <>
    <nav className="portal-nav" aria-label="主要导航">
      <a aria-current={active === "camp" ? "location" : undefined} className={active === "camp" ? "active" : ""} href="/camp"><span className="nav-symbol"><MapIcon name="camp" /></span><b>营地</b></a>
      <a aria-current={active === "map" ? "location" : undefined} className={active === "map" ? "active" : ""} href="/"><span className="nav-symbol"><MapIcon name="map" /></span><b>地图</b></a>
      <button aria-current={active === "workshop" ? "location" : undefined} type="button" className={`portal-create ${active === "workshop" ? "active" : ""}`} onClick={() => menu.current?.showModal()}><span className="nav-symbol"><MapIcon name="create" /></span><b>创作</b></button>
      <a aria-current={active === "backpack" ? "location" : undefined} className={active === "backpack" ? "active" : ""} href="/backpack"><span className="nav-symbol"><MapIcon name="backpack" /></span><b>背包</b></a>
    </nav>
      <dialog ref={menu} className="create-menu" aria-label="选择创作方式">
        <h2>想从哪里开始？</h2>
        <a href="/gallery">自由创作与我的作品</a>
        <button type="button" onClick={() => { menu.current?.close(); openCreation(); }}>继续课程任务</button>
        <button type="button" onClick={() => menu.current?.close()}>取消</button>
      </dialog>
    </>
  );
}
