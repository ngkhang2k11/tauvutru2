import { Coins, UtensilsCrossed, X } from 'lucide-react';
import { CANTEEN_MENU, type CanteenItem } from '../shared/jobs';
import type { CrewJobId, PlayerVitals, RoomId, ShipResources } from '../shared/types';

interface DiningShopModalProps {
  open: boolean;
  credits: number;
  selfJob?: CrewJobId;
  selfVitals: PlayerVitals;
  currentRoomId: RoomId | null;
  resources?: ShipResources;
  onBuyFood: (itemId: string) => void;
  onChefCook?: () => void;
  onClose: () => void;
}

export function DiningShopModal({
  open,
  credits,
  selfJob,
  selfVitals,
  currentRoomId,
  resources,
  onBuyFood,
  onChefCook,
  onClose,
}: DiningShopModalProps) {
  if (!open) return null;

  const isInsideDining = currentRoomId === 'dining';
  const isChef = selfJob === 'chef';
  const cookedMeals = resources?.cookedMeals ?? 0;
  const rations = resources?.rations ?? 0;
  const medkits = resources?.medkits ?? 0;

  const renderBadges = (item: CanteenItem) => {
    const parts: { label: string; cls: string }[] = [];
    if (item.mealCost && item.mealCost > 0) {
      parts.push({
        label: `-${item.mealCost} Suất ăn`,
        cls: cookedMeals >= item.mealCost
          ? 'text-orange-200 border-orange-400/40 bg-orange-500/15'
          : 'text-rose-200 border-rose-400/50 bg-rose-500/20',
      });
    }
    if (item.medkitCost && item.medkitCost > 0) {
      parts.push({
        label: `-${item.medkitCost} Bộ y tế`,
        cls: medkits >= item.medkitCost
          ? 'text-rose-200 border-rose-400/40 bg-rose-500/15'
          : 'text-rose-200 border-rose-400/60 bg-rose-500/25',
      });
    }
    if (item.hunger > 0) parts.push({ label: `+${item.hunger} No`, cls: 'text-amber-300 border-amber-400/30 bg-amber-500/10' });
    if (item.hp > 0) parts.push({ label: `+${item.hp} HP`, cls: 'text-emerald-300 border-emerald-400/30 bg-emerald-500/10' });
    if (item.stamina > 0) parts.push({ label: `+${item.stamina} Lực`, cls: 'text-sky-300 border-sky-400/30 bg-sky-500/10' });
    if (item.morale > 0) parts.push({ label: `+${item.morale} Tinh thần`, cls: 'text-violet-300 border-violet-400/30 bg-violet-500/10' });
    if (item.antivirusCharges) {
      parts.push({ label: `+${item.antivirusCharges} Kháng virus`, cls: 'text-lime-300 border-lime-400/30 bg-lime-500/10' });
    }
    if (item.grantInventoryItem) {
      parts.push({
        label: '🎒 Cất vào túi đồ [I]',
        cls: 'text-cyan-200 border-cyan-400/45 bg-cyan-500/15',
      });
    }
    return parts;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 backdrop-blur-sm">
      <div className="flex max-h-[90dvh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-amber-400/35 bg-[#0B1220]/96 shadow-2xl">
        <div className="flex items-center justify-between gap-3 border-b border-white/10 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-amber-400/40 bg-amber-500/15 text-amber-300">
              <UtensilsCrossed className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold uppercase tracking-wide text-white sm:text-lg">
                Căng tin Tàu K-8
              </h2>
              <p className="text-[11px] text-slate-300">
                Tự cung tự cấp: Đầu bếp phải nấu từ Lương thực thành Suất ăn mới có đồ bán
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="font-mono-num flex items-center gap-1.5 rounded-xl border border-amber-400/45 bg-amber-500/15 px-3 py-1.5 text-sm font-bold text-amber-200">
              <Coins className="h-4 w-4 text-amber-300" />
              <span>{credits}</span>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white"
              aria-label="Đóng"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {!isInsideDining && (
          <div className="border-b border-amber-400/25 bg-amber-950/50 px-5 py-2 text-xs font-semibold text-amber-200">
            Hãy di chuyển vào <strong>Phòng nấu ăn (Căng tin)</strong> để thanh toán và nhận đồ ăn!
          </div>
        )}

        <div className="grid grid-cols-3 gap-2 border-b border-white/10 bg-orange-950/25 px-5 py-2 text-center text-[11px]">
          <div>
            <span className="text-slate-300">🍱 Suất ăn sẵn</span>
            <div className={`font-mono-num font-bold ${cookedMeals > 0 ? 'text-orange-300' : 'text-rose-400'}`}>
              {cookedMeals}
            </div>
          </div>
          <div>
            <span className="text-slate-300">🌾 Lương thực thô</span>
            <div className={`font-mono-num font-bold ${rations > 0 ? 'text-lime-300' : 'text-rose-400'}`}>
              {rations}
            </div>
          </div>
          <div>
            <span className="text-slate-300">🩺 Bộ y tế kho</span>
            <div className={`font-mono-num font-bold ${medkits > 0 ? 'text-emerald-300' : 'text-rose-400'}`}>
              {medkits}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-4 gap-2 border-b border-white/10 bg-black/25 px-5 py-2 text-center text-[11px]">
          <div>
            <span className="text-slate-400">Độ no</span>
            <div className="font-mono-num font-bold text-amber-300">{Math.round(selfVitals.hunger)}%</div>
          </div>
          <div>
            <span className="text-slate-400">Máu</span>
            <div className="font-mono-num font-bold text-emerald-300">{Math.round(selfVitals.hp)}%</div>
          </div>
          <div>
            <span className="text-slate-400">Thể lực</span>
            <div className="font-mono-num font-bold text-sky-300">{Math.round(selfVitals.stamina)}%</div>
          </div>
          <div>
            <span className="text-slate-400">Tinh thần</span>
            <div className="font-mono-num font-bold text-violet-300">{Math.round(selfVitals.morale ?? 85)}%</div>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          {credits < 22 && (
            <div className="mb-3 rounded-lg border border-amber-400/50 bg-amber-950/50 px-3 py-2 text-[11px] font-semibold text-amber-200">
              💸 Sắp hết tiền lương? Đồng đội (kể cả AI) có thể tự động chuyển khoản hỗ trợ bạn, hoặc bạn bè có thể bấm <strong>+20 / +50</strong> cạnh tên bạn trong bảng <strong>Thành viên</strong>.
            </div>
          )}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {CANTEEN_MENU.map((item) => {
              const needMeals = item.mealCost ?? 0;
              const needMedkits = item.medkitCost ?? 0;
              const missingMeals = needMeals > 0 && cookedMeals < needMeals;
              const missingMedkits = needMedkits > 0 && medkits < needMedkits;
              const canAfford = credits >= item.price;
              const disabled = !isInsideDining || missingMeals || missingMedkits || !canAfford;
              return (
                <div
                  key={item.id}
                  className="flex flex-col justify-between rounded-xl border border-white/10 bg-white/[0.03] p-3.5"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-2xl leading-none">{item.icon}</span>
                        <span className="font-display text-sm font-bold text-white">{item.name}</span>
                      </div>
                      <span className="font-mono-num shrink-0 rounded-lg border border-amber-400/35 bg-amber-500/15 px-2 py-0.5 text-xs font-bold text-amber-200">
                        {item.price} 🪙
                      </span>
                    </div>
                    <p className="mt-1.5 text-[11px] text-slate-300">{item.description}</p>
                    <div className="mt-2 flex flex-wrap gap-1">
                      {renderBadges(item).map((b) => (
                        <span
                          key={b.label}
                          className={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${b.cls}`}
                        >
                          {b.label}
                        </span>
                      ))}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => onBuyFood(item.id)}
                    className={`mt-3 w-full rounded-xl py-2 text-xs font-bold transition ${
                      disabled
                        ? 'cursor-not-allowed bg-slate-800/80 text-slate-500'
                        : 'bg-amber-400 text-slate-950 hover:bg-amber-300 active:scale-[0.99]'
                    }`}
                  >
                    {!isInsideDining
                      ? 'Vào Phòng nấu ăn để mua'
                      : missingMeals
                      ? 'Hết suất · Chờ Đầu bếp'
                      : missingMedkits
                      ? 'Hết Bộ y tế'
                      : !canAfford
                      ? `Thiếu ${item.price - credits} 🪙`
                      : item.grantInventoryItem
                      ? `Mua cất vào túi (${item.price} 🪙)`
                      : `Mua ngay (${item.price} 🪙)`}
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-[#080E1A] px-5 py-3">
          {isChef && onChefCook && isInsideDining ? (
            <button
              type="button"
              disabled={rations < 1}
              onClick={onChefCook}
              className={`rounded-xl border px-3.5 py-1.5 text-xs font-bold transition ${
                rations < 1
                  ? 'cursor-not-allowed border-slate-700 bg-slate-800/70 text-slate-500'
                  : 'border-yellow-300/60 bg-yellow-500/20 text-yellow-200 hover:bg-yellow-500/30'
              }`}
            >
              {rations < 1
                ? 'Thiếu Lương thực · Chờ Thủy canh/Tiếp tế'
                : '🍳 Nấu mẻ bếp (-1 Lương → +3 suất ăn · +40🪙)'}
            </button>
          ) : (
            <div className="text-[11px] text-slate-400">
              {cookedMeals === 0
                ? 'Bếp đang trống — cần Thủy canh/Tiếp tế gom Lương thực rồi Đầu bếp nấu ra suất ăn!'
                : 'Làm đúng chuyên ngành để kiếm lương 🪙 và nhận 50% doanh thu khi là Đầu bếp.'}
            </div>
          )}
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-white/15 bg-white/10 px-4 py-1.5 text-xs font-semibold text-white hover:bg-white/20"
          >
            Đóng [Esc]
          </button>
        </div>
      </div>
    </div>
  );
}
