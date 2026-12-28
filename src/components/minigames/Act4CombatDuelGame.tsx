import { useEffect, useRef, useState } from 'react';
import { HeartPulse, Shield, Sword, Wind, Zap } from 'lucide-react';
import { soundFX } from '../../game/audio';
import type { DifficultyMode } from '../../game/types';

type EnemyState = 'idle' | 'windup' | 'strike' | 'stagger' | 'recover' | 'transition';

interface WaveConfig {
  label: string;
  name: string;
  hpLabel: string;
  maxHp: number;
  baseDmg: number;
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
      maxHp: hard ? 190 : 140,
      baseDmg: hard ? 17 : 12,
      moves: [
        { name: '疾步割喉', dur: hard ? 0.68 : 0.92 },
        { name: '側翼反手刺', dur: hard ? 0.72 : 0.96 },
        { name: '二連快刀', dur: hard ? 0.76 : 1.0 },
      ],
      postureOnParry: 50,
    },
    {
      label: '第 2 / 2 波',
      name: '掠奪者頭目 · 鋼棍死鬥',
      hpLabel: '頭目生命值',
      maxHp: hard ? 280 : 210,
      baseDmg: hard ? 24 : 17,
      moves: [
        { name: '鋼棍重砸', dur: hard ? 0.85 : 1.15 },
        { name: '掠奪衝鋒', dur: hard ? 0.78 : 1.05 },
        { name: '橫掃連擊', dur: hard ? 0.92 : 1.2 },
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
  const [enemyState, setEnemyState] = useState<EnemyState>('idle');
  const [enemyMoveName, setEnemyMoveName] = useState('架勢對峙');
  const [windupProgress, setWindupProgress] = useState(0);
  const [parryCount, setParryCount] = useState(0);
  const [medkits, setMedkits] = useState(2);
  const [floatingText, setFloatingText] = useState<{ text: string; color: string; id: number } | null>(null);
  const [busy, setBusy] = useState<'none' | 'block' | 'dodge' | 'attack'>('none');

  const parryWindowRef = useRef(0);
  const dodgeWindowRef = useRef(0);
  const bossStateRef = useRef<EnemyState>('idle');
  const bossTimerRef = useRef(1.1);
  const windupDurationRef = useRef(1.0);
  const windupElapsedRef = useRef(0);
  const doneRef = useRef(false);
  const hpRef = useRef(100);
  const bossHpRef = useRef(waves[0].maxHp);
  const bossPostureRef = useRef(100);
  const parriesRef = useRef(0);
  const waveIdxRef = useRef<0 | 1>(0);

  bossStateRef.current = enemyState;
  hpRef.current = playerHp;
  bossHpRef.current = bossHp;
  bossPostureRef.current = bossPosture;
  waveIdxRef.current = waveIdx;

  const popText = (text: string, color: string) => {
    setFloatingText({ text, color, id: Math.random() });
  };

  const finish = (won: boolean) => {
    if (doneRef.current) return;
    doneRef.current = true;
    const score = won
      ? Math.max(500, 1200 + parriesRef.current * 260 + Math.round(hpRef.current * 6))
      : 160;
    onComplete({ won, score, parries: parriesRef.current });
  };

  const advanceOrFinishWave = () => {
    if (waveIdxRef.current === 0) {
      soundFX.systemDing();
      setEnemyState('transition');
      setEnemyMoveName('第一波擊破！重整呼吸……');
      setWindupProgress(0);
      popText('刀手擊倒 · HP +28', '#7ab587');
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
        setEnemyState('idle');
        setEnemyMoveName('頭目登場 · 架勢對峙');
        bossTimerRef.current = 1.25;
        soundFX.doorSlam();
        popText('第二波：頭目登場！', '#cc7a45');
      }, 1150);
    } else {
      soundFX.systemDing();
      window.setTimeout(() => finish(true), 450);
    }
  };

  const dealBossDamage = (raw: number, postureDmg: number, label: string, color: string) => {
    if (bossStateRef.current === 'transition') return;
    if (oneHitWin) {
      soundFX.qteSuccess();
      setBossHp(0);
      bossHpRef.current = 0;
      popText('一擊必殺！', '#d98952');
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
    popText(`${label} -${dmg}`, color);

    if (nextHp <= 0) {
      advanceOrFinishWave();
      return;
    }
    if (nextPosture <= 0 && bossStateRef.current !== 'stagger') {
      soundFX.doorSlam();
      setEnemyState('stagger');
      setEnemyMoveName('失衡破防（增傷 +30%）');
      bossTimerRef.current = 3.0;
      setWindupProgress(0);
    }
  };

  const handleLightCombo = () => {
    if (doneRef.current || bossStateRef.current === 'transition' || playerStamina < 12) return;
    soundFX.uiClick();
    const mult = comboStep === 0 ? 1 : comboStep === 1 ? 1.15 : 1.45;
    const names = ['橫斬', '反手斜斬', '突刺重斬'];
    setPlayerStamina((s) => Math.max(0, s - 12));
    setBusy('attack');
    window.setTimeout(() => setBusy('none'), 160);
    dealBossDamage(16 * mult, 12 * mult, names[comboStep], '#d98952');
    setComboStep((c) => (c + 1) % 3);
  };

  const handleHeavyCharge = () => {
    if (doneRef.current || bossStateRef.current === 'transition' || playerStamina < 28) return;
    soundFX.heavyKick();
    setPlayerStamina((s) => Math.max(0, s - 28));
    setBusy('attack');
    window.setTimeout(() => setBusy('none'), 240);
    dealBossDamage(38, 42, '蓄力破甲重擊', '#cc7a45');
    setComboStep(0);
  };

  const handleParryBlock = () => {
    if (doneRef.current || bossStateRef.current === 'transition') return;
    soundFX.rotateItem();
    parryWindowRef.current = 0.28;
    setBusy('block');
    window.setTimeout(() => setBusy('none'), 380);
  };

  const handleDodge = () => {
    if (doneRef.current || bossStateRef.current === 'transition' || playerStamina < 18) return;
    soundFX.uiClick();
    setPlayerStamina((s) => Math.max(0, s - 18));
    dodgeWindowRef.current = 0.45;
    setBusy('dodge');
    window.setTimeout(() => setBusy('none'), 320);
  };

  const handleHeal = () => {
    if (doneRef.current || medkits <= 0 || playerHp >= 100) return;
    soundFX.lootSparkle();
    setMedkits((m) => m - 1);
    setPlayerHp((h) => Math.min(100, h + 42));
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

  // Enemy AI FSM Loop
  useEffect(() => {
    const tick = window.setInterval(() => {
      if (doneRef.current) return;
      const dt = 0.05;
      const wave = getWaves(difficulty)[waveIdxRef.current];

      if (parryWindowRef.current > 0) parryWindowRef.current = Math.max(0, parryWindowRef.current - dt);
      if (dodgeWindowRef.current > 0) dodgeWindowRef.current = Math.max(0, dodgeWindowRef.current - dt);
      setPlayerStamina((s) => Math.min(100, s + 18 * dt));

      const st = bossStateRef.current;
      if (st === 'transition') return;

      if (st === 'idle' || st === 'recover') {
        bossTimerRef.current -= dt;
        if (bossTimerRef.current <= 0) {
          const pick = wave.moves[Math.floor(Math.random() * wave.moves.length)];
          windupDurationRef.current = pick.dur;
          windupElapsedRef.current = 0;
          setEnemyMoveName(pick.name);
          setEnemyState('windup');
        }
      } else if (st === 'windup') {
        windupElapsedRef.current += dt;
        const p = Math.min(1, windupElapsedRef.current / windupDurationRef.current);
        setWindupProgress(p);
        if (p >= 1) {
          if (parryWindowRef.current > 0) {
            soundFX.qteSuccess();
            parriesRef.current += 1;
            setParryCount(parriesRef.current);
            setPlayerStamina((s) => Math.min(100, s + 30));
            const nextPosture = Math.max(0, bossPostureRef.current - wave.postureOnParry);
            setBossPosture(nextPosture);
            bossPostureRef.current = nextPosture;
            popText('完美彈反！金色火花！', '#d9be75');
            if (nextPosture <= 0) {
              setEnemyState('stagger');
              setEnemyMoveName('彈反崩架勢！');
              bossTimerRef.current = 3.0;
            } else {
              setEnemyState('recover');
              setEnemyMoveName('被彈開硬直');
              bossTimerRef.current = 0.95;
            }
          } else if (dodgeWindowRef.current > 0) {
            soundFX.uiClick();
            popText('閃避無敵幀！', '#6c9eb0');
            setEnemyState('recover');
            setEnemyMoveName('揮空');
            bossTimerRef.current = 0.8;
          } else {
            soundFX.qteMiss();
            const dmg = wave.baseDmg;
            const nextHp = Math.max(0, hpRef.current - dmg);
            setPlayerHp(nextHp);
            popText(`被命中 -${dmg}`, '#c93c3c');
            if (nextHp <= 0) {
              finish(false);
              return;
            }
            setEnemyState('recover');
            setEnemyMoveName('收招');
            bossTimerRef.current = 0.85;
          }
          setWindupProgress(0);
        }
      } else if (st === 'stagger') {
        bossTimerRef.current -= dt;
        if (bossTimerRef.current <= 0) {
          setBossPosture(100);
          bossPostureRef.current = 100;
          setEnemyState('idle');
          setEnemyMoveName('架勢恢復');
          bossTimerRef.current = 0.95;
        }
      }
    }, 50);

    return () => window.clearInterval(tick);
  }, [difficulty]);

  return (
    <div className="fixed inset-0 z-30 flex justify-center overflow-y-auto overscroll-y-contain p-4 pt-24 pb-6 bg-black/50">
      <div className="my-auto w-full max-w-[780px] bg-[#111514]/96 border border-orange-500/40 rounded-md p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <div className="text-xs text-orange-400 font-semibold font-mono-num">
              小遊戲 · 廢土實戰 · {activeWave.label}
            </div>
            <h3 className="text-lg font-bold text-white">{activeWave.name}</h3>
          </div>
          <div className="flex items-center gap-4 text-xs font-mono-num">
            <span className="text-slate-400">
              波次：<strong className="text-white">{waveIdx + 1}/2</strong>
            </span>
            <span className="text-amber-300">完美彈反：{parryCount} 次</span>
          </div>
        </div>

        {/* Enemy Bars */}
        <div className="p-4 rounded-xl bg-black/55 border border-[rgba(148,140,122,0.28)] mb-5">
          <div className="flex justify-between text-xs mb-1">
            <span className="font-bold text-red-400">{activeWave.hpLabel}</span>
            <span className="font-mono-num text-white">
              {Math.round(bossHp)} / {activeWave.maxHp}
            </span>
          </div>
          <div className="h-3 bg-zinc-900 rounded-full overflow-hidden border border-[rgba(148,140,122,0.28)] mb-2.5">
            <div
              className={`h-full transition-[width] duration-150 ${
                waveIdx === 0
                  ? 'bg-gradient-to-r from-amber-600 to-red-500'
                  : 'bg-gradient-to-r from-red-700 to-orange-500'
              }`}
              style={{ width: `${(bossHp / activeWave.maxHp) * 100}%` }}
            />
          </div>

          <div className="flex justify-between text-[11px] mb-1">
            <span className="text-amber-300">敵方架勢條（歸零失衡 3 秒）</span>
            <span className="font-mono-num text-amber-200">{Math.round(bossPosture)}%</span>
          </div>
          <div className="h-2 bg-zinc-900 rounded-full overflow-hidden mb-3">
            <div
              className="h-full bg-amber-400 transition-[width] duration-150"
              style={{ width: `${bossPosture}%` }}
            />
          </div>

          {/* Telegraph Banner */}
          <div className="flex items-center justify-between gap-3 h-12 px-3 rounded-lg bg-zinc-950/90 border border-[rgba(148,140,122,0.28)]">
            <span
              className={`text-sm font-bold ${
                enemyState === 'windup'
                  ? 'text-red-400'
                  : enemyState === 'stagger'
                    ? 'text-amber-300'
                    : enemyState === 'transition'
                      ? 'text-emerald-300'
                      : 'text-slate-300'
              }`}
            >
              {enemyState === 'windup' ? `即將攻擊：${enemyMoveName}（快按 Q 彈反！）` : enemyMoveName}
            </span>
            {floatingText && (
              <span
                key={floatingText.id}
                className="text-sm font-black whitespace-nowrap"
                style={{ color: floatingText.color }}
              >
                {floatingText.text}
              </span>
            )}
          </div>

          {enemyState === 'windup' && (
            <div className="mt-2 h-2 bg-zinc-900 rounded-full overflow-hidden">
              <div
                className="h-full bg-red-500"
                style={{ width: `${windupProgress * 100}%` }}
              />
            </div>
          )}
        </div>

        {/* Player Bars */}
        <div className="grid grid-cols-2 gap-4 mb-4">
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
        </div>

        {/* Action Deck */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          <button
            onClick={handleLightCombo}
            disabled={enemyState === 'transition'}
            className={`flex flex-col items-center justify-center py-3 px-2 rounded-lg border text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 ${
              busy === 'attack'
                ? 'bg-amber-500/40 border-amber-300 text-white'
                : 'bg-white/10 hover:bg-amber-500/25 border-[rgba(148,140,122,0.34)] text-white'
            }`}
          >
            <Sword className="w-5 h-5 text-amber-400 mb-1" />
            <span>連擊 {comboStep + 1}/3 (J)</span>
          </button>
          <button
            onClick={handleHeavyCharge}
            disabled={enemyState === 'transition'}
            className="flex flex-col items-center justify-center py-3 px-2 rounded-lg bg-orange-600/25 hover:bg-orange-600/40 border border-orange-400/50 text-xs font-bold text-orange-100 cursor-pointer disabled:opacity-50"
          >
            <Zap className="w-5 h-5 text-orange-400 mb-1" />
            <span>破甲重擊 (K)</span>
          </button>
          <button
            onClick={handleParryBlock}
            disabled={enemyState === 'transition'}
            className={`flex flex-col items-center justify-center py-3 px-2 rounded-lg border text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 ${
              busy === 'block'
                ? 'bg-yellow-400/35 border-yellow-300 text-yellow-100'
                : 'bg-sky-600/25 hover:bg-sky-500/35 border-sky-400/50 text-sky-100'
            }`}
          >
            <Shield className="w-5 h-5 text-sky-300 mb-1" />
            <span>彈反格擋 (Q)</span>
          </button>
          <button
            onClick={handleDodge}
            disabled={enemyState === 'transition'}
            className="flex flex-col items-center justify-center py-3 px-2 rounded-lg bg-white/10 hover:bg-cyan-500/25 border border-[rgba(148,140,122,0.34)] text-xs font-bold text-white cursor-pointer disabled:opacity-50"
          >
            <Wind className="w-5 h-5 text-cyan-300 mb-1" />
            <span>翻滾閃避 (C)</span>
          </button>
          <button
            onClick={handleHeal}
            disabled={medkits <= 0}
            className="col-span-2 sm:col-span-1 flex flex-col items-center justify-center py-3 px-2 rounded-lg bg-emerald-600/25 hover:bg-emerald-600/40 disabled:opacity-40 border border-emerald-400/50 text-xs font-bold text-emerald-100 cursor-pointer"
          >
            <HeartPulse className="w-5 h-5 text-emerald-400 mb-1" />
            <span>急救×{medkits} (T)</span>
          </button>
        </div>
      </div>
    </div>
  );
}
