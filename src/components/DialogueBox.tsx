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
      ? 'text-[#e06c65]'
      : line.speaker === 'linmo'
        ? 'text-[#d98952]'
        : line.speaker === 'survivor'
          ? 'text-[#7fb4c7]'
          : line.speaker === 'raider'
            ? 'text-[#cc7a45]'
            : 'text-[#9aa09a]';

  const borderTone =
    line.speaker === 'system'
      ? 'border-[rgba(201,60,60,0.52)] bg-[rgba(24,14,13,0.95)]'
      : 'border-[rgba(148,140,122,0.38)] bg-[rgba(17,21,20,0.95)]';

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
        className={`max-w-[920px] max-h-[calc(100vh-7rem)] overflow-y-auto overscroll-y-contain mx-auto rounded-md border px-6 py-5 shadow-[0_18px_48px_rgba(0,0,0,0.65)] cursor-pointer select-none transition-colors hover:border-[rgba(204,118,68,0.72)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c46838] ${borderTone}`}
      >
        {(line.speakerName || line.stage) && (
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 mb-2">
            {line.speakerName && (
              <span className={`font-display text-sm font-bold tracking-[0.08em] ${speakerColor}`}>
                {line.speakerName}
              </span>
            )}
            {line.stage && (
              <span className="text-xs text-[#9aa09a] italic">{line.stage}</span>
            )}
          </div>
        )}
        <p
          className={`text-base sm:text-lg leading-relaxed min-h-[3.2rem] ${
            line.speaker === 'system'
              ? 'text-[#f0d5d3] font-medium tracking-wide'
              : line.speaker === 'narrator'
                ? 'text-[#cfc9bc]'
                : 'text-[#e5e0d5]'
          }`}
        >
          {displayed}
        </p>
        <div className="mt-3 flex items-center justify-end gap-2 text-xs text-[#9aa09a]">
          <span>{done ? '點擊或按空白鍵繼續' : '點擊略過打字'}</span>
          <ArrowRight className="w-3.5 h-3.5 text-[#c46838]" />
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
      <div className="max-w-[820px] max-h-[calc(100vh-7rem)] overflow-y-auto overscroll-y-contain mx-auto bg-[rgba(17,21,20,0.96)] border border-[rgba(204,118,68,0.45)] shadow-[0_20px_54px_rgba(0,0,0,0.72)] rounded-md p-6">
        <p className="font-display text-xs text-[#d98952] font-semibold tracking-[0.14em] mb-1">
          第三幕 · 互動抉擇：人性的考驗
        </p>
        <h3 className="font-display text-xl font-bold text-[#e5e0d5] mb-4">
          廢墟角落的受傷倖存者向你伸出手：「兄弟……分我一點水……求你了……」
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <button
            onClick={() => onChoose('A')}
            className="text-left p-4 rounded-md border border-[rgba(196,104,56,0.45)] bg-[#23150e] hover:bg-[#2d1a11] hover:border-[rgba(204,118,68,0.82)] transition-colors cursor-pointer"
          >
            <div className="text-xs text-[#d98952] font-semibold mb-1">選項 A</div>
            <div className="text-sm font-bold text-[#e5e0d5] mb-1">冷漠丟物資</div>
            <p className="text-xs text-[#b6b1a4] leading-relaxed">
              消耗 1 瓶水與 1 包餅乾，保持安全距離離開。
            </p>
          </button>
          <button
            onClick={() => onChoose('B')}
            className="text-left p-4 rounded-md border border-[rgba(148,140,122,0.34)] bg-[#151917] hover:bg-[#1d2320] hover:border-[rgba(148,140,122,0.6)] transition-colors cursor-pointer"
          >
            <div className="text-xs text-[#9aa09a] font-semibold mb-1">選項 B</div>
            <div className="text-sm font-bold text-[#e5e0d5] mb-1">無視離開</div>
            <p className="text-xs text-[#b6b1a4] leading-relaxed">
              節省物資，但下一幕體力遲緩、閃避時間縮短。
            </p>
          </button>
          <button
            onClick={() => onChoose('C')}
            className="text-left p-4 rounded-md border border-[rgba(201,60,60,0.42)] bg-[#221010] hover:bg-[#2d1414] hover:border-[rgba(201,60,60,0.75)] transition-colors cursor-pointer"
          >
            <div className="text-xs text-[#e06c65] font-semibold mb-1">選項 C</div>
            <div className="text-sm font-bold text-[#e5e0d5] mb-1">上前攙扶</div>
            <p className="text-xs text-[#b6b1a4] leading-relaxed">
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
      <p className="font-display text-base sm:text-lg text-[#b8d3bd] text-center tracking-wide drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)] max-w-xl">
        {captions[Math.min(walkStep, captions.length - 1)]}
      </p>
      {walkStep < 4 && (
        <button
          onClick={onStep}
          className="pointer-events-auto flex items-center gap-2 px-6 py-3 rounded-md bg-[rgba(17,31,21,0.92)] border border-[rgba(101,153,113,0.55)] text-[#d8e6da] hover:bg-[#1c3022] transition-colors cursor-pointer text-sm font-medium tracking-[0.06em]"
        >
          <ArrowUp className="w-4 h-4" />
          <span>前進（方向鍵 ↑）</span>
        </button>
      )}
    </div>
  );
}
