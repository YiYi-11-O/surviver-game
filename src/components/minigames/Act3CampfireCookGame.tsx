import { useEffect, useRef, useState } from 'react';
import { Flame, Utensils } from 'lucide-react';
import { soundFX } from '../../game/audio';

const DISHES = [
  { name: '濁水煮沸殺菌', zoneMin: 56, zoneMax: 80 },
  { name: '壓縮肉罐頭加熱', zoneMin: 48, zoneMax: 74 },
  { name: '薑湯驅寒熬煮', zoneMin: 60, zoneMax: 82 },
];

interface Act3CampfireCookGameProps {
  onComplete: (result: { cooked: number; score: number }) => void;
}

export function Act3CampfireCookGame({ onComplete }: Act3CampfireCookGameProps) {
  const [dishIdx, setDishIdx] = useState(0);
  const [heat, setHeat] = useState(32);
  const [progress, setProgress] = useState(0);
  const [burn, setBurn] = useState(0);
  const [blowing, setBlowing] = useState(false);
  const [cooked, setCooked] = useState(0);

  const blowingRef = useRef(false);
  const heatRef = useRef(32);
  const progRef = useRef(0);
  const burnRef = useRef(0);
  const dishRef = useRef(0);
  const cookedRef = useRef(0);
  const doneRef = useRef(false);

  blowingRef.current = blowing;
  dishRef.current = dishIdx;

  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault();
        setBlowing(true);
      }
    };
    const onUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') setBlowing(false);
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  }, []);

  useEffect(() => {
    const t = window.setInterval(() => {
      if (doneRef.current) return;
      const dish = DISHES[dishRef.current];
      const delta = blowingRef.current ? 3.2 : -1.9;
      heatRef.current = Math.max(0, Math.min(100, heatRef.current + delta));
      setHeat(heatRef.current);

      const inSweet = heatRef.current >= dish.zoneMin && heatRef.current <= dish.zoneMax;
      if (inSweet) {
        progRef.current = Math.min(100, progRef.current + 2.4);
        burnRef.current = Math.max(0, burnRef.current - 0.6);
      } else if (heatRef.current > dish.zoneMax) {
        burnRef.current = Math.min(100, burnRef.current + 2.6);
      }

      setProgress(progRef.current);
      setBurn(burnRef.current);

      if (progRef.current >= 100 || burnRef.current >= 100) {
        const success = progRef.current >= 100;
        if (success) {
          soundFX.systemDing();
          cookedRef.current += 1;
          setCooked(cookedRef.current);
        } else {
          soundFX.errorBeep();
        }
        progRef.current = 0;
        burnRef.current = 0;
        setProgress(0);
        setBurn(0);
        heatRef.current = 30;
        setHeat(30);

        if (dishRef.current + 1 >= DISHES.length) {
          doneRef.current = true;
          onComplete({
            cooked: cookedRef.current,
            score: cookedRef.current * 400 + 200,
          });
        } else {
          setDishIdx((d) => d + 1);
        }
      }
    }, 65);
    return () => window.clearInterval(t);
  }, [onComplete]);

  const dish = DISHES[dishIdx];
  const inSweet = heat >= dish.zoneMin && heat <= dish.zoneMax;
  const tooHot = heat > dish.zoneMax;

  return (
    <div className="fixed inset-0 z-30 flex justify-center overflow-y-auto overscroll-y-contain p-4 pt-24 pb-6 bg-black/55">
      <div className="my-auto w-full max-w-[600px] bg-[#161310]/96 border border-orange-500/40 rounded-md p-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Flame className={`w-5 h-5 ${tooHot ? 'text-red-500' : 'text-amber-400'}`} />
            <div>
              <div className="text-xs text-amber-400 font-semibold">
                小遊戲 · 廢墟生火與烹飪（{dishIdx + 1}/{DISHES.length}）
              </div>
              <h3 className="text-base font-bold text-white">{dish.name}</h3>
            </div>
          </div>
          <div className="text-xs font-mono-num text-emerald-300 flex items-center gap-1">
            <Utensils className="w-3.5 h-3.5" />
            完成 {cooked} / {DISHES.length}
          </div>
        </div>

        {/* Heat Meter */}
        <div className="mb-5">
          <div className="flex justify-between text-xs mb-1.5">
            <span className="text-slate-300">
              火力溫度：
              <strong
                className={
                  tooHot ? 'text-red-400 ml-1' : inSweet ? 'text-emerald-400 ml-1' : 'text-amber-300 ml-1'
                }
              >
                {tooHot ? '過熱！快放開降溫' : inSweet ? '完美沸騰區！' : '火力不足'}
              </strong>
            </span>
            <span className="font-mono-num text-white">{Math.round(heat)}°</span>
          </div>
          <div className="relative h-8 bg-zinc-900 rounded-lg border border-[rgba(148,140,122,0.34)] overflow-hidden">
            {/* Sweet spot */}
            <div
              className="absolute inset-y-0 bg-emerald-500/25 border-x-2 border-emerald-400"
              style={{
                left: `${dish.zoneMin}%`,
                width: `${dish.zoneMax - dish.zoneMin}%`,
              }}
            />
            {/* Heat marker */}
            <div
              className={`absolute top-1 bottom-1 w-3 rounded transition-[left] duration-75 ${
                tooHot ? 'bg-red-500' : inSweet ? 'bg-emerald-300' : 'bg-amber-400'
              }`}
              style={{ left: `calc(${heat}% - 6px)` }}
            />
          </div>
        </div>

        {/* Progress & Burn */}
        <div className="space-y-3 mb-6">
          <div>
            <div className="flex justify-between text-xs mb-1">
              <span className="text-emerald-300">烹煮熟度</span>
              <span className="font-mono-num text-white">{Math.round(progress)}%</span>
            </div>
            <div className="h-3 bg-black/70 rounded-full overflow-hidden border border-[rgba(148,140,122,0.28)]">
              <div
                className="h-full bg-gradient-to-r from-amber-500 to-emerald-400 transition-[width] duration-75"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
          <div>
            <div className="flex justify-between text-xs mb-1">
              <span className="text-red-400">燒焦風險</span>
              <span className="font-mono-num text-white">{Math.round(burn)}%</span>
            </div>
            <div className="h-2.5 bg-black/70 rounded-full overflow-hidden border border-[rgba(148,140,122,0.28)]">
              <div
                className="h-full bg-red-600 transition-[width] duration-75"
                style={{ width: `${burn}%` }}
              />
            </div>
          </div>
        </div>

        <button
          onPointerDown={() => setBlowing(true)}
          onPointerUp={() => setBlowing(false)}
          onPointerLeave={() => setBlowing(false)}
          className={`w-full py-4 rounded-xl font-bold text-base select-none touch-none transition-colors cursor-pointer ${
            blowing
              ? 'bg-orange-500 text-black'
              : 'bg-amber-500/25 hover:bg-amber-500/40 border border-amber-400/50 text-amber-100'
          }`}
        >
          {blowing ? '正在鼓風添柴！（放開降溫）' : '按住鼓風添柴（或按住 Space 鍵）'}
        </button>
      </div>
    </div>
  );
}
