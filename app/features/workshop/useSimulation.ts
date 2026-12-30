import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Course } from "../../data/courses";
import { NIGHTLIGHT_COURSE, profileForCourse, resolveCourse } from "./blocks";
import { signature } from "./compiler";
import { advanceRuntimeSnapshot, buildRuntimeSteps, evaluateScenario, findCounterexample, initialRuntimeSnapshot } from "./runtime";
import { createRunTimer, type RunSpeed } from "./simulation-timer";
import { explainPrediction } from "./tutor";
import type { BlocklyWorkspace, Program, RuntimeSnapshot } from "./types";

type Prediction = "on" | "off" | "unsure";
type Mode = "step" | "run";

export function useSimulation(record: (scenario: "near" | "far", signature: string) => void, course: Course = NIGHTLIGHT_COURSE) {
  const activeCourse = resolveCourse(course);
  const profile = profileForCourse(activeCourse);
  const initialSnapshot = useMemo<RuntimeSnapshot>(() => initialRuntimeSnapshot(activeCourse), [activeCourse]);
  const workspace = useRef<BlocklyWorkspace | null>(null);
  const attach = useCallback((ws: BlocklyWorkspace | null) => { workspace.current = ws; }, []);
  const timer = useMemo(() => createRunTimer(), []);
  const history = useRef<RuntimeSnapshot[]>([]);
  const current = useRef(initialSnapshot);
  const [snapshot, setSnapshot] = useState(initialSnapshot);
  const liveInput = useRef(activeCourse.initial);
  const [distance, setDistance] = useState(activeCourse.initial);
  const [running, setRunning] = useState(false);
  const [pending, setPending] = useState<Mode | null>(null);
  const [program, setProgram] = useState<Program | null>(null);
  const [speed, setSpeedState] = useState<RunSpeed>(1);
  const [countdownMs, setCountdownMs] = useState<number | null>(null);
  const prediction = useRef<{ value: number; answer: Prediction } | null>(null);
  const mismatch = useMemo(() => program && findCounterexample(program, activeCourse), [program, activeCourse]);

  const cancelRun = useCallback(() => {
    timer.cancel();
    setRunning(false);
  }, [timer]);

  const stop = useCallback(() => {
    timer.pause();
    setRunning(false);
    if (current.current.waitMs !== null) setCountdownMs(timer.remaining());
  }, [timer]);

  useEffect(() => () => {
    timer.cancel();
  }, [timer]);

  const waiting = snapshot.waitMs !== null;
  useEffect(() => {
    if (!waiting || !running) return;
    const sync = () => setCountdownMs(timer.remaining());
    sync();
    const handle = window.setInterval(sync, 100);
    return () => window.clearInterval(handle);
  }, [waiting, running, timer]);

  const changeSpeed = useCallback((next: RunSpeed) => {
    timer.setSpeed(next);
    setSpeedState(next);
    if (current.current.waitMs !== null) setCountdownMs(timer.remaining());
  }, [timer]);

  const show = useCallback((next: RuntimeSnapshot) => {
    current.current = next;
    setSnapshot(next);
    workspace.current?.highlightBlock(next.activeId);
  }, []);

  const reset = useCallback(() => {
    cancelRun();
    history.current = [];
    prediction.current = null;
    setPending(null);
    setCountdownMs(null);
    show(initialSnapshot);
  }, [initialSnapshot, show, cancelRun]);

  function advance(mode: Mode) {
    if (!program) return;
    const previous = current.current;
    // Read once per comparison. Slider movement never changes a branch in flight.
    const input = previous.sampledInput ?? liveInput.current;
    const steps = buildRuntimeSteps(program, input, activeCourse);
    const index = previous.step >= steps.length ? 1 : previous.step;
    const step = steps[index];
    const measuring = step.blockId === program.compare;
    let feedback = measuring ? "" : previous.feedback;
    if (step.action) {
      const result = evaluateScenario(input, step.action, activeCourse);
      const guess = prediction.current;
      const answer = guess?.value === input ? guess.answer : null;
      const explanation = explainPrediction(program, input, answer, step.action, activeCourse);
      if (mismatch === null) {
        feedback = explanation + `${profile.checkLabel}检查通过！`;
        record(result.scenario, signature(program)!);
      } else {
        const tip = result.passed ? `再试试 ${mismatch} ${profile.unit}，程序还没通过全部检查。` : "可以向小冰求助。";
        feedback = explanation + tip;
      }
    }

    history.current.push(previous);
    if (history.current.length > 120) history.current.shift();
    show({ ...advanceRuntimeSnapshot(previous, step, index + 1, input), feedback });
    setCountdownMs(step.phase === "wait" ? step.delayMs ?? 0 : null);

    timer.schedule(step.delayMs ?? 520, () => advance("run"));
    if (mode === "step") timer.pause();
  }

  function start(mode: Mode, answer?: Prediction) {
    if (!program) {
      cancelRun();
      return;
    }
    if (mode === "run" && !answer && timer.resume()) {
      setRunning(true);
      return;
    }
    cancelRun();
    if (answer) {
      prediction.current = { value: liveInput.current, answer };
      setPending(null);
    }
    if (!prediction.current) {
      setPending(mode);
      return;
    }
    setRunning(mode === "run");
    advance(mode);
  }

  function back() {
    cancelRun();
    const previous = history.current.pop();
    if (!previous) return;
    if (previous.step === 0) return reset();
    show(previous);
    if (previous.waitMs !== null) {
      timer.schedule(previous.waitMs, () => advance("run"));
      timer.pause();
      setCountdownMs(previous.waitMs);
    } else {
      setCountdownMs(null);
    }
  }

  function move(value: number) {
    liveInput.current = value;
    setDistance(value);
  }

  function selectScenario(value: number) {
    reset();
    move(value);
  }

  return { workspace, attach, program, setProgram, snapshot, distance, move, selectScenario, running, pending,
    setPending, feedback: snapshot.feedback, start, back, stop, reset, speed, setSpeed: changeSpeed, countdownMs };
}
