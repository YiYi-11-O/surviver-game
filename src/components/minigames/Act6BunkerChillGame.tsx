import { useEffect, useRef, useState } from 'react';
import { BellOff, Bug, CheckCircle2, Sparkles } from 'lucide-react';
import { soundFX } from '../../game/audio';

interface CellState {
  kind: 'empty' | 'bug' | 'alarm' | 'bonus';
  label: string;
  spawnId: number;
}

export interface BunkerChillResult {
  score: number;
  failed: boolean;
  failReason?: 'alarm' | 'missed_bug';
}

interface Act6BunkerChillGameProps {
  onComplete: (result: BunkerChillResult) => void;
}

const MAX_ALARM_HITS = 3;
const MAX_MISSED_BUGS = 3;
const BONUS_PER_SAVE = 5;
const CELL_LIFETIME_MS = 1800;

export function Act6BunkerChillGame({ onComplete }: Act6BunkerChillGameProps) {
  const [timeLeft, setTimeLeft] = useState(32);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [alarmHits, setAlarmHits] = useState(0);
  const [missedBugs, setMissedBugs] = useState(0);
  const [bonusProgress, setBonusProgress] = useState(0);
  const [saveCharges, setSaveCharges] = useState(0);
  const [feedback, setFeedback] = useState<{ text: string; tone: 'good' | 'bad' | 'save' } | null>(null);
  const [cells, setCells] = useState<CellState[]>(() =>
    Array.from({ length: 9 }, () => ({ kind: 'empty', label: '', spawnId: 0 })),
  );

  const cellsRef = useRef(cells);
  cellsRef.current = cells;
  const spawnIdRef = useRef(1);
  const scoreRef = useRef(0);
  scoreRef.current = score;
  const alarmHitsRef = useRef(0);
  const missedBugsRef = useRef(0);
  const bonusProgressRef = useRef(0);
  const saveChargesRef = useRef(0);
  const doneRef = useRef(false);
  const cellTimersRef = useRef<number[]>([]);

  // Clear feedback toast automatically
  useEffect(() => {
    if (!feedback) return;
    const t = window.setTimeout(() => setFeedback(null), 1400);
    return () => window.clearTimeout(t);
  }, [feedback]);

  // Clear pending cell expiration timers on unmount
  useEffect(() => {
    return () => {
      for (const tid of cellTimersRef.current) {
        window.clearTimeout(tid);
      }
      cellTimersRef.current = [];
    };
  }, []);

  const finishGame = (result: BunkerChillResult) => {
    if (doneRef.current) return;
    doneRef.current = true;
    for (const tid of cellTimersRef.current) {
      window.clearTimeout(tid);
    }
    cellTimersRef.current = [];
    onComplete(result);
  };

  const handleFailCheck = (reason: 'alarm' | 'missed_bug') => {
    if (doneRef.current) return;
    if (saveChargesRef.current > 0) {
      saveChargesRef.current -= 1;
      setSaveCharges(saveChargesRef.current);
      soundFX.systemDing();
      if (reason === 'alarm') {
        alarmHitsRef.current = 0;
        setAlarmHits(0);
        setFeedback({ text: '自信抵消一次失敗！假警報次數已歸零', tone: 'save' });
      } else {
        missedBugsRef.current = 0;
        setMissedBugs(0);
        setFeedback({ text: '自信抵消一次失敗！漏點小強已歸零', tone: 'save' });
      }
      return;
    }
    soundFX.badEndingTone();
    finishGame({
      score: scoreRef.current,
      failed: true,
      failReason: reason,
    });
  };

  // Countdown
  useEffect(() => {
    const t = window.setInterval(() => {
      if (doneRef.current) return;
      setTimeLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(t);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    if (timeLeft === 0 && !doneRef.current) {
      soundFX.systemDing();
      finishGame({ score: scoreRef.current, failed: false });
    }
  }, [timeLeft]);

  // Spawn bunker checks into empty slots only so active red bugs are never overwritten
  useEffect(() => {
    const spawner = window.setInterval(() => {
      if (doneRef.current) return;
      const emptyIndices = cellsRef.current
        .map((c, i) => (c.kind === 'empty' ? i : -1))
        .filter((i) => i >= 0);
      if (emptyIndices.length === 0) return;

      const idx = emptyIndices[Math.floor(Math.random() * emptyIndices.length)];
      const r = Math.random();
      const spawnId = spawnIdRef.current++;
      const next: CellState =
        r < 0.44
          ? { kind: 'bug', label: '變異小強', spawnId }
          : r < 0.74
            ? { kind: 'bonus', label: '自信 +100', spawnId }
            : { kind: 'alarm', label: '微波爐假警報', spawnId };

      setCells((prev) => prev.map((c, i) => (i === idx ? next : c)));

      const tid = window.setTimeout(() => {
        if (doneRef.current) return;
        const current = cellsRef.current[idx];
        if (!current || current.spawnId !== spawnId) return;

        setCells((prev) =>
          prev.map((c, i) =>
            i === idx && c.spawnId === spawnId ? { kind: 'empty', label: '', spawnId: 0 } : c,
          ),
        );

        if (next.kind === 'bug') {
          soundFX.qteMiss();
          missedBugsRef.current += 1;
          setMissedBugs(missedBugsRef.current);
          setCombo(0);
          if (missedBugsRef.current >= MAX_MISSED_BUGS) {
            handleFailCheck('missed_bug');
          } else {
            setFeedback({
              text: `漏點紅色小強！(${missedBugsRef.current}/${MAX_MISSED_BUGS})`,
              tone: 'bad',
            });
          }
        }
      }, CELL_LIFETIME_MS);

      cellTimersRef.current.push(tid);
    }, 680);

    return () => window.clearInterval(spawner);
  }, []);

  const handleHit = (idx: number) => {
    if (doneRef.current) return;
    const cell = cells[idx];
    if (cell.kind === 'empty') {
      setCombo(0);
      soundFX.uiClick();
      return;
    }

    setCells((prev) =>
      prev.map((c, i) => (i === idx ? { kind: 'empty', label: '', spawnId: 0 } : c)),
    );

    if (cell.kind === 'alarm') {
      soundFX.qteMiss();
      alarmHitsRef.current += 1;
      setAlarmHits(alarmHitsRef.current);
      setCombo(0);
      if (alarmHitsRef.current >= MAX_ALARM_HITS) {
        handleFailCheck('alarm');
      } else {
        setFeedback({
          text: `誤觸黃色假警報！(${alarmHitsRef.current}/${MAX_ALARM_HITS}) · 連擊中斷`,
          tone: 'bad',
        });
      }
      return;
    }

    if (cell.kind === 'bonus') {
      const pts = 150;
      setScore((s) => s + pts);
      setCombo((c) => c + 1);
      bonusProgressRef.current += 1;
      if (bonusProgressRef.current >= BONUS_PER_SAVE) {
        bonusProgressRef.current = 0;
        saveChargesRef.current += 1;
        setSaveCharges(saveChargesRef.current);
        soundFX.systemDing();
        setFeedback({ text: '集滿 5 次綠色自信！獲得 1 次失敗抵消', tone: 'save' });
      } else {
        soundFX.qteSuccess();
        setFeedback({
          text: `自信 +${pts}（${bonusProgressRef.current}/${BONUS_PER_SAVE}）`,
          tone: 'good',
        });
      }
      setBonusProgress(bonusProgressRef.current);
      return;
    }

    // Bug hit
    soundFX.qteSuccess();
    const pts = 100 + combo * 15;
    setScore((s) => s + pts);
    setCombo((c) => c + 1);
    setFeedback({ text: `擊中變異小強 +${pts}`, tone: 'good' });
  };

  return (
    <div className="fixed inset-0 z-30 flex justify-center overflow-y-auto overscroll-y-contain p-4 pt-24 pb-6 bg-black/55">
      <div
        className={`my-auto w-full max-w-[540px] bg-[#111613]/96 border rounded-md p-6 transition-colors ${
          feedback?.tone === 'bad'
            ? 'border-amber-400'
            : feedback?.tone === 'save'
              ? 'border-cyan-400'
              : 'border-emerald-500/40'
        }`}
      >
        <div className="flex items-center justify-between gap-3 mb-3">
          <div>
            <div className="text-xs text-emerald-400 font-semibold">
              小遊戲 · 地下室安全檢核大掃除
            </div>
            <h3 className="text-base font-bold text-white">勝利前最後一次輕鬆整備！</h3>
          </div>
          <div className="text-right font-mono-num shrink-0">
            <div className="text-xs text-emerald-300">得分 {score}</div>
            <div className="text-xl font-black text-amber-400">{timeLeft}s</div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono-num mb-3 text-slate-300">
          <span className={alarmHits >= MAX_ALARM_HITS - 1 ? 'text-amber-300 font-bold' : 'text-amber-300'}>
            假警報 {alarmHits}/{MAX_ALARM_HITS}
          </span>
          <span className={missedBugs >= MAX_MISSED_BUGS - 1 ? 'text-red-300 font-bold' : 'text-red-300'}>
            漏點小強 {missedBugs}/{MAX_MISSED_BUGS}
          </span>
          <span className="text-emerald-300">
            自信 {bonusProgress}/{BONUS_PER_SAVE}
            {saveCharges > 0 && (
              <span className="text-cyan-300 font-bold ml-1.5">抵消×{saveCharges}</span>
            )}
          </span>
        </div>

        <p className="text-xs text-slate-300 mb-3 leading-relaxed">
          擊打<span className="text-red-300 font-semibold">紅色小強</span>與
          <span className="text-emerald-300 font-semibold">綠色自信值</span>，
          不要按到<span className="text-amber-300 font-semibold">黃色假警報</span>喔～
        </p>

        <div className="h-5 mb-2 text-xs font-mono-num">
          {feedback && (
            <span
              className={
                feedback.tone === 'bad'
                  ? 'text-amber-300 font-bold'
                  : feedback.tone === 'save'
                    ? 'text-cyan-300 font-bold'
                    : 'text-emerald-300 font-semibold'
              }
            >
              {feedback.text}
            </span>
          )}
        </div>

        <div className="grid grid-cols-3 gap-3 mb-4">
          {cells.map((cell, idx) => (
            <button
              key={idx}
              onClick={() => handleHit(idx)}
              className={`h-24 rounded-xl border flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                cell.kind === 'bug'
                  ? 'bg-red-950/70 border-red-400 text-red-200 scale-[1.03]'
                  : cell.kind === 'alarm'
                    ? 'bg-amber-950/70 border-amber-400 text-amber-200 scale-[1.03]'
                    : cell.kind === 'bonus'
                      ? 'bg-emerald-950/70 border-emerald-400 text-emerald-200 scale-[1.03]'
                      : 'bg-zinc-900/70 border-[rgba(148,140,122,0.28)] text-slate-600'
              }`}
            >
              {cell.kind === 'bug' && <Bug className="w-7 h-7" />}
              {cell.kind === 'alarm' && <BellOff className="w-7 h-7" />}
              {cell.kind === 'bonus' && <Sparkles className="w-7 h-7" />}
              {cell.kind === 'empty' && <CheckCircle2 className="w-5 h-5 opacity-40" />}
              <span className="text-[11px] font-bold">
                {cell.kind === 'empty' ? '安全' : cell.label}
              </span>
            </button>
          ))}
        </div>

        <div className="flex items-center justify-between text-xs text-slate-400">
          <span>連擊：×{combo}</span>
          <button
            onClick={() => finishGame({ score: scoreRef.current, failed: false })}
            className="text-emerald-300 hover:text-emerald-200 cursor-pointer"
          >
            提前完成檢核 →
          </button>
        </div>
      </div>
    </div>
  );
}
