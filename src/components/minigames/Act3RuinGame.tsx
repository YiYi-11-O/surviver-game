import { useEffect, useState } from 'react';
import {
  CupSoda,
  Droplets,
  Flame,
  Flashlight,
  Gem,
  HeartPulse,
  Package,
  Sparkles,
  Syringe,
  Trash2,
  Utensils,
  Wrench,
} from 'lucide-react';
import { soundFX } from '../../game/audio';
import { RUIN_LOOT_POOL } from '../../game/data';
import type { DifficultyMode, RuinLootItem } from '../../game/types';

const MAX_SLOTS = 6;

function LootIcon({ name, className }: { name: string; className?: string }) {
  switch (name) {
    case 'utensils':
      return <Utensils className={className} />;
    case 'droplets':
      return <Droplets className={className} />;
    case 'flame':
      return <Flame className={className} />;
    case 'flashlight':
      return <Flashlight className={className} />;
    case 'gem':
      return <Gem className={className} />;
    case 'cup-soda':
      return <CupSoda className={className} />;
    case 'wrench':
      return <Wrench className={className} />;
    case 'syringe':
      return <Syringe className={className} />;
    case 'heart-pulse':
      return <HeartPulse className={className} />;
    default:
      return <Package className={className} />;
  }
}

interface Hotspot {
  id: number;
  x: number;
  y: number;
  label: string;
  searched: boolean;
  item: RuinLootItem;
}

function buildHotspots(): Hotspot[] {
  // Ensure the memorable script items (canned food, expired milk, alcohol, flashlight, mystery stone, lubricant) always spawn
  const guaranteed = [
    RUIN_LOOT_POOL.find((i) => i.id === 'r_stone')!,
    RUIN_LOOT_POOL.find((i) => i.id === 'r_canned')!,
    RUIN_LOOT_POOL.find((i) => i.id === 'r_water')!,
    RUIN_LOOT_POOL.find((i) => i.id === 'r_alcohol')!,
    RUIN_LOOT_POOL.find((i) => i.id === 'r_flashlight')!,
    RUIN_LOOT_POOL.find((i) => i.id === 'r_milk')!,
    RUIN_LOOT_POOL.find((i) => i.id === 'r_lube')!,
    RUIN_LOOT_POOL.find((i) => i.id === 'r_serum')!,
    RUIN_LOOT_POOL.find((i) => i.id === 'r_bandage')!,
    RUIN_LOOT_POOL.find((i) => i.id === 'r_biscuit')!,
  ].sort(() => Math.random() - 0.5);

  const positions = [
    { x: 14, y: 26, label: '倒塌泡麵架' },
    { x: 34, y: 42, label: '破碎冷藏櫃' },
    { x: 52, y: 22, label: '收銀台抽屜' },
    { x: 74, y: 36, label: '生鮮貨櫃縫隙' },
    { x: 24, y: 66, label: '積水紙箱堆' },
    { x: 46, y: 74, label: '翻覆推車' },
    { x: 68, y: 68, label: '醫藥貨架角落' },
    { x: 85, y: 58, label: '倉庫鐵門邊' },
    { x: 18, y: 46, label: '員工置物櫃' },
    { x: 62, y: 48, label: '壓扁鐵罐堆' },
  ];

  return positions.map((pos, idx) => ({
    id: idx,
    ...pos,
    searched: false,
    item: guaranteed[idx],
  }));
}

interface Act3RuinGameProps {
  difficulty: DifficultyMode;
  freezeTimers: boolean;
  onComplete: (kept: RuinLootItem[]) => void;
}

export function Act3RuinGame({ difficulty, freezeTimers, onComplete }: Act3RuinGameProps) {
  const [timeLeft, setTimeLeft] = useState(difficulty === 'hardcore' ? 45 : 60);
  const [hotspots, setHotspots] = useState<Hotspot[]>(() => buildHotspots());
  const [bag, setBag] = useState<RuinLootItem[]>([
    RUIN_LOOT_POOL.find((i) => i.id === 'r_biscuit')!,
    RUIN_LOOT_POOL.find((i) => i.id === 'r_water')!,
  ]);
  const [pending, setPending] = useState<RuinLootItem | null>(null);
  const [log, setLog] = useState('點擊超商貨架上的閃光點進行搜刮（背包上限 6 格）');

  useEffect(() => {
    if (freezeTimers) return;
    const t = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(t);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(t);
  }, [freezeTimers]);

  useEffect(() => {
    if (timeLeft === 0) {
      onComplete(bag);
    }
  }, [timeLeft, bag, onComplete]);

  const handleSearch = (spot: Hotspot) => {
    if (spot.searched) return;
    soundFX.lootSparkle();
    setHotspots((prev) => prev.map((s) => (s.id === spot.id ? { ...s, searched: true } : s)));
    setPending(spot.item);
    setLog(`在「${spot.label}」發現：${spot.item.name} — ${spot.item.description}`);
  };

  const handleKeepPending = () => {
    if (!pending) return;
    if (bag.length >= MAX_SLOTS) {
      soundFX.errorBeep();
      setLog('背包已滿！請先丟棄右側 1 件舊物資才能塞入。');
      return;
    }
    soundFX.placeItem();
    setBag((prev) => [...prev, pending]);
    setLog(
      pending.isStone
        ? '你把「神秘小石頭」塞進了背包……希望不會有什麼奇怪的事。'
        : `已將「${pending.name}」收入背包。`,
    );
    setPending(null);
  };

  const handleDropBagItem = (idx: number) => {
    const target = bag[idx];
    if (!target) return;
    soundFX.uiClick();
    setBag((prev) => prev.filter((_, i) => i !== idx));
    setLog(`丟棄了「${target.name}」，騰出 1 格空間。`);
  };

  return (
    <div className="fixed inset-0 z-30 flex justify-center overflow-y-auto overscroll-y-contain p-4 pt-28 pb-6 bg-black/45">
      <div className="my-auto w-full max-w-[960px] grid grid-cols-1 md:grid-cols-[1.25fr_0.75fr] gap-4 bg-[#141311]/95 border border-amber-500/30 rounded-md p-5">
        {/* Supermarket Exploration Board */}
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-[11px] text-amber-400 font-medium">
                小遊戲 3 · 廢墟尋寶與負重抉擇
              </div>
              <div className="text-base font-bold text-white">倒塌超商貨架區域</div>
            </div>
            <div className="text-right font-mono-num">
              <div className="text-[11px] text-slate-400">搜刮倒數</div>
              <div
                className={`text-xl font-bold ${
                  timeLeft <= 12 ? 'text-red-400' : 'text-amber-400'
                }`}
              >
                {timeLeft}s
              </div>
            </div>
          </div>

          <div className="relative h-[320px] sm:h-[360px] rounded-xl border border-[rgba(148,140,122,0.34)] bg-gradient-to-b from-[#1c1814] to-[#111210] overflow-hidden">
            {/* Abstract tilted shelf silhouettes */}
            <div className="absolute left-[8%] top-[18%] w-[28%] h-20 bg-zinc-800/70 border border-[rgba(148,140,122,0.28)] -rotate-12 rounded" />
            <div className="absolute right-[10%] top-[25%] w-[30%] h-20 bg-zinc-800/70 border border-[rgba(148,140,122,0.28)] rotate-12 rounded" />
            <div className="absolute left-[32%] bottom-[16%] w-[36%] h-16 bg-zinc-900/80 border border-[rgba(148,140,122,0.28)] -rotate-6 rounded" />

            {hotspots.map((spot) => (
              <button
                key={spot.id}
                onClick={() => handleSearch(spot)}
                disabled={spot.searched}
                style={{ left: `${spot.x}%`, top: `${spot.y}%` }}
                className={`absolute -translate-x-1/2 -translate-y-1/2 flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-transform cursor-pointer ${
                  spot.searched
                    ? 'bg-black/40 border-[rgba(148,140,122,0.28)] text-slate-500 cursor-default'
                    : 'bg-amber-500/20 border-amber-400 text-amber-200 hover:scale-105 hover:bg-amber-500/35'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span className="whitespace-nowrap">{spot.searched ? '已翻找' : spot.label}</span>
              </button>
            ))}
          </div>

          {/* Discovery Card */}
          <div className="min-h-[82px] p-3.5 rounded-xl bg-black/45 border border-[rgba(148,140,122,0.28)] flex flex-wrap items-center justify-between gap-3">
            {pending ? (
              <>
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0"
                    style={{ backgroundColor: `${pending.color}25`, color: pending.color }}
                  >
                    <LootIcon name={pending.icon} className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-white flex items-center gap-2">
                      {pending.name}
                      {pending.isStone && (
                        <span className="text-[11px] text-zinc-400">奇怪的手感</span>
                      )}
                      {pending.isExpired && (
                        <span className="text-[11px] text-red-400">已變質</span>
                      )}
                    </div>
                    <p className="text-xs text-slate-300">{pending.description}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={handleKeepPending}
                    className="px-3.5 py-2 rounded-lg bg-[#c46838] hover:bg-[#d98952] text-[#191007] text-xs font-bold cursor-pointer"
                  >
                    塞進背包
                  </button>
                  <button
                    onClick={() => {
                      soundFX.uiClick();
                      setPending(null);
                    }}
                    className="px-3 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-slate-200 text-xs cursor-pointer"
                  >
                    留在原地
                  </button>
                </div>
              </>
            ) : (
              <p className="text-xs text-slate-300">{log}</p>
            )}
          </div>
        </div>

        {/* Bag Slots */}
        <div className="flex flex-col justify-between gap-3">
          <div>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-bold text-white">
                目前負重（{bag.length}/{MAX_SLOTS} 格）
              </h3>
            </div>
            <div className="space-y-2">
              {bag.map((item, idx) => (
                <div
                  key={`${item.id}-${idx}`}
                  className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-white/5 border border-[rgba(148,140,122,0.28)]"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className="w-8 h-8 rounded flex items-center justify-center shrink-0"
                      style={{ backgroundColor: `${item.color}25`, color: item.color }}
                    >
                      <LootIcon name={item.icon} className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white truncate">{item.name}</div>
                      <div className="text-[10px] text-slate-400 truncate">
                        {item.isStone
                          ? '重量很輕但不知有何用'
                          : item.isLubricant
                            ? '第五幕可解救閥門'
                            : item.description}
                      </div>
                    </div>
                  </div>
                  <button
                    onClick={() => handleDropBagItem(idx)}
                    className="p-1.5 text-slate-400 hover:text-red-400 cursor-pointer"
                    title="丟棄"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
              {Array.from({ length: Math.max(0, MAX_SLOTS - bag.length) }).map((_, idx) => (
                <div
                  key={`empty-${idx}`}
                  className="h-12 rounded-lg border border-dashed border-[rgba(148,140,122,0.34)] flex items-center justify-center text-[11px] text-slate-500"
                >
                  空背包格
                </div>
              ))}
            </div>
          </div>

          <button
            onClick={() => {
              soundFX.uiClick();
              onComplete(bag);
            }}
            className="w-full py-3 rounded-lg bg-[#c46838] hover:bg-[#d98952] text-[#191007] font-bold text-sm cursor-pointer"
          >
            結束搜刮，準備撤離
          </button>
        </div>
      </div>
    </div>
  );
}
