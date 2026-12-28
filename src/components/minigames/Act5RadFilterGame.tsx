import { useEffect, useRef, useState } from 'react';
import { Radiation, ShieldAlert, Syringe } from 'lucide-react';
import { soundFX } from '../../game/audio';
import type { DifficultyMode } from '../../game/types';

type ParticleType = 'alpha' | 'beta' | 'gamma';

const META: Record<ParticleType, { label: string; key: string; color: string }> = {
  alpha: { label: 'α 粒子', key: '← / A', color: '#c93c3c' },
  beta: { label: 'β 粒子', key: '↓ / S', color: '#b59342' },
  gamma: { label: 'γ 射線', key: '→ / D', color: '#659971' },
};

const MAX_MISSES = 3;

interface Act5RadFilterGameProps {
  difficulty: DifficultyMode;
  hasRadSerum?: boolean;
  onComplete: (result: {
    score: number;
    caught: number;
    missed: number;
    failed: boolean;
    usedSerum: boolean;
  }) => void;
}

export function Act5RadFilterGame({
  difficulty,
  hasRadSerum = false,
  onComplete,
}: Act5RadFilterGameProps) {
  const totalParticles = difficulty === 'hardcore' ? 18 : 14;
  const [current, setCurrent] = useState<ParticleType>('alpha');
  const [dropPct, setDropPct] = useState(0);
  const [processed, setProcessed] = useState(0);
  const [caught, setCaught] = useState(0);
  const [missed, setMissed] = useState(0);
  const [streak, setStreak] = useState(0);
  const [serumUsed, setSerumUsed] = useState(false);
  const [awaitingSerumChoice, setAwaitingSerumChoice] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [flash, setFlash] = useState<'ok' | 'bad' | null>(null);

  const dropRef = useRef(0);
  const currentRef = useRef<ParticleType>('alpha');
  const procRef = useRef(0);
  const caughtRef = useRef(0);
  const missedRef = useRef(0);
  const streakRef = useRef(0);
  const serumUsedRef = useRef(false);
  const pausedRef = useRef(false);
  const doneRef = useRef(false);

  currentRef.current = current;

  const nextParticle = () => {
    procRef.current += 1;
    setProcessed(procRef.current);
    dropRef.current = 0;
    setDropPct(0);

    if (procRef.current >= totalParticles) {
      doneRef.current = true;
      soundFX.systemDing();
      onComplete({
        score: caughtRef.current * 120 + streakRef.current * 30,
        caught: caughtRef.current,
        missed: missedRef.current,
        failed: false,
        usedSerum: serumUsedRef.current,
      });
      return;
    }

    const types: ParticleType[] = ['alpha', 'beta', 'gamma'];
    setCurrent(types[Math.floor(Math.random() * types.length)]);
  };

  const registerMiss = () => {
    soundFX.geigerClick();
    missedRef.current += 1;
    setMissed(missedRef.current);
    streakRef.current = 0;
    setStreak(0);
    setFlash('bad');
    window.setTimeout(() => setFlash(null), 180);

    if (missedRef.current >= MAX_MISSES) {
      if (hasRadSerum && !serumUsedRef.current) {
        // Pause and prompt the player whether to use the anti-radiation serum
        pausedRef.current = true;
        setAwaitingSerumChoice(true);
        return;
      }
      doneRef.current = true;
      onComplete({
        score: caughtRef.current * 80,
        caught: caughtRef.current,
        missed: missedRef.current,
        failed: true,
        usedSerum: serumUsedRef.current,
      });
      return;
    }

    nextParticle();
  };

  const handleUseSerum = () => {
    serumUsedRef.current = true;
    setSerumUsed(true);
    missedRef.current = 0;
    setMissed(0);
    pausedRef.current = false;
    setAwaitingSerumChoice(false);
    soundFX.lootSparkle();
    setNotice('已注射抗輻射血清，失誤次數歸零，繼續淨化！');
    window.setTimeout(() => setNotice(null), 2600);
    nextParticle();
  };

  const handleDeclineSerum = () => {
    pausedRef.current = false;
    setAwaitingSerumChoice(false);
    doneRef.current = true;
    onComplete({
      score: caughtRef.current * 80,
      caught: caughtRef.current,
      missed: missedRef.current,
      failed: true,
      usedSerum: false,
    });
  };

  const handleFilter = (chosen: ParticleType) => {
    if (doneRef.current || pausedRef.current) return;
    if (chosen === currentRef.current) {
      soundFX.qteSuccess();
      caughtRef.current += 1;
      setCaught(caughtRef.current);
      streakRef.current += 1;
      setStreak(streakRef.current);
      setFlash('ok');
      window.setTimeout(() => setFlash(null), 160);
      nextParticle();
    } else {
      registerMiss();
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (pausedRef.current) return;
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        e.preventDefault();
        handleFilter('alpha');
      } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        e.preventDefault();
        handleFilter('beta');
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        e.preventDefault();
        handleFilter('gamma');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  useEffect(() => {
    const speed = difficulty === 'hardcore' ? 3.8 : 2.7;
    const t = window.setInterval(() => {
      if (doneRef.current || pausedRef.current) return;
      dropRef.current += speed;
      setDropPct(Math.min(100, dropRef.current));
      if (dropRef.current >= 100) {
        registerMiss();
      }
    }, 55);
    return () => window.clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [difficulty, hasRadSerum]);

  const info = META[current];
  const serumReady = hasRadSerum && !serumUsed;

  return (
    <div className="fixed inset-0 z-30 flex justify-center overflow-y-auto overscroll-y-contain p-4 pt-24 pb-6 bg-black/55">
      <div
        className={`relative my-auto w-full max-w-[600px] bg-[#111613]/96 border rounded-md p-6 transition-colors ${
          flash === 'ok'
            ? 'border-emerald-400'
            : flash === 'bad'
              ? 'border-red-500'
              : 'border-lime-500/40'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-2">
            <Radiation className="w-5 h-5 text-lime-400" />
            <div>
              <div className="text-xs text-lime-400 font-semibold">
                小遊戲 · 核輻射空氣過濾校準
              </div>
              <h3 className="text-base font-bold text-white">
                微粒淨化進度：{processed} / {totalParticles}
              </h3>
            </div>
          </div>
          <div className="text-xs font-mono-num flex items-center gap-3">
            {serumReady && (
              <span className="text-cyan-300 flex items-center gap-1">
                <Syringe className="w-3.5 h-3.5" />血清就緒
              </span>
            )}
            <span className="text-emerald-400">攔截 {caught}</span>
            <span
              className={`flex items-center gap-1 ${
                missed >= MAX_MISSES - 1 ? 'text-red-400 font-bold' : 'text-red-400'
              }`}
            >
              <ShieldAlert className="w-3.5 h-3.5" />失誤 {missed}/{MAX_MISSES}
            </span>
          </div>
        </div>

        {notice && (
          <div className="mb-3 px-3 py-2 rounded-lg bg-cyan-500/20 border border-cyan-400/50 text-cyan-200 text-xs text-center font-semibold">
            {notice}
          </div>
        )}

        {/* Falling Particle Chamber */}
        <div className="relative h-56 rounded-xl bg-black/70 border border-[rgba(148,140,122,0.34)] overflow-hidden mb-5">
          <div
            className="absolute left-1/2 -translate-x-1/2 -translate-y-1/2 px-5 py-2.5 rounded-full font-black text-sm text-black border-2 border-white shadow-lg transition-[top] duration-75"
            style={{
              top: `${12 + dropPct * 0.72}%`,
              backgroundColor: info.color,
            }}
          >
            {info.label}
          </div>
          <div className="absolute inset-x-0 bottom-0 h-3 bg-gradient-to-r from-red-500/50 via-yellow-400/50 to-emerald-500/50" />
        </div>

        {/* 3 Filter Chambers */}
        <div className="grid grid-cols-3 gap-3">
          {(['alpha', 'beta', 'gamma'] as ParticleType[]).map((type) => (
            <button
              key={type}
              onClick={() => handleFilter(type)}
              disabled={awaitingSerumChoice}
              className="py-3.5 px-2 rounded-xl border border-[rgba(148,140,122,0.34)] hover:brightness-125 disabled:opacity-40 text-center transition-all cursor-pointer"
              style={{
                backgroundColor: `${META[type].color}25`,
                borderColor: `${META[type].color}88`,
              }}
            >
              <div className="text-sm font-black text-white">{META[type].label}</div>
              <div className="text-[11px] font-mono-num text-slate-300 mt-0.5">
                {META[type].key}
              </div>
            </button>
          ))}
        </div>

        {/* Serum Usage Confirmation Prompt on 3rd Miss */}
        {awaitingSerumChoice && (
          <div className="absolute inset-0 z-10 flex items-center justify-center p-5 rounded-md bg-black/82">
            <div className="w-full max-w-sm bg-[#111514] border border-cyan-400/60 rounded-xl p-5 text-center shadow-2xl">
              <div className="flex items-center justify-center gap-2 text-cyan-300 font-bold text-base mb-2">
                <Syringe className="w-5 h-5" />
                <span>過濾失誤已達 3 次！</span>
              </div>
              <p className="text-xs text-slate-200 leading-relaxed mb-5">
                檢測到你持有「抗輻射血清」。是否立即注射以抵銷這 3 次失誤並繼續淨化？
              </p>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  onClick={handleUseSerum}
                  className="py-2.5 px-3 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-black font-bold text-sm transition-colors cursor-pointer"
                >
                  使用血清
                </button>
                <button
                  onClick={handleDeclineSerum}
                  className="py-2.5 px-3 rounded-lg bg-red-600/25 hover:bg-red-600/40 border border-red-400/50 text-red-200 font-semibold text-sm transition-colors cursor-pointer"
                >
                  不使用
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
