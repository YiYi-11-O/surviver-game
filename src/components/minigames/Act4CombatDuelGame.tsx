import { useEffect, useRef, useState } from 'react';
import { HeartPulse, Shield, Sword, Wind, Zap } from 'lucide-react';
import { soundFX } from '../../game/audio';
import type { DifficultyMode } from '../../game/types';
import {
  CombatArenaCanvas,
  type ArenaEnemyPose,
  type ArenaPlayerPose,
  type ArenaPopup,
  type FighterKind,
} from './CombatArenaCanvas';

type EnemyState =
  | 'countdown'
  | 'idle'
  | 'windup'
  | 'strike'
  | 'parried'
  | 'stagger'
  | 'recover'
  | 'transition';

interface WaveConfig {
  label: string;
  name: string;
  hpLabel: string;
  kind: FighterKind;
  maxHp: number;
  baseDmg: number;
  openingDelay: number;
  moves: Array<{ name: string; dur: number }>;
  postureOnParry: number;
}

interface Act4CombatDuelGameProps {
  difficulty: DifficultyMode;
  oneHitWin: boolean;
  playerName?: string;
  onComplete: (result: { won: boolean; score: number; parries: number }) => void;
}

function getWaves(difficulty: DifficultyMode): [WaveConfig, WaveConfig] {
  const hard = difficulty === 'hardcore';
  return [
    {
      label: '第 1 / 2 波',
      name: '瘦子刀手 · 敏捷突襲',
      hpLabel: '刀手生命值',
      kind: 'knife',
      maxHp: hard ? 190 : 140,
      baseDmg: hard ? 17 : 12,
      openingDelay: 2.6,
      moves: [
        { name: '疾步割喉', dur: hard ? 1.45 : 1.75 },
        { name: '側翼反手刺', dur: hard ? 1.55 : 1.85 },
        { name: '二連快刀', dur: hard ? 1.65 : 1.95 },
      ],
      postureOnParry: 50,
    },
    {
      label: '第 2 / 2 波',
      name: '掠奪者頭目 · 鋼棍死鬥',
      hpLabel: '頭目生命值',
      kind: 'boss',
      maxHp: hard ? 280 : 210,
      baseDmg: hard ? 24 : 17,
      openingDelay: 2.8,
      moves: [
        { name: '鋼棍重砸', dur: hard ? 1.7 : 2.0 },
        { name: '掠奪衝鋒', dur: hard ? 1.6 : 1.9 },
        { name: '橫掃連擊', dur: hard ? 1.8 : 2.15 },
      ],
      postureOnParry: 45,
    },
  ];
}

export function Act4CombatDuelGame({
  difficulty,
  oneHitWin,
  playerName = '林默',
  onComplete,
}: Act4CombatDuelGameProps) {
  const waves = getWaves(difficulty);
  const [waveIdx, setWaveIdx] = useState<0 | 1>(0);
  const activeWave = waves[waveIdx];

  const [bossHp, setBossHp] = useState(waves[0].maxHp);
  const [bossPosture, setBossPosture] = useState(100);
  const [playerHp, setPlayerHp] = useState(100);
  const [playerStamina, setPlayerStamina] = useState(100);
  const [comboStep, setComboStep] = useState(0); // 0,1,2
  const [enemyState, setEnemyState] = useState<EnemyState>('countdown');
  const [countdownVal, setCountdownVal] = useState<number | 'go' | null>(3);
  const [enemyPose, setEnemyPose] = useState<ArenaEnemyPose>('enter');
  const [playerPose, setPlayerPose] = useState<ArenaPlayerPose>('idle');
  const [arenaFlash, setArenaFlash] = useState<'none' | 'hit' | 'parry' | 'miss'>('none');
  const [enemyMoveName, setEnemyMoveName] = useState('準備迎戰……');
  const [windupProgress, setWindupProgress] = useState(0);
  const [parryCount, setParryCount] = useState(0);
  const [medkits, setMedkits] = useState(2);
  const [floatingText, setFloatingText] = useState<ArenaPopup | null>(null);
  const [busy, setBusy] = useState<'none' | 'block' | 'dodge' | 'attack'>('none');

  const parryWindowRef = useRef(0);
  const dodgeWindowRef = useRef(0);
  const bossStateRef = useRef<EnemyState>('countdown');
  const bossTimerRef = useRef(waves[0].openingDelay);
  const windupDurationRef = useRef(1.8);
  const windupElapsedRef = useRef(0);
  const pendingStrikeOutcomeRef = useRef<'parry' | 'dodge' | 'hit'>('hit');
  const doneRef = useRef(false);
  const hpRef = useRef(100);
  const bossHpRef = useRef(waves[0].maxHp);
  const bossPostureRef = useRef(100);
  const parriesRef = useRef(0);
  const waveIdxRef = useRef<0 | 1>(0);
  const playerPoseTimerRef = useRef<number | null>(null);
  const enemyHitTimerRef = useRef<number | null>(null);
  const flashTimerRef = useRef<number | null>(null);
  const countdownTimersRef = useRef<number[]>([]);
  const popupIdRef = useRef(1);

  bossStateRef.current = enemyState;
  hpRef.current = playerHp;
  bossHpRef.current = bossHp;
  bossPostureRef.current = bossPosture;
  waveIdxRef.current = waveIdx;

  const clearCountdownTimers = () => {
    countdownTimersRef.current.forEach((id) => window.clearTimeout(id));
    countdownTimersRef.current = [];
  };

  const runCountdown = (openingDelay: number, readyLabel: string) => {
    clearCountdownTimers();
    setEnemyState('countdown');
    bossStateRef.current = 'countdown';
    setEnemyPose('enter');
    setWindupProgress(0);
    setEnemyMoveName('準備迎戰……');
    setCountdownVal(3);
    soundFX.uiClick();

    countdownTimersRef.current.push(
      window.setTimeout(() => {
        if (bossStateRef.current === 'countdown') setEnemyPose('idle');
      }, 560),
    );
    countdownTimersRef.current.push(
      window.setTimeout(() => {
        if (doneRef.current) return;
        setCountdownVal(2);
        soundFX.uiClick();
      }, 900),
    );
    countdownTimersRef.current.push(
      window.setTimeout(() => {
        if (doneRef.current) return;
        setCountdownVal(1);
        soundFX.uiClick();
      }, 1800),
    );
    countdownTimersRef.current.push(
      window.setTimeout(() => {
        if (doneRef.current) return;
        setCountdownVal('go');
        soundFX.doorSlam();
      }, 2700),
    );
    countdownTimersRef.current.push(
      window.setTimeout(() => {
        if (doneRef.current) return;
        setCountdownVal(null);
        setEnemyState('idle');
        bossStateRef.current = 'idle';
        setEnemyPose('idle');
        setEnemyMoveName(readyLabel);
        bossTimerRef.current = openingDelay;
      }, 3350),
    );
  };

  // Start Wave 1 with 3-2-1 countdown
  useEffect(() => {
    runCountdown(waves[0].openingDelay, '架勢對峙');
    return () => {
      clearCountdownTimers();
      if (playerPoseTimerRef.current) window.clearTimeout(playerPoseTimerRef.current);
      if (enemyHitTimerRef.current) window.clearTimeout(enemyHitTimerRef.current);
      if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const popText = (text: string, color: string, target: 'player' | 'enemy' | 'center' = 'center') => {
    const id = popupIdRef.current++;
    setFloatingText({ text, color, target, id });
  };

  const triggerPlayerPose = (pose: ArenaPlayerPose, ms: number) => {
    if (playerPoseTimerRef.current) window.clearTimeout(playerPoseTimerRef.current);
    setPlayerPose(pose);
    playerPoseTimerRef.current = window.setTimeout(() => {
      setPlayerPose('idle');
    }, ms);
  };

  const triggerArenaFlash = (kind: 'hit' | 'parry' | 'miss', ms = 180) => {
    if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
    setArenaFlash(kind);
    flashTimerRef.current = window.setTimeout(() => setArenaFlash('none'), ms);
  };

  const finish = (won: boolean) => {
    if (doneRef.current) return;
    doneRef.current = true;
    clearCountdownTimers();
    const score = won
      ? Math.max(500, 1200 + parriesRef.current * 260 + Math.round(hpRef.current * 6))
      : 160;
    onComplete({ won, score, parries: parriesRef.current });
  };

  const advanceOrFinishWave = () => {
    if (waveIdxRef.current === 0) {
      soundFX.systemDing();
      setEnemyState('transition');
      bossStateRef.current = 'transition';
      setEnemyPose('down');
      setEnemyMoveName('第一波擊破！重整呼吸……');
      setWindupProgress(0);
      popText('刀手擊倒 · HP +28', '#7ab587', 'enemy');
      window.setTimeout(() => {
        if (doneRef.current) return;
        const nextWave = waves[1];
        setWaveIdx(1);
        waveIdxRef.current = 1;
        setBossHp(nextWave.maxHp);
        bossHpRef.current = nextWave.maxHp;
        setBossPosture(100);
        bossPostureRef.current = 100;
        setPlayerHp((h) => Math.min(100, h + 28));
        setPlayerStamina(100);
        popText('第二波：光頭頭目登場！', '#cc7a45', 'enemy');
        runCountdown(nextWave.openingDelay, '頭目登場 · 架勢對峙');
      }, 1250);
    } else {
      soundFX.systemDing();
      setEnemyState('transition');
      bossStateRef.current = 'transition';
      setEnemyPose('down');
      popText('頭目擊破！', '#d9be75', 'enemy');
      window.setTimeout(() => finish(true), 650);
    }
  };

  const dealBossDamage = (raw: number, postureDmg: number, label: string, color: string) => {
    if (bossStateRef.current === 'transition' || bossStateRef.current === 'countdown') return;
    if (oneHitWin) {
      soundFX.qteSuccess();
      setBossHp(0);
      bossHpRef.current = 0;
      popText('一擊必殺！', '#d98952', 'enemy');
      window.setTimeout(() => advanceOrFinishWave(), 350);
      return;
    }
    const isStaggered = bossStateRef.current === 'stagger';
    const dmg = Math.round(raw * (isStaggered ? 1.3 : 1));
    const nextHp = Math.max(0, bossHpRef.current - dmg);
    const nextPosture = Math.max(0, bossPostureRef.current - postureDmg);
    setBossHp(nextHp);
    bossHpRef.current = nextHp;
    setBossPosture(nextPosture);
    bossPostureRef.current = nextPosture;
    popText(`${label} -${dmg}`, color, 'enemy');

    if (nextHp <= 0) {
      advanceOrFinishWave();
      return;
    }
    if (nextPosture <= 0 && bossStateRef.current !== 'stagger') {
      soundFX.doorSlam();
      setEnemyState('stagger');
      setEnemyPose('stagger');
      setEnemyMoveName('失衡破防（增傷 +30%）');
      bossTimerRef.current = 3.2;
      setWindupProgress(0);
      popText('失衡破防！', '#f5d26b', 'enemy');
      return;
    }

    if (bossStateRef.current === 'idle' || bossStateRef.current === 'recover') {
      setEnemyPose('hit');
      if (enemyHitTimerRef.current) window.clearTimeout(enemyHitTimerRef.current);
      enemyHitTimerRef.current = window.setTimeout(() => {
        if (bossStateRef.current === 'idle' || bossStateRef.current === 'recover') {
          setEnemyPose('idle');
        }
      }, 220);
    }
  };

  const locked = enemyState === 'transition' || enemyState === 'countdown';

  const handleLightCombo = () => {
    if (doneRef.current || locked || playerStamina < 12) return;
    soundFX.uiClick();
    const mult = comboStep === 0 ? 1 : comboStep === 1 ? 1.15 : 1.45;
    const names = ['橫斬', '反手斜斬', '突刺重斬'];
    const poses: ArenaPlayerPose[] = ['attack1', 'attack2', 'attack3'];
    setPlayerStamina((s) => Math.max(0, s - 12));
    setBusy('attack');
    triggerPlayerPose(poses[comboStep], 280);
    window.setTimeout(() => setBusy('none'), 160);
    dealBossDamage(16 * mult, 12 * mult, names[comboStep], '#d98952');
    setComboStep((c) => (c + 1) % 3);
  };

  const handleHeavyCharge = () => {
    if (doneRef.current || locked || playerStamina < 28) return;
    soundFX.heavyKick();
    setPlayerStamina((s) => Math.max(0, s - 28));
    setBusy('attack');
    triggerPlayerPose('heavy', 360);
    window.setTimeout(() => setBusy('none'), 240);
    dealBossDamage(38, 42, '蓄力破甲重擊', '#cc7a45');
    setComboStep(0);
  };

  const handleParryBlock = () => {
    if (doneRef.current || locked) return;
    soundFX.rotateItem();
    parryWindowRef.current = 0.42;
    setBusy('block');
    triggerPlayerPose('block', 440);
    window.setTimeout(() => setBusy('none'), 440);
  };

  const handleDodge = () => {
    if (doneRef.current || locked || playerStamina < 18) return;
    soundFX.uiClick();
    setPlayerStamina((s) => Math.max(0, s - 18));
    dodgeWindowRef.current = 0.58;
    setBusy('dodge');
    triggerPlayerPose('dodge', 380);
    window.setTimeout(() => setBusy('none'), 360);
  };

  const handleHeal = () => {
    if (doneRef.current || locked || medkits <= 0 || playerHp >= 100) return;
    soundFX.lootSparkle();
    setMedkits((m) => m - 1);
    setPlayerHp((h) => Math.min(100, h + 42));
    triggerPlayerPose('heal', 320);
    popText('急救 +42', '#7ab587', 'player');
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

  // Enemy AI FSM Loop (generous opening delay, slow readable windup -> strike -> parried/recover)
  useEffect(() => {
    const tick = window.setInterval(() => {
      if (doneRef.current) return;
      const dt = 0.05;
      const wave = getWaves(difficulty)[waveIdxRef.current];

      if (parryWindowRef.current > 0) parryWindowRef.current = Math.max(0, parryWindowRef.current - dt);
      if (dodgeWindowRef.current > 0) dodgeWindowRef.current = Math.max(0, dodgeWindowRef.current - dt);
      setPlayerStamina((s) => Math.min(100, s + 18 * dt));

      const st = bossStateRef.current;
      if (st === 'transition' || st === 'countdown') return;

      if (st === 'idle' || st === 'recover' || st === 'parried') {
        bossTimerRef.current -= dt;
        if (bossTimerRef.current <= 0) {
          const pick = wave.moves[Math.floor(Math.random() * wave.moves.length)];
          windupDurationRef.current = pick.dur;
          windupElapsedRef.current = 0;
          setEnemyMoveName(pick.name);
          setEnemyState('windup');
          setEnemyPose('windup');
        }
      } else if (st === 'windup') {
        windupElapsedRef.current += dt;
        const p = Math.min(1, windupElapsedRef.current / windupDurationRef.current);
        setWindupProgress(p);
        if (p >= 1) {
          setWindupProgress(0);
          setEnemyState('strike');
          setEnemyPose('strike');
          bossTimerRef.current = 0.34;

          if (parryWindowRef.current > 0) {
            pendingStrikeOutcomeRef.current = 'parry';
          } else if (dodgeWindowRef.current > 0) {
            pendingStrikeOutcomeRef.current = 'dodge';
          } else {
            pendingStrikeOutcomeRef.current = 'hit';
          }
        }
      } else if (st === 'strike') {
        bossTimerRef.current -= dt;
        if (bossTimerRef.current <= 0) {
          const outcome = pendingStrikeOutcomeRef.current;
          if (outcome === 'parry' || parryWindowRef.current > 0) {
            soundFX.qteSuccess();
            triggerArenaFlash('parry', 220);
            triggerPlayerPose('parry', 320);
            parriesRef.current += 1;
            setParryCount(parriesRef.current);
            setPlayerStamina((s) => Math.min(100, s + 30));
            const nextPosture = Math.max(0, bossPostureRef.current - wave.postureOnParry);
            setBossPosture(nextPosture);
            bossPostureRef.current = nextPosture;
            popText('完美彈反！', '#ffd86b', 'center');
            if (nextPosture <= 0) {
              setEnemyState('stagger');
              setEnemyPose('stagger');
              setEnemyMoveName('彈反崩架勢！');
              bossTimerRef.current = 3.2;
            } else {
              setEnemyState('parried');
              setEnemyPose('parried');
              setEnemyMoveName('被彈開硬直');
              bossTimerRef.current = 1.65;
            }
          } else if (outcome === 'dodge' || dodgeWindowRef.current > 0) {
            soundFX.uiClick();
            popText('閃避！', '#7fb4c7', 'player');
            setEnemyState('recover');
            setEnemyPose('recover');
            setEnemyMoveName('揮空');
            bossTimerRef.current = 1.5;
          } else {
            soundFX.qteMiss();
            triggerArenaFlash('hit', 200);
            triggerPlayerPose('hit', 260);
            const dmg = wave.baseDmg;
            const nextHp = Math.max(0, hpRef.current - dmg);
            setPlayerHp(nextHp);
            popText(`-${dmg}`, '#ff695e', 'player');
            if (nextHp <= 0) {
              finish(false);
              return;
            }
            setEnemyState('recover');
            setEnemyPose('recover');
            setEnemyMoveName('收招');
            bossTimerRef.current = 1.65;
          }
        }
      } else if (st === 'stagger') {
        bossTimerRef.current -= dt;
        if (bossTimerRef.current <= 0) {
          setBossPosture(100);
          bossPostureRef.current = 100;
          setEnemyState('idle');
          setEnemyPose('idle');
          setEnemyMoveName('架勢恢復');
          bossTimerRef.current = 1.55;
        }
      }
    }, 50);

    return () => window.clearInterval(tick);
  }, [difficulty]);

  return (
    <div className="fixed inset-0 z-30 flex justify-center overflow-y-auto overscroll-y-contain p-4 pt-20 pb-6 bg-black/55">
      <div className="my-auto w-full max-w-[780px] bg-[#111514]/96 border border-[rgba(204,118,68,0.48)] rounded-md p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <div className="text-xs text-[#d98952] font-semibold font-mono-num">
              廢土實戰 · {activeWave.label}
            </div>
            <h3 className="font-display text-lg font-bold text-[#e5e0d5]">{activeWave.name}</h3>
          </div>
          <div className="flex items-center gap-4 text-xs font-mono-num">
            <span className="text-[#9aa09a]">
              波次：<strong className="text-[#e5e0d5]">{waveIdx + 1}/2</strong>
            </span>
            <span className="text-[#dfb074]">完美彈反：{parryCount} 次</span>
          </div>
        </div>

        {/* Live Animated Combat Arena with Countdown Overlay */}
        <div className="relative mb-3.5">
          <CombatArenaCanvas
            height={224}
            state={{
              enemyKind: activeWave.kind,
              enemyName: waveIdx === 0 ? '瘦子刀手' : '光頭頭目',
              enemyPose,
              enemyMoveName,
              windupProgress,
              playerPose,
              playerName: playerName.trim() || '林默',
              flash: arenaFlash,
              enemyHpRatio: bossHp / activeWave.maxHp,
              playerHpRatio: playerHp / 100,
              popup: floatingText,
            }}
          />
          {countdownVal !== null && (
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center rounded-md bg-black/40">
              <div className="text-xs font-semibold tracking-[0.26em] text-[#d6cbb8] mb-1">
                {waveIdx === 0 ? '第一波開戰倒數' : '頭目登場倒數'}
              </div>
              <div
                key={String(countdownVal)}
                className={`font-display font-black leading-none drop-shadow-[0_6px_24px_rgba(0,0,0,0.95)] ${
                  countdownVal === 'go'
                    ? 'text-5xl text-[#d98952] tracking-[0.18em]'
                    : 'text-7xl text-[#f0eadf] tabular-nums'
                }`}
              >
                {countdownVal === 'go' ? '開戰！' : countdownVal}
              </div>
            </div>
          )}
        </div>

        {/* Enemy Bars & Telegraph */}
        <div className="p-3 rounded-md bg-black/50 border border-[rgba(148,140,122,0.28)] mb-3.5">
          <div className="flex justify-between text-xs mb-1">
            <span className="font-bold text-[#e06c65]">{activeWave.hpLabel}</span>
            <span className="font-mono-num text-[#e5e0d5]">
              {Math.round(bossHp)} / {activeWave.maxHp}
            </span>
          </div>
          <div className="h-2.5 bg-zinc-900 rounded-sm overflow-hidden border border-[rgba(148,140,122,0.28)] mb-2">
            <div
              className="h-full bg-gradient-to-r from-[#822222] to-[#c93c3c] transition-[width] duration-150"
              style={{ width: `${(bossHp / activeWave.maxHp) * 100}%` }}
            />
          </div>

          <div className="flex items-center justify-between gap-3">
            <div className="flex-1">
              <div className="flex justify-between text-[11px] mb-1">
                <span className="text-[#dfb074]">架勢條（歸零失衡 3 秒）</span>
                <span className="font-mono-num text-[#e5e0d5]">{Math.round(bossPosture)}%</span>
              </div>
              <div className="h-1.5 bg-zinc-900 rounded-sm overflow-hidden">
                <div
                  className="h-full bg-[#d98952] transition-[width] duration-150"
                  style={{ width: `${bossPosture}%` }}
                />
              </div>
            </div>
            <div
              className={`px-3 py-1.5 rounded-sm border text-xs font-bold whitespace-nowrap ${
                enemyState === 'windup' || enemyState === 'strike'
                  ? 'bg-red-950/80 border-red-500/70 text-red-200'
                  : enemyState === 'stagger' || enemyState === 'parried'
                    ? 'bg-amber-950/70 border-amber-400/60 text-amber-200'
                    : enemyState === 'transition'
                      ? 'bg-emerald-950/70 border-emerald-400/60 text-emerald-200'
                      : 'bg-zinc-950/80 border-[rgba(148,140,122,0.28)] text-[#cfc9bc]'
              }`}
            >
              {enemyState === 'windup'
                ? `即將出招：${enemyMoveName}（Q 彈反）`
                : enemyState === 'strike'
                  ? `${enemyMoveName}！`
                  : enemyMoveName}
            </div>
          </div>

          {enemyState === 'windup' && (
            <div className="mt-2 h-1.5 bg-zinc-900 rounded-sm overflow-hidden">
              <div
                className="h-full bg-[#c93c3c]"
                style={{ width: `${windupProgress * 100}%` }}
              />
            </div>
          )}
        </div>

        {/* Player Bars */}
        <div className="grid grid-cols-2 gap-4 mb-3.5">
          <div>
            <div className="flex justify-between text-xs mb-1">
              <span className="text-[#7ab587] font-semibold">{playerName.trim() || '林默'}生命</span>
              <span className="font-mono-num text-[#e5e0d5]">{Math.round(playerHp)}/100</span>
            </div>
            <div className="h-2 bg-zinc-900 rounded-sm overflow-hidden">
              <div
                className="h-full bg-[#659971] transition-[width] duration-150"
                style={{ width: `${playerHp}%` }}
              />
            </div>
          </div>
          <div>
            <div className="flex justify-between text-xs mb-1">
              <span className="text-[#d9be75] font-semibold">體力</span>
              <span className="font-mono-num text-[#e5e0d5]">{Math.round(playerStamina)}/100</span>
            </div>
            <div className="h-2 bg-zinc-900 rounded-sm overflow-hidden">
              <div
                className="h-full bg-[#d9be75] transition-[width] duration-100"
                style={{ width: `${playerStamina}%` }}
              />
            </div>
          </div>
        </div>

        {/* Action Deck */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          <button
            onClick={handleLightCombo}
            disabled={locked}
            className={`flex flex-col items-center justify-center py-2.5 px-2 rounded-sm border text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 ${
              busy === 'attack'
                ? 'bg-[#c46838]/40 border-[#d98952] text-white'
                : 'bg-white/8 hover:bg-[#c46838]/25 border-[rgba(148,140,122,0.34)] text-[#e5e0d5]'
            }`}
          >
            <Sword className="w-4 h-4 text-[#d98952] mb-1" />
            <span>連擊 {comboStep + 1}/3 (J)</span>
          </button>
          <button
            onClick={handleHeavyCharge}
            disabled={locked}
            className="flex flex-col items-center justify-center py-2.5 px-2 rounded-sm bg-[#7d3a1a]/35 hover:bg-[#c46838]/35 border border-[#c46838]/55 text-xs font-bold text-[#f0eadf] cursor-pointer disabled:opacity-50"
          >
            <Zap className="w-4 h-4 text-[#e3a272] mb-1" />
            <span>破甲重擊 (K)</span>
          </button>
          <button
            onClick={handleParryBlock}
            disabled={locked}
            className={`flex flex-col items-center justify-center py-2.5 px-2 rounded-sm border text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 ${
              busy === 'block'
                ? 'bg-[#d9be75]/35 border-[#f5d26b] text-[#fff4df]'
                : 'bg-[#2a3b42]/55 hover:bg-[#5096ad]/35 border-[#6c9eb0]/55 text-[#d8e6ea]'
            }`}
          >
            <Shield className="w-4 h-4 text-[#7fb4c7] mb-1" />
            <span>彈反格擋 (Q)</span>
          </button>
          <button
            onClick={handleDodge}
            disabled={locked}
            className="flex flex-col items-center justify-center py-2.5 px-2 rounded-sm bg-white/8 hover:bg-[#5096ad]/25 border border-[rgba(148,140,122,0.34)] text-xs font-bold text-[#e5e0d5] cursor-pointer disabled:opacity-50"
          >
            <Wind className="w-4 h-4 text-[#7fb4c7] mb-1" />
            <span>翻滾閃避 (C)</span>
          </button>
          <button
            onClick={handleHeal}
            disabled={locked || medkits <= 0}
            className="col-span-2 sm:col-span-1 flex flex-col items-center justify-center py-2.5 px-2 rounded-sm bg-[#253b2b]/65 hover:bg-[#385e42]/65 disabled:opacity-40 border border-[#659971]/55 text-xs font-bold text-[#d8e6da] cursor-pointer"
          >
            <HeartPulse className="w-4 h-4 text-[#7ab587] mb-1" />
            <span>急救×{medkits} (T)</span>
          </button>
        </div>
      </div>
    </div>
  );
}
