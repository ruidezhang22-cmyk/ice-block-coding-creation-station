"use client";
/* eslint-disable @next/next/no-html-link-for-pages, @next/next/no-img-element */

import { FormEvent, useEffect, useMemo, useState } from "react";
import { useJourney } from "../features/journey/useJourney";

import { avatars, createDefaultJourneyState, JOURNEY_STORAGE_KEY } from "../features/journey/journey-state";
import { loadJourneyState } from "../features/journey/journey-storage";
import { createProfile, listProfiles, nameGuest, profileId, selectProfile } from "../features/journey/scope";

type Emotion = "welcome" | "thinking" | "reminder" | "celebrate";

const emotionAssets: Record<Emotion, { src: string; message: string; alt: string }> = {
  welcome: {
    src: "/xiaobing-welcome.jpg",
    message: "嗨！我在星光站等你很久啦～",
    alt: "小冰开心地挥手欢迎",
  },
  thinking: {
    src: "/xiaobing-thinking.webp",
    message: "让我想想……这个名字真有创意！",
    alt: "小冰正在认真思考",
  },
  reminder: {
    src: "/xiaobing-reminder.webp",
    message: "呀，还差一点点！检查一下再试试吧。",
    alt: "小冰惊讶地给出友好提醒",
  },
  celebrate: {
    src: "/xiaobing-celebrate.webp",
    message: "通行证盖章成功！一起出发！",
    alt: "小冰举起双手庆祝",
  },
};

export default function LoginPage() {
  const { state, ready } = useJourney();
  const [nickname, setNickname] = useState("");
  const [avatar, setAvatar] = useState(0);
  const [emotion, setEmotion] = useState<Emotion>("welcome");
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [profiles, setProfiles] = useState<ReturnType<typeof listProfiles>>([]);
  const [guestAvailable, setGuestAvailable] = useState(false);
  const [transfer, setTransfer] = useState(false);
  const [entering, setEntering] = useState(false);
  const [returning, setReturning] = useState(false);

  useEffect(() => {
    if (!ready) return;
    const timer = window.setTimeout(() => {
      const available = listProfiles(JOURNEY_STORAGE_KEY);
      setProfiles(available);
      if (!state.profile) {
        try {
          loadJourneyState(true);
          setGuestAvailable(available.some(item => item.guest && item.id === profileId()));
        } catch (cause) {
          setInfo(cause instanceof SyntaxError
            ? "当前档案已损坏。可以新建独立档案，原始数据会保留。"
            : "无法读取本机档案，请检查浏览器存储权限。");
        }
        return;
      }
      setNickname(state.profile.nickname);
      setAvatar(avatars[state.profile.avatar] ? state.profile.avatar : 0);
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
    const profile = { nickname: nickname.trim(), avatar };
    try {
      if (!returning && listProfiles(JOURNEY_STORAGE_KEY).some(item => item.nickname === profile.nickname)) {
        setError("这个昵称已有档案。请选回原档案，或换一个昵称。");
        return;
      }
      if (!returning && transfer) {
        const current = loadJourneyState(true);
        if (current.profile) throw new Error("当前档案已变化");
        nameGuest(JOURNEY_STORAGE_KEY, { ...current, profile });
      } else if (!returning) {
        createProfile(JOURNEY_STORAGE_KEY, { ...createDefaultJourneyState(), profile });
      } else if (loadJourneyState(true).profile?.nickname !== profile.nickname) {
        setError("当前档案已变化，请刷新后重新选择。");
        return;
      }
      setEntering(true);
      setEmotion("celebrate");
      window.location.assign("/camp");
    } catch {
      setError(returning ? "无法读取档案，请切换或新建档案。" : "保存失败，请检查本机存储空间和权限。");
    }
  }

  function resume(id: string) {
    try {
      selectProfile(id);
      window.location.assign("/camp");
    } catch {
      setError("切换失败，请检查浏览器存储权限后重试。");
    }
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
              <div><h1>{greeting}</h1></div>
              <b className="pass-number">本机档案</b>
            </div>

            {returning ? (
              <div className="returning-profile">
                <div className="profile-avatar">{avatars[avatar]?.icon ?? avatars[0].icon}</div>
                <div><small>探险者档案</small><b>{nickname}</b><p>继续这份学习记录</p></div>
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
                    <span>{avatars[avatar]?.icon ?? avatars[0].icon}</span>
                    <input value={nickname} maxLength={10} placeholder="例如：星光小创客" onFocus={() => setEmotion("thinking")} onBlur={() => !error && setEmotion("welcome")} onChange={(event) => { setNickname(event.target.value); setError(""); setInfo(""); setEmotion("thinking"); }} aria-describedby="nickname-help" />
                    <small>{nickname.length}/10</small>
                  </div>
                  <small id="nickname-help">不用真实姓名，也可以很特别</small>
                </label>
              </>
            )}

            {!returning && guestAvailable && (
              <label className="guest-transfer">
                <input type="checkbox" checked={transfer} onChange={event => setTransfer(event.target.checked)} />
                把当前访客的作品和进度转入这个昵称。留空可保留访客记录，另建空档案。
              </label>
            )}
            {!returning && profiles.length > 0 && (
              <div className="student-list" aria-label="选择已有档案">
                {profiles.map(item => (
                  <button key={item.id} type="button" onClick={() => resume(item.id)}>
                    {avatars[item.avatar]?.icon} {item.nickname}
                  </button>
                ))}
              </div>
            )}

            <div className={`form-message ${error ? "error" : ""}`} role="status">
              {error || info || (returning ? "准备好继续上次的冒险了吗？" : "共用设备上的人可以打开本机档案，请用昵称")}
            </div>

            <button className="enter-adventure" type="submit" disabled={entering || !ready}>
              <span>{entering ? "正在开启入口…" : returning ? "继续我的冒险" : "领取通行证，进入冒险"}</span><b>➜</b>
            </button>
            {entering && <div className="passport-stamp">验证通过<span>GO!</span></div>}


          </form>

          <div className="station-links">
            <a href="/settings#privacy">家长说明</a><i />
            <button type="button" onClick={() => { setInfo("选择头像和昵称来新建档案，或点击已有昵称继续。"); setEmotion("thinking"); }}>需要帮助？</button>
          </div>
        </div>
      </section>
    </main>
  );
}
