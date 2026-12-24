import { Backpack, HeartPulse, Shield, Sparkles, Trash2, Wrench, X, Zap } from 'lucide-react';
import {
  ALL_ITEM_TYPES,
  INVENTORY_MAX_SLOTS,
  ITEM_CATALOG,
  canCraftItem,
  canRepairInventoryItem,
} from '../shared/inventory';
import type { InventoryItem, ItemType, ShipHazardState } from '../shared/types';

interface InventoryModalProps {
  open: boolean;
  inventory: InventoryItem[];
  hazards: ShipHazardState | null;
  selfIsDead: boolean;
  onClose: () => void;
  onCraft: (itemType: ItemType) => void;
  onUse: (itemId: string) => void;
  onRepair: (itemId: string) => void;
  onDrop: (itemId: string) => void;
}

function getDurabilityColor(ratio: number): string {
  if (ratio > 0.5) return 'bg-emerald-400';
  if (ratio > 0.25) return 'bg-amber-400';
  return 'bg-rose-500';
}

function getKindIcon(kind: 'weapon' | 'tool' | 'armor' | 'consumable') {
  switch (kind) {
    case 'weapon':
      return <Zap className="h-4 w-4" />;
    case 'armor':
      return <Shield className="h-4 w-4" />;
    case 'consumable':
      return <HeartPulse className="h-4 w-4" />;
    case 'tool':
    default:
      return <Wrench className="h-4 w-4" />;
  }
}

export function InventoryModal({
  open,
  inventory,
  hazards,
  selfIsDead,
  onClose,
  onCraft,
  onUse,
  onRepair,
  onDrop,
}: InventoryModalProps) {
  if (!open) return null;

  const res = hazards?.resources ?? {
    rawOre: 0,
    crystals: 0,
    engineOil: 0,
    supplyCrates: 0,
    rations: 0,
    medkits: 0,
  };
  const ammo = hazards?.ammoCount ?? 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Kho đồ cá nhân"
      onClick={onClose}
    >
      <div
        className="hud-surface flex max-h-[92dvh] w-full max-w-4xl flex-col overflow-hidden rounded-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-slate-700/60 px-4 py-3 sm:px-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-sky-400/50 bg-sky-500/15 text-sky-300">
              <Backpack className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold tracking-wide text-white">
                Kho đồ cá nhân ({inventory.length}/{INVENTORY_MAX_SLOTS})
              </h2>
              <p className="text-xs text-slate-400">
                Vật phẩm bắt đầu trống · Chế tạo & sửa độ bền bằng nguyên liệu toàn tàu
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng kho đồ"
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-700 text-slate-200 hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-slate-700/50 bg-[#0b1322]/75 px-4 py-2 text-[11px] font-semibold font-mono-num sm:px-5">
          <span className="text-slate-400 font-sans">Kho tàu:</span>
          <span className="text-orange-300">Quặng {res.rawOre}</span>
          <span className="text-cyan-300">Tinh thể {res.crystals}</span>
          <span className="text-amber-300">Dầu {res.engineOil}</span>
          <span className="text-sky-300">Tiếp tế {res.supplyCrates}</span>
          <span className="text-lime-300">Lương {res.rations}</span>
          <span className="text-rose-300">Y tế {res.medkits}</span>
          <span className="text-slate-100">Đạn {ammo}</span>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
          {/* 6-slot equipped inventory */}
          <section>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 mb-2.5">
              Đang mang ({inventory.length}/{INVENTORY_MAX_SLOTS} ô)
            </h3>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: INVENTORY_MAX_SLOTS }).map((_, slotIdx) => {
                const item = inventory[slotIdx];
                if (!item) {
                  return (
                    <div
                      key={`empty_${slotIdx}`}
                      className="flex min-h-[108px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-700/80 bg-slate-900/35 px-3 py-4 text-center"
                    >
                      <span className="text-xs font-medium text-slate-500">Ô trống #{slotIdx + 1}</span>
                      <span className="mt-0.5 text-[10px] text-slate-600">Chế tạo vật phẩm bên dưới</span>
                    </div>
                  );
                }

                const meta = ITEM_CATALOG[item.type];
                const ratio = item.maxDurability > 0 ? item.durability / item.maxDurability : 0;
                const needsRepair = item.durability < item.maxDurability;
                const repairCheck = hazards ? canRepairInventoryItem(hazards, item) : { ok: false, reason: 'Chưa sẵn sàng' };

                return (
                  <div
                    key={item.id}
                    data-testid={`inventory-slot-${item.type}`}
                    className="flex flex-col justify-between gap-2 rounded-xl border border-slate-600/70 bg-[#0d1626]/90 p-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-700 bg-slate-900"
                          style={{ color: meta.color }}
                        >
                          {getKindIcon(meta.kind)}
                        </span>
                        <div className="min-w-0">
                          <div className="truncate text-sm font-bold text-white">{meta.name}</div>
                          <div className="text-[10px] text-slate-400">
                            {meta.kind === 'weapon'
                              ? `ST ${meta.damage ?? 1} · Tầm ${meta.range ?? 145}`
                              : meta.kind === 'armor'
                              ? 'Tự giảm 60% ST zombie'
                              : meta.kind === 'consumable'
                              ? 'Vật phẩm hồi phục'
                              : 'Công cụ hỗ trợ'}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDrop(item.id)}
                        disabled={selfIsDead}
                        title="Vứt vật phẩm"
                        aria-label={`Vứt ${meta.name}`}
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-rose-950/60 hover:text-rose-300 disabled:opacity-40"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div>
                      <div className="mb-1 flex items-center justify-between text-[10px] font-semibold">
                        <span className="text-slate-400">Độ bền</span>
                        <span className={`font-mono-num ${ratio <= 0.25 ? 'text-rose-300' : ratio <= 0.5 ? 'text-amber-300' : 'text-emerald-300'}`}>
                          {item.durability}/{item.maxDurability}
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                        <div
                          className={`h-full transition-all ${getDurabilityColor(ratio)}`}
                          style={{ width: `${Math.max(0, Math.min(100, ratio * 100))}%` }}
                        />
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 pt-0.5">
                      {meta.kind === 'consumable' && (
                        <button
                          type="button"
                          onClick={() => onUse(item.id)}
                          disabled={selfIsDead}
                          className="min-h-[34px] flex-1 rounded-lg bg-emerald-500 px-2.5 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
                        >
                          Dùng
                        </button>
                      )}
                      {needsRepair && (
                        <button
                          type="button"
                          onClick={() => onRepair(item.id)}
                          disabled={selfIsDead || !repairCheck.ok}
                          title={repairCheck.reason ?? `Chi phí: ${meta.repairCostLabel}`}
                          className="min-h-[34px] flex-1 rounded-lg border border-sky-400/70 bg-sky-500/20 px-2.5 text-xs font-bold text-sky-200 hover:bg-sky-500/30 disabled:cursor-not-allowed disabled:border-slate-700 disabled:bg-slate-800/70 disabled:text-slate-500"
                        >
                          Sửa ({meta.repairCostLabel})
                        </button>
                      )}
                      {meta.kind !== 'consumable' && !needsRepair && (
                        <span className="text-[10px] font-medium text-emerald-400/90">Đang ở độ bền tối đa</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Crafting bench */}
          <section>
            <div className="mb-2.5 flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-sky-300" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                Chế tạo / Hồi đầy độ bền
              </h3>
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {ALL_ITEM_TYPES.map((itemType) => {
                const meta = ITEM_CATALOG[itemType];
                const existing = inventory.find((i) => i.type === itemType);
                const check = hazards
                  ? canCraftItem(hazards, inventory, itemType)
                  : { ok: false, reason: 'Chưa sẵn sàng' };
                const alreadyMax = existing && existing.durability >= existing.maxDurability;

                return (
                  <div
                    key={itemType}
                    className="flex flex-col justify-between gap-2 rounded-xl border border-slate-700/70 bg-slate-900/65 p-3"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span style={{ color: meta.color }}>{getKindIcon(meta.kind)}</span>
                          <span className="truncate text-sm font-bold text-slate-100">{meta.name}</span>
                        </div>
                        <span className="font-mono-num shrink-0 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-300">
                          Bền {meta.maxDurability}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] leading-snug text-slate-400">{meta.description}</p>
                    </div>

                    <div className="flex flex-col gap-1.5 pt-1">
                      <div className="flex items-center justify-between gap-2 text-[10px]">
                        <span className="text-slate-400">Nguyên liệu:</span>
                        <span className="font-semibold text-amber-200">{meta.costLabel}</span>
                      </div>
                      <button
                        type="button"
                        data-testid={`craft-${itemType}`}
                        disabled={selfIsDead || !check.ok || Boolean(alreadyMax)}
                        onClick={() => onCraft(itemType)}
                        className="min-h-[38px] w-full rounded-lg bg-[#38bdf8] px-3 text-xs font-bold text-[#051320] transition-colors hover:bg-[#7dd3fc] disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500"
                      >
                        {alreadyMax
                          ? 'Đã có (đầy bền)'
                          : existing
                          ? 'Làm mới độ bền'
                          : 'Chế tạo'}
                      </button>
                      {!check.ok && !alreadyMax && check.reason && (
                        <span className="text-[10px] text-rose-300/90">{check.reason}</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
