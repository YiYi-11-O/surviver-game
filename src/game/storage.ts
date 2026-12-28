import { DEFAULT_AUTHOR_PARAMS, DEFAULT_KEY_BINDINGS, DEFAULT_PASSWORD_HASH } from './data';
import type { EndingId, KeyBindings, SavedState } from './types';

const STORAGE_KEY = 'cataclysm_foresight_save_v1';

export const DEFAULT_SAVE: SavedState = {
  playerName: '林默',
  unlockedEndings: [],
  bestDifficulty: null,
  difficulty: 'standard',
  muted: false,
  bgmVolume: 0.6,
  keyBindings: { ...DEFAULT_KEY_BINDINGS },
  authorPasswordHash: DEFAULT_PASSWORD_HASH,
  authorParams: { ...DEFAULT_AUTHOR_PARAMS },
  totalRuns: 0,
  miniGameScores: {},
};

export function loadSave(): SavedState {
  if (typeof window === 'undefined') return { ...DEFAULT_SAVE };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SAVE };
    const parsed = JSON.parse(raw) as Partial<SavedState>;
    const LEGACY_DEFAULT_HASH =
      'fae87b88f5c3f739d8657df1d102467fda3b252ab65b2ee14fdccdf738abe93b';
    return {
      ...DEFAULT_SAVE,
      ...parsed,
      difficulty: 'standard',
      bestDifficulty: parsed.bestDifficulty ? 'standard' : null,
      playerName:
        typeof parsed.playerName === 'string' && parsed.playerName.trim()
          ? parsed.playerName.trim().slice(0, 12)
          : '林默',
      bgmVolume:
        typeof parsed.bgmVolume === 'number' && Number.isFinite(parsed.bgmVolume)
          ? Math.min(1, Math.max(0, parsed.bgmVolume))
          : 0.6,
      authorPasswordHash:
        !parsed.authorPasswordHash || parsed.authorPasswordHash === LEGACY_DEFAULT_HASH
          ? DEFAULT_PASSWORD_HASH
          : parsed.authorPasswordHash,
      keyBindings: {
        ...DEFAULT_KEY_BINDINGS,
        ...(parsed.keyBindings ?? {}),
      },
      authorParams: {
        ...DEFAULT_AUTHOR_PARAMS,
        ...(parsed.authorParams ?? {}),
      },
      unlockedEndings: Array.isArray(parsed.unlockedEndings)
        ? parsed.unlockedEndings
        : [],
      miniGameScores:
        parsed.miniGameScores && typeof parsed.miniGameScores === 'object'
          ? parsed.miniGameScores
          : {},
    };
  } catch {
    return { ...DEFAULT_SAVE };
  }
}

export function writeSave(state: SavedState) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota errors
  }
}

export function unlockEndingInSave(prev: SavedState, ending: EndingId): SavedState {
  const nextEndings = prev.unlockedEndings.includes(ending)
    ? prev.unlockedEndings
    : [...prev.unlockedEndings, ending];
  const next: SavedState = {
    ...prev,
    unlockedEndings: nextEndings,
    totalRuns: prev.totalRuns + 1,
    bestDifficulty:
      ending === 'absurd_stone_true' ? 'standard' : prev.bestDifficulty ? 'standard' : null,
  };
  writeSave(next);
  return next;
}

export function swapKeyBinding(
  current: KeyBindings,
  action: keyof KeyBindings,
  newCode: string,
): KeyBindings {
  const next = { ...current };
  const existingAction = (Object.keys(next) as Array<keyof KeyBindings>).find(
    (k) => k !== action && next[k] === newCode,
  );
  if (existingAction) {
    next[existingAction] = next[action];
  }
  next[action] = newCode;
  return next;
}

export async function sha256Hex(input: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const data = new TextEncoder().encode(input);
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}
