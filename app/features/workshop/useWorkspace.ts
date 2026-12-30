import { useEffect, useState, type RefObject } from "react";
import type { Course } from "../../data/courses";
import { scopedKey } from "../journey/scope";
import { downloadProject } from "../creative/projects";
import { injectWorkspace } from "./inject";
import { makeStarter, NIGHTLIGHT_COURSE, resolveCourse } from "./blocks";
import { compileProgram, signature } from "./compiler";
import type { Program } from "./types";
import type { useSimulation } from "./useSimulation";

export function useWorkspace(
  host: RefObject<HTMLDivElement | null>,
  simulation: ReturnType<typeof useSimulation>,
  storageKey: string,
  challenge: boolean,
  onProgram: (valid: boolean, signature: string | null, edit?: string) => void,
  course: Course = NIGHTLIGHT_COURSE,
) {
  const activeCourse = resolveCourse(course);
  const { workspace, attach, reset, setProgram } = simulation;
  const [error, setError] = useState("");
  const [errorId, setErrorId] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState("正在准备工坊…");
  const [level, setLevel] = useState(0);

  useEffect(() => {
    let alive = true;
    let dispose: (() => void) | undefined;
    async function setup() {
      const Blockly = await import("blockly");
      if (!alive || !host.current) return;
      const ws = injectWorkspace(Blockly, host.current, activeCourse);
      attach(ws);
      let baseline: string | null = null;
      let blocked = false;
      let lastSaved = "";
      let lastProgram: string | undefined;
      let previous: Program | null = null;
      let invalidDraft = false;
      try {
        baseline = window.localStorage.getItem(scopedKey(storageKey));
        if (baseline !== null) {
          const data = JSON.parse(baseline);
          const draft = data.workspace ?? data;
          if (!Array.isArray(draft?.blocks?.blocks)) {
            throw new Error("草稿格式错误");
          }
          Blockly.serialization.workspaces.load(draft, ws);
        } else makeStarter(ws, challenge, activeCourse);
      } catch {
        invalidDraft = baseline !== null;
        ws.clear();
        makeStarter(ws, challenge, activeCourse);
      }

      function conflict(message: string) {
        if (blocked) return;
        blocked = true;
        reset();
        setProgram(null);
        setSaveStatus(message);
        const discard = invalidDraft ? () => {
          if (!window.confirm("确定删除无法读取的草稿并从头开始？")) return;
          try {
            const key = scopedKey(storageKey);
            if (localStorage.getItem(key) === baseline) localStorage.removeItem(key);
            window.location.reload();
          } catch {
            setSaveStatus("清除失败，请检查本机存储权限。");
          }
        } : undefined;
        const backup = () => {
          if (invalidDraft && baseline !== null) {
            const link = document.createElement("a");
            link.href = URL.createObjectURL(new Blob([baseline], { type: "application/json" }));
            link.download = activeCourse.title + "-原始草稿.json";
            link.click();
            window.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
            return;
          }
          const now = new Date().toISOString();
          downloadProject({
            id: crypto.randomUUID(), revision: 1, courseId: activeCourse.id,
            title: activeCourse.title + "草稿", description: "", edited: true,
            createdAt: now, updatedAt: now, workspace: Blockly.serialization.workspaces.save(ws),
          });
        };
        window.dispatchEvent(new CustomEvent("iceblock-draft-conflict", { detail: { message, backup, discard } }));
      }

      function save() {
        if (blocked) return false;
        try {
          const key = scopedKey(storageKey);
          if (window.localStorage.getItem(key) !== baseline) {
            conflict("另一页已更改草稿。请备份当前画布，再载入新版。");
            return false;
          }
          if (invalidDraft) {
            conflict("无法读取原草稿，已停止自动保存。");
            return false;
          }
          const workspace = Blockly.serialization.workspaces.save(ws);
          // Blockly omits the blocks entry when the learner clears the canvas.
          workspace.blocks ??= { languageVersion: 0, blocks: [] };
          const data = JSON.stringify({
            workspace,
            signature: signature(compileProgram(ws, activeCourse).program),
          });
          if (lastSaved !== data) {
            window.localStorage.setItem(key, data);
            baseline = lastSaved = data;
            setSaveStatus("已自动保存");
          }
          return true;
        } catch {
          conflict("保存失败。请先备份，再检查浏览器权限与空间。");
          return false;
        }
      }
      function checkDraft(event: StorageEvent) {
        if (event.key === null || event.key.endsWith(storageKey)) save();
      }
      function sync() {
        if (!save()) return;
        const result = compileProgram(ws, activeCourse);
        const identity = JSON.stringify(result.program);
        if (identity !== lastProgram) {
          reset();
          setLevel(0);
          setProgram(result.program);
          lastProgram = identity;
          const changes = [];
          if (!challenge && previous && result.program) {
            if (previous.threshold !== result.program.threshold) {
              changes.push(activeCourse.input + "阈值 " + previous.threshold + " → " + result.program.threshold + " " + activeCourse.unit);
            }
            if (previous.operator !== result.program.operator) changes.push("调整比较方向");
            if (previous.thenAction !== result.program.thenAction) changes.push("交换两个分支的动作");
            if (previous.waitSeconds !== result.program.waitSeconds) changes.push("等待改为 " + result.program.waitSeconds + " 秒");
            if (previous.brightness !== result.program.brightness) changes.push("亮度改为 " + result.program.brightness + "%");
          }
          if (result.program) previous = result.program;
          onProgram(Boolean(result.program), signature(result.program), changes.join("，"));
        }
        setError(result.errors[0] ?? "");
        setErrorId(result.errorBlockId ?? null);
      }
      sync();
      ws.addChangeListener((event) => {
        if (alive && !event.isUiEvent) sync();
      });
      const resize = () => Blockly.svgResize(ws);
      const observer = new ResizeObserver(resize);
      observer.observe(host.current);
      window.addEventListener("storage", checkDraft);
      window.addEventListener("pagehide", save);
      document.addEventListener("visibilitychange", save);
      const frame = requestAnimationFrame(resize);
      dispose = () => {
        cancelAnimationFrame(frame);
        observer.disconnect();
        window.removeEventListener("storage", checkDraft);
        window.removeEventListener("pagehide", save);
        document.removeEventListener("visibilitychange", save);
        save();
        ws.dispose();
        attach(null);
      };
    }
    setup().catch(() => {
      if (alive) setError("工坊加载失败，请刷新后重试。");
    });
    return () => {
      alive = false;
      dispose?.();
    };
  }, [host, attach, reset, setProgram, onProgram, challenge, storageKey, activeCourse]);

  function restore() {
    const ws = workspace.current;
    if (!ws || !window.confirm("重新开始会替换当前画布上的积木，确定继续吗？")) return;
    reset();
    ws.clear();
    makeStarter(ws, challenge, activeCourse);
  }

  return { error, errorId, saveStatus, level, setLevel, restore };
}
