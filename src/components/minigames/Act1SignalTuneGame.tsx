import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Radio, Waves } from 'lucide-react';
import { soundFX } from '../../game/audio';
import type { DifficultyMode } from '../../game/types';

interface StageTarget {
  label: string;
  freq: number; // 1.5 .. 6.5
  phase: number; // 0 .. 100
  amp: number; // 0.45 .. 0.85
}

interface StageRecord {
  label: string;
  elapsed: number;
  base: number;
  speedBonus: number;
  penalties: number;
  net: number;
}

const STAGES: StageTarget[] = [
  { label: '訊號 1/4：極端乾旱預警波', freq: 2.6, phase: 24, amp: 0.65 },
  { label: '訊號 2/4：毀滅水災氣壓波', freq: 4.3, phase: 68, amp: 0.78 },
  { label: '訊號 3/4：8.5級強震地殼波', freq: 3.4, phase: 82, amp: 0.72 },
  { label: '訊號 4/4：核災輻射終極波', freq: 5.7, phase: 42, amp: 0.82 },
];

const BASE_STAGE_CASH = 450;
const MAX_SPEED_BONUS = 175; // 4 * (450 + 175) = $2,500 exact max
const MAX_SIGNAL_CASH = 2500;
const DRIFT_PENALTY = 60;
const TIMEOUT_START_SEC = 20;
const TIMEOUT_INTERVAL_SEC = 5;
const TIMEOUT_PENALTY = 50;

function calcSpeedBonus(sec: number): number {
  if (sec <= 6) return MAX_SPEED_BONUS;
  if (sec >= 18) return 0;
  return Math.round(MAX_SPEED_BONUS * (1 - (sec - 6) / 12));
}

export interface SignalTuneResult {
  score: number;
  earnedCash: number;
  stages: StageRecord[];
}

interface Act1SignalTuneGameProps {
  difficulty: DifficultyMode;
  freezeTimers: boolean;
  isArcade?: boolean;
  onComplete: (result: SignalTuneResult) => void;
}

export function Act1SignalTuneGame({
  difficulty,
  freezeTimers,
  isArcade = false,
  onComplete,
}: Act1SignalTuneGameProps) {
  const [view, setView] = useState<'playing' | 'summary'>('playing');
  const [stageIdx, setStageIdx] = useState(0);
  const [freq, setFreq] = useState(1.8);
  const [phase, setPhase] = useState(50);
  const [lockProgress, setLockProgress] = useState(0);
  const [stageElapsed, setStageElapsed] = useState(0);
  const [totalElapsed, setTotalElapsed] = useState(0);
  const [cash, setCash] = useState(0);
  const [streak, setStreak] = useState(0);
  const [notice, setNotice] = useState<{ text: string; tone: 'ok' | 'bad' } | null>(null);
  const [records, setRecords] = useState<StageRecord[]>([]);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const lockRef = useRef(0);
  const peakLockRef = useRef(0);
  const driftArmedRef = useRef(false);
  const stageElapsedRef = useRef(0);
  const totalElapsedRef = useRef(0);
  const stagePenaltyRef = useRef(0);
  const nextTimeoutAtRef = useRef(TIMEOUT_START_SEC);
  const cashRef = useRef(0);
  const streakRef = useRef(0);
  const recordsRef = useRef<StageRecord[]>([]);
  const doneRef = useRef(false);
  const noticeTimerRef = useRef<number | null>(null);

  const showNotice = (text: string, tone: 'ok' | 'bad', ms = 1800) => {
    setNotice({ text, tone });
    if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => setNotice(null), ms);
  };

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    };
  }, []);

  const target = STAGES[stageIdx];
  const freqDiff = Math.abs(freq - target.freq);
  const phaseDiff = Math.abs(phase - target.phase);
  const tolerance = difficulty === 'hardcore' ? 0.34 : 0.48;
  const phaseTol = difficulty === 'hardcore' ? 8 : 12;
  const syncPct = Math.max(
    0,
    Math.min(100, Math.round((1 - (freqDiff / 3.2 + phaseDiff / 80) * 0.85) * 100)),
  );
  const isAligned = freqDiff <= tolerance && phaseDiff <= phaseTol;
  const isOvertime = stageElapsed > TIMEOUT_START_SEC;

  // Timer, lock progress, drift & timeout penalty loop
  useEffect(() => {
    if (view !== 'playing') return;
    const t = window.setInterval(() => {
      if (doneRef.current) return;

      if (!freezeTimers) {
        stageElapsedRef.current += 0.08;
        totalElapsedRef.current += 0.08;
        setStageElapsed(stageElapsedRef.current);
        setTotalElapsed(totalElapsedRef.current);

        // Timeout penalty: starts past 20s, repeats every 5s
        if (stageElapsedRef.current >= nextTimeoutAtRef.current) {
          nextTimeoutAtRef.current += TIMEOUT_INTERVAL_SEC;
          soundFX.errorBeep();
          stagePenaltyRef.current += TIMEOUT_PENALTY;
          cashRef.current = Math.max(0, cashRef.current - TIMEOUT_PENALTY);
          setCash(cashRef.current);
          streakRef.current = 0;
          setStreak(0);
          showNotice(`超時 -$${TIMEOUT_PENALTY} · 連擊中斷`, 'bad');
        }
      }

      if (isAligned) {
        lockRef.current = Math.min(100, lockRef.current + (difficulty === 'hardcore' ? 4.2 : 5.4));
        setLockProgress(lockRef.current);
        if (lockRef.current >= 20) {
          peakLockRef.current = Math.max(peakLockRef.current, lockRef.current);
          driftArmedRef.current = true;
        }
        if (lockRef.current >= 100) {
          soundFX.systemDing();
          const curElapsed = stageElapsedRef.current;
          const speedBonus = calcSpeedBonus(curElapsed);
          const stageGross = BASE_STAGE_CASH + speedBonus;
          const penalties = stagePenaltyRef.current;
          const net = Math.max(0, stageGross - penalties);

          cashRef.current = Math.min(MAX_SIGNAL_CASH, Math.max(0, cashRef.current + stageGross));
          setCash(cashRef.current);

          if (penalties === 0) {
            streakRef.current += 1;
            setStreak(streakRef.current);
          }

          const nextRec: StageRecord = {
            label: STAGES[stageIdx].label,
            elapsed: curElapsed,
            base: BASE_STAGE_CASH,
            speedBonus,
            penalties,
            net,
          };
          recordsRef.current = [...recordsRef.current, nextRec];
          setRecords(recordsRef.current);

          showNotice(
            speedBonus > 0
              ? `鎖定 +$${stageGross}（含速成 +$${speedBonus}）`
              : `鎖定 +$${stageGross}`,
            'ok',
          );

          // Reset per-stage refs
          lockRef.current = 0;
          peakLockRef.current = 0;
          driftArmedRef.current = false;
          stageElapsedRef.current = 0;
          stagePenaltyRef.current = 0;
          nextTimeoutAtRef.current = TIMEOUT_START_SEC;
          setLockProgress(0);
          setStageElapsed(0);

          if (stageIdx + 1 >= STAGES.length) {
            doneRef.current = true;
            setView('summary');
          } else {
            setStageIdx((s) => s + 1);
            setFreq(Number((1.6 + Math.random() * 4.5).toFixed(1)));
            setPhase(Math.round(10 + Math.random() * 80));
          }
        }
      } else {
        lockRef.current = Math.max(0, lockRef.current - 1.8);
        setLockProgress(lockRef.current);
        // Drift penalty when player climbed >= 20% and slipped back to <= 5%
        if (driftArmedRef.current && peakLockRef.current >= 20 && lockRef.current <= 5) {
          driftArmedRef.current = false;
          peakLockRef.current = 0;
          soundFX.errorBeep();
          stagePenaltyRef.current += DRIFT_PENALTY;
          cashRef.current = Math.max(0, cashRef.current - DRIFT_PENALTY);
          setCash(cashRef.current);
          streakRef.current = 0;
          setStreak(0);
          showNotice(`脫鎖 -$${DRIFT_PENALTY} · 連擊中斷`, 'bad');
        }
      }
    }, 80);
    return () => window.clearInterval(t);
  }, [view, isAligned, stageIdx, difficulty, freezeTimers]);

  // Render oscilloscope waveform
  useEffect(() => {
    if (view !== 'playing') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let raf = 0;
    let t = 0;

    const draw = () => {
      t += 0.045;
      const w = canvas.width;
      const h = canvas.height;
      ctx.fillStyle = '#0e1110';
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = 'rgba(255,255,255,0.06)';
      ctx.lineWidth = 1;
      for (let x = 0; x <= w; x += 48) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      for (let y = 0; y <= h; y += 36) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }

      // Target crimson waveform
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.85)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let x = 0; x < w; x++) {
        const nx = x / w;
        const y =
          h / 2 +
          Math.sin(nx * target.freq * Math.PI * 2 + target.phase * 0.0628 + t) *
            (h * 0.36 * target.amp);
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      // Player amber/emerald waveform
      ctx.strokeStyle = isAligned ? '#7ab587' : '#c46838';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      for (let x = 0; x < w; x++) {
        const nx = x / w;
        const jitter = isAligned ? 0 : (Math.random() - 0.5) * 3;
        const y =
          h / 2 +
          Math.sin(nx * freq * Math.PI * 2 + phase * 0.0628 + t) *
            (h * 0.36 * target.amp) +
          jitter;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      raf = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [view, freq, phase, target, isAligned]);

  const handleConfirmSummary = () => {
    soundFX.uiClick();
    const score = Math.max(100, Math.round(1200 - totalElapsedRef.current * 10 + cashRef.current * 0.2));
    onComplete({
      score,
      earnedCash: cashRef.current,
      stages: recordsRef.current,
    });
  };

  if (view === 'summary') {
    const totalBase = records.reduce((s, r) => s + r.base, 0);
    const totalSpeed = records.reduce((s, r) => s + r.speedBonus, 0);
    const totalPenalty = records.reduce((s, r) => s + r.penalties, 0);

    return (
      <div className="fixed inset-0 z-30 flex justify-center overflow-y-auto overscroll-y-contain p-4 pt-24 pb-6 bg-black/62">
        <div className="my-auto w-full max-w-[680px] bg-[#111514]/97 border border-[rgba(148,140,122,0.34)] rounded-md p-6 sm:p-7">
          <div className="flex items-center justify-between gap-3 text-xs text-slate-400 mb-2">
            <span>小遊戲 01 · 結算明細</span>
            <span className="font-mono-num">總耗時 {totalElapsed.toFixed(1)}s</span>
          </div>
          <h3 className="font-display text-2xl font-black text-white mb-5">
            未來視電波調頻完成
          </h3>

          <div className="border-y border-[rgba(148,140,122,0.28)] divide-y divide-white/10 mb-5 text-xs font-mono-num">
            <div className="grid grid-cols-[1.5fr_0.7fr_0.7fr_0.7fr_0.7fr_0.8fr] gap-2 py-2 text-slate-400">
              <span>訊號階段</span>
              <span className="text-right">耗時</span>
              <span className="text-right">基礎</span>
              <span className="text-right">速成</span>
              <span className="text-right">扣款</span>
              <span className="text-right">小計</span>
            </div>
            {records.map((r, i) => (
              <div
                key={i}
                className="grid grid-cols-[1.5fr_0.7fr_0.7fr_0.7fr_0.7fr_0.8fr] gap-2 py-2.5 text-slate-200 items-center"
              >
                <span className="truncate font-sans text-xs">{r.label.replace(/^訊號 \d\/4：/, '')}</span>
                <span className="text-right text-slate-400">{r.elapsed.toFixed(1)}s</span>
                <span className="text-right">${r.base}</span>
                <span className="text-right text-emerald-400">+${r.speedBonus}</span>
                <span className="text-right text-red-400">
                  {r.penalties > 0 ? `-$${r.penalties}` : '$0'}
                </span>
                <span className="text-right font-bold text-white">${r.net}</span>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
            <div className="text-xs text-slate-400 font-mono-num space-y-1">
              <div>
                基礎 ${totalBase} · 速成 +${totalSpeed} · 扣款{' '}
                <span className={totalPenalty > 0 ? 'text-red-400' : ''}>
                  -${totalPenalty}
                </span>
              </div>
              <div>此筆金額將直接加入你的網購啟動資金。</div>
            </div>
            <div className="text-right font-mono-num">
              <div className="text-[11px] text-slate-400">本關實得（上限 $2,500）</div>
              <div className="text-3xl font-black text-amber-400">
                ${cash.toLocaleString()}
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              onClick={handleConfirmSummary}
              className="flex items-center gap-2 px-6 py-3 rounded-lg bg-[#c46838] hover:bg-[#d98952] text-[#191007] font-bold text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>{isArcade ? '返回試煉場' : '前往情報辨識'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-30 flex justify-center overflow-y-auto overscroll-y-contain p-4 pt-28 pb-6 bg-black/55">
      <div className="my-auto w-full max-w-[780px] bg-[#111514]/96 border border-red-500/40 rounded-md p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2.5">
            <Radio className="w-5 h-5 text-red-400 shrink-0" />
            <div>
              <div className="text-xs text-slate-400 font-medium">
                小遊戲 · 未來視電波調頻
                <span aria-hidden="true"> · </span>
                <span className="font-mono-num text-amber-300">
                  已賺 ${cash.toLocaleString()} / $2,500
                </span>
                {streak > 0 && (
                  <>
                    <span aria-hidden="true"> · </span>
                    <span className="font-mono-num text-emerald-400">穩定連鎖 ×{streak}</span>
                  </>
                )}
              </div>
              <h3 className="text-base font-bold text-white">{target.label}</h3>
            </div>
          </div>
          <div className="font-mono-num text-right">
            <div className="text-[11px] text-slate-400">波形同步率</div>
            <div
              className={`text-xl font-black ${
                isAligned ? 'text-emerald-400' : 'text-amber-400'
              }`}
            >
              {syncPct}%
            </div>
          </div>
        </div>

        <canvas
          ref={canvasRef}
          width={680}
          height={210}
          className="w-full h-[180px] sm:h-[210px] rounded-xl border border-[rgba(148,140,122,0.34)] mb-4"
        />

        {/* Sliders */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 mb-5">
          <div>
            <div className="flex justify-between text-xs mb-1.5">
              <span className="text-slate-300 font-medium">頻率（Hz）</span>
              <span className="font-mono-num text-amber-300">{freq.toFixed(1)}</span>
            </div>
            <input
              type="range"
              min={1.5}
              max={6.5}
              step={0.1}
              value={freq}
              onChange={(e) => setFreq(Number(e.target.value))}
              className="w-full accent-amber-500 cursor-pointer"
            />
          </div>
          <div>
            <div className="flex justify-between text-xs mb-1.5">
              <span className="text-slate-300 font-medium">相位（%）</span>
              <span className="font-mono-num text-amber-300">{phase}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={phase}
              onChange={(e) => setPhase(Number(e.target.value))}
              className="w-full accent-amber-500 cursor-pointer"
            />
          </div>
        </div>

        {/* Lock Progress */}
        <div className="mb-3">
          <div className="flex items-center justify-between gap-2 text-xs mb-1.5">
            <span className="flex items-center gap-1.5 text-slate-300 truncate">
              <Waves className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              {notice ? (
                <span className={notice.tone === 'ok' ? 'text-emerald-400 font-semibold' : 'text-red-400 font-semibold'}>
                  {notice.text}
                </span>
              ) : isAligned ? (
                '對齊成功！訊號鎖定中…'
              ) : (
                '拖動滑桿使黃線與紅波完全重疊'
              )}
            </span>
            <span className="font-mono-num text-emerald-300 shrink-0">{Math.round(lockProgress)}%</span>
          </div>
          <div className="h-3 bg-black/70 rounded-full overflow-hidden border border-[rgba(148,140,122,0.28)]">
            <div
              className="h-full bg-gradient-to-r from-amber-500 to-emerald-400 transition-[width] duration-75"
              style={{ width: `${lockProgress}%` }}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400 font-mono-num">
          <span>
            已完成階段 {stageIdx}/{STAGES.length}
            <span aria-hidden="true"> · </span>
            本段速成獎金 +${calcSpeedBonus(stageElapsed)}
          </span>
          <span className={isOvertime ? 'text-red-400 font-semibold' : ''}>
            {isOvertime ? `超時 ${stageElapsed.toFixed(1)}s（每 5 秒 -$50）` : `本段耗時 ${stageElapsed.toFixed(1)}s / 20s`}
          </span>
        </div>
      </div>
    </div>
  );
}
