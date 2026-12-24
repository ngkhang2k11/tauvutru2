import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Delete,
  RefreshCw,
  UploadCloud,
  WifiOff,
  X,
} from 'lucide-react';
import { sound } from '../game/sound';
import {
  FAULT_TYPE_META,
  formatCountdown,
  generateBreakerPuzzle,
  generateFrequencyTarget,
  generateFuseSlots,
  generateKeypadCode,
  generateMemorySequence,
  generateSequenceGrid,
  generateValvePuzzle,
  generateWeldPoints,
  generateWireColors,
  getRepairStationById,
  getRemainingMs,
} from '../shared/repairs';
import { getRoomById } from '../shared/shipLayout';
import type { ActiveRepairTask, RepairRoundState } from '../shared/types';

interface RepairMinigameModalProps {
  task: ActiveRepairTask | null;
  round: RepairRoundState;
  nowMs: number;
  onClose: () => void;
  onComplete: (stationId: string) => void;
}

export function RepairMinigameModal({
  task,
  round,
  nowMs,
  onClose,
  onComplete,
}: RepairMinigameModalProps) {
  const [solvedFlash, setSolvedFlash] = useState(false);
  const completedRef = useRef(false);

  useEffect(() => {
    setSolvedFlash(false);
    completedRef.current = false;
  }, [task?.stationId]);

  // Auto-close if another crewmate already fixed it or time ran out
  useEffect(() => {
    if (!task) return;
    const live = round.tasks.find((t) => t.stationId === task.stationId);
    if (!live || live.fixed || round.status !== 'active') {
      if (!solvedFlash) {
        onClose();
      }
    }
  }, [task, round, solvedFlash, onClose]);

  if (!task) return null;

  const meta = FAULT_TYPE_META[task.type];
  const station = getRepairStationById(task.stationId);
  const room = getRoomById(task.roomId);
  const remainingMs = getRemainingMs(round, nowMs);

  const handleSuccess = () => {
    if (completedRef.current) return;
    completedRef.current = true;
    setSolvedFlash(true);
    sound.playRepairSuccess();
    onComplete(task.stationId);
    window.setTimeout(() => {
      onClose();
    }, 680);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/72 p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={`Sửa chữa: ${meta.name}`}
      onClick={onClose}
    >
      <div
        className="hud-surface flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-500/45 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-700/65 px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: meta.color }}
              />
              <h2 className="font-display truncate text-base font-bold text-white sm:text-lg">
                {meta.name}
              </h2>
            </div>
            <p className="mt-0.5 truncate text-xs text-slate-400">
              {room?.name ?? task.roomId} · {station?.label ?? 'Trạm sửa chữa'}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`font-mono-num rounded-md border px-2 py-1 text-xs font-bold ${
                remainingMs <= 30000
                  ? 'border-rose-500/70 bg-rose-500/15 text-rose-200'
                  : 'border-slate-700 bg-slate-900/80 text-amber-300'
              }`}
            >
              {formatCountdown(remainingMs)}
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng bảng sửa chữa"
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-700 text-slate-200 hover:bg-slate-800"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Instruction strip */}
        <div className="border-b border-slate-800/80 bg-slate-900/60 px-4 py-2 text-xs text-slate-300 sm:px-5">
          {meta.instruction}
        </div>

        {/* Puzzle body */}
        <div className="relative flex-1 overflow-y-auto p-4 sm:p-5">
          {solvedFlash ? (
            <div className="flex flex-col items-center justify-center gap-2 py-12 text-center">
              <CheckCircle2 className="h-14 w-14 text-emerald-400" />
              <div className="font-display text-xl font-bold text-emerald-300">
                Đã sửa thành công!
              </div>
              <div className="text-xs text-slate-400">{station?.label}</div>
            </div>
          ) : task.type === 'wires' ? (
            <WiresGame seed={task.seed} onSolve={handleSuccess} />
          ) : task.type === 'upload' ? (
            <UploadGame onSolve={handleSuccess} />
          ) : task.type === 'sequence' ? (
            <SequenceGame seed={task.seed} onSolve={handleSuccess} />
          ) : task.type === 'breakers' ? (
            <BreakersGame seed={task.seed} onSolve={handleSuccess} />
          ) : task.type === 'keypad' ? (
            <KeypadGame seed={task.seed} onSolve={handleSuccess} />
          ) : task.type === 'frequency' ? (
            <FrequencyGame seed={task.seed} onSolve={handleSuccess} />
          ) : task.type === 'valves' ? (
            <ValvesGame seed={task.seed} onSolve={handleSuccess} />
          ) : task.type === 'memory' ? (
            <MemoryGame seed={task.seed} onSolve={handleSuccess} />
          ) : task.type === 'weld' ? (
            <WeldGame seed={task.seed} onSolve={handleSuccess} />
          ) : (
            <FuseGame seed={task.seed} onSolve={handleSuccess} />
          )}
        </div>
      </div>
    </div>
  );
}

// 1. Nối dây điện (Click OR tap left -> right matching colors)
function WiresGame({ seed, onSolve }: { seed: number; onSolve: () => void }) {
  const { left, right } = useMemo(() => generateWireColors(seed), [seed]);
  const [selectedLeft, setSelectedLeft] = useState<number | null>(null);
  const [connected, setConnected] = useState<Record<number, boolean>>({});
  const [errorFlash, setErrorFlash] = useState(false);

  const leftIndexMap = useMemo(
    () => new Map(left.map((item, idx) => [item.id, idx])),
    [left]
  );
  const rightIndexMap = useMemo(
    () => new Map(right.map((item, idx) => [item.id, idx])),
    [right]
  );

  const handleRightPick = (rightId: number) => {
    if (selectedLeft === null || connected[rightId]) return;
    if (selectedLeft === rightId) {
      sound.playRepairStep(1 + Object.keys(connected).length * 0.14);
      const next = { ...connected, [rightId]: true };
      setConnected(next);
      setSelectedLeft(null);
      if (Object.keys(next).length === left.length) {
        window.setTimeout(onSolve, 180);
      }
    } else {
      sound.playRepairError();
      setErrorFlash(true);
      setSelectedLeft(null);
      window.setTimeout(() => setErrorFlash(false), 320);
    }
  };

  return (
    <div className="space-y-3">
      <div
        className={`relative grid grid-cols-[1fr_92px_1fr] items-center rounded-xl border bg-[#0b1322] p-3 transition-colors sm:grid-cols-[1fr_132px_1fr] sm:p-4 ${
          errorFlash ? 'border-rose-500' : 'border-slate-700/70'
        }`}
      >
        {/* Left terminals */}
        <div className="flex flex-col gap-3">
          {left.map((wire) => {
            const isDone = Boolean(connected[wire.id]);
            const isSel = selectedLeft === wire.id;
            return (
              <button
                key={wire.id}
                type="button"
                disabled={isDone}
                onClick={() => {
                  sound.playClick();
                  setSelectedLeft(wire.id);
                }}
                aria-label={`Đầu dây trái màu ${wire.label}`}
                aria-pressed={isSel}
                className={`flex min-h-[48px] items-center justify-between gap-2 rounded-lg border px-2.5 text-xs font-semibold transition-all ${
                  isDone
                    ? 'border-emerald-500/60 bg-emerald-950/35 text-emerald-200 opacity-85'
                    : isSel
                    ? 'scale-[1.03] border-white bg-slate-800 text-white shadow-lg'
                    : 'border-slate-700 bg-slate-900 text-slate-200 hover:border-slate-500'
                }`}
              >
                <span className="truncate">{wire.label}</span>
                <span
                  className="h-5 w-5 shrink-0 rounded-full border-2 border-slate-950"
                  style={{ backgroundColor: wire.color }}
                />
              </button>
            );
          })}
        </div>

        {/* SVG wires spanning center */}
        <svg viewBox="0 0 120 232" className="h-[232px] w-full overflow-visible" aria-hidden="true">
          {left.map((wire) => {
            if (!connected[wire.id]) return null;
            const li = leftIndexMap.get(wire.id) ?? 0;
            const ri = rightIndexMap.get(wire.id) ?? 0;
            const y1 = 24 + li * 60;
            const y2 = 24 + ri * 60;
            return (
              <path
                key={wire.id}
                d={`M 0 ${y1} C 48 ${y1}, 72 ${y2}, 120 ${y2}`}
                fill="none"
                stroke={wire.color}
                strokeWidth="8"
                strokeLinecap="round"
              />
            );
          })}
          {selectedLeft !== null && !connected[selectedLeft] && (
            <circle
              cx={6}
              cy={24 + (leftIndexMap.get(selectedLeft) ?? 0) * 60}
              r={7}
              fill="#ffffff"
              opacity={0.75}
            />
          )}
        </svg>

        {/* Right terminals */}
        <div className="flex flex-col gap-3">
          {right.map((wire) => {
            const isDone = Boolean(connected[wire.id]);
            return (
              <button
                key={wire.id}
                type="button"
                disabled={isDone || selectedLeft === null}
                onClick={() => handleRightPick(wire.id)}
                aria-label={`Đầu dây phải màu ${wire.label}`}
                className={`flex min-h-[48px] items-center justify-between gap-2 rounded-lg border px-2.5 text-xs font-semibold transition-all ${
                  isDone
                    ? 'border-emerald-500/60 bg-emerald-950/35 text-emerald-200 opacity-85'
                    : selectedLeft !== null
                    ? 'border-slate-500 bg-slate-800/80 text-white hover:border-white'
                    : 'border-slate-700 bg-slate-900 text-slate-300'
                }`}
              >
                <span
                  className="h-5 w-5 shrink-0 rounded-full border-2 border-slate-950"
                  style={{ backgroundColor: wire.color }}
                />
                <span className="truncate">{wire.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <p className="text-center text-xs text-slate-400">
        {selectedLeft === null
          ? 'Chọn một màu bên trái để bắt đầu nối.'
          : 'Chọn đầu dây cùng màu bên phải.'}
      </p>
    </div>
  );
}

// 2. Gửi file dữ liệu
function UploadGame({ onSolve }: { onSolve: () => void }) {
  const [stage, setStage] = useState<'idle' | 'uploading' | 'stalled' | 'ready'>('idle');
  const [progress, setProgress] = useState(0);
  const [didStall, setDidStall] = useState(false);

  useEffect(() => {
    if (stage !== 'uploading') return;
    const timer = window.setInterval(() => {
      setProgress((prev) => {
        const next = Math.min(100, prev + 6);
        if (!didStall && prev < 54 && next >= 54) {
          setDidStall(true);
          setStage('stalled');
          sound.playRepairError();
          return 54;
        }
        if (next >= 100) {
          setStage('ready');
          sound.playRepairStep(1.4);
          return 100;
        }
        return next;
      });
    }, 110);
    return () => window.clearInterval(timer);
  }, [stage, didStall]);

  return (
    <div className="flex flex-col items-center gap-4 rounded-xl border border-slate-700/70 bg-[#0b1322] p-5 text-center">
      <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-slate-600 bg-slate-900">
        {stage === 'stalled' ? (
          <WifiOff className="h-8 w-8 text-rose-400" />
        ) : (
          <UploadCloud
            className={`h-8 w-8 ${
              stage === 'ready' ? 'text-emerald-400' : 'text-[#38bdf8]'
            }`}
          />
        )}
      </div>

      <div>
        <div className="font-mono-num text-xs text-slate-400">
          GOI_DU_LIEU_K8_LOG.BIN · 128 MB
        </div>
        <div className="font-display mt-1 text-base font-bold text-white">
          {stage === 'idle'
            ? 'Sẵn sàng truyền dữ liệu'
            : stage === 'uploading'
            ? 'Đang gửi lên trạm chính...'
            : stage === 'stalled'
            ? 'Mất kết nối tạm thời!'
            : 'Tải lên hoàn tất · Sẵn sàng xác nhận'}
        </div>
      </div>

      <div className="w-full space-y-1.5">
        <div className="h-4 w-full overflow-hidden rounded-full border border-slate-700 bg-slate-950">
          <div
            className={`h-full transition-[width] duration-100 ${
              stage === 'stalled'
                ? 'bg-rose-500'
                : stage === 'ready'
                ? 'bg-emerald-400'
                : 'bg-[#38bdf8]'
            }`}
            style={{ width: `${progress}%` }}
          />
        </div>
        <div className="font-mono-num text-xs font-bold text-slate-300">{progress}%</div>
      </div>

      {stage === 'idle' && (
        <button
          type="button"
          onClick={() => {
            sound.playRepairStep(1);
            setStage('uploading');
          }}
          className="min-h-[48px] w-full rounded-xl bg-[#38bdf8] px-5 text-sm font-bold text-[#041421] hover:bg-[#7dd3fc]"
        >
          Bắt đầu gửi file
        </button>
      )}

      {stage === 'uploading' && (
        <button
          type="button"
          disabled
          className="min-h-[48px] w-full rounded-xl border border-slate-700 bg-slate-800 px-5 text-sm font-semibold text-slate-400"
        >
          Đang truyền ({progress}%)...
        </button>
      )}

      {stage === 'stalled' && (
        <button
          type="button"
          onClick={() => {
            sound.playRepairStep(1.15);
            setStage('uploading');
          }}
          className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-5 text-sm font-bold text-slate-950 hover:bg-amber-300"
        >
          <RefreshCw className="h-4 w-4" />
          Kết nối lại & Tiếp tục gửi
        </button>
      )}

      {stage === 'ready' && (
        <button
          type="button"
          onClick={onSolve}
          className="min-h-[48px] w-full rounded-xl bg-emerald-400 px-5 text-sm font-bold text-emerald-950 hover:bg-emerald-300"
        >
          Xác nhận hoàn tất
        </button>
      )}
    </div>
  );
}

// 3. Bấm nút theo thứ tự 1..9
function SequenceGame({ seed, onSolve }: { seed: number; onSolve: () => void }) {
  const numbers = useMemo(() => generateSequenceGrid(seed), [seed]);
  const [nextExpected, setNextExpected] = useState(1);
  const [errorKey, setErrorKey] = useState<number | null>(null);

  const handlePress = (n: number) => {
    if (n === nextExpected) {
      sound.playRepairStep(0.85 + n * 0.08);
      if (n === 9) {
        setNextExpected(10);
        window.setTimeout(onSolve, 160);
      } else {
        setNextExpected(n + 1);
      }
    } else {
      sound.playRepairError();
      setErrorKey(n);
      setNextExpected(1);
      window.setTimeout(() => setErrorKey(null), 320);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between rounded-lg border border-slate-700/70 bg-slate-900/75 px-3 py-2 text-xs">
        <span className="text-slate-300">Số tiếp theo cần bấm:</span>
        <span className="font-mono-num text-base font-extrabold text-amber-300">
          {nextExpected <= 9 ? nextExpected : '✓'}
        </span>
      </div>

      <div className="grid grid-cols-3 gap-2.5 rounded-xl border border-slate-700/70 bg-[#0b1322] p-3">
        {numbers.map((num) => {
          const done = num < nextExpected;
          const isErr = errorKey === num;
          return (
            <button
              key={num}
              type="button"
              disabled={done}
              onClick={() => handlePress(num)}
              aria-label={`Phím số ${num}`}
              className={`font-mono-num flex min-h-[64px] items-center justify-center rounded-xl border text-2xl font-extrabold transition-all active:scale-95 ${
                done
                  ? 'border-emerald-500/60 bg-emerald-900/35 text-emerald-300'
                  : isErr
                  ? 'border-rose-500 bg-rose-900/50 text-rose-100'
                  : 'border-slate-600 bg-slate-800 text-white hover:border-[#a78bfa] hover:bg-slate-700'
              }`}
            >
              {num}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// 4. Gạt cầu dao (Match 6 switches to target indicator lamps)
function BreakersGame({ seed, onSolve }: { seed: number; onSolve: () => void }) {
  const { target, initial } = useMemo(() => generateBreakerPuzzle(seed), [seed]);
  const [state, setState] = useState<boolean[]>(initial);

  const matchedCount = state.filter((v, i) => v === target[i]).length;

  const toggle = (idx: number) => {
    const next = state.map((v, i) => (i === idx ? !v : v));
    setState(next);
    const hits = next.filter((v, i) => v === target[i]).length;
    sound.playRepairStep(0.9 + hits * 0.08);
    if (hits === target.length) {
      window.setTimeout(onSolve, 220);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-xs text-slate-300">
        <span>Khớp đèn báo phía trên:</span>
        <span className="font-mono-num font-bold text-emerald-300">
          {matchedCount}/{target.length}
        </span>
      </div>

      <div className="grid grid-cols-3 gap-3 rounded-xl border border-slate-700/70 bg-[#0b1322] p-3 sm:grid-cols-6">
        {state.map((on, i) => {
          const want = target[i];
          const ok = on === want;
          return (
            <div key={i} className="flex flex-col items-center gap-2">
              <div className="flex items-center gap-1 text-[10px] font-bold text-slate-400">
                <span>MỤC</span>
                <span
                  className={`h-3 w-3 rounded-full border ${
                    want
                      ? 'border-emerald-200 bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.7)]'
                      : 'border-slate-500 bg-slate-800'
                  }`}
                />
              </div>

              <button
                type="button"
                onClick={() => toggle(i)}
                aria-label={`Cầu dao ${i + 1}: đang ${on ? 'bật' : 'tắt'}, cần ${want ? 'bật' : 'tắt'}`}
                aria-pressed={on}
                className={`flex h-20 w-full min-w-[48px] flex-col items-center justify-between rounded-xl border-2 p-2 transition-all active:scale-95 ${
                  ok
                    ? 'border-emerald-400/80 bg-emerald-950/35'
                    : 'border-slate-600 bg-slate-900 hover:border-amber-400'
                }`}
              >
                <span
                  className={`h-6 w-full rounded-md transition-colors ${
                    on ? 'bg-emerald-400' : 'bg-slate-700'
                  }`}
                />
                <span className="font-mono-num text-[11px] font-bold text-slate-200">
                  {on ? 'BẬT' : 'TẮT'}
                </span>
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// 5. Nhập mã xác thực 4 chữ số
function KeypadGame({ seed, onSolve }: { seed: number; onSolve: () => void }) {
  const code = useMemo(() => generateKeypadCode(seed), [seed]);
  const [input, setInput] = useState('');
  const [wrong, setWrong] = useState(false);

  const pushDigit = (d: string) => {
    if (input.length >= 4) return;
    sound.playClick();
    const next = input + d;
    setInput(next);
    if (next.length === 4) {
      if (next === code) {
        sound.playRepairStep(1.35);
        window.setTimeout(onSolve, 180);
      } else {
        sound.playRepairError();
        setWrong(true);
        window.setTimeout(() => {
          setWrong(false);
          setInput('');
        }, 420);
      }
    }
  };

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key >= '0' && ev.key <= '9') {
        pushDigit(ev.key);
      } else if (ev.key === 'Backspace') {
        setInput((s) => s.slice(0, -1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <div className="space-y-3">
      {/* Sticky note showing the required 4-digit security code */}
      <div className="flex items-center justify-between rounded-xl border border-amber-400/50 bg-amber-300/15 px-4 py-2.5">
        <span className="text-xs font-medium text-amber-100">Mã xác thực ghi trên nhãn:</span>
        <span
          data-testid="keypad-target-code"
          className="font-mono-num text-xl font-extrabold tracking-[0.25em] text-amber-300"
        >
          {code}
        </span>
      </div>

      {/* Screen readout */}
      <div
        className={`font-mono-num flex h-12 items-center justify-center rounded-xl border text-2xl font-extrabold tracking-[0.4em] ${
          wrong
            ? 'border-rose-500 bg-rose-950/50 text-rose-200'
            : 'border-slate-700 bg-[#0b1322] text-emerald-300'
        }`}
      >
        {input.padEnd(4, '•')}
      </div>

      <div className="grid grid-cols-3 gap-2">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
          <button
            key={d}
            type="button"
            onClick={() => pushDigit(d)}
            className="font-mono-num flex min-h-[50px] items-center justify-center rounded-xl border border-slate-600 bg-slate-800 text-xl font-bold text-white hover:border-[#fb923c] hover:bg-slate-700 active:scale-95"
          >
            {d}
          </button>
        ))}
        <button
          type="button"
          onClick={() => setInput('')}
          aria-label="Xóa toàn bộ"
          className="flex min-h-[50px] items-center justify-center rounded-xl border border-slate-700 bg-slate-900 text-xs font-bold text-slate-300 hover:bg-slate-800"
        >
          Xóa
        </button>
        <button
          type="button"
          onClick={() => pushDigit('0')}
          className="font-mono-num flex min-h-[50px] items-center justify-center rounded-xl border border-slate-600 bg-slate-800 text-xl font-bold text-white hover:border-[#fb923c] hover:bg-slate-700 active:scale-95"
        >
          0
        </button>
        <button
          type="button"
          onClick={() => setInput((s) => s.slice(0, -1))}
          aria-label="Xóa một ký tự"
          className="flex min-h-[50px] items-center justify-center rounded-xl border border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800"
        >
          <Delete className="h-5 w-5" />
        </button>
      </div>
    </div>
  );
}

// 6. Cân chỉnh tần số (Align live sine wave with target wave)
function FrequencyGame({ seed, onSolve }: { seed: number; onSolve: () => void }) {
  const cfg = useMemo(() => generateFrequencyTarget(seed), [seed]);
  const [freq, setFreq] = useState(cfg.startFreq);
  const [amp, setAmp] = useState(cfg.startAmp);

  const isMatched =
    Math.abs(freq - cfg.targetFreq) <= 0.35 && Math.abs(amp - cfg.targetAmp) <= 5;

  const buildWavePath = (f: number, a: number) => {
    const pts: string[] = [];
    for (let i = 0; i <= 60; i++) {
      const x = (i / 60) * 320;
      const rad = (i / 60) * Math.PI * 2 * f;
      const y = 70 - Math.sin(rad) * (a * 0.72);
      pts.push(`${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`);
    }
    return pts.join(' ');
  };

  return (
    <div className="space-y-4">
      <div className="overflow-hidden rounded-xl border border-slate-700/70 bg-[#07101c] p-2">
        <svg viewBox="0 0 320 140" className="h-[140px] w-full" aria-label="Biểu đồ sóng tần số">
          <line x1="0" y1="70" x2="320" y2="70" stroke="rgba(148,163,184,0.22)" strokeDasharray="6 6" />
          <path
            d={buildWavePath(cfg.targetFreq, cfg.targetAmp)}
            fill="none"
            stroke="#22d3ee"
            strokeWidth="4"
            strokeOpacity="0.65"
          />
          <path
            d={buildWavePath(freq, amp)}
            fill="none"
            stroke={isMatched ? '#34d399' : '#fbbf24'}
            strokeWidth="3.5"
          />
        </svg>
      </div>

      <div className="space-y-3 rounded-xl border border-slate-700/70 bg-slate-900/60 p-3.5">
        <label className="block space-y-1.5">
          <div className="flex justify-between text-xs">
            <span className="text-slate-300">Tần số (mẫu: {cfg.targetFreq} Hz)</span>
            <span className="font-mono-num font-bold text-white">{freq.toFixed(1)} Hz</span>
          </div>
          <input
            type="range"
            min={1}
            max={9}
            step={0.5}
            value={freq}
            onChange={(e) => setFreq(Number(e.target.value))}
            className="h-2 w-full cursor-pointer accent-[#fbbf24]"
          />
        </label>

        <label className="block space-y-1.5">
          <div className="flex justify-between text-xs">
            <span className="text-slate-300">Biên độ (mẫu: {cfg.targetAmp}%)</span>
            <span className="font-mono-num font-bold text-white">{amp}%</span>
          </div>
          <input
            type="range"
            min={15}
            max={80}
            step={1}
            value={amp}
            onChange={(e) => setAmp(Number(e.target.value))}
            className="h-2 w-full cursor-pointer accent-[#fbbf24]"
          />
        </label>
      </div>

      <button
        type="button"
        disabled={!isMatched}
        onClick={onSolve}
        className={`min-h-[48px] w-full rounded-xl px-4 text-sm font-bold transition-colors ${
          isMatched
            ? 'bg-emerald-400 text-emerald-950 hover:bg-emerald-300'
            : 'border border-slate-700 bg-slate-800 text-slate-400'
        }`}
      >
        {isMatched ? 'Đã khớp sóng! Nhấn xác nhận' : 'Kéo hai thanh để hai đường sóng trùng nhau'}
      </button>
    </div>
  );
}

// 7. Vặn van áp suất (Rotate all 4 valves to 0°)
function ValvesGame({ seed, onSolve }: { seed: number; onSolve: () => void }) {
  const initial = useMemo(() => generateValvePuzzle(seed), [seed]);
  const [angles, setAngles] = useState<number[]>(initial);
  const doneCount = angles.filter((a) => a % 360 === 0).length;

  const rotate = (idx: number) => {
    const next = angles.map((a, i) => (i === idx ? (a + 90) % 360 : a));
    setAngles(next);
    const fixed = next.filter((a) => a === 0).length;
    sound.playRepairStep(0.9 + fixed * 0.1);
    if (fixed === next.length) {
      window.setTimeout(onSolve, 200);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between text-xs text-slate-300">
        <span>Xoay kim mỗi van về vạch xanh lục phía trên:</span>
        <span className="font-mono-num font-bold text-emerald-300">{doneCount}/4</span>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {angles.map((ang, i) => {
          const ok = ang === 0;
          return (
            <button
              key={i}
              type="button"
              onClick={() => rotate(i)}
              aria-label={`Van áp suất ${i + 1}: ${ang} độ`}
              className={`flex flex-col items-center gap-2 rounded-xl border-2 p-3 transition-colors active:scale-95 ${
                ok
                  ? 'border-emerald-400/80 bg-emerald-950/30'
                  : 'border-slate-600 bg-[#0b1322] hover:border-sky-400'
              }`}
            >
              <div className="relative flex h-16 w-16 items-center justify-center rounded-full border-2 border-slate-700 bg-slate-900">
                {/* Fixed target tick at top */}
                <span className="absolute top-0.5 left-1/2 h-2.5 w-1 -translate-x-1/2 rounded-full bg-emerald-400" />
                {/* Rotating valve wheel */}
                <div
                  className="relative flex h-11 w-11 items-center justify-center rounded-full border-4 transition-transform duration-150"
                  style={{
                    transform: `rotate(${ang}deg)`,
                    borderColor: ok ? '#34d399' : '#60a5fa',
                  }}
                >
                  <span className="absolute top-0 left-1/2 h-5 w-1.5 -translate-x-1/2 rounded-full bg-white" />
                </div>
              </div>
              <span className={`font-mono-num text-xs font-bold ${ok ? 'text-emerald-300' : 'text-sky-200'}`}>
                {ok ? 'CHUẨN' : `${ang}°`}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

// 8. Ghi nhớ tín hiệu (Simon 4-step glowing sequence)
function MemoryGame({ seed, onSolve }: { seed: number; onSolve: () => void }) {
  const sequence = useMemo(() => generateMemorySequence(seed), [seed]);
  const [showingIdx, setShowingIdx] = useState<number | null>(null);
  const [isPlayingSeq, setIsPlayingSeq] = useState(false);
  const [inputStep, setInputStep] = useState(0);
  const [errFlash, setErrFlash] = useState(false);

  const pads = [
    { id: 0, label: 'Đỏ', bg: 'bg-rose-500/85', dim: 'bg-rose-950/60 border-rose-500/50' },
    { id: 1, label: 'Xanh dương', bg: 'bg-sky-400/90', dim: 'bg-sky-950/60 border-sky-400/50' },
    { id: 2, label: 'Vàng', bg: 'bg-amber-400/90', dim: 'bg-amber-950/60 border-amber-400/50' },
    { id: 3, label: 'Xanh lá', bg: 'bg-emerald-400/90', dim: 'bg-emerald-950/60 border-emerald-400/50' },
  ];

  const playSequence = () => {
    setIsPlayingSeq(true);
    setInputStep(0);
    setErrFlash(false);
    sequence.forEach((padId, step) => {
      window.setTimeout(() => {
        setShowingIdx(padId);
        sound.playRepairStep(0.85 + padId * 0.16);
      }, step * 520 + 180);
      window.setTimeout(() => {
        setShowingIdx(null);
      }, step * 520 + 440);
    });
    window.setTimeout(() => {
      setIsPlayingSeq(false);
    }, sequence.length * 520 + 260);
  };

  useEffect(() => {
    playSequence();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seed]);

  const pressPad = (id: number) => {
    if (isPlayingSeq) return;
    if (sequence[inputStep] === id) {
      sound.playRepairStep(0.9 + inputStep * 0.15);
      setShowingIdx(id);
      window.setTimeout(() => setShowingIdx(null), 160);
      const next = inputStep + 1;
      setInputStep(next);
      if (next >= sequence.length) {
        window.setTimeout(onSolve, 220);
      }
    } else {
      sound.playRepairError();
      setErrFlash(true);
      window.setTimeout(playSequence, 550);
    }
  };

  return (
    <div className="space-y-3.5">
      <div className="flex items-center justify-between text-xs text-slate-300">
        <span>
          {isPlayingSeq
            ? 'Đang phát chuỗi tín hiệu...'
            : errFlash
            ? 'Sai rồi! Đang phát lại...'
            : `Nhấn lại bước ${inputStep + 1}/${sequence.length}`}
        </span>
        <button
          type="button"
          disabled={isPlayingSeq}
          onClick={playSequence}
          className="rounded-md border border-slate-600 bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:bg-slate-700 disabled:opacity-50"
        >
          Xem lại
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-700/70 bg-[#0b1322] p-3">
        {pads.map((pad) => {
          const lit = showingIdx === pad.id;
          return (
            <button
              key={pad.id}
              type="button"
              disabled={isPlayingSeq}
              onClick={() => pressPad(pad.id)}
              aria-label={`Đèn ${pad.label}`}
              className={`min-h-[78px] rounded-xl border-2 text-sm font-bold transition-all active:scale-95 ${
                lit
                  ? `${pad.bg} scale-[1.03] border-white text-slate-950 shadow-lg`
                  : `${pad.dim} text-slate-200 hover:border-slate-300`
              }`}
            >
              {pad.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// 9. Hàn vết nứt vỏ tàu (Tap each glowing crack point 2 times to seal)
function WeldGame({ seed, onSolve }: { seed: number; onSolve: () => void }) {
  const points = useMemo(() => generateWeldPoints(seed), [seed]);
  const [hits, setHits] = useState<number[]>([0, 0, 0, 0]);
  const doneCount = hits.filter((h) => h >= 2).length;

  const tapPoint = (idx: number) => {
    if (hits[idx] >= 2) return;
    const next = hits.map((h, i) => (i === idx ? h + 1 : h));
    setHits(next);
    sound.playRepairStep(1.0 + next[idx] * 0.25);
    if (next.every((h) => h >= 2)) {
      window.setTimeout(onSolve, 220);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-xs text-slate-300">
        <span>Chạm từng điểm nứt 2 lần để hàn kín vỏ tàu:</span>
        <span className="font-mono-num font-bold text-emerald-300">{doneCount}/4</span>
      </div>

      <div className="relative h-[220px] w-full overflow-hidden rounded-xl border-2 border-slate-600 bg-gradient-to-br from-slate-700 via-slate-800 to-slate-900">
        {/* Decorative steel hull seam */}
        <svg viewBox="0 0 100 100" className="pointer-events-none absolute inset-0 h-full w-full" preserveAspectRatio="none">
          <path
            d={`M ${points.map((p) => `${p.x} ${p.y}`).join(' L ')}`}
            fill="none"
            stroke={doneCount === 4 ? '#34d399' : '#090d16'}
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>

        {points.map((pt, i) => {
          const h = hits[i];
          const sealed = h >= 2;
          return (
            <button
              key={pt.id}
              type="button"
              onClick={() => tapPoint(i)}
              aria-label={`Điểm nứt ${i + 1}, tiến độ ${h}/2`}
              style={{ left: `${pt.x}%`, top: `${pt.y}%` }}
              className={`absolute flex h-12 w-12 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 text-xs font-extrabold transition-all active:scale-90 ${
                sealed
                  ? 'border-emerald-300 bg-emerald-500/80 text-emerald-950'
                  : h === 1
                  ? 'border-amber-200 bg-amber-400 text-slate-950 shadow-[0_0_16px_rgba(251,191,36,0.85)]'
                  : 'animate-pulse border-rose-300 bg-rose-500 text-white shadow-[0_0_16px_rgba(244,63,94,0.85)]'
              }`}
            >
              {sealed ? '✓' : h === 1 ? '1/2' : 'HÀN'}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// 10. Thay cầu chì cháy (Pull burnt red fuse -> insert fresh green fuse)
function FuseGame({ seed, onSolve }: { seed: number; onSolve: () => void }) {
  const initial = useMemo(() => generateFuseSlots(seed), [seed]);
  // 'healthy' | 'burnt' | 'empty'
  const [slots, setSlots] = useState<('healthy' | 'burnt' | 'empty')[]>(
    initial.map((ok) => (ok ? 'healthy' : 'burnt'))
  );
  const healthyCount = slots.filter((s) => s === 'healthy').length;

  const tapSlot = (idx: number) => {
    const cur = slots[idx];
    if (cur === 'healthy') return;
    const next = [...slots];
    if (cur === 'burnt') {
      next[idx] = 'empty';
      sound.playRepairStep(0.9);
    } else {
      next[idx] = 'healthy';
      sound.playRepairStep(1.3);
    }
    setSlots(next);
    if (next.every((s) => s === 'healthy')) {
      window.setTimeout(onSolve, 200);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between text-xs text-slate-300">
        <span>Chạm cầu chì đỏ để tháo, chạm lần nữa để lắp mới:</span>
        <span className="font-mono-num font-bold text-lime-300">{healthyCount}/5</span>
      </div>

      <div className="grid grid-cols-5 gap-2 rounded-xl border border-slate-700/70 bg-[#0b1322] p-3">
        {slots.map((st, i) => (
          <button
            key={i}
            type="button"
            disabled={st === 'healthy'}
            onClick={() => tapSlot(i)}
            aria-label={`Khe cầu chì ${i + 1}: ${st === 'healthy' ? 'tốt' : st === 'burnt' ? 'bị cháy' : 'đang trống'}`}
            className={`flex min-h-[116px] flex-col items-center justify-between rounded-xl border-2 p-2 transition-all active:scale-95 ${
              st === 'healthy'
                ? 'border-emerald-400/80 bg-emerald-950/35 text-emerald-200'
                : st === 'burnt'
                ? 'border-rose-500 bg-rose-950/45 text-rose-200 hover:border-amber-400'
                : 'border-dashed border-sky-400 bg-slate-900/90 text-sky-200 hover:bg-slate-800'
            }`}
          >
            <span className="h-3 w-full rounded-sm bg-slate-400/80" />
            <span
              className={`flex h-14 w-6 items-center justify-center rounded-md border ${
                st === 'healthy'
                  ? 'border-emerald-200 bg-emerald-400/85'
                  : st === 'burnt'
                  ? 'border-rose-300 bg-rose-500/85'
                  : 'border-dashed border-slate-600 bg-transparent'
              }`}
            >
              {st === 'empty' && <span className="text-lg font-bold text-sky-300">+</span>}
            </span>
            <span className="text-[10px] font-bold">
              {st === 'healthy' ? 'TỐT' : st === 'burnt' ? 'CHÁY' : 'LẮP'}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
