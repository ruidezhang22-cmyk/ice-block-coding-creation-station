"use client";
/* eslint-disable @next/next/no-html-link-for-pages */

import { useJourney } from "../features/journey/useJourney";

export type PortalNavKey = "camp" | "map" | "workshop" | "backpack" | "none";

export default function PortalNav({ active = "none", onCreate }: { active?: PortalNavKey; onCreate?: () => void }) {
  const { state, startNightlight, enterWorkshop } = useJourney();
  const openCreation = () => {
    if (onCreate) { onCreate(); return; }
    if (state.nightlight.stage === "building" || state.nightlight.stage === "tested" || state.nightlight.stage === "completed") {
      enterWorkshop();
      window.location.assign("/workshop");
      return;
    }
    startNightlight();
    window.location.assign("/lesson");
  };
  return (
    <nav className="portal-nav" aria-label="主要导航">
      <a className={active === "camp" ? "active" : ""} href="/camp"><span className="nav-symbol">⌂</span><b>营地</b></a>
      <a className={active === "map" ? "active" : ""} href="/"><span className="nav-symbol">⌖</span><b>地图</b></a>
      <button type="button" className={`portal-create ${active === "workshop" ? "active" : ""}`} onClick={openCreation}><span className="nav-symbol">＋</span><b>创作</b></button>
      <a className={active === "backpack" ? "active" : ""} href="/backpack"><span className="nav-symbol">▣</span><b>背包</b></a>
    </nav>
  );
}
