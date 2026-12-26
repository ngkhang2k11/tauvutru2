import { Coins, ShoppingCart, X } from 'lucide-react';
import {
  BLACK_MARKET_CATALOG,
  getBlackMarketCost,
  type BlackMarketKey,
  type BlackMarketLevels,
} from '../shared/dailyAndBlackMarket';

interface BlackMarketModalProps {
  open: boolean;
  onClose: () => void;
  coins: number;
  levels: BlackMarketLevels;
  onUpgrade: (key: BlackMarketKey) => void;
}

export function BlackMarketModal({
  open,
  onClose,
  coins,
  levels,
  onUpgrade,
}: BlackMarketModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/80 p-3 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="hud-surface flex max-h-[88dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-fuchsia-400/40 shadow-2xl">
        <div className="flex shrink-0 items-center justify-between border-b border-slate-700/70 px-4 py-3">
          <div className="flex items-center gap-2">
            <ShoppingCart className="h-5 w-5 text-fuchsia-300" />
            <div>
              <h2 className="font-display text-base font-bold text-white">Chợ Đen Vũ Trụ</h2>
              <p className="text-[11px] text-slate-400">Nâng cấp vũ khí & thiết bị sinh tồn bằng xu vinh danh</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 rounded-lg border border-amber-400/40 bg-amber-950/50 px-2.5 py-1 font-mono text-xs font-bold text-amber-300">
              <Coins className="h-3.5 w-3.5" />
              {coins}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 space-y-2.5 overflow-y-auto p-4">
          {BLACK_MARKET_CATALOG.map((item) => {
            const lv = levels[item.key] ?? 0;
            const maxed = lv >= item.maxLv;
            const cost = getBlackMarketCost(item.key, lv);
            const canAfford = coins >= cost;
            return (
              <div
                key={item.key}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-700/80 bg-slate-900/70 p-3"
              >
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <span className="text-2xl shrink-0">{item.icon}</span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-xs font-bold text-white">{item.name}</span>
                      <span className="rounded bg-fuchsia-500/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-fuchsia-200">
                        Lv.{lv}/{item.maxLv}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400">{item.desc}</p>
                    <div className="mt-1 flex items-center gap-1">
                      {Array.from({ length: item.maxLv }).map((_, i) => (
                        <span
                          key={i}
                          className={`h-1.5 w-5 rounded-full ${i < lv ? 'bg-fuchsia-400' : 'bg-slate-700'}`}
                        />
                      ))}
                      {lv > 0 && (
                        <span className="ml-1.5 text-[10px] font-semibold text-emerald-300">
                          {item.perkLabel(lv)}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={maxed || !canAfford}
                  onClick={() => onUpgrade(item.key)}
                  className={`shrink-0 rounded-lg px-3 py-2 text-xs font-bold transition-colors ${
                    maxed
                      ? 'bg-emerald-950/60 text-emerald-300 border border-emerald-500/40'
                      : canAfford
                        ? 'bg-fuchsia-500 text-white hover:bg-fuchsia-400'
                        : 'bg-slate-800 text-slate-500'
                  }`}
                >
                  {maxed ? 'Tối đa' : `${cost} xu`}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
