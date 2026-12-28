import { useEffect } from 'react';
import { AlertTriangle, BookOpen, Lightbulb, Play } from 'lucide-react';
import { ACT_META } from '../game/data';
import type { MiniGameBriefingData } from '../game/types';

interface MiniGameBriefingProps {
  briefing: MiniGameBriefingData;
  isArcade: boolean;
  onStart: () => void;
  onBack?: () => void;
}

export function MiniGameBriefing({
  briefing,
  isArcade,
  onStart,
  onBack,
}: MiniGameBriefingProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        onStart();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onStart]);

  const actMeta = ACT_META[briefing.act];
  const isCompact = briefing.id === 'minigame2b_climb';

  return (
    <div
      className={`fixed inset-0 z-30 flex justify-center overflow-y-auto overscroll-y-contain bg-black/68 ${
        isCompact ? 'p-3 pt-20 pb-4' : 'p-4 pt-24 pb-6'
      }`}
    >
      <div
        className={`my-auto w-full bg-[rgba(17,21,20,0.97)] border border-[rgba(204,118,68,0.48)] shadow-[0_24px_70px_rgba(0,0,0,0.75)] rounded-md ${
          isCompact
            ? 'max-w-[540px] p-4 sm:p-5'
            : 'max-w-[660px] p-6 sm:p-7'
        }`}
      >
        <div
          className={`flex flex-wrap items-center justify-between gap-2 ${
            isCompact ? 'text-[11px] mb-1' : 'text-xs mb-2'
          }`}
        >
          <span className="font-mono-num text-[#d98952] font-semibold">
            小遊戲 {briefing.order} · {actMeta.number} · {briefing.genre}
          </span>
          <span className="text-[#9aa09a] font-mono-num">
            預估遊玩時間：{briefing.duration}
          </span>
        </div>

        <h2
          className={`font-display font-black tracking-[0.04em] text-[#e5e0d5] ${
            isCompact ? 'text-xl sm:text-2xl mb-2.5' : 'text-2xl sm:text-3xl mb-4'
          }`}
        >
          {briefing.title}
        </h2>

        {/* Objective */}
        <div
          className={`bg-[#151917] border border-[rgba(148,140,122,0.28)] rounded ${
            isCompact ? 'p-2.5 mb-2.5' : 'p-4 mb-4'
          }`}
        >
          <div
            className={`flex items-center gap-1.5 font-bold text-[#dfb074] ${
              isCompact ? 'text-[11px] mb-1' : 'text-xs mb-1.5'
            }`}
          >
            <BookOpen className={isCompact ? 'w-3 h-3' : 'w-3.5 h-3.5'} />
            <span>關卡目標與規則說明</span>
          </div>
          <p
            className={`text-[#e5e0d5] whitespace-pre-line ${
              isCompact ? 'text-xs leading-snug' : 'text-sm leading-relaxed'
            }`}
          >
            {briefing.objective}
          </p>
        </div>

        {/* Controls */}
        <div className={isCompact ? 'mb-2.5' : 'mb-4'}>
          <div
            className={`font-semibold text-[#9aa09a] ${
              isCompact ? 'text-[11px] mb-1' : 'text-xs mb-2'
            }`}
          >
            操作方式
          </div>
          <div
            className={`grid grid-cols-1 sm:grid-cols-2 ${
              isCompact ? 'gap-1.5' : 'gap-2'
            }`}
          >
            {briefing.controls.map((c, idx) => (
              <div
                key={idx}
                className={`flex items-center rounded bg-[#0e1110] border border-[rgba(148,140,122,0.26)] ${
                  isCompact ? 'gap-2 px-2.5 py-1.5' : 'gap-2.5 px-3 py-2'
                }`}
              >
                <span
                  className={`font-mono-num font-bold rounded bg-[#2a1a10] text-[#e8c99f] border border-[rgba(204,118,68,0.42)] whitespace-nowrap shrink-0 ${
                    isCompact ? 'text-[11px] px-1.5 py-0.5' : 'text-xs px-2 py-0.5'
                  }`}
                >
                  {c.key}
                </span>
                <span className={isCompact ? 'text-[11px] text-[#cfc9bc]' : 'text-xs text-[#cfc9bc]'}>
                  {c.desc}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Tips & Risk */}
        <div
          className={`grid grid-cols-1 sm:grid-cols-2 ${
            isCompact ? 'gap-2 mb-3.5 text-[11px]' : 'gap-2.5 mb-6 text-xs'
          }`}
        >
          <div
            className={`rounded bg-[#111f15] border border-[rgba(101,153,113,0.38)] text-[#d8e6da] ${
              isCompact ? 'p-2.5' : 'p-3'
            }`}
          >
            <div
              className={`flex items-center gap-1 font-bold text-[#94c09d] ${
                isCompact ? 'mb-0.5' : 'mb-1'
              }`}
            >
              <Lightbulb className={isCompact ? 'w-3 h-3' : 'w-3.5 h-3.5'} />
              通關技巧
            </div>
            <p className={`whitespace-pre-line ${isCompact ? 'leading-snug' : 'leading-relaxed'}`}>
              {briefing.tips}
            </p>
          </div>
          <div
            className={`rounded bg-[#220f0e] border border-[rgba(201,60,60,0.38)] text-[#f0d5d3] ${
              isCompact ? 'p-2.5' : 'p-3'
            }`}
          >
            <div
              className={`flex items-center gap-1 font-bold text-[#e08d87] ${
                isCompact ? 'mb-0.5' : 'mb-1'
              }`}
            >
              <AlertTriangle className={isCompact ? 'w-3 h-3' : 'w-3.5 h-3.5'} />
              風險提醒
            </div>
            <p className={`whitespace-pre-line ${isCompact ? 'leading-snug' : 'leading-relaxed'}`}>
              {briefing.risk}
            </p>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center justify-between gap-3">
          {isArcade && onBack ? (
            <button
              onClick={onBack}
              className={`rounded bg-[#151917] border border-[rgba(148,140,122,0.34)] hover:border-[rgba(148,140,122,0.65)] text-[#e5e0d5] font-medium cursor-pointer transition-colors ${
                isCompact ? 'px-3 py-1.5 text-xs' : 'px-4 py-2.5 text-sm'
              }`}
            >
              返回試煉場
            </button>
          ) : (
            <span className={isCompact ? 'text-[11px] text-[#9aa09a]' : 'text-xs text-[#9aa09a]'}>
              計時將於按下開始後啟動（亦可按 Space）
            </span>
          )}
          <button
            onClick={onStart}
            className={`flex items-center gap-1.5 rounded bg-[#c46838] hover:bg-[#d98952] text-[#191007] font-bold transition-colors cursor-pointer ${
              isCompact ? 'px-4 py-2 text-xs' : 'px-6 py-3 text-sm gap-2'
            }`}
          >
            <Play className={isCompact ? 'w-3.5 h-3.5 fill-current' : 'w-4 h-4 fill-current'} />
            <span>開始挑戰</span>
          </button>
        </div>
      </div>
    </div>
  );
}
