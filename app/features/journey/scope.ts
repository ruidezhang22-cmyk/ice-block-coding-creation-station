// A document stays bound to the profile it opened. A switch invalidates old writers.
export const ACTIVE_PROFILE = "iceblock:active:v1";
export const GROWTH_STORAGE_KEY = "iceblock:creative:growth:v1";
const root = "iceblock:student:";
let opened: string | null | undefined;

function snapshot() {
  const current = window.localStorage.getItem(ACTIVE_PROFILE);
  if (opened === undefined) opened = current;
  if (current !== opened) throw new Error("档案已切换，请重新打开");
  return current;
}

export function scopeChanged() {
  try {
    snapshot();
    return false;
  } catch {
    return opened !== undefined;
  }
}

export function profileId() {
  return snapshot()?.split("|")[0] ?? "";
}

function prefix(id: string) {
  return id ? root + id + ":" : "";
}

export function scopedKey(key: string) {
  if (typeof window === "undefined" || !window.localStorage?.getItem) return key;
  return prefix(profileId()) + key;
}

export function selectProfile(id: string) {
  snapshot();
  window.localStorage.setItem(ACTIVE_PROFILE, id + "|" + crypto.randomUUID());
}

export function listProfiles(journeyKey: string) {
  const profiles: { id: string; nickname: string; avatar: number; guest?: boolean }[] = [];
  try {
    const storage = window.localStorage;
    const keys = new Set([journeyKey]);
    const guestRecords = new Set<string>();
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (key?.startsWith(root) && key.endsWith(":" + journeyKey)) keys.add(key);
      if (!key) continue;
      const scope = key.startsWith(root) ? key.slice(0, key.indexOf(":", root.length) + 1) : "";
      const hasActivity = key.startsWith(scope + "iceblock:creative:v1:") || key === scope + GROWTH_STORAGE_KEY;
      if (hasActivity && (!scope || scope.startsWith(root + "guest-"))) {
        guestRecords.add(scope + journeyKey);
        keys.add(scope + journeyKey);
      }
    }
    for (const key of keys) {
      try {
        const id = key === journeyKey ? "" : key.slice(root.length, -journeyKey.length - 1);
        const data = JSON.parse(storage.getItem(key) ?? "null");
        const profile = data?.profile ?? (!id && JSON.parse(storage.getItem("iceblock-profile") ?? "null"));
        if (typeof profile?.nickname === "string") {
          profiles.push({ id, nickname: profile.nickname, avatar: profile.avatar });
        } else if ((data?.version === 1 && data.profile === null) || guestRecords.has(key)) {
          const count = profiles.filter(item => item.guest).length + 1;
          profiles.push({ id, nickname: "访客记录 " + count, avatar: 0, guest: true });
        }
      } catch {
        // A damaged entry should not hide the other students.
      }
    }
  } catch {
    return [];
  }
  return profiles;
}

export function nameGuest(journeyKey: string, data: unknown) {
  const id = profileId();
  if (!listProfiles(journeyKey).some(item => item.id === id && item.guest)) {
    throw new Error("访客记录已变化，请刷新后重试。");
  }
  const key = scopedKey(journeyKey);
  const previous = localStorage.getItem(key);
  localStorage.setItem(key, JSON.stringify(data));
  try {
    selectProfile(id);
  } catch (error) {
    if (previous === null) localStorage.removeItem(key);
    else localStorage.setItem(key, previous);
    throw error;
  }
}

export function createProfile(journeyKey: string, data: unknown, records: ReadonlyMap<string, string> = new Map()) {
  const id = crypto.randomUUID();
  const storage = window.localStorage;
  const written: string[] = [];
  snapshot();
  try {
    // Publish the profile in the picker only after all dependent records exist.
    for (const [key, value] of records) {
      storage.setItem(prefix(id) + key, value);
      written.push(prefix(id) + key);
    }
    storage.setItem(prefix(id) + journeyKey, JSON.stringify(data));
    written.push(prefix(id) + journeyKey);
    selectProfile(id);
  } catch (error) {
    for (const key of written.reverse()) storage.removeItem(key);
    throw error;
  }
}
