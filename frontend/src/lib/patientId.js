import { getSetting, setSetting } from "./db";

/**
 * Returns the persisted local patient ID, generating and storing one on
 * first use. Same storage key everywhere it's called, so every screen
 * shares one identity - no account system exists, this is a local device
 * identifier, not a real user account.
 */
export async function getOrCreatePatientId() {
  const existing = await getSetting("localPatientId", null);
  if (existing) return existing;

  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no ambiguous chars
  let id = "";
  for (let i = 0; i < 6; i++) id += chars[Math.floor(Math.random() * chars.length)];
  const generated = `SVR-${id}`;

  await setSetting("localPatientId", generated);
  return generated;
}
