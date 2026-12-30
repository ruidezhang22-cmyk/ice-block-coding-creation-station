"use client";
/* eslint-disable @next/next/no-img-element */

import { coursePath } from "./data/courses";
import { avatars, completedCourses, playerTitle } from "./features/journey/journey-state";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import MapIcon from "./components/MapIcon";
import PortalNav from "./components/PortalNav";
import { Mission, missions, nodePositions } from "./data/missions";
import { useJourney } from "./features/journey/useJourney";

function TaskIcon({ mission }: { mission: Mission }) {
  if (!mission.course) return <MapIcon name="lock" />;
  return <MapIcon name={mission.course === "nightlight" ? "night" : mission.course} />;
}

const MAP_WIDTH = 1536;
const MAP_HEIGHT = 1024;
const MAP_EDGE = 16;

const trails = nodePositions.slice(1).map(([, x, y], index) => {
  const [id, startX, startY] = nodePositions[index];
  const dx = (x - startX) * MAP_WIDTH / 100;
  const dy = (y - startY) * MAP_HEIGHT / 100;
  return {
    id, left: startX + "%", top: `calc(${startY}% - 20px)`,
    width: Math.hypot(dx, dy), transform: `rotate(${Math.atan2(dy, dx)}rad)`,
  };
});

export default function Home() {
  const { state, setPreference } = useJourney();
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [zoom, setZoom] = useState(0.86);
  const [zoomBounds, setZoomBounds] = useState({ min: 0.68, max: 1.15 });
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [toast, setToast] = useState("");
  const viewportRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef({ active: false, x: 0, y: 0, left: 0, top: 0 });
  const zoomRef = useRef(zoom);
  const pendingScroll = useRef<{ left: number; top: number } | null>(null);
  const boundsRef = useRef(zoomBounds);
  const cameraLayout = useRef<string | null>(null);
  const touchPointsRef = useRef(new Map<number, { x: number; y: number }>());
  const pinchRef = useRef({ distance: 0, zoom: 0 });

  const completedCount = [state.nightlight, state.alarm, state.fan].filter(item => item.stage === "completed").length;
  const journeyUnlocked = state.nightlight.stage === "completed";
  const missionFor = useCallback((id: string): Mission => {
    const mission = missions[id];
    if (mission.course && state[mission.course].stage === "completed") return { ...mission, status: "done" };
    return mission;
  }, [state]);
  const availableTasks = [missions.night, missions.alarm, missions.fan];
  const active = availableTasks.find(task => task.course === state.activeCourse);
  const unfinished = availableTasks.filter(task => task.course && state[task.course].stage !== "completed");
  const latest = completedCourses(state)[0];
  const recommended = (active?.course && ["building", "learning", "tested"].includes(state[active.course].stage) && active)
    || unfinished.find(task => task.course && state[task.course].stage === "tested")
    || unfinished.find(task => task.course && state[task.course].stage === "building")
    || unfinished.find(task => task.course && state[task.course].stage === "learning")
    || unfinished[0] || availableTasks.find(task => task.course === latest?.id) || missions.night;
  const selectedId = pickedId ?? recommended.id;
  const selected = missionFor(selectedId);
  const stage = selected.course && state[selected.course].stage;
  const destination = stage === "building" && selected.course
    ? coursePath("workshop", selected.course) : selected.route;
  const launchLabel = stage === "completed" ? "回看任务" : stage === "building" ? "继续调试"
    : stage === "tested" ? "完成反思" : stage === "learning" ? "继续任务" : "进入任务";
  const favorites = state.preferences.favorites;
  const bookmarked = !!selected.course && favorites.includes(selected.course);

  function toggleFavorite() {
    const id = selected.course;
    if (!id) return;
    const saved = setPreference("favorites", bookmarked ? favorites.filter(item => item !== id) : [...favorites, id]);
    if (!saved) {
      setToast("");
      return;
    }
    setToast(bookmarked ? "已取消收藏" : "已收藏到成长背包");
    window.setTimeout(() => setToast(""), 1800);
  }

  // Apply the anchor only after the new stage size has committed.
  useLayoutEffect(() => {
    zoomRef.current = zoom;
    const el = viewportRef.current;
    const position = pendingScroll.current;
    if (el && position) {
      el.scrollLeft = position.left;
      el.scrollTop = position.top;
      pendingScroll.current = null;
    }
  }, [zoom]);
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

  const locateMission = useCallback((id: string, scale = zoomRef.current) => {
    const node = nodePositions.find(([key]) => key === id);
    const el = viewportRef.current;
    if (!node || !el) return;
    const offset = (el.clientWidth <= 1050 || el.clientHeight <= 660) && el.clientHeight > 540 ? 55 : 0;
    focusMap(scale, MAP_WIDTH * node[1] / 100, MAP_HEIGHT * node[2] / 100 + offset / scale);
  }, [focusMap]);

  const applyZoom = useCallback((requestedZoom: number, anchorX?: number, anchorY?: number) => {
    const el = viewportRef.current;
    if (!el) return;
    const currentZoom = zoomRef.current;
    const nextZoom = Math.min(boundsRef.current.max, Math.max(boundsRef.current.min, requestedZoom));
    if (Math.abs(nextZoom - currentZoom) < 0.001) return;

    const pointX = anchorX ?? el.clientWidth / 2;
    const pointY = anchorY ?? el.clientHeight / 2;
    const before = stageMetrics(currentZoom);
    const worldX = ((pendingScroll.current?.left ?? el.scrollLeft) + pointX - before.mapLeft) / currentZoom;
    const worldY = ((pendingScroll.current?.top ?? el.scrollTop) + pointY - before.mapTop) / currentZoom;
    const after = stageMetrics(nextZoom);

    pendingScroll.current = {
      left: after.mapLeft + worldX * nextZoom - pointX,
      top: after.mapTop + worldY * nextZoom - pointY,
    };
    zoomRef.current = nextZoom;
    setZoom(nextZoom);
  }, [stageMetrics]);

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;

    const updateCamera = () => {
      const availableWidth = Math.max(280, el.clientWidth - MAP_EDGE * 2);
      const availableHeight = Math.max(360, el.clientHeight - MAP_EDGE * 2);
      const fit = Math.min(availableWidth / MAP_WIDTH, availableHeight / MAP_HEIGHT);
      const mobile = el.clientWidth <= 1050 || el.clientHeight <= 660;
      const min = mobile ? Math.max(0.5, Math.min(0.62, fit * 2.35)) : Math.max(0.66, Math.min(1, fit));
      const max = mobile ? 1.18 : Math.max(min + 0.38, Math.min(1.55, min * 1.8));
      const bounds = { min, max };
      boundsRef.current = bounds;
      setZoomBounds(bounds);

      const layout = mobile ? (el.clientHeight > 540 ? "compact" : "landscape") : "desktop";
      if (cameraLayout.current !== layout) {
        const initial = mobile
          ? Math.min(el.clientHeight <= 540 ? 0.74 : 1, Math.max(0.72, el.clientWidth / 460))
          : Math.min(max, Math.max(min, Math.min(el.clientWidth / MAP_WIDTH, el.clientHeight / 890)));
        cameraLayout.current = layout;
        zoomRef.current = initial;
        setZoom(initial);
        if (mobile) {
          const offset = el.clientHeight > 540 ? 45 : 0;
          focusMap(initial, MAP_WIDTH * 0.47, MAP_HEIGHT * 0.68 + offset / initial);
        } else {
          focusMap(initial);
        }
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
    if (selectedId === mission.id && destination) {
      window.location.assign(destination);
      return;
    }
    setPickedId(mission.id);
    setToast("");
  }

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = viewport.getBoundingClientRect();
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? viewport.clientHeight : 1;
      const factor = Math.exp(-event.deltaY * unit * 0.0011);
      applyZoom(zoomRef.current * factor, event.clientX - rect.left, event.clientY - rect.top);
    };
    viewport.addEventListener("wheel", onWheel, { passive: false });
    return () => viewport.removeEventListener("wheel", onWheel);
  }, [applyZoom]);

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
          <div className="avatar">{avatars[state.profile?.avatar ?? 0]?.icon ?? "🦊"}<span className="online-dot" /></div>
          <div className="player-copy">
            <strong>{state.profile?.nickname ?? "星光小创客"}</strong>
            <span>{playerTitle(state)}</span>
          </div>
          <div className="xp-bar" aria-label={`课程完成 ${completedCount} / 3`}><i style={{ width: `${completedCount / 3 * 100}%` }} /></div>
        </a>
        <div className="map-title">
          <span className="compass"><MapIcon name="compass" /></span>
          <div><small>冰块编程 · 创想站</small><h1>创想大陆</h1></div>
        </div>
        <div className="hud-actions">
          <button className="age-switch" onClick={() => setPreference("ageGroup", state.preferences.ageGroup === "6–9 岁" ? "10–15 岁" : "6–9 岁")} aria-label="切换年龄推荐">
            <span>推荐</span>{state.preferences.ageGroup}⌄
          </button>
          <div className="resource-pill" role="status" aria-label={`星辰碎片 ${state.stars}`}><span>✦</span><b>{state.stars}</b></div>
          <button className="round-button" aria-label="打开设置" onClick={() => window.location.assign("/settings")}><MapIcon name="settings" /></button>
        </div>
      </header>

      <section
        className="map-viewport"
        ref={viewportRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        aria-label="创想大陆探险地图"
      >
        <div className="ocean-pattern" />
        <div className="map-stage" style={{ width: `max(100%, ${MAP_WIDTH * zoom + MAP_EDGE * 2}px)`, height: `max(100%, ${MAP_HEIGHT * zoom + MAP_EDGE * 2}px)` }}>
        <div className="map-canvas" style={{ transform: `scale(${zoom})`, left: `max(${MAP_EDGE}px, calc((100% - ${MAP_WIDTH * zoom}px) / 2))`, top: `max(${MAP_EDGE}px, calc((100% - ${MAP_HEIGHT * zoom}px) / 2))` }}>
          <img className="world-art" src="/map-world-v2.webp" alt="创想大陆四大营地俯视地图" draggable={false} />
          <div className="map-vignette" />

          <div className="region-label yellow"><span>01</span><div><b>星光起步营</b><small>点亮你的第一束光</small></div></div>
          <div className="region-label blue"><span>02</span><div><b>智能生活营</b><small>让生活听懂你的指令</small></div></div>
          <div className="region-label green"><span>03</span><div><b>山野小创客营</b><small>把问题拆成小路标</small></div></div>
          <div className="region-label purple"><span>04</span><div><b>AI 未来营</b><small>发现会思考的水晶塔</small></div></div>

          <div className={`forest-fog ${journeyUnlocked ? "revealed" : ""}`}>
            <div className="fog-cloud fog-a" /><div className="fog-cloud fog-b" /><div className="fog-cloud fog-c" />
          </div>

          {trails.map(({ id, ...style }) => (
            <span className="trail" key={id} style={style} />
          ))}

          {nodePositions.map(([id, left, top]) => {
            const mission = missionFor(id);
            const available = !!mission.route;
            const className = `mission-node ${mission.status} ${selectedId === id ? "selected" : ""} ${available ? "is-available" : ""}`;
            const nodeContent = (
              <>
                <span className="node-shape">
                  <span className="node-core"><TaskIcon mission={mission} /></span>
                </span>
                <b className="node-name">{mission.title}</b>
                {mission.status === "done" && <em>✓</em>}
                {selectedId === id && <span className="current-arrow"><span className="sr-only">当前任务</span></span>}
              </>
            );
            return (
              <button
                key={id}
                className={className}
                style={{ left: left + "%", top: top + "%" }}
                onClick={() => chooseMission(mission)}
                aria-pressed={selectedId === id}
                aria-label={`${mission.title}，${available ? selectedId === id ? launchLabel : "查看详情" : "课程筹备中"}`}
              >
                {nodeContent}
              </button>
            );
          })}
        </div>
        </div>
      </section>

      <aside className="quest-panel">
        <div className="quest-eyebrow"><span>课程进度</span><b>{completedCount} / 3</b></div>
        <h2>智能生活营</h2>
        <p>{completedCount === 3 ? "三门课都完成了，去作品展回看吧！" : journeyUnlocked ? "下一站，试试「" + recommended.title + "」。" : "完成自动小夜灯，迷雾就会散开！"}</p>
        <div className="quest-progress"><i style={{ width: `${completedCount / 3 * 100}%` }} /></div>
        <div className="quest-reward"><span>已获得</span><b>✦ {state.stars}</b></div>
      </aside>

      <aside className="mission-card" aria-live="polite">
        <div className="mission-card-top">
          <span className={`camp-chip ${selected.campClass}`}>{destination ? selected.camp : "课程筹备中"}</span>
          {selected.course && <button className={`bookmark ${bookmarked ? "saved" : ""}`} aria-label={bookmarked ? "取消收藏任务" : "收藏任务"} aria-pressed={bookmarked} onClick={toggleFavorite}><MapIcon name="heart" /></button>}
        </div>
        <div className="mission-heading">
          <span className="mission-icon"><TaskIcon mission={selected} /></span>
          <h2>{selected.title}</h2>
        </div>
        <p>{selected.prompt}</p>
        <div className="stars" aria-label={`难度 ${selected.stars} 星`}>
          <b>难度</b>
          {[1, 2, 3, 4, 5].map((star) => <span key={star} className={star <= selected.stars ? "on" : ""}>★</span>)}
        </div>
        <div className="skill-row">{selected.skills.map((skill) => <span key={skill}>#{skill}</span>)}</div>
        <div className="mission-meta">
          <div><small>预计用时</small><b>{selected.duration}</b></div>
          <div><small>通关奖励</small><b>{selected.reward}</b></div>
        </div>
        {destination ? (
          <a className="launch-button" href={destination}>
            <span>{launchLabel}</span><b><MapIcon name="arrow" /></b>
          </a>
        ) : (
          <button className="launch-button" onClick={() => { setPickedId(null); locateMission(recommended.id); }}>
            <span>返回推荐</span><b><MapIcon name="locate" /></b>
          </button>
        )}
      </aside>

      <div className="zoom-tools" aria-label="地图缩放工具">
        <button className="locate-task" onClick={() => locateMission(selectedId)} aria-label="定位当前任务" title="定位当前任务"><MapIcon name="locate" /></button>
        <button onClick={() => applyZoom(zoomRef.current + Math.max(0.07, (zoomBounds.max - zoomBounds.min) / 6))} aria-label="放大地图" disabled={zoom >= zoomBounds.max - 0.005}><MapIcon name="create" /></button>
        <span>{Math.round(zoom * 100)}%</span>
        <button onClick={() => applyZoom(zoomRef.current - Math.max(0.07, (zoomBounds.max - zoomBounds.min) / 6))} aria-label="缩小地图" disabled={zoom <= zoomBounds.min + 0.005}><MapIcon name="minus" /></button>
      </div>

      <PortalNav active="map" />

      <div className={`assistant-wrap ${assistantOpen ? "open" : ""}`}>
        {assistantOpen && (
          <div className="assistant-popover">
            <button className="close-assistant" onClick={() => setAssistantOpen(false)} aria-label="关闭小冰助手">×</button>
            <span className="assistant-kicker">小冰导航员</span>
            <h3>嗨！想去哪里探险？</h3>
            <p>{completedCount === 3 ? "三门课都完成了，可以回顾" : "下一站，试试"}「{recommended.title}」！</p>
            <button onClick={() => { setPickedId(null); locateMission(recommended.id); setAssistantOpen(false); }}>带我去推荐任务 ➜</button>
          </div>
        )}
        {!assistantOpen && <div className="assistant-bubble">迷路了吗？<b>我来带路！</b></div>}
        <button className="icebot" onClick={() => setAssistantOpen(!assistantOpen)} aria-label="打开小冰助手">
          <img src={assistantOpen ? "/xiaobing-thinking.webp" : "/xiaobing-welcome.jpg"} alt="" />
        </button>
      </div>

      {toast && <div className="toast-message">{toast}</div>}
    </main>
  );
}
