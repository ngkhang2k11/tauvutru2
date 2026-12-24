import { useEffect } from 'react';
import { ArrowRight, Lock, LogIn, X } from 'lucide-react';
import { getRoomById } from '../shared/shipLayout';
import type { DoorLockEntry, RoomId } from '../shared/types';

export interface VentDestination {
  id: string;
  roomId: RoomId;
}

interface VentTravelModalProps {
  open: boolean;
  fromVentId: string | null;
  fromRoomId: RoomId | null;
  targets: VentDestination[];
  doorLocks: Partial<Record<RoomId, DoorLockEntry>>;
  nowMs: number;
  onSelectTarget: (fromVentId: string, toVentId: string) => void;
  onClose: () => void;
}

export function VentTravelModal({
  open,
  fromVentId,
  fromRoomId,
  targets,
  doorLocks,
  nowMs,
  onSelectTarget,
  onClose,
}: VentTravelModalProps) {
  useEffect(() => {
    if (!open || !fromVentId) return;
    const onKey = (ev: KeyboardEvent) => {
      const idx = Number(ev.key) - 1;
      if (Number.isInteger(idx) && idx >= 0 && idx < targets.length) {
        ev.preventDefault();
        onSelectTarget(fromVentId, targets[idx].id);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, fromVentId, targets, onSelectTarget]);

  if (!open || !fromVentId) return null;

  const fromRoom = getRoomById(fromRoomId);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Chọn hướng đi đường cống"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="flex max-h-[88dvh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-rose-500/60 bg-[#0d1220]/96 shadow-2xl shadow-rose-950/40"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between border-b border-slate-700/70 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-rose-500/50 bg-rose-500/15 text-rose-300">
              <LogIn className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-white">Đường cống bí mật</h2>
              <p className="text-xs text-slate-400">
                Từ {fromRoom?.shortName ?? 'miệng cống'} · Đi xuyên cả khi phòng bị khóa cửa
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng bảng đường cống"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-600/70 bg-slate-800/80 text-slate-200 hover:bg-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-4">
          {targets.length === 0 ? (
            <p className="py-4 text-center text-xs text-slate-400">Không có cống thông nào khả dụng.</p>
          ) : (
            targets.map((target, idx) => {
              const room = getRoomById(target.roomId);
              const lock = doorLocks[target.roomId];
              const isLocked = Boolean(lock?.closed && nowMs < lock.closedUntil);
              return (
                <button
                  key={target.id}
                  type="button"
                  data-testid={`vent-target-${target.roomId}`}
                  onClick={() => onSelectTarget(fromVentId, target.id)}
                  className="flex min-h-[48px] items-center justify-between gap-3 rounded-xl border border-slate-700/80 bg-slate-900/75 px-3.5 py-2.5 text-left transition-colors hover:border-rose-400/80 hover:bg-rose-950/40"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="font-mono-num flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-rose-500/45 bg-rose-500/15 text-xs font-bold text-rose-200">
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="truncate text-sm font-bold text-white">
                        {room?.name ?? target.roomId}
                      </div>
                      <div className="flex items-center gap-2 text-[11px] text-slate-400">
                        <span>{room?.shortName ?? target.roomId}</span>
                        {isLocked && (
                          <span className="inline-flex items-center gap-1 rounded bg-rose-500/25 px-1.5 py-0.5 text-[10px] font-bold text-rose-200">
                            <Lock className="h-3 w-3" /> Đang khóa cửa
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 shrink-0 text-rose-300" />
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
