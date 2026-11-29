"use client";

import { createContext, ReactNode, useCallback, useEffect, useMemo, useState } from "react";
import { clearJourneyStorage, loadJourneyState, saveJourneyState } from "./journey-storage";
import { completeNightlightJourney, confirmNightlightProblem, createDefaultJourneyState, discoverNightlightClue, HardwareGuideStatus, JourneyPreferences, JourneyProfile, JourneyStage, JourneyState, NIGHTLIGHT_WORKSPACE_KEY, recordNightlightTest, updateHardwareGuide } from "./journey-state";

export type JourneyContextValue = {
  state: JourneyState;
  ready: boolean;
  setProfile: (profile: JourneyProfile) => void;
  startNightlight: () => void;
  discoverClue: (clue: string) => void;
  confirmProblem: () => void;
  setLessonStep: (step: number) => void;
  enterWorkshop: () => void;
  setProgramValid: (valid: boolean) => void;
  recordTest: (mode: "near" | "far") => void;
  completeNightlight: (reflection: string) => void;
  setHardwareGuide: (status: HardwareGuideStatus, step?: number) => void;
  setPreference: <Key extends keyof JourneyPreferences>(key: Key, value: JourneyPreferences[Key]) => void;
  resetJourney: () => void;
};

export const JourneyContext = createContext<JourneyContextValue | null>(null);

export default function JourneyProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState(createDefaultJourneyState);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setState(loadJourneyState());
      setReady(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (ready) saveJourneyState(state);
  }, [ready, state]);

  useEffect(() => {
    if (!ready) return;
    document.documentElement.dataset.motion = state.preferences.motionEnabled ? "full" : "reduced";
  }, [ready, state.preferences.motionEnabled]);

  const setProfile = useCallback((profile: JourneyProfile) => setState((current) => ({ ...current, profile })), []);
  const startNightlight = useCallback(() => setState((current) => current.nightlight.stage === "not_started" ? { ...current, nightlight: { ...current.nightlight, stage: "learning" } } : current), []);
  const discoverClue = useCallback((clue: string) => setState((current) => discoverNightlightClue(current, clue)), []);
  const confirmProblem = useCallback(() => setState((current) => confirmNightlightProblem(current)), []);
  const setLessonStep = useCallback((step: number) => setState((current) => {
    if (current.nightlight.stage === "completed") return current;
    if (!current.nightlight.problemConfirmed) return current;
    const stage: JourneyStage = step >= 3 ? "building" : "learning";
    return { ...current, nightlight: { ...current.nightlight, stage, lessonStep: Math.max(0, Math.min(5, step)) } };
  }), []);
  const enterWorkshop = useCallback(() => setState((current) => {
    if (current.nightlight.stage === "completed" || !current.nightlight.problemConfirmed) return current;
    return { ...current, nightlight: { ...current.nightlight, stage: "building", lessonStep: Math.max(3, current.nightlight.lessonStep) } };
  }), []);
  const setProgramValid = useCallback((valid: boolean) => setState((current) => {
    if (current.nightlight.stage === "completed" || current.nightlight.programValid === valid) return current;
    return { ...current, nightlight: { ...current.nightlight, stage: "building", programValid: valid, nearTestPassed: valid ? current.nightlight.nearTestPassed : false, farTestPassed: valid ? current.nightlight.farTestPassed : false } };
  }), []);
  const recordTest = useCallback((mode: "near" | "far") => setState((current) => recordNightlightTest(current, mode)), []);
  const completeNightlight = useCallback((reflection: string) => setState((current) => completeNightlightJourney(current, reflection)), []);
  const setHardwareGuide = useCallback((status: HardwareGuideStatus, step?: number) => setState((current) => updateHardwareGuide(current, status, step)), []);
  const setPreference = useCallback(<Key extends keyof JourneyPreferences,>(key: Key, value: JourneyPreferences[Key]) => setState((current) => ({ ...current, preferences: { ...current.preferences, [key]: value } })), []);
  const resetJourney = useCallback(() => {
    clearJourneyStorage();
    window.localStorage.removeItem(NIGHTLIGHT_WORKSPACE_KEY);
    setState(createDefaultJourneyState());
  }, []);

  const value = useMemo(() => ({ state, ready, setProfile, startNightlight, discoverClue, confirmProblem, setLessonStep, enterWorkshop, setProgramValid, recordTest, completeNightlight, setHardwareGuide, setPreference, resetJourney }), [state, ready, setProfile, startNightlight, discoverClue, confirmProblem, setLessonStep, enterWorkshop, setProgramValid, recordTest, completeNightlight, setHardwareGuide, setPreference, resetJourney]);
  return <JourneyContext.Provider value={value}>{children}</JourneyContext.Provider>;
}
