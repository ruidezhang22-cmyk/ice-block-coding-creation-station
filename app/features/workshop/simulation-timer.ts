export type TimerHandle = number;
export const RUN_SPEEDS = [0.5, 1, 2] as const;
export type RunSpeed = (typeof RUN_SPEEDS)[number];

export type RunTimerOptions = {
  setTimeout: (callback: () => void, ms: number) => TimerHandle;
  clearTimeout: (handle: TimerHandle) => void;
  now: () => number;
};

export type RunTimer = {
  schedule: (delayMs: number, callback: () => void) => void;
  pause: () => void;
  resume: () => boolean;
  cancel: () => void;
  remaining: () => number;
  setSpeed: (speed: RunSpeed) => void;
  speed: () => RunSpeed;
};

function browserOptions(): RunTimerOptions {
  return {
    setTimeout: (callback, ms) => window.setTimeout(callback, ms),
    clearTimeout: (handle) => window.clearTimeout(handle),
    now: () => performance.now(),
  };
}

/**
 * A single countdown that remembers how much program time is left when paused.
 * Resuming waits only for the remaining time, and speed changes rescale the
 * pending real wait without restarting or skipping the step.
 */
export function createRunTimer(options: RunTimerOptions = browserOptions()): RunTimer {
  let handle: TimerHandle | null = null;
  let dueAt = 0;
  let remainingMs = 0;
  let pending: (() => void) | null = null;
  let rate: RunSpeed = 1;

  function clearHandle() {
    if (handle !== null) {
      options.clearTimeout(handle);
      handle = null;
    }
  }

  function arm(callback: () => void, logicalDelay: number) {
    pending = callback;
    remainingMs = Math.max(0, logicalDelay);
    dueAt = options.now() + remainingMs / rate;
    handle = options.setTimeout(() => {
      handle = null;
      remainingMs = 0;
      pending = null;
      callback();
    }, remainingMs / rate);
  }

  function schedule(delayMs: number, callback: () => void) {
    clearHandle();
    arm(callback, delayMs);
  }

  function pause() {
    if (handle === null) return;
    remainingMs = Math.max(0, (dueAt - options.now()) * rate);
    clearHandle();
  }

  function resume() {
    if (handle !== null || !pending) return false;
    arm(pending, remainingMs);
    return true;
  }

  function cancel() {
    clearHandle();
    pending = null;
    remainingMs = 0;
  }

  function remaining() {
    if (handle === null) return remainingMs;
    return Math.max(0, (dueAt - options.now()) * rate);
  }

  function setSpeed(speed: RunSpeed) {
    if (!Number.isFinite(speed) || speed <= 0 || speed === rate) return;
    if (handle !== null) {
      const left = Math.max(0, (dueAt - options.now()) * rate);
      clearHandle();
      rate = speed;
      arm(pending!, left);
      return;
    }
    rate = speed;
  }

  function currentSpeed() {
    return rate;
  }

  return { schedule, pause, resume, cancel, remaining, setSpeed, speed: currentSpeed };
}
