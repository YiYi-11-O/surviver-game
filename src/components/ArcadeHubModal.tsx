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
    <div
      className="fixed inset-0 z-50 flex justify-center overflow-y-auto overscroll-y-contain bg-black/82 p-4 py-6"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="my-auto w-full max-w-4xl bg-[#111514] border border-[rgba(148,140,122,0.38)] shadow-[0_24px_70px_rgba(0,0,0,0.72)] rounded-md p-6">
        <div className="flex items-center justify-between gap-4 pb-4 mb-5 border-b border-[rgba(148,140,122,0.24)]">
          <div className="flex items-center gap-3">
            <Gamepad2 className="w-5 h-5 text-[#c46838] shrink-0" />
            <div>
              <h2 className="font-display text-xl font-bold tracking-[0.06em] text-[#e5e0d5]">
                生存試煉場（全部 14 款小遊戲）
              </h2>
              <p className="text-xs text-[#9aa09a] mt-0.5">
                已挑戰 {clearedCount} / {ARCADE_GAMES.length} 項 · 完整劇情＋全遊戲體驗約 30 分鐘（每關皆含說明）
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-[#9aa09a] hover:text-[#e5e0d5] hover:bg-white/5 border border-transparent hover:border-[rgba(148,140,122,0.28)] rounded cursor-pointer transition-colors"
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
                className="flex flex-col justify-between p-4 rounded-md bg-[#151917] border border-[rgba(148,140,122,0.26)] hover:border-[rgba(204,118,68,0.68)] transition-colors"
              >
                <div>
                  <div className="flex items-center justify-between text-[11px] mb-1.5">
                    <span className="font-mono-num text-[#d98952] font-semibold">
                      {game.order}. {ACT_META[game.act].number}
                    </span>
                    <span className="text-[#9aa09a]">{game.genre} · {game.duration}</span>
                  </div>
                  <h3 className="font-display text-sm font-bold text-[#e5e0d5] mb-1 tracking-[0.02em]">
                    {game.title}
                  </h3>
                  <p className="text-xs text-[#9aa09a] leading-relaxed mb-3">
                    {game.description}
                  </p>
                </div>

                <div className="flex items-center justify-between pt-2.5 border-t border-[rgba(148,140,122,0.2)]">
                  <span className="flex items-center gap-1 text-[11px] font-mono-num text-[#7ab587]">
                    <Trophy className="w-3.5 h-3.5" />
                    {best > 0 ? `最高 ${best}` : '尚未挑戰'}
                  </span>
                  <button
                    onClick={() => onPlay(game)}
                    className="flex items-center gap-1 px-3 py-1.5 rounded bg-[#c46838] hover:bg-[#d98952] text-[#191007] text-xs font-bold cursor-pointer transition-colors"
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
