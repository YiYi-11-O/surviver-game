export type ActId = 1 | 2 | 3 | 4 | 5 | 6;

export type DifficultyMode = 'standard' | 'hardcore';

export type WeatherType = 'clear' | 'cold_rain' | 'acid_rain' | 'sandstorm' | 'blizzard';

export type GamePhase =
  | 'title'
  | 'dialogue'
  | 'minigame1a_signal'
  | 'minigame1b_news'
  | 'minigame1_shop'
  | 'minigame2_backpack'
  | 'minigame2b_climb'
  | 'minigame3_ruin'
  | 'minigame3b_lockpick'
  | 'minigame3c_campfire'
  | 'choice_survivor'
  | 'minigame4_qte'
  | 'minigame4b_duel'
  | 'minigame5a_power'
  | 'minigame5b_filter'
  | 'minigame5_valve'
  | 'minigame6a_chill'
  | 'act6_walk'
  | 'ending'
  | 'the_end';

export type EndingId =
  | 'dehydration'
  | 'flood_drown'
  | 'survivor_betrayal'
  | 'raider_defeat'
  | 'tsunami_radiation'
  | 'absurd_stone_true';

export type SpeakerRole = 'narrator' | 'linmo' | 'system' | 'survivor' | 'raider';

export interface DialogueLine {
  id: string;
  speaker: SpeakerRole;
  speakerName?: string;
  stage?: string;
  text: string;
  effect?: 'none' | 'foresight_red' | 'quake' | 'lightning' | 'geiger' | 'sleep' | 'supplies_drop' | 'door_slam' | 'hit';
  weather?: WeatherType;
  triggerNext?: GamePhase;
  delayMs?: number;
}

export interface ShopItem {
  id: string;
  name: string;
  price: number;
  category: 'essential' | 'gear' | 'useless';
  tag: string;
  description: string;
  shape: number[][];
  color: string;
  icon: string;
  waterValue?: number;
  foodValue?: number;
  healValue?: number;
  shieldValue?: number;
  isLubricant?: boolean;
  isGasMask?: boolean;
}

export interface BackpackItem {
  instanceId: string;
  itemId: string;
  name: string;
  category: 'essential' | 'gear' | 'useless' | 'curse';
  shape: number[][];
  color: string;
  icon: string;
  placed: boolean;
  row: number;
  col: number;
  rotation: number;
  isStone?: boolean;
  isLubricant?: boolean;
  isExpired?: boolean;
}

export interface RuinLootItem {
  id: string;
  name: string;
  category: 'essential' | 'gear' | 'junk' | 'curse';
  description: string;
  icon: string;
  color: string;
  isStone?: boolean;
  isLubricant?: boolean;
  isExpired?: boolean;
  waterValue?: number;
  foodValue?: number;
  radClean?: number;
  healValue?: number;
  slots: number;
}

export interface QteStep {
  id: string;
  key: 'ArrowLeft' | 'ArrowRight' | 'ArrowUp' | 'ArrowDown' | 'Space';
  keyLabel: string;
  action: string;
  enemyName: string;
  enemyAction: string;
  icon: string;
}

export interface SurvivalStats {
  hp: number;
  maxHp: number;
  ghostHp: number;
  shield: number;
  radSealPercent: number;
  ospReady: boolean;
  ospCooldown: number;
  hunger: number;
  thirst: number;
  stamina: number;
  temperature: number;
  radiation: number;
  wetness: number;
  weather: WeatherType;
  timeOfDay: number;
  statusEffects: StatusEffect[];
  hasGasMask: boolean;
  hasLubricant: boolean;
  hasRadSerum: boolean;
  hasStone: boolean;
  exhaustedDebuff: boolean;
  waterCount: number;
  biscuitCount: number;
  cannedCount: number;
}

export type StatusEffect = 'bleeding' | 'burning' | 'poisoned' | 'shocked' | 'freezing';

export interface EndingDefinition {
  id: EndingId;
  code: string;
  title: string;
  subtitle: string;
  epitaph: string;
  ageText: string;
  tone: 'bad' | 'true' | 'absurd';
  hint: string;
}

export interface KeyBindings {
  forward: string;
  backward: string;
  left: string;
  right: string;
  dodge: string;
  jump: string;
  block: string;
  reload: string;
  heal: string;
  interact: string;
  flashlight: string;
  inventory: string;
  map: string;
  handbook: string;
  pause: string;
}

export interface AuthorParams {
  godMode: boolean;
  freezeTimers: boolean;
  infiniteBudget: boolean;
  oneHitWin: boolean;
  timeScale: number;
  moveSpeed: number;
  enemyDamageMult: number;
  survivalDrainMult: number;
  forcedWeather: WeatherType | 'auto';
  timeOfDayOverride: number | null;
}

export interface MiniGameBriefingData {
  id: Exclude<GamePhase, 'title' | 'dialogue' | 'choice_survivor' | 'act6_walk' | 'ending' | 'the_end'>;
  act: ActId;
  order: string;
  title: string;
  genre: string;
  duration: string;
  objective: string;
  controls: Array<{ key: string; desc: string }>;
  tips: string;
  risk: string;
}

export interface ArcadeGameMeta {
  id: Exclude<GamePhase, 'title' | 'dialogue' | 'choice_survivor' | 'act6_walk' | 'ending' | 'the_end'>;
  act: ActId;
  order: string;
  title: string;
  genre: string;
  duration: string;
  description: string;
}

export interface SavedState {
  playerName: string;
  unlockedEndings: EndingId[];
  bestDifficulty: DifficultyMode | null;
  difficulty: DifficultyMode;
  muted: boolean;
  bgmVolume: number;
  keyBindings: KeyBindings;
  authorPasswordHash: string;
  authorParams: AuthorParams;
  totalRuns: number;
  miniGameScores: Record<string, number>;
}
