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
      className={`fixed inset-0 z-30 flex justify-center overflow-y-auto overscroll-y-contain bg-black/62 ${
        isCompact ? 'p-3 pt-20 pb-4' : 'p-4 pt-24 pb-6'
      }`}
    >
      <div
        className={`my-auto w-full bg-[#0e131d]/97 border border-amber-500/45 shadow-2xl ${
          isCompact
            ? 'max-w-[540px] rounded-xl p-4 sm:p-5'
            : 'max-w-[660px] rounded-2xl p-6 sm:p-7'
        }`}
      >
        <div
          className={`flex flex-wrap items-center justify-between gap-2 ${
            isCompact ? 'text-[11px] mb-1' : 'text-xs mb-2'
          }`}
        >
          <span className="font-mono-num text-amber-400 font-semibold">
            小遊戲 {briefing.order} · {actMeta.number} · {briefing.genre}
          </span>
          <span className="text-slate-400 font-mono-num">
            預估遊玩時間：{briefing.duration}
          </span>
        </div>

        <h2
          className={`font-display font-black text-white ${
            isCompact ? 'text-xl sm:text-2xl mb-2.5' : 'text-2xl sm:text-3xl mb-4'
          }`}
        >
          {briefing.title}
        </h2>

        {/* Objective */}
        <div
          className={`bg-white/5 border border-white/10 ${
            isCompact ? 'p-2.5 rounded-lg mb-2.5' : 'p-4 rounded-xl mb-4'
          }`}
        >
          <div
            className={`flex items-center gap-1.5 font-bold text-amber-300 ${
              isCompact ? 'text-[11px] mb-1' : 'text-xs mb-1.5'
            }`}
          >
            <BookOpen className={isCompact ? 'w-3 h-3' : 'w-3.5 h-3.5'} />
            <span>關卡目標與規則說明</span>
          </div>
          <p
            className={`text-slate-100 whitespace-pre-line ${
              isCompact ? 'text-xs leading-snug' : 'text-sm leading-relaxed'
            }`}
          >
            {briefing.objective}
          </p>
        </div>

        {/* Controls */}
        <div className={isCompact ? 'mb-2.5' : 'mb-4'}>
          <div
            className={`font-semibold text-slate-400 ${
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
                className={`flex items-center rounded-lg bg-black/45 border border-white/10 ${
                  isCompact ? 'gap-2 px-2.5 py-1.5' : 'gap-2.5 px-3 py-2'
                }`}
              >
                <span
                  className={`font-mono-num font-bold rounded bg-amber-500/20 text-amber-200 border border-amber-400/35 whitespace-nowrap shrink-0 ${
                    isCompact ? 'text-[11px] px-1.5 py-0.5' : 'text-xs px-2 py-0.5'
                  }`}
                >
                  {c.key}
                </span>
                <span className={isCompact ? 'text-[11px] text-slate-200' : 'text-xs text-slate-200'}>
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
            className={`rounded-lg bg-emerald-950/35 border border-emerald-500/30 text-emerald-100/95 ${
              isCompact ? 'p-2.5' : 'p-3'
            }`}
          >
            <div
              className={`flex items-center gap-1 font-bold text-emerald-300 ${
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
            className={`rounded-lg bg-red-950/30 border border-red-500/30 text-red-100/95 ${
              isCompact ? 'p-2.5' : 'p-3'
            }`}
          >
            <div
              className={`flex items-center gap-1 font-bold text-red-300 ${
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
              className={`rounded-lg bg-white/10 hover:bg-white/20 text-slate-200 font-medium cursor-pointer ${
                isCompact ? 'px-3 py-1.5 text-xs' : 'px-4 py-2.5 text-sm'
              }`}
            >
              返回試煉場
            </button>
          ) : (
            <span className={isCompact ? 'text-[11px] text-slate-400' : 'text-xs text-slate-400'}>
              計時將於按下開始後啟動（亦可按 Space）
            </span>
          )}
          <button
            onClick={onStart}
            className={`flex items-center gap-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-bold transition-colors cursor-pointer ${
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
