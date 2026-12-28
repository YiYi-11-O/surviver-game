import { useState } from 'react';
import { Check, KeyRound, Lock, RotateCcw, Unlock, X } from 'lucide-react';
import {
  ACT_META,
  DEFAULT_AUTHOR_PARAMS,
  DEFAULT_KEY_BINDINGS,
  DEFAULT_PASSWORD_HASH,
  ENDINGS,
  KEY_BINDING_LABELS,
  WEATHER_LABELS,
} from '../game/data';
import { sha256Hex, swapKeyBinding } from '../game/storage';
import type {
  ActId,
  AuthorParams,
  DifficultyMode,
  EndingId,
  KeyBindings,
  WeatherType,
} from '../game/types';

interface GalleryModalProps {
  unlockedEndings: EndingId[];
  onClose: () => void;
  onJumpToAct: (act: ActId) => void;
}

export function GalleryModal({ unlockedEndings, onClose, onJumpToAct }: GalleryModalProps) {
  const endingList = Object.values(ENDINGS);
  const acts: ActId[] = [1, 2, 3, 4, 5, 6];

  return (
    <div className="fixed inset-0 z-50 flex justify-center overflow-y-auto overscroll-y-contain bg-black/75 p-4 py-6">
      <div className="my-auto w-full max-w-3xl bg-[#10141d] border border-white/15 rounded-xl p-6">
        <div className="flex items-center justify-between mb-5">
          <div>
            <h2 className="font-display text-xl font-bold text-white">章節選擇與結局圖鑑</h2>
            <p className="text-xs text-slate-400 mt-1">
              已解鎖 {unlockedEndings.length} / {endingList.length} 種結局
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white hover:bg-white/10 rounded-lg cursor-pointer"
            aria-label="關閉"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <h3 className="text-sm font-semibold text-amber-400 mb-3">直接跳轉幕次</h3>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 mb-6">
          {acts.map((actId) => {
            const meta = ACT_META[actId];
            return (
              <button
                key={actId}
                onClick={() => {
                  onJumpToAct(actId);
                  onClose();
                }}
                className="text-left p-3 rounded-lg bg-white/5 border border-white/10 hover:border-amber-400/50 hover:bg-amber-500/10 transition-colors cursor-pointer"
              >
                <div className="text-xs text-amber-400 font-semibold">{meta.number}</div>
                <div className="text-sm font-bold text-white truncate">{meta.title}</div>
                <div className="text-[11px] font-mono-num text-slate-400 mt-0.5">
                  {meta.timeRange}
                </div>
              </button>
            );
          })}
        </div>

        <h3 className="text-sm font-semibold text-amber-400 mb-3">結局收集</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {endingList.map((e) => {
            const unlocked = unlockedEndings.includes(e.id);
            return (
              <div
                key={e.id}
                className={`p-4 rounded-lg border ${
                  unlocked
                    ? e.tone === 'absurd'
                      ? 'border-red-500/45 bg-red-950/25'
                      : 'border-white/15 bg-white/5'
                    : 'border-white/8 bg-black/30 opacity-75'
                }`}
              >
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className={unlocked ? 'text-amber-400 font-semibold' : 'text-slate-500'}>
                    {e.code}
                  </span>
                  {unlocked ? (
                    <Unlock className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Lock className="w-3.5 h-3.5 text-slate-500" />
                  )}
                </div>
                <div className="text-sm font-bold text-white mb-1">
                  {unlocked ? e.title : '尚未解鎖'}
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">
                  {unlocked ? e.epitaph : `提示：${e.hint}`}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

interface SettingsModalProps {
  playerName: string;
  difficulty: DifficultyMode;
  bgmVolume: number;
  keyBindings: KeyBindings;
  onChangePlayerName: (name: string) => void;
  onChangeDifficulty: (d: DifficultyMode) => void;
  onChangeBgmVolume: (v: number) => void;
  onChangeKeys: (keys: KeyBindings) => void;
  onResetSave: () => void;
  onClose: () => void;
}

export function SettingsModal({
  playerName,
  difficulty,
  bgmVolume,
  keyBindings,
  onChangePlayerName,
  onChangeDifficulty,
  onChangeBgmVolume,
  onChangeKeys,
  onResetSave,
  onClose,
}: SettingsModalProps) {
  const [listening, setListening] = useState<keyof KeyBindings | null>(null);

  const handleKeyCapture = (action: keyof KeyBindings, code: string) => {
    onChangeKeys(swapKeyBinding(keyBindings, action, code));
    setListening(null);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-center overflow-y-auto overscroll-y-contain bg-black/75 p-4 py-6"
      onKeyDown={(e) => {
        if (!listening) return;
        e.preventDefault();
        e.stopPropagation();
        if (e.code === 'Escape') {
          setListening(null);
          return;
        }
        handleKeyCapture(listening, e.code);
      }}
      tabIndex={-1}
    >
      <div className="my-auto w-full max-w-3xl bg-[#10141d] border border-white/15 rounded-xl p-6">
        <div className="flex items-center justify-between mb-5">
          <h2 className="font-display text-xl font-bold text-white">難度與自訂按鍵（15 項）</h2>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white hover:bg-white/10 rounded-lg cursor-pointer"
            aria-label="關閉"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="mb-6">
          <label
            htmlFor="settings-player-name"
            className="block text-sm font-semibold text-amber-400 mb-2"
          >
            主角姓名
          </label>
          <input
            id="settings-player-name"
            type="text"
            value={playerName}
            maxLength={12}
            onChange={(e) => onChangePlayerName(e.target.value)}
            placeholder="預設：林默"
            className="w-full sm:w-72 px-3.5 py-2.5 rounded-lg bg-black/45 border border-white/15 focus:border-amber-400 focus:outline-none text-sm text-white placeholder:text-slate-500"
          />
          <p className="text-xs text-slate-500 mt-1.5">
            留空將自動使用預設名稱「林默」，最多 12 字。
          </p>
        </div>

        <div className="mb-6">
          <div className="flex items-center justify-between sm:w-72 mb-2">
            <label
              htmlFor="settings-bgm-volume"
              className="text-sm font-semibold text-amber-400"
            >
              背景音樂音量
            </label>
            <span className="font-mono-num text-xs text-slate-300">
              {Math.round(bgmVolume * 100)}%
            </span>
          </div>
          <input
            id="settings-bgm-volume"
            type="range"
            min={0}
            max={100}
            step={5}
            value={Math.round(bgmVolume * 100)}
            onChange={(e) => onChangeBgmVolume(Number(e.target.value) / 100)}
            className="w-full sm:w-72 accent-amber-400 cursor-pointer"
          />
        </div>

        <div className="mb-6">
          <h3 className="text-sm font-semibold text-amber-400 mb-2.5">遊戲難度</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              onClick={() => onChangeDifficulty('standard')}
              className={`p-3.5 rounded-lg border text-left transition-colors cursor-pointer ${
                difficulty === 'standard'
                  ? 'border-amber-400 bg-amber-500/15'
                  : 'border-white/10 bg-white/5 hover:bg-white/10'
              }`}
            >
              <div className="text-sm font-bold text-white">標準末世</div>
              <p className="text-xs text-slate-400 mt-1">
                標準傷害與倒數節奏，完整體驗劇情與四大 QTE 連擊。
              </p>
            </button>
            <button
              onClick={() => onChangeDifficulty('hardcore')}
              className={`p-3.5 rounded-lg border text-left transition-colors cursor-pointer ${
                difficulty === 'hardcore'
                  ? 'border-red-400 bg-red-500/15'
                  : 'border-white/10 bg-white/5 hover:bg-white/10'
              }`}
            >
              <div className="text-sm font-bold text-white">硬核廢土</div>
              <p className="text-xs text-slate-400 mt-1">
                敵傷 1.32×、倒數加速，第四幕追加兩段連擊。
              </p>
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold text-amber-400">
            按鍵綁定（自動互換衝突鍵）
          </h3>
          <button
            onClick={() => onChangeKeys({ ...DEFAULT_KEY_BINDINGS })}
            className="text-xs text-slate-300 hover:text-white flex items-center gap-1 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            還原預設
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-6">
          {(Object.keys(KEY_BINDING_LABELS) as Array<keyof KeyBindings>).map((k) => {
            const active = listening === k;
            return (
              <div
                key={k}
                className="flex items-center justify-between px-3 py-2 rounded-lg bg-white/5 border border-white/10"
              >
                <span className="text-xs text-slate-200 truncate pr-2">
                  {KEY_BINDING_LABELS[k]}
                </span>
                <button
                  onClick={() => setListening(active ? null : k)}
                  className={`font-mono-num text-xs px-2.5 py-1 rounded border whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'border-amber-400 bg-amber-500/25 text-amber-200'
                      : 'border-white/15 bg-black/40 text-slate-200 hover:border-amber-400/50'
                  }`}
                >
                  {active ? '請按下新鍵…' : keyBindings[k]}
                </button>
              </div>
            );
          })}
        </div>

        <div className="pt-4 border-t border-white/10 flex items-center justify-between">
          <span className="text-xs text-slate-500">所有進度與設定均儲存在瀏覽器本機。</span>
          <button
            onClick={onResetSave}
            className="px-3.5 py-2 text-xs font-medium text-red-300 border border-red-500/35 hover:bg-red-500/15 rounded-lg cursor-pointer"
          >
            清除全部紀錄
          </button>
        </div>
      </div>
    </div>
  );
}

interface AuthorModalProps {
  passwordHash: string;
  params: AuthorParams;
  onUpdateParams: (next: AuthorParams) => void;
  onUpdatePasswordHash: (hash: string) => void;
  onJumpToAct: (act: ActId) => void;
  onRefillStats: () => void;
  onUnlockAllEndings: () => void;
  onClose: () => void;
}

export function AuthorModal({
  passwordHash,
  params,
  onUpdateParams,
  onUpdatePasswordHash,
  onJumpToAct,
  onRefillStats,
  onUnlockAllEndings,
  onClose,
}: AuthorModalProps) {
  const [unlocked, setUnlocked] = useState(false);
  const [pwdInput, setPwdInput] = useState('');
  const [error, setError] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [pwdMsg, setPwdMsg] = useState('');

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    const digest = await sha256Hex(pwdInput.trim());
    if (digest === passwordHash) {
      setUnlocked(true);
      setError('');
    } else {
      setError('密碼錯誤，請重新輸入');
    }
  };

  const handleChangePassword = async () => {
    if (newPwd.trim().length < 4) {
      setPwdMsg('新密碼至少需要 4 個字元');
      return;
    }
    const digest = await sha256Hex(newPwd.trim());
    onUpdatePasswordHash(digest);
    setNewPwd('');
    setPwdMsg('已更新雜湊密碼');
  };

  const weatherOpts: Array<WeatherType | 'auto'> = [
    'auto',
    'clear',
    'cold_rain',
    'acid_rain',
    'sandstorm',
    'blizzard',
  ];

  return (
    <div className="fixed inset-0 z-50 flex justify-center overflow-y-auto overscroll-y-contain bg-black/80 p-4 py-6">
      <div className="my-auto w-full max-w-2xl bg-[#10141d] border border-amber-500/35 rounded-xl p-6">
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-2">
            <KeyRound className="w-5 h-5 text-amber-400" />
            <h2 className="font-display text-xl font-bold text-white">作者創造後台</h2>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white hover:bg-white/10 rounded-lg cursor-pointer"
            aria-label="關閉"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {!unlocked ? (
          <form onSubmit={handleVerify} className="space-y-4">
            <p className="text-sm text-slate-300">
              此後台採用 SHA-256 雜湊驗證，不儲存明文密碼。輸入創造權限密碼以啟用即時參數與天氣控制。
            </p>
            <input
              type="password"
              value={pwdInput}
              onChange={(e) => setPwdInput(e.target.value)}
              placeholder="請輸入後台密碼"
              className="w-full px-4 py-2.5 rounded-lg bg-black/50 border border-white/20 text-white focus:outline-none focus:border-amber-400"
              autoFocus
            />
            {error && <p className="text-xs text-red-400">{error}</p>}
            <button
              type="submit"
              className="px-5 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-bold text-sm cursor-pointer"
            >
              驗證進入
            </button>
          </form>
        ) : (
          <div className="space-y-5">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {(
                [
                  ['godMode', '無敵模式'],
                  ['freezeTimers', '凍結倒數'],
                  ['infiniteBudget', '無限資金'],
                  ['oneHitWin', '秒過 QTE'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  onClick={() => onUpdateParams({ ...params, [key]: !params[key] })}
                  className={`flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-lg border text-xs font-semibold cursor-pointer ${
                    params[key]
                      ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                      : 'border-white/10 bg-white/5 text-slate-300'
                  }`}
                >
                  {params[key] && <Check className="w-3.5 h-3.5" />}
                  {label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-xs text-slate-400 flex justify-between mb-1">
                  <span>敵人傷害倍率</span>
                  <span className="font-mono-num text-white">{params.enemyDamageMult.toFixed(2)}×</span>
                </label>
                <input
                  type="range"
                  min={0.5}
                  max={2.0}
                  step={0.05}
                  value={params.enemyDamageMult}
                  onChange={(e) =>
                    onUpdateParams({ ...params, enemyDamageMult: Number(e.target.value) })
                  }
                  className="w-full accent-amber-500"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400 flex justify-between mb-1">
                  <span>生存消耗倍率</span>
                  <span className="font-mono-num text-white">{params.survivalDrainMult.toFixed(2)}×</span>
                </label>
                <input
                  type="range"
                  min={0}
                  max={2.0}
                  step={0.1}
                  value={params.survivalDrainMult}
                  onChange={(e) =>
                    onUpdateParams({ ...params, survivalDrainMult: Number(e.target.value) })
                  }
                  className="w-full accent-amber-500"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400 flex justify-between mb-1">
                  <span>強制天氣</span>
                </label>
                <select
                  value={params.forcedWeather}
                  onChange={(e) =>
                    onUpdateParams({
                      ...params,
                      forcedWeather: e.target.value as WeatherType | 'auto',
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg bg-black/50 border border-white/15 text-sm text-white"
                >
                  {weatherOpts.map((w) => (
                    <option key={w} value={w}>
                      {w === 'auto' ? '跟隨劇情自動切換' : WEATHER_LABELS[w].label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs text-slate-400 flex justify-between mb-1">
                  <span>時段光照覆寫</span>
                  <span className="font-mono-num text-white">
                    {params.timeOfDayOverride === null
                      ? '自動'
                      : `${params.timeOfDayOverride}:00`}
                  </span>
                </label>
                <input
                  type="range"
                  min={0}
                  max={23}
                  step={1}
                  value={params.timeOfDayOverride ?? 12}
                  onChange={(e) =>
                    onUpdateParams({ ...params, timeOfDayOverride: Number(e.target.value) })
                  }
                  className="w-full accent-amber-500"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                onClick={onRefillStats}
                className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-emerald-600/25 border border-emerald-500/40 text-emerald-200 hover:bg-emerald-600/35 cursor-pointer"
              >
                補滿全部生存狀態
              </button>
              <button
                onClick={onUnlockAllEndings}
                className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-sky-600/25 border border-sky-500/40 text-sky-200 hover:bg-sky-600/35 cursor-pointer"
              >
                一鍵解鎖全結局
              </button>
              <button
                onClick={() => onUpdateParams({ ...DEFAULT_AUTHOR_PARAMS })}
                className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-white/10 border border-white/15 text-slate-200 hover:bg-white/15 cursor-pointer"
              >
                恢復預設參數
              </button>
            </div>

            <div className="pt-3 border-t border-white/10">
              <div className="text-xs text-slate-400 mb-2">直接跳至指定幕次</div>
              <div className="flex flex-wrap gap-2">
                {([1, 2, 3, 4, 5, 6] as ActId[]).map((a) => (
                  <button
                    key={a}
                    onClick={() => {
                      onJumpToAct(a);
                      onClose();
                    }}
                    className="px-3 py-1.5 text-xs rounded bg-white/5 border border-white/15 hover:border-amber-400/50 text-white cursor-pointer"
                  >
                    {ACT_META[a].number}
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-3 border-t border-white/10 space-y-2">
              <div className="text-xs text-slate-400">自訂後台密碼</div>
              <div className="flex flex-wrap gap-2">
                <input
                  type="password"
                  value={newPwd}
                  onChange={(e) => setNewPwd(e.target.value)}
                  placeholder="輸入新密碼（至少 4 碼）"
                  className="flex-1 min-w-[160px] px-3 py-1.5 rounded bg-black/50 border border-white/15 text-sm text-white"
                />
                <button
                  onClick={handleChangePassword}
                  className="px-3 py-1.5 text-xs font-semibold rounded bg-amber-500 text-black hover:bg-amber-400 cursor-pointer"
                >
                  更新密碼
                </button>
                <button
                  onClick={() => {
                    onUpdatePasswordHash(DEFAULT_PASSWORD_HASH);
                    setPwdMsg('已還原為預設密碼雜湊');
                  }}
                  className="px-3 py-1.5 text-xs rounded border border-white/15 text-slate-300 hover:bg-white/10 cursor-pointer"
                >
                  還原預設密碼
                </button>
              </div>
              {pwdMsg && <p className="text-xs text-emerald-400">{pwdMsg}</p>}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
