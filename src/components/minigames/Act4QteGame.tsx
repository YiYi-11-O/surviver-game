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
import {
  CombatArenaCanvas,
  type ArenaEnemyPose,
  type ArenaPlayerPose,
  type ArenaPopup,
  type FighterKind,
} from './CombatArenaCanvas';

interface Act4QteGameProps {
  difficulty: DifficultyMode;
  exhaustedDebuff: boolean;
  oneHitWin: boolean;
  freezeTimers: boolean;
  playerName?: string;
  onMonochromeChange: (on: boolean) => void;
  onMistake: (damage: number) => void;
  onComplete: (mistakes: number) => void;
}

function getEnemyKind(name: string): FighterKind {
  if (name.includes('瘦子') || name.includes('刀手')) return 'knife';
  if (name.includes('胖子')) return 'brute';
  return 'boss';
}

function getCounterPlayerPose(step: QteStep): ArenaPlayerPose {
  if (step.key === 'ArrowLeft') return 'dodge';
  if (step.key === 'Space') return 'sweep';
  if (step.key === 'ArrowRight') return 'parry';
  if (step.key === 'ArrowUp') return 'flying_kick';
  if (step.key === 'ArrowDown') return 'duck';
  return 'attack1';
}

export function Act4QteGame({
  difficulty,
  exhaustedDebuff,
  oneHitWin,
  freezeTimers,
  playerName = '林默',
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
  const [stage, setStage] = useState<'preview' | 'countdown' | 'play' | 'done'>('preview');
  const [countdownVal, setCountdownVal] = useState<number | 'go'>(3);
  const [previewIdx, setPreviewIdx] = useState(0);
  const [stepIdx, setStepIdx] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [flash, setFlash] = useState<'hit' | 'miss' | null>(null);
  const [enemyPose, setEnemyPose] = useState<ArenaEnemyPose>('windup');
  const [playerPose, setPlayerPose] = useState<ArenaPlayerPose>('idle');
  const [popup, setPopup] = useState<ArenaPopup | null>(null);
  const baseTime = exhaustedDebuff ? 3.4 : difficulty === 'hardcore' ? 3.5 : 4.8;
  const stepMaxTime = stepIdx === 0 ? baseTime + 1.2 : baseTime;
  const [stepTimer, setStepTimer] = useState(baseTime + 1.2);
  const mistakesRef = useRef(0);
  const doneRef = useRef(false);
  const inputLockRef = useRef(false);
  const handleInputRef = useRef<(code: string) => void>(() => {});
  const popupIdRef = useRef(1);

  // Sync monochrome foresight filter with backdrop
  useEffect(() => {
    onMonochromeChange(stage === 'preview');
    return () => onMonochromeChange(false);
  }, [stage, onMonochromeChange]);

  // Phase A: Foresight monochrome preview sequence with choreographed ghost strikes
  useEffect(() => {
    if (stage !== 'preview') return;
    const timeouts: number[] = [];
    const queue = (fn: () => void, ms: number) => {
      timeouts.push(window.setTimeout(fn, ms));
    };

    soundFX.foresightFlash();
    setEnemyPose('windup');
    setPlayerPose('idle');
    queue(() => {
      setEnemyPose('strike');
      setPlayerPose(getCounterPlayerPose(sequence[0]));
    }, 380);

    const interval = window.setInterval(() => {
      setPreviewIdx((prev) => {
        if (prev + 1 >= sequence.length) {
          window.clearInterval(interval);
          queue(() => {
            setEnemyPose('idle');
            setPlayerPose('idle');
            setCountdownVal(3);
            setStage('countdown');
          }, 720);
          return prev;
        }
        soundFX.uiClick();
        const nextIdx = prev + 1;
        setEnemyPose('windup');
        setPlayerPose('idle');
        queue(() => {
          setEnemyPose('strike');
          setPlayerPose(getCounterPlayerPose(sequence[nextIdx]));
        }, 360);
        return nextIdx;
      });
    }, 1080);
    return () => {
      timeouts.forEach((id) => window.clearTimeout(id));
      window.clearInterval(interval);
    };
  }, [stage, sequence]);

  // Phase A.5: 3-2-1-GO Battle Countdown before the first attack!
  useEffect(() => {
    if (stage !== 'countdown') return;
    soundFX.uiClick();
    setEnemyPose('idle');
    setPlayerPose('idle');
    const t2 = window.setTimeout(() => {
      setCountdownVal(2);
      soundFX.uiClick();
    }, 900);
    const t1 = window.setTimeout(() => {
      setCountdownVal(1);
      soundFX.uiClick();
    }, 1800);
    const tGo = window.setTimeout(() => {
      setCountdownVal('go');
      soundFX.doorSlam();
    }, 2700);
    const tStart = window.setTimeout(() => {
      setStage('play');
    }, 3300);
    return () => {
      window.clearTimeout(t2);
      window.clearTimeout(t1);
      window.clearTimeout(tGo);
      window.clearTimeout(tStart);
    };
  }, [stage]);

  // Phase B: Active timer per step (extra grace time on first move!)
  useEffect(() => {
    if (stage !== 'play') return;
    inputLockRef.current = false;
    setEnemyPose('windup');
    setPlayerPose('idle');
    const maxDur = stepIdx === 0 ? baseTime + 1.2 : baseTime;
    setStepTimer(maxDur);
    if (freezeTimers) return;
    let remaining = maxDur;
    let triggered = false;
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
    if (stage !== 'play' || doneRef.current || inputLockRef.current) return;
    inputLockRef.current = true;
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
      setPlayerPose(getCounterPlayerPose(expected));
      setEnemyPose(expected.key === 'ArrowRight' ? 'parried' : expected.key === 'Space' || expected.key === 'ArrowUp' ? 'down' : 'recover');
      setPopup({ id: popupIdRef.current++, text: `${expected.action}成功！`, color: '#ffd86b', target: 'center' });
    } else {
      soundFX.qteMiss();
      setFlash('miss');
      setEnemyPose('strike');
      setPlayerPose('hit');
      setPopup({ id: popupIdRef.current++, text: code === 'TIMEOUT' ? '來不及！' : '破綻！', color: '#ff695e', target: 'player' });
      nextMistakes = mistakesRef.current + 1;
      mistakesRef.current = nextMistakes;
      setMistakes(nextMistakes);
      onMistake(difficulty === 'hardcore' ? 28 : 22);
    }

    window.setTimeout(() => setFlash(null), 260);

    if (nextMistakes >= MAX_MISTAKES) {
      doneRef.current = true;
      window.setTimeout(() => {
        setStage('done');
        onComplete(nextMistakes);
      }, 480);
      return;
    }

    if (stepIdx + 1 >= sequence.length) {
      doneRef.current = true;
      window.setTimeout(() => {
        setStage('done');
        onComplete(nextMistakes);
      }, 480);
    } else {
      window.setTimeout(() => setStepIdx((s) => s + 1), 420);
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
  const timerPct = Math.max(0, Math.min(100, (stepTimer / stepMaxTime) * 100));
  const arenaWindup =
    stage === 'preview' ? 0.85 : stage === 'countdown' ? 0 : Math.max(0, Math.min(1, 1 - timerPct / 100));

  return (
    <div className="fixed inset-0 z-30 flex justify-center overflow-y-auto overscroll-y-contain p-4 pt-20 pb-8">
      <div
        className={`mt-auto sm:my-auto w-full max-w-[760px] rounded-md border p-5 transition-colors ${
          stage === 'preview'
            ? 'bg-black/90 border-white/45 text-white'
            : flash === 'hit'
              ? 'bg-[#17281e]/94 border-[#659971] text-white'
              : flash === 'miss'
                ? 'bg-[#2a1414]/94 border-[#c93c3c] text-white'
                : 'bg-[#111514]/94 border-[rgba(204,118,68,0.48)] text-white'
        }`}
      >
        <div className="flex items-center justify-between gap-4 mb-3">
          <div className="flex items-center gap-2">
            <Eye className={`w-4 h-4 ${stage === 'preview' ? 'text-white' : 'text-[#d98952]'}`} />
            <span className="text-xs font-semibold tracking-wide">
              {stage === 'preview'
                ? '未來視預演中（觀察敵人出招與反制動作！）'
                : stage === 'countdown'
                  ? '準備開戰……'
                  : '實戰 QTE 連擊'}
            </span>
          </div>
          <div className="flex items-center gap-3 text-xs font-mono-num">
            {stage === 'play' && (
              <span className={mistakes >= MAX_MISTAKES - 1 ? 'text-red-400 font-bold' : 'text-red-300'}>
                失誤 {mistakes}/{MAX_MISTAKES}
              </span>
            )}
            <span className="text-[#cfc9bc]">
              第 {Math.min(sequence.length, (stage === 'preview' ? previewIdx : stepIdx) + 1)} /{' '}
              {sequence.length} 招
            </span>
          </div>
        </div>

        {/* Live Animated Enemy & Counter Arena with Countdown */}
        <div className="relative mb-3.5">
          <CombatArenaCanvas
            height={212}
            state={{
              enemyKind: getEnemyKind(currentStep.enemyName),
              enemyName: currentStep.enemyName,
              enemyPose,
              enemyMoveName: currentStep.enemyAction,
              windupProgress: arenaWindup,
              playerPose,
              playerName: playerName.trim() || '林默',
              monochrome: stage === 'preview',
              flash: flash === 'hit' ? 'parry' : flash === 'miss' ? 'miss' : 'none',
              popup,
            }}
          />
          {stage === 'countdown' && (
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center rounded-md bg-black/42">
              <div className="text-xs font-semibold tracking-[0.26em] text-[#d6cbb8] mb-1">
                準備反擊
              </div>
              <div
                key={String(countdownVal)}
                className={`font-display font-black leading-none drop-shadow-[0_6px_24px_rgba(0,0,0,0.95)] ${
                  countdownVal === 'go'
                    ? 'text-5xl text-[#d98952] tracking-[0.18em]'
                    : 'text-7xl text-[#f0eadf] tabular-nums'
                }`}
              >
                {countdownVal === 'go' ? '開始！' : countdownVal}
              </div>
            </div>
          )}
        </div>

        {/* Visual Sequence Strip */}
        <div className="flex flex-wrap items-center justify-center gap-2 mb-3.5">
          {sequence.map((s, idx) => {
            const active =
              stage === 'preview' ? idx === previewIdx : stage === 'play' && idx === stepIdx;
            const past = stage === 'play' && idx < stepIdx;
            return (
              <div
                key={s.id}
                className={`px-3 py-1.5 rounded-sm border text-center min-w-[76px] transition-all ${
                  active
                    ? stage === 'preview'
                      ? 'bg-white text-black border-white scale-105'
                      : 'bg-[#c46838]/30 border-[#d98952] text-[#f0eadf] scale-105'
                    : past
                      ? 'bg-[#253b2b]/65 border-[#659971]/45 text-[#94c09d]'
                      : 'bg-white/5 border-[rgba(148,140,122,0.28)] text-[#9aa09a]'
                }`}
              >
                <div className="font-mono-num text-sm font-bold">
                  {(stage === 'play' || stage === 'countdown') && !past && !active ? '？' : s.keyLabel}
                </div>
                <div className="text-[11px]">{s.action}</div>
              </div>
            );
          })}
        </div>

        <div className="text-center mb-3">
          <div className="text-xs text-[#cfc9bc] mb-1">
            {currentStep.enemyName}：{currentStep.enemyAction}
          </div>
          <div className="font-display text-xl font-black tracking-wide">
            {stage === 'preview'
              ? `預知指令：${currentStep.keyLabel} ${currentStep.action}`
              : stage === 'countdown'
                ? '雙手就位，準備迎戰！'
                : `現在執行：${currentStep.action}！`}
          </div>
        </div>

        {stage === 'play' && (
          <>
            <div className="h-2 w-full bg-black/60 rounded-sm overflow-hidden border border-[rgba(148,140,122,0.28)] mb-4">
              <div
                className={`h-full transition-[width] duration-100 ${
                  timerPct < 35 ? 'bg-[#c93c3c]' : 'bg-[#d98952]'
                }`}
                style={{ width: `${timerPct}%` }}
              />
            </div>

            {exhaustedDebuff && (
              <p className="text-center text-xs text-[#dfb074] mb-3">
                第三幕無視倖存者導致神經緊繃，反應時間縮短！
              </p>
            )}

            {/* Touch / Click Fallback Controls */}
            <div className="grid grid-cols-5 gap-2">
              <button
                onClick={() => handleInput('ArrowLeft')}
                className="flex flex-col items-center justify-center py-2.5 rounded-sm bg-white/8 hover:bg-[#c46838]/30 border border-[rgba(148,140,122,0.34)] cursor-pointer"
              >
                <ArrowLeft className="w-5 h-5" />
                <span className="text-[11px] mt-1">閃避</span>
              </button>
              <button
                onClick={() => handleInput('ArrowUp')}
                className="flex flex-col items-center justify-center py-2.5 rounded-sm bg-white/8 hover:bg-[#c46838]/30 border border-[rgba(148,140,122,0.34)] cursor-pointer"
              >
                <ArrowUp className="w-5 h-5" />
                <span className="text-[11px] mt-1">飛踢</span>
              </button>
              <button
                onClick={() => handleInput('Space')}
                className="flex flex-col items-center justify-center py-2.5 rounded-sm bg-white/8 hover:bg-[#c46838]/30 border border-[rgba(148,140,122,0.34)] cursor-pointer"
              >
                <Zap className="w-5 h-5" />
                <span className="text-[11px] mt-1">Space</span>
              </button>
              <button
                onClick={() => handleInput('ArrowDown')}
                className="flex flex-col items-center justify-center py-2.5 rounded-sm bg-white/8 hover:bg-[#c46838]/30 border border-[rgba(148,140,122,0.34)] cursor-pointer"
              >
                <ArrowDown className="w-5 h-5" />
                <span className="text-[11px] mt-1">卸力</span>
              </button>
              <button
                onClick={() => handleInput('ArrowRight')}
                className="flex flex-col items-center justify-center py-2.5 rounded-sm bg-white/8 hover:bg-[#c46838]/30 border border-[rgba(148,140,122,0.34)] cursor-pointer"
              >
                <ArrowRight className="w-5 h-5" />
                <span className="text-[11px] mt-1">格擋</span>
              </button>
            </div>
          </>
        )}

        {(stage === 'preview' || stage === 'countdown') && (
          <div className="flex items-center justify-center gap-2 text-xs text-[#cfc9bc]">
            <Shield className="w-3.5 h-3.5" />
            <span>
              {stage === 'preview'
                ? '濾鏡解除後倒數 3 秒，再憑記憶按下方向鍵或 Space'
                : '第一招給予額外緩衝時間，看準敵人動作出手'}
            </span>
            <Sword className="w-3.5 h-3.5" />
          </div>
        )}
      </div>
    </div>
  );
}
