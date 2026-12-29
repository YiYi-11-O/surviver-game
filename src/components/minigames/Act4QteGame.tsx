import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Eye,
  Shield,
  Sword,
  Zap,
} from 'lucide-react';
import qteAmbushArt from '../../assets/images/act4_qte_ambush_1798473221086.jpg';
import { soundFX } from '../../game/audio';
import type { DifficultyMode, QteStep } from '../../game/types';
import {
  CombatStage,
  type EnemyKind,
  type EnemyPose,
  type PlayerPose,
  type VfxKind,
} from './CombatStage';

interface Act4QteGameProps {
  difficulty: DifficultyMode;
  exhaustedDebuff: boolean;
  oneHitWin: boolean;
  freezeTimers: boolean;
  onMonochromeChange: (on: boolean) => void;
  onMistake: (damage: number) => void;
  onComplete: (mistakes: number) => void;
}

type QteKey = QteStep['key'];

const QTE_KEY_META: Record<QteKey, { keyLabel: string; icon: QteStep['icon'] }> = {
  ArrowLeft: { keyLabel: '←', icon: 'move-left' },
  ArrowRight: { keyLabel: '→', icon: 'shield' },
  ArrowUp: { keyLabel: '↑', icon: 'arrow-up' },
  ArrowDown: { keyLabel: '↓', icon: 'arrow-down' },
  Space: { keyLabel: 'Space', icon: 'zap' },
};

const ALL_QTE_KEYS: QteKey[] = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'];

const QTE_MOVE_POOLS: Record<
  EnemyKind,
  Record<QteKey, Array<{ action: string; enemyAction: string }>>
> = {
  knife: {
    ArrowLeft: [
      { action: '閃避', enemyAction: '突刺刀刃直逼左肩' },
      { action: '側閃快刀', enemyAction: '從左翼高速直劈' },
      { action: '閃開偷襲', enemyAction: '死角竄出連續戳刺' },
    ],
    ArrowRight: [
      { action: '格擋反擊', enemyAction: '右側反手快刀偷襲' },
      { action: '彈開刀鋒', enemyAction: '背後暴起快刀補刀' },
      { action: '架開短刃', enemyAction: '刁鑽斜刺鎖定胸口' },
    ],
    ArrowUp: [
      { action: '跳躍避刺', enemyAction: '貼地低斬掃向腳踝' },
      { action: '躍起反踢', enemyAction: '滑步伏身試圖割筋' },
    ],
    ArrowDown: [
      { action: '滑步穿檔', enemyAction: '雙刃交叉剪擊頸部' },
      { action: '低身閃刃', enemyAction: '高速橫削逼近咽喉' },
    ],
    Space: [
      { action: '掃堂腿', enemyAction: '重心前傾露下盤破綻' },
      { action: '旋風掃腿', enemyAction: '收刀蓄勢暴露站位空門' },
    ],
  },
  bruiser: {
    ArrowLeft: [
      { action: '側身閃砸', enemyAction: '鐵釘重錘直落肩頭' },
      { action: '疾步避撞', enemyAction: '側身發動猛虎衝撞' },
    ],
    ArrowRight: [
      { action: '側盾架開', enemyAction: '蓄力右鉤拳重擊' },
      { action: '彈開釘棒', enemyAction: '從右側包夾重砸' },
    ],
    ArrowUp: [
      { action: '轉身飛踢', enemyAction: '低頭準備鐵壁衝撞' },
      { action: '騰空踢膝', enemyAction: '撲倒前衝封鎖退路' },
      { action: '飛踢壓制', enemyAction: '挺身衝撞掩護隊友' },
    ],
    ArrowDown: [
      { action: '低身卸力', enemyAction: '鐵釘狼牙棒橫掃頭部' },
      { action: '貼地滑閃', enemyAction: '雙臂合抱鐵壁撲擊' },
    ],
    Space: [
      { action: '補腳震退', enemyAction: '踉蹌露出胸口破綻' },
      { action: '重腳破防', enemyAction: '揮棒落空重心不穩' },
    ],
  },
  boss: {
    ArrowLeft: [
      { action: '側身閃砸', enemyAction: '怒吼後高舉縱劈重砸' },
      { action: '側閃連擊', enemyAction: '瘋狂二連縱劈壓迫' },
    ],
    ArrowRight: [
      { action: '格擋反震', enemyAction: '反手突刺逼退防線' },
      { action: '奪棍反擊', enemyAction: '孤注一擲奮力突刺' },
    ],
    ArrowUp: [
      { action: '凌空反踢', enemyAction: '貼地橫掃絆倒攻擊' },
      { action: '飛身壓制', enemyAction: '壓低重心蓄力猛衝' },
    ],
    ArrowDown: [
      { action: '俯身躲棍', enemyAction: '鋼管橫掃直削太陽穴' },
      { action: '低身卸棍', enemyAction: '絕望狂暴鋼管橫掃' },
    ],
    Space: [
      { action: '重腳踹胸', enemyAction: '喘息收棍露出空門' },
      { action: '終結重擊', enemyAction: '陣型瓦解全線崩潰' },
      { action: '奪棍終結', enemyAction: '絕地反撲暴露破綻' },
    ],
  },
};

const ENEMY_DISPLAY_NAMES: Record<EnemyKind, string[]> = {
  knife: ['瘦子小弟'],
  bruiser: ['胖子小弟'],
  boss: ['光頭頭目'],
};

function pickRandom<T>(items: T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

function shuffle<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function pickNextQteKey(recent: QteKey[]): QteKey {
  const last = recent[recent.length - 1];
  const prev = recent[recent.length - 2];
  // Avoid immediate repeats; strongly prefer keys not used in the last 2 moves.
  const fresh = ALL_QTE_KEYS.filter((k) => k !== last && k !== prev);
  if (fresh.length > 0 && Math.random() < 0.85) {
    return pickRandom(fresh);
  }
  const nonRepeat = ALL_QTE_KEYS.filter((k) => k !== last);
  return pickRandom(nonRepeat);
}

function buildRandomRounds(difficulty: DifficultyMode): QteStep[][] {
  const openers = shuffle<EnemyKind>(['knife', 'bruiser']);
  const roundDefs: Array<{ count: number; pool: EnemyKind[]; finisherSquad?: boolean }> = [
    { count: 4, pool: [openers[0]] },
    { count: 4, pool: [openers[1]] },
    { count: 5, pool: ['knife', 'bruiser'] },
    { count: 4, pool: ['boss'] },
    { count: 5, pool: ['knife', 'bruiser', 'boss'], finisherSquad: true },
  ];
  if (difficulty === 'hardcore') {
    roundDefs.push({ count: 5, pool: ['knife', 'bruiser', 'boss'], finisherSquad: true });
  }

  const runSeed = Math.floor(Math.random() * 1e6).toString(36);
  const recentKeys: QteKey[] = [];

  return roundDefs.map((def, rIdx) => {
    const steps: QteStep[] = [];
    let lastEnemy: EnemyKind | null = null;

    for (let sIdx = 0; sIdx < def.count; sIdx += 1) {
      const key = pickNextQteKey(recentKeys);
      recentKeys.push(key);

      let enemyKind: EnemyKind;
      if (def.pool.length === 1) {
        enemyKind = def.pool[0];
      } else {
        const candidates = def.pool.filter((e) => e !== lastEnemy);
        enemyKind = pickRandom(candidates.length > 0 ? candidates : def.pool);
      }
      lastEnemy = enemyKind;

      const movePool = QTE_MOVE_POOLS[enemyKind][key];
      const chosen = pickRandom(movePool);
      const isFinalStep = def.finisherSquad && sIdx === def.count - 1;
      const meta = QTE_KEY_META[key];

      steps.push({
        id: `q-${runSeed}-r${rIdx}-s${sIdx}`,
        key,
        keyLabel: meta.keyLabel,
        action: isFinalStep && key === 'Space' ? '終結重擊' : chosen.action,
        enemyName: isFinalStep
          ? '掠奪者小隊'
          : pickRandom(ENEMY_DISPLAY_NAMES[enemyKind]),
        enemyAction: chosen.enemyAction,
        icon: isFinalStep && key === 'Space' ? 'sword' : meta.icon,
      });
    }
    return steps;
  });
}

/**
 * Ultra-fast progressive reaction time curve (longer -> shorter) across all rounds.
 */
function getStepDuration(
  globalIdx: number,
  totalSteps: number,
  difficulty: DifficultyMode,
  exhaustedDebuff: boolean,
): number {
  const start = difficulty === 'hardcore' ? 1.25 : 1.5;
  const end = difficulty === 'hardcore' ? 0.42 : 0.52;
  const t = totalSteps <= 1 ? 0 : Math.min(1, globalIdx / (totalSteps - 1));
  const raw = start + (end - start) * Math.pow(t, 0.85);
  const adjusted = exhaustedDebuff ? raw * 0.85 : raw;
  return +Math.max(0.38, adjusted).toFixed(2);
}

function getEnemyKindForStep(step: QteStep): EnemyKind {
  if (step.enemyName.includes('瘦子')) return 'knife';
  if (step.enemyName.includes('胖子')) return 'bruiser';
  return 'boss';
}

function getPlayerPoseForKey(key: string): PlayerPose {
  switch (key) {
    case 'ArrowLeft':
      return 'dodge';
    case 'Space':
      return 'sweep';
    case 'ArrowRight':
      return 'parry';
    case 'ArrowUp':
      return 'kick';
    case 'ArrowDown':
      return 'duck';
    default:
      return 'attack1';
  }
}

export function Act4QteGame({
  difficulty,
  exhaustedDebuff,
  oneHitWin,
  freezeTimers,
  onMonochromeChange,
  onMistake,
  onComplete,
}: Act4QteGameProps) {
  const rounds = useMemo(() => buildRandomRounds(difficulty), [difficulty]);
  const totalSteps = useMemo(
    () => rounds.reduce((sum, r) => sum + r.length, 0),
    [rounds],
  );
  const roundOffsets = useMemo(() => {
    const offsets: number[] = [];
    let acc = 0;
    for (const r of rounds) {
      offsets.push(acc);
      acc += r.length;
    }
    return offsets;
  }, [rounds]);

  const MAX_MISTAKES = 4;
  const [roundIdx, setRoundIdx] = useState(0);
  const [stage, setStage] = useState<'preview' | 'ready' | 'play' | 'round_clear' | 'done'>('preview');
  const [previewIdx, setPreviewIdx] = useState(0);
  const [stepIdx, setStepIdx] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [combo, setCombo] = useState(0);
  const [flash, setFlash] = useState<'hit' | 'miss' | null>(null);

  const currentRound = rounds[roundIdx] ?? rounds[0];
  const currentRoundDurations = useMemo(
    () =>
      currentRound.map((_, idx) =>
        getStepDuration(roundOffsets[roundIdx] + idx, totalSteps, difficulty, exhaustedDebuff),
      ),
    [currentRound, roundOffsets, roundIdx, totalSteps, difficulty, exhaustedDebuff],
  );

  const [stepTimer, setStepTimer] = useState(currentRoundDurations[0] ?? 4.8);

  // Visual combat stage state
  const [playerPose, setPlayerPose] = useState<PlayerPose>('idle');
  const [enemyPose, setEnemyPose] = useState<EnemyPose>('windup');
  const [vfx, setVfx] = useState<{ kind: VfxKind; id: number } | null>(null);
  const [callout, setCallout] = useState<{ text: string; color: string; id: number } | null>(null);
  const [shakeKey, setShakeKey] = useState(0);

  const mistakesRef = useRef(0);
  const doneRef = useRef(false);
  const handleInputRef = useRef<(code: string) => void>(() => {});
  const poseTimerRef = useRef<number | null>(null);
  const previewEndTimerRef = useRef<number | null>(null);
  const finishTimerRef = useRef<number | null>(null);
  const fxSeqRef = useRef(0);
  const nextFxId = () => ++fxSeqRef.current;

  const activeDuration = currentRoundDurations[stepIdx] ?? currentRoundDurations[0] ?? 4.8;
  const firstOverallDuration = getStepDuration(0, totalSteps, difficulty, exhaustedDebuff);
  const lastOverallDuration = getStepDuration(totalSteps - 1, totalSteps, difficulty, exhaustedDebuff);

  // Sync monochrome foresight filter with backdrop during each round's preview
  useEffect(() => {
    onMonochromeChange(stage === 'preview');
    return () => onMonochromeChange(false);
  }, [stage, onMonochromeChange]);

  useEffect(() => {
    return () => {
      if (poseTimerRef.current) window.clearTimeout(poseTimerRef.current);
      if (previewEndTimerRef.current) window.clearTimeout(previewEndTimerRef.current);
      if (finishTimerRef.current) window.clearTimeout(finishTimerRef.current);
    };
  }, []);

  // Phase A: Round foresight monochrome preview sequence (side effects kept outside state updaters)
  useEffect(() => {
    if (stage !== 'preview') return;
    let localIdx = 0;
    setPreviewIdx(0);
    setEnemyPose('windup');
    setPlayerPose('idle');
    soundFX.foresightFlash();
    const interval = window.setInterval(() => {
      if (localIdx + 1 >= currentRound.length) {
        window.clearInterval(interval);
        if (previewEndTimerRef.current) window.clearTimeout(previewEndTimerRef.current);
        previewEndTimerRef.current = window.setTimeout(() => setStage('ready'), 420);
        return;
      }
      localIdx += 1;
      soundFX.uiClick();
      setPreviewIdx(localIdx);
    }, 680);
    return () => {
      window.clearInterval(interval);
      if (previewEndTimerRef.current) {
        window.clearTimeout(previewEndTimerRef.current);
        previewEndTimerRef.current = null;
      }
    };
  }, [stage, roundIdx, currentRound.length]);

  // Animate preview counter pose halfway through each preview step
  useEffect(() => {
    if (stage !== 'preview') return;
    const step = currentRound[previewIdx];
    if (!step) return;
    setEnemyPose('windup');
    setPlayerPose('idle');
    const t = window.setTimeout(() => {
      setEnemyPose('strike');
      setPlayerPose(getPlayerPoseForKey(step.key));
      setVfx({ kind: step.key === 'ArrowRight' ? 'parry' : 'counter', id: nextFxId() });
    }, 300);
    return () => window.clearTimeout(t);
  }, [stage, previewIdx, currentRound]);

  // Phase B: Brief breathing cue before round starts
  useEffect(() => {
    if (stage !== 'ready') return;
    setPlayerPose('idle');
    setEnemyPose('idle');
    setStepIdx(0);
    setStepTimer(currentRoundDurations[0] ?? 1.5);
    setCallout({
      text: roundIdx === 0 ? '彩色實戰開始！' : `第 ${roundIdx + 1} 回合開始！`,
      color: '#ffe69a',
      id: nextFxId(),
    });
    const t = window.setTimeout(() => {
      setEnemyPose('windup');
      setStage('play');
    }, 420);
    return () => window.clearTimeout(t);
  }, [stage, roundIdx, currentRoundDurations]);

  // Phase C: Transition between rounds
  useEffect(() => {
    if (stage !== 'round_clear') return;
    const t = window.setTimeout(() => {
      setRoundIdx((r) => r + 1);
      setStepIdx(0);
      setPreviewIdx(0);
      setStage('preview');
    }, 520);
    return () => window.clearTimeout(t);
  }, [stage]);

  // Phase D: Active timer per step (smooth 25ms tick for ultra-fast reaction precision)
  useEffect(() => {
    if (stage !== 'play' || freezeTimers) return;
    const duration = currentRoundDurations[stepIdx] ?? 1.5;
    let remaining = duration;
    let triggered = false;
    setStepTimer(duration);
    setEnemyPose('windup');
    const t = window.setInterval(() => {
      remaining = Math.max(0, +(remaining - 0.025).toFixed(3));
      setStepTimer(remaining);
      if (remaining <= 0 && !triggered) {
        triggered = true;
        window.clearInterval(t);
        handleInputRef.current('TIMEOUT');
      }
    }, 25);
    return () => window.clearInterval(t);
  }, [stage, stepIdx, roundIdx, freezeTimers, currentRoundDurations]);

  const handleInput = (code: string) => {
    if (stage !== 'play' || doneRef.current) return;
    const expected = currentRound[stepIdx];
    if (!expected) return;
    const isCorrect =
      oneHitWin ||
      code === expected.key ||
      (expected.key === 'Space' && code === 'Space') ||
      (expected.key === 'ArrowLeft' && code === 'KeyA') ||
      (expected.key === 'ArrowRight' && code === 'KeyD') ||
      (expected.key === 'ArrowUp' && code === 'KeyW') ||
      (expected.key === 'ArrowDown' && code === 'KeyS');

    let nextMistakes = mistakesRef.current;
    if (isCorrect) {
      soundFX.qteSuccess();
      setFlash('hit');
      setCombo((c) => c + 1);
      const pose = getPlayerPoseForKey(expected.key);
      setPlayerPose(pose);
      setEnemyPose('hit');
      setVfx({
        kind: expected.key === 'ArrowRight' ? 'parry' : expected.key === 'ArrowLeft' ? 'dodge' : 'counter',
        id: nextFxId(),
      });
      setCallout({ text: `${expected.action}成功！`, color: '#7ab587', id: nextFxId() });
      setShakeKey((k) => k + 1);
    } else {
      soundFX.qteMiss();
      setFlash('miss');
      setCombo(0);
      setPlayerPose('hit');
      setEnemyPose('strike');
      setVfx({ kind: 'hit', id: nextFxId() });
      setCallout({
        text: code === 'TIMEOUT' ? '反應超時！被擊中' : '按錯了！受到重擊',
        color: '#e06c65',
        id: nextFxId(),
      });
      setShakeKey((k) => k + 1);
      nextMistakes = mistakesRef.current + 1;
      mistakesRef.current = nextMistakes;
      setMistakes(nextMistakes);
      onMistake(difficulty === 'hardcore' ? 18 : 14);
    }

    if (poseTimerRef.current) window.clearTimeout(poseTimerRef.current);
    poseTimerRef.current = window.setTimeout(() => {
      setFlash(null);
      if (!doneRef.current) setPlayerPose('idle');
    }, 300);

    if (nextMistakes >= MAX_MISTAKES) {
      doneRef.current = true;
      setEnemyPose('idle');
      setStage('done');
      if (finishTimerRef.current) window.clearTimeout(finishTimerRef.current);
      finishTimerRef.current = window.setTimeout(() => onComplete(nextMistakes), 520);
      return;
    }

    if (stepIdx + 1 >= currentRound.length) {
      if (roundIdx + 1 < rounds.length) {
        soundFX.systemDing();
        setEnemyPose('defeated');
        setCallout({
          text: `第 ${roundIdx + 1} 回合擊破！`,
          color: '#ffe69a',
          id: nextFxId(),
        });
        setStage('round_clear');
      } else {
        doneRef.current = true;
        setEnemyPose('defeated');
        setCallout({ text: '全回合伏擊反擊成功！', color: '#ffe69a', id: nextFxId() });
        setStage('done');
        if (finishTimerRef.current) window.clearTimeout(finishTimerRef.current);
        finishTimerRef.current = window.setTimeout(() => onComplete(nextMistakes), 640);
      }
    } else {
      setStepIdx((s) => s + 1);
    }
  };

  handleInputRef.current = handleInput;

  useEffect(() => {
    if (stage !== 'play') return;
    const onKey = (e: KeyboardEvent) => {
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', 'KeyA', 'KeyD', 'KeyW', 'KeyS'].includes(e.code)) {
        e.preventDefault();
        handleInput(e.code);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const currentStep = stage === 'preview' ? currentRound[previewIdx] : currentRound[Math.min(stepIdx, currentRound.length - 1)];
  const globalCompleted = roundOffsets[roundIdx] + (stage === 'play' ? stepIdx + 1 : stage === 'preview' ? previewIdx + 1 : currentRound.length);
  const timerPct = Math.max(0, Math.min(100, (stepTimer / Math.max(0.1, activeDuration)) * 100));
  const windupProgress =
    stage === 'play'
      ? Math.max(0, Math.min(1, 1 - stepTimer / Math.max(0.1, activeDuration)))
      : stage === 'preview'
        ? 0.55
        : 0;
  const enemyKind = getEnemyKindForStep(currentStep);

  return (
    <div className="fixed inset-0 z-30 flex justify-center overflow-y-auto overscroll-y-contain p-3 sm:p-4 pt-20 sm:pt-24 pb-6">
      <div
        className={`mt-auto sm:my-auto w-full max-w-[780px] rounded-md border p-4 sm:p-5 transition-colors shadow-[0_18px_48px_rgba(0,0,0,0.78)] ${
          stage === 'preview'
            ? 'bg-black/90 border-white/50 text-white'
            : flash === 'hit'
              ? 'bg-emerald-950/92 border-emerald-400 text-white'
              : flash === 'miss'
                ? 'bg-red-950/92 border-red-500 text-white'
                : 'bg-[#111514]/94 border-amber-500/45 text-white'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <Eye className={`w-4 h-4 ${stage === 'preview' ? 'text-white' : 'text-amber-400'}`} />
            <span className="text-xs font-semibold tracking-wide">
              {stage === 'preview'
                ? `第 ${roundIdx + 1}/${rounds.length} 回合 · 未來視隨機預演（記住本輪 ${currentRound.length} 招）`
                : stage === 'ready'
                  ? `第 ${roundIdx + 1}/${rounds.length} 回合 · 準備迎戰`
                  : stage === 'round_clear'
                    ? `第 ${roundIdx + 1} 回合擊破 · 敵軍增援！`
                    : `第 ${roundIdx + 1}/${rounds.length} 回合 · 彩色實戰隨機 QTE`}
            </span>
          </div>
          <div className="flex items-center gap-3 text-xs font-mono-num">
            {stage !== 'preview' && (
              <span className={mistakes >= MAX_MISTAKES - 1 ? 'text-red-400 font-bold' : 'text-red-300'}>
                失誤 {mistakes}/{MAX_MISTAKES}
              </span>
            )}
            <span className="text-slate-300">
              總進度 {Math.min(totalSteps, globalCompleted)} / {totalSteps} 招
            </span>
          </div>
        </div>

        {/* Live Animated Combat Arena */}
        <CombatStage
          backdropSrc={qteAmbushArt}
          monochrome={stage === 'preview'}
          shakeKey={shakeKey}
          playerPose={playerPose}
          enemyKind={enemyKind}
          enemyPose={enemyPose}
          enemyLabel={currentStep.enemyName}
          playerLabel="主角"
          comboCount={combo}
          windupProgress={windupProgress}
          inParrySweetSpot={stage === 'play' && windupProgress >= 0.62}
          vfx={vfx}
          callout={callout}
          speedBadge={
            stage === 'play'
              ? `限時 ${activeDuration.toFixed(1)}s（由慢轉快）`
              : stage === 'preview'
                ? `全場 ${firstOverallDuration.toFixed(1)}s → ${lastOverallDuration.toFixed(1)}s`
                : `第 ${roundIdx + 1} 回合`
          }
          className="h-[190px] sm:h-[225px] mb-3.5"
          overlayPrompt={
            stage === 'ready' ? (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/35">
                <div className="px-5 py-2 rounded-md bg-black/80 border border-amber-400/70 text-amber-200 font-black text-xl tracking-widest animate-ready-pulse">
                  {roundIdx === 0 ? '準備開始！' : `第 ${roundIdx + 1} 回合！`}
                </div>
              </div>
            ) : stage === 'round_clear' ? (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/40">
                <div className="px-5 py-2 rounded-md bg-emerald-950/90 border border-emerald-400/70 text-emerald-200 font-black text-lg tracking-wider">
                  回合擊破！下一波未來視啟動…
                </div>
              </div>
            ) : stage === 'preview' ? (
              <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 px-3.5 py-1 rounded bg-white text-black font-black text-sm tracking-wide shadow-lg">
                記住：{currentStep.keyLabel} {currentStep.action}
              </div>
            ) : stage === 'play' ? (
              <div className="pointer-events-none absolute bottom-2.5 left-1/2 -translate-x-1/2 px-3 py-0.5 rounded bg-black/75 border border-amber-400/60 text-amber-200 text-xs font-bold whitespace-nowrap">
                {currentStep.enemyAction}
              </div>
            ) : null
          }
        />

        {/* Current Round Sequence Strip */}
        <div className="flex flex-wrap items-center justify-center gap-2 mb-3.5">
          {currentRound.map((s, idx) => {
            const active =
              stage === 'preview' ? idx === previewIdx : stage === 'play' && idx === stepIdx;
            const past = (stage === 'play' && idx < stepIdx) || stage === 'round_clear';
            return (
              <div
                key={s.id}
                className={`px-3 py-1.5 rounded-lg border text-center min-w-[78px] transition-all ${
                  active
                    ? stage === 'preview'
                      ? 'bg-white text-black border-white scale-105'
                      : 'bg-amber-500/25 border-amber-400 text-amber-200 scale-105'
                    : past
                      ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                      : 'bg-white/5 border-[rgba(148,140,122,0.28)] text-slate-400'
                }`}
              >
                <div className="font-mono-num text-sm font-bold leading-tight">
                  {stage === 'play' && !past && !active ? '？' : s.keyLabel}
                </div>
                <div className="text-[11px] leading-tight">{s.action}</div>
                <div className="text-[10px] font-mono-num opacity-75">
                  {currentRoundDurations[idx].toFixed(1)}s
                </div>
              </div>
            );
          })}
        </div>

        {(stage === 'play' || stage === 'ready') && (
          <>
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="font-bold text-amber-200">
                {stage === 'ready'
                  ? `即將進入第 ${roundIdx + 1} 回合，深呼吸準備！`
                  : `現在執行：${currentStep.keyLabel} ${currentStep.action}！`}
              </span>
              <span
                className={`font-mono-num font-bold ${
                  timerPct < 30 ? 'text-red-400' : 'text-slate-200'
                }`}
              >
                {stepTimer.toFixed(1)}s / {activeDuration.toFixed(1)}s
              </span>
            </div>
            <div className="h-2.5 w-full bg-black/60 rounded-full overflow-hidden border border-[rgba(148,140,122,0.28)] mb-3.5">
              <div
                className={`h-full transition-[width] duration-75 ${
                  timerPct < 30 ? 'bg-red-500' : timerPct < 58 ? 'bg-orange-400' : 'bg-amber-400'
                }`}
                style={{ width: `${stage === 'ready' ? 100 : timerPct}%` }}
              />
            </div>

            {exhaustedDebuff && (
              <p className="text-center text-xs text-amber-300 mb-2.5">
                第三幕無視倖存者導致神經緊繃，整體反應時間略為縮短。
              </p>
            )}

            {/* Touch / Click Fallback Controls */}
            <div className="grid grid-cols-5 gap-2">
              <button
                onClick={() => handleInput('ArrowLeft')}
                className={`flex flex-col items-center justify-center py-2.5 rounded-lg border cursor-pointer transition-colors ${
                  stage === 'play' && currentStep.key === 'ArrowLeft'
                    ? 'bg-amber-500/30 border-amber-300 text-amber-100'
                    : 'bg-white/10 hover:bg-amber-500/25 border-[rgba(148,140,122,0.34)]'
                }`}
              >
                <ArrowLeft className="w-5 h-5" />
                <span className="text-[11px] mt-0.5">← 閃避</span>
              </button>
              <button
                onClick={() => handleInput('ArrowUp')}
                className={`flex flex-col items-center justify-center py-2.5 rounded-lg border cursor-pointer transition-colors ${
                  stage === 'play' && currentStep.key === 'ArrowUp'
                    ? 'bg-amber-500/30 border-amber-300 text-amber-100'
                    : 'bg-white/10 hover:bg-amber-500/25 border-[rgba(148,140,122,0.34)]'
                }`}
              >
                <ArrowUp className="w-5 h-5" />
                <span className="text-[11px] mt-0.5">↑ 飛踢</span>
              </button>
              <button
                onClick={() => handleInput('Space')}
                className={`flex flex-col items-center justify-center py-2.5 rounded-lg border cursor-pointer transition-colors ${
                  stage === 'play' && currentStep.key === 'Space'
                    ? 'bg-amber-500/30 border-amber-300 text-amber-100'
                    : 'bg-white/10 hover:bg-amber-500/25 border-[rgba(148,140,122,0.34)]'
                }`}
              >
                <Zap className="w-5 h-5" />
                <span className="text-[11px] mt-0.5">Space</span>
              </button>
              <button
                onClick={() => handleInput('ArrowDown')}
                className={`flex flex-col items-center justify-center py-2.5 rounded-lg border cursor-pointer transition-colors ${
                  stage === 'play' && currentStep.key === 'ArrowDown'
                    ? 'bg-amber-500/30 border-amber-300 text-amber-100'
                    : 'bg-white/10 hover:bg-amber-500/25 border-[rgba(148,140,122,0.34)]'
                }`}
              >
                <ArrowDown className="w-5 h-5" />
                <span className="text-[11px] mt-0.5">↓ 卸力</span>
              </button>
              <button
                onClick={() => handleInput('ArrowRight')}
                className={`flex flex-col items-center justify-center py-2.5 rounded-lg border cursor-pointer transition-colors ${
                  stage === 'play' && currentStep.key === 'ArrowRight'
                    ? 'bg-amber-500/30 border-amber-300 text-amber-100'
                    : 'bg-white/10 hover:bg-amber-500/25 border-[rgba(148,140,122,0.34)]'
                }`}
              >
                <ArrowRight className="w-5 h-5" />
                <span className="text-[11px] mt-0.5">→ 格擋</span>
              </button>
            </div>
          </>
        )}

        {(stage === 'preview' || stage === 'round_clear') && (
          <div className="flex items-center justify-center gap-2 text-xs text-slate-300">
            <Shield className="w-3.5 h-3.5" />
            <span>
              本輪分開預演方便記憶；起手 {firstOverallDuration.toFixed(1)}s 逐步加速至{' '}
              {lastOverallDuration.toFixed(1)}s
            </span>
            <Sword className="w-3.5 h-3.5" />
          </div>
        )}
      </div>
    </div>
  );
}
