// Browser-only helpers: call from event handlers or effects, never during render.
const DEVICE_KEY = "cc_device";
const VOTES_KEY = "cc_votes";
const STAND_KEY = "cc_stand";

export function getDeviceId(): string {
  try {
    const existing = localStorage.getItem(DEVICE_KEY);
    if (existing) return existing;
    const id = crypto.randomUUID();
    localStorage.setItem(DEVICE_KEY, id);
    return id;
  } catch {
    return crypto.randomUUID();
  }
}

export function getVotedIds(): string[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(VOTES_KEY) ?? "[]");
    return Array.isArray(raw) ? raw.filter((v): v is string => typeof v === "string") : [];
  } catch {
    return [];
  }
}

export function addVotedId(id: string): void {
  try {
    const ids = new Set(getVotedIds());
    ids.add(id);
    localStorage.setItem(VOTES_KEY, JSON.stringify([...ids]));
  } catch {
    // Storage unavailable: the server still stops double votes.
  }
}

export function getSavedStand(): string | null {
  try {
    return localStorage.getItem(STAND_KEY);
  } catch {
    return null;
  }
}

export function saveStand(stand: string): void {
  try {
    localStorage.setItem(STAND_KEY, stand);
  } catch {
    // ignore
  }
}
