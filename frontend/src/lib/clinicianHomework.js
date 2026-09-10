import { getSetting, setSetting } from "./db";

const KEY = "clinicianHomework";

/**
 * clinicianHomework used to be a single plain string (whatever free text
 * existed before this batch). Reading it now always returns the new
 * { sounds, words, note } shape - a legacy string value is migrated into
 * `note` on read, so nothing already saved is lost, and every consumer
 * (Home's teaser card, ClinicianAssignPanel) can rely on one shape.
 */
export async function getHomework() {
  const raw = await getSetting(KEY, null);
  if (!raw) return { sounds: [], words: [], note: "" };
  if (typeof raw === "string") return { sounds: [], words: [], note: raw };
  return {
    sounds: Array.isArray(raw.sounds) ? raw.sounds : [],
    words: Array.isArray(raw.words) ? raw.words : [],
    note: typeof raw.note === "string" ? raw.note : "",
  };
}

export async function setHomework(homework) {
  await setSetting(KEY, homework);
}

export function hasHomework(h) {
  return Boolean(h && (h.sounds?.length || h.words?.length || h.note));
}
