import {
  ArrowLeftRight,
  BookOpen,
  Droplets,
  Flame,
  Gamepad2,
  Home,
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
import type { ActId, SurvivalStats } from '../game/types';

interface SurvivalHUDProps {
  act: ActId;
  stats: SurvivalStats;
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
          <div className="pointer-events-auto bg-[rgba(14,17,16,0.92)] border border-[rgba(148,140,122,0.34)] shadow-[0_8px_24px_rgba(0,0,0,0.48)] rounded-md px-4 py-3">
            <div className="flex items-center justify-between gap-4 mb-2">
              <div className="flex items-baseline gap-2 min-w-0">
                <button
                  onClick={onReturnTitle}
                  className="font-display text-sm font-bold tracking-[0.08em] text-[#d98952] hover:text-[#dfb074] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  title="返回標題畫面"
                >
                  {actInfo.number}
                </button>
                <span className="text-[#565d57] text-xs" aria-hidden="true">
                  ·
                </span>
                <span className="font-display text-sm font-semibold text-[#e5e0d5] truncate">
                  {actInfo.title}
                </span>
              </div>
            </div>

            {/* 4-Layer Health Bar */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-mono-num text-[#cfc9bc]">
                <span className="flex items-center gap-1.5">
                  <span className="text-[#e06c65] font-semibold">生命</span>
                  <span>
                    {Math.round(stats.hp)}/{Math.round(stats.maxHp - (stats.maxHp * sealPct) / 100)}
                  </span>
                  {stats.shield > 0 && (
                    <span className="text-[#7fb4c7]">+{Math.round(stats.shield)}護盾</span>
                  )}
                </span>
                <span className="flex items-center gap-1.5 text-[#9aa09a]">
                  <ShieldCheck
                    className={`w-3.5 h-3.5 ${stats.ospReady ? 'text-[#d98952]' : 'text-[#565d57]'}`}
                  />
                  <span>{stats.ospReady ? '一擊保護就緒' : `保護冷卻 ${Math.ceil(stats.ospCooldown)}s`}</span>
                </span>
              </div>

              <div className="relative h-3 w-full bg-[#151917] rounded-sm overflow-hidden border border-[rgba(148,140,122,0.28)]">
                {/* Layer 4: Delayed Ghost HP */}
                <div
                  className="absolute inset-y-0 left-0 bg-[#dfb074]/55 transition-[width] duration-500 ease-out"
                  style={{ width: `${ghostPct}%` }}
                />
                {/* Core HP */}
                <div
                  className="absolute inset-y-0 left-0 bg-gradient-to-r from-[#822222] to-[#c93c3c] transition-[width] duration-150"
                  style={{ width: `${hpPct}%` }}
                />
                {/* Layer 2: Slate-blue Shield overlay */}
                {shieldPct > 0 && (
                  <div
                    className="absolute inset-y-0 left-0 bg-[#5096ad]/55 border-r border-[#b2d2da] transition-[width] duration-200"
                    style={{ width: `${Math.min(100, shieldPct)}%` }}
                  />
                )}
                {/* Layer 1: Radiation Seal Cap on right */}
                {sealPct > 0 && (
                  <div
                    className="absolute inset-y-0 right-0 rad-seal-stripes border-l border-[#e06c65]/70"
                    style={{ width: `${sealPct}%` }}
                    title={`輻射封印上限：-${Math.round(sealPct)}%`}
                  />
                )}
              </div>

              {/* Compact Survival Telemetry Strip */}
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-x-3 gap-y-1 pt-1 text-[11px] font-mono-num">
                <div className="flex items-center gap-1 text-[#cfc9bc]" title="飽食度">
                  <Utensils className="w-3 h-3 text-[#d98952] shrink-0" />
                  <span>{Math.round(stats.hunger)}</span>
                </div>
                <div className="flex items-center gap-1 text-[#cfc9bc]" title="口渴度">
                  <Droplets className="w-3 h-3 text-[#7fb4c7] shrink-0" />
                  <span>{Math.round(stats.thirst)}</span>
                </div>
                <div className="flex items-center gap-1 text-[#cfc9bc]" title="體力">
                  <Zap className="w-3 h-3 text-[#d9be75] shrink-0" />
                  <span>{Math.round(stats.stamina)}</span>
                </div>
                <div className="flex items-center gap-1 text-[#cfc9bc]" title="體溫">
                  <Thermometer className="w-3 h-3 text-[#cc7a45] shrink-0" />
                  <span>{stats.temperature.toFixed(1)}°</span>
                </div>
                <div className="flex items-center gap-1 text-[#cfc9bc]" title="輻射值">
                  <Radiation
                    className={`w-3 h-3 shrink-0 ${
                      stats.radiation > 35 ? 'text-[#98b83c]' : 'text-[#787e78]'
                    }`}
                  />
                  <span>{Math.round(stats.radiation)}</span>
                </div>
                <div className="flex items-center gap-1 text-[#cfc9bc]" title="潮濕度">
                  <Flame
                    className={`w-3 h-3 shrink-0 ${
                      stats.wetness > 40 ? 'text-[#6ca6b5]' : 'text-[#787e78]'
                    }`}
                  />
                  <span>{Math.round(stats.wetness)}%</span>
                </div>
              </div>
            </div>

            {/* Unboxed status line */}
            <div className="mt-2 pt-1.5 border-t border-[rgba(148,140,122,0.22)] flex items-center justify-between gap-3 text-[11px] text-[#9aa09a]">
              <span className="truncate">
                {weatherInfo.label} ·{' '}
                {act === 2 && stats.weather === 'clear'
                  ? '市區出租屋 · 乾旱搶水'
                  : actInfo.biome.replace(' · 異常高溫', '')}
              </span>
              {stats.exhaustedDebuff && (
                <span className="text-[#d98952] whitespace-nowrap shrink-0">體力遲緩</span>
              )}
              {stats.hasStone && (
                <span className="text-[#cfc9bc] whitespace-nowrap shrink-0">持有：神秘石頭</span>
              )}
            </div>
          </div>

          {/* Dedicated Supply Status Bar: Water, Compressed Biscuit, Canned Food */}
          <div className="pointer-events-auto mt-2 bg-[rgba(14,17,16,0.92)] border border-[rgba(148,140,122,0.34)] shadow-[0_6px_18px_rgba(0,0,0,0.4)] rounded-md px-4 py-2 flex items-center justify-between gap-4 text-xs font-mono-num">
            <div className="flex items-center gap-1.5 text-[#cfc9bc] whitespace-nowrap">
              <Droplets className="w-3.5 h-3.5 text-[#7fb4c7] shrink-0" />
              <span className="text-[#9aa09a]">水</span>
              <span className="font-bold text-[#e5e0d5]">{stats.waterCount} 瓶</span>
            </div>
            <div className="flex items-center gap-1.5 text-[#cfc9bc] whitespace-nowrap">
              <Package className="w-3.5 h-3.5 text-[#d98952] shrink-0" />
              <span className="text-[#9aa09a]">壓縮餅乾</span>
              <span className="font-bold text-[#e5e0d5]">{stats.biscuitCount} 包</span>
            </div>
            <div className="flex items-center gap-1.5 text-[#cfc9bc] whitespace-nowrap">
              <Utensils className="w-3.5 h-3.5 text-[#cc7a45] shrink-0" />
              <span className="text-[#9aa09a]">罐頭</span>
              <span className="font-bold text-[#e5e0d5]">{stats.cannedCount} 罐</span>
            </div>
            {supplyDrainSec !== undefined && (
              <span
                className="text-[11px] text-[#787e78] whitespace-nowrap shrink-0 pl-2 border-l border-[rgba(148,140,122,0.22)]"
                title="每 120 秒（2 分鐘）自動消耗各 1 份"
              >
                -{supplyDrainSec}s
              </span>
            )}
          </div>
        </div>

        {/* Top-Right: Compact Controls */}
        <nav className="pointer-events-auto flex items-center gap-1 bg-[rgba(14,17,16,0.92)] border border-[rgba(148,140,122,0.34)] shadow-[0_8px_24px_rgba(0,0,0,0.48)] rounded-md p-1.5">
          <button
            onClick={onReturnTitle}
            className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#e5e0d5] hover:text-[#dfb074] hover:bg-white/5 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title="返回標題畫面"
          >
            <Home className="w-3.5 h-3.5 text-[#d98952]" />
            <span>回標題</span>
          </button>
          <a
            href="./"
            className="flex items-center px-2.5 py-1.5 text-xs font-medium text-[#cfc9bc] hover:text-[#e5e0d5] hover:bg-white/5 rounded transition-colors whitespace-nowrap shrink-0"
            title="返回模式封面"
          >
            <span>封面</span>
          </a>
          <a
            href="./?mode=survival"
            className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#e5e0d5] hover:bg-white/5 border border-transparent hover:border-[rgba(148,140,122,0.3)] rounded transition-colors whitespace-nowrap shrink-0"
            title="切換至 3D 生存模式（廢土孤境）"
          >
            <ArrowLeftRight className="w-3.5 h-3.5 text-[#7ab587]" />
            <span>生存模式</span>
          </a>
          <span className="w-px h-4 bg-[rgba(148,140,122,0.26)] mx-0.5" aria-hidden="true" />
          <button
            onClick={onOpenArcade}
            className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#dfb074] hover:bg-[#c46838]/15 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title="自由挑戰 14 款生存小遊戲"
          >
            <Gamepad2 className="w-3.5 h-3.5" />
            <span>試煉場</span>
          </button>
          <button
            onClick={onOpenGallery}
            className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#e5e0d5] hover:bg-white/5 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title="章節與結局圖鑑"
          >
            <BookOpen className="w-3.5 h-3.5 text-[#d98952]" />
            <span>
              結局 {unlockedCount}/{totalEndings}
            </span>
          </button>
          <button
            onClick={onOpenSettings}
            className="p-1.5 text-[#cfc9bc] hover:text-[#e5e0d5] hover:bg-white/5 rounded transition-colors cursor-pointer"
            title="按鍵與設定"
            aria-label="設定"
          >
            <SlidersHorizontal className="w-4 h-4" />
          </button>
          <button
            onClick={onOpenAuthor}
            className="p-1.5 text-[#cfc9bc] hover:text-[#d98952] hover:bg-white/5 rounded transition-colors cursor-pointer"
            title="作者創造後台"
            aria-label="作者創造後台"
          >
            <KeyRound className="w-4 h-4" />
          </button>
          <button
            onClick={onToggleMute}
            className="p-1.5 text-[#cfc9bc] hover:text-[#e5e0d5] hover:bg-white/5 rounded transition-colors cursor-pointer"
            title={muted ? '開啟音效' : '靜音'}
            aria-label={muted ? '開啟音效' : '靜音'}
          >
            {muted ? <VolumeX className="w-4 h-4 text-[#e06c65]" /> : <Volume2 className="w-4 h-4" />}
          </button>
        </nav>
      </div>
    </header>
  );
}
