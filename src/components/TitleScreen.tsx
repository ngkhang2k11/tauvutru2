import { useEffect, useState, type FormEvent } from 'react';
import { Award, BookOpen, ChevronDown, ChevronUp, SlidersHorizontal, Trophy, User } from 'lucide-react';
import { DEFAULT_ROOM_SETTINGS } from '../shared/enhancements';
import { SUIT_COLORS, type DifficultyLevel, type GameMode, type RoomSettings } from '../shared/types';
import { normalizeRoomCode } from '../shared/physics';

interface TitleScreenProps {
  initialName: string;
  initialShipName?: string;
  initialColorId: string;
  initialRoomCode: string;
  errorMessage: string | null;
  connecting: boolean;
  onCreateRoom: (name: string, colorId: string, gameMode: GameMode, settings?: RoomSettings, shipName?: string) => void;
  onJoinRoom: (roomCode: string, name: string, colorId: string) => void;
  onOpenStory?: () => void;
  onOpenCareer?: () => void;
  onOpenAccount?: () => void;
  onOpenSocialHub?: () => void;
  dailyBadgeCount?: number;
  accountLabel?: string | null;
  accountSignedIn?: boolean;
  careerCoins?: number;
  unlockedLogCount?: number;
}

const GAME_MODE_OPTIONS: { id: GameMode; label: string; desc: string; accent: string }[] = [
  { id: 'classic', label: 'Cổ điển', desc: 'Có sát nhân ẩn nấp', accent: 'border-sky-400 bg-sky-500/20 text-white' },
  { id: 'survival', label: 'Cầm cự', desc: 'Không có sát nhân · Sống sót', accent: 'border-emerald-400 bg-emerald-500/20 text-white' },
  { id: 'zombie', label: 'Đại dịch', desc: '14 người · 3p chuẩn bị', accent: 'border-lime-400 bg-lime-500/20 text-white' },
];

const DIFFICULTY_OPTIONS: { id: DifficultyLevel; label: string }[] = [
  { id: 'easy', label: 'Dễ' },
  { id: 'normal', label: 'Thường' },
  { id: 'hard', label: 'Khó' },
];

export function TitleScreen({
  initialName,
  initialShipName = '',
  initialColorId,
  initialRoomCode,
  errorMessage,
  connecting,
  onCreateRoom,
  onJoinRoom,
  onOpenStory,
  onOpenCareer,
  onOpenAccount,
  onOpenSocialHub,
  dailyBadgeCount = 0,
  accountLabel = null,
  accountSignedIn = false,
  careerCoins,
  unlockedLogCount = 0,
}: TitleScreenProps) {
  const [name, setName] = useState(initialName);
  const [shipName, setShipName] = useState(initialShipName);
  const [colorId, setColorId] = useState(initialColorId);
  const [gameMode, setGameMode] = useState<GameMode>('classic');
  const [mode, setMode] = useState<'main' | 'join'>(initialRoomCode ? 'join' : 'main');
  const [roomCode, setRoomCode] = useState(initialRoomCode);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settings, setSettings] = useState<RoomSettings>({ ...DEFAULT_ROOM_SETTINGS });

  useEffect(() => {
    setName(initialName);
  }, [initialName]);

  useEffect(() => {
    setShipName(initialShipName);
  }, [initialShipName]);

  useEffect(() => {
    setColorId(initialColorId);
  }, [initialColorId]);

  const handleModeChange = (next: GameMode) => {
    setGameMode(next);
    setSettings((prev) => ({
      ...prev,
      targetCrewCount: next === 'zombie' ? 14 : 10,
    }));
  };

  const handleCreate = (e?: FormEvent) => {
    e?.preventDefault();
    onCreateRoom(name, colorId, gameMode, settings, shipName);
  };

  const handleJoin = (e: FormEvent) => {
    e.preventDefault();
    onJoinRoom(normalizeRoomCode(roomCode), name, colorId);
  };

  return (
    <div
      className="fixed inset-0 z-30 flex flex-col justify-between gap-2 overflow-y-auto p-3 sm:p-8"
      style={{
        paddingTop: 'max(0.75rem, env(safe-area-inset-top))',
        paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))',
        paddingLeft: 'max(0.75rem, env(safe-area-inset-left))',
        paddingRight: 'max(0.75rem, env(safe-area-inset-right))',
      }}
    >
      {/* Subtle bottom/left scrim so title sits cleanly over live spaceship camera tour */}
      <div className="pointer-events-none fixed inset-0 bg-gradient-to-r from-[#060a12]/88 via-[#060a12]/48 to-transparent" />

      {/* Top Lockup */}
      <div className="relative z-10 flex w-full max-w-md min-h-0 flex-1 flex-col gap-2.5 pt-1 sm:gap-3 sm:pt-6">
        <div className="flex shrink-0 items-center gap-3">
          <svg
            viewBox="0 0 64 64"
            className="h-10 w-10 shrink-0 sm:h-13 sm:w-13"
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
            <h1 className="font-display text-2xl font-bold tracking-tight text-white sm:text-4xl">
              Đại Hải Trình
            </h1>
            <p className="text-[11px] font-medium tracking-wide text-slate-300 sm:text-sm">
              Tàu vũ trụ K-8 · 31 phòng · 32 màu · tối đa 32 người
            </p>
          </div>
        </div>

        <div className="hud-surface flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl sm:flex-none sm:max-h-[calc(100dvh-170px)]">
          {/* Scrollable form fields */}
          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3.5 sm:space-y-3.5 sm:p-5">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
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
                  className="mt-1.5 min-h-[42px] w-full rounded-lg border border-slate-600/80 bg-[#0b1320] px-3 text-sm text-white placeholder:text-slate-500 focus:border-[#38bdf8] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="ship-name" className="block text-xs font-medium text-slate-300">
                  Tên tàu của bạn
                </label>
                <input
                  id="ship-name"
                  type="text"
                  maxLength={22}
                  value={shipName}
                  onChange={(e) => setShipName(e.target.value)}
                  placeholder="VD: Hắc Long, Sao Băng..."
                  className="mt-1.5 min-h-[42px] w-full rounded-lg border border-slate-600/80 bg-[#0b1320] px-3 text-sm text-white placeholder:text-slate-500 focus:border-[#38bdf8] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <span className="block text-xs font-medium text-slate-300">Màu bộ đồ ({SUIT_COLORS.length} màu)</span>
              <div className="mt-1.5 grid grid-cols-8 gap-1.5">
                {SUIT_COLORS.map((c) => {
                  const selected = c.id === colorId;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      title={c.name}
                      onClick={() => setColorId(c.id)}
                      aria-label={`Chọn màu ${c.name}`}
                      aria-pressed={selected}
                      className={`flex h-9 w-full items-center justify-center rounded-md border-2 transition-transform sm:h-7 ${
                        selected ? 'scale-105 border-white shadow-md' : 'border-transparent hover:scale-105'
                      }`}
                      style={{ backgroundColor: c.primary }}
                    />
                  );
                })}
              </div>
            </div>

            {mode === 'main' ? (
              <>
                <div>
                  <span className="block text-xs font-medium text-slate-300">Chế độ chơi</span>
                  <div className="mt-1.5 grid grid-cols-1 gap-1.5 sm:grid-cols-3">
                    {GAME_MODE_OPTIONS.map((opt) => {
                      const selected = gameMode === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          data-testid={`mode-${opt.id}`}
                          aria-pressed={selected}
                          onClick={() => handleModeChange(opt.id)}
                          className={`flex min-h-[42px] flex-row items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left transition-colors sm:min-h-[54px] sm:flex-col sm:items-start sm:justify-center sm:gap-0.5 sm:px-2.5 sm:py-1.5 ${
                            selected
                              ? opt.accent
                              : 'border-slate-700/80 bg-[#0b1320]/80 text-slate-300 hover:border-slate-500'
                          }`}
                        >
                          <span className="text-xs font-bold leading-tight">{opt.label}</span>
                          <span className="text-[11px] leading-tight text-slate-300/85 sm:text-[10px]">{opt.desc}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="rounded-lg border border-slate-700/70 bg-[#0b1320]/70">
                  <button
                    type="button"
                    onClick={() => setSettingsOpen((v) => !v)}
                    className="flex w-full items-center justify-between px-3 py-2 text-xs font-semibold text-slate-200 hover:text-white"
                  >
                    <span className="flex items-center gap-1.5">
                      <SlidersHorizontal className="h-3.5 w-3.5 text-cyan-300" />
                      Tùy chỉnh phòng
                    </span>
                    {settingsOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                  </button>

                  {settingsOpen && (
                    <div className="space-y-2.5 border-t border-slate-700/60 px-3 pb-3 pt-2.5 text-xs text-slate-300">
                      <div className="flex items-center justify-between gap-2">
                        <span>Số người / AI</span>
                        <div className="flex items-center gap-1.5 font-mono">
                          <input
                            type="range"
                            min={6}
                            max={32}
                            value={settings.targetCrewCount}
                            onChange={(e) =>
                              setSettings((s) => ({ ...s, targetCrewCount: Number(e.target.value) }))
                            }
                            className="w-24 accent-cyan-400"
                          />
                          <span className="w-6 text-right text-cyan-300">{settings.targetCrewCount}</span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span>Hiệu năng (chống lag AI)</span>
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSettings((s) => ({ ...s, perfMode: 'normal' }))}
                            className={`min-h-[34px] rounded px-2.5 text-[11px] font-bold transition sm:min-h-[28px] sm:px-2 ${
                              (settings.perfMode ?? 'normal') === 'normal'
                                ? 'bg-sky-500 text-slate-950'
                                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                            }`}
                          >
                            Chuẩn
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setSettings((s) => ({
                                ...s,
                                perfMode: 'eco',
                                targetCrewCount: Math.min(s.targetCrewCount, gameMode === 'zombie' ? 9 : 7),
                              }))
                            }
                            className={`min-h-[34px] rounded px-2.5 text-[11px] font-bold transition sm:min-h-[28px] sm:px-2 ${
                              settings.perfMode === 'eco'
                                ? 'bg-emerald-400 text-slate-950'
                                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                            }`}
                          >
                            🍃 Tiết kiệm
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span>Số lỗi / lượt</span>
                        <div className="flex items-center gap-1.5 font-mono">
                          <input
                            type="range"
                            min={3}
                            max={8}
                            value={settings.faultsPerRound}
                            onChange={(e) =>
                              setSettings((s) => ({ ...s, faultsPerRound: Number(e.target.value) }))
                            }
                            className="w-24 accent-amber-400"
                          />
                          <span className="w-6 text-right text-amber-300">{settings.faultsPerRound}</span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span>Độ khó</span>
                        <div className="flex gap-1">
                          {DIFFICULTY_OPTIONS.map((d) => (
                            <button
                              key={d.id}
                              type="button"
                              onClick={() => setSettings((s) => ({ ...s, difficulty: d.id }))}
                              className={`min-h-[34px] rounded px-2.5 text-[11px] font-semibold sm:min-h-[28px] sm:px-2 ${
                                settings.difficulty === d.id
                                  ? 'bg-cyan-500/30 text-cyan-200 border border-cyan-400/60'
                                  : 'bg-slate-800/80 text-slate-400 border border-slate-700'
                              }`}
                            >
                              {d.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span>Tốc độ Zombie</span>
                        <div className="flex gap-1 font-mono">
                          {[0.7, 1.0, 1.35].map((mul) => (
                            <button
                              key={mul}
                              type="button"
                              onClick={() => setSettings((s) => ({ ...s, zombieSpeedMul: mul }))}
                              className={`min-h-[34px] rounded px-2.5 text-[11px] font-semibold sm:min-h-[28px] sm:px-2 ${
                                Math.abs(settings.zombieSpeedMul - mul) < 0.05
                                  ? 'bg-lime-500/30 text-lime-200 border border-lime-400/60'
                                  : 'bg-slate-800/80 text-slate-400 border border-slate-700'
                              }`}
                            >
                              {mul}x
                            </button>
                          ))}
                        </div>
                      </div>

                      {gameMode === 'zombie' && (
                        <div className="flex items-center justify-between gap-2">
                          <span>Chuẩn bị (giây)</span>
                          <div className="flex gap-1 font-mono">
                            {[60, 120, 180, 240].map((sec) => (
                              <button
                                key={sec}
                                type="button"
                                onClick={() => setSettings((s) => ({ ...s, zombiePrepSec: sec }))}
                                className={`min-h-[34px] rounded px-2 text-[11px] font-semibold sm:min-h-[28px] sm:px-1.5 ${
                                  settings.zombiePrepSec === sec
                                    ? 'bg-rose-500/30 text-rose-200 border border-rose-400/60'
                                    : 'bg-slate-800/80 text-slate-400 border border-slate-700'
                                }`}
                              >
                                {sec}s
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div>
                <label htmlFor="room-code-input" className="block text-xs font-medium text-slate-300">
                  Mã phòng (000 = Vũ trụ chung, hoặc mã tàu 6 ký tự)
                </label>
                <input
                  id="room-code-input"
                  type="text"
                  maxLength={6}
                  value={roomCode}
                  onChange={(e) => setRoomCode(normalizeRoomCode(e.target.value))}
                  placeholder="000 hoặc mã tàu 6 ký tự"
                  className="font-mono-num mt-1.5 min-h-[44px] w-full rounded-lg border border-slate-600/80 bg-[#0b1320] px-3.5 text-base font-bold tracking-[0.22em] text-white uppercase placeholder:font-sans placeholder:text-sm placeholder:font-normal placeholder:tracking-normal placeholder:text-slate-500 focus:border-[#38bdf8] focus:outline-none"
                />
              </div>
            )}
          </div>

          {/* Sticky footer: error message + confirm buttons ALWAYS visible and clickable */}
          <div className="shrink-0 space-y-2 border-t border-slate-700/60 bg-[#0a1220]/95 p-3.5 sm:px-5 sm:py-3.5">
            {errorMessage && (
              <p role="alert" className="rounded-lg border border-rose-500/40 bg-rose-950/60 px-3 py-2 text-xs text-rose-200">
                {errorMessage}
              </p>
            )}

            {mode === 'main' ? (
              <div className="flex flex-col gap-2 sm:flex-row">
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
              <form onSubmit={handleJoin} className="flex gap-2">
                <button
                  type="submit"
                  disabled={connecting || roomCode.length < 3}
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
              </form>
            )}
          </div>
        </div>
      </div>

      {/* Bottom flat control hint + Story Codex button */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
        <span>
          Máy tính: WASD / Mũi tên hoặc nhấn sàn để đi · M mở bản đồ · Điện thoại: Cần gạt trái hoặc chạm để đi
        </span>
        <div className="flex flex-wrap items-center gap-2">
          {onOpenAccount && (
            <button
              type="button"
              onClick={onOpenAccount}
              className={`hud-surface flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors hover:text-white ${
                accountSignedIn
                  ? 'border-emerald-400/50 text-emerald-200 hover:border-emerald-300'
                  : 'border-sky-400/45 text-sky-200 hover:border-sky-300'
              }`}
            >
              <User className="h-3.5 w-3.5" />
              <span className="max-w-[110px] truncate">
                {accountSignedIn ? accountLabel || 'Tài khoản' : 'Đăng nhập'}
              </span>
            </button>
          )}
          {onOpenSocialHub && (
            <button
              type="button"
              onClick={onOpenSocialHub}
              className="hud-surface flex items-center gap-1.5 rounded-lg border border-fuchsia-400/45 px-3 py-1.5 text-xs font-semibold text-fuchsia-200 transition-colors hover:border-fuchsia-300 hover:text-white"
            >
              <Trophy className="h-3.5 w-3.5 text-amber-300" />
              <span>Nhiệm vụ & Top</span>
              {dailyBadgeCount > 0 && (
                <span className="rounded-full bg-amber-400 px-1.5 text-[10px] font-bold text-slate-950">
                  {dailyBadgeCount}
                </span>
              )}
            </button>
          )}
          {onOpenCareer && (
            <button
              type="button"
              onClick={onOpenCareer}
              className="hud-surface flex items-center gap-1.5 rounded-lg border border-amber-400/45 px-3 py-1.5 text-xs font-semibold text-amber-200 transition-colors hover:border-amber-300 hover:text-white"
            >
              <Award className="h-3.5 w-3.5 text-amber-400" />
              <span>Trang bị & Pet</span>
              {typeof careerCoins === 'number' && (
                <span className="font-mono text-[10px] text-amber-300">{careerCoins} xu</span>
              )}
            </button>
          )}
          {onOpenStory && (
            <button
              type="button"
              onClick={onOpenStory}
              className="hud-surface flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-sky-200 transition-colors hover:border-sky-400 hover:text-white"
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span>Cốt truyện K-8</span>
              {unlockedLogCount > 0 && (
                <span className="font-mono text-[10px] text-amber-300">{unlockedLogCount}/6</span>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
