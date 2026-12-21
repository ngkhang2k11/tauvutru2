import { useState, type FormEvent } from 'react';
import { SUIT_COLORS, type GameMode } from '../shared/types';
import { normalizeRoomCode } from '../shared/physics';

interface TitleScreenProps {
  initialName: string;
  initialColorId: string;
  initialRoomCode: string;
  errorMessage: string | null;
  connecting: boolean;
  onCreateRoom: (name: string, colorId: string, gameMode: GameMode) => void;
  onJoinRoom: (roomCode: string, name: string, colorId: string) => void;
}

const GAME_MODE_OPTIONS: { id: GameMode; label: string; desc: string; accent: string }[] = [
  { id: 'classic', label: 'Cổ điển', desc: 'Có sát nhân ẩn nấp', accent: 'border-sky-400 bg-sky-500/20 text-white' },
  { id: 'survival', label: 'Cầm cự', desc: 'Không có sát nhân · Sống sót', accent: 'border-emerald-400 bg-emerald-500/20 text-white' },
  { id: 'zombie', label: 'Đại dịch', desc: '14 người · 3p chuẩn bị', accent: 'border-lime-400 bg-lime-500/20 text-white' },
];

export function TitleScreen({
  initialName,
  initialColorId,
  initialRoomCode,
  errorMessage,
  connecting,
  onCreateRoom,
  onJoinRoom,
}: TitleScreenProps) {
  const [name, setName] = useState(initialName);
  const [colorId, setColorId] = useState(initialColorId);
  const [gameMode, setGameMode] = useState<GameMode>('classic');
  const [mode, setMode] = useState<'main' | 'join'>(initialRoomCode ? 'join' : 'main');
  const [roomCode, setRoomCode] = useState(initialRoomCode);

  const handleCreate = (e?: FormEvent) => {
    e?.preventDefault();
    onCreateRoom(name, colorId, gameMode);
  };

  const handleJoin = (e: FormEvent) => {
    e.preventDefault();
    onJoinRoom(normalizeRoomCode(roomCode), name, colorId);
  };

  return (
    <div className="fixed inset-0 z-30 flex flex-col justify-between p-4 sm:p-8">
      {/* Subtle bottom/left scrim so title sits cleanly over live spaceship camera tour */}
      <div className="pointer-events-none fixed inset-0 bg-gradient-to-r from-[#060a12]/88 via-[#060a12]/48 to-transparent" />

      {/* Top Lockup */}
      <div className="relative z-10 flex max-w-md flex-col gap-5 pt-4 sm:pt-10">
        <div className="flex items-center gap-3.5">
          <svg
            viewBox="0 0 64 64"
            className="h-12 w-12 shrink-0 sm:h-14 sm:w-14"
            aria-hidden="true"
          >
            <path
              d="M8 32 L22 14 L46 14 L58 32 L46 50 L22 50 Z"
              fill="#0f1b2e"
              stroke="#38bdf8"
              strokeWidth="3"
            />
            <path d="M18 32 L46 22 L40 32 L46 42 Z" fill="#38bdf8" />
            <circle cx="28" cy="32" r="4" fill="#f59e0b" />
          </svg>
          <div>
            <h1 className="font-display text-3xl font-bold tracking-tight text-white sm:text-5xl">
              Đại Hải Trình
            </h1>
            <p className="text-xs font-medium tracking-wide text-slate-300 sm:text-sm">
              Tàu vũ trụ K-8 · 24 phòng · P2P tối đa 16 người
            </p>
          </div>
        </div>

        <div className="hud-surface rounded-xl p-4 sm:p-5">
          <div className="space-y-4">
            <div>
              <label htmlFor="player-name" className="block text-xs font-medium text-slate-300">
                Tên của bạn
              </label>
              <input
                id="player-name"
                type="text"
                maxLength={16}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Nhập tên phi hành gia"
                className="mt-1.5 min-h-[44px] w-full rounded-lg border border-slate-600/80 bg-[#0b1320] px-3.5 text-sm text-white placeholder:text-slate-500 focus:border-[#38bdf8] focus:outline-none"
              />
            </div>

            <div>
              <span className="block text-xs font-medium text-slate-300">Màu bộ đồ</span>
              <div className="mt-2 grid grid-cols-8 gap-1.5">
                {SUIT_COLORS.map((c) => {
                  const selected = c.id === colorId;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setColorId(c.id)}
                      aria-label={`Chọn màu ${c.name}`}
                      aria-pressed={selected}
                      className={`flex h-10 w-full items-center justify-center rounded-lg border-2 transition-transform ${
                        selected ? 'scale-105 border-white' : 'border-transparent hover:scale-105'
                      }`}
                      style={{ backgroundColor: c.primary }}
                    />
                  );
                })}
              </div>
            </div>

            {mode === 'main' && (
              <div>
                <span className="block text-xs font-medium text-slate-300">Chế độ chơi</span>
                <div className="mt-2 grid grid-cols-3 gap-1.5">
                  {GAME_MODE_OPTIONS.map((opt) => {
                    const selected = gameMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        data-testid={`mode-${opt.id}`}
                        aria-pressed={selected}
                        onClick={() => setGameMode(opt.id)}
                        className={`flex min-h-[54px] flex-col items-start justify-center rounded-lg border px-2.5 py-1.5 text-left transition-colors ${
                          selected
                            ? opt.accent
                            : 'border-slate-700/80 bg-[#0b1320]/80 text-slate-300 hover:border-slate-500'
                        }`}
                      >
                        <span className="text-xs font-bold leading-tight">{opt.label}</span>
                        <span className="mt-0.5 text-[10px] leading-tight text-slate-300/85">{opt.desc}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {errorMessage && (
              <p role="alert" className="rounded-lg border border-rose-500/40 bg-rose-950/60 px-3 py-2 text-xs text-rose-200">
                {errorMessage}
              </p>
            )}

            {mode === 'main' ? (
              <div className="flex flex-col gap-2.5 sm:flex-row">
                <button
                  type="button"
                  data-start="true"
                  disabled={connecting}
                  onClick={() => handleCreate()}
                  className="min-h-[46px] flex-1 rounded-lg bg-[#38bdf8] px-5 py-2.5 text-sm font-bold text-[#051320] transition-colors hover:bg-[#7dd3fc] disabled:opacity-60 whitespace-nowrap"
                >
                  {connecting ? 'Đang kết nối...' : 'Tạo phòng mới'}
                </button>
                <button
                  type="button"
                  onClick={() => setMode('join')}
                  className="min-h-[46px] rounded-lg border border-slate-500/80 bg-slate-900/70 px-5 py-2.5 text-sm font-semibold text-slate-100 transition-colors hover:border-slate-300 whitespace-nowrap"
                >
                  Vào bằng mã
                </button>
              </div>
            ) : (
              <form onSubmit={handleJoin} className="space-y-2.5">
                <div>
                  <label htmlFor="room-code-input" className="block text-xs font-medium text-slate-300">
                    Mã phòng (6 ký tự)
                  </label>
                  <input
                    id="room-code-input"
                    type="text"
                    maxLength={6}
                    value={roomCode}
                    onChange={(e) => setRoomCode(normalizeRoomCode(e.target.value))}
                    placeholder="Ví dụ: K8AB29"
                    className="font-mono-num mt-1.5 min-h-[44px] w-full rounded-lg border border-slate-600/80 bg-[#0b1320] px-3.5 text-base font-bold tracking-[0.22em] text-white uppercase placeholder:font-sans placeholder:text-sm placeholder:font-normal placeholder:tracking-normal placeholder:text-slate-500 focus:border-[#38bdf8] focus:outline-none"
                  />
                </div>
                <div className="flex gap-2">
                  <button
                    type="submit"
                    disabled={connecting || roomCode.length < 4}
                    className="min-h-[46px] flex-1 rounded-lg bg-[#2dd4bf] px-4 py-2.5 text-sm font-bold text-[#041916] transition-colors hover:bg-[#5eead4] disabled:opacity-50 whitespace-nowrap"
                  >
                    {connecting ? 'Đang vào...' : 'Vào phòng'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode('main')}
                    className="min-h-[46px] rounded-lg border border-slate-600 px-4 py-2.5 text-sm font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap"
                  >
                    Quay lại
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>

      {/* Bottom flat control hint */}
      <div className="relative z-10 text-xs text-slate-400">
        Máy tính: WASD / Mũi tên hoặc nhấn sàn để đi · M mở bản đồ · Điện thoại: Cần gạt trái hoặc chạm để đi
      </div>
    </div>
  );
}
