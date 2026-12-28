import {
  BookOpen,
  Droplets,
  Flame,
  Gamepad2,
  KeyRound,
  Package,
  Radiation,
  ShieldCheck,
  SlidersHorizontal,
  Thermometer,
  Utensils,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { ACT_META, WEATHER_LABELS } from '../game/data';
import type { ActId, DifficultyMode, SurvivalStats } from '../game/types';

interface SurvivalHUDProps {
  act: ActId;
  stats: SurvivalStats;
  difficulty: DifficultyMode;
  muted: boolean;
  unlockedCount: number;
  totalEndings: number;
  supplyDrainSec?: number;
  onToggleMute: () => void;
  onOpenArcade: () => void;
  onOpenGallery: () => void;
  onOpenSettings: () => void;
  onOpenAuthor: () => void;
  onReturnTitle: () => void;
}

export function SurvivalHUD({
  act,
  stats,
  difficulty,
  muted,
  unlockedCount,
  totalEndings,
  supplyDrainSec,
  onToggleMute,
  onOpenArcade,
  onOpenGallery,
  onOpenSettings,
  onOpenAuthor,
  onReturnTitle,
}: SurvivalHUDProps) {
  const actInfo = ACT_META[act];
  const weatherInfo = WEATHER_LABELS[stats.weather];

  // 4-Layer HP math
  const sealPct = Math.min(45, Math.max(0, stats.radSealPercent));
  const usableMaxPct = 100 - sealPct;
  const hpPct = Math.min(usableMaxPct, Math.max(0, (stats.hp / stats.maxHp) * 100));
  const ghostPct = Math.min(usableMaxPct, Math.max(0, (stats.ghostHp / stats.maxHp) * 100));
  const shieldPct = Math.min(100, Math.max(0, stats.shield));

  return (
    <header className="fixed top-0 left-0 right-0 z-20 pointer-events-none px-4 pt-3 sm:px-6 sm:pt-4">
      <div className="max-w-[1400px] mx-auto flex flex-wrap items-start justify-between gap-4">
        {/* Top-Left: Chapter Identity & 4-Layer Survival Bar */}
        <div className="flex flex-col min-w-[270px] sm:min-w-[340px]">
          <div className="pointer-events-auto bg-[#0d1118]/92 border border-white/10 rounded-lg px-4 py-3">
          <div className="flex items-center justify-between gap-4 mb-2">
            <div className="flex items-baseline gap-2 min-w-0">
              <button
                onClick={onReturnTitle}
                className="font-display text-sm font-bold tracking-wide text-amber-400 hover:text-amber-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                title="返回標題畫面"
              >
                {actInfo.number}
              </button>
              <span className="text-slate-600 text-xs" aria-hidden="true">
                ·
              </span>
              <span className="text-sm font-semibold text-slate-100 truncate">
                {actInfo.title}
              </span>
            </div>
            <span className="text-[11px] font-mono-num text-slate-400 whitespace-nowrap shrink-0">
              {difficulty === 'hardcore' ? '硬核廢土' : '標準末世'}
            </span>
          </div>

          {/* 4-Layer Health Bar */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-mono-num text-slate-300">
              <span className="flex items-center gap-1.5">
                <span className="text-red-400 font-semibold">生命</span>
                <span>
                  {Math.round(stats.hp)}/{Math.round(stats.maxHp - (stats.maxHp * sealPct) / 100)}
                </span>
                {stats.shield > 0 && (
                  <span className="text-cyan-400">+{Math.round(stats.shield)}護盾</span>
                )}
              </span>
              <span className="flex items-center gap-1.5 text-slate-400">
                <ShieldCheck
                  className={`w-3.5 h-3.5 ${stats.ospReady ? 'text-amber-400' : 'text-slate-600'}`}
                />
                <span>{stats.ospReady ? '一擊保護就緒' : `保護冷卻 ${Math.ceil(stats.ospCooldown)}s`}</span>
              </span>
            </div>

            <div className="relative h-3 w-full bg-zinc-900 rounded-sm overflow-hidden border border-white/10">
              {/* Layer 4: Delayed Ghost HP */}
              <div
                className="absolute inset-y-0 left-0 bg-amber-300/60 transition-[width] duration-500 ease-out"
                style={{ width: `${ghostPct}%` }}
              />
              {/* Core HP */}
              <div
                className="absolute inset-y-0 left-0 bg-gradient-to-r from-red-700 to-red-500 transition-[width] duration-150"
                style={{ width: `${hpPct}%` }}
              />
              {/* Layer 2: Cyan Shield overlay */}
              {shieldPct > 0 && (
                <div
                  className="absolute inset-y-0 left-0 bg-cyan-400/55 border-r border-cyan-200 transition-[width] duration-200"
                  style={{ width: `${Math.min(100, shieldPct)}%` }}
                />
              )}
              {/* Layer 1: Radiation Seal Cap on right */}
              {sealPct > 0 && (
                <div
                  className="absolute inset-y-0 right-0 rad-seal-stripes border-l border-red-400/70"
                  style={{ width: `${sealPct}%` }}
                  title={`輻射封印上限：-${Math.round(sealPct)}%`}
                />
              )}
            </div>

            {/* Compact Survival Telemetry Strip */}
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-x-3 gap-y-1 pt-1 text-[11px] font-mono-num">
              <div className="flex items-center gap-1 text-slate-300" title="飽食度">
                <Utensils className="w-3 h-3 text-amber-400 shrink-0" />
                <span>{Math.round(stats.hunger)}</span>
              </div>
              <div className="flex items-center gap-1 text-slate-300" title="口渴度">
                <Droplets className="w-3 h-3 text-sky-400 shrink-0" />
                <span>{Math.round(stats.thirst)}</span>
              </div>
              <div className="flex items-center gap-1 text-slate-300" title="體力">
                <Zap className="w-3 h-3 text-yellow-300 shrink-0" />
                <span>{Math.round(stats.stamina)}</span>
              </div>
              <div className="flex items-center gap-1 text-slate-300" title="體溫">
                <Thermometer className="w-3 h-3 text-orange-400 shrink-0" />
                <span>{stats.temperature.toFixed(1)}°</span>
              </div>
              <div className="flex items-center gap-1 text-slate-300" title="輻射值">
                <Radiation
                  className={`w-3 h-3 shrink-0 ${
                    stats.radiation > 35 ? 'text-lime-400' : 'text-slate-500'
                  }`}
                />
                <span>{Math.round(stats.radiation)}</span>
              </div>
              <div className="flex items-center gap-1 text-slate-300" title="潮濕度">
                <Flame
                  className={`w-3 h-3 shrink-0 ${
                    stats.wetness > 40 ? 'text-cyan-400' : 'text-slate-500'
                  }`}
                />
                <span>{Math.round(stats.wetness)}%</span>
              </div>
            </div>
          </div>

          {/* Unboxed status line */}
          <div className="mt-2 pt-1.5 border-t border-white/10 flex items-center justify-between gap-3 text-[11px] text-slate-400">
            <span className="truncate">
              {weatherInfo.label} · {actInfo.biome}
            </span>
            {stats.exhaustedDebuff && (
              <span className="text-amber-400 whitespace-nowrap shrink-0">體力遲緩</span>
            )}
            {stats.hasStone && (
              <span className="text-zinc-300 whitespace-nowrap shrink-0">持有：神秘石頭</span>
            )}
          </div>
          </div>

          {/* Dedicated Supply Status Bar: Water, Compressed Biscuit, Canned Food */}
          <div className="pointer-events-auto mt-2 bg-[#0d1118]/92 border border-white/10 rounded-lg px-4 py-2 flex items-center justify-between gap-4 text-xs font-mono-num">
            <div className="flex items-center gap-1.5 text-slate-200 whitespace-nowrap">
              <Droplets className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <span className="text-slate-400">水</span>
              <span className="font-bold text-white">{stats.waterCount} 瓶</span>
            </div>
            <div className="flex items-center gap-1.5 text-slate-200 whitespace-nowrap">
              <Package className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span className="text-slate-400">壓縮餅乾</span>
              <span className="font-bold text-white">{stats.biscuitCount} 包</span>
            </div>
            <div className="flex items-center gap-1.5 text-slate-200 whitespace-nowrap">
              <Utensils className="w-3.5 h-3.5 text-orange-400 shrink-0" />
              <span className="text-slate-400">罐頭</span>
              <span className="font-bold text-white">{stats.cannedCount} 罐</span>
            </div>
            {supplyDrainSec !== undefined && (
              <span
                className="text-[11px] text-slate-500 whitespace-nowrap shrink-0 pl-2 border-l border-white/10"
                title="每 120 秒（2 分鐘）自動消耗各 1 份"
              >
                -{supplyDrainSec}s
              </span>
            )}
          </div>
        </div>

        {/* Top-Right: Compact Controls */}
        <nav className="pointer-events-auto flex items-center gap-1.5 bg-[#0d1118]/92 border border-white/10 rounded-lg p-1.5">
          <button
            onClick={onOpenArcade}
            className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-amber-300 hover:bg-amber-500/15 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title="自由挑戰 14 款生存小遊戲"
          >
            <Gamepad2 className="w-3.5 h-3.5" />
            <span>試煉場</span>
          </button>
          <button
            onClick={onOpenGallery}
            className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/10 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title="章節與結局圖鑑"
          >
            <BookOpen className="w-3.5 h-3.5 text-amber-400" />
            <span>
              結局 {unlockedCount}/{totalEndings}
            </span>
          </button>
          <button
            onClick={onOpenSettings}
            className="p-1.5 text-slate-300 hover:text-white hover:bg-white/10 rounded transition-colors cursor-pointer"
            title="按鍵與難度設定"
            aria-label="設定"
          >
            <SlidersHorizontal className="w-4 h-4" />
          </button>
          <button
            onClick={onOpenAuthor}
            className="p-1.5 text-slate-300 hover:text-amber-400 hover:bg-white/10 rounded transition-colors cursor-pointer"
            title="作者創造後台"
            aria-label="作者創造後台"
          >
            <KeyRound className="w-4 h-4" />
          </button>
          <button
            onClick={onToggleMute}
            className="p-1.5 text-slate-300 hover:text-white hover:bg-white/10 rounded transition-colors cursor-pointer"
            title={muted ? '開啟音效' : '靜音'}
            aria-label={muted ? '開啟音效' : '靜音'}
          >
            {muted ? <VolumeX className="w-4 h-4 text-red-400" /> : <Volume2 className="w-4 h-4" />}
          </button>
        </nav>
      </div>
    </header>
  );
}
