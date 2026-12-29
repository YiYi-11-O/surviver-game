import { useEffect, useMemo, useRef, useState } from 'react';
import { Flame, HeartPulse, Shield, Sword, Wind, Zap } from 'lucide-react';
import duelArenaArt from '../../assets/images/act4_duel_arena_1798473220527.jpg';
import { soundFX } from '../../game/audio';
import type { DifficultyMode } from '../../game/types';
import {
  CombatStage,
  type EnemyPose,
  type PlayerPose,
  type VfxKind,
} from './CombatStage';

type EnemyState = 'idle' | 'windup' | 'strike' | 'stagger' | 'recover' | 'transition';

interface WaveConfig {
  label: string;
  name: string;
  hpLabel: string;
  maxHp: number;
  baseDmg: number;
  moves: Array<{ name: string; factor: number }>;
  postureOnParry: number;
  enemyKind: 'knife' | 'bruiser' | 'boss';
  startWindupStd: number;
  startWindupHard: number;
  floorWindupStd: number;
  floorWindupHard: number;
}

interface Act4CombatDuelGameProps {
  difficulty: DifficultyMode;
  oneHitWin: boolean;
  playerName?: string;
  onComplete: (result: { won: boolean; score: number; parries: number }) => void;
}

interface EnemyArchetype {
  name: string;
  hpLabel: string;
  enemyKind: 'knife' | 'bruiser' | 'boss';
  movePool: Array<{ name: string; factor: number }>;
}

const VANGUARD_ARCHETYPES: EnemyArchetype[] = [
  {
    name: '瘦子刀手 · 疾風先鋒',
    hpLabel: '刀手生命值',
    enemyKind: 'knife',
    movePool: [
      { name: '疾步割喉', factor: 0.96 },
      { name: '側翼反手刺', factor: 1.0 },
      { name: '二連快刀', factor: 1.03 },
      { name: '飛撲刺擊', factor: 0.93 },
      { name: '折返低斬', factor: 0.98 },
      { name: '暗影挑刀', factor: 0.94 },
    ],
  },
  {
    name: '胖子重錘手 · 鐵壁衝鋒',
    hpLabel: '重錘手生命值',
    enemyKind: 'bruiser',
    movePool: [
      { name: '鐵釘狼牙棒', factor: 1.04 },
      { name: '猛虎衝撞', factor: 0.93 },
      { name: '震地重砸', factor: 1.07 },
      { name: '迴旋掃擊', factor: 1.0 },
      { name: '崩山肘擊', factor: 0.95 },
      { name: '雙手扣砸', factor: 1.05 },
    ],
  },
  {
    name: '雙刀刺客 · 影襲連斬',
    hpLabel: '刺客生命值',
    enemyKind: 'knife',
    movePool: [
      { name: '殘影交叉斬', factor: 0.92 },
      { name: '鬼步背刺', factor: 0.96 },
      { name: '暴雨連刺', factor: 1.0 },
      { name: '迴身反斬', factor: 0.94 },
      { name: '十字封喉', factor: 0.97 },
      { name: '疾風旋刃', factor: 0.91 },
    ],
  },
  {
    name: '裝甲暴徒 · 碎骨重擊',
    hpLabel: '暴徒生命值',
    enemyKind: 'bruiser',
    movePool: [
      { name: '碎骨連鎚', factor: 1.02 },
      { name: '蠻牛突襲', factor: 0.92 },
      { name: '裂地重壓', factor: 1.06 },
      { name: '鐵甲衝撞', factor: 0.96 },
      { name: '狂暴橫鎚', factor: 1.04 },
      { name: '破甲直墜', factor: 0.98 },
    ],
  },
];

const BOSS_ARCHETYPE: EnemyArchetype = {
  name: '掠奪者頭目 · 鋼棍終戰',
  hpLabel: '頭目生命值',
  enemyKind: 'boss',
  movePool: [
    { name: '鋼棍重砸', factor: 1.02 },
    { name: '掠奪衝鋒', factor: 0.92 },
    { name: '橫掃連擊', factor: 1.04 },
    { name: '跳躍劈砸', factor: 0.98 },
    { name: '怒吼狂襲', factor: 0.88 },
    { name: '絕地旋風棍', factor: 0.94 },
    { name: '碎顱直擊', factor: 1.0 },
    { name: '突刺連壓', factor: 0.9 },
  ],
};

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function buildRandomWaves(difficulty: DifficultyMode): WaveConfig[] {
  const hard = difficulty === 'hardcore';
  const tiers = [
    {
      label: '第 1 / 5 波',
      maxHp: hard ? 360 : 280,
      baseDmg: hard ? 14 : 10,
      postureOnParry: 46,
      startWindupStd: 0.95,
      startWindupHard: 0.8,
      floorWindupStd: 0.42,
      floorWindupHard: 0.34,
    },
    {
      label: '第 2 / 5 波',
      maxHp: hard ? 460 : 360,
      baseDmg: hard ? 16 : 12,
      postureOnParry: 38,
      startWindupStd: 0.9,
      startWindupHard: 0.76,
      floorWindupStd: 0.39,
      floorWindupHard: 0.32,
    },
    {
      label: '第 3 / 5 波',
      maxHp: hard ? 540 : 420,
      baseDmg: hard ? 18 : 13,
      postureOnParry: 34,
      startWindupStd: 0.85,
      startWindupHard: 0.72,
      floorWindupStd: 0.36,
      floorWindupHard: 0.3,
    },
    {
      label: '第 4 / 5 波',
      maxHp: hard ? 620 : 490,
      baseDmg: hard ? 20 : 15,
      postureOnParry: 30,
      startWindupStd: 0.82,
      startWindupHard: 0.68,
      floorWindupStd: 0.34,
      floorWindupHard: 0.28,
    },
  ];

  const shuffledVanguards = shuffleArray(VANGUARD_ARCHETYPES);
  const vanguardWaves: WaveConfig[] = tiers.map((tier, idx) => {
    const arch = shuffledVanguards[idx];
    return {
      ...tier,
      name: arch.name,
      hpLabel: arch.hpLabel,
      enemyKind: arch.enemyKind,
      moves: shuffleArray(arch.movePool).slice(0, 4),
    };
  });

  const bossWave: WaveConfig = {
    label: '第 5 / 5 波',
    name: BOSS_ARCHETYPE.name,
    hpLabel: BOSS_ARCHETYPE.hpLabel,
    maxHp: hard ? 850 : 680,
    baseDmg: hard ? 22 : 16,
    moves: shuffleArray(BOSS_ARCHETYPE.movePool).slice(0, 5),
    postureOnParry: 28,
    enemyKind: 'boss',
    startWindupStd: 0.78,
    startWindupHard: 0.64,
    floorWindupStd: 0.32,
    floorWindupHard: 0.26,
  };

  return [...vanguardWaves, bossWave];
}

function getProgressiveWindupDuration(
  wave: WaveConfig,
  attackCount: number,
  moveFactor: number,
  difficulty: DifficultyMode,
  enraged: boolean,
  jitter = 1,
): number {
  const hard = difficulty === 'hardcore';
  const start = hard ? wave.startWindupHard : wave.startWindupStd;
  const floor = hard ? wave.floorWindupHard : wave.floorWindupStd;
  const base = Math.max(floor, start * Math.pow(0.78, attackCount));
  const scaled = base * moveFactor * jitter * (enraged ? 0.88 : 1);
  return +Math.max(floor * 0.85, scaled).toFixed(2);
}

function getProgressiveIdleDelay(
  attackCount: number,
  difficulty: DifficultyMode,
  enraged: boolean,
): number {
  const hard = difficulty === 'hardcore';
  const start = hard ? 0.46 : 0.58;
  const floor = hard ? 0.22 : 0.28;
  const base = Math.max(floor, start - attackCount * 0.05);
  const jitter = 0.88 + Math.random() * 0.24;
  return +Math.max(0.18, (enraged ? base * 0.8 : base) * jitter).toFixed(2);
}

function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

const PARRY_SWEET_SPOT = 0.68;

export function Act4CombatDuelGame({
  difficulty,
  oneHitWin,
  playerName = '林默',
  onComplete,
}: Act4CombatDuelGameProps) {
  const waves = useMemo(() => buildRandomWaves(difficulty), [difficulty]);
  const wavesRef = useRef<WaveConfig[]>(waves);
  wavesRef.current = waves;
  const lastMoveNameRef = useRef<string | null>(null);
  const totalWaves = waves.length;
  const [waveIdx, setWaveIdx] = useState(0);
  const activeWave = waves[waveIdx];

  const [bossHp, setBossHp] = useState(waves[0].maxHp);
  const [bossPosture, setBossPosture] = useState(100);
  const [bossEnraged, setBossEnraged] = useState(false);
  const [playerHp, setPlayerHp] = useState(100);
  const [playerStamina, setPlayerStamina] = useState(100);
  const [momentum, setMomentum] = useState(0);
  const [comboStep, setComboStep] = useState(0);
  const [comboCount, setComboCount] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [enemyState, setEnemyState] = useState<EnemyState>('idle');
  const [enemyMoveName, setEnemyMoveName] = useState('架勢對峙');
  const [windupProgress, setWindupProgress] = useState(0);
  const [currentWindupSec, setCurrentWindupSec] = useState(
    getProgressiveWindupDuration(waves[0], 0, 1, difficulty, false),
  );
  const [parryCount, setParryCount] = useState(0);
  const [medkits, setMedkits] = useState(5);
  const [busy, setBusy] = useState<'none' | 'block' | 'dodge' | 'attack' | 'finisher'>('none');

  const [playerPose, setPlayerPose] = useState<PlayerPose>('idle');
  const [visualEnemyPose, setVisualEnemyPose] = useState<EnemyPose>('idle');
  const [vfx, setVfx] = useState<{ kind: VfxKind; id: number } | null>(null);
  const [callout, setCallout] = useState<{ text: string; color: string; id: number } | null>(null);
  const [shakeKey, setShakeKey] = useState(0);

  const parryWindowRef = useRef(0);
  const dodgeWindowRef = useRef(0);
  const bossStateRef = useRef<EnemyState>('idle');
  const bossTimerRef = useRef(0.55);
  const windupDurationRef = useRef(getProgressiveWindupDuration(waves[0], 0, 1, difficulty, false));
  const windupElapsedRef = useRef(0);
  const windupProgressRef = useRef(0);
  const waveAttackCountRef = useRef(0);
  const doneRef = useRef(false);
  const hpRef = useRef(100);
  const bossHpRef = useRef(waves[0].maxHp);
  const bossPostureRef = useRef(100);
  const bossEnragedRef = useRef(false);
  const momentumRef = useRef(0);
  const parriesRef = useRef(0);
  const waveIdxRef = useRef(0);
  const elapsedRef = useRef(0);
  const poseResetRef = useRef<number | null>(null);
  const busyTimerRef = useRef<number | null>(null);
  const transitionTimerRef = useRef<number | null>(null);
  const enemyPoseTimerRef = useRef<number | null>(null);
  const fxSeqRef = useRef(0);
  const nextFxId = () => ++fxSeqRef.current;

  bossStateRef.current = enemyState;
  hpRef.current = playerHp;
  bossHpRef.current = bossHp;
  bossPostureRef.current = bossPosture;
  bossEnragedRef.current = bossEnraged;
  momentumRef.current = momentum;
  waveIdxRef.current = waveIdx;

  useEffect(() => {
    return () => {
      if (poseResetRef.current) window.clearTimeout(poseResetRef.current);
      if (busyTimerRef.current) window.clearTimeout(busyTimerRef.current);
      if (transitionTimerRef.current) window.clearTimeout(transitionTimerRef.current);
      if (enemyPoseTimerRef.current) window.clearTimeout(enemyPoseTimerRef.current);
    };
  }, []);

  const flashBusy = (kind: 'block' | 'dodge' | 'attack' | 'finisher', duration = 190) => {
    setBusy(kind);
    if (busyTimerRef.current) window.clearTimeout(busyTimerRef.current);
    busyTimerRef.current = window.setTimeout(() => setBusy('none'), duration);
  };

  const flashPlayerPose = (pose: PlayerPose, duration = 220) => {
    setPlayerPose(pose);
    if (poseResetRef.current) window.clearTimeout(poseResetRef.current);
    poseResetRef.current = window.setTimeout(() => {
      setPlayerPose('idle');
    }, duration);
  };

  const popText = (text: string, color: string) => {
    setCallout({ text, color, id: nextFxId() });
  };

  const triggerVfx = (kind: VfxKind, shake = false) => {
    setVfx({ kind, id: nextFxId() });
    if (shake) setShakeKey((k) => k + 1);
  };

  const addMomentum = (amount: number) => {
    const next = Math.min(100, momentumRef.current + amount);
    momentumRef.current = next;
    setMomentum(next);
  };

  const finish = (won: boolean) => {
    if (doneRef.current) return;
    doneRef.current = true;
    const score = won
      ? Math.max(1200, 2200 + parriesRef.current * 240 + Math.round(hpRef.current * 8))
      : 260 + waveIdxRef.current * 220;
    onComplete({ won, score, parries: parriesRef.current });
  };

  const resolvePerfectParry = (wave: WaveConfig) => {
    if (doneRef.current || bossStateRef.current === 'transition') return;
    soundFX.qteSuccess();
    parriesRef.current += 1;
    setParryCount(parriesRef.current);
    setComboCount((c) => c + 1);
    setPlayerStamina((s) => Math.min(100, s + 34));
    addMomentum(28);
    flashPlayerPose('parry', 260);
    triggerVfx('parry', true);
    const nextPosture = Math.max(0, bossPostureRef.current - wave.postureOnParry);
    setBossPosture(nextPosture);
    bossPostureRef.current = nextPosture;
    parryWindowRef.current = 0;
    windupElapsedRef.current = 0;
    windupProgressRef.current = 0;
    setWindupProgress(0);
    popText('完美彈反！氣勢 +28%', '#ffe69a');
    if (nextPosture <= 0) {
      bossStateRef.current = 'stagger';
      setEnemyState('stagger');
      setVisualEnemyPose('stagger');
      setEnemyMoveName('彈反崩架勢！（增傷 +35%）');
      bossTimerRef.current = 2.6;
    } else {
      bossStateRef.current = 'recover';
      setEnemyState('recover');
      setVisualEnemyPose('hit');
      setEnemyMoveName('被彈開硬直');
      bossTimerRef.current = 0.72;
    }
  };

  const advanceOrFinishWave = () => {
    if (bossStateRef.current === 'transition' || doneRef.current) return;
    bossStateRef.current = 'transition';
    setEnemyState('transition');
    setVisualEnemyPose('defeated');
    setWindupProgress(0);
    windupProgressRef.current = 0;
    if (transitionTimerRef.current) window.clearTimeout(transitionTimerRef.current);

    if (waveIdxRef.current + 1 < totalWaves) {
      const nextIdx = waveIdxRef.current + 1;
      const nextWavePreview = wavesRef.current[nextIdx];
      soundFX.systemDing();
      setEnemyMoveName(`第 ${waveIdxRef.current + 1} 波擊破！${nextWavePreview.name.split(' · ')[0]}登場……`);
      popText('擊破強敵 · HP +30', '#7ab587');
      transitionTimerRef.current = window.setTimeout(() => {
        if (doneRef.current) return;
        const nextWave = wavesRef.current[nextIdx];
        setWaveIdx(nextIdx);
        waveIdxRef.current = nextIdx;
        waveAttackCountRef.current = 0;
        lastMoveNameRef.current = null;
        setBossHp(nextWave.maxHp);
        bossHpRef.current = nextWave.maxHp;
        setBossPosture(100);
        bossPostureRef.current = 100;
        setBossEnraged(false);
        bossEnragedRef.current = false;
        setPlayerHp((h) => {
          const v = Math.min(100, h + 30);
          hpRef.current = v;
          return v;
        });
        setPlayerStamina(100);
        bossStateRef.current = 'idle';
        setEnemyState('idle');
        setVisualEnemyPose('idle');
        setEnemyMoveName(`${nextWave.name.split(' · ')[0]}登場！`);
        setCurrentWindupSec(getProgressiveWindupDuration(nextWave, 0, 1, difficulty, false));
        bossTimerRef.current = 0.55;
        soundFX.doorSlam();
        popText(`第 ${nextIdx + 1} 波：${nextWave.name.split(' · ')[0]}！`, '#cc7a45');
      }, 760);
    } else {
      soundFX.systemDing();
      setEnemyMoveName('五波強敵全數擊破！');
      popText('五波死鬥全破！', '#ffe69a');
      transitionTimerRef.current = window.setTimeout(() => finish(true), 560);
    }
  };

  const dealBossDamage = (raw: number, postureDmg: number, label: string, color: string) => {
    if (bossStateRef.current === 'transition' || doneRef.current) return;
    if (oneHitWin) {
      soundFX.qteSuccess();
      setBossHp(0);
      bossHpRef.current = 0;
      triggerVfx('finisher', true);
      popText('一擊必殺！', '#d98952');
      advanceOrFinishWave();
      return;
    }
    const isStaggered = bossStateRef.current === 'stagger';
    const dmg = Math.round(raw * (isStaggered ? 1.35 : 1));
    const nextHp = Math.max(0, bossHpRef.current - dmg);
    const nextPosture = Math.max(0, bossPostureRef.current - postureDmg);
    setBossHp(nextHp);
    bossHpRef.current = nextHp;
    setBossPosture(nextPosture);
    bossPostureRef.current = nextPosture;
    setComboCount((c) => c + 1);
    popText(`${label} -${dmg}`, color);

    const currentWave = wavesRef.current[waveIdxRef.current];
    if (
      waveIdxRef.current === totalWaves - 1 &&
      !bossEnragedRef.current &&
      nextHp > 0 &&
      nextHp <= currentWave.maxHp * 0.5
    ) {
      bossEnragedRef.current = true;
      setBossEnraged(true);
      soundFX.doorSlam();
      setShakeKey((k) => k + 1);
      setEnemyMoveName('頭目狂暴！攻速再加速！');
      popText('頭目進入狂暴二階段！', '#e06c65');
    }

    if (nextHp <= 0) {
      advanceOrFinishWave();
      return;
    }

    if (bossStateRef.current !== 'windup' && bossStateRef.current !== 'stagger') {
      setVisualEnemyPose('hit');
      if (enemyPoseTimerRef.current) window.clearTimeout(enemyPoseTimerRef.current);
      enemyPoseTimerRef.current = window.setTimeout(() => {
        if (!doneRef.current && (bossStateRef.current === 'idle' || bossStateRef.current === 'recover')) {
          setVisualEnemyPose('idle');
        }
      }, 140);
    }

    if (nextPosture <= 0 && bossStateRef.current !== 'stagger') {
      soundFX.doorSlam();
      bossStateRef.current = 'stagger';
      setEnemyState('stagger');
      setVisualEnemyPose('stagger');
      setEnemyMoveName('失衡破防（增傷 +35%）');
      bossTimerRef.current = 2.6;
      setWindupProgress(0);
      windupProgressRef.current = 0;
    }
  };

  const handleLightCombo = () => {
    if (doneRef.current || bossStateRef.current === 'transition' || playerStamina < 12) return;
    soundFX.uiClick();
    const mult = comboStep === 0 ? 1 : comboStep === 1 ? 1.15 : 1.48;
    const names = ['橫斬', '反手斜斬', '突刺重斬'];
    const poses: PlayerPose[] = ['attack1', 'attack2', 'attack3'];
    setPlayerStamina((s) => Math.max(0, s - 12));
    addMomentum(bossStateRef.current === 'stagger' ? 12 : 8);
    flashBusy('attack', 140);
    flashPlayerPose(poses[comboStep], 190);
    triggerVfx('slash', comboStep === 2);
    dealBossDamage(16 * mult, 12 * mult, names[comboStep], '#d98952');
    setComboStep((c) => (c + 1) % 3);
  };

  const handleHeavyCharge = () => {
    if (doneRef.current || bossStateRef.current === 'transition' || playerStamina < 28) return;
    soundFX.heavyKick();
    setPlayerStamina((s) => Math.max(0, s - 28));
    addMomentum(bossStateRef.current === 'stagger' ? 22 : 16);
    flashBusy('attack', 210);
    flashPlayerPose('heavy', 260);
    triggerVfx('heavy', true);
    dealBossDamage(38, 42, '蓄力破甲重擊', '#cc7a45');
    setComboStep(0);
  };

  const handleFinisher = () => {
    if (
      doneRef.current ||
      bossStateRef.current === 'transition' ||
      momentumRef.current < 100
    ) {
      return;
    }
    soundFX.qteSuccess();
    soundFX.heavyKick();
    momentumRef.current = 0;
    setMomentum(0);
    flashBusy('finisher', 300);
    setPlayerHp((h) => {
      const v = Math.min(100, h + 16);
      hpRef.current = v;
      return v;
    });
    setPlayerStamina(100);
    flashPlayerPose('heavy', 360);
    triggerVfx('finisher', true);
    dealBossDamage(95, 75, '終結處決', '#ffe69a');
  };

  const handleParryBlock = () => {
    if (doneRef.current || bossStateRef.current === 'transition') return;
    const wave = wavesRef.current[waveIdxRef.current];
    if (bossStateRef.current === 'windup' && windupProgressRef.current >= PARRY_SWEET_SPOT) {
      resolvePerfectParry(wave);
      flashBusy('block', 220);
      return;
    }
    soundFX.rotateItem();
    const earlyBonus = waveIdxRef.current === 0 && waveAttackCountRef.current <= 1 ? 0.03 : 0;
    parryWindowRef.current = 0.2 + earlyBonus;
    flashPlayerPose('block', 210);
    flashBusy('block', 210);
  };

  const handleDodge = () => {
    if (doneRef.current || bossStateRef.current === 'transition' || playerStamina < 18) return;
    soundFX.uiClick();
    setPlayerStamina((s) => Math.max(0, s - 18));
    dodgeWindowRef.current = 0.26;
    flashPlayerPose('dodge', 210);
    triggerVfx('dodge', false);
    flashBusy('dodge', 210);
  };

  const handleHeal = () => {
    if (doneRef.current || medkits <= 0 || playerHp >= 100) return;
    soundFX.lootSparkle();
    setMedkits((m) => m - 1);
    setPlayerHp((h) => {
      const v = Math.min(100, h + 42);
      hpRef.current = v;
      return v;
    });
    flashPlayerPose('heal', 260);
    triggerVfx('heal', false);
    popText('急救 +42', '#7ab587');
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.code === 'KeyJ') {
        e.preventDefault();
        handleLightCombo();
      } else if (e.code === 'KeyK') {
        e.preventDefault();
        handleHeavyCharge();
      } else if (e.code === 'KeyR') {
        e.preventDefault();
        handleFinisher();
      } else if (e.code === 'KeyQ') {
        e.preventDefault();
        handleParryBlock();
      } else if (e.code === 'KeyC' || e.code === 'Space') {
        e.preventDefault();
        handleDodge();
      } else if (e.code === 'KeyT') {
        e.preventDefault();
        handleHeal();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // High-precision 25ms enemy AI loop
  useEffect(() => {
    const tick = window.setInterval(() => {
      if (doneRef.current) return;
      const dt = 0.025;
      elapsedRef.current += dt;
      if (Math.floor(elapsedRef.current * 4) !== Math.floor((elapsedRef.current - dt) * 4)) {
        setElapsedSec(elapsedRef.current);
      }

      const wave = wavesRef.current[waveIdxRef.current];
      const enraged = bossEnragedRef.current;

      if (parryWindowRef.current > 0) parryWindowRef.current = Math.max(0, parryWindowRef.current - dt);
      if (dodgeWindowRef.current > 0) dodgeWindowRef.current = Math.max(0, dodgeWindowRef.current - dt);
      setPlayerStamina((s) => Math.min(100, s + 24 * dt));

      const st = bossStateRef.current;
      if (st === 'transition') return;

      if (st === 'idle' || st === 'recover') {
        bossTimerRef.current -= dt;
        if (bossTimerRef.current <= 0) {
          const candidates = wave.moves.filter((m) => m.name !== lastMoveNameRef.current);
          const pool = candidates.length > 0 ? candidates : wave.moves;
          const pick = pool[Math.floor(Math.random() * pool.length)];
          lastMoveNameRef.current = pick.name;
          const jitter = 0.92 + Math.random() * 0.16;
          const dur = getProgressiveWindupDuration(
            wave,
            waveAttackCountRef.current,
            pick.factor,
            difficulty,
            enraged,
            jitter,
          );
          waveAttackCountRef.current += 1;
          windupDurationRef.current = dur;
          setCurrentWindupSec(dur);
          windupElapsedRef.current = 0;
          windupProgressRef.current = 0;
          setWindupProgress(0);
          setEnemyMoveName(pick.name);
          bossStateRef.current = 'windup';
          setEnemyState('windup');
          setVisualEnemyPose('windup');
        }
      } else if (st === 'windup') {
        windupElapsedRef.current += dt;
        const p = Math.min(1, windupElapsedRef.current / Math.max(0.08, windupDurationRef.current));
        windupProgressRef.current = p;
        setWindupProgress(p);
        if (p >= 1) {
          if (parryWindowRef.current > 0) {
            resolvePerfectParry(wave);
          } else if (dodgeWindowRef.current > 0) {
            soundFX.uiClick();
            addMomentum(12);
            triggerVfx('dodge', false);
            popText('閃避無敵幀！', '#7fb4c7');
            bossStateRef.current = 'recover';
            setEnemyState('recover');
            setVisualEnemyPose('strike');
            setEnemyMoveName('揮空');
            bossTimerRef.current = getProgressiveIdleDelay(waveAttackCountRef.current, difficulty, enraged);
            if (enemyPoseTimerRef.current) window.clearTimeout(enemyPoseTimerRef.current);
            enemyPoseTimerRef.current = window.setTimeout(() => {
              if (!doneRef.current && bossStateRef.current === 'recover') setVisualEnemyPose('recover');
            }, 180);
          } else {
            soundFX.qteMiss();
            setComboCount(0);
            const dmg = Math.round(wave.baseDmg * (enraged ? 1.15 : 1));
            const nextHp = Math.max(0, hpRef.current - dmg);
            hpRef.current = nextHp;
            setPlayerHp(nextHp);
            flashPlayerPose('hit', 240);
            triggerVfx('hit', true);
            setVisualEnemyPose('strike');
            popText(`被命中 -${dmg}`, '#e06c65');
            if (nextHp <= 0) {
              finish(false);
              return;
            }
            bossStateRef.current = 'recover';
            setEnemyState('recover');
            setEnemyMoveName('收招');
            bossTimerRef.current = getProgressiveIdleDelay(waveAttackCountRef.current, difficulty, enraged);
            if (enemyPoseTimerRef.current) window.clearTimeout(enemyPoseTimerRef.current);
            enemyPoseTimerRef.current = window.setTimeout(() => {
              if (!doneRef.current && bossStateRef.current === 'recover') setVisualEnemyPose('recover');
            }, 200);
          }
          windupProgressRef.current = 0;
          setWindupProgress(0);
        }
      } else if (st === 'stagger') {
        bossTimerRef.current -= dt;
        if (bossTimerRef.current <= 0) {
          setBossPosture(100);
          bossPostureRef.current = 100;
          bossStateRef.current = 'idle';
          setEnemyState('idle');
          setVisualEnemyPose('idle');
          setEnemyMoveName('架勢恢復');
          bossTimerRef.current = getProgressiveIdleDelay(waveAttackCountRef.current, difficulty, enraged);
        }
      }
    }, 25);

    return () => window.clearInterval(tick);
  }, [difficulty]);

  const inParrySweetSpot = enemyState === 'windup' && windupProgress >= PARRY_SWEET_SPOT;
  const finisherReady = momentum >= 100;

  return (
    <div className="fixed inset-0 z-30 flex justify-center overflow-y-auto overscroll-y-contain p-3 sm:p-4 pt-20 sm:pt-24 pb-6 bg-black/55">
      <div className="my-auto w-full max-w-[840px] bg-[#111514]/96 border border-orange-500/40 rounded-md p-4 sm:p-5 shadow-[0_18px_48px_rgba(0,0,0,0.82)]">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <div className="text-xs text-orange-400 font-semibold font-mono-num">
              小遊戲 · 隨機五波死鬥 · {activeWave.label}
              {bossEnraged ? ' · 狂暴二階段' : ''}
            </div>
            <h3 className="text-lg font-bold text-white leading-tight">{activeWave.name}</h3>
          </div>
          <div className="flex items-center gap-4 text-xs font-mono-num">
            <span className="text-slate-300">
              戰鬥時間：<strong className="text-white">{formatClock(elapsedSec)}</strong>
            </span>
            <span className="text-slate-400">
              波次：<strong className="text-white">{waveIdx + 1}/{totalWaves}</strong>
            </span>
            <span className="text-amber-300">完美彈反：{parryCount} 次</span>
          </div>
        </div>

        {/* Enemy Bars */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
          <div>
            <div className="flex justify-between text-xs mb-1">
              <span className="font-bold text-red-400">
                {activeWave.hpLabel}
                {waveIdx === totalWaves - 1 && !bossEnraged ? '（半血狂暴）' : ''}
              </span>
              <span className="font-mono-num text-white">
                {Math.round(bossHp)} / {activeWave.maxHp}
              </span>
            </div>
            <div className="h-2.5 bg-zinc-900 rounded-full overflow-hidden border border-[rgba(148,140,122,0.28)]">
              <div
                className={`h-full transition-[width] duration-150 ${
                  bossEnraged
                    ? 'bg-gradient-to-r from-red-800 via-red-500 to-orange-400'
                    : waveIdx % 2 === 0
                      ? 'bg-gradient-to-r from-amber-600 to-red-500'
                      : 'bg-gradient-to-r from-orange-700 to-red-600'
                }`}
                style={{ width: `${(bossHp / activeWave.maxHp) * 100}%` }}
              />
            </div>
          </div>
          <div>
            <div className="flex justify-between text-xs mb-1">
              <span className="text-amber-300 font-semibold">敵方架勢條（歸零失衡 2.6s）</span>
              <span className="font-mono-num text-amber-200">{Math.round(bossPosture)}%</span>
            </div>
            <div className="h-2.5 bg-zinc-900 rounded-full overflow-hidden border border-[rgba(148,140,122,0.28)]">
              <div
                className="h-full bg-amber-400 transition-[width] duration-150"
                style={{ width: `${bossPosture}%` }}
              />
            </div>
          </div>
        </div>

        {/* Live Animated Combat Arena */}
        <CombatStage
          backdropSrc={duelArenaArt}
          shakeKey={shakeKey}
          playerPose={playerPose}
          enemyKind={activeWave.enemyKind}
          enemyPose={visualEnemyPose}
          enemyLabel={activeWave.name.split(' · ')[0]}
          playerLabel={playerName.trim() || '林默'}
          enemyEnraged={bossEnraged}
          comboCount={comboCount}
          windupProgress={windupProgress}
          inParrySweetSpot={inParrySweetSpot}
          vfx={vfx}
          callout={callout}
          speedBadge={`攻速反應 ${currentWindupSec.toFixed(2)}s（極速遞減）`}
          className="h-[200px] sm:h-[240px] mb-3"
          overlayPrompt={
            enemyState === 'windup' ? (
              <div
                className={`pointer-events-none absolute bottom-2.5 left-1/2 -translate-x-1/2 px-3 py-1 rounded text-xs font-black tracking-wide whitespace-nowrap border ${
                  inParrySweetSpot
                    ? 'bg-amber-400/90 border-amber-100 text-black'
                    : 'bg-black/75 border-red-400/60 text-red-200'
                }`}
              >
                {inParrySweetSpot
                  ? `▶ 現在按 Q 完美彈反！`
                  : `${enemyMoveName} 蓄力中…（按 Q 彈反）`}
              </div>
            ) : enemyState === 'stagger' ? (
              <div className="pointer-events-none absolute bottom-2.5 left-1/2 -translate-x-1/2 px-3 py-1 rounded bg-amber-950/90 border border-amber-400/70 text-amber-200 text-xs font-black whitespace-nowrap">
                破防失衡中！快用 J / K / R 猛攻（增傷 +35%）
              </div>
            ) : null
          }
        />

        {/* Windup Bar */}
        <div className="mb-3">
          <div className="flex items-center justify-between text-xs mb-1">
            <span
              className={`font-bold ${
                inParrySweetSpot
                  ? 'text-amber-300'
                  : enemyState === 'windup'
                    ? 'text-red-400'
                    : enemyState === 'stagger'
                      ? 'text-amber-300'
                      : enemyState === 'transition'
                        ? 'text-emerald-300'
                        : 'text-slate-300'
              }`}
            >
              {enemyState === 'windup'
                ? inParrySweetSpot
                  ? `黃金彈反時機：${enemyMoveName}（按 Q！）`
                  : `即將攻擊：${enemyMoveName}`
                : enemyMoveName}
            </span>
            {enemyState === 'windup' && (
              <span className="font-mono-num text-slate-300">
                {Math.max(0, currentWindupSec * (1 - windupProgress)).toFixed(2)}s
              </span>
            )}
          </div>
          <div className="relative h-2.5 bg-zinc-900 rounded-full overflow-hidden border border-[rgba(148,140,122,0.28)]">
            <div
              className="pointer-events-none absolute inset-y-0 right-0 bg-amber-400/25 border-l border-amber-300/70"
              style={{ width: `${(1 - PARRY_SWEET_SPOT) * 100}%` }}
            />
            {enemyState === 'windup' && (
              <div
                className={`h-full transition-[width] duration-75 ${
                  inParrySweetSpot ? 'bg-amber-300' : 'bg-red-500'
                }`}
                style={{ width: `${windupProgress * 100}%` }}
              />
            )}
          </div>
        </div>

        {/* Player Bars */}
        <div className="grid grid-cols-3 gap-3 mb-3.5">
          <div>
            <div className="flex justify-between text-xs mb-1">
              <span className="text-emerald-400 font-semibold">{playerName.trim() || '林默'}生命</span>
              <span className="font-mono-num text-white">{Math.round(playerHp)}/100</span>
            </div>
            <div className="h-2.5 bg-zinc-900 rounded-full overflow-hidden">
              <div
                className="h-full bg-emerald-500 transition-[width] duration-150"
                style={{ width: `${playerHp}%` }}
              />
            </div>
          </div>
          <div>
            <div className="flex justify-between text-xs mb-1">
              <span className="text-yellow-300 font-semibold">體力</span>
              <span className="font-mono-num text-white">{Math.round(playerStamina)}/100</span>
            </div>
            <div className="h-2.5 bg-zinc-900 rounded-full overflow-hidden">
              <div
                className="h-full bg-yellow-400 transition-[width] duration-100"
                style={{ width: `${playerStamina}%` }}
              />
            </div>
          </div>
          <div>
            <div className="flex justify-between text-xs mb-1">
              <span className={finisherReady ? 'text-amber-300 font-black' : 'text-orange-300 font-semibold'}>
                處決氣勢
              </span>
              <span className="font-mono-num text-amber-200">{Math.round(momentum)}%</span>
            </div>
            <div className="h-2.5 bg-zinc-900 rounded-full overflow-hidden">
              <div
                className={`h-full transition-[width] duration-150 ${
                  finisherReady ? 'bg-gradient-to-r from-amber-300 to-red-400' : 'bg-orange-500'
                }`}
                style={{ width: `${momentum}%` }}
              />
            </div>
          </div>
        </div>

        {/* Action Deck */}
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
          <button
            onClick={handleLightCombo}
            disabled={enemyState === 'transition'}
            className={`flex flex-col items-center justify-center py-2.5 px-1.5 rounded-lg border text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 ${
              busy === 'attack'
                ? 'bg-amber-500/40 border-amber-300 text-white'
                : 'bg-white/10 hover:bg-amber-500/25 border-[rgba(148,140,122,0.34)] text-white'
            }`}
          >
            <Sword className="w-4 h-4 text-amber-400 mb-0.5" />
            <span>連擊 {comboStep + 1}/3 (J)</span>
          </button>
          <button
            onClick={handleHeavyCharge}
            disabled={enemyState === 'transition'}
            className="flex flex-col items-center justify-center py-2.5 px-1.5 rounded-lg bg-orange-600/25 hover:bg-orange-600/40 border border-orange-400/50 text-xs font-bold text-orange-100 cursor-pointer disabled:opacity-50"
          >
            <Zap className="w-4 h-4 text-orange-400 mb-0.5" />
            <span>重擊 (K)</span>
          </button>
          <button
            onClick={handleParryBlock}
            disabled={enemyState === 'transition'}
            className={`flex flex-col items-center justify-center py-2.5 px-1.5 rounded-lg border text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 ${
              inParrySweetSpot
                ? 'bg-amber-400/40 border-amber-200 text-amber-100 animate-ready-pulse'
                : busy === 'block'
                  ? 'bg-yellow-400/35 border-yellow-300 text-yellow-100'
                  : 'bg-sky-600/25 hover:bg-sky-500/35 border-sky-400/50 text-sky-100'
            }`}
          >
            <Shield className="w-4 h-4 text-sky-300 mb-0.5" />
            <span>彈反 (Q)</span>
          </button>
          <button
            onClick={handleDodge}
            disabled={enemyState === 'transition'}
            className="flex flex-col items-center justify-center py-2.5 px-1.5 rounded-lg bg-white/10 hover:bg-cyan-500/25 border border-[rgba(148,140,122,0.34)] text-xs font-bold text-white cursor-pointer disabled:opacity-50"
          >
            <Wind className="w-4 h-4 text-cyan-300 mb-0.5" />
            <span>閃避 (C)</span>
          </button>
          <button
            onClick={handleFinisher}
            disabled={enemyState === 'transition' || !finisherReady}
            className={`flex flex-col items-center justify-center py-2.5 px-1.5 rounded-lg border text-xs font-bold transition-colors cursor-pointer disabled:opacity-40 ${
              finisherReady
                ? 'bg-gradient-to-b from-amber-500/50 to-red-600/50 border-amber-200 text-amber-100 animate-ready-pulse'
                : 'bg-red-950/35 border-red-500/30 text-red-200'
            }`}
          >
            <Flame className={`w-4 h-4 mb-0.5 ${finisherReady ? 'text-amber-200' : 'text-red-400'}`} />
            <span>處決 (R)</span>
          </button>
          <button
            onClick={handleHeal}
            disabled={medkits <= 0}
            className="flex flex-col items-center justify-center py-2.5 px-1.5 rounded-lg bg-emerald-600/25 hover:bg-emerald-600/40 disabled:opacity-40 border border-emerald-400/50 text-xs font-bold text-emerald-100 cursor-pointer"
          >
            <HeartPulse className="w-4 h-4 text-emerald-400 mb-0.5" />
            <span>急救×{medkits} (T)</span>
          </button>
        </div>
      </div>
    </div>
  );
}
