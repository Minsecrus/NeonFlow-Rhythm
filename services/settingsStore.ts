import { DEFAULT_SETTINGS, GameSettings } from '../types';

const STORAGE_KEY = 'neonflow.settings';

export const loadSettings = (): GameSettings => {
  try {
    return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') };
  } catch {
    return DEFAULT_SETTINGS; // Storage blocked or corrupted
  }
};

export const saveSettings = (settings: GameSettings) => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Storage blocked or full: the settings still apply to this session
  }
};
