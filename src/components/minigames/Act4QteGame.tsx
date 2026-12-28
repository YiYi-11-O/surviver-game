import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Eye,
  Shield,
  Sword,
  Zap,
} from 'lucide-react';
import { soundFX } from '../../game/audio';
import { QTE_SEQUENCE_HARDCORE_EXTRA, QTE_SEQUENCE_STANDARD } from '../../game/data';
import type { DifficultyMode, QteStep } from '../../game/types';

interface Act4QteGameProps {
  difficulty: DifficultyMode;
  exhaustedDebuff: boolean;
  oneHitWin: boolean;
  freezeTimers: boolean;
  onMonochromeChange: (on: boolean) => void;
  onMistake: (damage: number) => void;
  onComplete: (mistakes: number) => void;
}

export function Act4QteGame({
  difficulty,
  exhaustedDebuff,
  oneHitWin,
  freezeTimers,
  onMonochromeChange,
  onMistake,
  onComplete,
}: Act4QteGameProps) {
  const sequence: QteStep[] = useMemo(
    () =>
      difficulty === 'hardcore'
        ? [...QTE_SEQUENCE_STANDARD, ...QTE_SEQUENCE_HARDCORE_EXTRA]
        : QTE_SEQUENCE_STANDARD,
    [difficulty],
  );

  const MAX_MISTAKES = 2;
  const [stage, setStage] = useState<'preview' | 'play' | 'done'>('preview');
  const [previewIdx, setPreviewIdx] = useState(0);
  const [stepIdx, setStepIdx] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [flash, setFlash] = useState<'hit' | 'miss' | null>(null);
  const baseTime = exhaustedDebuff ? 2.1 : difficulty === 'hardcore' ? 2.2 : 3.2;
  const [stepTimer, setStepTimer] = useState(baseTime);
  const mistakesRef = useRef(0);
  const doneRef = useRef(false);
  const handleInputRef = useRef<(code: string) => void>(() => {});

  // Sync monochrome foresight filter with Three.js backdrop
  useEffect(() => {
    onMonochromeChange(stage === 'preview');
    return () => onMonochromeChange(false);
  }, [stage, onMonochromeChange]);

  // Phase A: Foresight monochrome preview sequence
  useEffect(() => {
    if (stage !== 'preview') return;
    soundFX.foresightFlash();
    const interval = window.setInterval(() => {
      setPreviewIdx((prev) => {
        if (prev + 1 >= sequence.length) {
          window.clearInterval(interval);
          window.setTimeout(() => setStage('play'), 650);
          return prev;
        }
        soundFX.uiClick();
        return prev + 1;
      });
    }, 900);
    return () => window.clearInterval(interval);
  }, [stage, sequence.length]);

  // Phase B: Active timer per step (local remaining + triggered guard avoids race conditions)
  useEffect(() => {
    if (stage !== 'play' || freezeTimers) return;
    let remaining = baseTime;
    let triggered = false;
    setStepTimer(baseTime);
    const t = window.setInterval(() => {
      remaining = Math.max(0, +(remaining - 0.1).toFixed(2));
      setStepTimer(remaining);
      if (remaining <= 0 && !triggered) {
        triggered = true;
        window.clearInterval(t);
        handleInputRef.current('TIMEOUT');
      }
    }, 100);
    return () => window.clearInterval(t);
  }, [stage, stepIdx, freezeTimers, baseTime]);

  const handleInput = (code: string) => {
    if (stage !== 'play' || doneRef.current) return;
    const expected = sequence[stepIdx];
    const isCorrect =
      oneHitWin ||
      code === expected.key ||
      (expected.key === 'Space' && code === 'Space') ||
      (expected.key === 'ArrowLeft' && code === 'KeyA') ||
      (expected.key === 'ArrowRight' && code === 'KeyD') ||
      (expected.key === 'ArrowUp' && code === 'KeyW') ||
      (expected.key === 'ArrowDown' && code === 'KeyS');

    let nextMistakes = mistakesRef.current;
    if (isCorrect) {
      soundFX.qteSuccess();
      setFlash('hit');
    } else {
      soundFX.qteMiss();
      setFlash('miss');
      nextMistakes = mistakesRef.current + 1;
      mistakesRef.current = nextMistakes;
      setMistakes(nextMistakes);
      onMistake(difficulty === 'hardcore' ? 28 : 22);
    }

    window.setTimeout(() => setFlash(null), 220);

    if (nextMistakes >= MAX_MISTAKES) {
      doneRef.current = true;
      setStage('done');
      window.setTimeout(() => onComplete(nextMistakes), 450);
      return;
    }

    if (stepIdx + 1 >= sequence.length) {
      doneRef.current = true;
      setStage('done');
      window.setTimeout(() => onComplete(nextMistakes), 450);
    } else {
      setStepIdx((s) => s + 1);
    }
  };

  handleInputRef.current = handleInput;

  useEffect(() => {
    if (stage !== 'play') return;
    const onKey = (e: KeyboardEvent) => {
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', 'KeyA', 'KeyD', 'KeyW', 'KeyS'].includes(e.code)) {
        e.preventDefault();
        handleInput(e.code);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const currentStep = stage === 'preview' ? sequence[previewIdx] : sequence[stepIdx];
  const timerPct = Math.max(0, Math.min(100, (stepTimer / baseTime) * 100));

  return (
    <div className="fixed inset-0 z-30 flex justify-center overflow-y-auto overscroll-y-contain p-4 pt-24 pb-8">
      <div
        className={`mt-auto sm:my-auto w-full max-w-[740px] rounded-md border p-6 transition-colors ${
          stage === 'preview'
            ? 'bg-black/88 border-white/50 text-white'
            : flash === 'hit'
              ? 'bg-emerald-950/90 border-emerald-400 text-white'
              : flash === 'miss'
                ? 'bg-red-950/90 border-red-500 text-white'
                : 'bg-[#111514]/92 border-amber-500/45 text-white'
        }`}
      >
        <div className="flex items-center justify-between gap-4 mb-4">
          <div className="flex items-center gap-2">
            <Eye className={`w-4 h-4 ${stage === 'preview' ? 'text-white' : 'text-amber-400'}`} />
            <span className="text-xs font-semibold tracking-wide">
              {stage === 'preview'
                ? '未來視預演中（記住按鍵順序！）'
                : '小遊戲 4 · 彩色實戰 QTE 連擊'}
            </span>
          </div>
          <div className="flex items-center gap-3 text-xs font-mono-num">
            {stage !== 'preview' && (
              <span className={mistakes >= MAX_MISTAKES - 1 ? 'text-red-400 font-bold' : 'text-red-300'}>
                失誤 {mistakes}/{MAX_MISTAKES}
              </span>
            )}
            <span className="text-slate-300">
              第 {Math.min(sequence.length, (stage === 'preview' ? previewIdx : stepIdx) + 1)} /{' '}
              {sequence.length} 招
            </span>
          </div>
        </div>

        {/* Visual Sequence Strip */}
        <div className="flex flex-wrap items-center justify-center gap-2 mb-5">
          {sequence.map((s, idx) => {
            const active =
              stage === 'preview' ? idx === previewIdx : idx === stepIdx;
            const past = stage === 'play' && idx < stepIdx;
            return (
              <div
                key={s.id}
                className={`px-3 py-2 rounded-lg border text-center min-w-[76px] transition-all ${
                  active
                    ? stage === 'preview'
                      ? 'bg-white text-black border-white scale-105'
                      : 'bg-amber-500/25 border-amber-400 text-amber-200 scale-105'
                    : past
                      ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                      : 'bg-white/5 border-[rgba(148,140,122,0.28)] text-slate-400'
                }`}
              >
                <div className="font-mono-num text-sm font-bold">
                  {stage === 'play' && !past && !active ? '？' : s.keyLabel}
                </div>
                <div className="text-[11px]">{s.action}</div>
              </div>
            );
          })}
        </div>

        <div className="text-center mb-4">
          <div className="text-xs text-slate-400 mb-1">
            {currentStep.enemyName}：{currentStep.enemyAction}
          </div>
          <div className="text-2xl font-black tracking-wide">
            {stage === 'preview'
              ? `預知指令：${currentStep.keyLabel} ${currentStep.action}`
              : `現在執行：${currentStep.action}！`}
          </div>
        </div>

        {stage === 'play' && (
          <>
            <div className="h-2.5 w-full bg-black/60 rounded-full overflow-hidden border border-[rgba(148,140,122,0.28)] mb-5">
              <div
                className={`h-full transition-[width] duration-100 ${
                  timerPct < 35 ? 'bg-red-500' : 'bg-amber-400'
                }`}
                style={{ width: `${timerPct}%` }}
              />
            </div>

            {exhaustedDebuff && (
              <p className="text-center text-xs text-amber-300 mb-3">
                第三幕無視倖存者導致神經緊繃，反應時間縮短！
              </p>
            )}

            {/* Touch / Click Fallback Controls */}
            <div className="grid grid-cols-5 gap-2">
              <button
                onClick={() => handleInput('ArrowLeft')}
                className="flex flex-col items-center justify-center py-3 rounded-lg bg-white/10 hover:bg-amber-500/30 border border-[rgba(148,140,122,0.34)] cursor-pointer"
              >
                <ArrowLeft className="w-5 h-5" />
                <span className="text-[11px] mt-1">閃避</span>
              </button>
              <button
                onClick={() => handleInput('ArrowUp')}
                className="flex flex-col items-center justify-center py-3 rounded-lg bg-white/10 hover:bg-amber-500/30 border border-[rgba(148,140,122,0.34)] cursor-pointer"
              >
                <ArrowUp className="w-5 h-5" />
                <span className="text-[11px] mt-1">飛踢</span>
              </button>
              <button
                onClick={() => handleInput('Space')}
                className="flex flex-col items-center justify-center py-3 rounded-lg bg-white/10 hover:bg-amber-500/30 border border-[rgba(148,140,122,0.34)] cursor-pointer"
              >
                <Zap className="w-5 h-5" />
                <span className="text-[11px] mt-1">Space</span>
              </button>
              <button
                onClick={() => handleInput('ArrowDown')}
                className="flex flex-col items-center justify-center py-3 rounded-lg bg-white/10 hover:bg-amber-500/30 border border-[rgba(148,140,122,0.34)] cursor-pointer"
              >
                <ArrowDown className="w-5 h-5" />
                <span className="text-[11px] mt-1">卸力</span>
              </button>
              <button
                onClick={() => handleInput('ArrowRight')}
                className="flex flex-col items-center justify-center py-3 rounded-lg bg-white/10 hover:bg-amber-500/30 border border-[rgba(148,140,122,0.34)] cursor-pointer"
              >
                <ArrowRight className="w-5 h-5" />
                <span className="text-[11px] mt-1">格擋</span>
              </button>
            </div>
          </>
        )}

        {stage === 'preview' && (
          <div className="flex items-center justify-center gap-2 text-xs text-slate-300">
            <Shield className="w-3.5 h-3.5" />
            <span>濾鏡解除後請憑記憶按下方向鍵或 Space</span>
            <Sword className="w-3.5 h-3.5" />
          </div>
        )}
      </div>
    </div>
  );
}
