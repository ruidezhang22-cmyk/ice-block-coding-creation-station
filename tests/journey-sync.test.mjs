import assert from "node:assert/strict";
import test from "node:test";
import { ACTIVE_PROFILE } from "../app/features/journey/scope.ts";
import { journeyStorageAction } from "../app/features/journey/journey-storage.ts";
import { JOURNEY_STORAGE_KEY } from "../app/features/journey/journey-state.ts";

test("storage events sync the same profile, ignore other keys and invalidate after a profile switch", () => {
  const data = new Map();
  const localStorage = {
    get length() { return data.size; },
    key: index => [...data.keys()][index],
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: key => data.delete(key),
  };
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: localStorage });
  Object.defineProperty(globalThis, "window", { configurable: true, value: { localStorage } });
  localStorage.setItem(ACTIVE_PROFILE, "kid-a|s1");
  const scopedJourney = "iceblock:student:kid-a:" + JOURNEY_STORAGE_KEY;
  assert.equal(journeyStorageAction(scopedJourney), "sync");
  assert.equal(journeyStorageAction(ACTIVE_PROFILE), "scope");
  assert.equal(journeyStorageAction(null), "scope");
  assert.equal(journeyStorageAction("iceblock:student:kid-a:other"), "ignore");
  localStorage.setItem(ACTIVE_PROFILE, "kid-b|s2");
  assert.equal(journeyStorageAction(scopedJourney), "scope");
});
