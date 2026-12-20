import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Navigation,
  RotateCcw,
  Wrench,
} from 'lucide-react';
import { FAULT_TYPE_META, formatCountdown, getRemainingMs } from '../shared/repairs';
import { getRoomById } from '../shared/shipLayout';
import type { RepairRoundState, RoomId } from '../shared/types';

interface RepairAlertBoardProps {
  round: RepairRoundState;
  nowMs: number;
  targetRoomId: RoomId | null;
  onNavigateToRoom: (roomId: RoomId) => void;
  onStartNewRound: () => void;
}

export function RepairAlertBoard({
  round,
  nowMs,
  targetRoomId,
  onNavigateToRoom,
  onStartNewRound,
}: RepairAlertBoardProps) {
  const [expanded, setExpanded] = useState(false);

  const total = round.tasks.length;
  const fixedCount = round.tasks.filter((t) => t.fixed).length;
  const remainingCount = total - fixedCount;
  const remainingMs = getRemainingMs(round, nowMs);
  const progressPct = Math.max(
    0,
    Math.min(100, (remainingMs / (round.durationSec * 1000)) * 100)
  );
  const isUrgent = round.status === 'active' && remainingMs <= 30000;
  const isWarn = round.status === 'active' && remainingMs <= 60000 && !isUrgent;
  const isDone = round.status === 'completed';
  const isFailed = round.status === 'failed';

  const timeColor = isDone
    ? 'text-emerald-300'
    : isFailed || isUrgent
    ? 'text-rose-300'
    : isWarn
    ? 'text-amber-300'
    : 'text-[#7dd3fc]';

  const barColor = isDone
    ? 'bg-emerald-400'
    : isFailed || isUrgent
    ? 'bg-rose-500'
    : isWarn
    ? 'bg-amber-400'
    : 'bg-[#38bdf8]';

  return (
    <div className="pointer-events-auto relative mx-auto flex flex-col items-center">
      {/* Compact top-center countdown & alert pill-panel */}
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        aria-label={`Bảng thông báo sửa chữa: còn ${formatCountdown(remainingMs)}, đã sửa ${fixedCount} trên ${total} lỗi`}
        data-testid="repair-timer-board"
        data-status={round.status}
        className={`hud-surface flex min-w-[172px] max-w-[270px] flex-col overflow-hidden rounded-xl border transition-colors sm:min-w-[238px] ${
          isFailed || isUrgent
            ? 'border-rose-500/75'
            : isDone
            ? 'border-emerald-400/75'
            : isWarn
            ? 'border-amber-400/70'
            : 'border-slate-500/45 hover:border-[#38bdf8]/70'
        }`}
      >
        <div className="flex w-full items-center justify-between gap-2 px-2.5 py-1.5 sm:px-3.5 sm:py-2">
          <div className="flex items-center gap-1.5 sm:gap-2">
            {isDone ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            ) : isFailed || isUrgent ? (
              <AlertTriangle className="h-4 w-4 shrink-0 animate-pulse text-rose-400" />
            ) : (
              <Clock className="h-4 w-4 shrink-0 text-amber-400" />
            )}
            <span
              data-testid="repair-countdown"
              className={`font-mono-num text-sm font-extrabold tracking-wider sm:text-base ${timeColor}`}
            >
              {isDone ? 'XONG' : isFailed ? 'THUA' : formatCountdown(remainingMs)}
            </span>
          </div>

          <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-200 sm:text-xs">
            <Wrench className="h-3.5 w-3.5 text-slate-400" />
            <span data-testid="repair-progress" className="font-mono-num">
              {fixedCount}/{total}
            </span>
            {expanded ? (
              <ChevronUp className="h-3.5 w-3.5 text-slate-400" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
            )}
          </div>
        </div>

        {/* Crisp countdown bar */}
        <div className="h-1 w-full bg-slate-800/90">
          <div
            className={`h-full transition-[width] duration-300 ${barColor}`}
            style={{ width: `${isDone ? 100 : progressPct}%` }}
          />
        </div>
      </button>

      {/* Expandable list of faults & remaining time details */}
      {expanded && (
        <div
          role="region"
          aria-label="Danh sách lỗi cần sửa"
          className="hud-surface mt-2 w-[min(320px,calc(100vw-24px))] overflow-hidden rounded-xl border border-slate-600/60 shadow-2xl"
        >
          <div className="flex items-center justify-between border-b border-slate-700/60 px-3.5 py-2.5">
            <div>
              <h3 className="font-display text-sm font-bold text-white">
                {isDone
                  ? 'Hệ thống đã ổn định!'
                  : isFailed
                  ? 'Thua cuộc — Hết giờ!'
                  : `Đợt ${round.roundNumber} · Còn ${remainingCount} lỗi`}
              </h3>
              <p className="text-[11px] text-slate-400">
                {isDone
                  ? 'Phi hành đoàn đã hoàn thành mọi mục tiêu.'
                  : isFailed
                  ? `Chỉ kịp sửa ${fixedCount}/${total} vị trí trước khi hết giờ.`
                  : 'Chọn một phòng lỗi để bật mũi tên dẫn đường.'}
              </p>
            </div>
          </div>

          <ul className="max-h-[46vh] divide-y divide-slate-800/80 overflow-y-auto px-2 py-1">
            {round.tasks.map((task) => {
              const room = getRoomById(task.roomId);
              const meta = FAULT_TYPE_META[task.type];
              const isTargeted = targetRoomId === task.roomId && !task.fixed;
              return (
                <li key={task.stationId} className="py-1">
                  <button
                    type="button"
                    disabled={task.fixed}
                    onClick={() => {
                      if (!task.fixed) {
                        onNavigateToRoom(task.roomId);
                        setExpanded(false);
                      }
                    }}
                    className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors ${
                      task.fixed
                        ? 'opacity-65'
                        : isTargeted
                        ? 'bg-[#38bdf8]/20 text-white'
                        : 'hover:bg-slate-800/80'
                    }`}
                  >
                    <span
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border"
                      style={{
                        borderColor: task.fixed ? '#34d399' : meta.color,
                        backgroundColor: task.fixed ? 'rgba(16,185,129,0.18)' : 'rgba(15,23,42,0.8)',
                        color: task.fixed ? '#6ee7b7' : meta.color,
                      }}
                    >
                      {task.fixed ? (
                        <CheckCircle2 className="h-4 w-4" />
                      ) : (
                        <Wrench className="h-3.5 w-3.5" />
                      )}
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-semibold text-white">
                        {room?.shortName ?? task.roomId}
                      </div>
                      <div className="truncate text-[11px] text-slate-400">
                        {task.fixed
                          ? `Đã sửa${task.fixedBy ? ` · ${task.fixedBy}` : ''}`
                          : meta.name}
                      </div>
                    </div>

                    {!task.fixed && (
                      <Navigation
                        className={`h-4 w-4 shrink-0 ${
                          isTargeted ? 'text-[#38bdf8]' : 'text-slate-400'
                        }`}
                      />
                    )}
                  </button>
                </li>
              );
            })}
          </ul>

          {isDone && (
            <div className="border-t border-slate-700/60 p-2.5">
              <button
                type="button"
                onClick={() => {
                  onStartNewRound();
                  setExpanded(false);
                }}
                className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg bg-emerald-600/90 px-3 text-xs font-semibold text-white transition-colors hover:bg-emerald-500"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Bắt đầu đợt sửa mới
              </button>
            </div>
          )}
        </div>
      )}

      {/* Non-intrusive inline round result card when completed (defeat uses DefeatModal) */}
      {isDone && !expanded && (
        <div
          role="status"
          data-testid="round-result-banner"
          className="hud-surface mt-2 flex items-center gap-2.5 rounded-xl border border-emerald-400/75 px-3 py-2 shadow-xl"
        >
          <div className="min-w-0">
            <div className="font-display text-xs font-bold text-emerald-300 sm:text-sm">
              Hoàn tất sửa chữa toàn tàu!
            </div>
            <div className="text-[11px] text-slate-300">
              Đã xử lý {fixedCount}/${total} lỗi kịp lúc.
            </div>
          </div>
          <button
            type="button"
            onClick={onStartNewRound}
            className="flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-lg bg-[#38bdf8] px-3 text-xs font-bold text-[#041421] hover:bg-[#7dd3fc]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Đợt mới
          </button>
        </div>
      )}
    </div>
  );
}
