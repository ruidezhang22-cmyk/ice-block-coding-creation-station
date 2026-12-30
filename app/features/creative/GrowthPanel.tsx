"use client";

import { useEffect, useState } from "react";
import { LearningReport } from "./LearningReport";
import { courses } from "../../data/courses";
import type { CourseId } from "../../data/courses";
import type { JourneyState } from "../journey/journey-state";
import {
  GROWTH_EVENT_NAME,
  MAX_GROWTH_TIMELINE,
  createEmptyGrowth,
  loadGrowth,
  summarizeGrowth,
} from "./growth";
import type { GrowthData, GrowthProject } from "./growth";
import "./growth.css";

function formatWhen(value: string | null): string {
  if (!value) return "时间未记录";
  const time = Date.parse(value);
  if (Number.isNaN(time)) return value;
  try {
    return new Intl.DateTimeFormat("zh-CN", {
      month: "numeric",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(time);
  } catch {
    return value;
  }
}

function ActivityWeek({ events }: { events: GrowthData["timeline"] }) {
  if (!events.length) return null;
  const today = new Date();
  const days = Array.from({ length: 7 }, (_, index) => {
    const day = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 6 + index);
    const count = events.filter(event => new Date(event.at).toDateString() === day.toDateString()).length;
    return { label: (day.getMonth() + 1) + "/" + day.getDate(), count };
  });
  const peak = Math.max(1, ...days.map(day => day.count));
  return (
    <figure className="activity-week">
      <figcaption>近七天的学习操作次数{events.length === MAX_GROWTH_TIMELINE && `（按最近 ${MAX_GROWTH_TIMELINE} 条记录统计）`}</figcaption>
      <ol>
        {days.map(day => (
          <li key={day.label}>
            <b>{day.count}</b>
            <i style={{ height: 56 * day.count / peak }} />
            <span>{day.label}</span>
          </li>
        ))}
      </ol>
    </figure>
  );
}

function courseTitle(id: CourseId): string {
  return courses[id]?.title ?? id;
}

export function GrowthPanel({
  state,
  projects,
}: {
  state: JourneyState;
  projects: GrowthProject[];
}) {
  const [growth, setGrowth] = useState<GrowthData>(createEmptyGrowth);

  useEffect(() => {
    const sync = () => setGrowth(loadGrowth());
    const timer = window.setTimeout(sync, 0);
    window.addEventListener("storage", sync);
    window.addEventListener(GROWTH_EVENT_NAME, sync);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("storage", sync);
      window.removeEventListener(GROWTH_EVENT_NAME, sync);
    };
  }, []);

  const summary = summarizeGrowth(growth, state, projects);

  return (
    <div className="growth-panel">
      <section className="growth-card growth-overview" aria-labelledby="growth-overview-title">
        <div className="growth-card-head">
          <div>
            <small>学习记录</small>
            <h2 id="growth-overview-title">六维成长档案</h2>
          </div>
          <b>完成 {summary.completed.length} 门 · 自由作品 {summary.projects.length} 件</b>
        </div>
        <p className="growth-overview-desc">
          圆点表示这台设备上积累的学习记录。点开作品，和家人讲讲你是怎样做出来的。
        </p>

        {summary.isLegacySave && (
          <div className="growth-honesty" role="status">
            <b>已有课程进度</b>
            <span>
              之后使用提示、参与预测或运行创作时，这里会记下你的学习过程。
            </span>
          </div>
        )}

        {!summary.hasActivity && (
          <div className="growth-empty" role="status">
            <span aria-hidden="true">✦</span>
            <div>
              <b>还没有成长记录</b>
              <p>去完成一门课程，或者到作品工坊运行自己的创作，真实的足迹就会出现在这里。</p>
            </div>
            <a href="/lesson">去学习 ➜</a>
          </div>
        )}

        <div className="growth-dimensions">
          {summary.dimensions.map((dimension) => (
            <article
              key={dimension.id}
              className={`growth-dimension tone-${dimension.id} ${dimension.score === 0 ? "is-empty" : ""}`}
            >
              <header className="growth-dim-head">
                <span className="growth-dim-icon" aria-hidden="true">{dimension.icon}</span>
                <div>
                  <h3>{dimension.name}</h3>
                  <small>{dimension.tagline}</small>
                </div>
                <div className="growth-dots" role="img" aria-label={`证据积累 ${dimension.score}/4`}>
                  {[0, 1, 2, 3].map((index) => (
                    <i key={index} className={index < dimension.score ? "on" : ""} />
                  ))}
                </div>
              </header>
              {dimension.evidence.length > 0 ? (
                <ul className="growth-dim-evidence">
                  {dimension.evidence.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              ) : (
                <p className="growth-dim-empty">还没有可展示的记录</p>
              )}
              <p className="growth-dim-advice"><b>小建议</b>{dimension.advice}</p>
              <p className="growth-dim-parent"><b>家长可以问</b>{dimension.parentTip}</p>
              {dimension.note && <p className="growth-dim-note">{dimension.note}</p>}
            </article>
          ))}
        </div>
      </section>

      <div className="growth-columns">
        <section className="growth-card" aria-labelledby="growth-courses-title">
          <div className="growth-card-head">
            <div>
              <small>课程成果</small>
              <h2 id="growth-courses-title">徽章、作品与反思</h2>
            </div>
            <b>{summary.completed.length} 门完成</b>
          </div>
          {summary.completed.length === 0 ? (
            <p className="growth-section-empty">
              还没有完成课程。完成一门课并通过测试后，徽章、作品和反思会收进这里。
            </p>
          ) : (
            <ul className="growth-course-list">
              {summary.completed.map((item) => (
                <li key={item.id} className="growth-course">
                  <span className="growth-badge" aria-hidden="true">✦</span>
                  <div>
                    <small>{item.badge} · {formatWhen(item.completedAt)}</small>
                    <b>{item.title}</b>
                    <p className="growth-reflection">
                      {item.reflection ? `我的反思：${item.reflection}` : "还没有写反思，可以在完成课程时补上。"}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="growth-card" aria-labelledby="growth-projects-title">
          <div className="growth-card-head">
            <div>
              <small>自由创作</small>
              <h2 id="growth-projects-title">我的创作作品</h2>
            </div>
            <b>{summary.projects.length} 件</b>
          </div>
          {summary.projects.length === 0 ? (
            <div className="growth-section-empty">
              <p>还没有自由创作作品。可以从空白、模板开始，或复制已经完成的课程作品接着改。</p>
              <a href="/gallery">去作品工坊 ➜</a>
            </div>
          ) : (
            <ul className="growth-project-list">
              {summary.projects.map((project) => (
                <li key={project.id} className="growth-project">
                  <div>
                    <a href={`/workshop?project=${encodeURIComponent(project.id)}`}><b>{project.title.trim() || "未命名作品"} ➜</b></a>
                    <span>{courseTitle(project.courseId)} · {project.edited ? "有修改" : "尚未修改"}</span>
                  </div>
                  <p>{project.description.trim() ? project.description.trim() : "还没有写作品说明。"}</p>
                  <small>最近更新 {formatWhen(project.updatedAt)}</small>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="growth-card growth-timeline-card" aria-labelledby="growth-timeline-title">
        <div className="growth-card-head">
          <div>
            <small>一步一步</small>
            <h2 id="growth-timeline-title">成长时间线</h2>
          </div>
          <b>{summary.timeline.length} 条记录</b>
        </div>
        <ActivityWeek events={growth.timeline} />
        {summary.timeline.length === 0 ? (
          <p className="growth-section-empty">
            {summary.isLegacySave
              ? "之后的提示、预测、调试和创作会按时间记在这里。"
              : "还没有时间线记录。学习或创作时发生的真实事件会按时间排在这里。"}
          </p>
        ) : (
          <ol className="growth-timeline">
            {summary.timeline.map((item) => (
              <li key={item.key} className={`growth-timeline-item kind-${item.kind}`}>
                <i aria-hidden="true" />
                <time dateTime={item.at}>{formatWhen(item.at)}</time>
                <div>
                  <b>{item.title}</b>
                  <small>{item.detail}</small>
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>

      <LearningReport state={state} growth={growth} />
      <section className="growth-card growth-family-note" aria-label="给家长的话">
        <div>
          <small>给家长的话</small>
          <h2>陪孩子聊聊记录里的一件事</h2>
        </div>
        <p>
          六个维度只是把已有记录归在一起，帮助你和孩子找到下次可以尝试的方向。提示次数、作品数量和进度都不能说明孩子是否全程自己完成，也不用于评价或比较。可以问问：“这条记录里，你当时是怎么想的？”
        </p>
      </section>
    </div>
  );
}
