import { DoorClosed, DoorOpen, Lock, VideoOff, X } from 'lucide-react';
import { ROOMS } from '../shared/shipLayout';
import { LOCKDOWN_SECTORS } from '../shared/voyageSystems';
import type { DoorLockEntry, RoomId } from '../shared/types';

interface DoorControlModalProps {
  open: boolean;
  doorLocks: Partial<Record<RoomId, DoorLockEntry>>;
  nowMs: number;
  powerOutage?: boolean;
  cctvCooldownSec?: number;
  onToggleDoor: (roomId: RoomId, closed: boolean) => void;
  onLockSector?: (rooms: RoomId[]) => void;
  onSabotageCctv?: () => void;
  onClose: () => void;
}

export function DoorControlModal({
  open,
  doorLocks,
  nowMs,
  powerOutage = false,
  cctvCooldownSec = 0,
  onToggleDoor,
  onLockSector,
  onSabotageCctv,
  onClose,
}: DoorControlModalProps) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Bảng điều khiển cửa"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm"
    >
      <div className="flex max-h-[86dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-rose-500/60 bg-[#0d1220]/96 shadow-2xl shadow-rose-950/40">
        <div className="flex items-center justify-between border-b border-slate-700/70 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-rose-500/50 bg-rose-500/15 text-rose-300">
              <Lock className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-white">Điều khiển đóng/mở cửa</h2>
              <p className="text-xs text-slate-400">
                Hồi chiêu đóng cửa: 20s / 1 phòng · Cửa tự mở sau 12s
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng bảng cửa"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-600/70 bg-slate-800/80 text-slate-200 hover:bg-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {(onLockSector || onSabotageCctv) && (
          <div className="space-y-2 border-b border-slate-700/60 bg-rose-950/25 px-4 py-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-rose-200">
                {powerOutage
                  ? '⚡ Tàu đang mất điện — có thể khóa cụm & cắt Camera!'
                  : 'Khóa liên phòng theo khu vực (cần mất điện để cắt Camera)'}
              </span>
              {onSabotageCctv && (
                <button
                  type="button"
                  disabled={!powerOutage || cctvCooldownSec > 0}
                  onClick={onSabotageCctv}
                  className="flex items-center gap-1.5 rounded-lg bg-fuchsia-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-fuchsia-500 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400"
                >
                  <VideoOff className="h-3.5 w-3.5" />
                  {cctvCooldownSec > 0 ? `Cắt Camera (${cctvCooldownSec}s)` : 'Cắt nguồn Camera'}
                </button>
              )}
            </div>
            {onLockSector && (
              <div className="flex flex-wrap gap-1.5">
                {LOCKDOWN_SECTORS.map((sec) => (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => onLockSector(sec.rooms)}
                    className="rounded-lg border border-rose-400/50 bg-rose-950/60 px-2.5 py-1 text-[11px] font-semibold text-rose-100 hover:bg-rose-900"
                  >
                    {sec.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 gap-2 overflow-y-auto p-4 sm:grid-cols-2 lg:grid-cols-3">
          {ROOMS.map((room) => {
            const entry = doorLocks[room.id];
            const isClosed = Boolean(entry?.closed && nowMs < entry.closedUntil);
            const openLeftSec = isClosed && entry ? Math.max(0, Math.ceil((entry.closedUntil - nowMs) / 1000)) : 0;
            const cooldownLeftSec =
              entry && nowMs < entry.cooldownUntil
                ? Math.max(0, Math.ceil((entry.cooldownUntil - nowMs) / 1000))
                : 0;
            const canClose = !isClosed && cooldownLeftSec === 0;

            return (
              <div
                key={room.id}
                className={`flex flex-col justify-between gap-2 rounded-xl border p-3 ${
                  isClosed
                    ? 'border-rose-500/70 bg-rose-950/35'
                    : cooldownLeftSec > 0
                    ? 'border-amber-500/40 bg-slate-900/80'
                    : 'border-slate-700/70 bg-slate-900/65'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="truncate text-sm font-semibold text-white">
                      {room.shortName}
                    </span>
                    {isClosed ? (
                      <span className="font-mono-num shrink-0 rounded bg-rose-500/25 px-1.5 py-0.5 text-[10px] font-bold text-rose-200">
                        Đóng ({openLeftSec}s)
                      </span>
                    ) : cooldownLeftSec > 0 ? (
                      <span className="font-mono-num shrink-0 rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-200">
                        Hồi {cooldownLeftSec}s
                      </span>
                    ) : (
                      <span className="shrink-0 rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-200">
                        Mở
                      </span>
                    )}
                  </div>
                </div>

                {isClosed ? (
                  <button
                    type="button"
                    onClick={() => onToggleDoor(room.id, false)}
                    className="flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs font-bold text-white transition-colors hover:bg-emerald-500"
                  >
                    <DoorOpen className="h-4 w-4" />
                    Mở cửa ngay
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={!canClose}
                    onClick={() => onToggleDoor(room.id, true)}
                    className="flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg bg-rose-600 px-3 text-xs font-bold text-white transition-colors hover:bg-rose-500 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400"
                  >
                    <DoorClosed className="h-4 w-4" />
                    {cooldownLeftSec > 0 ? `Hồi chiêu (${cooldownLeftSec}s)` : 'Đóng cửa'}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
