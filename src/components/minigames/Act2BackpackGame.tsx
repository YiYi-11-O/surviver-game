import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, RotateCw, Trash2, Waves } from 'lucide-react';
import { soundFX } from '../../game/audio';
import { SHOP_ITEMS } from '../../game/data';
import type { BackpackItem, DifficultyMode, ShopItem } from '../../game/types';

const GRID_ROWS = 8;
const GRID_COLS = 6;
const GRID_GAP_PX = 4;

function rotateMatrix(mat: number[][]): number[][] {
  const rows = mat.length;
  const cols = mat[0].length;
  const out: number[][] = Array.from({ length: cols }, () => Array(rows).fill(0));
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      out[c][rows - 1 - r] = mat[r][c];
    }
  }
  return out;
}

function buildInitialItems(cart: ShopItem[]): BackpackItem[] {
  const list =
    cart.length > 0
      ? cart
      : SHOP_ITEMS.filter((s) =>
          ['water_bottle', 'biscuit', 'canned_food', 'medkit', 'gas_mask', 'lubricant'].includes(s.id),
        );
  return list.slice(0, 12).map((item, idx) => ({
    instanceId: `${item.id}_${idx}`,
    itemId: item.id,
    name: item.name,
    category: item.category,
    shape: item.shape,
    color: item.color,
    icon: item.icon,
    placed: false,
    row: -1,
    col: -1,
    rotation: 0,
    isLubricant: item.isLubricant,
  }));
}

interface DragState {
  instanceId: string;
  fromGrid: boolean;
  origRow: number;
  origCol: number;
  grabR: number;
  grabC: number;
  clientX: number;
  clientY: number;
  hoverAnchor: { r: number; c: number } | null;
}

interface Act2BackpackGameProps {
  cart: ShopItem[];
  difficulty: DifficultyMode;
  freezeTimers: boolean;
  onWaterChange: (ratio: number) => void;
  onComplete: (packed: BackpackItem[], timedOut: boolean) => void;
}

export function Act2BackpackGame({
  cart,
  difficulty,
  freezeTimers,
  onWaterChange,
  onComplete,
}: Act2BackpackGameProps) {
  const totalTime = difficulty === 'hardcore' ? 35 : 45;
  const [timeLeft, setTimeLeft] = useState(totalTime);
  const [items, setItems] = useState<BackpackItem[]>(() => buildInitialItems(cart));
  const [selectedId, setSelectedId] = useState<string | null>(() => {
    const init = buildInitialItems(cart);
    return init[0]?.instanceId ?? null;
  });
  const [drag, setDrag] = useState<DragState | null>(null);
  const [feedback, setFeedback] = useState('按住右側物品拖進背包，放開即放置；拖曳背包內物品可重新移動，拖出則收回');

  const gridRef = useRef<HTMLDivElement | null>(null);
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const dragRef = useRef(drag);
  dragRef.current = drag;

  const selectedItem = items.find((i) => i.instanceId === selectedId && !i.placed) ?? null;
  const draggingItem = drag ? items.find((i) => i.instanceId === drag.instanceId) ?? null : null;
  const activeRotateId = drag?.instanceId ?? selectedItem?.instanceId ?? null;

  useEffect(() => {
    const ratio = Math.min(1, Math.max(0, 1 - timeLeft / totalTime));
    onWaterChange(ratio);
  }, [timeLeft, totalTime, onWaterChange]);

  useEffect(() => {
    if (freezeTimers) return;
    const t = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(t);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(t);
  }, [freezeTimers]);

  useEffect(() => {
    if (timeLeft === 0) {
      const packed = itemsRef.current.filter((i) => i.placed);
      onComplete(packed, true);
    }
  }, [timeLeft, onComplete]);

  // Build occupancy grid from a list of items
  const buildOccupancy = (list: BackpackItem[], ignoreId?: string) => {
    const occ: Array<Array<BackpackItem | null>> = Array.from({ length: GRID_ROWS }, () =>
      Array(GRID_COLS).fill(null),
    );
    for (const item of list) {
      if (!item.placed || item.instanceId === ignoreId) continue;
      for (let r = 0; r < item.shape.length; r++) {
        for (let c = 0; c < item.shape[0].length; c++) {
          if (item.shape[r][c] === 1) {
            const gr = item.row + r;
            const gc = item.col + c;
            if (gr >= 0 && gr < GRID_ROWS && gc >= 0 && gc < GRID_COLS) {
              occ[gr][gc] = item;
            }
          }
        }
      }
    }
    return occ;
  };

  const canPlaceInList = (
    list: BackpackItem[],
    item: BackpackItem,
    row: number,
    col: number,
    ignoreId?: string,
  ): boolean => {
    const occ = buildOccupancy(list, ignoreId);
    for (let r = 0; r < item.shape.length; r++) {
      for (let c = 0; c < item.shape[0].length; c++) {
        if (item.shape[r][c] !== 1) continue;
        const gr = row + r;
        const gc = col + c;
        if (gr < 0 || gr >= GRID_ROWS || gc < 0 || gc >= GRID_COLS) return false;
        if (occ[gr][gc] !== null) return false;
      }
    }
    return true;
  };

  const computeHoverAnchor = (
    clientX: number,
    clientY: number,
    grabR: number,
    grabC: number,
  ): { r: number; c: number } | null => {
    const el = gridRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (
      clientX < rect.left - 18 ||
      clientX > rect.right + 18 ||
      clientY < rect.top - 18 ||
      clientY > rect.bottom + 18
    ) {
      return null;
    }
    const stepX = (rect.width + GRID_GAP_PX) / GRID_COLS;
    const stepY = (rect.height + GRID_GAP_PX) / GRID_ROWS;
    const cellC = Math.floor((clientX - rect.left) / stepX);
    const cellR = Math.floor((clientY - rect.top) / stepY);
    if (cellR < 0 || cellR >= GRID_ROWS || cellC < 0 || cellC >= GRID_COLS) {
      return null;
    }
    return { r: cellR - grabR, c: cellC - grabC };
  };

  const handleRotate = () => {
    const curDrag = dragRef.current;
    const targetId = curDrag?.instanceId ?? selectedItem?.instanceId;
    if (!targetId) return;
    soundFX.rotateItem();

    setItems((prev) =>
      prev.map((it) => {
        if (it.instanceId !== targetId) return it;
        const nextShape = rotateMatrix(it.shape);
        return {
          ...it,
          shape: nextShape,
          rotation: (it.rotation + 90) % 360,
        };
      }),
    );

    if (curDrag) {
      const target = itemsRef.current.find((i) => i.instanceId === targetId);
      if (target) {
        const rows = target.shape.length;
        const newGrabR = curDrag.grabC;
        const newGrabC = Math.max(0, rows - 1 - curDrag.grabR);
        const clampedR = Math.min(target.shape[0].length - 1, Math.max(0, newGrabR));
        const clampedC = Math.min(rows - 1, Math.max(0, newGrabC));
        setDrag((prev) =>
          prev
            ? {
                ...prev,
                grabR: clampedR,
                grabC: clampedC,
                hoverAnchor: computeHoverAnchor(prev.clientX, prev.clientY, clampedR, clampedC),
              }
            : null,
        );
      }
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyR') {
        e.preventDefault();
        handleRotate();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // Global pointer tracking for smooth drag-and-drop (mouse & touch)
  useEffect(() => {
    if (!drag) return;

    const onMove = (e: PointerEvent) => {
      const cur = dragRef.current;
      if (!cur) return;
      const hoverAnchor = computeHoverAnchor(e.clientX, e.clientY, cur.grabR, cur.grabC);
      setDrag((prev) =>
        prev
          ? {
              ...prev,
              clientX: e.clientX,
              clientY: e.clientY,
              hoverAnchor,
            }
          : null,
      );
    };

    const onUp = (e: PointerEvent) => {
      const cur = dragRef.current;
      if (!cur) return;
      const list = itemsRef.current;
      const item = list.find((i) => i.instanceId === cur.instanceId);
      const anchor = computeHoverAnchor(e.clientX, e.clientY, cur.grabR, cur.grabC);

      if (item) {
        if (anchor) {
          if (canPlaceInList(list, item, anchor.r, anchor.c, cur.instanceId)) {
            soundFX.placeItem();
            const updated = list.map((it) =>
              it.instanceId === cur.instanceId
                ? { ...it, placed: true, row: anchor.r, col: anchor.c }
                : it,
            );
            setItems(updated);
            const nextUnplaced = updated.find((i) => !i.placed);
            setSelectedId(nextUnplaced?.instanceId ?? null);
            setFeedback(
              cur.fromGrid
                ? `已將「${item.name}」移動到新位置！`
                : `成功裝入「${item.name}」！`,
            );
          } else {
            soundFX.errorBeep();
            if (cur.fromGrid) {
              setFeedback('空間重疊或超出邊界，已退回原位；可按 R 旋轉後再試！');
            } else {
              setFeedback('空間重疊或超出背包邊界，試著按 R 旋轉方向後再拖曳！');
            }
          }
        } else if (cur.fromGrid) {
          // Dragged out of the backpack grid -> return to tray
          soundFX.uiClick();
          setItems((prev) =>
            prev.map((it) =>
              it.instanceId === cur.instanceId
                ? { ...it, placed: false, row: -1, col: -1 }
                : it,
            ),
          );
          setSelectedId(cur.instanceId);
          setFeedback(`已將「${item.name}」取出至待打包物資。`);
        }
      }

      setDrag(null);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [Boolean(drag)]);

  const startDragFromTray = (e: React.PointerEvent, item: BackpackItem) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    soundFX.uiClick();
    setSelectedId(item.instanceId);
    const grabR = Math.floor(item.shape.length / 2);
    const grabC = Math.floor(item.shape[0].length / 2);
    const hoverAnchor = computeHoverAnchor(e.clientX, e.clientY, grabR, grabC);
    setDrag({
      instanceId: item.instanceId,
      fromGrid: false,
      origRow: -1,
      origCol: -1,
      grabR,
      grabC,
      clientX: e.clientX,
      clientY: e.clientY,
      hoverAnchor,
    });
  };

  const startDragFromGrid = (e: React.PointerEvent, item: BackpackItem, r: number, c: number) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    soundFX.uiClick();
    const grabR = r - item.row;
    const grabC = c - item.col;
    const hoverAnchor = computeHoverAnchor(e.clientX, e.clientY, grabR, grabC);
    setSelectedId(item.instanceId);
    setDrag({
      instanceId: item.instanceId,
      fromGrid: true,
      origRow: item.row,
      origCol: item.col,
      grabR,
      grabC,
      clientX: e.clientX,
      clientY: e.clientY,
      hoverAnchor,
    });
  };

  const handleAutoRemove = (instanceId: string) => {
    soundFX.uiClick();
    setItems((prev) =>
      prev.map((it) =>
        it.instanceId === instanceId ? { ...it, placed: false, row: -1, col: -1 } : it,
      ),
    );
    setSelectedId(instanceId);
  };

  const displayGrid = buildOccupancy(items, drag?.instanceId);
  const packedCount = items.filter((i) => i.placed).length;
  const waterPct = Math.min(100, Math.round((1 - timeLeft / totalTime) * 100));

  const isPreviewCell = (r: number, c: number) => {
    if (!draggingItem || !drag?.hoverAnchor) return false;
    const lr = r - drag.hoverAnchor.r;
    const lc = c - drag.hoverAnchor.c;
    if (
      lr >= 0 &&
      lr < draggingItem.shape.length &&
      lc >= 0 &&
      lc < draggingItem.shape[0].length &&
      draggingItem.shape[lr][lc] === 1
    ) {
      return true;
    }
    return false;
  };

  const previewValid =
    draggingItem && drag?.hoverAnchor
      ? canPlaceInList(items, draggingItem, drag.hoverAnchor.r, drag.hoverAnchor.c, drag.instanceId)
      : false;

  return (
    <div className="fixed inset-0 z-30 flex justify-center overflow-y-auto overscroll-y-contain p-4 pt-28 pb-6 bg-black/45 select-none">
      <div className="my-auto w-full max-w-[920px] grid grid-cols-1 md:grid-cols-[0.95fr_1.05fr] gap-4 bg-[#111514]/95 border border-sky-500/30 rounded-md p-5">
        {/* Left: 6x8 Backpack Tetris Grid */}
        <div className="flex flex-col items-center">
          <div className="w-full flex items-center justify-between mb-3">
            <div>
              <div className="text-[11px] text-sky-400 font-medium">
                小遊戲 2 · 背包俄羅斯方塊（6×8 格）
              </div>
              <div className="text-base font-bold text-white">大型防水登山包</div>
            </div>
            <div className="text-right font-mono-num">
              <div className="text-[11px] text-slate-400">淹水倒數</div>
              <div
                className={`text-xl font-bold ${
                  timeLeft <= 10 ? 'text-red-400' : 'text-sky-300'
                }`}
              >
                {timeLeft}s
              </div>
            </div>
          </div>

          <div className="relative p-2.5 bg-[#0e1110] border-2 border-[rgba(148,140,122,0.38)] rounded-xl w-fit">
            <div ref={gridRef} className="grid grid-cols-6 gap-1 touch-none">
              {Array.from({ length: GRID_ROWS }).map((_, r) =>
                Array.from({ length: GRID_COLS }).map((_, c) => {
                  const occ = displayGrid[r][c];
                  const preview = isPreviewCell(r, c);
                  return (
                    <div
                      key={`${r}-${c}`}
                      onPointerDown={(e) => {
                        if (occ) startDragFromGrid(e, occ, r, c);
                      }}
                      className={`w-10 h-10 sm:w-11 sm:h-11 rounded border text-[10px] font-bold flex items-center justify-center transition-colors ${
                        occ
                          ? 'border-white/30 text-white cursor-grab active:cursor-grabbing'
                          : preview
                            ? previewValid
                              ? 'bg-emerald-500/40 border-emerald-400'
                              : 'bg-red-500/40 border-red-400'
                            : 'bg-slate-900/80 border-[rgba(148,140,122,0.28)]'
                      }`}
                      style={
                        occ && !preview
                          ? { backgroundColor: `${occ.color}cc` }
                          : occ && preview
                            ? { backgroundColor: `${occ.color}99` }
                            : undefined
                      }
                      title={occ ? `${occ.name}（拖曳移動或拖出取出）` : '拖曳物品至此放置'}
                    >
                      {occ ? occ.name.slice(0, 2) : ''}
                    </div>
                  );
                }),
              )}
            </div>
          </div>

          {/* Rising water bar */}
          <div className="w-full max-w-[300px] mt-3">
            <div className="flex items-center justify-between text-xs text-sky-300 mb-1">
              <span className="flex items-center gap-1">
                <Waves className="w-3.5 h-3.5" />
                街道洪水水位
              </span>
              <span className="font-mono-num">{waterPct}%</span>
            </div>
            <div className="h-2 bg-slate-900 rounded-full overflow-hidden border border-[rgba(148,140,122,0.28)]">
              <div
                className="h-full bg-gradient-to-r from-sky-600 to-cyan-400 transition-[width] duration-500"
                style={{ width: `${waterPct}%` }}
              />
            </div>
          </div>
        </div>

        {/* Right: Item Tray & Controls */}
        <div className="flex flex-col justify-between gap-3">
          <div>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-bold text-white">
                客廳待打包物資（已裝 {packedCount}/{items.length}）
              </h3>
              <button
                onClick={handleRotate}
                disabled={!activeRotateId}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white/10 hover:bg-white/20 disabled:opacity-40 text-xs font-semibold text-white cursor-pointer"
              >
                <RotateCw className="w-3.5 h-3.5" />
                旋轉 90° (R)
              </button>
            </div>

            <p className="text-xs text-sky-200/90 mb-3">{feedback}</p>

            <div className="grid grid-cols-2 gap-2 max-h-[290px] overflow-y-auto pr-1">
              {items.map((item) => {
                const isSel = selectedId === item.instanceId && !item.placed;
                const isBeingDragged = drag?.instanceId === item.instanceId;
                return (
                  <div
                    key={item.instanceId}
                    className={`p-2.5 rounded-lg border transition-colors ${
                      item.placed
                        ? 'bg-emerald-950/30 border-emerald-500/30'
                        : isSel
                          ? 'bg-sky-500/20 border-sky-400'
                          : 'bg-white/5 border-[rgba(148,140,122,0.28)] hover:border-white/30'
                    } ${isBeingDragged ? 'opacity-45' : ''}`}
                  >
                    <button
                      onPointerDown={(e) => {
                        if (!item.placed) {
                          startDragFromTray(e, item);
                        }
                      }}
                      onClick={() => {
                        if (item.placed) {
                          handleAutoRemove(item.instanceId);
                        }
                      }}
                      className={`w-full text-left ${
                        item.placed
                          ? 'cursor-pointer'
                          : 'cursor-grab active:cursor-grabbing touch-none'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 mb-1.5">
                        <span className="text-xs font-bold text-white truncate">
                          {item.name}
                        </span>
                        {item.placed && (
                          <Trash2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        )}
                      </div>
                      {/* Mini polyomino preview */}
                      <div className="inline-flex flex-col gap-0.5">
                        {item.shape.map((row, ri) => (
                          <div key={ri} className="flex gap-0.5">
                            {row.map((val, ci) => (
                              <div
                                key={ci}
                                className="w-3 h-3 rounded-[2px]"
                                style={{
                                  backgroundColor:
                                    val === 1 ? item.color : 'rgba(255,255,255,0.06)',
                                }}
                              />
                            ))}
                          </div>
                        ))}
                      </div>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          <button
            onClick={() => {
              const packed = items.filter((i) => i.placed);
              soundFX.uiClick();
              onComplete(packed, false);
            }}
            className="w-full py-3 rounded-lg bg-[#c46838] hover:bg-[#d98952] text-[#191007] font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <span>背上背包衝向天台！（已帶 {packedCount} 件）</span>
            <ArrowUpRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Floating drag preview following pointer */}
      {drag && draggingItem && (
        <div
          className="pointer-events-none fixed z-50 flex flex-col gap-1 opacity-90"
          style={{
            left: drag.clientX - drag.grabC * 44 - 20,
            top: drag.clientY - drag.grabR * 44 - 20,
          }}
        >
          {draggingItem.shape.map((row, ri) => (
            <div key={ri} className="flex gap-1">
              {row.map((val, ci) => (
                <div
                  key={ci}
                  className={`w-10 h-10 rounded border flex items-center justify-center text-[10px] font-bold text-white shadow-lg ${
                    val === 1 ? 'border-white/60' : 'border-transparent'
                  }`}
                  style={
                    val === 1
                      ? { backgroundColor: `${draggingItem.color}dd` }
                      : undefined
                  }
                >
                  {val === 1 ? draggingItem.name.slice(0, 2) : ''}
                </div>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
