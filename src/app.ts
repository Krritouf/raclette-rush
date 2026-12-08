// The game's state between frames, and the actions the screens can call. main.ts owns both;
// screens.ts draws from the state and wires its buttons to the actions.

import type { FullscreenWay } from './fullscreen';
import type { Ghost } from './game/ghost';
import type { Completed } from './game/missions';
import type { Run } from './game/run';
import type { SaveData } from './game/save';
import type { Cheese } from './game/types';
import type { Camera, View } from './render/world';
import type { Fx } from './render/fx';
import type { Ui } from './ui';

/** The screens. */
export type Scene = 'title' | 'play' | 'pause' | 'over' | 'shop' | 'missions' | 'settings' | 'levels' | 'homescreen';

/** The end of a run, as the end screen shows it. */
export interface Summary {
  meters: number;
  record: boolean;
  best: number;
  potatoes: number;
  completed: Completed[];
  bank: number;
  /** Why the wheel broke. */
  reason: string;
  /** A cheese the player can now afford, if any. */
  affordable: Cheese | null;
  /** An Adventure level's result; null after a Quick Game. */
  level: LevelSummary | null;
  /** The daily challenge's result; null otherwise. */
  daily: { best: number; record: boolean } | null;
}

/** How an Adventure level went. */
export interface LevelSummary {
  /** The level's index, from 0, and its name. */
  index: number;
  name: string;
  won: boolean;
  /** Each star earned or not: the finish, half the potatoes, no slice lost. */
  stars: [boolean, boolean, boolean];
  /** The level's best stars, this run included. */
  best: number;
  /** How far the wheel got, 0..1. */
  progress: number;
  /** Potatoes laid in the level. */
  total: number;
  /** True when there is a next level (and it is now open). */
  next: boolean;
}

/** A banner at the top of the screen. */
export interface Toast { title: string; sub?: string; life: number; reward?: number }

/** The screen in CSS pixels, plus the UI scale and the phone's safe margins. */
export interface Screen extends View {
  u: number;
  inset: { l: number; r: number; t: number; b: number };
}

/** Everything the frame draws from. */
export interface App {
  scene: Scene;
  /** Seconds since the scene changed. */
  sceneT: number;
  /** Seconds since the game started. */
  t: number;
  save: SaveData;
  run: Run;
  fx: Fx;
  cam: Camera;
  ui: Ui;
  view: Screen;
  /** The shop's tab, and the cheese and the accessory shown in it. */
  shopTab: 'cheese' | 'hat';
  shopIdx: number;
  hatIdx: number;
  summary: Summary | null;
  toasts: Toast[];
  /** The scene the settings return to. */
  settingsFrom: Scene;
  /** The Adventure level being played (from 0), or null for a Quick Game. */
  level: number | null;
  /** The run is the daily challenge (a Quick Game on the day's mountain). */
  daily: boolean;
  /** In a level, the player's best try at it, rolling alongside. */
  ghost: Ghost | null;
  /** How this device goes full screen, and whether it is now. */
  fullscreen: { way: FullscreenWay; on: boolean };
}

/** What the screens' buttons do. */
export interface Actions {
  /** A Quick Game: the endless mountain. */
  quick(): void;
  /** The daily challenge: the day's mountain, the same for everyone. */
  daily(): void;
  /** Plays an Adventure level (from 0), if it is open. */
  playLevel(i: number): void;
  /** The level after the one just played, or the level list. */
  nextLevel(): void;
  pause(): void;
  resume(): void;
  restart(): void;
  menu(): void;
  goto(s: Scene): void;
  back(): void;
  shopMove(d: number): void;
  shopTab(t: 'cheese' | 'hat'): void;
  shopAction(): void;
  toggle(setting: 'sound' | 'music' | 'vibrate' | 'lang'): void;
  replayTutorial(): void;
  /** Full screen on or off; on an iPhone, the help to add the game to the home screen. */
  fullscreen(): void;
}
