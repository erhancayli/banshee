import { getJSON, setJSON } from './storage';

export const ENGINEER_MODE_KEY = 'banshee:engineerMode';

export function getEngineerMode(): boolean {
  return getJSON<unknown>(ENGINEER_MODE_KEY, false) === true;
}

/** Returns false if the setting could not be saved. */
export function setEngineerMode(value: boolean): boolean {
  return setJSON(ENGINEER_MODE_KEY, value);
}
