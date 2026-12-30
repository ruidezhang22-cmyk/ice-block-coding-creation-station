import assert from "node:assert/strict";
import test from "node:test";
import { createRunTimer } from "../app/features/workshop/simulation-timer.ts";

function createClock() {
  let now = 0;
  let nextId = 1;
  const timers = new Map();
  return {
    options: {
      now: () => now,
      setTimeout: (callback, ms) => {
        const id = nextId++;
        timers.set(id, { at: now + Math.max(0, ms), callback });
        return id;
      },
      clearTimeout: (id) => {
        timers.delete(id);
      },
    },
    advance(ms) {
      const target = now + ms;
      for (;;) {
        let next = null;
        for (const [id, timer] of timers) {
          if (timer.at > target) continue;
          if (!next || timer.at < next.timer.at || (timer.at === next.timer.at && id < next.id)) {
            next = { id, timer };
          }
        }
        if (!next) break;
        timers.delete(next.id);
        now = next.timer.at;
        next.timer.callback();
      }
      now = target;
    },
    pending: () => timers.size,
  };
}

test("pause keeps the remaining wait and resume only waits the remainder", () => {
  const clock = createClock();
  const timer = createRunTimer(clock.options);
  let fired = 0;
  timer.schedule(1000, () => {
    fired += 1;
  });

  clock.advance(400);
  assert.equal(timer.remaining(), 600);
  timer.pause();
  assert.equal(timer.remaining(), 600);
  assert.equal(clock.pending(), 0);

  clock.advance(5000);
  assert.equal(fired, 0);
  assert.equal(timer.remaining(), 600);

  assert.equal(timer.resume(), true);
  clock.advance(599);
  assert.equal(fired, 0);
  assert.equal(timer.remaining(), 1);
  clock.advance(1);
  assert.equal(fired, 1);
  assert.equal(timer.remaining(), 0);
  assert.equal(timer.resume(), false);
});

test("pausing repeatedly accumulates no lost or extra wait", () => {
  const clock = createClock();
  const timer = createRunTimer(clock.options);
  let fired = 0;
  timer.schedule(1000, () => {
    fired += 1;
  });

  clock.advance(300);
  timer.pause();
  clock.advance(100);
  assert.equal(timer.remaining(), 700);

  assert.equal(timer.resume(), true);
  clock.advance(200);
  timer.pause();
  assert.equal(timer.remaining(), 500);

  clock.advance(2000);
  assert.equal(fired, 0);
  assert.equal(timer.resume(), true);
  clock.advance(499);
  assert.equal(fired, 0);
  clock.advance(1);
  assert.equal(fired, 1);
});

test("cancel drops the pending wait and rescheduling replaces it", () => {
  const clock = createClock();
  const timer = createRunTimer(clock.options);
  const calls = [];

  timer.schedule(500, () => calls.push("first"));
  clock.advance(100);
  timer.schedule(300, () => calls.push("second"));
  clock.advance(299);
  assert.deepEqual(calls, []);
  clock.advance(1);
  assert.deepEqual(calls, ["second"]);

  timer.schedule(500, () => calls.push("cancelled"));
  clock.advance(200);
  timer.cancel();
  assert.equal(timer.remaining(), 0);
  assert.equal(timer.resume(), false);
  clock.advance(1000);
  assert.deepEqual(calls, ["second"]);
  assert.equal(clock.pending(), 0);
});

test("pause and resume on an idle timer are harmless", () => {
  const clock = createClock();
  const timer = createRunTimer(clock.options);
  timer.pause();
  assert.equal(timer.resume(), false);
  assert.equal(timer.remaining(), 0);

  let fired = 0;
  timer.schedule(0, () => {
    fired += 1;
  });
  clock.advance(0);
  assert.equal(fired, 1);
  timer.pause();
  assert.equal(timer.resume(), false);
});

test("speed 2 halves waits and speed 0.5 doubles waits with default speed 1", () => {
  const clock = createClock();
  const timer = createRunTimer(clock.options);
  const calls = [];
  assert.equal(timer.speed(), 1);

  timer.schedule(1000, () => calls.push("default"));
  clock.advance(999);
  assert.deepEqual(calls, []);
  clock.advance(1);
  assert.deepEqual(calls, ["default"]);

  timer.setSpeed(2);
  assert.equal(timer.speed(), 2);
  timer.schedule(1000, () => calls.push("fast"));
  clock.advance(499);
  assert.deepEqual(calls, ["default"]);
  assert.equal(timer.remaining(), 2);
  clock.advance(1);
  assert.deepEqual(calls, ["default", "fast"]);

  timer.setSpeed(0.5);
  assert.equal(timer.speed(), 0.5);
  timer.schedule(1000, () => calls.push("slow"));
  clock.advance(1000);
  assert.deepEqual(calls, ["default", "fast"]);
  assert.equal(timer.remaining(), 500);
  clock.advance(999);
  assert.deepEqual(calls, ["default", "fast"]);
  clock.advance(1);
  assert.deepEqual(calls, ["default", "fast", "slow"]);
});

test("pause and resume keep logical remaining time at every speed", () => {
  const clock = createClock();
  const timer = createRunTimer(clock.options);
  let fired = 0;
  timer.setSpeed(2);
  timer.schedule(1000, () => {
    fired += 1;
  });

  clock.advance(100);
  assert.equal(timer.remaining(), 800);
  timer.pause();
  assert.equal(timer.remaining(), 800);
  clock.advance(5000);
  assert.equal(fired, 0);
  assert.equal(timer.remaining(), 800);

  assert.equal(timer.resume(), true);
  clock.advance(399);
  assert.equal(fired, 0);
  assert.equal(timer.remaining(), 2);
  clock.advance(1);
  assert.equal(fired, 1);
});

test("switching speed while running rescales only the pending real wait", () => {
  const clock = createClock();
  const timer = createRunTimer(clock.options);
  let fired = 0;
  timer.schedule(1000, () => {
    fired += 1;
  });

  clock.advance(200);
  assert.equal(timer.remaining(), 800);
  timer.setSpeed(2);
  assert.equal(timer.remaining(), 800);
  clock.advance(399);
  assert.equal(fired, 0);
  assert.equal(timer.remaining(), 2);
  clock.advance(1);
  assert.equal(fired, 1);

  timer.setSpeed(1);
  let second = 0;
  timer.schedule(1000, () => {
    second += 1;
  });
  clock.advance(300);
  assert.equal(timer.remaining(), 700);
  timer.setSpeed(0.5);
  assert.equal(timer.remaining(), 700);
  clock.advance(1399);
  assert.equal(second, 0);
  assert.equal(timer.remaining(), 0.5);
  clock.advance(1);
  assert.equal(second, 1);
});

test("switching speed while paused applies on resume without losing time", () => {
  const clock = createClock();
  const timer = createRunTimer(clock.options);
  let fired = 0;
  timer.schedule(1000, () => {
    fired += 1;
  });
  clock.advance(200);
  timer.pause();
  assert.equal(timer.remaining(), 800);

  timer.setSpeed(0.5);
  clock.advance(5000);
  assert.equal(fired, 0);
  assert.equal(timer.remaining(), 800);
  assert.equal(timer.resume(), true);
  clock.advance(1599);
  assert.equal(fired, 0);
  clock.advance(1);
  assert.equal(fired, 1);
});

test("step-style pause, cancel and reschedule keep the selected speed", () => {
  const clock = createClock();
  const timer = createRunTimer(clock.options);
  let fired = 0;
  timer.schedule(520, () => {
    fired += 1;
  });
  timer.pause();
  assert.equal(timer.remaining(), 520);

  timer.setSpeed(2);
  assert.equal(timer.resume(), true);
  clock.advance(259);
  assert.equal(fired, 0);
  clock.advance(1);
  assert.equal(fired, 1);

  let second = 0;
  timer.schedule(1000, () => {
    second += 1;
  });
  timer.cancel();
  assert.equal(timer.remaining(), 0);
  timer.schedule(1000, () => {
    second += 1;
  });
  clock.advance(500);
  assert.equal(second, 1);
  assert.equal(timer.speed(), 2);
});
