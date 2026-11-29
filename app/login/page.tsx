"use client";
/* eslint-disable @next/next/no-html-link-for-pages, @next/next/no-img-element */

import { FormEvent, useEffect, useMemo, useState } from "react";
import { useJourney } from "../features/journey/useJourney";

type Emotion = "welcome" | "thinking" | "reminder" | "celebrate";

const emotionAssets: Record<Emotion, { src: string; message: string; alt: string }> = {
  welcome: {
    src: "/xiaobing-welcome.jpg",
    message: "嗨！我在星光站等你很久啦～",
    alt: "小冰开心地挥手欢迎",
  },
  thinking: {
    src: "/xiaobing-thinking.png",
    message: "让我想想……这个名字真有创意！",
    alt: "小冰正在认真思考",
  },
  reminder: {
    src: "/xiaobing-reminder.png",
    message: "呀，还差一点点！检查一下再试试吧。",
    alt: "小冰惊讶地给出友好提醒",
  },
  celebrate: {
    src: "/xiaobing-celebrate.png",
    message: "通行证盖章成功！一起出发！",
    alt: "小冰举起双手庆祝",
  },
};

const avatars = [
  { icon: "🦊", label: "星光狐" },
  { icon: "🐼", label: "竹叶熊" },
  { icon: "🐰", label: "云朵兔" },
  { icon: "🦁", label: "太阳狮" },
];

export default function LoginPage() {
  const { state, ready, setProfile } = useJourney();
  const [nickname, setNickname] = useState("");
  const [avatar, setAvatar] = useState(0);
  const [emotion, setEmotion] = useState<Emotion>("welcome");
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [showCode, setShowCode] = useState(false);
  const [codeMode, setCodeMode] = useState<"family" | "offline">("family");
  const [entering, setEntering] = useState(false);
  const [returning, setReturning] = useState(false);

  useEffect(() => {
    if (!ready || !state.profile) return;
    const timer = window.setTimeout(() => {
      setNickname(state.profile!.nickname);
      setAvatar(state.profile!.avatar);
      setReturning(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [ready, state.profile]);

  const activeEmotion = emotionAssets[emotion];
  const greeting = useMemo(
    () => returning && nickname ? `欢迎回来，${nickname}！` : "领取你的冒险通行证",
    [nickname, returning],
  );

  function submit(event: FormEvent) {
    event.preventDefault();
    if (nickname.trim().length < 2) {
      setError("给自己取一个至少 2 个字的昵称吧");
      setEmotion("reminder");
      return;
    }
    setError("");
    setInfo("");
    setEmotion("celebrate");
    setEntering(true);
    setProfile({ nickname: nickname.trim(), avatar });
    window.setTimeout(() => window.location.assign("/camp"), 1500);
  }

  function resetProfile() {
    setReturning(false);
    setNickname("");
    setAvatar(0);
    setEmotion("welcome");
    setError("");
    setInfo("");
  }

  return (
    <main className={`welcome-station emotion-${emotion}`}>
      <div className="station-sky" aria-hidden="true"><i /><i /><i /></div>
      <header className="station-header">
        <a className="station-brand" href="/" aria-label="冰块编程创想站首页">
          <span>✦</span><div><b>冰块编程</b><small>创 想 站</small></div>
        </a>
        <div className="safe-pill"><span />儿童安全模式</div>
      </header>

      <section className="station-shell" aria-label="小冰迎宾站">
        <div className="station-scene">
          <div className="station-track" aria-hidden="true"><i /><i /><i /><i /></div>
          <div className="xiaobing-dialog" aria-live="polite">
            <span>小冰</span><p>{activeEmotion.message}</p>
          </div>
          <div className={`xiaobing-stage ${entering ? "is-entering" : ""}`}>
            <div className="robot-halo" />
            <img src={activeEmotion.src} alt={activeEmotion.alt} />
            <div className="station-platform"><i /><b>欢迎来到创想大陆</b><i /></div>
          </div>
          <div className="scene-tip"><span>✦</span><p>每一次好奇<br />都会点亮一颗星</p></div>
        </div>

        <div className="passport-side">
          <form className={`adventure-pass ${entering ? "is-stamped" : ""}`} onSubmit={submit}>
            <div className="pass-punches" aria-hidden="true"><i /><i /><i /><i /></div>
            <div className="pass-heading">
              <div><span>ADVENTURE PASS</span><h1>{greeting}</h1></div>
              <b className="pass-number">NO. 0001</b>
            </div>

            {returning ? (
              <div className="returning-profile">
                <div className="profile-avatar">{avatars[avatar].icon}<span>Lv.3</span></div>
                <div><small>探险者档案</small><b>{nickname}</b><p>上次停在：智能生活营</p></div>
                <button type="button" onClick={resetProfile}>切换</button>
              </div>
            ) : (
              <>
                <fieldset className="avatar-picker">
                  <legend><b>1</b> 选一个冒险头像</legend>
                  <div>
                    {avatars.map((item, index) => (
                      <button type="button" key={item.label} className={avatar === index ? "active" : ""} onClick={() => { setAvatar(index); setEmotion("welcome"); }} aria-label={item.label} aria-pressed={avatar === index}>
                        <span>{item.icon}</span><small>{item.label}</small>{avatar === index && <i>✓</i>}
                      </button>
                    ))}
                  </div>
                </fieldset>

                <label className="nickname-field">
                  <span><b>2</b> 你的冒险昵称</span>
                  <div className={error && nickname.trim().length < 2 ? "has-error" : ""}>
                    <span>{avatars[avatar].icon}</span>
                    <input value={nickname} maxLength={10} placeholder="例如：星光小创客" onFocus={() => setEmotion("thinking")} onBlur={() => !error && setEmotion("welcome")} onChange={(event) => { setNickname(event.target.value); setError(""); setInfo(""); setEmotion("thinking"); }} aria-describedby="nickname-help" />
                    <small>{nickname.length}/10</small>
                  </div>
                  <small id="nickname-help">不用真实姓名，也可以很特别</small>
                </label>
              </>
            )}

            <button className="code-toggle" type="button" onClick={() => { setShowCode(!showCode); setEmotion(showCode ? "welcome" : "thinking"); }} aria-expanded={showCode}>
              <span>⌁</span><div><b>家庭码 / 离线码</b><small>正式版规划功能 · 点击了解</small></div><em>{showCode ? "−" : "+"}</em>
            </button>

            {showCode && (
              <div className="code-panel">
                <div className="code-tabs">
                  <button type="button" className={codeMode === "family" ? "active" : ""} onClick={() => setCodeMode("family")}>家庭码</button>
                  <button type="button" className={codeMode === "offline" ? "active" : ""} onClick={() => setCodeMode("offline")}>离线码</button>
                </div>
                <div className="code-demo-notice">{codeMode === "family" ? "当前 Demo 不生成或校验家庭码，本机进度可直接继续。" : "当前 Demo 不读取真实离线课包，仅在设置页演示下载状态。"}</div>
              </div>
            )}

            <div className={`form-message ${error ? "error" : ""}`} role="status">
              {error || info || (returning ? "准备好继续上次的冒险了吗？" : "昵称和演示进度只保存在这台设备")}
            </div>

            <button className="enter-adventure" type="submit" disabled={entering}>
              <span>{entering ? "正在开启入口…" : returning ? "继续我的冒险" : "领取通行证，进入冒险"}</span><b>➜</b>
            </button>
            {entering && <div className="passport-stamp">验证通过<span>GO!</span></div>}

            <div className="pass-footer"><span>✦ 星光站认证</span><b>ICE BLOCK · 2026</b></div>
          </form>

          <div className="station-links">
            <a href="/settings#family-code">家长说明</a><i />
            <a href="/settings#offline-pack">离线演示</a><i />
            <button type="button" onClick={() => { setInfo("没有家庭码也能体验：选择头像、填写昵称，然后领取通行证即可。"); setEmotion("thinking"); }}>需要帮助？</button>
          </div>
        </div>
      </section>
    </main>
  );
}
