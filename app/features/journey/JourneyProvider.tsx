"use client";

import { createContext, ReactNode, useCallback, useEffect, useMemo, useState } from "react";
import { Modal } from "../../components/Modal";
import { ACTIVE_PROFILE, scopeChanged, selectProfile, scopedKey } from "./scope";
import { GROWTH_STORAGE_KEY } from "../creative/growth";
import { journeyKeys, journeyStorageAction, loadJourneyState, saveJourneyState, verifiedDraft } from "./journey-storage";
import { activateCourse, completeNightlightJourney, confirmNightlightProblem, createDefaultJourneyState, discoverNightlightClue, enterCourseWorkshop, HardwareGuideStatus, JourneyPreferences, JourneyState, recordNightlightTest, setCourseLessonStep, updateHardwareGuide, updateProgramValidity } from "./journey-state";
import type { CourseId } from "./journey-state";

export type JourneyContextValue = {
  state: JourneyState;
  ready: boolean;
  startNightlight: (id?: CourseId) => void;
  discoverClue: (clue: string, id?: CourseId) => void;
  confirmProblem: (id?: CourseId) => void;
  setLessonStep: (step: number, id?: CourseId) => void;
  enterWorkshop: (id?: CourseId) => void;
  setProgramValid: (valid: boolean, signature?: string | null, id?: CourseId, edit?: string) => void;
  recordTest: (mode: "near" | "far", id?: CourseId, signature?: string | null) => void;
  completeNightlight: (reflection: string, id?: CourseId) => Promise<boolean>;
  setHardwareGuide: (status: HardwareGuideStatus, step?: number, id?: CourseId) => boolean;
  setPreference: <Key extends keyof JourneyPreferences>(key: Key, value: JourneyPreferences[Key]) => boolean;
  savePractice: (id: CourseId, index: number, signature: string | null) => void;
  resetJourney: () => boolean;
};

export const JourneyContext = createContext<JourneyContextValue | null>(null);

export default function JourneyProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState(createDefaultJourneyState);
  const [ready, setReady] = useState(false);

  const [conflict, setConflict] = useState<{ message: string; backup: () => void; discard?: () => void } | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  // Read the latest snapshot for each change so a tab running another course
  // cannot replace the progress saved by this tab between React renders.
  const update = useCallback((change: (current: JourneyState) => JourneyState) => {
    try {
      const current = loadJourneyState(true);
      const next = change(current);
      if (current !== next && !saveJourneyState(next)) {
        setSaveFailed(true);
        return false;
      }
      setState(next);
      setSaveFailed(false);
      return true;
    } catch {
      setSaveFailed(true);
      return false;
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setState(loadJourneyState());
      setReady(true);
    }, 0);
    function syncFromStorage() {
      // Reload only; never write back, so tabs cannot echo each other in a loop.
      try {
        setState(loadJourneyState());
        setSaveFailed(false);
      } catch {
        setSaveFailed(true);
      }
    }
    function checkScope(event: StorageEvent | PageTransitionEvent) {
      if ("key" in event) {
        const action = journeyStorageAction(event.key);
        if (action === "ignore") return;
        if (scopeChanged()) {
          window.location.replace("/login");
          return;
        }
        if (action === "sync" || event.key === null) syncFromStorage();
        return;
      }
      if (scopeChanged()) {
        window.location.replace("/login");
        return;
      }
      syncFromStorage();
    }
    function showConflict(event: Event) {
      setDismissed(false);
      setConflict((event as CustomEvent).detail);
    }
    window.addEventListener("iceblock-draft-conflict", showConflict);
    window.addEventListener("storage", checkScope);
    window.addEventListener("pageshow", checkScope);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("iceblock-draft-conflict", showConflict);
      window.removeEventListener("storage", checkScope);
      window.removeEventListener("pageshow", checkScope);
    };
  }, []);



  useEffect(() => {
    if (!ready) return;
    document.documentElement.dataset.motion = state.preferences.motionEnabled ? "full" : "reduced";
  }, [ready, state.preferences.motionEnabled]);

  const startNightlight = useCallback((id: CourseId = "nightlight") => update((current) => activateCourse(current, id)), [update]);
  const discoverClue = useCallback((clue: string, id: CourseId = "nightlight") => update((current) => discoverNightlightClue(current, clue, id)), [update]);
  const confirmProblem = useCallback((id: CourseId = "nightlight") => update((current) => confirmNightlightProblem(current, id)), [update]);
  const setLessonStep = useCallback((step: number, id: CourseId = "nightlight") => update((current) => setCourseLessonStep(current, step, id)), [update]);
  const enterWorkshop = useCallback((id: CourseId = "nightlight") => update((current) => enterCourseWorkshop(current, id)), [update]);
  const setProgramValid = useCallback((valid: boolean, signature: string | null = null, id: CourseId = "nightlight", edit?: string) => {
    update(current => {
      const next = updateProgramValidity(current, valid, signature, id);
      if (!edit || next === current) return next;
      const recentEdits = [...next[id].recentEdits, edit].slice(-5);
      return { ...next, [id]: { ...next[id], recentEdits } };
    });
  }, [update]);
  const recordTest = useCallback((mode: "near" | "far", id: CourseId = "nightlight", signature?: string | null) => {
    update(current => {
      if (signature !== undefined && (!signature || current[id].programSignature !== signature)) return current;
      return recordNightlightTest(current, mode, id);
    });
  }, [update]);
  const completeNightlight = useCallback(async (reflection: string, id: CourseId = "nightlight") => {
    try {
      const { inspectProgram } = await import("../workshop/verify-program");
      const verified = verifiedDraft(state[id].programSignature, id);
      if (!verified) return false;
      const result = inspectProgram(id, verified.snapshot.workspace);
      if (!result.correct || result.signature !== verified.snapshot.signature) return false;
      return update(current => completeNightlightJourney(current, reflection, undefined, id, verified.snapshot));
    } catch {
      return false;
    }
  }, [state, update]);
  const savePractice = useCallback((id: CourseId, index: number, signature: string | null) => {
    update(current => {
      const progress = current[id];
      if (index !== progress.practiceResults.length) return current;
      if (index === 3) return { ...current, [id]: { ...progress, practiceResults: [] } };
      if (!signature || signature !== progress.programSignature) return current;
      const practiceResults = [...progress.practiceResults, { passedAt: new Date().toISOString(), signature }];
      return { ...current, [id]: { ...progress, practiceResults } };
    });
  }, [update]);
  const setHardwareGuide = useCallback((status: HardwareGuideStatus, step?: number, id: CourseId = "nightlight") => update((current) => updateHardwareGuide(current, status, step, id)), [update]);
  const setPreference = useCallback(<Key extends keyof JourneyPreferences,>(key: Key, value: JourneyPreferences[Key]) => update((current) => ({ ...current, preferences: { ...current.preferences, [key]: value } })), [update]);
  const resetJourney = useCallback(() => {
    try {
      const prefix = scopedKey("iceblock:creative:v1:");
      const keys = Object.keys(localStorage).filter(key => key.startsWith(prefix));
      keys.push(scopedKey(GROWTH_STORAGE_KEY), ...journeyKeys().map(scopedKey));
      const backup = keys.map(key => [key, localStorage.getItem(key)] as const);
      const previous = localStorage.getItem(ACTIVE_PROFILE);
      selectProfile("guest-" + crypto.randomUUID());
      try {
        for (const key of keys) localStorage.removeItem(key);
      } catch (error) {
        if (previous === null) localStorage.removeItem(ACTIVE_PROFILE);
        else localStorage.setItem(ACTIVE_PROFILE, previous);
        for (const [key, value] of backup) {
          if (value !== null && localStorage.getItem(key) === null) localStorage.setItem(key, value);
        }
        throw error;
      }
      return true;
    } catch {
      setSaveFailed(true);
      return false;
    }
  }, []);

  const value = useMemo(() => ({ state, ready, startNightlight, discoverClue, confirmProblem, setLessonStep, enterWorkshop, setProgramValid, recordTest, completeNightlight, setHardwareGuide, setPreference, savePractice, resetJourney }), [state, ready, startNightlight, discoverClue, confirmProblem, setLessonStep, enterWorkshop, setProgramValid, recordTest, completeNightlight, setHardwareGuide, setPreference, savePractice, resetJourney]);
  return <JourneyContext.Provider value={value}>
    {saveFailed && <div className="save-alert" role="alert">无法保存到本机。请检查浏览器权限和可用空间，离开前请备份作品。</div>}
    {children}
    {conflict && dismissed && <button type="button" className="save-alert" onClick={() => setDismissed(false)}>画布暂停保存 · 备份与恢复</button>}
    {conflict && !dismissed && <Modal label="画布暂停保存" close={() => setDismissed(true)}>
      <div className="skip-dialog">
        <h2>画布暂停保存</h2><p>{conflict.message}</p>
        <div>
          <button type="button" onClick={() => {
            try {
              conflict.backup();
            } catch (error) {
              setConflict({ ...conflict, message: error instanceof Error ? error.message : "导出失败，请重试。" });
            }
          }}>{conflict.discard ? "备份原始草稿" : "导出当前画布"}</button>
          {conflict.discard && <button type="button" onClick={conflict.discard}>清除损坏草稿</button>}
          <button type="button" className="confirm-skip" onClick={() => window.location.reload()}>重新载入</button>
        </div>
      </div>
    </Modal>}
  </JourneyContext.Provider>;
}
