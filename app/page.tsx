"use client";
/* eslint-disable @next/next/no-img-element */

import { useCallback, useEffect, useRef, useState } from "react";
import PortalNav from "./components/PortalNav";
import { Mission, missions, nodePositions, trails } from "./data/missions";
import { useJourney } from "./features/journey/useJourney";

const MAP_WIDTH = 1536;
const MAP_HEIGHT = 1024;
const MAP_EDGE = 46;

export default function Home() {
  const { state, startNightlight, setPreference } = useJourney();
  const [selectedId, setSelectedId] = useState("night");
  const [zoom, setZoom] = useState(0.86);
  const [zoomBounds, setZoomBounds] = useState({ min: 0.68, max: 1.15 });
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [bookmarked, setBookmarked] = useState(false);
  const [unlocking, setUnlocking] = useState(false);
  const [toast, setToast] = useState("");
  const viewportRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef({ active: false, x: 0, y: 0, left: 0, top: 0 });
  const zoomRef = useRef(zoom);
  const boundsRef = useRef(zoomBounds);
  const cameraReadyRef = useRef(false);
  const touchPointsRef = useRef(new Map<number, { x: number; y: number }>());
  const pinchRef = useRef({ distance: 0, zoom: 0 });

  const journeyUnlocked = state.nightlight.stage === "completed";
  const missionFor = useCallback((id: string): Mission => {
    const mission = missions[id];
    if (id === "night" && journeyUnlocked) return { ...mission, status: "done" };
    if (mission.campClass === "camp-green" && journeyUnlocked) return { ...mission, status: "ready" };
    return mission;
  }, [journeyUnlocked]);
  const selected = missionFor(selectedId);
  const recommendation = "自动小夜灯";

  useEffect(() => { zoomRef.current = zoom; }, [zoom]);
  useEffect(() => { boundsRef.current = zoomBounds; }, [zoomBounds]);

  const stageMetrics = useCallback((nextZoom: number) => {
    const el = viewportRef.current;
    const viewWidth = el?.clientWidth ?? window.innerWidth;
    const viewHeight = el?.clientHeight ?? window.innerHeight;
    const scaledWidth = MAP_WIDTH * nextZoom;
    const scaledHeight = MAP_HEIGHT * nextZoom;
    const stageWidth = Math.max(viewWidth, scaledWidth + MAP_EDGE * 2);
    const stageHeight = Math.max(viewHeight, scaledHeight + MAP_EDGE * 2);
    return {
      scaledWidth,
      scaledHeight,
      stageWidth,
      stageHeight,
      mapLeft: Math.max(MAP_EDGE, (stageWidth - scaledWidth) / 2),
      mapTop: Math.max(MAP_EDGE, (stageHeight - scaledHeight) / 2),
    };
  }, []);

  const focusMap = useCallback((nextZoom: number, worldX = MAP_WIDTH / 2, worldY = MAP_HEIGHT / 2) => {
    const el = viewportRef.current;
    if (!el) return;
    const metrics = stageMetrics(nextZoom);
    requestAnimationFrame(() => {
      el.scrollLeft = metrics.mapLeft + worldX * nextZoom - el.clientWidth / 2;
      el.scrollTop = metrics.mapTop + worldY * nextZoom - el.clientHeight / 2;
    });
  }, [stageMetrics]);

  const applyZoom = useCallback((requestedZoom: number, anchorX?: number, anchorY?: number) => {
    const el = viewportRef.current;
    if (!el) return;
    const currentZoom = zoomRef.current;
    const nextZoom = Math.min(boundsRef.current.max, Math.max(boundsRef.current.min, requestedZoom));
    if (Math.abs(nextZoom - currentZoom) < 0.001) return;

    const pointX = anchorX ?? el.clientWidth / 2;
    const pointY = anchorY ?? el.clientHeight / 2;
    const before = stageMetrics(currentZoom);
    const worldX = (el.scrollLeft + pointX - before.mapLeft) / currentZoom;
    const worldY = (el.scrollTop + pointY - before.mapTop) / currentZoom;
    const after = stageMetrics(nextZoom);

    zoomRef.current = nextZoom;
    setZoom(nextZoom);
    requestAnimationFrame(() => {
      el.scrollLeft = after.mapLeft + worldX * nextZoom - pointX;
      el.scrollTop = after.mapTop + worldY * nextZoom - pointY;
    });
  }, [stageMetrics]);

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;

    const updateCamera = () => {
      const availableWidth = Math.max(280, el.clientWidth - MAP_EDGE * 2);
      const availableHeight = Math.max(360, el.clientHeight - MAP_EDGE * 2);
      const fit = Math.min(availableWidth / MAP_WIDTH, availableHeight / MAP_HEIGHT);
      const mobile = el.clientWidth < 700;
      const min = mobile ? Math.max(0.5, Math.min(0.62, fit * 2.35)) : Math.max(0.66, Math.min(1, fit));
      const max = mobile ? 1.18 : Math.max(min + 0.38, Math.min(1.55, min * 1.8));
      const bounds = { min, max };
      boundsRef.current = bounds;
      setZoomBounds(bounds);

      if (!cameraReadyRef.current) {
        const initial = mobile ? Math.min(max, Math.max(min, 0.64)) : Math.min(max, Math.max(min, fit * 1.06));
        cameraReadyRef.current = true;
        zoomRef.current = initial;
        setZoom(initial);
        if (mobile) focusMap(initial, MAP_WIDTH * 0.54, MAP_HEIGHT * 0.5);
        else focusMap(initial);
      } else {
        const clamped = Math.min(max, Math.max(min, zoomRef.current));
        if (clamped !== zoomRef.current) {
          zoomRef.current = clamped;
          setZoom(clamped);
          focusMap(clamped);
        }
      }
    };

    updateCamera();
    const observer = new ResizeObserver(updateCamera);
    observer.observe(el);
    return () => observer.disconnect();
  }, [focusMap]);

  function chooseMission(mission: Mission) {
    if (mission.status === "locked" && !unlocking) {
      setToast("先完成「自动小夜灯」，迷雾就会散开啦！");
      window.setTimeout(() => setToast(""), 2400);
      return;
    }
    setSelectedId(mission.id);
    setToast("这个任务仍在制作中，当前 Demo 可体验「自动小夜灯」。");
    window.setTimeout(() => setToast(""), 2600);
  }

  function demoUnlock() {
    setUnlocking(true);
    setToast("新区域已发现：山野小创客营！");
    window.setTimeout(() => setToast(""), 3200);
  }

  function onWheel(event: React.WheelEvent) {
    event.preventDefault();
    const rect = viewportRef.current?.getBoundingClientRect();
    const anchorX = rect ? event.clientX - rect.left : undefined;
    const anchorY = rect ? event.clientY - rect.top : undefined;
    applyZoom(zoomRef.current * Math.exp(-event.deltaY * 0.0011), anchorX, anchorY);
  }

  function onPointerDown(event: React.PointerEvent<HTMLDivElement>) {
    const el = viewportRef.current;
    if (!el || (event.target as HTMLElement).closest("button, a")) return;
    touchPointsRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (touchPointsRef.current.size === 2) {
      const points = [...touchPointsRef.current.values()];
      pinchRef.current = { distance: Math.hypot(points[1].x - points[0].x, points[1].y - points[0].y), zoom: zoomRef.current };
      dragRef.current.active = false;
    }
    dragRef.current = {
      active: touchPointsRef.current.size === 1,
      x: event.clientX,
      y: event.clientY,
      left: el.scrollLeft,
      top: el.scrollTop,
    };
    el.setPointerCapture(event.pointerId);
  }

  function onPointerMove(event: React.PointerEvent<HTMLDivElement>) {
    const el = viewportRef.current;
    const drag = dragRef.current;
    if (!el || !touchPointsRef.current.has(event.pointerId)) return;
    touchPointsRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (touchPointsRef.current.size === 2) {
      const points = [...touchPointsRef.current.values()];
      const distance = Math.hypot(points[1].x - points[0].x, points[1].y - points[0].y);
      const rect = el.getBoundingClientRect();
      const centerX = (points[0].x + points[1].x) / 2 - rect.left;
      const centerY = (points[0].y + points[1].y) / 2 - rect.top;
      applyZoom(pinchRef.current.zoom * (distance / Math.max(1, pinchRef.current.distance)), centerX, centerY);
      return;
    }
    if (!drag.active) return;
    el.scrollLeft = drag.left - (event.clientX - drag.x);
    el.scrollTop = drag.top - (event.clientY - drag.y);
  }

  function onPointerEnd(event: React.PointerEvent<HTMLDivElement>) {
    touchPointsRef.current.delete(event.pointerId);
    dragRef.current.active = false;
  }

  return (
    <main className="game-shell">
      <header className="top-hud" aria-label="玩家状态">
        <a className="player-card" href="/login" aria-label="打开探险者登录与档案">
          <div className="avatar">🦊<span className="online-dot" /></div>
          <div className="player-copy">
            <strong>{state.profile?.nickname ?? "星光小创客"}</strong>
            <span>探险家 Lv.4</span>
          </div>
          <div className="xp-bar" aria-label={`经验值 ${state.xp}%`}><i style={{ width: `${state.xp}%` }} /></div>
        </a>
        <div className="map-title">
          <span className="compass">✦</span>
          <div><small>冰块编程 · 创想站</small><h1>创想大陆</h1></div>
        </div>
        <div className="hud-actions">
          <button className="age-switch" onClick={() => setPreference("ageGroup", state.preferences.ageGroup === "6–9 岁" ? "10–15 岁" : "6–9 岁")} aria-label="切换年龄推荐">
            <span>推荐</span>{state.preferences.ageGroup}⌄
          </button>
          <div className="resource-pill" role="status" aria-label={`星辰碎片 ${state.stars}`}><span>✦</span><b>{state.stars}</b></div>
          <button className="round-button" aria-label="打开设置" onClick={() => window.location.assign("/settings")}>⚙</button>
        </div>
      </header>

      <section
        className="map-viewport"
        ref={viewportRef}
        onWheel={onWheel}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        aria-label="创想大陆探险地图"
      >
        <div className="ocean-pattern" />
        <div className="map-stage" style={{ width: `max(100%, ${MAP_WIDTH * zoom + MAP_EDGE * 2}px)`, height: `max(100%, ${MAP_HEIGHT * zoom + MAP_EDGE * 2}px)` }}>
        <div className="map-canvas" style={{ transform: `scale(${zoom})`, left: `max(${MAP_EDGE}px, calc((100% - ${MAP_WIDTH * zoom}px) / 2))`, top: `max(${MAP_EDGE}px, calc((100% - ${MAP_HEIGHT * zoom}px) / 2))` }}>
          <img className="world-art" src="/map-world-v2.png" alt="创想大陆四大营地俯视地图" draggable={false} />
          <div className="map-vignette" />

          <div className="region-label yellow"><span>01</span><div><b>星光起步营</b><small>点亮你的第一束光</small></div></div>
          <div className="region-label blue"><span>02</span><div><b>智能生活营</b><small>让生活听懂你的指令</small></div></div>
          <div className="region-label green"><span>03</span><div><b>山野小创客营</b><small>把问题拆成小路标</small></div></div>
          <div className="region-label purple"><span>04</span><div><b>AI 未来营</b><small>发现会思考的水晶塔</small></div></div>

          <div className={`forest-fog ${unlocking || journeyUnlocked ? "revealed" : ""}`}>
            <div className="fog-cloud fog-a" /><div className="fog-cloud fog-b" /><div className="fog-cloud fog-c" />
          </div>
          <div className="ai-lock"><span>🔒</span><small>完成山野营后解锁</small></div>

          {trails.map((trail, index) => (
            <span className={`trail trail-${index}`} key={index} style={{ left: trail[0], top: trail[1], width: trail[2], transform: `rotate(${trail[3]})` }} />
          ))}

          {nodePositions.map(([id, left, top]) => {
            const mission = missionFor(id);
            const available = mission.status !== "locked" || (unlocking && mission.campClass === "camp-green");
            const className = `mission-node ${mission.status} ${selectedId === id ? "selected" : ""} ${available ? "is-available" : ""}`;
            const nodeContent = (
              <>
                <span className={`node-shape shape-${mission.shape}`}>
                  <span className="node-core">{available ? <span className="node-glyph" aria-hidden="true" /> : <span className="css-lock" aria-hidden="true" />}</span>
                </span>
                <b className="node-name">{mission.title}</b>
                {mission.status === "done" && <em>✓</em>}
                {selectedId === id && <span className="current-arrow"><span className="sr-only">当前任务</span></span>}
              </>
            );
            if (mission.route && available) {
              return (
                <a
                  key={id}
                  className={className}
                  style={{ left, top }}
                  href={mission.route}
                  onClick={() => { if (mission.id === "night") startNightlight(); }}
                  aria-label={`${mission.title}，进入任务`}
                >
                  {nodeContent}
                </a>
              );
            }
            return (
              <button
                key={id}
                className={className}
                style={{ left, top }}
                onClick={() => chooseMission(mission)}
                aria-label={`${mission.title}，${!available ? "未解锁" : mission.route ? "进入任务" : "Demo 暂未开放"}`}
              >
                {nodeContent}
              </button>
            );
          })}
        </div>
        </div>
      </section>

      <aside className="quest-panel">
        <div className="quest-eyebrow"><span>今日挑战</span><b>1 / 3</b></div>
        <h2>点亮新的营地</h2>
        <p>完成 1 个循环任务，迷雾就会散开！</p>
        <div className="quest-progress"><i /></div>
        <div className="quest-reward"><span>奖励</span><b>✦ 3</b></div>
        {!unlocking && <button onClick={demoUnlock}>试玩解锁动画</button>}
      </aside>

      <aside className="mission-card" aria-live="polite">
        <div className="mission-card-top">
          <span className={`camp-chip ${selected.campClass}`}>{selected.camp}</span>
          <button className={`bookmark ${bookmarked ? "saved" : ""}`} aria-label={bookmarked ? "取消收藏任务" : "收藏任务"} aria-pressed={bookmarked} onClick={() => { setBookmarked(!bookmarked); setToast(bookmarked ? "已取消收藏" : "已收藏到成长背包"); window.setTimeout(() => setToast(""), 1800); }}>{bookmarked ? "♥" : "♡"}</button>
        </div>
        <div className="mission-icon">{selected.icon}</div>
        <small className="recommendation">小冰为你推荐 · {recommendation}</small>
        <h2>{selected.title}</h2>
        <p>{selected.prompt}</p>
        <div className="stars" aria-label={`难度 ${selected.stars} 星`}>
          {[1, 2, 3, 4, 5].map((star) => <span key={star} className={star <= selected.stars ? "on" : ""}>★</span>)}
          <b>难度</b>
        </div>
        <div className="skill-row">{selected.skills.map((skill) => <span key={skill}>#{skill}</span>)}</div>
        <div className="mission-meta">
          <div><small>预计用时</small><b>◷ {selected.duration}</b></div>
          <div><small>通关奖励</small><b>{selected.reward}</b></div>
        </div>
        {selected.route ? (
          <a className="launch-button" href={selected.route} onClick={() => { if (selected.id === "night") startNightlight(); }}>
            <span>{selected.id === "night" && journeyUnlocked ? "回看任务" : "进入任务"}</span><b>➜</b>
          </a>
        ) : (
          <button className="launch-button" disabled>
            <span>{selected.status === "locked" && !unlocking ? "尚未解锁" : "Demo 暂未开放"}</span><b>➜</b>
          </button>
        )}
      </aside>

      <div className="zoom-tools" aria-label="地图缩放工具">
        <button onClick={() => applyZoom(zoomRef.current + Math.max(0.07, (zoomBounds.max - zoomBounds.min) / 6))} aria-label="放大地图" disabled={zoom >= zoomBounds.max - 0.005}>＋</button>
        <span>{Math.round(zoom * 100)}%</span>
        <button onClick={() => applyZoom(zoomRef.current - Math.max(0.07, (zoomBounds.max - zoomBounds.min) / 6))} aria-label="缩小地图" disabled={zoom <= zoomBounds.min + 0.005}>−</button>
      </div>

      <PortalNav active="map" />

      <div className={`assistant-wrap ${assistantOpen ? "open" : ""}`}>
        {assistantOpen && (
          <div className="assistant-popover">
            <button className="close-assistant" onClick={() => setAssistantOpen(false)} aria-label="关闭小冰助手">×</button>
            <span className="assistant-kicker">小冰导航员</span>
            <h3>嗨！想去哪里探险？</h3>
            <p>发光的节点都可以挑战。先试试「阳光闹钟」吧！</p>
            <button onClick={() => { setSelectedId("night"); setAssistantOpen(false); }}>带我去推荐任务 ➜</button>
          </div>
        )}
        {!assistantOpen && <div className="assistant-bubble">迷路了吗？<b>我来带路！</b></div>}
        <button className="icebot" onClick={() => setAssistantOpen(!assistantOpen)} aria-label="打开小冰助手">
          <img src={assistantOpen ? "/xiaobing-thinking.png" : "/xiaobing-welcome.jpg"} alt="" />
        </button>
      </div>

      {unlocking && <div className="unlock-rays" aria-hidden="true" />}
      {unlocking && <div className="achievement-banner"><span>✦</span><div><small>新区域已发现</small><b>山野小创客营</b></div><span>✦</span></div>}
      {toast && <div className="toast-message">{toast}</div>}
    </main>
  );
}
