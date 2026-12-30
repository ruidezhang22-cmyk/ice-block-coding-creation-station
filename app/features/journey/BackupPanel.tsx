"use client";

import { useEffect, useState } from "react";
import { exportHealthyBackup, MAX_BACKUP_BYTES, parseBackup, restoreBackup, scanProfileIssues, type ProfileIssue } from "./backup";

function downloadText(filename: string, text: string, type = "application/json") {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([text], { type }));
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

function safeName(key: string) {
  const cleaned = key.replace(/[^a-zA-Z0-9一-龥._-]+/g, "-").replace(/^-+|-+$/g, "");
  return (cleaned.slice(-60) || "raw") + "-" + new Date().toISOString().slice(0, 10);
}

export function BackupPanel() {
  const [backup, setBackup] = useState<ReturnType<typeof parseBackup> | null>(null);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [issues, setIssues] = useState<ProfileIssue[]>([]);
  const [scanError, setScanError] = useState("");
  const [notice, setNotice] = useState("");

  async function refreshIssues() {
    try {
      setIssues(await scanProfileIssues());
      setScanError("");
    } catch (cause) {
      setIssues([]);
      setScanError(cause instanceof Error && !(cause instanceof SyntaxError) ? cause.message : "无法检查本机档案。");
    }
  }

  useEffect(() => {
    const timer = window.setTimeout(refreshIssues, 0);
    return () => window.clearTimeout(timer);
  }, []);

  async function perform(action: () => void | Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (cause) {
      setError(cause instanceof DOMException ? "读写失败，请检查文件权限和浏览器剩余空间。"
        : cause instanceof Error && !(cause instanceof SyntaxError) ? cause.message : "档案数据损坏，请检查文件。");
    } finally {
      setBusy(false);
    }
  }

  async function downloadHealthy() {
    const result = await exportHealthyBackup();
    setIssues(result.issues);
    setScanError("");
    setNotice(result.issues.length
      ? `健康档案备份已生成，跳过了 ${result.issues.length} 项异常数据；原始内容仍保留在本机，可在下方异常列表下载。`
      : "");
    downloadText("冰块编程-学习档案-" + new Date().toISOString().slice(0, 10) + ".json", result.text);
  }

  function downloadIssue(issue: ProfileIssue) {
    downloadText("冰块编程-异常原始数据-" + safeName(issue.key) + ".txt", issue.raw, "text/plain");
  }

  function downloadAllIssues() {
    const payload = JSON.stringify(issues.map(item => ({
      key: item.key, label: item.label, reason: item.reason, raw: item.raw,
    })), null, 2);
    downloadText("冰块编程-全部异常原始数据-" + new Date().toISOString().slice(0, 10) + ".json", payload);
  }

  return <article className="settings-card backup-panel">
    <h2>备份与恢复</h2>
    <p>备份包含当前档案的昵称、偏好、课程进度、草稿、反思、成长记录、作品和版本历史。请妥善保管文件。</p>
    <button type="button" disabled={busy} onClick={() => perform(downloadHealthy)}>下载档案备份</button>
    {scanError && <p role="alert">{scanError}</p>}
    {issues.length > 0 && <div role="status">
      <p>发现 {issues.length} 项异常数据，原始内容未删除，可单独下载：</p>
      <ul>
        {issues.map((issue, index) => <li key={issue.key + ":" + index}>
          <strong>{issue.label}</strong>
          <span>位置：{issue.key}</span>
          <span>原因：{issue.reason}</span>
          <button type="button" disabled={busy} onClick={() => perform(() => downloadIssue(issue))}>下载原始数据</button>
        </li>)}
      </ul>
      {issues.length > 1 && <button type="button" disabled={busy} onClick={() => perform(downloadAllIssues)}>下载全部异常原始数据</button>}
    </div>}
    {notice && <p role="status">{notice}</p>}
    <label>选择要恢复的档案（JSON，最多 16 MB）
      <input type="file" disabled={busy} accept=".json,application/json" onChange={event => {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (!file) return;
        setBackup(null);
        setName("");
        setNotice("");
        void perform(async () => {
          if (file.size > MAX_BACKUP_BYTES) throw new Error("档案超过 16 MB。");
          setBackup(parseBackup(await file.text()));
        });
      }} />
    </label>
    {backup && <>
      <p>「{backup.journey.profile?.nickname ?? "访客"}」有 {backup.projects.length} 件自由作品、{backup.drafts.length} 份草稿。恢复后会切换到新档案，原档案仍可在登录页打开。</p>
      <label>新档案昵称<input value={name} maxLength={10} disabled={busy} onChange={event => setName(event.target.value)} /></label>
      <button type="button" disabled={busy} onClick={() => perform(async () => {
        await restoreBackup(backup, name);
        window.location.replace("/camp");
      })}>恢复到新档案</button>
    </>}
    {error && <p role="alert">{error}</p>}
  </article>;
}
