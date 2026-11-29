"use client";

import { useState } from "react";
import PortalShell from "../components/PortalShell";
import { useJourney } from "../features/journey/useJourney";

export default function SettingsPage() {
  const { state, setPreference, resetJourney } = useJourney();
  const [familyInfo, setFamilyInfo] = useState<"guide" | "code" | null>(null);
  const [confirmingReset, setConfirmingReset] = useState(false);
  const { ageGroup, soundEnabled, motionEnabled, offlinePackProgress } = state.preferences;
  const updateOfflinePack = () => setPreference("offlinePackProgress", offlinePackProgress >= 100 ? 0 : Math.min(100, offlinePackProgress + 25));
  return (
    <PortalShell eyebrow="安全与偏好" title="设置与离线中心" subtitle="保存本机演示偏好，并了解正式版的离线与家庭同步方式。">
      <section className="settings-grid">
        <article className="settings-card profile-settings"><div className="settings-icon yellow">🦊</div><div><small>探险者档案</small><h2>{state.profile?.nickname ?? "星光小创客"}</h2><p>本机演示进度已保存 · 儿童安全模式开启</p></div><a href="/login">切换身份</a></article>
        <article className="settings-card"><div className="card-head"><div><small>推荐设置 · 已保存</small><h2>我的年龄段</h2></div><span className="settings-icon blue">◎</span></div><div className="age-options">{(["6–9 岁", "10–15 岁"] as const).map(item => <button type="button" key={item} aria-pressed={ageGroup === item} className={ageGroup === item ? "active" : ""} onClick={() => setPreference("ageGroup", item)}>{item}<small>{item === "6–9 岁" ? "更多图形提示" : "更多进阶挑战"}</small></button>)}</div></article>
        <article className="settings-card"><div className="card-head"><div><small>体验设置 · 已保存</small><h2>声音与动画</h2></div><span className="settings-icon purple">✦</span></div><div className="setting-row"><div><b>任务音效偏好</b><small>正式课音频接入后按此设置播放</small></div><button type="button" aria-label="切换任务音效偏好" aria-pressed={soundEnabled} className={soundEnabled ? "switch on" : "switch"} onClick={() => setPreference("soundEnabled", !soundEnabled)}><i /></button></div><div className="setting-row"><div><b>界面动画</b><small>关闭后立即停止卡片与星光动画</small></div><button type="button" aria-label="切换界面动画" aria-pressed={motionEnabled} className={motionEnabled ? "switch on" : "switch"} onClick={() => setPreference("motionEnabled", !motionEnabled)}><i /></button></div></article>
        <article className="settings-card offline-card" id="offline-pack"><div className="card-head"><div><small>弱网体验演示</small><h2>离线课包</h2></div><span className="settings-icon green">⇩</span></div><div className="demo-capability-note">比赛 Demo 仅演示下载状态，不会下载真实文件。</div><div className="download-item"><div><b>智能生活营基础包</b><small>规划内容：4 个任务 · 86 MB</small></div><span>{offlinePackProgress}%</span></div><div className="download-progress"><i style={{ width: `${offlinePackProgress}%` }} /></div><button type="button" onClick={updateOfflinePack}>{offlinePackProgress >= 100 ? "清除模拟课包" : offlinePackProgress ? "继续模拟下载" : "开始模拟下载"}</button></article>
        <article className="settings-card safety-card"><div className="card-head"><div><small>始终开启</small><h2>儿童安全模式</h2></div><span className="settings-icon green">✓</span></div><ul><li>不需要手机号和真实姓名</li><li>作品默认仅自己可见</li><li>小冰只回答课程与操作问题</li><li>不提供陌生人评论和排行榜</li></ul></article>
        <article className="settings-card code-settings" id="family-code"><div className="card-head"><div><small>未来能力说明</small><h2>家庭码／离线码</h2></div><span className="settings-icon blue">⌁</span></div><p>正式版计划支持在新设备上继续学习；当前 Demo 只保存本机进度。</p><button type="button" onClick={() => setFamilyInfo("guide")}>查看绑定说明</button><button type="button" onClick={() => setFamilyInfo("code")}>了解家庭码状态</button></article>
        <article className="settings-card reset-card"><div className="card-head"><div><small>比赛演示工具</small><h2>重置产品闭环</h2></div><span className="settings-icon purple">↺</span></div><p>清除这台设备上的昵称、任务进度和积木程序，重新从登录开始演示。</p><button type="button" onClick={() => setConfirmingReset(true)}>重置并返回登录</button></article>
      </section>
      {familyInfo && <div className="completion-overlay" role="dialog" aria-modal="true" aria-label="家庭码功能说明"><div className="skip-dialog settings-info-dialog"><span>{familyInfo === "guide" ? "正式版流程" : "当前 Demo 状态"}</span><h2>{familyInfo === "guide" ? "家庭码怎样继续进度？" : "家庭码暂未连接后台"}</h2><p>{familyInfo === "guide" ? "监护人在已登录设备生成一次性家庭码，新设备输入后读取云端课程进度；不包含真实姓名、位置或公开作品。" : "为了避免造成已经跨设备同步的误解，本次比赛 Demo 不生成或校验家庭码。当前昵称、偏好、任务和作品只保存在这台设备。"}</p><div><button type="button" className="confirm-skip" onClick={() => setFamilyInfo(null)}>我知道了</button></div></div></div>}
      {confirmingReset && <div className="completion-overlay" role="dialog" aria-modal="true" aria-label="确认重置产品闭环"><div className="skip-dialog settings-info-dialog"><span>比赛演示工具</span><h2>确定从第一次登录重新开始吗？</h2><p>昵称、任务进度、积木程序与本机偏好都会清除。此操作只影响当前浏览器里的 Demo 数据。</p><div><button type="button" onClick={() => setConfirmingReset(false)}>先不重置</button><button type="button" className="confirm-skip" onClick={() => { resetJourney(); window.location.assign("/login"); }}>确认重置</button></div></div></div>}
    </PortalShell>
  );
}
