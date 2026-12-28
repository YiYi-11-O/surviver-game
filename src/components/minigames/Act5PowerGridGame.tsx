import { useMemo, useState } from 'react';
import { RotateCw, Zap } from 'lucide-react';
import { soundFX } from '../../game/audio';

type Dir = 0 | 1 | 2 | 3; // 0: Up, 1: Right, 2: Down, 3: Left

interface TileDef {
  baseDirs: Dir[]; // Unrotated openings
  rot: number; // 0..3 quarter turns clockwise
}

// 3 hand-verified solvable 4x4 circuit boards from (0,0) -> (3,3)
const LEVELS: TileDef[][][] = [
  [
    [
      { baseDirs: [1, 2], rot: 1 },
      { baseDirs: [1, 3], rot: 1 },
      { baseDirs: [1, 2], rot: 2 },
      { baseDirs: [2, 3], rot: 3 },
    ],
    [
      { baseDirs: [0, 2], rot: 1 },
      { baseDirs: [1, 2], rot: 0 },
      { baseDirs: [0, 3], rot: 2 },
      { baseDirs: [0, 2], rot: 1 },
    ],
    [
      { baseDirs: [0, 1], rot: 2 },
      { baseDirs: [0, 2, 3], rot: 1 },
      { baseDirs: [1, 3], rot: 0 },
      { baseDirs: [0, 2], rot: 0 },
    ],
    [
      { baseDirs: [1, 3], rot: 1 },
      { baseDirs: [0, 1], rot: 3 },
      { baseDirs: [1, 3], rot: 1 },
      { baseDirs: [0, 3], rot: 2 },
    ],
  ],
  [
    [
      { baseDirs: [1, 2], rot: 3 },
      { baseDirs: [1, 3], rot: 0 },
      { baseDirs: [2, 3], rot: 1 },
      { baseDirs: [1, 2], rot: 2 },
    ],
    [
      { baseDirs: [0, 1], rot: 2 },
      { baseDirs: [2, 3], rot: 0 },
      { baseDirs: [0, 1, 2], rot: 2 },
      { baseDirs: [0, 3], rot: 1 },
    ],
    [
      { baseDirs: [0, 2], rot: 1 },
      { baseDirs: [0, 2], rot: 1 },
      { baseDirs: [0, 1], rot: 3 },
      { baseDirs: [2, 3], rot: 0 },
    ],
    [
      { baseDirs: [0, 1], rot: 2 },
      { baseDirs: [0, 3], rot: 1 },
      { baseDirs: [1, 3], rot: 1 },
      { baseDirs: [0, 3], rot: 3 },
    ],
  ],
  [
    [
      { baseDirs: [1, 2], rot: 2 },
      { baseDirs: [1, 3], rot: 1 },
      { baseDirs: [1, 3], rot: 1 },
      { baseDirs: [2, 3], rot: 1 },
    ],
    [
      { baseDirs: [0, 1], rot: 3 },
      { baseDirs: [2, 3], rot: 2 },
      { baseDirs: [1, 2], rot: 1 },
      { baseDirs: [0, 3], rot: 2 },
    ],
    [
      { baseDirs: [1, 2], rot: 0 },
      { baseDirs: [0, 3], rot: 3 },
      { baseDirs: [0, 2], rot: 1 },
      { baseDirs: [1, 2], rot: 3 },
    ],
    [
      { baseDirs: [0, 1], rot: 1 },
      { baseDirs: [1, 3], rot: 0 },
      { baseDirs: [0, 1, 3], rot: 2 },
      { baseDirs: [0, 3], rot: 1 },
    ],
  ],
];

function getOpenDirs(tile: TileDef): Set<Dir> {
  return new Set(tile.baseDirs.map((d) => (((d + tile.rot) % 4) as Dir)));
}

function computePowered(board: TileDef[][]): Set<string> {
  const powered = new Set<string>();
  const q: Array<[number, number]> = [[0, 0]];
  powered.add('0,0');

  const deltas: Array<[number, number, Dir, Dir]> = [
    [-1, 0, 0, 2],
    [0, 1, 1, 3],
    [1, 0, 2, 0],
    [0, -1, 3, 1],
  ];

  while (q.length > 0) {
    const [r, c] = q.shift()!;
    const open = getOpenDirs(board[r][c]);
    for (const [dr, dc, outDir, inDir] of deltas) {
      if (!open.has(outDir)) continue;
      const nr = r + dr;
      const nc = c + dc;
      if (nr < 0 || nr >= 4 || nc < 0 || nc >= 4) continue;
      const key = `${nr},${nc}`;
      if (powered.has(key)) continue;
      if (getOpenDirs(board[nr][nc]).has(inDir)) {
        powered.add(key);
        q.push([nr, nc]);
      }
    }
  }
  return powered;
}

interface Act5PowerGridGameProps {
  onComplete: (score: number) => void;
}

export function Act5PowerGridGame({ onComplete }: Act5PowerGridGameProps) {
  const [levelIdx, setLevelIdx] = useState(0);
  const [moves, setMoves] = useState(0);
  const [board, setBoard] = useState<TileDef[][]>(() =>
    LEVELS[0].map((row) => row.map((t) => ({ ...t, baseDirs: [...t.baseDirs] }))),
  );

  const powered = useMemo(() => computePowered(board), [board]);
  const isSolved = powered.has('3,3');

  const rotateTile = (r: number, c: number) => {
    if (isSolved) return;
    soundFX.rotateItem();
    setMoves((m) => m + 1);
    setBoard((prev) =>
      prev.map((row, ri) =>
        row.map((tile, ci) =>
          ri === r && ci === c ? { ...tile, rot: (tile.rot + 1) % 4 } : tile,
        ),
      ),
    );
  };

  const handleNext = () => {
    soundFX.systemDing();
    if (levelIdx + 1 >= LEVELS.length) {
      onComplete(Math.max(300, 1400 - moves * 18));
    } else {
      const nextIdx = levelIdx + 1;
      setLevelIdx(nextIdx);
      setBoard(
        LEVELS[nextIdx].map((row) => row.map((t) => ({ ...t, baseDirs: [...t.baseDirs] }))),
      );
    }
  };

  return (
    <div className="fixed inset-0 z-30 flex justify-center overflow-y-auto overscroll-y-contain p-4 pt-24 pb-6 bg-black/55">
      <div className="my-auto w-full max-w-[540px] bg-[#111613]/96 border border-lime-500/40 rounded-md p-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Zap className="w-5 h-5 text-amber-400" />
            <div>
              <div className="text-xs text-lime-400 font-semibold">
                小遊戲 · 防空洞配電盤修復
              </div>
              <h3 className="text-base font-bold text-white">
                迴路關卡 {levelIdx + 1} / {LEVELS.length}
              </h3>
            </div>
          </div>
          <div className="text-xs font-mono-num text-slate-300">已旋轉 {moves} 次</div>
        </div>

        <p className="text-xs text-slate-300 mb-4">
          點擊導線方塊旋轉 90°，將左上角<strong>電源輸入</strong>一路接通到右下角<strong>液壓防爆門</strong>！
        </p>

        <div className="grid grid-cols-4 gap-2 p-3 bg-black/60 border border-[rgba(148,140,122,0.34)] rounded-xl max-w-[340px] mx-auto mb-5">
          {board.map((row, r) =>
            row.map((tile, c) => {
              const lit = powered.has(`${r},${c}`);
              const open = getOpenDirs(tile);
              const isStart = r === 0 && c === 0;
              const isEnd = r === 3 && c === 3;
              const wireColor = lit ? '#7ab587' : '#49504a';
              return (
                <button
                  key={`${r}-${c}`}
                  onClick={() => rotateTile(r, c)}
                  className={`relative aspect-square rounded-lg border transition-colors cursor-pointer ${
                    lit
                      ? 'bg-emerald-950/70 border-emerald-400/70'
                      : 'bg-zinc-900/90 border-[rgba(148,140,122,0.28)] hover:border-amber-400/60'
                  }`}
                  aria-label={`旋轉 (${r + 1},${c + 1})`}
                >
                  <svg viewBox="0 0 100 100" className="w-full h-full">
                    {open.has(0) && (
                      <line x1="50" y1="50" x2="50" y2="0" stroke={wireColor} strokeWidth="18" strokeLinecap="square" />
                    )}
                    {open.has(1) && (
                      <line x1="50" y1="50" x2="100" y2="50" stroke={wireColor} strokeWidth="18" strokeLinecap="square" />
                    )}
                    {open.has(2) && (
                      <line x1="50" y1="50" x2="50" y2="100" stroke={wireColor} strokeWidth="18" strokeLinecap="square" />
                    )}
                    {open.has(3) && (
                      <line x1="50" y1="50" x2="0" y2="50" stroke={wireColor} strokeWidth="18" strokeLinecap="square" />
                    )}
                    <circle
                      cx="50"
                      cy="50"
                      r={isStart || isEnd ? 22 : 12}
                      fill={isStart ? '#c46838' : isEnd ? (lit ? '#7ab587' : '#c93c3c') : wireColor}
                    />
                  </svg>
                  {isStart && (
                    <span className="absolute top-0.5 left-1 text-[9px] font-bold text-amber-300">
                      電
                    </span>
                  )}
                  {isEnd && (
                    <span className="absolute bottom-0.5 right-1 text-[9px] font-bold text-white">
                      門
                    </span>
                  )}
                </button>
              );
            }),
          )}
        </div>

        <div className="flex items-center justify-between gap-3">
          <button
            onClick={() => onComplete(Math.max(150, 500 - moves * 10))}
            className="text-xs text-slate-400 hover:text-white flex items-center gap-1 cursor-pointer"
          >
            <RotateCw className="w-3.5 h-3.5" />
            緊急跳線略過
          </button>
          <button
            onClick={handleNext}
            disabled={!isSolved}
            className="px-6 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:bg-zinc-800 disabled:text-slate-500 text-black font-bold text-sm transition-colors cursor-pointer disabled:cursor-not-allowed"
          >
            {isSolved
              ? levelIdx + 1 >= LEVELS.length
                ? '電力恢復！衝去關防爆門 →'
                : '迴路通電！進入下一關 →'
              : '等待接通防爆門…'}
          </button>
        </div>
      </div>
    </div>
  );
}
