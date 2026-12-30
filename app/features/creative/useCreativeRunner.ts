import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Course } from "../../data/courses";
import { createRunTimer } from "../workshop/simulation-timer";
import type { BlocklyWorkspace } from "../workshop/types";
import { compileCreative, runCreative, type CreativeStep } from "./engine";

type RunnerOptions = {
  workspace: { current: BlocklyWorkspace | null };
  input: { current: number };
  course: Course;
  initialMessage: string;
  resetMessage: string;
  endMessage: string;
  onError: (error: string) => void;
  onRun?: () => void;
};

/**
 * Shared run control for the creative editor and the read-only showcase.
 * Keeps the last output when a run ends, clears it when a new run starts,
 * and uses one countdown so pause/resume and single-step keep their timing.
 */
export function useCreativeRunner({
  workspace, input, course, initialMessage, resetMessage, endMessage, onError, onRun,
}: RunnerOptions) {
  const timer = useMemo(() => createRunTimer(), []);
  const iterator = useRef<Generator<CreativeStep> | null>(null);
  const [running, setRunning] = useState(false);
  const [output, setOutput] = useState<CreativeStep>();
  const [message, setMessage] = useState(initialMessage);
  const advanceRef = useRef<(continuous: boolean) => void>(() => {});

  const advance = useCallback((continuous: boolean) => {
    const canvas = workspace.current;
    if (!canvas) return;
    timer.cancel();
    if (!iterator.current) {
      const result = compileCreative(canvas, course);
      onError(result.error);
      if (!result.program) {
        canvas.highlightBlock(result.errorId);
        return;
      }
      iterator.current = runCreative(result.program, () => input.current);
      setOutput(undefined);
      onRun?.();
    }
    const step = iterator.current.next();
    if (step.done) {
      iterator.current = null;
      canvas.highlightBlock(null);
      setRunning(false);
      setMessage(endMessage);
      return;
    }
    const current = step.value;
    canvas.highlightBlock(current.blockId);
    setMessage(current.label);
    if (current.action) setOutput(current);
    const delay = current.delayMs ?? 450;
    setRunning(continuous);
    timer.schedule(delay, () => advanceRef.current(true));
    if (!continuous) timer.pause();
  }, [course, endMessage, input, onError, onRun, timer, workspace]);

  useEffect(() => {
    advanceRef.current = advance;
  }, [advance]);

  const toggle = useCallback(() => {
    if (running) {
      timer.pause();
      setRunning(false);
      return;
    }
    if (timer.resume()) {
      setRunning(true);
      return;
    }
    advance(true);
  }, [advance, running, timer]);

  const reset = useCallback(() => {
    timer.cancel();
    iterator.current = null;
    workspace.current?.highlightBlock(null);
    setRunning(false);
    setOutput(undefined);
    setMessage(resetMessage);
  }, [resetMessage, timer, workspace]);

  useEffect(() => () => timer.cancel(), [timer]);

  return { running, output, message, setMessage, advance, toggle, reset };
}
