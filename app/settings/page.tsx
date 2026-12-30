"use client";

import { useState } from "react";
import { BackupPanel } from "../features/journey/BackupPanel";
import { Modal } from "../components/Modal";
import { avatars } from "../features/journey/journey-state";
import PortalShell from "../components/PortalShell";
import MapIcon from "../components/MapIcon";
import { useJourney } from "../features/journey/useJourney";

export default function SettingsPage() {
  const { state, setPreference, resetJourney } = useJourney();
  const [confirmingReset, setConfirmingReset] = useState(false);
  const [failed, setFailed] = useState(false);
  const { ageGroup, motionEnabled } = state.preferences;
  return (
    <PortalShell active="camp" eyebrow="安全与偏好" title="学习设置" subtitle="选择提示难度、调整动画或管理这台设备上的学习档案。">
      <section className="settings-grid">
        <article className="settings-card profile-settings">
          <div className="settings-icon yellow">{avatars[state.profile?.avatar ?? 0]?.icon}</div>
          <div><small>当前档案</small><h2>{state.profile?.nickname ?? "访客"}</h2></div>
          <a href="/login">切换或新建档案</a>
        </article>
        <article className="settings-card"><div className="card-head"><div><small>学习提示</small><h2>我的年龄段</h2></div><span className="settings-icon blue"><MapIcon name="compass" /></span></div><div className="age-options">{(["6–9 岁", "10–15 岁"] as const).map(item => <button type="button" key={item} aria-pressed={ageGroup === item} className={ageGroup === item ? "active" : ""} onClick={() => setPreference("ageGroup", item)}>{item}<small>{item === "6–9 岁" ? "更多图形提示" : "更多进阶挑战"}</small></button>)}</div></article>
        <article className="settings-card">
          <h2>界面动画</h2>
          <div className="setting-row"><span>卡片和星光动画</span>
            <button type="button" aria-label="切换界面动画" aria-pressed={motionEnabled}
              className={motionEnabled ? "switch on" : "switch"} onClick={() => setPreference("motionEnabled", !motionEnabled)}><i /></button>
          </div>
        </article>
        <article className="settings-card" id="privacy">
          <h2>给家长的说明</h2>
          <p>请用昵称。头像、年龄段、学习进度、反思、作品和操作记录保存在当前浏览器。学习档案可直接切换，共用设备上的其他人也能查看。</p>
          <p>自由作品可在作品页导出和导入。文件含积木、标题和说明，请避免填写个人信息。更换域名、浏览器或设备前，请先下载完整档案。清除浏览器数据会丢失本机记录。</p>
          <p>小冰按积木和课程规则给出提示。网站访问会向托管服务发送页面请求，学习内容在本机处理。</p>
        </article>
        <BackupPanel />
        <article className="settings-card reset-card">
          <h2>删除当前档案</h2><p>同时清除该档案的课程、成长记录和自由作品。请先导出要保留的作品。</p>
          <button type="button" onClick={() => setConfirmingReset(true)}>删除当前档案</button>
        </article>
      </section>
      {confirmingReset && <Modal label="确认删除当前档案" close={() => setConfirmingReset(false)}>
        <div className="skip-dialog settings-info-dialog">
          <h2>删除「{state.profile?.nickname ?? "访客"}」的所有学习记录？</h2>
          <p>课程、积木、自由作品和偏好都将清除，删除后无法撤销。</p>
          {failed && <p role="alert">未能完成删除，请检查本机存储权限后重试。</p>}
          <div>
            <button type="button" onClick={() => setConfirmingReset(false)}>取消</button>
            <button type="button" className="confirm-skip" onClick={() => {
              if (resetJourney()) window.location.replace("/login");
              else setFailed(true);
            }}>确认删除</button>
          </div>
        </div>
      </Modal>}
    </PortalShell>
  );
}
