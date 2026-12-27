export enum ScreenState {
  MENU = 'MENU',
  PLAYING = 'PLAYING',
  RESULTS = 'RESULTS',
  TRACK_SETUP = 'TRACK_SETUP',
  GENERATING = 'GENERATING',
  SETTINGS = 'SETTINGS'
}

export interface Note {
  id: string;
  time: number; // The exact time in the song (seconds) the note should be hit
  column: 0 | 1 | 2 | 3;
  duration?: number; // Duration in seconds. If 0 or undefined, it's a single tap.
  
  // State flags
  hit?: boolean; // Has the head been hit?
  isHolding?: boolean; // Is the user currently holding this note?
  missed?: boolean; // Was the note missed (head miss or early release)?
  finished?: boolean; // Fully completed (for long notes)
}

export interface LevelData {
  title: string;
  difficulty: string;
  bpm: number;
  notes: Note[];
  duration: number;
  firstBeat?: number; // Chart time (seconds) of a beat, keeps the synth backing in phase with the notes
  audio?: AudioBuffer; // Imported song. When set it replaces the synth backing.
}

export interface GameResult {
  score: number;
  perfect: number;
  good: number;
  miss: number;
  maxCombo: number;
  levelTitle: string;
}

export enum Judgment {
  PERFECT = 'PERFECT',
  GOOD = 'GOOD',
  MISS = 'MISS',
  NONE = 'NONE'
}

export type SFXType = 'synth' | 'click' | 'tick' | 'drum';
export type NoteSkinType = 'bar' | 'circle' | 'arrow';
export type VFXIntensity = 'off' | 'low' | 'high';

export interface GameSettings {
  // Calibration
  audioOffset: number; // ms, positive means audio is later than visual

  // Gameplay
  noteSpeed: number; // 1.0 to 10.0 multiplier
  noteSkin: NoteSkinType;
  backgroundDim: number; // 0.0 to 1.0 (opacity of black overlay)
  mirror: boolean;

  // Audio
  masterVolume: number; // 0.0 to 1.0
  musicVolume: number; // 0.0 to 1.0
  sfxVolume: number; // 0.0 to 1.0
  sfxType: SFXType;

  // UI / Feedback
  showJudgment: boolean;
  showCombo: boolean;
  showFastSlow: boolean; // Early/Late indicator
  vfxIntensity: VFXIntensity;

  // Controls
  keyBindings: string[]; // 4 keys
}

export const DEFAULT_SETTINGS: GameSettings = {
  audioOffset: 0,
  noteSpeed: 5.0,
  noteSkin: 'bar',
  backgroundDim: 0.7,
  mirror: false,
  masterVolume: 0.8,
  musicVolume: 1.0,
  sfxVolume: 1.0,
  sfxType: 'synth',
  showJudgment: true,
  showCombo: true,
  showFastSlow: true,
  vfxIntensity: 'high',
  keyBindings: ['d', 'f', 'j', 'k']
};

export const COLUMNS = 4;
export const HIT_WINDOW_PERFECT = 0.050; // 50ms
export const HIT_WINDOW_GOOD = 0.120; // 120ms
export const BASE_APPROACH_RATE = 100; // Base Pixels per second, multiplied by noteSpeed
export const LEAD_IN_TIME = 2.0; // Seconds before music starts
