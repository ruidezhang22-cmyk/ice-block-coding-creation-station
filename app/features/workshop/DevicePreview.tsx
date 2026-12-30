import type { CSSProperties } from "react";
import type { Course } from "../../data/courses";
import { distanceToVisitorLeft } from "./runtime";

const DEFAULT_LAMP_COLOR = "#FFE15A";
const DEFAULT_BRIGHTNESS = 80;
const LAMP_COLOR_PATTERN = /^#[0-9a-f]{3}(?:[0-9a-f]{3})?$/i;

function safeLampColor(color?: string) {
  return color && LAMP_COLOR_PATTERN.test(color) ? color : DEFAULT_LAMP_COLOR;
}

function safeBrightness(brightness?: number) {
  if (typeof brightness !== "number" || !Number.isFinite(brightness)) return DEFAULT_BRIGHTNESS;
  return Math.min(100, Math.max(0, Math.round(brightness)));
}

function alarmClock(minutes: number) {
  const elapsed = Number.isFinite(minutes) ? Math.max(0, Math.floor(minutes)) : 0;
  const total = 6 * 60 + elapsed;
  const hour = Math.floor(total / 60);
  const minute = total % 60;
  const mm = String(minute).padStart(2, "0");
  return { label: `${hour}:${mm}`, value: `${String(hour).padStart(2, "0")}:${mm}` };
}

export function DevicePreview({ course, distance, lightOn, hasOutput, color = DEFAULT_LAMP_COLOR, brightness = DEFAULT_BRIGHTNESS }: {
  course: Course;
  distance: number;
  lightOn: boolean;
  hasOutput: boolean;
  color?: string;
  brightness?: number;
}) {
  const { id } = course;
  const active = hasOutput && lightOn;

  if (id === "nightlight") {
    const level = safeBrightness(brightness);
    const power = level / 100;
    const lampStyle = {
      "--lamp-color": safeLampColor(color),
      "--lamp-power": power,
      "--lamp-mix": `${Math.round(28 + 72 * power)}%`,
      "--lamp-ambient": `${Math.round(8 + 32 * power)}%`,
      "--lamp-glow": `${Math.round(30 + 70 * power)}%`,
    } as CSSProperties;
    const roomState = !hasOutput ? "idle" : active ? "lit" : "off";
    return (
      <div className={`night-room ${roomState} ${hasOutput ? "started" : ""}`} style={lampStyle}>
        <i className="room-star one" /><i className="room-star two" /><i className="room-moon">☾</i>
        <strong className="device-state">{!hasOutput ? "等待运行" : active ? `${course.on} ${level}%` : course.off}</strong>
        <div className="table"><div className="lamp"><i /><span /></div></div>
        <div className="visitor" style={{ left: `${distanceToVisitorLeft(distance)}%` }}><span>◆</span><i /></div>
        <div className="sensor-ray" />
        <b className="distance-bubble">{distance} cm</b>
      </div>
    );
  }

  const clock = alarmClock(distance);
  const state = !hasOutput ? "idle" : active ? "active" : "off";
  return (
    <div className={`device-scene ${id} ${state} ${hasOutput ? "started" : ""}`}>
      {id === "alarm" ? (
        <time dateTime={clock.value}>{clock.label}</time>
      ) : (
        <div className="rotor" aria-hidden="true"><i /><i /><i /><i /></div>
      )}
      <strong>{!hasOutput ? "等待运行" : active ? course.on : course.off}</strong>
    </div>
  );
}
