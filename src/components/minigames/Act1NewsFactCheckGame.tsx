import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, Newspaper, XCircle } from 'lucide-react';
import { soundFX } from '../../game/audio';

interface NewsItem {
  source: string;
  headline: string;
  realThreat: boolean;
  reason: string;
}

const NEWS_DECK: NewsItem[] = [
  {
    source: '全球氣象中心',
    headline: '赤道太平洋海水表層溫度異常升高 4.8°C，五月出現百年罕見乾旱帶',
    realThreat: true,
    reason: '極端高溫與乾旱正在成形！',
  },
  {
    source: '社群熱搜',
    headline: '網紅宣稱「連喝三杯冰美式就能免疫 40 度高溫脫水」',
    realThreat: false,
    reason: '咖啡因反而加速脫水，純屬謠言。',
  },
  {
    source: '國際地質觀測網',
    headline: '沿海斷層出現高頻低幅震波群，科學家緊急召開閉門會議',
    realThreat: true,
    reason: '大型板塊地震前兆，必須警覺！',
  },
  {
    source: '電商限時推播',
    headline: '次世代電玩主機五月限時下殺 7 折，買就送虛擬造型！',
    realThreat: false,
    reason: '廣告資訊，末世無法當飯吃。',
  },
  {
    source: '海事衛星快訊',
    headline: '西北太平洋氣壓驟降 62 百帕，超大型積雨雲牆正在集結',
    realThreat: true,
    reason: '毀滅性暴雨與洪水即將襲擊城市！',
  },
  {
    source: '匿名論壇貼文',
    headline: '鄰居說把手機放進微波爐充電可以接收外星避難座標',
    realThreat: false,
    reason: '危險假消息，會把手機炸毀。',
  },
  {
    source: '能源安全通報',
    headline: '沿海核電廠冷卻管線發出異常警報，廠方已暫停對外簡報',
    realThreat: true,
    reason: '若遭海嘯衝擊將發生嚴重核外洩！',
  },
  {
    source: '娛樂頭條',
    headline: '知名男星宣布推出限量機甲公仔，粉絲連夜排隊搶購',
    realThreat: false,
    reason: '與災變無關的商業新聞。',
  },
  {
    source: '港務局內部函',
    headline: '沿岸多座驗潮站偵測到海水反常大幅退潮，露出兩百公尺海床',
    realThreat: true,
    reason: '超級海嘯來襲前的典型徵兆！',
  },
  {
    source: '健康養生頻道',
    headline: '專家建議停水時可以喝過期三週的牛奶補充蛋白質',
    realThreat: false,
    reason: '變質乳製品會引發中毒與腹瀉脫水。',
  },
  {
    source: '民防署簡訊',
    headline: '山腰舊型地下防空洞結構評級達標，緊急備用發電機待命中',
    realThreat: true,
    reason: '極具價值的避難基地情報！',
  },
  {
    source: '旅遊美食推薦',
    headline: '本週末限時冰啤酒買一送一，快揪好友去夜市乾杯',
    realThreat: false,
    reason: '酒精會加重脫水，不是生存物資。',
  },
];

const QUESTIONS_PER_ROUND = 5;
const BASE_CORRECT_CASH = 340;
const STREAK_BONUSES = [0, 120, 180, 230, 290]; // 5*340 + 820 = $2,520 exact max
const MAX_NEWS_CASH = 2520;
const WRONG_PENALTY = 150;

export interface NewsFactCheckResult {
  earnedCash: number;
  correct: number;
  wrong: number;
  maxStreak: number;
  score: number;
}

interface Act1NewsFactCheckGameProps {
  signalCash?: number;
  isArcade?: boolean;
  onComplete: (result: NewsFactCheckResult) => void;
}

function pickRandomDeck(pool: NewsItem[], count: number): NewsItem[] {
  const copy = [...pool];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, count);
}

export function Act1NewsFactCheckGame({
  signalCash = 0,
  isArcade = false,
  onComplete,
}: Act1NewsFactCheckGameProps) {
  const deck = useMemo(() => pickRandomDeck(NEWS_DECK, QUESTIONS_PER_ROUND), []);
  const [view, setView] = useState<'playing' | 'summary'>('playing');
  const [idx, setIdx] = useState(0);
  const [correct, setCorrect] = useState(0);
  const [wrong, setWrong] = useState(0);
  const [streak, setStreak] = useState(0);
  const [maxStreak, setMaxStreak] = useState(0);
  const [cash, setCash] = useState(0);
  const [baseEarned, setBaseEarned] = useState(0);
  const [streakEarned, setStreakEarned] = useState(0);
  const [penaltyLost, setPenaltyLost] = useState(0);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [locked, setLocked] = useState(false);

  const item = deck[idx];

  const handleJudge = (pickReal: boolean) => {
    if (locked || view !== 'playing') return;
    setLocked(true);
    const ok = pickReal === item.realThreat;

    if (ok) {
      soundFX.qteSuccess();
      const nextStreak = streak + 1;
      const bonus = STREAK_BONUSES[Math.min(STREAK_BONUSES.length - 1, nextStreak - 1)];
      const delta = BASE_CORRECT_CASH + bonus;
      setCorrect((c) => c + 1);
      setStreak(nextStreak);
      setMaxStreak((m) => Math.max(m, nextStreak));
      setBaseEarned((b) => b + BASE_CORRECT_CASH);
      setStreakEarned((s) => s + bonus);
      setCash((prev) => Math.min(MAX_NEWS_CASH, prev + delta));
      setFeedback({
        ok: true,
        text:
          bonus > 0
            ? `判讀正確 +$${delta}（含連對 ×${nextStreak} 加成 +$${bonus}）· ${item.reason}`
            : `判讀正確 +$${delta} · ${item.reason}`,
      });
    } else {
      soundFX.errorBeep();
      const deduct = Math.min(cash, WRONG_PENALTY);
      setWrong((w) => w + 1);
      setStreak(0);
      setPenaltyLost((p) => p + deduct);
      setCash((prev) => Math.max(0, prev - WRONG_PENALTY));
      setFeedback({
        ok: false,
        text:
          deduct > 0
            ? `判讀失誤 -$${deduct} · 連對中斷 · ${item.reason}`
            : `判讀失誤 · 連對中斷 · ${item.reason}`,
      });
    }

    window.setTimeout(() => {
      setFeedback(null);
      setLocked(false);
      if (idx + 1 >= deck.length) {
        setView('summary');
      } else {
        setIdx((i) => i + 1);
      }
    }, 900);
  };

  useEffect(() => {
    if (view !== 'playing') return;
    const onKey = (e: KeyboardEvent) => {
      if (locked) return;
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        e.preventDefault();
        handleJudge(false);
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        e.preventDefault();
        handleJudge(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const handleConfirmSummary = () => {
    soundFX.uiClick();
    onComplete({
      earnedCash: cash,
      correct,
      wrong,
      maxStreak,
      score: Math.max(100, correct * 180 + maxStreak * 80 - wrong * 60),
    });
  };

  if (view === 'summary') {
    const combinedBudget = Math.min(5020, signalCash + cash);

    return (
      <div className="fixed inset-0 z-30 flex justify-center overflow-y-auto overscroll-y-contain p-4 pt-24 pb-6 bg-black/62">
        <div className="my-auto w-full max-w-[660px] bg-[#111514]/97 border border-[rgba(148,140,122,0.34)] rounded-md p-6 sm:p-7">
          <div className="flex items-center justify-between gap-3 text-xs text-slate-400 mb-2">
            <span>小遊戲 02 · 結算明細</span>
            <span className="font-mono-num">
              答對 {correct}/{deck.length}
              <span aria-hidden="true"> · </span>
              最高連對 ×{maxStreak}
            </span>
          </div>
          <h3 className="font-display text-2xl font-black text-white mb-5">
            災變情報辨識完成
          </h3>

          <div className="border-y border-[rgba(148,140,122,0.28)] divide-y divide-white/10 text-sm font-mono-num mb-5">
            <div className="flex items-center justify-between py-2.5 text-slate-300">
              <span className="font-sans">答對基礎獎金（{correct} 題 × $340）</span>
              <span className="text-white">+${baseEarned.toLocaleString()}</span>
            </div>
            <div className="flex items-center justify-between py-2.5 text-slate-300">
              <span className="font-sans">連對累進加成（最高 ×{maxStreak}）</span>
              <span className="text-emerald-400">+${streakEarned.toLocaleString()}</span>
            </div>
            <div className="flex items-center justify-between py-2.5 text-slate-300">
              <span className="font-sans">答錯扣款（{wrong} 題）</span>
              <span className={penaltyLost > 0 ? 'text-red-400' : 'text-slate-500'}>
                -${penaltyLost.toLocaleString()}
              </span>
            </div>
            <div className="flex items-center justify-between py-3 font-bold">
              <span className="font-sans text-slate-200">本關實得（上限 $2,520）</span>
              <span className="text-xl text-amber-400">${cash.toLocaleString()}</span>
            </div>
          </div>

          {!isArcade && (
            <div className="p-4 rounded-xl bg-white/5 border border-[rgba(148,140,122,0.28)] mb-6 flex flex-wrap items-center justify-between gap-4 font-mono-num">
              <div className="text-xs text-slate-300 space-y-1">
                <div>
                  調頻實得 <strong className="text-white">${signalCash.toLocaleString()}</strong>
                  <span aria-hidden="true" className="mx-1.5 text-slate-500">+</span>
                  情報實得 <strong className="text-white">${cash.toLocaleString()}</strong>
                </div>
                <div className="text-slate-400 font-sans">
                  兩關合計即為下一關「網購手速大作戰」的可用總資金。
                </div>
              </div>
              <div className="text-right">
                <div className="text-[11px] text-slate-400 font-sans">網購可用總資金</div>
                <div className="text-3xl font-black text-emerald-400">
                  ${combinedBudget.toLocaleString()}
                </div>
              </div>
            </div>
          )}

          <div className="flex justify-end">
            <button
              onClick={handleConfirmSummary}
              className="flex items-center gap-2 px-6 py-3 rounded-lg bg-[#c46838] hover:bg-[#d98952] text-[#191007] font-bold text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>{isArcade ? '返回試煉場' : '進入網購搶購'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-30 flex justify-center overflow-y-auto overscroll-y-contain p-4 pt-24 pb-6 bg-black/55">
      <div className="my-auto w-full max-w-[680px] bg-[#111514]/96 border border-amber-500/40 rounded-md p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2">
            <Newspaper className="w-5 h-5 text-amber-400 shrink-0" />
            <div>
              <div className="text-xs text-slate-400 font-medium">
                小遊戲 · 災變情報辨識戰
                <span aria-hidden="true"> · </span>
                <span className="font-mono-num">
                  第 {idx + 1}/{deck.length} 則快訊
                </span>
              </div>
              <div className="text-sm font-bold text-white">
                答對 +$340（連對再加碼）· 答錯 -$150
              </div>
            </div>
          </div>
          <div className="text-right font-mono-num text-xs">
            <div className="text-amber-400 font-bold text-base">
              ${cash.toLocaleString()} <span className="text-[11px] text-slate-400 font-normal">/ $2,520</span>
            </div>
            <div className="text-slate-400">連對 ×{streak}</div>
          </div>
        </div>

        {/* News Card */}
        <div className="p-6 rounded-xl bg-black/55 border border-[rgba(148,140,122,0.34)] min-h-[168px] flex flex-col justify-between mb-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400 font-medium mb-2">
            <span>來源：{item.source}</span>
            <span className="text-amber-300 font-semibold">是否為末世來臨前的自然預兆？</span>
          </div>
          <p className="text-lg sm:text-xl font-bold text-white leading-relaxed">
            「{item.headline}」
          </p>
          <div className="mt-4 min-h-5 text-xs">
            {feedback && (
              <span className={feedback.ok ? 'text-emerald-400 font-semibold' : 'text-red-400 font-semibold'}>
                {feedback.text}
              </span>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <button
            onClick={() => handleJudge(false)}
            disabled={locked}
            className="flex items-center justify-center gap-2 py-3.5 rounded-xl bg-zinc-800 hover:bg-red-900/50 border border-[rgba(148,140,122,0.34)] hover:border-red-400/50 text-white font-bold text-sm transition-colors cursor-pointer"
          >
            <XCircle className="w-5 h-5 text-red-400" />
            <span>不是自然預兆 (←)</span>
          </button>
          <button
            onClick={() => handleJudge(true)}
            disabled={locked}
            className="flex items-center justify-center gap-2 py-3.5 rounded-xl bg-emerald-700/30 hover:bg-emerald-600/45 border border-emerald-500/45 text-emerald-100 font-bold text-sm transition-colors cursor-pointer"
          >
            <CheckCircle2 className="w-5 h-5 text-emerald-300" />
            <span>是自然預兆 (→)</span>
          </button>
        </div>
      </div>
    </div>
  );
}
