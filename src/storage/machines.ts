import type { Features, MachineProfile } from '../types';
import { getJSON, setJSON } from './storage';

export const MACHINES_KEY = 'banshee:machines';

/** A saved machine. The baseline holds only the small Features object, never audio or spectra. */
export interface StoredMachine {
  profile: MachineProfile;
  baseline?: Features;
}

function isStoredMachine(v: unknown): v is StoredMachine {
  if (typeof v !== 'object' || v === null) return false;
  const p = (v as { profile?: unknown }).profile;
  return typeof p === 'object' && p !== null && typeof (p as { id?: unknown }).id === 'string';
}

export function listMachines(): StoredMachine[] {
  const raw = getJSON<unknown>(MACHINES_KEY, []);
  return Array.isArray(raw) ? raw.filter(isStoredMachine) : [];
}

export function getMachine(id: string): StoredMachine | undefined {
  return listMachines().find((m) => m.profile.id === id);
}

/** Insert or replace the profile; an existing baseline is kept. Returns false if saving failed. */
export function saveMachine(profile: MachineProfile): boolean {
  const all = listMachines();
  const i = all.findIndex((m) => m.profile.id === profile.id);
  if (i >= 0) {
    const entry: StoredMachine = { profile };
    const old = all[i]!.baseline;
    if (old) entry.baseline = old;
    all[i] = entry;
  } else {
    all.push({ profile });
  }
  return setJSON(MACHINES_KEY, all);
}

/** Removes the machine together with its baseline. Returns false if the write failed. */
export function deleteMachine(id: string): boolean {
  const all = listMachines().filter((m) => m.profile.id !== id);
  return setJSON(MACHINES_KEY, all);
}

export function getBaseline(id: string): Features | undefined {
  return getMachine(id)?.baseline;
}

/** Stores only the Features object for an existing machine. Returns false if unknown id or write failed. */
export function saveBaseline(id: string, features: Features): boolean {
  const all = listMachines();
  const i = all.findIndex((m) => m.profile.id === id);
  if (i < 0) return false;
  all[i] = { profile: all[i]!.profile, baseline: features };
  return setJSON(MACHINES_KEY, all);
}

export function clearBaseline(id: string): boolean {
  const all = listMachines();
  const i = all.findIndex((m) => m.profile.id === id);
  if (i < 0) return false;
  all[i] = { profile: all[i]!.profile };
  return setJSON(MACHINES_KEY, all);
}
