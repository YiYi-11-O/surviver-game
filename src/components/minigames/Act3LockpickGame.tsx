import { useEffect, useMemo, useState } from 'react';
import { KeyRound, Lock, Unlock } from 'lucide-react';
import { soundFX } from '../../game/audio';
import type { DifficultyMode } from '../../game/types';

function generateSecretCode(): string {
  const digits = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];
  let out = '';
  for (let i = 0; i < 4; i++) {
    const idx = Math.floor(Math.random() * digits.length);
    out += digits[idx];
    digits.splice(idx, 1);
  }
  return out;
}

interface GuessRecord {
  guess: string;
  exact: number; // A
  misplaced: number; // B
}

interface Act3LockpickGameProps {
  difficulty: DifficultyMode;
  onComplete: (result: { success: boolean; score: number }) => void;
}

export function Act3LockpickGame({ difficulty, onComplete }: Act3LockpickGameProps) {
  const [stage, setStage] = useState<'dial' | 'keypad'>('dial');
  // Stage 1: rotating tension dial
  const [angle, setAngle] = useState(0);
  const [targetAngle, setTargetAngle] = useState(110);
  const [pins, setPins] = useState(0);
  const [dialFails, setDialFails] = useState(0);

  // Stage 2: 4-digit Bulls & Cows keypad
  const secret = useMemo(() => generateSecretCode(), []);
  const [input, setInput] = useState('');
  const [history, setHistory] = useState<GuessRecord[]>([]);
  const maxAttempts = difficulty === 'hardcore' ? 6 : 8;
  const [message, setMessage] = useState('按下空白鍵或點擊按鈕，當指針落在金色區間時卡住鎖芯（需 3 次）');

  // Rotating needle
  useEffect(() => {
    if (stage !== 'dial') return;
    const speed = difficulty === 'hardcore' ? 3.9 : 2.9;
    const id = window.setInterval(() => {
      setAngle((a) => (a + speed) % 360);
    }, 16);
    return () => window.clearInterval(id);
  }, [stage, difficulty]);

  const handlePickPin = () => {
    if (stage !== 'dial') return;
    const diff = Math.min(Math.abs(angle - targetAngle), 360 - Math.abs(angle - targetAngle));
    const windowDeg = difficulty === 'hardcore' ? 22 : 28;
    if (diff <= windowDeg) {
      soundFX.qteSuccess();
      const nextPins = pins + 1;
      setPins(nextPins);
      if (nextPins >= 3) {
        setStage('keypad');
        setMessage('機械鎖芯已彈開！現在破解 4 位不重複密碼（A=位置正確, B=數字對但位置錯）');
      } else {
        setTargetAngle(Math.floor(40 + Math.random() * 280));
        setMessage(`鎖芯卡入第 ${nextPins} / 3 根！繼續對準金色區間！`);
      }
    } else {
      soundFX.errorBeep();
      setDialFails((f) => f + 1);
      setMessage('差一點！指針偏掉了，深呼吸再試一次。');
    }
  };

  useEffect(() => {
    if (stage !== 'dial') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        handlePickPin();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const handleSubmitGuess = () => {
    if (input.length !== 4) {
      soundFX.errorBeep();
      setMessage('請輸入 4 個不重複數字！');
      return;
    }
    let exact = 0;
    let misplaced = 0;
    for (let i = 0; i < 4; i++) {
      if (input[i] === secret[i]) exact++;
      else if (secret.includes(input[i])) misplaced++;
    }
    const nextHist = [{ guess: input, exact, misplaced }, ...history];
    setHistory(nextHist);
    setInput('');

    if (exact === 4) {
      soundFX.systemDing();
      const score = Math.max(300, 1500 - nextHist.length * 100 - dialFails * 80);
      onComplete({ success: true, score });
      return;
    }

    if (nextHist.length >= maxAttempts) {
      soundFX.badEndingTone();
      setMessage(`保險箱啟動防盜鎖死！正確密碼為 ${secret}（仍可繼續逃生）`);
      window.setTimeout(() => onComplete({ success: false, score: 150 }), 1400);
      return;
    }

    soundFX.uiClick();
    setMessage(`${input} → ${exact}A ${misplaced}B（剩 ${maxAttempts - nextHist.length} 次機會）`);
  };

  const addDigit = (d: string) => {
    if (input.length >= 4 || input.includes(d)) return;
    soundFX.uiClick();
    setInput((v) => v + d);
  };

  return (
    <div className="fixed inset-0 z-30 flex justify-center overflow-y-auto overscroll-y-contain p-4 pt-28 pb-6 bg-black/55">
      <div className="my-auto w-full max-w-[740px] bg-[#111514]/96 border border-amber-500/40 rounded-md p-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            {stage === 'dial' ? (
              <Lock className="w-5 h-5 text-amber-400" />
            ) : (
              <Unlock className="w-5 h-5 text-emerald-400" />
            )}
            <div>
              <div className="text-xs text-amber-400 font-semibold">
                小遊戲 · 藥局保險箱撬鎖與解密
              </div>
              <h3 className="text-base font-bold text-white">
                {stage === 'dial'
                  ? `第一階段：機械轉盤撬鎖（${pins}/3）`
                  : `第二階段：4 碼邏輯破解（${history.length}/${maxAttempts}）`}
              </h3>
            </div>
          </div>
          <button
            onClick={() => onComplete({ success: false, score: 100 })}
            className="text-xs text-slate-400 hover:text-white cursor-pointer"
          >
            放棄保險箱 →
          </button>
        </div>

        <p className="text-xs text-slate-300 mb-4">{message}</p>

        {stage === 'dial' ? (
          <div className="flex flex-col items-center py-4 gap-6">
            <div className="relative w-52 h-52 rounded-full border-4 border-[rgba(148,140,122,0.38)] bg-black/70 flex items-center justify-center">
              {/* Target sweet spot arc indicator */}
              <div
                className="absolute inset-2 rounded-full pointer-events-none"
                style={{
                  background: `conic-gradient(from ${
                    (targetAngle - 24 + 360) % 360
                  }deg, rgba(245,158,11,0.55) 0deg, rgba(245,158,11,0.55) 48deg, transparent 48deg)`,
                  mask: 'radial-gradient(transparent 58%, black 60%)',
                  WebkitMask: 'radial-gradient(transparent 58%, black 60%)',
                }}
              />
              {/* Rotating needle */}
              <div
                className="absolute w-1 h-24 origin-bottom bg-emerald-400 rounded-full"
                style={{
                  bottom: '50%',
                  transform: `rotate(${angle}deg)`,
                }}
              />
              <div className="w-8 h-8 rounded-full bg-zinc-800 border-2 border-amber-400 z-10 flex items-center justify-center">
                <KeyRound className="w-4 h-4 text-amber-400" />
              </div>
            </div>

            <button
              onClick={handlePickPin}
              className="px-8 py-3 rounded-lg bg-[#c46838] hover:bg-[#d98952] text-[#191007] font-bold text-sm cursor-pointer"
            >
              卡住鎖芯！（Space / 點擊）
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div>
              {/* Display */}
              <div className="h-14 mb-3 rounded-xl bg-black/70 border border-[rgba(148,140,122,0.34)] flex items-center justify-center gap-3 font-mono-num text-2xl font-bold tracking-[0.4em] text-amber-300">
                {[0, 1, 2, 3].map((i) => (
                  <span key={i}>{input[i] ?? '·'}</span>
                ))}
              </div>
              {/* Keypad */}
              <div className="grid grid-cols-3 gap-2">
                {['1', '2', '3', '4', '5', '6', '7', '8', '9', '清除', '0', '確認'].map(
                  (btn) => (
                    <button
                      key={btn}
                      onClick={() => {
                        if (btn === '清除') setInput('');
                        else if (btn === '確認') handleSubmitGuess();
                        else addDigit(btn);
                      }}
                      className={`py-3 rounded-lg font-bold text-sm transition-colors cursor-pointer ${
                        btn === '確認'
                          ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                          : btn === '清除'
                            ? 'bg-red-900/50 hover:bg-red-800/60 text-red-200'
                            : 'bg-white/10 hover:bg-white/20 text-white font-mono-num'
                      }`}
                    >
                      {btn}
                    </button>
                  ),
                )}
              </div>
              <p className="text-[11px] text-slate-400 mt-2">
                提示：成功開啟可獲得抗輻射血清、+25 護盾與潤滑油！
              </p>
            </div>

            <div className="bg-black/40 border border-[rgba(148,140,122,0.28)] rounded-xl p-3 max-h-[260px] overflow-y-auto">
              <div className="text-xs font-semibold text-slate-400 mb-2">嘗試紀錄</div>
              {history.length === 0 ? (
                <p className="text-xs text-slate-500 py-8 text-center">
                  輸入任意 4 個不重複數字開始推敲
                </p>
              ) : (
                <div className="space-y-1.5">
                  {history.map((h, i) => (
                    <div
                      key={i}
                      className="flex items-center justify-between px-3 py-1.5 rounded bg-white/5 text-xs font-mono-num"
                    >
                      <span className="text-white font-bold tracking-widest">{h.guess}</span>
                      <span>
                        <span className="text-emerald-400 font-bold">{h.exact}A</span>
                        <span className="text-slate-500 mx-1">/</span>
                        <span className="text-amber-400 font-bold">{h.misplaced}B</span>
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
