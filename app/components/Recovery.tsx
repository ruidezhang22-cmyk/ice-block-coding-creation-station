"use client";

import { Component, type ReactNode } from "react";

function record(kind: "render" | "script" | "promise") {
  // Keep only the last fault category and time, never names or program data.
  try {
    sessionStorage.setItem("iceblock:last-fault", JSON.stringify({ kind, at: Date.now() }));
  } catch {
    // Recovery controls also work when storage is disabled.
  }
}

export default class Recovery extends Component<{ children: ReactNode }> {
  state = { failed: false, offline: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    record("render");
  }

  updateNetwork = () => this.setState({ offline: !navigator.onLine });
  scriptError = () => record("script");
  rejected = () => record("promise");

  componentDidMount() {
    this.updateNetwork();
    window.addEventListener("offline", this.updateNetwork);
    window.addEventListener("online", this.updateNetwork);
    window.addEventListener("error", this.scriptError);
    window.addEventListener("unhandledrejection", this.rejected);
  }

  componentWillUnmount() {
    window.removeEventListener("offline", this.updateNetwork);
    window.removeEventListener("online", this.updateNetwork);
    window.removeEventListener("error", this.scriptError);
    window.removeEventListener("unhandledrejection", this.rejected);
  }

  render() {
    if (this.state.failed) {
      return <main className="recovery-panel">
        <h1>页面遇到问题</h1>
        <p>可以重新载入，或回到营地查看本机保存的进度。</p>
        <button className="chunky-button" onClick={() => location.reload()}>重新载入</button>
        <a href="/camp">返回营地</a>
      </main>;
    }
    return <>
      {this.state.offline && <div className="network-alert" role="status">网络已断开，切换页面前请确认画布已保存并等待网络恢复。</div>}
      {this.props.children}
    </>;
  }
}
