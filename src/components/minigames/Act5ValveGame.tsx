import { useEffect, useRef, useState } from 'react';
import { Footprints, Radiation, RotateCw, Wrench } from 'lucide-react';
import { soundFX } from '../../game/audio';
import type { DifficultyMode } from '../../game/types';

interface Act5ValveGameProps {
  difficulty: DifficultyMode;
  hasLubricant: boolean;
  freezeTimers: boolean;
  onValveChange: (progress: number, jammed: boolean) => void;
  onRadiationTick: (rad: number) => void;
  onComplete: (success: boolean) => void;
}

export function Act5ValveGame({
  difficulty,
  hasLubricant,
  freezeTimers,
  onValveChange,
  onRadiationTick,
  onComplete,
}: Act5ValveGameProps) {
  const initialTime = difficulty === 'hardcore' ? 10.5 : 14.0;
  const [timeLeft, setTimeLeft] = useState(initialTime);
  const [progress, setProgress] = useState(0);
  const [jammed, setJammed] = useState(false);
  const [jamCleared, setJamCleared] = useState(false);
  const [radiation, setRadiation] = useState(28);
  const [done, setDone] = useState(false);
  const wheelRef = useRef<HTMLButtonElement | null>(null);
  const lastAngleRef = useRef<number | null>(null);
  const draggingRef = useRef(false);

  useEffect(() => {
    onValveChange(progress, jammed);
  }, [progress, jammed, onValveChange]);

  useEffect(() => {
    onRadiationTick(radiation);
  }, [radiation, onRadiationTick]);

  // Countdown + Geiger counter sound
  useEffect(() => {
    if (done || freezeTimers) return;
    const t = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 0.1) {
          window.clearInterval(t);
          setDone(true);
          onComplete(false);
          return 0;
        }
        return Math.max(0, prev - 0.1);
      });
      setRadiation((r) => Math.min(100, r + (difficulty === 'hardcore' ? 0.9 : 0.65)));
    }, 100);

    const geiger = window.setInterval(() => {
      if (Math.random() > 0.25) soundFX.geigerClick();
    }, 140);

    return () => {
      window.clearInterval(t);
      window.clearInterval(geiger);
    };
  }, [done, freezeTimers, difficulty, onComplete]);

  const advance = (amount: number) => {
    if (done || jammed) return;
    soundFX.valveCreak();
    setProgress((prev) => {
      const next = Math.min(100, prev + amount);
      if (!jamCleared && next >= 50) {
        soundFX.valveJam();
        setJammed(true);
        return 50;
      }
      if (next >= 100) {
        setDone(true);
        soundFX.doorSlam();
        onComplete(true);
      }
      return next;
    });
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (done || jammed) return;
      if (e.code === 'Space' || e.code === 'Enter' || e.code === 'KeyE') {
        e.preventDefault();
        advance(6.5);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const handleUnjam = (method: 'oil' | 'kick') => {
    if (!jammed) return;
    if (method === 'oil') {
      soundFX.oilSquirt();
      setJammed(false);
      setJamCleared(true);
      setProgress((p) => p + (hasLubricant ? 22 : 10));
    } else {
      soundFX.heavyKick();
      setJammed(false);
      setJamCleared(true);
      setProgress((p) => p + 10);
    }
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!draggingRef.current || !wheelRef.current || jammed || done) return;
    const rect = wheelRef.current.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const angle = Math.atan2(e.clientY - cy, e.clientX - cx);
    if (lastAngleRef.current !== null) {
      let delta = angle - lastAngleRef.current;
      if (delta < -Math.PI) delta += Math.PI * 2;
      if (delta > Math.PI) delta -= Math.PI * 2;
      if (delta > 0.04) {
        advance(delta * 12);
      }
    }
    lastAngleRef.current = angle;
  };

  return (
    <div className="fixed inset-0 z-30 flex justify-center overflow-y-auto overscroll-y-contain p-4 pt-24 pb-6">
      <div className="my-auto w-full max-w-[660px] bg-[#111613]/94 border border-lime-500/40 rounded-md p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <div className="text-xs text-lime-400 font-semibold">
              小遊戲 5 · 生死時速轉閥門
            </div>
            <h3 className="text-lg font-bold text-white">防爆門液壓總閥</h3>
          </div>
          <div className="flex items-center gap-5 font-mono-num">
            <div className="text-right">
              <div className="text-[11px] text-slate-400">海嘯抵達</div>
              <div
                className={`text-2xl font-black ${
                  timeLeft < 4 ? 'text-red-400' : 'text-amber-400'
                }`}
              >
                {timeLeft.toFixed(1)}s
              </div>
            </div>
            <div className="text-right">
              <div className="text-[11px] text-slate-400 flex items-center gap-1 justify-end">
                <Radiation className="w-3 h-3 text-lime-400" />
                輻射
              </div>
              <div className="text-2xl font-black text-lime-400">
                {Math.round(radiation)}
              </div>
            </div>
          </div>
        </div>

        {/* Interactive Wheel */}
        <div className="flex flex-col items-center my-4">
          <button
            ref={wheelRef}
            onPointerDown={(e) => {
              draggingRef.current = true;
              lastAngleRef.current = null;
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={handlePointerMove}
            onPointerUp={() => {
              draggingRef.current = false;
              lastAngleRef.current = null;
            }}
            onClick={() => advance(7)}
            className={`w-36 h-36 rounded-full border-8 flex items-center justify-center transition-colors select-none touch-none cursor-pointer ${
              jammed
                ? 'border-red-500 bg-red-950/50 text-red-200'
                : 'border-red-700 bg-zinc-900/90 hover:border-amber-400 text-white'
            }`}
            style={{ transform: `rotate(${progress * 7.2}deg)` }}
            aria-label="順時針拖曳或狂點轉動閥門"
          >
            <div className="flex flex-col items-center" style={{ transform: `rotate(${-progress * 7.2}deg)` }}>
              <RotateCw className="w-8 h-8 mb-1 text-amber-400" />
              <span className="font-mono-num text-xl font-black">{Math.round(progress)}%</span>
            </div>
          </button>
          <p className="text-xs text-slate-300 mt-3 text-center">
            {jammed
              ? '警告：生鏽液壓閥門卡死了！立刻排除故障！'
              : '順時針畫圈拖曳，或狂點按鈕 / 連按 Space 鍵！'}
          </p>
        </div>

        {/* Jam Prompt */}
        {jammed && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
            <button
              onClick={() => handleUnjam('oil')}
              className="flex items-center justify-center gap-2 py-3 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-sm cursor-pointer"
            >
              <Wrench className="w-4 h-4" />
              <span>{hasLubricant ? '使用潤滑油（順暢加速 +22%）' : '硬擠剩餘潤滑油'}</span>
            </button>
            <button
              onClick={() => handleUnjam('kick')}
              className="flex items-center justify-center gap-2 py-3 px-4 rounded-lg bg-[#c46838] hover:bg-[#d98952] text-[#191007] font-bold text-sm cursor-pointer"
            >
              <Footprints className="w-4 h-4" />
              <span>用力踹一腳！</span>
            </button>
          </div>
        )}

        {/* Seal Progress Bar */}
        <div className="mt-4">
          <div className="h-3 w-full bg-black/70 rounded-full overflow-hidden border border-[rgba(148,140,122,0.28)]">
            <div
              className={`h-full transition-[width] duration-100 ${
                jammed ? 'bg-red-500' : 'bg-gradient-to-r from-amber-500 to-emerald-400'
              }`}
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
