import { useEffect, useState } from 'react';
import { ArrowRight, ArrowUp } from 'lucide-react';
import type { DialogueLine } from '../game/types';

interface DialogueBoxProps {
  line: DialogueLine;
  isLastInBlock: boolean;
  onAdvance: () => void;
}

export function DialogueBox({ line, onAdvance }: DialogueBoxProps) {
  const [displayed, setDisplayed] = useState('');
  const [done, setDone] = useState(false);

  useEffect(() => {
    setDisplayed('');
    setDone(false);
    let idx = 0;
    const text = line.text;
    const timer = window.setInterval(() => {
      idx += 2;
      if (idx >= text.length) {
        setDisplayed(text);
        setDone(true);
        window.clearInterval(timer);
      } else {
        setDisplayed(text.slice(0, idx));
      }
    }, 18);
    return () => window.clearInterval(timer);
  }, [line.id, line.text]);

  const handleClick = () => {
    if (!done) {
      setDisplayed(line.text);
      setDone(true);
      return;
    }
    onAdvance();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === 'Space' || e.code === 'Enter' || e.code === 'KeyE') {
        e.preventDefault();
        if (!done) {
          setDisplayed(line.text);
          setDone(true);
        } else {
          onAdvance();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [done, line.text, onAdvance]);

  const speakerColor =
    line.speaker === 'system'
      ? 'text-red-400'
      : line.speaker === 'linmo'
        ? 'text-amber-400'
        : line.speaker === 'survivor'
          ? 'text-sky-300'
          : line.speaker === 'raider'
            ? 'text-orange-400'
            : 'text-slate-400';

  const borderTone =
    line.speaker === 'system'
      ? 'border-red-500/45 bg-[#190c0f]/94'
      : 'border-white/15 bg-[#0d1118]/94';

  return (
    <div className="fixed inset-x-0 bottom-5 sm:bottom-7 z-20 px-4 sm:px-6">
      <div
        role="button"
        tabIndex={0}
        onClick={handleClick}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleClick();
          }
        }}
        className={`max-w-[920px] max-h-[calc(100vh-7rem)] overflow-y-auto overscroll-y-contain mx-auto rounded-xl border px-6 py-5 cursor-pointer select-none transition-colors hover:border-amber-400/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${borderTone}`}
      >
        {(line.speakerName || line.stage) && (
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 mb-2">
            {line.speakerName && (
              <span className={`font-display text-sm font-bold tracking-wide ${speakerColor}`}>
                {line.speakerName}
              </span>
            )}
            {line.stage && (
              <span className="text-xs text-slate-400 italic">{line.stage}</span>
            )}
          </div>
        )}
        <p
          className={`text-base sm:text-lg leading-relaxed min-h-[3.2rem] ${
            line.speaker === 'system'
              ? 'text-red-100 font-medium tracking-wide'
              : line.speaker === 'narrator'
                ? 'text-slate-200'
                : 'text-white'
          }`}
        >
          {displayed}
        </p>
        <div className="mt-3 flex items-center justify-end gap-2 text-xs text-slate-400">
          <span>{done ? '點擊或按空白鍵繼續' : '點擊略過打字'}</span>
          <ArrowRight className="w-3.5 h-3.5 text-amber-400" />
        </div>
      </div>
    </div>
  );
}

interface SurvivorChoiceProps {
  onChoose: (choice: 'A' | 'B' | 'C') => void;
}

export function SurvivorChoiceOverlay({ onChoose }: SurvivorChoiceProps) {
  return (
    <div className="fixed inset-x-0 bottom-6 z-30 px-4 sm:px-6">
      <div className="max-w-[820px] max-h-[calc(100vh-7rem)] overflow-y-auto overscroll-y-contain mx-auto bg-[#0d1118]/95 border border-amber-500/35 rounded-xl p-6">
        <p className="text-xs text-amber-400 font-medium mb-1">
          第三幕 · 互動抉擇：人性的考驗
        </p>
        <h3 className="text-xl font-bold text-white mb-4">
          廢墟角落的受傷倖存者向你伸出手：「兄弟……分我一點水……求你了……」
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <button
            onClick={() => onChoose('A')}
            className="text-left p-4 rounded-lg border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 transition-colors cursor-pointer"
          >
            <div className="text-xs text-amber-400 font-semibold mb-1">選項 A</div>
            <div className="text-sm font-bold text-white mb-1">冷漠丟物資</div>
            <p className="text-xs text-slate-300 leading-relaxed">
              消耗 1 瓶水與 1 包餅乾，保持安全距離離開。
            </p>
          </button>
          <button
            onClick={() => onChoose('B')}
            className="text-left p-4 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 transition-colors cursor-pointer"
          >
            <div className="text-xs text-slate-300 font-semibold mb-1">選項 B</div>
            <div className="text-sm font-bold text-white mb-1">無視離開</div>
            <p className="text-xs text-slate-300 leading-relaxed">
              節省物資，但下一幕體力遲緩、閃避時間縮短。
            </p>
          </button>
          <button
            onClick={() => onChoose('C')}
            className="text-left p-4 rounded-lg border border-red-500/35 bg-red-500/10 hover:bg-red-500/20 transition-colors cursor-pointer"
          >
            <div className="text-xs text-red-400 font-semibold mb-1">選項 C</div>
            <div className="text-sm font-bold text-white mb-1">上前攙扶</div>
            <p className="text-xs text-slate-300 leading-relaxed">
              靠近對方查看傷勢，伸出援手拉他起身。
            </p>
          </button>
        </div>
      </div>
    </div>
  );
}

interface Act6WalkPromptProps {
  walkStep: number;
  hasStone: boolean;
  onStep: () => void;
}

export function Act6WalkPrompt({ walkStep, hasStone, onStep }: Act6WalkPromptProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'ArrowUp' || e.code === 'KeyW') {
        e.preventDefault();
        onStep();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onStep]);

  const captions = [
    '系統已休眠。使用方向鍵 ↑ 走向防空洞深處，開啟你的新世界。',
    '第一步：「聽到了嗎？連系統都說我安全了！」',
    '第二步：「從今天起，我就是這座地下王國的唯一主宰——」',
    hasStone
      ? '喀啦！背包裡那顆神秘小石頭滾了出來，你一腳踩上——'
      : '喀啦！腳底踩到一顆圓滾滾的小石頭——',
    '臥槽——！',
  ];

  return (
    <div className="fixed inset-x-0 bottom-10 z-20 px-4 flex flex-col items-center gap-4 pointer-events-none">
      <p className="text-base sm:text-lg text-emerald-200/95 text-center tracking-wide drop-shadow max-w-xl">
        {captions[Math.min(walkStep, captions.length - 1)]}
      </p>
      {walkStep < 4 && (
        <button
          onClick={onStep}
          className="pointer-events-auto flex items-center gap-2 px-6 py-3 rounded-lg bg-emerald-950/90 border border-emerald-500/50 text-emerald-100 hover:bg-emerald-900 transition-colors cursor-pointer text-sm font-medium"
        >
          <ArrowUp className="w-4 h-4" />
          <span>前進（方向鍵 ↑）</span>
        </button>
      )}
    </div>
  );
}
