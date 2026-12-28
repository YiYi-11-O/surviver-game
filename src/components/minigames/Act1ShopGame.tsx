import { useEffect, useMemo, useState } from 'react';
import {
  Armchair,
  Beer,
  Droplet,
  Droplets,
  Gamepad2,
  HeartPulse,
  Package,
  Plus,
  Shield,
  ShoppingCart,
  Trophy,
  Utensils,
  Wrench,
  Zap,
} from 'lucide-react';
import { soundFX } from '../../game/audio';
import { SHOP_ITEMS } from '../../game/data';
import type { DifficultyMode, ShopItem } from '../../game/types';

function ItemIcon({ name, className }: { name: string; className?: string }) {
  switch (name) {
    case 'droplets':
      return <Droplets className={className} />;
    case 'droplet':
      return <Droplet className={className} />;
    case 'package':
      return <Package className={className} />;
    case 'utensils':
      return <Utensils className={className} />;
    case 'heart-pulse':
      return <HeartPulse className={className} />;
    case 'shield':
      return <Shield className={className} />;
    case 'zap':
      return <Zap className={className} />;
    case 'wrench':
      return <Wrench className={className} />;
    case 'plus':
      return <Plus className={className} />;
    case 'gamepad-2':
      return <Gamepad2 className={className} />;
    case 'beer':
      return <Beer className={className} />;
    case 'trophy':
      return <Trophy className={className} />;
    case 'armchair':
      return <Armchair className={className} />;
    default:
      return <Package className={className} />;
  }
}

interface Act1ShopGameProps {
  difficulty: DifficultyMode;
  freezeTimers: boolean;
  infiniteBudget: boolean;
  startingBudget?: number;
  budgetSourceLabel?: string;
  onComplete: (cart: ShopItem[], remainingBudget: number) => void;
}

export function Act1ShopGame({
  difficulty,
  freezeTimers,
  infiniteBudget,
  startingBudget = 5020,
  budgetSourceLabel,
  onComplete,
}: Act1ShopGameProps) {
  const initialTime = 80;
  const MAX_TOTAL_BUDGET = 5020;
  const initialBudget = infiniteBudget
    ? 99999
    : Math.min(MAX_TOTAL_BUDGET, Math.max(0, startingBudget));
  const [timeLeft, setTimeLeft] = useState(initialTime);
  const [budget, setBudget] = useState(initialBudget);
  const [cart, setCart] = useState<ShopItem[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const [finished, setFinished] = useState(false);

  // Double list for seamless infinite scrolling feed
  const feed = useMemo(() => {
    const shuffled = [...SHOP_ITEMS];
    return [...shuffled, ...shuffled];
  }, []);

  useEffect(() => {
    if (finished || freezeTimers) return;
    const t = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(t);
          setFinished(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(t);
  }, [finished, freezeTimers]);

  useEffect(() => {
    if (finished) {
      onComplete(cart, budget);
    }
  }, [finished, cart, budget, onComplete]);

  const handleBuy = (item: ShopItem) => {
    if (finished) return;
    if (!infiniteBudget && budget < item.price) {
      soundFX.errorBeep();
      setToast('餘額不足！無法購買 ' + item.name);
      return;
    }
    if (!infiniteBudget) setBudget((b) => b - item.price);
    setCart((c) => [...c, item]);
    soundFX.buyItem(false);
    setToast(`已加入購物車：${item.name}`);
  };

  const handleUndo = (idx: number) => {
    const target = cart[idx];
    if (!target) return;
    setCart((c) => c.filter((_, i) => i !== idx));
    if (!infiniteBudget) setBudget((b) => b + target.price);
    soundFX.uiClick();
  };

  return (
    <div className="fixed inset-0 z-30 flex justify-center overflow-y-auto overscroll-y-contain p-4 pt-28 pb-6 bg-black/45">
      <div className="my-auto w-full max-w-[920px] grid grid-cols-1 md:grid-cols-[1.15fr_0.85fr] gap-4">
        {/* Mobile Phone Store Feed */}
        <div className="flex flex-col bg-[#111514] border-2 border-[rgba(148,140,122,0.38)] rounded-md overflow-hidden shadow-2xl max-h-[76vh]">
          <div className="px-4 py-3 bg-[#181c1a] border-b border-[rgba(148,140,122,0.28)] flex items-center justify-between">
            <div>
              <div className="text-[11px] text-amber-400 font-medium">
                小遊戲 1 · 網購手速大作戰
              </div>
              <div className="text-base font-bold text-white">極速末日囤貨商城</div>
            </div>
            <div className="text-right font-mono-num">
              <div className="text-[11px] text-slate-400">剩餘時間</div>
              <div
                className={`text-xl font-bold ${
                  timeLeft <= 7 ? 'text-red-400' : 'text-amber-400'
                }`}
              >
                {timeLeft}s
              </div>
            </div>
          </div>

          <div className="px-4 py-2 bg-[#111514] border-b border-[rgba(148,140,122,0.28)] flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-slate-300">
              可用資金：
              <strong className="font-mono-num text-emerald-400 text-sm ml-1">
                ${infiniteBudget ? '∞' : budget.toLocaleString()}
              </strong>
              {!infiniteBudget && budgetSourceLabel && (
                <span className="text-slate-400 ml-2 font-mono-num">
                  · {budgetSourceLabel}
                </span>
              )}
            </span>
            <span className="text-slate-400">滑鼠移上列表可暫停滾動</span>
          </div>

          {/* Auto-scrolling product list */}
          <div className="relative flex-1 overflow-y-auto px-3 py-2">
            <div className="space-y-2 animate-shop-scroll">
              {feed.map((item, index) => {
                const canAfford = infiniteBudget || budget >= item.price;
                return (
                  <div
                    key={`${item.id}-${index}`}
                    className="flex items-center justify-between gap-3 p-2.5 rounded-lg bg-[#181c1a] border border-[rgba(148,140,122,0.28)] hover:border-amber-400/60 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0 bg-white/10 text-slate-200">
                        <ItemIcon name={item.icon} className="w-5 h-5" />
                      </div>
                      <span className="text-sm font-bold text-white truncate">
                        {item.name}
                      </span>
                    </div>

                    <button
                      onClick={() => handleBuy(item)}
                      disabled={!canAfford}
                      className={`px-3 py-1.5 rounded-md font-mono-num text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                        canAfford
                          ? 'bg-[#c46838] hover:bg-[#d98952] text-[#191007]'
                          : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                      }`}
                    >
                      ${item.price} 搶購
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {toast && (
            <div className="px-4 py-2 text-xs text-center bg-amber-500/15 text-amber-200 border-t border-amber-500/30">
              {toast}
            </div>
          )}
        </div>

        {/* Cart Summary & Checkout */}
        <div className="flex flex-col bg-[#111514]/95 border border-[rgba(148,140,122,0.34)] rounded-md p-4 max-h-[76vh]">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <ShoppingCart className="w-4 h-4 text-amber-400" />
              <h3 className="text-sm font-bold text-white">已搶購物資（{cart.length} 件）</h3>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto space-y-1.5 pr-1">
            {cart.length === 0 ? (
              <div className="h-36 flex items-center justify-center text-xs text-slate-500 text-center px-4">
                點擊左側商品加入購物車。
              </div>
            ) : (
              cart.map((c, idx) => (
                <div
                  key={`${c.id}-${idx}`}
                  className="flex items-center justify-between px-3 py-2 rounded-lg bg-white/5 border border-[rgba(148,140,122,0.28)] text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-2 h-2 rounded-sm shrink-0 bg-slate-400" />
                    <span className="text-slate-100 truncate">{c.name}</span>
                  </div>
                  <button
                    onClick={() => handleUndo(idx)}
                    className="text-slate-400 hover:text-red-400 ml-2 whitespace-nowrap cursor-pointer"
                  >
                    退貨 ${c.price}
                  </button>
                </div>
              ))
            )}
          </div>

          <button
            onClick={() => {
              soundFX.uiClick();
              setFinished(true);
            }}
            className="mt-4 w-full py-3 rounded-lg bg-[#c46838] hover:bg-[#d98952] text-[#191007] font-bold text-sm transition-colors cursor-pointer"
          >
            立即結帳，等待天降物資（剩 {timeLeft}s）
          </button>
        </div>
      </div>
    </div>
  );
}
