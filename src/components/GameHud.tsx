import { useState, type FormEvent } from 'react';
import {
  Check,
  Copy,
  LogOut,
  Map as MapIcon,
  MessageSquare,
  Send,
  Shield,
  Smile,
  Sparkles,
  SprayCan,
  Users,
  Volume2,
  VolumeX,
  Wrench,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { FAULT_TYPE_META } from '../shared/repairs';
import { getRoomById } from '../shared/shipLayout';
import {
  EMOTES,
  MAX_PLAYERS_PER_ROOM,
  SUIT_COLORS,
  type ActiveRepairTask,
  type ChatMessage,
  type EmoteId,
  type PlayerState,
  type PlayerVitals,
  type RepairRoundState,
  type RoomId,
  type RoomMissionDef,
  type ShipHazardState,
} from '../shared/types';
import { MinimapCanvas } from './MinimapCanvas';
import { RepairAlertBoard } from './RepairAlertBoard';

interface GameHudProps {
  roomCode: string;
  currentLocationName: string;
  currentRoomRole: string;
  players: PlayerState[];
  selfId: string;
  chatMessages: ChatMessage[];
  targetRoomId: RoomId | null;
  repairRound: RepairRoundState | null;
  hazards: ShipHazardState | null;
  nowMs: number;
  nearestRepairTask: ActiveRepairTask | null;
  nearestMission: RoomMissionDef | null;
  nearestSprayTarget?: { kind: 'nest' | 'zombie'; id: string; label: string } | null;
  selfVitals?: PlayerVitals | null;
  repairToast: string | null;
  toastTone?: 'emerald' | 'cyan' | 'rose' | 'sky';
  muted: boolean;
  onToggleMute: () => void;
  onOpenMap: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onSendEmote: (emote: EmoteId) => void;
  onSendChat: (text: string) => void;
  onLeaveRoom: () => void;
  onOpenRepair: (stationId: string) => void;
  onOpenMission: (missionId: string) => void;
  onSprayAntivirus?: (targetKind: 'nest' | 'zombie', targetId: string) => void;
  onNavigateToRoom: (roomId: RoomId) => void;
  onStartNewRound: () => void;
}

const SUIT_MAP = new Map(SUIT_COLORS.map((c) => [c.id, c.primary]));

export function GameHud({
  roomCode,
  currentLocationName,
  currentRoomRole,
  players,
  selfId,
  chatMessages,
  targetRoomId,
  repairRound,
  hazards,
  nowMs,
  nearestRepairTask,
  nearestMission,
  nearestSprayTarget,
  selfVitals,
  repairToast,
  toastTone = 'emerald',
  muted,
  onToggleMute,
  onOpenMap,
  onZoomIn,
  onZoomOut,
  onSendEmote,
  onSendChat,
  onLeaveRoom,
  onOpenRepair,
  onOpenMission,
  onSprayAntivirus,
  onNavigateToRoom,
  onStartNewRound,
}: GameHudProps) {
  const [panel, setPanel] = useState<'none' | 'crew' | 'chat'>('none');
  const [emotesOpen, setEmotesOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [copied, setCopied] = useState(false);

  const handleCopyInvite = async () => {
    const url = `${window.location.origin}${window.location.pathname}?room=${roomCode}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleSubmitChat = (e: FormEvent) => {
    e.preventDefault();
    const t = draft.trim();
    if (!t) return;
    onSendChat(t);
    setDraft('');
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3 sm:p-4">
      {/* Top Row: Compact Location Left + Minimap & Utility Buttons Right */}
      <div className="flex items-start justify-between gap-2">
        {/* Top-Left: Current Room + Room Code */}
        <div className="pointer-events-auto hud-surface flex min-w-0 max-w-[56vw] flex-col gap-0.5 rounded-lg px-2.5 py-1.5 sm:max-w-xs sm:px-3.5 sm:py-2.5">
          <div className="flex items-baseline justify-between gap-2">
            <span
              data-testid="current-room"
              className="font-display truncate text-xs font-bold tracking-wide text-white sm:text-base"
            >
              {currentLocationName}
            </span>
          </div>
          <p className="hidden truncate text-[11px] text-slate-300 sm:block">{currentRoomRole}</p>
          <div className="flex items-center gap-1.5 text-[11px] text-slate-300">
            <span className="hidden text-slate-400 sm:inline">Mã phòng</span>
            <span data-testid="room-code" className="font-mono-num font-bold tracking-wider text-[#7dd3fc]">
              {roomCode}
            </span>
            <button
              type="button"
              onClick={handleCopyInvite}
              aria-label="Sao chép đường dẫn mời bạn"
              className="flex h-6 w-6 items-center justify-center rounded text-slate-300 hover:bg-slate-700/70 hover:text-white"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>

        {/* Top-Center (single responsive stack: countdown timer + shield 2-hit layers strip) */}
        {(repairRound || hazards) && (
          <div className="pointer-events-none fixed top-[78px] left-1/2 z-20 flex -translate-x-1/2 flex-col items-center gap-1.5 sm:top-4">
            {repairRound && (
              <RepairAlertBoard
                round={repairRound}
                nowMs={nowMs}
                targetRoomId={targetRoomId}
                onNavigateToRoom={onNavigateToRoom}
                onStartNewRound={onStartNewRound}
              />
            )}

            {hazards && (
              <div
                data-testid="shield-status-strip"
                className="hud-surface pointer-events-auto flex items-center gap-2 rounded-lg border border-slate-500/45 px-2.5 py-1 text-[11px] font-bold text-slate-200 shadow-lg"
                title="Mỗi lớp khiên chắn được 2 thiên thạch"
              >
                <div className="flex items-center gap-1">
                  <Shield
                    className={`h-3.5 w-3.5 shrink-0 ${
                      hazards.shieldHitsLeft > 0 ? 'text-cyan-300' : 'text-rose-400'
                    }`}
                  />
                  {/* 3 shield layer pairs × 2 pips each = 6 max hits */}
                  <div className="flex items-center gap-1" aria-label={`Lá chắn: ${hazards.shieldHitsLeft} trên ${hazards.maxShieldLayers * hazards.hitsPerLayer} lần chắn`}>
                    {Array.from({ length: hazards.maxShieldLayers }).map((_, layerIdx) => (
                      <div
                        key={layerIdx}
                        className="flex items-center gap-0.5 rounded border border-slate-600/80 bg-slate-900/90 p-0.5"
                      >
                        {Array.from({ length: hazards.hitsPerLayer }).map((__, pipIdx) => {
                          const globalIdx = layerIdx * hazards.hitsPerLayer + pipIdx;
                          const active = globalIdx < hazards.shieldHitsLeft;
                          return (
                            <span
                              key={pipIdx}
                              className={`h-2.5 w-1.5 rounded-[2px] transition-colors ${
                                active ? 'bg-cyan-300 shadow-[0_0_5px_rgba(34,211,238,0.7)]' : 'bg-slate-700'
                              }`}
                            />
                          );
                        })}
                      </div>
                    ))}
                  </div>
                  <span data-testid="shield-hits-text" className="font-mono-num ml-0.5 text-cyan-200">
                    {hazards.shieldHitsLeft}/{hazards.maxShieldLayers * hazards.hitsPerLayer}
                  </span>
                </div>

                {hazards.asteroids.length > 0 && (() => {
                  const soonest = Math.min(...hazards.asteroids.map((a) => a.impactAt));
                  const sec = Math.max(0, Math.ceil((soonest - nowMs) / 1000));
                  return (
                    <span
                      data-testid="asteroid-warning"
                      className="font-mono-num flex items-center gap-1 rounded bg-rose-500/25 px-1.5 py-0.5 text-[10px] font-extrabold text-rose-200"
                    >
                      ☄ {sec}s
                    </span>
                  );
                })()}

                <span className="hidden items-center gap-1 text-[10px] text-emerald-300 sm:flex font-mono-num">
                  O₂ {Math.round(hazards.oxygenLevel)}%
                </span>
                <span className="hidden items-center gap-1 text-[10px] text-amber-300 sm:flex font-mono-num">
                  ★ {hazards.crewScore}
                </span>
              </div>
            )}

            {hazards?.outbreak?.active && (
              <div
                data-testid="outbreak-alert"
                className="hud-surface pointer-events-auto flex items-center gap-1.5 rounded-lg border border-lime-400/75 bg-lime-950/80 px-2.5 py-1 text-[10px] font-bold text-lime-200 shadow-lg sm:text-[11px]"
              >
                <span className="animate-pulse">☣</span>
                <span>
                  {hazards.outbreak.nests.length > 0
                    ? `${hazards.outbreak.nests.length} ổ virus`
                    : `${hazards.outbreak.zombies.length} zombie`}
                  {' · '}
                  {(() => {
                    const revealed = hazards.outbreak.nests.filter((n) => n.revealed);
                    if (revealed.length > 0) {
                      return revealed.map((n) => getRoomById(n.roomId)?.shortName ?? n.roomId).join(', ');
                    }
                    if (hazards.outbreak.nests.length > 0) {
                      return 'Dò tại Bản đồ/Liên lạc/Kháng virus';
                    }
                    return 'Xịt thuốc diệt sạch';
                  })()}
                </span>
              </div>
            )}
          </div>
        )}

        {/* Top-Right: Minimap (tablet/desktop) + Compact Controls */}
        <div className="pointer-events-auto flex shrink-0 flex-col items-end gap-2">
          <div className="flex items-center gap-1 sm:gap-1.5">
            <button
              type="button"
              onClick={() => setPanel((p) => (p === 'crew' ? 'none' : 'crew'))}
              aria-label={`Danh sách thành viên (${players.length}/${MAX_PLAYERS_PER_ROOM})`}
              aria-pressed={panel === 'crew'}
              className={`hud-surface flex h-10 items-center gap-1 rounded-lg px-2 text-xs font-semibold transition-colors sm:gap-1.5 sm:px-2.5 ${
                panel === 'crew' ? 'border-[#38bdf8] text-white' : 'text-slate-200 hover:text-white'
              }`}
            >
              <Users className="h-4 w-4" />
              <span data-testid="player-count" className="font-mono-num">
                {players.length}/{MAX_PLAYERS_PER_ROOM}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setPanel((p) => (p === 'chat' ? 'none' : 'chat'))}
              aria-label="Mở khung trò chuyện"
              aria-pressed={panel === 'chat'}
              className={`hud-surface flex h-10 w-10 items-center justify-center rounded-lg transition-colors ${
                panel === 'chat' ? 'border-[#38bdf8] text-white' : 'text-slate-200 hover:text-white'
              }`}
            >
              <MessageSquare className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={onOpenMap}
              aria-label="Mở bản đồ toàn tàu"
              className="hud-surface flex h-10 w-10 items-center justify-center rounded-lg text-slate-200 hover:text-white sm:hidden"
            >
              <MapIcon className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
              className="hud-surface hidden h-10 w-10 items-center justify-center rounded-lg text-slate-200 hover:text-white sm:flex"
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={onLeaveRoom}
              aria-label="Rời phòng"
              className="hud-surface hidden h-10 w-10 items-center justify-center rounded-lg text-slate-300 hover:border-rose-400/70 hover:text-rose-200 sm:flex"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>

          <div className="hidden sm:block">
            <MinimapCanvas
              players={players}
              selfId={selfId}
              targetRoomId={targetRoomId}
              repairRound={repairRound}
              hazards={hazards}
              onOpenFullMap={onOpenMap}
            />
          </div>
        </div>
      </div>

      {/* Event confirmation/alert toast */}
      {repairToast && (
        <div
          role="status"
          data-testid="hud-toast"
          className={`pointer-events-none fixed bottom-24 left-1/2 z-30 -translate-x-1/2 rounded-lg border px-3.5 py-2 text-xs font-semibold shadow-xl sm:bottom-20 ${
            toastTone === 'rose'
              ? 'border-rose-400/80 bg-[#240d14]/94 text-rose-100'
              : toastTone === 'cyan'
              ? 'border-cyan-400/80 bg-[#071f28]/94 text-cyan-100'
              : toastTone === 'sky'
              ? 'border-sky-400/80 bg-[#091c2b]/94 text-sky-100'
              : 'border-emerald-400/75 bg-[#0b1c19]/92 text-emerald-200'
          }`}
        >
          {repairToast}
        </div>
      )}

      {/* Optional Slide-Over Crew / Chat Drawer */}
      {panel !== 'none' && (
        <div
          className="pointer-events-auto hud-surface fixed top-[74px] right-3 z-30 flex max-h-[60vh] w-[min(300px,calc(100vw-24px))] flex-col overflow-hidden rounded-xl sm:top-[198px] sm:right-4"
          role="region"
          aria-label={panel === 'crew' ? 'Thành viên trong tàu' : 'Trò chuyện'}
        >
          <div className="flex items-center justify-between border-b border-slate-700/60 px-3.5 py-2.5">
            <h2 className="font-display text-sm font-bold text-white">
              {panel === 'crew' ? `Phi hành đoàn (${players.length}/${MAX_PLAYERS_PER_ROOM})` : 'Trò chuyện nội bộ'}
            </h2>
            <button
              type="button"
              onClick={() => setPanel('none')}
              aria-label="Đóng bảng"
              className="flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {panel === 'crew' ? (
            <ul className="divide-y divide-slate-800/80 overflow-y-auto px-3 py-1">
              {players.map((p) => {
                const rm = getRoomById(p.roomId);
                return (
                  <li key={p.id} className="flex items-center gap-2.5 py-2.5">
                    <span
                      className="h-3.5 w-3.5 shrink-0 rounded-full border border-slate-900"
                      style={{ backgroundColor: SUIT_MAP.get(p.colorId) ?? '#38bdf8' }}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-semibold text-white">
                        {p.name}
                        {p.id === selfId ? ' (Bạn)' : ''}
                      </div>
                      <div className="truncate text-[11px] text-slate-400">
                        {rm ? rm.name : 'Hành lang'}
                      </div>
                    </div>
                    <span className="font-mono-num text-[10px] text-slate-400">
                      {p.id === selfId ? 'Máy' : p.linkMode === 'p2p' ? 'P2P' : 'Relay'}
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <>
              <div className="flex-1 space-y-2 overflow-y-auto px-3 py-2.5 text-xs">
                {chatMessages.length === 0 ? (
                  <p className="py-4 text-center text-slate-400">Chưa có tin nhắn nào.</p>
                ) : (
                  chatMessages.map((m) => (
                    <div key={m.id} className="leading-relaxed">
                      <span
                        className="font-semibold"
                        style={{ color: SUIT_MAP.get(m.colorId) ?? '#7dd3fc' }}
                      >
                        {m.playerName}:
                      </span>{' '}
                      <span className="text-slate-100">{m.text}</span>
                    </div>
                  ))
                )}
              </div>
              <form
                onSubmit={handleSubmitChat}
                className="flex items-center gap-1.5 border-t border-slate-700/60 p-2"
              >
                <label htmlFor="chat-input" className="sr-only">
                  Nhập tin nhắn
                </label>
                <input
                  id="chat-input"
                  type="text"
                  maxLength={140}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Nhắn với đồng đội..."
                  className="min-h-[40px] flex-1 rounded-lg border border-slate-700 bg-[#0b1320] px-2.5 text-xs text-white placeholder:text-slate-500 focus:border-[#38bdf8] focus:outline-none"
                />
                <button
                  type="submit"
                  aria-label="Gửi tin nhắn"
                  className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#38bdf8] text-[#041421] hover:bg-[#7dd3fc]"
                >
                  <Send className="h-4 w-4" />
                </button>
              </form>
            </>
          )}
        </div>
      )}

      {/* Bottom Row: Compact Survival Vitals Left + Action Prompts Center + Zoom & Emotes Right */}
      <div className="flex items-end justify-between gap-2">
        {/* Compact Survival Vitals Strip */}
        {selfVitals ? (
          <div
            data-testid="vitals-strip"
            className="pointer-events-auto hud-surface hidden flex-col gap-1 rounded-xl border border-slate-600/50 px-2.5 py-2 text-[10px] font-bold text-slate-200 sm:flex sm:w-44"
          >
            <div className="flex items-center gap-1.5">
              <span className="w-8 text-rose-300">Máu</span>
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-800">
                <div className="h-full bg-rose-400 transition-all" style={{ width: `${Math.round(selfVitals.hp)}%` }} />
              </div>
              <span className="font-mono-num w-7 text-right">{Math.round(selfVitals.hp)}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-8 text-amber-300">No</span>
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-800">
                <div className="h-full bg-amber-400 transition-all" style={{ width: `${Math.round(selfVitals.hunger)}%` }} />
              </div>
              <span className="font-mono-num w-7 text-right">{Math.round(selfVitals.hunger)}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-8 text-sky-300">Lực</span>
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-800">
                <div className="h-full bg-sky-400 transition-all" style={{ width: `${Math.round(selfVitals.stamina)}%` }} />
              </div>
              <span className="font-mono-num w-7 text-right">{Math.round(selfVitals.stamina)}</span>
            </div>
            <div className="mt-0.5 flex items-center justify-between border-t border-slate-700/60 pt-1 text-[10px]">
              <span className="text-emerald-300">O₂ {Math.round(hazards?.oxygenLevel ?? 0)}%</span>
              <span data-testid="antivirus-count" className="font-mono-num text-lime-300">
                ☣ Thuốc {selfVitals.antivirusCharges}/6
              </span>
            </div>
          </div>
        ) : (
          <div className="hidden w-12 sm:block" />
        )}

        {/* Mobile compact vitals chip pinned cleanly near top-left below room badge */}
        {selfVitals && (
          <div
            data-testid="vitals-strip-mobile"
            className="pointer-events-none fixed bottom-3 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 rounded-lg border border-slate-600/50 bg-[#0b1322]/90 px-2.5 py-1 text-[10px] font-bold text-slate-200 shadow sm:hidden"
          >
            <span className="font-mono-num text-rose-300">❤{Math.round(selfVitals.hp)}</span>
            <span className="font-mono-num text-amber-300">🍚{Math.round(selfVitals.hunger)}</span>
            <span className="font-mono-num text-sky-300">⚡{Math.round(selfVitals.stamina)}</span>
            <span className="font-mono-num text-emerald-300">O₂{Math.round(hazards?.oxygenLevel ?? 0)}%</span>
            <span className="font-mono-num text-lime-300">☣{selfVitals.antivirusCharges}</span>
          </div>
        )}

        {/* Interactive Repair [E], Mission [F], and Spray [G] prompts */}
        <div className="flex flex-1 flex-wrap items-center justify-center gap-2 pb-7 sm:pb-0">
          {nearestRepairTask && (
            <button
              type="button"
              data-testid="open-repair-btn"
              onClick={() => onOpenRepair(nearestRepairTask.stationId)}
              className="pointer-events-auto flex min-h-[48px] items-center gap-2 rounded-xl border border-amber-300 bg-amber-400 px-4 py-2 text-sm font-extrabold text-slate-950 shadow-[0_8px_24px_rgba(245,158,11,0.45)] transition-transform hover:bg-amber-300 active:scale-95"
            >
              <Wrench className="h-4 w-4 shrink-0" />
              <span className="truncate">
                Sửa: {FAULT_TYPE_META[nearestRepairTask.type].shortName} [E]
              </span>
            </button>
          )}
          {nearestMission && (
            <button
              type="button"
              data-testid="open-mission-btn"
              onClick={() => onOpenMission(nearestMission.id)}
              className="pointer-events-auto flex min-h-[48px] items-center gap-2 rounded-xl border border-teal-200 bg-teal-400 px-4 py-2 text-sm font-extrabold text-teal-950 shadow-[0_8px_24px_rgba(45,212,191,0.4)] transition-transform hover:bg-teal-300 active:scale-95"
            >
              <Sparkles className="h-4 w-4 shrink-0" />
              <span className="truncate">
                {nearestMission.shortName} [F]
              </span>
            </button>
          )}
          {nearestSprayTarget && onSprayAntivirus && (
            <button
              type="button"
              data-testid="spray-antivirus-btn"
              onClick={() => onSprayAntivirus(nearestSprayTarget.kind, nearestSprayTarget.id)}
              className={`pointer-events-auto flex min-h-[48px] items-center gap-2 rounded-xl border px-4 py-2 text-sm font-extrabold shadow-lg transition-transform active:scale-95 ${
                (selfVitals?.antivirusCharges ?? 0) > 0
                  ? 'border-lime-200 bg-lime-400 text-lime-950 hover:bg-lime-300'
                  : 'border-rose-400 bg-rose-950/90 text-rose-200'
              }`}
            >
              <SprayCan className="h-4 w-4 shrink-0" />
              <span className="truncate">
                {(selfVitals?.antivirusCharges ?? 0) > 0
                  ? `Xịt ${nearestSprayTarget.label} [G]`
                  : 'Hết thuốc! Tới Kháng virus'}
              </span>
            </button>
          )}
        </div>

        <div className="flex items-end justify-end gap-2">
        {emotesOpen && (
          <div className="pointer-events-auto hud-surface flex items-center gap-1 rounded-xl p-1.5">
            {EMOTES.map((em) => (
              <button
                key={em.id}
                type="button"
                onClick={() => {
                  onSendEmote(em.id);
                  setEmotesOpen(false);
                }}
                aria-label={`Biểu cảm ${em.label}`}
                className="flex h-11 w-11 items-center justify-center rounded-lg text-xl hover:bg-slate-700/60 active:scale-95"
              >
                {em.symbol}
              </button>
            ))}
          </div>
        )}

        <div className="pointer-events-auto flex flex-col items-end gap-1.5">
          <div className="flex flex-col items-end gap-1.5 sm:hidden">
            <button
              type="button"
              onClick={onLeaveRoom}
              aria-label="Rời phòng"
              className="hud-surface flex h-11 w-11 items-center justify-center rounded-full text-slate-300 hover:border-rose-400/70 hover:text-rose-200"
            >
              <LogOut className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
              className="hud-surface flex h-11 w-11 items-center justify-center rounded-full text-slate-200 hover:text-white"
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
          </div>

          <div className="hidden items-center gap-1 sm:flex">
            <button
              type="button"
              onClick={onZoomOut}
              aria-label="Thu nhỏ"
              className="hud-surface flex h-10 w-10 items-center justify-center rounded-lg text-slate-200 hover:text-white"
            >
              <ZoomOut className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onZoomIn}
              aria-label="Phóng to"
              className="hud-surface flex h-10 w-10 items-center justify-center rounded-lg text-slate-200 hover:text-white"
            >
              <ZoomIn className="h-4 w-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setEmotesOpen((o) => !o)}
            aria-label="Mở biểu cảm"
            aria-pressed={emotesOpen}
            className={`hud-surface flex h-12 w-12 items-center justify-center rounded-full transition-colors ${
              emotesOpen ? 'border-[#38bdf8] text-[#7dd3fc]' : 'text-slate-100 hover:text-white'
            }`}
          >
            <Smile className="h-5 w-5" />
          </button>
        </div>
        </div>
      </div>
    </div>
  );
}
