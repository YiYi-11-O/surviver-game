import { Gamepad2, Play, Trophy, X } from 'lucide-react';
import { ARCADE_GAMES, ACT_META } from '../game/data';
import type { ArcadeGameMeta } from '../game/types';

interface ArcadeHubModalProps {
  miniGameScores: Record<string, number>;
  onPlay: (game: ArcadeGameMeta) => void;
  onClose: () => void;
}

export function ArcadeHubModal({ miniGameScores, onPlay, onClose }: ArcadeHubModalProps) {
  const clearedCount = ARCADE_GAMES.filter((g) => (miniGameScores[g.id] ?? 0) > 0).length;

  return (
    <div className="fixed inset-0 z-50 flex justify-center overflow-y-auto overscroll-y-contain bg-black/80 p-4 py-6">
      <div className="my-auto w-full max-w-4xl bg-[#10141d] border border-amber-500/35 rounded-xl p-6">
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-2.5">
            <Gamepad2 className="w-5 h-5 text-amber-400" />
            <div>
              <h2 className="font-display text-xl font-bold text-white">
                生存試煉場（全部 14 款小遊戲）
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                已挑戰 {clearedCount} / {ARCADE_GAMES.length} 項 · 完整劇情＋全遊戲體驗約 30 分鐘（每關皆含說明）
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white hover:bg-white/10 rounded-lg cursor-pointer"
            aria-label="關閉"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {ARCADE_GAMES.map((game) => {
            const best = miniGameScores[game.id] ?? 0;
            return (
              <div
                key={game.id}
                className="flex flex-col justify-between p-4 rounded-xl bg-white/5 border border-white/10 hover:border-amber-400/50 transition-colors"
              >
                <div>
                  <div className="flex items-center justify-between text-[11px] mb-1.5">
                    <span className="font-mono-num text-amber-400 font-semibold">
                      {game.order}. {ACT_META[game.act].number}
                    </span>
                    <span className="text-slate-400">{game.genre} · {game.duration}</span>
                  </div>
                  <h3 className="text-sm font-bold text-white mb-1">{game.title}</h3>
                  <p className="text-xs text-slate-400 leading-relaxed mb-3">
                    {game.description}
                  </p>
                </div>

                <div className="flex items-center justify-between pt-2.5 border-t border-white/10">
                  <span className="flex items-center gap-1 text-[11px] font-mono-num text-emerald-400">
                    <Trophy className="w-3.5 h-3.5" />
                    {best > 0 ? `最高 ${best}` : '尚未挑戰'}
                  </span>
                  <button
                    onClick={() => {
                      onPlay(game);
                      onClose();
                    }}
                    className="flex items-center gap-1 px-3 py-1.5 rounded-md bg-amber-500 hover:bg-amber-400 text-black text-xs font-bold cursor-pointer"
                  >
                    <Play className="w-3 h-3 fill-current" />
                    遊玩
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
