import { useState } from 'react';
import { Radio, X } from 'lucide-react';
import { MAP_PING_META, pruneExpiredPings } from '../shared/enhancements';
import { ROOM_MISSIONS } from '../shared/missions';
import { FAULT_TYPE_META, getBrokenTasksByRoom } from '../shared/repairs';
import { CORRIDORS, DOORWAYS, ROOMS } from '../shared/shipLayout';
import { K8_BRIG_ZONE } from '../shared/tacticalBoarding';
import { VENTS, VENT_EDGES } from '../shared/vents';
import { DRONE_META, isMagneticStormActive } from '../shared/voyageSystems';
import {
  MAX_PLAYERS_PER_ROOM,
  SUIT_COLORS,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  type ActiveRepairTask,
  type MapPingKind,
  type PlayerState,
  type RepairRoundState,
  type RoomId,
  type ShipHazardState,
} from '../shared/types';

interface ShipMapModalProps {
  open: boolean;
  onClose: () => void;
  players: PlayerState[];
  selfId: string;
  targetRoomId: RoomId | null;
  repairRound?: RepairRoundState | null;
  hazards?: ShipHazardState | null;
  isImpostor?: boolean;
  selfShipId?: 'k8' | 'enemy';
  onSelectRoom: (roomId: RoomId | null) => void;
  onSendPing?: (kind: MapPingKind, roomId: RoomId) => void;
}

const SUIT_MAP = new Map(SUIT_COLORS.map((c) => [c.id, c.primary]));
const PING_KINDS: MapPingKind[] = ['zombie', 'need_oil', 'on_my_way', 'help'];

export function ShipMapModal({
  open,
  onClose,
  players,
  selfId,
  targetRoomId,
  repairRound,
  hazards,
  isImpostor = false,
  selfShipId = 'k8',
  onSelectRoom,
  onSendPing,
}: ShipMapModalProps) {
  const [pingKind, setPingKind] = useState<MapPingKind | null>(null);
  if (!open) return null;
  if (selfShipId === 'enemy') {
    return (
      <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm">
        <div className="w-full max-w-sm rounded-2xl border border-rose-500/50 bg-[#0d1220] p-5 text-center shadow-2xl">
          <div className="mb-2 flex items-center justify-between">
            <span className="font-display text-sm font-bold text-rose-300">MẤT TÍN HIỆU BẢN ĐỒ</span>
            <button
              type="button"
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700 text-slate-300 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <p className="text-xs leading-relaxed text-slate-300">
            Bạn đang ở trên <strong className="text-rose-200">tàu địch</strong> nên bản đồ Tàu K-8 tạm ẩn.
            Hãy quay lại qua <strong className="text-emerald-300">cầu đổ bộ</strong> ở Cửa ra/vào để kết nối lại tín hiệu!
          </p>
        </div>
      </div>
    );
  }

  const nowMs = Date.now();
  const stormActive = isMagneticStormActive(hazards?.voyage, nowMs);
  const activePings = pruneExpiredPings(hazards?.pings, nowMs);
  const handleRoomClick = (roomId: RoomId) => {
    if (pingKind && onSendPing) {
      onSendPing(pingKind, roomId);
      setPingKind(null);
      onClose();
      return;
    }
    onSelectRoom(roomId);
    onClose();
  };

  const self = players.find((p) => p.id === selfId);
  const brokenByRoom: Map<RoomId, ActiveRepairTask[]> = repairRound
    ? getBrokenTasksByRoom(repairRound)
    : new Map<RoomId, ActiveRepairTask[]>();
  const revealedNestLevelByRoom = new Map<RoomId, number>();
  for (const n of hazards?.outbreak?.nests ?? []) {
    if (!n.revealed) continue;
    const prev = revealedNestLevelByRoom.get(n.roomId) ?? 0;
    const lv = n.level ?? 1;
    if (lv > prev) revealedNestLevelByRoom.set(n.roomId, lv);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/68 p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Bản đồ toàn tàu K-8"
      onClick={onClose}
    >
      <div
        className="hud-surface flex max-h-[92dvh] w-full max-w-5xl flex-col overflow-hidden rounded-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 border-b border-slate-700/60 px-4 py-3 sm:px-5">
          <div>
            <h2 className="font-display text-lg font-bold tracking-wide text-slate-100 sm:text-xl">
              Bản đồ toàn tàu K-8
            </h2>
            <p className="text-xs text-slate-400">
              Chọn một phòng để hiện mũi tên dẫn đường · 31 phòng chức năng · {players.length}/{MAX_PLAYERS_PER_ROOM} thành viên
            </p>
          </div>
          <div className="flex items-center gap-2">
            {targetRoomId && (
              <button
                type="button"
                onClick={() => onSelectRoom(null)}
                className="min-h-[40px] rounded-lg border border-slate-600 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                Bỏ dẫn đường
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng bản đồ"
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-700 text-slate-200 hover:bg-slate-800"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-700/50 bg-slate-900/60 px-4 py-2 text-xs">
          <span className="mr-1 flex items-center gap-1 font-semibold text-slate-300">
            <Radio className="h-3.5 w-3.5 text-amber-300" />
            Ping nhanh:
          </span>
          {PING_KINDS.map((k) => {
            const meta = MAP_PING_META[k];
            const active = pingKind === k;
            return (
              <button
                key={k}
                type="button"
                onClick={() => setPingKind(active ? null : k)}
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                  active
                    ? 'border-white bg-slate-800 text-white'
                    : 'border-slate-700 bg-slate-900/80 text-slate-300 hover:border-slate-500'
                }`}
                style={active ? { borderColor: meta.color, color: meta.color } : undefined}
              >
                {meta.short}
              </button>
            );
          })}
          {pingKind && (
            <span className="ml-auto text-[11px] font-medium text-amber-300">
              Chọn 1 phòng trên bản đồ để ghim cảnh báo
            </span>
          )}
        </div>

        {stormActive && (
          <div className="border-b border-violet-400/50 bg-violet-950/60 px-4 py-2 text-center text-xs font-bold text-violet-100 animate-pulse">
            ⚡ Bão từ vũ trụ đang gây nhiễu sóng radar! Ổn định sóng tại Phòng Liên lạc hoặc bảng Hành trình [Y].
          </div>
        )}

        <div className="flex-1 overflow-auto p-3 sm:p-5">
          <div className="relative mx-auto aspect-[5240/4280] w-full max-w-[920px] rounded-lg border border-slate-700/70 bg-[#070d18]">
            <svg
              viewBox={`0 0 ${WORLD_WIDTH} ${WORLD_HEIGHT}`}
              className={`block h-full w-full ${stormActive ? 'opacity-65 contrast-125' : ''}`}
              role="img"
              aria-label="Sơ đồ 31 phòng tàu vũ trụ K-8"
            >
              {/* Outer hull shape (expanded 24-room ship, scaled 1.18x) */}
              <path
                d="M290 220 L1060 120 L3180 120 L3480 320 L4080 350 L4140 860 L4160 1000 Q4320 1450 4160 1900 L4140 2040 L4080 3440 L3440 3460 L3340 3460 L3200 3480 L1060 3480 L900 3200 L290 3180 L280 2680 L180 2060 L100 1940 L100 960 L180 840 Z"
                transform="scale(1.18)"
                fill="#111b2b"
                stroke="#334155"
                strokeWidth="14"
              />

              {/* Corridors & doorways */}
              {CORRIDORS.map((c) => (
                <rect key={c.id} x={c.x} y={c.y} width={c.w} height={c.h} fill="#283548" />
              ))}
              {DOORWAYS.map((d) => (
                <rect key={d.id} x={d.x} y={d.y} width={d.w} height={d.h} fill="#334155" />
              ))}

              {/* All 24 interactive rooms */}
              {ROOMS.map((r) => {
                const isHere = self?.roomId === r.id;
                const isTarget = targetRoomId === r.id;
                const brokenList = brokenByRoom.get(r.id) ?? [];
                const brokenTask = brokenList[0];
                const hasFault = brokenList.length > 0;
                const nestLevel = revealedNestLevelByRoom.get(r.id);
                const hasNest = Boolean(nestLevel);
                const faultShort =
                  brokenList.length > 1
                    ? `${brokenList.length} lỗi cần sửa`
                    : brokenTask
                    ? FAULT_TYPE_META[brokenTask.type].shortName
                    : '';
                const roomMission = ROOM_MISSIONS.find((m) => m.roomId === r.id);
                return (
                  <g
                    key={r.id}
                    className="cursor-pointer"
                    onClick={() => handleRoomClick(r.id)}
                  >
                    <rect
                      x={r.x}
                      y={r.y}
                      width={r.w}
                      height={r.h}
                      rx={18}
                      fill={
                        hasNest
                          ? 'rgba(132, 204, 22, 0.28)'
                          : isTarget
                          ? 'rgba(56, 189, 248, 0.32)'
                          : hasFault
                          ? 'rgba(245, 158, 11, 0.24)'
                          : isHere
                          ? 'rgba(45, 212, 191, 0.25)'
                          : '#1c283a'
                      }
                      stroke={hasNest ? '#a3e635' : isTarget ? '#38bdf8' : hasFault ? '#fbbf24' : isHere ? '#2dd4bf' : r.wallTrim}
                      strokeWidth={hasNest || isTarget || isHere || hasFault ? 16 : 8}
                    />
                    <text
                      x={r.x + r.w / 2}
                      y={r.y + r.h / 2 - 14}
                      textAnchor="middle"
                      fill="#f1f5f9"
                      fontSize="58"
                      fontWeight="700"
                      style={{ fontFamily: '"Be Vietnam Pro", sans-serif' }}
                    >
                      {r.shortName}
                    </text>
                    <text
                      x={r.x + r.w / 2}
                      y={r.y + r.h / 2 + 48}
                      textAnchor="middle"
                      fill={hasNest ? '#d9f99d' : hasFault ? '#fde68a' : roomMission ? '#5eead4' : '#94a3b8'}
                      fontSize="36"
                      fontWeight={hasNest || hasFault ? '700' : '500'}
                      style={{ fontFamily: '"Be Vietnam Pro", sans-serif' }}
                    >
                      {hasNest
                        ? `☣ Ổ Lv.${nestLevel}!`
                        : hasFault
                        ? `⚠ ${faultShort}`
                        : isHere
                        ? 'Bạn đang ở đây'
                        : isTarget
                        ? 'Đang dẫn đường'
                        : roomMission
                        ? `★ ${roomMission.shortName}`
                        : 'Chạm để đi'}
                    </text>
                  </g>
                );
              })}

              {/* Impostor-only dashed vent network */}
              {isImpostor && (
                <g pointerEvents="none">
                  {VENT_EDGES.map((edge, idx) => (
                    <line
                      key={idx}
                      x1={edge.from.x}
                      y1={edge.from.y}
                      x2={edge.to.x}
                      y2={edge.to.y}
                      stroke="rgba(244, 63, 94, 0.72)"
                      strokeWidth="12"
                      strokeDasharray="34 24"
                      strokeLinecap="round"
                    />
                  ))}
                  {VENTS.map((v) => (
                    <circle
                      key={v.id}
                      cx={v.x}
                      cy={v.y}
                      r={24}
                      fill="#9f1239"
                      stroke="#fda4af"
                      strokeWidth="7"
                    />
                  ))}
                </g>
              )}

              {/* Live crew positions (dead players are hidden — bodies only) */}
              {players
                .filter((p) => !p.isDead)
                .map((p) => (
                <g key={p.id}>
                  <circle
                    cx={p.x}
                    cy={p.y}
                    r={p.id === selfId ? 44 : 36}
                    fill={p.isDowned ? '#f43f5e' : SUIT_MAP.get(p.colorId) ?? '#fff'}
                    stroke={p.isDowned ? '#fecdd3' : '#0b1220'}
                    strokeWidth="12"
                  />
                  {p.isDowned && (
                    <circle
                      cx={p.x}
                      cy={p.y}
                      r={78}
                      fill="none"
                      stroke="#fb7185"
                      strokeWidth="10"
                      strokeDasharray="16 12"
                    />
                  )}
                  {p.id === selfId && (
                    <circle
                      cx={p.x}
                      cy={p.y}
                      r={68}
                      fill="none"
                      stroke="#ffffff"
                      strokeWidth="8"
                      strokeDasharray="18 14"
                    />
                  )}
                  <text
                    x={p.x}
                    y={p.y - 68}
                    textAnchor="middle"
                    fill="#ffffff"
                    fontSize="44"
                    fontWeight="700"
                    style={{ fontFamily: '"Be Vietnam Pro", sans-serif' }}
                  >
                    {p.name}
                  </text>
                </g>
              ))}
              {/* Active map pings */}
              {activePings.map((ping) => {
                const meta = MAP_PING_META[ping.kind];
                return (
                  <g key={ping.id} pointerEvents="none">
                    <circle
                      cx={ping.x}
                      cy={ping.y}
                      r={95}
                      fill="none"
                      stroke={meta.color}
                      strokeWidth="16"
                      strokeDasharray="28 18"
                    />
                    <text
                      x={ping.x}
                      y={ping.y - 115}
                      textAnchor="middle"
                      fill={meta.color}
                      fontSize="52"
                      fontWeight="700"
                      style={{ fontFamily: '"Be Vietnam Pro", sans-serif' }}
                    >
                      {meta.short}
                    </text>
                  </g>
                );
              })}
              {/* Active hull breaches */}
              {(hazards?.hullBreaches ?? []).map((br) => (
                <g key={br.id} pointerEvents="none">
                  <circle
                    cx={br.x}
                    cy={br.y}
                    r={78}
                    fill="rgba(244, 63, 94, 0.35)"
                    stroke="#fb7185"
                    strokeWidth="14"
                  />
                  <text
                    x={br.x}
                    y={br.y - 98}
                    textAnchor="middle"
                    fill="#fda4af"
                    fontSize="48"
                    fontWeight="700"
                    style={{ fontFamily: '"Be Vietnam Pro", sans-serif' }}
                  >
                    ⚠ Nứt O₂
                  </text>
                </g>
              ))}
              {/* Autonomous Drones */}
              {(hazards?.voyage?.drones ?? []).map((dr) => {
                const meta = DRONE_META[dr.kind];
                return (
                  <g key={dr.id} pointerEvents="none">
                    <circle
                      cx={dr.x}
                      cy={dr.y}
                      r={44}
                      fill="#0f172a"
                      stroke={meta.color}
                      strokeWidth="12"
                    />
                    <text
                      x={dr.x}
                      y={dr.y + 82}
                      textAnchor="middle"
                      fill={meta.color}
                      fontSize="38"
                      fontWeight="700"
                      style={{ fontFamily: '"JetBrains Mono", monospace' }}
                    >
                      🤖{meta.shortName} Lv.{dr.level}
                    </text>
                  </g>
                );
              })}
              {/* West Wing Brig (Phòng Giam Cánh Tây) */}
              <g
                className="cursor-pointer"
                onClick={() => {
                  onSelectRoom('main_engine');
                  onClose();
                }}
              >
                <rect
                  x={K8_BRIG_ZONE.x}
                  y={K8_BRIG_ZONE.y}
                  width={K8_BRIG_ZONE.w}
                  height={K8_BRIG_ZONE.h}
                  rx={22}
                  fill="rgba(139, 92, 246, 0.34)"
                  stroke="#c084fc"
                  strokeWidth="14"
                  strokeDasharray="24 14"
                />
                <text
                  x={K8_BRIG_ZONE.centerX}
                  y={K8_BRIG_ZONE.centerY + 14}
                  textAnchor="middle"
                  fill="#f5d0fe"
                  fontSize="44"
                  fontWeight="700"
                  style={{ fontFamily: '"Be Vietnam Pro", sans-serif' }}
                >
                  🔒 Giam{(hazards?.prisoners?.length ?? 0) > 0 ? ` (${hazards!.prisoners!.length})` : ''}
                </text>
              </g>
            </svg>
          </div>

          {/* Accessible room directory buttons below map (great on mobile!) */}
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {ROOMS.map((r) => {
              const isHere = self?.roomId === r.id;
              const isTarget = targetRoomId === r.id;
              const brokenList = brokenByRoom.get(r.id) ?? [];
              const brokenTask = brokenList[0];
              const hasFault = brokenList.length > 0;
              const roomMission = ROOM_MISSIONS.find((m) => m.roomId === r.id);
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => handleRoomClick(r.id)}
                  className={`min-h-[44px] rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                    isTarget
                      ? 'border-[#38bdf8] bg-[#38bdf8]/15 text-white'
                      : hasFault
                      ? 'border-amber-400/80 bg-amber-500/15 text-white'
                      : isHere
                      ? 'border-[#2dd4bf] bg-[#2dd4bf]/15 text-white'
                      : 'border-slate-700/70 bg-slate-900/60 text-slate-200 hover:border-slate-500'
                  }`}
                >
                  <div className="truncate font-semibold">{r.name}</div>
                  <div className={`mt-0.5 truncate text-[11px] ${hasFault ? 'font-semibold text-amber-300' : roomMission ? 'text-teal-300' : 'text-slate-400'}`}>
                    {brokenList.length > 1
                      ? `${brokenList.length} lỗi: ${FAULT_TYPE_META[brokenTask.type].shortName}...`
                      : brokenTask
                      ? `Cần sửa: ${FAULT_TYPE_META[brokenTask.type].name}`
                      : isHere
                      ? 'Vị trí hiện tại'
                      : isTarget
                      ? 'Mục tiêu đang chọn'
                      : roomMission
                      ? `★ ${roomMission.shortName}`
                      : r.role}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
