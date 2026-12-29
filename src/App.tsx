import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  BookOpen,
  Gamepad2,
  KeyRound,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { ArcadeHubModal } from './components/ArcadeHubModal';
import { Act6WalkPrompt, DialogueBox, SurvivorChoiceOverlay } from './components/DialogueBox';
import { MiniGameBriefing } from './components/MiniGameBriefing';
import { AuthorModal, GalleryModal, SettingsModal } from './components/Modals';
import { Scene3D } from './components/Scene3D';
import { SurvivalHUD } from './components/SurvivalHUD';
import {
  Act1NewsFactCheckGame,
  type NewsFactCheckResult,
} from './components/minigames/Act1NewsFactCheckGame';
import { Act1ShopGame } from './components/minigames/Act1ShopGame';
import {
  Act1SignalTuneGame,
  type SignalTuneResult,
} from './components/minigames/Act1SignalTuneGame';
import { Act2BackpackGame } from './components/minigames/Act2BackpackGame';
import { Act2FloodEscapeGame } from './components/minigames/Act2FloodEscapeGame';
import { Act3CampfireCookGame } from './components/minigames/Act3CampfireCookGame';
import { Act3LockpickGame } from './components/minigames/Act3LockpickGame';
import { Act3RuinGame } from './components/minigames/Act3RuinGame';
import { Act4CombatDuelGame } from './components/minigames/Act4CombatDuelGame';
import { Act4QteGame } from './components/minigames/Act4QteGame';
import { Act5PowerGridGame } from './components/minigames/Act5PowerGridGame';
import { Act5RadFilterGame } from './components/minigames/Act5RadFilterGame';
import { Act5ValveGame } from './components/minigames/Act5ValveGame';
import {
  Act6BunkerChillGame,
  type BunkerChillResult,
} from './components/minigames/Act6BunkerChillGame';
import { soundFX, type BgmMood } from './game/audio';
import { ACT_DIALOGUES, ACT_META, ENDINGS, MINIGAME_BRIEFINGS } from './game/data';
import { DEFAULT_SAVE, loadSave, unlockEndingInSave, writeSave } from './game/storage';
import type {
  ActId,
  ArcadeGameMeta,
  AuthorParams,
  BackpackItem,
  EndingId,
  GamePhase,
  KeyBindings,
  RuinLootItem,
  SavedState,
  ShopItem,
  SurvivalStats,
  WeatherType,
} from './game/types';

function createInitialStats(): SurvivalStats {
  return {
    hp: 100,
    maxHp: 100,
    ghostHp: 100,
    shield: 0,
    radSealPercent: 0,
    ospReady: true,
    ospCooldown: 0,
    hunger: 88,
    thirst: 86,
    stamina: 95,
    temperature: 37.2,
    radiation: 0,
    wetness: 0,
    weather: 'clear',
    timeOfDay: 14,
    statusEffects: [],
    hasGasMask: false,
    hasLubricant: false,
    hasRadSerum: false,
    hasStone: false,
    exhaustedDebuff: false,
    waterCount: 0,
    biscuitCount: 0,
    cannedCount: 0,
  };
}

export default function App() {
  const [save, setSave] = useState<SavedState>(() => loadSave());
  const [act, setAct] = useState<ActId>(1);
  const [phase, setPhase] = useState<GamePhase>('title');
  const [dialogueBlock, setDialogueBlock] = useState<string>('act1_intro');
  const [dialogueIdx, setDialogueIdx] = useState(0);
  const [stats, setStats] = useState<SurvivalStats>(() => createInitialStats());

  // Progression artifacts
  const [shopCart, setShopCart] = useState<ShopItem[]>([]);
  const [suppliesDelivered, setSuppliesDelivered] = useState(false);

  // Scene visual states
  const [foresightRed, setForesightRed] = useState(false);
  const [quakeIntensity, setQuakeIntensity] = useState(0);
  const [monochrome, setMonochrome] = useState(false);
  const [waterLevelRatio, setWaterLevelRatio] = useState(0);
  const [valveProgress, setValveProgress] = useState(0);
  const [valveJammed, setValveJammed] = useState(false);
  const [walkStep, setWalkStep] = useState(0);
  const [systemSleeping, setSystemSleeping] = useState(false);
  const [endingId, setEndingId] = useState<EndingId | null>(null);
  const [hitFlash, setHitFlash] = useState(false);
  const [blackout, setBlackout] = useState(false);

  // Modals, Briefing Gate & Standalone Arcade Mode
  const [openModal, setOpenModal] = useState<'none' | 'gallery' | 'settings' | 'author' | 'arcade'>('none');
  const [arcadeReturn, setArcadeReturn] = useState(false);
  const [briefingClearedFor, setBriefingClearedFor] = useState<string | null>(null);
  const [act1Ledger, setAct1Ledger] = useState({ signalCash: 0, newsCash: 0 });
  const [showNamePrompt, setShowNamePrompt] = useState(false);
  const [draftPlayerName, setDraftPlayerName] = useState('');
  const [showWarmReminder, setShowWarmReminder] = useState(false);
  const [supplyDrainSec, setSupplyDrainSec] = useState(120);
  const [deathOverride, setDeathOverride] = useState<{
    epitaph: string;
    title: string;
    subtitle: string;
  } | null>(null);

  const statsRef = useRef(stats);
  statsRef.current = stats;

  const quakeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (phase === 'title') document.body.dataset.state = 'title';
    else if (phase === 'ending' || phase === 'the_end') document.body.dataset.state = 'gameover';
    else document.body.dataset.state = 'playing';
  }, [phase]);

  // Clear briefing acknowledgement whenever leaving a mini-game phase
  useEffect(() => {
    if (briefingClearedFor && briefingClearedFor !== phase) {
      setBriefingClearedFor(null);
    }
  }, [phase, briefingClearedFor]);

  const recordMiniGameScore = useCallback((gameId: string, score: number) => {
    setSave((prev) => {
      const prevBest = prev.miniGameScores[gameId] ?? 0;
      if (score <= prevBest) return prev;
      return {
        ...prev,
        miniGameScores: {
          ...prev.miniGameScores,
          [gameId]: score,
        },
      };
    });
  }, []);

  useEffect(() => {
    soundFX.setMuted(save.muted);
    soundFX.setBgmVolume(save.bgmVolume);
    writeSave(save);
  }, [save]);

  // Unlock Web Audio API on first user gesture so BGM begins smoothly
  useEffect(() => {
    const unlockAudio = () => {
      soundFX.unlock();
    };
    window.addEventListener('pointerdown', unlockAudio, { once: true });
    window.addEventListener('keydown', unlockAudio, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
    };
  }, []);

  // Switch adaptive BGM mood dynamically based on current act and phase
  useEffect(() => {
    let mood: BgmMood = 'story';
    if (phase === 'ending' || phase === 'the_end' || phase === 'act6_walk' || systemSleeping) {
      mood = 'silent';
    } else if (phase === 'title') {
      mood = 'title';
    } else if (phase === 'minigame4_qte' || phase === 'minigame4b_duel') {
      mood = 'combat';
    } else if (
      phase === 'minigame1_shop' ||
      phase === 'minigame2_backpack' ||
      phase === 'minigame2b_climb' ||
      phase === 'minigame5a_power' ||
      phase === 'minigame5b_filter' ||
      phase === 'minigame5_valve'
    ) {
      mood = 'tension';
    } else if (phase === 'minigame6a_chill' || act === 6) {
      mood = 'chill';
    } else {
      mood = 'story';
    }
    soundFX.setBgmMood(mood);
  }, [phase, act, systemSleeping]);

  // OSP cooldown ticker
  useEffect(() => {
    if (stats.ospReady || stats.ospCooldown <= 0) return;
    const t = window.setInterval(() => {
      setStats((prev) => {
        if (prev.ospCooldown <= 1) {
          return { ...prev, ospReady: true, ospCooldown: 0 };
        }
        return { ...prev, ospCooldown: prev.ospCooldown - 1 };
      });
    }, 1000);
    return () => window.clearInterval(t);
  }, [stats.ospReady, stats.ospCooldown]);

  // Ghost HP delayed catch-up
  useEffect(() => {
    if (stats.ghostHp <= stats.hp) return;
    const t = window.setTimeout(() => {
      setStats((prev) => ({ ...prev, ghostHp: prev.hp }));
    }, 650);
    return () => window.clearTimeout(t);
  }, [stats.ghostHp, stats.hp]);

  // Every 120s (2 min) during active survival (Act 2+ / after supplies delivered): consume 1 water, 1 biscuit, 1 can
  const supplyDrainActive =
    (act >= 2 || suppliesDelivered) &&
    phase !== 'title' &&
    phase !== 'ending' &&
    phase !== 'the_end' &&
    phase !== 'act6_walk' &&
    !systemSleeping &&
    !arcadeReturn &&
    !save.authorParams.freezeTimers &&
    !showNamePrompt &&
    !showWarmReminder &&
    openModal === 'none';

  const supplyTickRef = useRef(120);

  useEffect(() => {
    if (!supplyDrainActive) return;
    const t = window.setInterval(() => {
      supplyTickRef.current -= 1;
      if (supplyTickRef.current <= 0) {
        supplyTickRef.current = 120;
        setSupplyDrainSec(120);
        const cur = statsRef.current;
        const nextWater = Math.max(0, cur.waterCount - 1);
        const nextBiscuit = Math.max(0, cur.biscuitCount - 1);
        const nextCanned = Math.max(0, cur.cannedCount - 1);
        setStats((s) => ({
          ...s,
          waterCount: nextWater,
          biscuitCount: nextBiscuit,
          cannedCount: nextCanned,
        }));
        if (!save.authorParams.godMode) {
          if (nextWater <= 0) {
            triggerEnding('dehydration', {
              epitaph: '【死因：飲用水耗盡，在極端末世中嚴重脫水身亡。享年26歲。】',
              title: '一滴水也不剩了',
              subtitle: '水已扣至 0',
            });
          } else if (nextBiscuit <= 0 && nextCanned <= 0) {
            triggerEnding('dehydration', {
              epitaph: '【死因：壓縮餅乾與罐頭皆已耗盡，體力衰竭活活餓死。享年26歲。】',
              title: '糧盡人亡',
              subtitle: '壓縮餅乾與罐頭皆已耗盡',
            });
          }
        }
      } else {
        setSupplyDrainSec(supplyTickRef.current);
      }
    }, 1000);
    return () => window.clearInterval(t);
  }, [supplyDrainActive, save.authorParams.godMode]);

  const effectiveWeather: WeatherType =
    save.authorParams.forcedWeather !== 'auto'
      ? save.authorParams.forcedWeather
      : stats.weather;

  const triggerForesight = useCallback(() => {
    soundFX.foresightFlash();
    setForesightRed(true);
    window.setTimeout(() => setForesightRed(false), 950);
  }, []);

  const triggerQuake = useCallback((durationMs = 2400) => {
    soundFX.earthquake();
    setQuakeIntensity(1);
    if (quakeTimerRef.current) window.clearTimeout(quakeTimerRef.current);
    quakeTimerRef.current = window.setTimeout(() => {
      setQuakeIntensity(0);
    }, durationMs);
  }, []);

  const applyDamage = useCallback(
    (rawAmount: number) => {
      if (save.authorParams.godMode) return;
      const mult = save.authorParams.enemyDamageMult;
      const amount = Math.round(rawAmount * mult);
      setHitFlash(true);
      window.setTimeout(() => setHitFlash(false), 320);

      setStats((prev) => {
        let remaining = amount;
        let shield = prev.shield;
        if (shield > 0) {
          const absorbed = Math.min(shield, remaining);
          shield -= absorbed;
          remaining -= absorbed;
        }
        let nextHp = prev.hp - remaining;
        let ospReady = prev.ospReady;
        let ospCooldown = prev.ospCooldown;

        // Layer 3: One-Shot Protection (OSP) when HP > 30%
        if (nextHp <= 0 && prev.hp > 30 && prev.ospReady) {
          nextHp = 1;
          ospReady = false;
          ospCooldown = 45;
        } else {
          nextHp = Math.max(0, nextHp);
        }

        return {
          ...prev,
          hp: nextHp,
          shield,
          ospReady,
          ospCooldown,
        };
      });
    },
    [save.authorParams.godMode, save.authorParams.enemyDamageMult],
  );

  const triggerEnding = useCallback(
    (
      id: EndingId,
      override?: { epitaph: string; title: string; subtitle: string },
    ) => {
      setDeathOverride(override ?? null);
      setEndingId(id);
      setPhase('ending');
      setBlackout(true);
      setMonochrome(false);
      setQuakeIntensity(0);
      setSave((prev) => unlockEndingInSave(prev, id));
      if (id === 'absurd_stone_true') {
        soundFX.comicalGameOver();
      } else {
        soundFX.badEndingTone();
      }
    },
    [],
  );

  const enterAct = useCallback((targetAct: ActId) => {
    setAct(targetAct);
    setEndingId(null);
    setDeathOverride(null);
    setBlackout(false);
    setMonochrome(false);
    setQuakeIntensity(0);
    setForesightRed(false);
    setSystemSleeping(false);
    setWalkStep(0);
    setValveProgress(0);
    setValveJammed(false);
    setWaterLevelRatio(0);
    setBriefingClearedFor(null);
    if (targetAct === 1) {
      setAct1Ledger({ signalCash: 0, newsCash: 0 });
    }

    const blockMap: Record<ActId, string> = {
      1: 'act1_intro',
      2: 'act2_intro',
      3: 'act3_intro',
      4: 'act4_intro',
      5: 'act5_intro',
      6: 'act6_intro',
    };
    setDialogueBlock(blockMap[targetAct]);
    setDialogueIdx(0);
    setPhase('dialogue');
    setStats((prev) => ({
      ...prev,
      weather: ACT_META[targetAct].weather,
      temperature:
        targetAct === 1 ? 39.2 : targetAct === 2 ? 22.4 : targetAct === 5 ? 19.5 : 28.0,
      wetness: targetAct === 2 ? 78 : targetAct === 5 ? 60 : 12,
      radiation: targetAct === 5 ? 28 : targetAct === 3 ? 12 : targetAct === 6 ? 0 : 0,
      radSealPercent: targetAct === 6 ? 0 : prev.radSealPercent,
    }));
  }, []);

  const startNewRun = useCallback(() => {
    soundFX.systemDing();
    setStats(createInitialStats());
    setShopCart([]);
    setSuppliesDelivered(false);
    setAct1Ledger({ signalCash: 0, newsCash: 0 });
    supplyTickRef.current = 120;
    setSupplyDrainSec(120);
    setDraftPlayerName(save.playerName === '林默' ? '' : save.playerName);
    setShowWarmReminder(false);
    setShowNamePrompt(true);
    enterAct(1);
  }, [enterAct, save.playerName]);

  // Apply dialogue line effects whenever active line changes
  const effectivePlayerName = save.playerName.trim() || '林默';
  const currentLines = ACT_DIALOGUES[dialogueBlock] ?? [];
  const currentLine = currentLines[dialogueIdx] ?? currentLines[0];
  const resolvedCurrentLine = useMemo(() => {
    if (!currentLine) return null;
    if (effectivePlayerName === '林默') return currentLine;
    return {
      ...currentLine,
      speakerName: currentLine.speakerName?.replaceAll('林默', effectivePlayerName),
      stage: currentLine.stage?.replaceAll('林默', effectivePlayerName),
      text: currentLine.text.replaceAll('林默', effectivePlayerName),
    };
  }, [currentLine, effectivePlayerName]);

  useEffect(() => {
    if (phase !== 'dialogue' || !currentLine || showNamePrompt || showWarmReminder) return;
    if (currentLine.weather) {
      setStats((prev) => ({ ...prev, weather: currentLine.weather! }));
    }
    switch (currentLine.effect) {
      case 'foresight_red':
        triggerForesight();
        break;
      case 'quake':
        triggerQuake(2200);
        break;
      case 'lightning':
        soundFX.thunder();
        break;
      case 'geiger':
        soundFX.geigerClick();
        break;
      case 'supplies_drop':
        setSuppliesDelivered(true);
        soundFX.placeItem();
        break;
      case 'door_slam':
        soundFX.doorSlam();
        break;
      case 'sleep':
        soundFX.systemSleep();
        break;
      case 'hit':
        soundFX.qteSuccess();
        break;
      default:
        break;
    }
  }, [phase, currentLine, showNamePrompt, showWarmReminder, triggerForesight, triggerQuake]);

  // Wait for Enter/Space/Escape to dismiss the startup warm reminder
  useEffect(() => {
    if (!showWarmReminder || showNamePrompt) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Enter' || e.code === 'Space' || e.code === 'Escape') {
        e.preventDefault();
        soundFX.uiClick();
        setShowWarmReminder(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showWarmReminder, showNamePrompt]);

  // Global keyboard shortcuts (Escape close modal)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === 'Escape' && openModal !== 'none') {
        setOpenModal('none');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [openModal]);

  const handleAdvanceDialogue = useCallback(() => {
    soundFX.uiClick();
    if (!currentLine) return;
    if (dialogueIdx + 1 < currentLines.length) {
      setDialogueIdx((i) => i + 1);
      return;
    }
    // End of current dialogue block
    if (currentLine.triggerNext && currentLine.triggerNext !== 'dialogue') {
      if (currentLine.triggerNext === 'act6_walk') {
        // System enters sleep mode: hide ALL survival UI!
        setSystemSleeping(true);
        setWalkStep(0);
      }
      setBriefingClearedFor(null);
      setPhase(currentLine.triggerNext);
      return;
    }
    // Transition between acts
    if (dialogueBlock === 'act2_after') enterAct(3);
    else if (dialogueBlock === 'act3_choice_a' || dialogueBlock === 'act3_choice_b') enterAct(4);
    else if (dialogueBlock === 'act4_win' || dialogueBlock === 'act4_bruised') enterAct(5);
    else if (dialogueBlock === 'act5_after') enterAct(6);
  }, [currentLine, dialogueIdx, currentLines.length, dialogueBlock, enterAct]);

  // Origin snapshot when launching a mini-game from Arcade Hub
  const arcadeOriginRef = useRef<{
    phase: GamePhase;
    act: ActId;
    dialogueBlock: string;
    dialogueIdx: number;
  }>({
    phase: 'title',
    act: 1,
    dialogueBlock: 'act1_intro',
    dialogueIdx: 0,
  });

  const resetTransientEffects = useCallback(() => {
    setSystemSleeping(false);
    setBlackout(false);
    setMonochrome(false);
    setForesightRed(false);
    setQuakeIntensity(0);
    setWaterLevelRatio(0);
    setValveProgress(0);
    setValveJammed(false);
    setHitFlash(false);
    setEndingId(null);
    setDeathOverride(null);
  }, []);

  const returnToTitle = useCallback(() => {
    setArcadeReturn(false);
    setBriefingClearedFor(null);
    setOpenModal('none');
    resetTransientEffects();
    setPhase('title');
  }, [resetTransientEffects]);

  const returnToArcadeHub = useCallback(() => {
    setArcadeReturn(false);
    setBriefingClearedFor(null);
    resetTransientEffects();
    const origin = arcadeOriginRef.current;
    // Always restore to a non-minigame page so closing ArcadeHub never traps the player
    if (origin.phase === 'dialogue' || origin.phase === 'choice_survivor' || origin.phase === 'title') {
      setAct(origin.act);
      setDialogueBlock(origin.dialogueBlock);
      setDialogueIdx(origin.dialogueIdx);
      setPhase(origin.phase);
    } else {
      setPhase('title');
    }
    setOpenModal('arcade');
  }, [resetTransientEffects]);

  // Mini-game 1 Complete
  const handleShopComplete = useCallback(
    (cart: ShopItem[]) => {
      setShopCart(cart);
      const essentials = cart.filter((i) => i.category === 'essential').length;
      const useless = cart.filter((i) => i.category === 'useless').length;
      const hasGasMask = cart.some((i) => i.isGasMask);
      const hasLubricant = cart.some((i) => i.isLubricant);
      const hasMedkit = cart.some((i) => (i.shieldValue ?? 0) > 0);
      const boughtWater = cart.filter((i) => i.id === 'water_bottle').length;
      const boughtBiscuit = cart.filter((i) => i.id === 'biscuit').length;
      const boughtCanned = cart.filter((i) => i.id === 'canned_food').length;

      setStats((prev) => ({
        ...prev,
        hasGasMask,
        hasLubricant: prev.hasLubricant || hasLubricant,
        shield: hasMedkit ? Math.max(prev.shield, 25) : prev.shield,
        thirst: Math.min(100, prev.thirst + essentials * 6 - useless * 18),
        hunger: Math.min(100, prev.hunger + essentials * 5 - useless * 14),
        waterCount: boughtWater,
        biscuitCount: boughtBiscuit,
        cannedCount: boughtCanned,
      }));

      recordMiniGameScore('minigame1_shop', Math.max(100, essentials * 200 - useless * 150));
      if (arcadeReturn) {
        returnToArcadeHub();
        return;
      }

      // Bad Ending 1: Bought too many useless items or zero essentials
      if ((essentials === 0 || useless >= 2) && !save.authorParams.godMode) {
        triggerEnding('dehydration');
        return;
      }

      setSuppliesDelivered(true);
      enterAct(2);
    },
    [arcadeReturn, enterAct, recordMiniGameScore, returnToArcadeHub, save.authorParams.godMode, triggerEnding],
  );

  // Mini-game 2 Complete
  const handleBackpackComplete = useCallback(
    (packed: BackpackItem[], timedOut: boolean) => {
      const essentialsPacked = packed.filter((i) => i.category === 'essential').length;
      const lubePacked = packed.some((i) => i.isLubricant);
      if ((timedOut && packed.length === 0) || (essentialsPacked === 0 && shopCart.length > 0)) {
        if (!save.authorParams.godMode) {
          triggerEnding('flood_drown');
          return;
        }
      }
      setStats((prev) => ({
        ...prev,
        hasLubricant: prev.hasLubricant || lubePacked,
        wetness: 85,
      }));
      recordMiniGameScore('minigame2_backpack', Math.max(200, packed.length * 160));
      if (arcadeReturn) {
        returnToArcadeHub();
        return;
      }
      setDialogueBlock('act2_climb_intro');
      setDialogueIdx(0);
      setPhase('dialogue');
    },
    [arcadeReturn, recordMiniGameScore, returnToArcadeHub, save.authorParams.godMode, shopCart.length, triggerEnding],
  );

  // Mini-game 2B: Flood Stairwell Climb Complete
  const handleClimbComplete = useCallback(
    (result: {
      score: number;
      hits: number;
      bonusWater: number;
      failed: boolean;
      failReason?: 'hits' | 'electric' | 'water';
    }) => {
      if (!result.failed) {
        recordMiniGameScore('minigame2b_climb', result.score);
      }
      if (arcadeReturn) {
        returnToArcadeHub();
        return;
      }
      if (result.failed && !save.authorParams.godMode) {
        if (result.failReason === 'electric') {
          triggerEnding('flood_drown', {
            epitaph: '【死因：在淹水樓梯間兩度誤觸斷裂電線，當場觸電倒入洪水身亡。享年26歲。】',
            title: '高壓電弧危機',
            subtitle: '觸電累計達 2 次上限',
          });
        } else if (result.failReason === 'water') {
          triggerEnding('flood_drown', {
            epitaph: '【死因：在淹水樓梯間累計 5 次被湧水沖中，失足跌入洪水溺斃。享年26歲。】',
            title: '被洪水吞沒',
            subtitle: '碰到水累計達 5 次上限',
          });
        } else {
          triggerEnding('flood_drown', {
            epitaph: '【死因：在淹水樓梯間連續撞上 5 次障礙物，跌入暴漲洪水被吞沒。享年26歲。】',
            title: '樓梯間的連環擦撞',
            subtitle: '障礙物擦撞達 5 次上限',
          });
        }
        return;
      }
      setStats((prev) => ({
        ...prev,
        thirst: Math.min(100, prev.thirst + result.bonusWater * 10),
        waterCount: prev.waterCount + result.bonusWater,
        hp: Math.max(25, prev.hp - result.hits * 8),
        wetness: 92,
      }));
      setDialogueBlock('act2_after');
      setDialogueIdx(0);
      setPhase('dialogue');
    },
    [arcadeReturn, recordMiniGameScore, returnToArcadeHub, save.authorParams.godMode, triggerEnding],
  );

  // Mini-game 3 Complete
  const handleRuinComplete = useCallback(
    (kept: RuinLootItem[]) => {
      const pickedStone = kept.some((i) => i.isStone);
      const pickedLube = kept.some((i) => i.isLubricant);
      const pickedSerum = kept.some((i) => (i.radClean ?? 0) > 0);
      const pickedMilk = kept.some((i) => i.isExpired);

      const pickedWater = kept.filter((i) => i.id === 'r_water').length;
      const pickedCanned = kept.filter((i) => i.id === 'r_canned').length;

      setStats((prev) => ({
        ...prev,
        hasStone: pickedStone,
        hasLubricant: prev.hasLubricant || pickedLube,
        hasRadSerum: prev.hasRadSerum || pickedSerum,
        radiation: pickedSerum ? 0 : Math.min(100, prev.radiation + 10),
        radSealPercent: pickedSerum ? 0 : prev.hasGasMask ? 6 : 14,
        hp: pickedMilk ? Math.max(25, prev.hp - 12) : prev.hp,
        hunger: Math.min(100, prev.hunger + 12),
        thirst: Math.min(100, prev.thirst + 10),
        waterCount: prev.waterCount + pickedWater,
        cannedCount: prev.cannedCount + pickedCanned,
      }));

      recordMiniGameScore('minigame3_ruin', Math.max(200, kept.length * 180));
      if (arcadeReturn) {
        returnToArcadeHub();
        return;
      }
      setDialogueBlock('act3_lockpick_intro');
      setDialogueIdx(0);
      setPhase('dialogue');
    },
    [arcadeReturn, recordMiniGameScore, returnToArcadeHub],
  );

  // Mini-game 3B: Pharmacy Safe Lockpick Complete
  const handleLockpickComplete = useCallback(
    (result: { success: boolean; score: number }) => {
      recordMiniGameScore('minigame3b_lockpick', result.score);
      if (result.success) {
        setStats((prev) => ({
          ...prev,
          shield: Math.min(100, prev.shield + 25),
          hasLubricant: true,
          radiation: 0,
          radSealPercent: 0,
        }));
      }
      if (arcadeReturn) {
        returnToArcadeHub();
        return;
      }
      setDialogueBlock('act3_campfire_intro');
      setDialogueIdx(0);
      setPhase('dialogue');
    },
    [arcadeReturn, recordMiniGameScore, returnToArcadeHub],
  );

  // Mini-game 3C: Campfire Cooking & Boiling Complete
  const handleCampfireComplete = useCallback(
    (result: { cooked: number; score: number }) => {
      recordMiniGameScore('minigame3c_campfire', result.score);
      setStats((prev) => ({
        ...prev,
        hp: Math.min(prev.maxHp, prev.hp + result.cooked * 10),
        hunger: Math.min(100, prev.hunger + result.cooked * 15),
        thirst: Math.min(100, prev.thirst + result.cooked * 15),
      }));
      if (arcadeReturn) {
        returnToArcadeHub();
        return;
      }
      setDialogueBlock('act3_quake');
      setDialogueIdx(0);
      setPhase('dialogue');
    },
    [arcadeReturn, recordMiniGameScore, returnToArcadeHub],
  );

  // Act 3 Survivor Choice
  const handleSurvivorChoice = useCallback(
    (choice: 'A' | 'B' | 'C') => {
      soundFX.uiClick();
      if (choice === 'C') {
        if (!save.authorParams.godMode) {
          triggerEnding('survivor_betrayal');
          return;
        }
      }
      if (choice === 'A') {
        const cur = statsRef.current;
        const nextWater = Math.max(0, cur.waterCount - 1);
        const nextBiscuit = Math.max(0, cur.biscuitCount - 1);
        setStats((prev) => ({
          ...prev,
          thirst: Math.max(15, prev.thirst - 14),
          hunger: Math.max(15, prev.hunger - 12),
          waterCount: nextWater,
          biscuitCount: nextBiscuit,
          exhaustedDebuff: false,
        }));
        if (!save.authorParams.godMode) {
          if (nextWater <= 0) {
            triggerEnding('dehydration', {
              epitaph: '【死因：將最後一瓶水丟給倖存者，飲用水耗盡脫水身亡。享年26歲。】',
              title: '一滴水也不剩了',
              subtitle: '水已扣至 0',
            });
            return;
          }
          if (nextBiscuit <= 0 && cur.cannedCount <= 0) {
            triggerEnding('dehydration', {
              epitaph: '【死因：壓縮餅乾與罐頭皆已耗盡，體力衰竭活活餓死。享年26歲。】',
              title: '糧盡人亡',
              subtitle: '壓縮餅乾與罐頭皆已耗盡',
            });
            return;
          }
        }
        setDialogueBlock('act3_choice_a');
      } else {
        setStats((prev) => ({
          ...prev,
          exhaustedDebuff: true,
        }));
        setDialogueBlock('act3_choice_b');
      }
      setDialogueIdx(0);
      setPhase('dialogue');
    },
    [save.authorParams.godMode, triggerEnding],
  );

  // Mini-game 4 Complete
  const handleQteMistake = useCallback(
    (dmg: number) => {
      applyDamage(dmg);
    },
    [applyDamage],
  );

  useEffect(() => {
    if (phase === 'minigame4_qte' && stats.hp <= 0 && !save.authorParams.godMode) {
      setMonochrome(false);
      triggerEnding('raider_defeat');
    }
  }, [phase, stats.hp, save.authorParams.godMode, triggerEnding]);

  const handleQteComplete = useCallback(
    (mistakes: number) => {
      setMonochrome(false);
      const hpNow = statsRef.current.hp;
      const failed = mistakes >= 4 || hpNow <= 0;
      if (!failed) {
        recordMiniGameScore('minigame4_qte', Math.max(200, 1000 - mistakes * 160));
      }
      if (arcadeReturn) {
        returnToArcadeHub();
        return;
      }
      if (failed && !save.authorParams.godMode) {
        if (mistakes >= 4) {
          triggerEnding('raider_defeat', {
            epitaph: '【死因：在未來視實戰 QTE 連擊中錯過 4 次，遭掠奪者鋼棍重擊倒地。享年26歲。】',
            title: '未來視失誤',
            subtitle: 'QTE 連擊錯過達 4 次上限',
          });
        } else {
          triggerEnding('raider_defeat');
        }
        return;
      }
      setDialogueBlock('act4_duel_intro');
      setDialogueIdx(0);
      setPhase('dialogue');
    },
    [arcadeReturn, recordMiniGameScore, returnToArcadeHub, save.authorParams.godMode, triggerEnding],
  );

  // Mini-game 4B: Real-time Posture & Parry Duel Complete
  const handleDuelComplete = useCallback(
    (result: { won: boolean; score: number; parries: number }) => {
      recordMiniGameScore('minigame4b_duel', result.score);
      if (arcadeReturn) {
        returnToArcadeHub();
        return;
      }
      if (!result.won && !save.authorParams.godMode) {
        triggerEnding('raider_defeat');
        return;
      }
      setDialogueBlock(result.parries >= 1 ? 'act4_win' : 'act4_bruised');
      setDialogueIdx(0);
      setPhase('dialogue');
    },
    [arcadeReturn, recordMiniGameScore, returnToArcadeHub, save.authorParams.godMode, triggerEnding],
  );

  // Mini-game 5A: Power Grid Circuit Complete
  const handlePowerComplete = useCallback(
    (score: number) => {
      recordMiniGameScore('minigame5a_power', score);
      if (arcadeReturn) {
        returnToArcadeHub();
        return;
      }
      setDialogueBlock('act5_filter_intro');
      setDialogueIdx(0);
      setPhase('dialogue');
    },
    [arcadeReturn, recordMiniGameScore, returnToArcadeHub],
  );

  // Mini-game 5B: Radiation Air Filter Complete
  const handleFilterComplete = useCallback(
    (result: {
      score: number;
      caught: number;
      missed: number;
      failed: boolean;
      usedSerum: boolean;
    }) => {
      if (!result.failed) {
        recordMiniGameScore('minigame5b_filter', result.score);
      }
      if (result.usedSerum) {
        setStats((prev) => ({
          ...prev,
          hasRadSerum: false,
          radiation: 0,
          radSealPercent: 0,
        }));
      }
      if (arcadeReturn) {
        returnToArcadeHub();
        return;
      }
      if (result.failed && !save.authorParams.godMode) {
        triggerEnding('tsunami_radiation', {
          epitaph:
            '【死因：核輻射空氣濾網連續失誤 3 次且無抗輻射血清，吸入致命輻射塵身亡。享年26歲。】',
          title: '濾網失守 · 致命核塵',
          subtitle: '過濾失敗達 3 次且無抗輻射血清',
        });
        return;
      }
      setStats((prev) => ({
        ...prev,
        radiation: result.usedSerum
          ? 0
          : Math.max(0, Math.min(100, prev.radiation + result.missed * 6 - result.caught * 3)),
      }));
      setDialogueBlock('act5_valve_intro');
      setDialogueIdx(0);
      setPhase('dialogue');
    },
    [arcadeReturn, recordMiniGameScore, returnToArcadeHub, save.authorParams.godMode, triggerEnding],
  );

  // Mini-game 5 Complete
  const handleValveComplete = useCallback(
    (success: boolean) => {
      if (success) recordMiniGameScore('minigame5_valve', 1000);
      if (arcadeReturn) {
        returnToArcadeHub();
        return;
      }
      if (!success && !save.authorParams.godMode) {
        triggerEnding('tsunami_radiation');
        return;
      }
      setStats((prev) => ({
        ...prev,
        radiation: 0,
        radSealPercent: 0,
      }));
      setDialogueBlock('act5_after');
      setDialogueIdx(0);
      setPhase('dialogue');
    },
    [arcadeReturn, recordMiniGameScore, returnToArcadeHub, save.authorParams.godMode, triggerEnding],
  );

  // Mini-game 1A: Signal Tune Complete
  const handleSignalComplete = useCallback(
    (result: SignalTuneResult) => {
      recordMiniGameScore('minigame1a_signal', result.score);
      if (arcadeReturn) {
        returnToArcadeHub();
        return;
      }
      setAct1Ledger((prev) => ({ ...prev, signalCash: result.earnedCash }));
      setDialogueBlock('act1_after_signal');
      setDialogueIdx(0);
      setPhase('dialogue');
    },
    [arcadeReturn, recordMiniGameScore, returnToArcadeHub],
  );

  // Mini-game 1B: News Fact-Check Complete
  const handleNewsComplete = useCallback(
    (result: NewsFactCheckResult) => {
      recordMiniGameScore('minigame1b_news', result.score);
      if (arcadeReturn) {
        returnToArcadeHub();
        return;
      }
      setAct1Ledger((prev) => ({ ...prev, newsCash: result.earnedCash }));
      setDialogueBlock('act1_shop_intro');
      setDialogueIdx(0);
      setPhase('dialogue');
    },
    [arcadeReturn, recordMiniGameScore, returnToArcadeHub],
  );

  // Mini-game 6A: Bunker Chill Check Complete
  const handleChillComplete = useCallback(
    (result: BunkerChillResult) => {
      if (!result.failed) {
        recordMiniGameScore('minigame6a_chill', result.score);
      }
      if (arcadeReturn) {
        returnToArcadeHub();
        return;
      }
      if (result.failed && !save.authorParams.godMode) {
        if (result.failReason === 'alarm') {
          triggerEnding('dehydration', {
            epitaph: '【死因：在安全檢核中連按 3 次黃色假警報，嚇到心律不整倒在防空洞裡。享年26歲。】',
            title: '假警報連環爆',
            subtitle: '點擊黃色假警報達 3 次上限',
          });
        } else {
          triggerEnding('dehydration', {
            epitaph: '【死因：在安全檢核中漏點 3 次紅色變異小強，防空洞全面失守。享年26歲。】',
            title: '小強入侵防空洞',
            subtitle: '漏點紅色小強達 3 次上限',
          });
        }
        return;
      }
      setDialogueBlock('act6_after_chill');
      setDialogueIdx(0);
      setPhase('dialogue');
    },
    [arcadeReturn, recordMiniGameScore, returnToArcadeHub, save.authorParams.godMode, triggerEnding],
  );

  const handleLaunchArcadeGame = useCallback(
    (game: ArcadeGameMeta) => {
      soundFX.systemDing();
      if (!arcadeReturn) {
        // Save non-minigame origin so closing ArcadeHub afterwards always returns cleanly
        if (phase === 'dialogue' || phase === 'choice_survivor' || phase === 'title') {
          arcadeOriginRef.current = { phase, act, dialogueBlock, dialogueIdx };
        } else {
          arcadeOriginRef.current = {
            phase: 'title',
            act: 1,
            dialogueBlock: 'act1_intro',
            dialogueIdx: 0,
          };
        }
      }
      resetTransientEffects();
      setOpenModal('none');
      setAct(game.act);
      setArcadeReturn(true);
      setBriefingClearedFor(null);
      setPhase(game.id);
    },
    [act, arcadeReturn, dialogueBlock, dialogueIdx, phase, resetTransientEffects],
  );

  // Act 6 Absurd Walk Trap (3 steps -> Pebble Slip -> Generator Corner -> Blood-red Ending!)
  const handleAct6Step = useCallback(() => {
    setWalkStep((prev) => {
      if (prev >= 4) return prev;
      const next = prev + 1;
      if (next < 3) {
        soundFX.footstep();
        return next;
      }
      if (next === 3) {
        // Step on pebble -> immediate slip & comical bonk!
        soundFX.slipAndBonk();
        window.setTimeout(() => {
          setWalkStep(4);
          setHitFlash(true);
        }, 520);
        window.setTimeout(() => {
          setHitFlash(false);
          triggerEnding('absurd_stone_true');
        }, 1250);
        return 3;
      }
      return next;
    });
  }, [triggerEnding]);

  const handleUpdateParams = (next: AuthorParams) => {
    setSave((prev) => ({ ...prev, authorParams: next }));
  };

  const handleUpdatePlayerName = (name: string) => {
    setSave((prev) => ({ ...prev, playerName: name.slice(0, 12) }));
  };

  const handleUpdateKeys = (keys: KeyBindings) => {
    setSave((prev) => ({ ...prev, keyBindings: keys }));
  };

  const handleResetSave = () => {
    setSave({ ...DEFAULT_SAVE });
    setOpenModal('none');
  };

  const handleUnlockAllEndings = () => {
    setSave((prev) => ({
      ...prev,
      unlockedEndings: Object.keys(ENDINGS) as EndingId[],
    }));
  };

  const activeEnding = endingId ? ENDINGS[endingId] : null;
  const totalEndings = Object.keys(ENDINGS).length;

  return (
    <div
      className={`relative w-screen h-screen overflow-hidden bg-[#0e1110] ${
        quakeIntensity > 0 ? 'animate-quake' : ''
      }`}
    >
      {/* Persistent Three.js 3D Scene Backdrop */}
      <Scene3D
        act={act}
        phase={phase}
        weather={effectiveWeather}
        foresightRed={foresightRed}
        quakeIntensity={quakeIntensity}
        monochrome={monochrome}
        waterLevelRatio={waterLevelRatio}
        valveProgress={valveProgress}
        valveJammed={valveJammed}
        walkStep={walkStep}
        hasStone={stats.hasStone}
        thirdPerson={false}
        suppliesDelivered={suppliesDelivered}
        timeOfDayOverride={save.authorParams.timeOfDayOverride}
      />

      {/* Hit / Impact Flash */}
      {hitFlash && (
        <div className="pointer-events-none fixed inset-0 z-40 bg-red-600/45 animate-hit-impact" />
      )}

      {/* Blackout Screen for Endings */}
      {blackout && (
        <div className="fixed inset-0 z-30 bg-black transition-opacity duration-700" />
      )}

      {/* Survival HUD — HIDDEN on Title, Ending, The End, and Act 6 Sleep Mode! */}
      {phase !== 'title' && phase !== 'ending' && phase !== 'the_end' && !systemSleeping && (
        <SurvivalHUD
          act={act}
          stats={{ ...stats, weather: effectiveWeather }}
          muted={save.muted}
          unlockedCount={save.unlockedEndings.length}
          totalEndings={totalEndings}
          supplyDrainSec={supplyDrainActive ? supplyDrainSec : undefined}
          onToggleMute={() => setSave((p) => ({ ...p, muted: !p.muted }))}
          onOpenArcade={() => setOpenModal('arcade')}
          onOpenGallery={() => setOpenModal('gallery')}
          onOpenSettings={() => setOpenModal('settings')}
          onOpenAuthor={() => setOpenModal('author')}
          onReturnTitle={returnToTitle}
        />
      )}

      {/* TITLE SCREEN */}
      {phase === 'title' && (
        <main className="relative z-10 w-full h-full overflow-y-auto overscroll-y-contain flex flex-col justify-between gap-8 px-6 py-7 sm:px-14 sm:py-10">
          <div className="flex items-center justify-between gap-4">
            <div className="font-display text-sm font-bold tracking-[0.26em] text-[#d98952]">
              廢土孤境 · 劇情模式
            </div>
            <div className="flex items-center gap-2">
              <a
                href="./"
                className="inline-flex items-center px-3.5 py-2 rounded-sm bg-[rgba(14,17,16,0.82)] border border-[rgba(148,140,122,0.34)] hover:border-[rgba(229,224,213,0.58)] text-xs font-medium tracking-[0.06em] text-[#cfc9bc] hover:text-[#e5e0d5] transition-colors whitespace-nowrap"
                title="返回模式封面"
              >
                <span>封面</span>
              </a>
              <a
                href="./?mode=survival"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-sm bg-[rgba(14,17,16,0.86)] border border-[rgba(148,140,122,0.36)] hover:border-[rgba(101,153,113,0.72)] text-xs font-medium tracking-[0.06em] text-[#e5e0d5] transition-colors whitespace-nowrap"
                title="切換至 3D 生存模式（廢土孤境）"
              >
                <ArrowLeftRight className="w-3.5 h-3.5 text-[#7ab587]" />
                <span>生存模式</span>
              </a>
              <button
                onClick={() => setOpenModal('author')}
                className="p-2 rounded-sm bg-[rgba(14,17,16,0.82)] border border-[rgba(148,140,122,0.34)] text-[#cfc9bc] hover:text-amber-400 hover:border-amber-400/45 transition-colors cursor-pointer"
                title="作者創造後台"
                aria-label="作者創造後台"
              >
                <KeyRound className="w-4 h-4" />
              </button>
              <button
                onClick={() => setSave((p) => ({ ...p, muted: !p.muted }))}
                className="p-2 rounded-sm bg-[rgba(14,17,16,0.82)] border border-[rgba(148,140,122,0.34)] text-[#cfc9bc] hover:text-[#e5e0d5] transition-colors cursor-pointer"
                aria-label={save.muted ? '開啟音效' : '靜音'}
              >
                {save.muted ? <VolumeX className="w-4 h-4 text-red-400" /> : <Volume2 className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="max-w-xl pb-8 sm:pb-12">
            <p className="text-[13px] font-medium tracking-[0.24em] text-[#d6cbb8] drop-shadow-[0_2px_10px_rgba(0,0,0,0.8)] mb-3.5">
              六幕互動式末世劇場 · 十四款生存試煉
            </p>
            <h1 className="font-display text-5xl sm:text-[4.25rem] font-black tracking-[0.08em] text-[#f0eadf] leading-[1.08] drop-shadow-[0_10px_32px_rgba(0,0,0,0.88)] mb-5">
              大災變紀元：
              <span className="block text-[#d98952] mt-1">未來視</span>
            </h1>
            <p className="text-[15px] sm:text-[17px] text-[#cfc9bc] leading-[1.75] tracking-[0.04em] max-w-md drop-shadow-[0_2px_14px_rgba(0,0,0,0.85)] mb-9">
              五月飆破四十度的午後，腦中響起末日倒數的電流聲。走過電波雜訊、洪水與廢墟，寫下屬於你的荒誕終局。
            </p>

            <div className="flex flex-wrap items-center gap-3.5 mb-3.5">
              <button
                onClick={() => {
                  setArcadeReturn(false);
                  setAct1Ledger({ signalCash: 0, newsCash: 0 });
                  startNewRun();
                }}
                className="inline-flex items-center justify-center gap-2.5 min-w-[176px] h-[52px] px-8 rounded-sm bg-[#c46838] hover:bg-[#d98952] border border-[#e3a272] text-[#191007] font-display font-bold text-[17px] tracking-[0.12em] shadow-[0_10px_26px_rgba(0,0,0,0.48)] transition-all hover:-translate-y-0.5 cursor-pointer whitespace-nowrap"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>開始第一幕</span>
              </button>
              <button
                onClick={() => setOpenModal('arcade')}
                className="inline-flex items-center justify-center gap-2 min-w-[176px] h-[52px] px-6 rounded-sm bg-[rgba(17,21,20,0.86)] hover:bg-[rgba(29,36,33,0.96)] border border-[rgba(229,224,213,0.42)] hover:border-[rgba(204,118,68,0.8)] text-[#e5e0d5] font-display font-semibold text-[15px] tracking-[0.08em] shadow-[0_10px_26px_rgba(0,0,0,0.42)] transition-all hover:-translate-y-0.5 cursor-pointer whitespace-nowrap"
              >
                <Gamepad2 className="w-4 h-4 text-[#94c09d]" />
                <span>生存試煉場（14）</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-5 pt-1 text-[13px] tracking-[0.06em] text-[#cfc9bc]">
              <button
                onClick={() => setOpenModal('gallery')}
                className="inline-flex items-center gap-1.5 hover:text-[#f0eadf] transition-colors cursor-pointer whitespace-nowrap"
              >
                <BookOpen className="w-3.5 h-3.5 text-[#d98952]" />
                <span>
                  章節與結局（{save.unlockedEndings.length}/{totalEndings}）
                </span>
              </button>
              <span className="text-[#696f69]" aria-hidden="true">·</span>
              <button
                onClick={() => setOpenModal('settings')}
                className="inline-flex items-center gap-1.5 hover:text-[#f0eadf] transition-colors cursor-pointer whitespace-nowrap"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-[#9aa09a]" />
                <span>按鍵與設定</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[rgba(148,140,122,0.24)] text-[12.5px] tracking-[0.05em] text-[#b5b0a4]">
            <span>支援鍵盤與滑鼠觸控 · Esc 關閉選單</span>
            <span className="font-mono-num">已體驗 {save.totalRuns} 局</span>
          </div>
        </main>
      )}

      {/* DIALOGUE PHASE */}
      {phase === 'dialogue' && resolvedCurrentLine && !showNamePrompt && !showWarmReminder && (
        <DialogueBox
          line={resolvedCurrentLine}
          isLastInBlock={dialogueIdx + 1 >= currentLines.length}
          onAdvance={handleAdvanceDialogue}
        />
      )}

      {/* UNIVERSAL PRE-GAME BRIEFING GATE (shown BEFORE every mini-game starts!) */}
      {phase in MINIGAME_BRIEFINGS && briefingClearedFor !== phase && (
        <MiniGameBriefing
          briefing={MINIGAME_BRIEFINGS[phase as keyof typeof MINIGAME_BRIEFINGS]}
          isArcade={arcadeReturn}
          onStart={() => {
            soundFX.systemDing();
            setBriefingClearedFor(phase);
          }}
          onBack={arcadeReturn ? returnToArcadeHub : undefined}
        />
      )}

      {/* MINI-GAME 1A: Signal Waveform Tune */}
      {phase === 'minigame1a_signal' && briefingClearedFor === phase && (
        <Act1SignalTuneGame
          difficulty="standard"
          freezeTimers={save.authorParams.freezeTimers}
          isArcade={arcadeReturn}
          onComplete={handleSignalComplete}
        />
      )}

      {/* MINI-GAME 1B: News Fact-Check */}
      {phase === 'minigame1b_news' && briefingClearedFor === phase && (
        <Act1NewsFactCheckGame
          signalCash={act1Ledger.signalCash}
          isArcade={arcadeReturn}
          onComplete={handleNewsComplete}
        />
      )}

      {/* MINI-GAME 1: Online Shopping Rush */}
      {phase === 'minigame1_shop' && briefingClearedFor === phase && (
        <Act1ShopGame
          difficulty="standard"
          freezeTimers={save.authorParams.freezeTimers}
          infiniteBudget={save.authorParams.infiniteBudget}
          startingBudget={
            arcadeReturn
              ? 5020
              : Math.min(5020, act1Ledger.signalCash + act1Ledger.newsCash)
          }
          budgetSourceLabel={
            arcadeReturn
              ? '試煉練習預算'
              : `調頻 $${act1Ledger.signalCash.toLocaleString()} + 情報 $${act1Ledger.newsCash.toLocaleString()}`
          }
          onComplete={handleShopComplete}
        />
      )}

      {/* MINI-GAME 2: Backpack Tetris */}
      {phase === 'minigame2_backpack' && briefingClearedFor === phase && (
        <Act2BackpackGame
          cart={shopCart}
          difficulty="standard"
          freezeTimers={save.authorParams.freezeTimers}
          onWaterChange={setWaterLevelRatio}
          onComplete={handleBackpackComplete}
        />
      )}

      {/* MINI-GAME 2B: Flood Stairwell Escape Dodger */}
      {phase === 'minigame2b_climb' && briefingClearedFor === phase && (
        <Act2FloodEscapeGame
          difficulty="standard"
          freezeTimers={save.authorParams.freezeTimers}
          playerName={effectivePlayerName}
          onComplete={handleClimbComplete}
        />
      )}

      {/* MINI-GAME 3: Supermarket Ruin Loot */}
      {phase === 'minigame3_ruin' && briefingClearedFor === phase && (
        <Act3RuinGame
          difficulty="standard"
          freezeTimers={save.authorParams.freezeTimers}
          onComplete={handleRuinComplete}
        />
      )}

      {/* MINI-GAME 3B: Pharmacy Safe Lockpick & Deduction */}
      {phase === 'minigame3b_lockpick' && briefingClearedFor === phase && (
        <Act3LockpickGame
          difficulty="standard"
          onComplete={handleLockpickComplete}
        />
      )}

      {/* MINI-GAME 3C: Campfire Cooking & Boiling */}
      {phase === 'minigame3c_campfire' && briefingClearedFor === phase && (
        <Act3CampfireCookGame onComplete={handleCampfireComplete} />
      )}

      {/* ACT 3 INTERACTIVE SURVIVOR CHOICE */}
      {phase === 'choice_survivor' && (
        <SurvivorChoiceOverlay onChoose={handleSurvivorChoice} />
      )}

      {/* MINI-GAME 4: Foresight QTE */}
      {phase === 'minigame4_qte' && briefingClearedFor === phase && (
        <Act4QteGame
          difficulty="standard"
          exhaustedDebuff={stats.exhaustedDebuff}
          oneHitWin={save.authorParams.oneHitWin}
          freezeTimers={save.authorParams.freezeTimers}
          onMonochromeChange={setMonochrome}
          onMistake={handleQteMistake}
          onComplete={handleQteComplete}
        />
      )}

      {/* MINI-GAME 4B: Real-Time Posture & Parry Duel */}
      {phase === 'minigame4b_duel' && briefingClearedFor === phase && (
        <Act4CombatDuelGame
          difficulty="standard"
          oneHitWin={save.authorParams.oneHitWin}
          playerName={effectivePlayerName}
          onComplete={handleDuelComplete}
        />
      )}

      {/* MINI-GAME 5A: Power Grid Wire Puzzle */}
      {phase === 'minigame5a_power' && briefingClearedFor === phase && (
        <Act5PowerGridGame onComplete={handlePowerComplete} />
      )}

      {/* MINI-GAME 5B: Nuclear Radiation Air Filter */}
      {phase === 'minigame5b_filter' && briefingClearedFor === phase && (
        <Act5RadFilterGame
          difficulty="standard"
          hasRadSerum={stats.hasRadSerum}
          onComplete={handleFilterComplete}
        />
      )}

      {/* MINI-GAME 5: Tsunami Hydraulic Valve */}
      {phase === 'minigame5_valve' && briefingClearedFor === phase && (
        <Act5ValveGame
          difficulty="standard"
          hasLubricant={stats.hasLubricant}
          freezeTimers={save.authorParams.freezeTimers}
          onValveChange={(prog, jam) => {
            setValveProgress(prog);
            setValveJammed(jam);
          }}
          onRadiationTick={(rad) => {
            setStats((prev) => ({
              ...prev,
              radiation: rad,
              radSealPercent: prev.hasGasMask ? Math.min(25, rad * 0.28) : Math.min(45, rad * 0.48),
            }));
          }}
          onComplete={handleValveComplete}
        />
      )}

      {/* MINI-GAME 6A: Celebratory Bunker Chill Check */}
      {phase === 'minigame6a_chill' && briefingClearedFor === phase && (
        <Act6BunkerChillGame onComplete={handleChillComplete} />
      )}

      {/* ACT 6: Minimalist Sleep-Mode Walk Trap (ALL Survival UI Hidden!) */}
      {phase === 'act6_walk' && (
        <Act6WalkPrompt
          walkStep={walkStep}
          hasStone={stats.hasStone}
          onStep={handleAct6Step}
        />
      )}

      {/* ENDING / BLOOD-RED DEATH SCREEN */}
      {phase === 'ending' && activeEnding && (
        <div className="fixed inset-0 z-40 flex flex-col items-center overflow-y-auto overscroll-y-contain p-6 py-10 text-center bg-[#0a0c0b]">
          <div className="my-auto max-w-2xl animate-death-reveal">
            <div className="text-xs font-mono-num text-red-400/90 tracking-[0.2em] mb-3">
              {activeEnding.code} · {activeEnding.ageText}
            </div>
            <h2 className="text-2xl sm:text-4xl font-black text-red-500 leading-snug mb-6">
              {deathOverride?.epitaph ?? activeEnding.epitaph}
            </h2>
            <p className="text-lg font-bold text-[#e5e0d5] mb-2">
              {deathOverride?.title ?? activeEnding.title}
            </p>
            <p className="text-sm text-slate-400 mb-8">
              {deathOverride
                ? deathOverride.subtitle
                : activeEnding.id === 'absurd_stone_true' && stats.hasStone
                  ? '隱藏彩蛋觸發：你在第三幕順手塞進背包的「神秘小石頭」，在最得意的一刻滾出來完成了致命一擊。'
                  : activeEnding.subtitle}
            </p>

            <div className="flex flex-wrap items-center justify-center gap-3">
              {activeEnding.id === 'absurd_stone_true' && (
                <button
                  onClick={() => {
                    soundFX.uiClick();
                    setPhase('the_end');
                  }}
                  className="flex items-center gap-2 px-7 py-3 rounded-md bg-[#c46838] hover:bg-[#d98952] text-[#191007] font-bold text-sm transition-colors cursor-pointer"
                >
                  <span>前往終幕 · The End</span>
                </button>
              )}
              <button
                onClick={startNewRun}
                className="flex items-center gap-2 px-6 py-3 rounded-md bg-red-600 hover:bg-red-500 text-[#e5e0d5] font-bold text-sm cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>重新挑戰第一幕</span>
              </button>
              <button
                onClick={() => enterAct(act)}
                className="px-5 py-3 rounded-md bg-white/5 hover:bg-white/20 text-[#e5e0d5] font-semibold text-sm cursor-pointer"
              >
                重試本幕（{ACT_META[act].number}）
              </button>
              <button
                onClick={() => {
                  setBlackout(false);
                  setOpenModal('gallery');
                }}
                className="px-5 py-3 rounded-md border border-[rgba(148,140,122,0.4)] text-slate-200 hover:bg-white/5 font-semibold text-sm cursor-pointer"
              >
                查看結局圖鑑（{save.unlockedEndings.length}/{totalEndings}）
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DEDICATED FINAL "THE END" PAGE */}
      {phase === 'the_end' && (
        <div className="fixed inset-0 z-40 flex flex-col items-center overflow-y-auto overscroll-y-contain p-6 py-10 text-center bg-black">
          <div className="my-auto max-w-xl w-full animate-death-reveal">
            <div className="text-xs font-mono-num text-amber-400/90 tracking-[0.28em] mb-5">
              《大災變紀元：未來視》
            </div>
            <h1 className="font-display text-6xl sm:text-8xl font-black tracking-[0.06em] text-[#e5e0d5] mb-6">
              The End
            </h1>
            <div className="w-24 h-px bg-[#c46838]/75 mx-auto mb-6" />
            <p className="text-sm sm:text-base text-slate-300 leading-relaxed mb-8">
              你挺過了乾旱、洪水、地震、暴徒、海嘯與核輻射，
              <br />
              最終敗給了命運安排的一顆小石頭。感謝遊玩！
            </p>

            <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs font-mono-num text-slate-400 pb-8 mb-8 border-b border-[rgba(148,140,122,0.28)]">
              <span>
                解鎖結局 <strong className="text-[#e5e0d5]">{save.unlockedEndings.length}/{totalEndings}</strong>
              </span>
              <span>
                累積局數 <strong className="text-[#e5e0d5]">{save.totalRuns}</strong>
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                onClick={startNewRun}
                className="flex items-center gap-2 px-6 py-3 rounded-md bg-[#c46838] hover:bg-[#d98952] text-[#191007] font-bold text-sm transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>重新挑戰第一幕</span>
              </button>
              <button
                onClick={() => {
                  setBlackout(false);
                  setOpenModal('gallery');
                }}
                className="flex items-center gap-2 px-5 py-3 rounded-md bg-white/5 hover:bg-white/20 text-[#e5e0d5] font-semibold text-sm transition-colors cursor-pointer"
              >
                <BookOpen className="w-4 h-4 text-amber-400" />
                <span>結局圖鑑</span>
              </button>
              <button
                onClick={() => {
                  setBlackout(false);
                  setOpenModal('arcade');
                }}
                className="flex items-center gap-2 px-5 py-3 rounded-md bg-white/5 hover:bg-white/20 text-[#e5e0d5] font-semibold text-sm transition-colors cursor-pointer"
              >
                <Gamepad2 className="w-4 h-4 text-emerald-300" />
                <span>生存試煉場</span>
              </button>
              <button
                onClick={returnToTitle}
                className="px-5 py-3 rounded-md border border-[rgba(148,140,122,0.4)] text-[#cfc9bc] hover:text-[#e5e0d5] hover:bg-white/5 font-semibold text-sm transition-colors cursor-pointer"
              >
                返回標題畫面
              </button>
              <a
                href="./?mode=survival"
                className="px-5 py-3 rounded-md border border-[rgba(101,153,113,0.48)] bg-[rgba(17,31,21,0.88)] text-[#d8e6da] hover:bg-[#1c3022] font-semibold text-sm transition-colors"
              >
                生存模式
              </a>
            </div>
          </div>
        </div>
      )}

      {/* MODALS */}
      {openModal === 'arcade' && (
        <ArcadeHubModal
          miniGameScores={save.miniGameScores}
          onPlay={handleLaunchArcadeGame}
          onClose={() => setOpenModal('none')}
        />
      )}

      {openModal === 'gallery' && (
        <GalleryModal
          unlockedEndings={save.unlockedEndings}
          onClose={() => setOpenModal('none')}
          onJumpToAct={(target) => {
            setArcadeReturn(false);
            setOpenModal('none');
            enterAct(target);
          }}
        />
      )}

      {openModal === 'settings' && (
        <SettingsModal
          playerName={save.playerName}
          bgmVolume={save.bgmVolume}
          keyBindings={save.keyBindings}
          onChangePlayerName={handleUpdatePlayerName}
          onChangeBgmVolume={(v) => setSave((prev) => ({ ...prev, bgmVolume: v }))}
          onChangeKeys={handleUpdateKeys}
          onResetSave={handleResetSave}
          onClose={() => setOpenModal('none')}
        />
      )}

      {openModal === 'author' && (
        <AuthorModal
          passwordHash={save.authorPasswordHash}
          params={save.authorParams}
          onUpdateParams={handleUpdateParams}
          onUpdatePasswordHash={(hash) =>
            setSave((prev) => ({ ...prev, authorPasswordHash: hash }))
          }
          onJumpToAct={(target) => {
            setOpenModal('none');
            enterAct(target);
          }}
          onRefillStats={() => {
            setStats((prev) => ({
              ...prev,
              hp: prev.maxHp,
              ghostHp: prev.maxHp,
              shield: 25,
              hunger: 100,
              thirst: 100,
              stamina: 100,
              radiation: 0,
              radSealPercent: 0,
              wetness: 0,
              ospReady: true,
              ospCooldown: 0,
              exhaustedDebuff: false,
            }));
          }}
          onUnlockAllEndings={handleUnlockAllEndings}
          onClose={() => setOpenModal('none')}
        />
      )}
      {/* STARTUP PROTAGONIST NAME MODAL */}
      {showNamePrompt && (
        <div
          className="fixed inset-0 z-50 flex justify-center overflow-y-auto overscroll-y-contain p-4 py-6 bg-black/75"
          role="dialog"
          aria-modal="true"
          aria-labelledby="player-name-prompt-title"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              soundFX.uiClick();
              handleUpdatePlayerName(draftPlayerName.trim() || '林默');
              setShowNamePrompt(false);
              setShowWarmReminder(true);
            }}
            className="my-auto w-full max-w-md rounded-md bg-[#111514] border border-[rgba(204,118,68,0.48)] shadow-2xl p-6 sm:p-8 text-slate-100"
          >
            <h2
              id="player-name-prompt-title"
              className="font-display text-2xl sm:text-3xl font-black text-amber-400 text-center tracking-[0.14em] mb-3"
            >
              設定主角姓名
            </h2>
            <p className="text-sm text-slate-400 text-center mb-6">
              請輸入你的主角名稱（留空將預設為「林默」，最多 12 字）
            </p>
            <input
              type="text"
              value={draftPlayerName}
              maxLength={12}
              autoFocus
              onChange={(e) => setDraftPlayerName(e.target.value)}
              placeholder="輸入主角姓名（預設：林默）"
              className="w-full px-4 py-3 rounded-md bg-black/50 border border-[rgba(148,140,122,0.4)] focus:border-amber-400 focus:outline-none text-base font-bold text-[#e5e0d5] text-center placeholder:text-slate-500 placeholder:font-normal mb-6"
            />
            <button
              type="submit"
              className="w-full py-3.5 rounded-md bg-[#c46838] hover:bg-[#d98952] text-[#191007] font-bold text-base transition-colors cursor-pointer"
            >
              確定，進入下一步
            </button>
          </form>
        </div>
      )}

      {/* STARTUP WARM REMINDER MODAL */}
      {showWarmReminder && !showNamePrompt && (
        <div
          className="fixed inset-0 z-50 flex justify-center overflow-y-auto overscroll-y-contain p-4 py-6 bg-black/75"
          role="dialog"
          aria-modal="true"
          aria-labelledby="warm-reminder-title"
        >
          <div className="my-auto w-full max-w-lg rounded-md bg-[#111514] border border-[rgba(204,118,68,0.48)] shadow-2xl p-6 sm:p-8 text-slate-100">
            <h2
              id="warm-reminder-title"
              className="font-display text-2xl sm:text-3xl font-black text-amber-400 text-center tracking-[0.2em] mb-6"
            >
              溫馨提醒
            </h2>
            <div className="space-y-4 text-base sm:text-lg leading-relaxed text-slate-100 mb-8">
              <p>1.每個小遊戲前的說明與提示，請一定要看，很重要！！！</p>
              <p>2.基礎生存物資請一定要買足夠！！！</p>
              <p>3.請盡情享受遊戲吧！！！</p>
            </div>
            <button
              onClick={() => {
                soundFX.uiClick();
                setShowWarmReminder(false);
              }}
              className="w-full py-3.5 rounded-md bg-[#c46838] hover:bg-[#d98952] text-[#191007] font-bold text-base transition-colors cursor-pointer"
            >
              我知道了，開始遊戲
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
