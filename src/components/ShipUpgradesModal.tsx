import { useState } from 'react';
import { Coins, Shield, Sparkles, Wind, Wrench, X } from 'lucide-react';
import {
  DEFENSE_CATALOG,
  DEFENSE_PROTECTED_ROOMS,
  FOG_COST_CRYSTALS,
  FOG_COST_OXYGEN,
  UPGRADE_CATALOG,
  UPGRADE_MAX_LEVEL,
  canActivateFog,
  canPlaceDefense,
  canPurchaseUpgrade,
  createInitialUpgrades,
  getUpgradeCost,
} from '../shared/enhancements';
import {
  PERSONAL_UPGRADE_CATALOG,
  PORTABLE_MEDKIT_COST,
  createInitialPersonalUpgrades,
  getPersonalUpgradeCost,
  type PersonalUpgradeKey,
  type PersonalUpgrades,
} from '../shared/features';
import { getRoomById } from '../shared/shipLayout';
import { getShipResources } from '../shared/shipHazards';
import type { DefenseKind, RoomId, ShipHazardState, ShipUpgrades } from '../shared/types';

interface ShipUpgradesModalProps {
  open: boolean;
  onClose: () => void;
  hazards: ShipHazardState | null;
  currentRoomId: RoomId | null;
  selfIsDead: boolean;
  selfCredits?: number;
  personalUpgrades?: PersonalUpgrades;
  onUpgradeShip: (upgrade: keyof ShipUpgrades) => void;
  onPlaceDefense: (kind: DefenseKind, roomId: RoomId) => void;
  onActivateFog: (roomId: RoomId) => void;
  onBuyPersonalUpgrade?: (key: PersonalUpgradeKey | 'medkit') => void;
}

const UPGRADE_KEYS: (keyof ShipUpgrades)[] = [
  'backupBattery',
  'moveSpeed',
  'oxygenRegen',
  'flashlightBoost',
];

export function ShipUpgradesModal({
  open,
  onClose,
  hazards,
  currentRoomId,
  selfIsDead,
  selfCredits = 0,
  personalUpgrades,
  onUpgradeShip,
  onPlaceDefense,
  onActivateFog,
  onBuyPersonalUpgrade,
}: ShipUpgradesModalProps) {
  const [tab, setTab] = useState<'upgrades' | 'personal' | 'defense'>('upgrades');
  const [selectedRoom, setSelectedRoom] = useState<RoomId>('electrical');

  if (!open || !hazards) return null;

  const res = getShipResources(hazards);
  const upgrades = hazards.upgrades ?? createInitialUpgrades();
  const defenses = hazards.defenses ?? [];
  const activeRoom: RoomId =
    currentRoomId && DEFENSE_PROTECTED_ROOMS.includes(currentRoomId)
      ? currentRoomId
      : selectedRoom;
  const fogTargetRoom: RoomId = currentRoomId ?? activeRoom;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/75 p-3 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="hud-surface flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl p-4 sm:p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex shrink-0 items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Wrench className="h-5 w-5 text-amber-300" />
            <div>
              <h2 className="font-display text-lg font-bold tracking-wide text-slate-100">
                NÂNG CẤP & PHÒNG THỦ TÀU K-8
              </h2>
              <p className="font-mono text-xs text-slate-300">
                Quặng: <span className="text-amber-300">{res.rawOre}</span> · Tinh thể:{' '}
                <span className="text-cyan-300">{res.crystals}</span> · Kiện:{' '}
                <span className="text-emerald-300">{res.supplyCrates}</span> · O₂:{' '}
                <span className="text-sky-300">{Math.round(hazards?.oxygenLevel ?? 100)}%</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-700 bg-slate-800/80 p-1.5 text-slate-300 hover:border-amber-400/50 hover:text-white"
            aria-label="Đóng"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mb-3 flex shrink-0 flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setTab('upgrades')}
            className={`flex-1 rounded-xl border px-3 py-2 text-xs font-semibold transition sm:text-sm ${
              tab === 'upgrades'
                ? 'border-cyan-400/70 bg-cyan-500/20 text-cyan-200'
                : 'border-slate-700 bg-slate-900/70 text-slate-400 hover:text-slate-200'
            }`}
          >
            <Sparkles className="mr-1.5 inline h-4 w-4" />
            Nâng cấp tàu
          </button>
          <button
            type="button"
            onClick={() => setTab('personal')}
            className={`flex-1 rounded-xl border px-3 py-2 text-xs font-semibold transition sm:text-sm ${
              tab === 'personal'
                ? 'border-emerald-400/70 bg-emerald-500/20 text-emerald-200'
                : 'border-slate-700 bg-slate-900/70 text-slate-400 hover:text-slate-200'
            }`}
          >
            <Coins className="mr-1.5 inline h-4 w-4" />
            Cá nhân ({selfCredits}🪙)
          </button>
          <button
            type="button"
            onClick={() => setTab('defense')}
            className={`flex-1 rounded-xl border px-3 py-2 text-xs font-semibold transition sm:text-sm ${
              tab === 'defense'
                ? 'border-amber-400/70 bg-amber-500/20 text-amber-200'
                : 'border-slate-700 bg-slate-900/70 text-slate-400 hover:text-slate-200'
            }`}
          >
            <Shield className="mr-1.5 inline h-4 w-4" />
            Phòng thủ
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto pr-0.5">
        {tab === 'upgrades' ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {UPGRADE_KEYS.map((key) => {
              const meta = UPGRADE_CATALOG[key];
              const lv = upgrades[key] ?? 0;
              const cost = getUpgradeCost(upgrades, key);
              const check = canPurchaseUpgrade(hazards, key);
              return (
                <div
                  key={key}
                  className="flex flex-col justify-between rounded-xl border border-slate-700/70 bg-slate-900/70 p-3"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-100">{meta.name}</span>
                      <span className="font-mono text-xs text-cyan-300">
                        Lv.{lv}/{UPGRADE_MAX_LEVEL}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-400">{meta.desc}</p>
                    <div className="mt-2 flex gap-1">
                      {Array.from({ length: UPGRADE_MAX_LEVEL }).map((_, i) => (
                        <div
                          key={i}
                          className={`h-1.5 flex-1 rounded-full ${
                            i < lv ? 'bg-cyan-400' : 'bg-slate-700'
                          }`}
                        />
                      ))}
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={selfIsDead || !check.ok || lv >= UPGRADE_MAX_LEVEL}
                    onClick={() => onUpgradeShip(key)}
                    className="mt-3 w-full rounded-lg border border-cyan-500/50 bg-cyan-500/20 px-3 py-1.5 text-xs font-semibold text-cyan-100 transition hover:bg-cyan-500/30 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    {lv >= UPGRADE_MAX_LEVEL
                      ? 'Đã tối đa'
                      : `Nâng cấp (${cost?.rawOre ?? 0} Quặng · ${cost?.crystals ?? 0} Tinh thể)`}
                  </button>
                </div>
              );
            })}
          </div>
        ) : tab === 'personal' ? (
          <div className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {(Object.keys(PERSONAL_UPGRADE_CATALOG) as PersonalUpgradeKey[]).map((key) => {
                const meta = PERSONAL_UPGRADE_CATALOG[key];
                const upg = { ...createInitialPersonalUpgrades(), ...(personalUpgrades ?? {}) };
                const lv = upg[key] ?? 0;
                const cost = getPersonalUpgradeCost(upg, key);
                const maxed = lv >= meta.maxLv;
                return (
                  <div
                    key={key}
                    className="flex flex-col justify-between rounded-xl border border-slate-700/70 bg-slate-900/70 p-3"
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-slate-100">
                          {meta.icon} {meta.name}
                        </span>
                        <span className="font-mono text-xs text-emerald-300">
                          Lv.{lv}/{meta.maxLv}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-400">{meta.desc}</p>
                      <div className="mt-2 flex gap-1">
                        {Array.from({ length: meta.maxLv }).map((_, i) => (
                          <div
                            key={i}
                            className={`h-1.5 flex-1 rounded-full ${
                              i < lv ? 'bg-emerald-400' : 'bg-slate-700'
                            }`}
                          />
                        ))}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={selfIsDead || maxed || selfCredits < cost || !onBuyPersonalUpgrade}
                      onClick={() => onBuyPersonalUpgrade?.(key)}
                      className="mt-3 w-full rounded-lg border border-emerald-500/50 bg-emerald-500/20 px-3 py-1.5 text-xs font-semibold text-emerald-100 transition hover:bg-emerald-500/30 disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      {maxed ? 'Đã tối đa' : `Mua nâng cấp (${cost}🪙)`}
                    </button>
                  </div>
                );
              })}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-500/35 bg-rose-950/25 p-3">
              <div>
                <div className="font-semibold text-rose-200">🩹 Túi y tế cầm tay</div>
                <p className="text-xs text-slate-300">Hồi ngay +40 HP, +25 Thể lực và +6 Tinh thần.</p>
              </div>
              <button
                type="button"
                disabled={selfIsDead || selfCredits < PORTABLE_MEDKIT_COST || !onBuyPersonalUpgrade}
                onClick={() => onBuyPersonalUpgrade?.('medkit')}
                className="rounded-lg border border-rose-400/60 bg-rose-500/25 px-3 py-2 text-xs font-semibold text-rose-100 transition hover:bg-rose-500/35 disabled:cursor-not-allowed disabled:opacity-45"
              >
                Dùng ngay ({PORTABLE_MEDKIT_COST}🪙)
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-300">
                Chọn phòng bảo vệ / đặt công trình
              </label>
              <div className="flex flex-wrap gap-1.5">
                {DEFENSE_PROTECTED_ROOMS.map((rid) => {
                  const room = getRoomById(rid);
                  const active = activeRoom === rid;
                  return (
                    <button
                      key={rid}
                      type="button"
                      onClick={() => setSelectedRoom(rid)}
                      className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                        active
                          ? 'border-amber-400/70 bg-amber-500/20 text-amber-200'
                          : 'border-slate-700 bg-slate-900/70 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {room?.shortName ?? rid}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {(['barricade', 'turret'] as DefenseKind[]).map((kind) => {
                const meta = DEFENSE_CATALOG[kind];
                const check = canPlaceDefense(hazards, kind);
                const defenseDesc =
                  kind === 'turret'
                    ? 'Tự động bắn zombie trong tầm 240px để bảo vệ phòng trọng yếu.'
                    : 'Chắn cửa và giữ chân zombie trước khi tràn vào phòng.';
                return (
                  <div
                    key={kind}
                    className="rounded-xl border border-slate-700/70 bg-slate-900/70 p-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-100">{meta.name}</span>
                      <span className="font-mono text-xs text-amber-300">HP {meta.maxHp}</span>
                    </div>
                    <p className="mt-1 text-xs text-slate-400">{defenseDesc}</p>
                    <button
                      type="button"
                      disabled={selfIsDead || !check.ok}
                      onClick={() => onPlaceDefense(kind, activeRoom)}
                      className="mt-3 w-full rounded-lg border border-amber-500/50 bg-amber-500/20 px-3 py-1.5 text-xs font-semibold text-amber-100 transition hover:bg-amber-500/30 disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      Đặt tại {getRoomById(activeRoom)?.shortName ?? activeRoom} ({meta.costLabel})
                    </button>
                  </div>
                );
              })}
            </div>

            <div className="rounded-xl border border-cyan-500/35 bg-cyan-950/30 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5 font-semibold text-cyan-200">
                    <Wind className="h-4 w-4" />
                    Phun sương khử trùng toàn phòng
                  </div>
                  <p className="mt-0.5 text-xs text-slate-300">
                    Làm chậm zombie 58% trong {getRoomById(fogTargetRoom)?.shortName ?? fogTargetRoom} suốt 35 giây.
                    Tốn {FOG_COST_CRYSTALS} Tinh thể & {FOG_COST_OXYGEN}% O₂.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={selfIsDead || !hazards || !canActivateFog(hazards, fogTargetRoom).ok}
                  onClick={() => onActivateFog(fogTargetRoom)}
                  className="rounded-lg border border-cyan-400/60 bg-cyan-500/25 px-3 py-2 text-xs font-semibold text-cyan-100 transition hover:bg-cyan-500/35 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  Kích hoạt phun sương
                </button>
              </div>
              {defenses.length > 0 && (
                <p className="mt-2 font-mono text-[11px] text-slate-400">
                  Công trình đang hoạt động: {defenses.length} ({defenses.map((d) => `${d.kind === 'turret' ? 'Ụ' : 'Rào'}·${getRoomById(d.roomId)?.shortName ?? d.roomId}`).join(', ')})
                </p>
              )}
            </div>
          </div>
        )}
        </div>
      </div>
    </div>
  );
}
