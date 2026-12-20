import { AlertTriangle, LogOut, RotateCcw, Star, Wind, Wrench } from 'lucide-react';
import type { RepairRoundState, ShipHazardState } from '../shared/types';

interface DefeatModalProps {
  round: RepairRoundState;
  hazards: ShipHazardState | null;
  onRestart: () => void;
  onLeave: () => void;
}

export function DefeatModal({ round, hazards, onRestart, onLeave }: DefeatModalProps) {
  const total = round.tasks.length;
  const fixedCount = round.tasks.filter((t) => t.fixed).length;
  const oxygen = Math.round(hazards?.oxygenLevel ?? 0);
  const score = hazards?.crewScore ?? 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="defeat-title"
      data-testid="defeat-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-rose-500/70 bg-[#0d1220]/95 shadow-2xl shadow-rose-950/60">
        {/* Top crimson warning bar */}
        <div className="h-1.5 w-full bg-gradient-to-r from-rose-600 via-red-500 to-rose-600" />

        <div className="p-6 text-center">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border border-rose-500/60 bg-rose-500/15 text-rose-400">
            <AlertTriangle className="h-9 w-9 animate-pulse" />
          </div>

          <h2
            id="defeat-title"
            className="font-display text-2xl font-extrabold tracking-wide text-rose-300 sm:text-3xl"
          >
            THUA CUỘC
          </h2>
          <p className="mt-2 text-sm text-slate-300">
            Hết thời gian sửa lỗi! Tàu K-8 đã mất kiểm soát giữa vũ trụ.
          </p>

          <div className="mt-5 grid grid-cols-3 gap-2 rounded-xl border border-slate-700/70 bg-slate-900/75 p-3">
            <div className="flex flex-col items-center">
              <Wrench className="mb-1 h-4 w-4 text-rose-300" />
              <span className="font-mono-num text-base font-extrabold text-white">
                {fixedCount}/{total}
              </span>
              <span className="text-[11px] text-slate-400">Đã sửa</span>
            </div>
            <div className="flex flex-col items-center border-x border-slate-700/60 px-1">
              <Wind className="mb-1 h-4 w-4 text-sky-300" />
              <span className="font-mono-num text-base font-extrabold text-white">
                {oxygen}%
              </span>
              <span className="text-[11px] text-slate-400">Ô xi</span>
            </div>
            <div className="flex flex-col items-center">
              <Star className="mb-1 h-4 w-4 text-amber-300" />
              <span className="font-mono-num text-base font-extrabold text-white">
                {score}
              </span>
              <span className="text-[11px] text-slate-400">Điểm nhóm</span>
            </div>
          </div>

          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
            <button
              type="button"
              onClick={onRestart}
              data-testid="defeat-restart-btn"
              className="flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl bg-rose-500 px-4 text-sm font-bold text-white transition-colors hover:bg-rose-400"
            >
              <RotateCcw className="h-4 w-4" />
              Chơi lại ván mới
            </button>
            <button
              type="button"
              onClick={onLeave}
              data-testid="defeat-leave-btn"
              className="flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-slate-600/80 bg-slate-800/90 px-4 text-sm font-semibold text-slate-100 transition-colors hover:bg-slate-700 sm:min-w-[132px]"
            >
              <LogOut className="h-4 w-4" />
              Rời phòng
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
