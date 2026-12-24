import { useEffect, useRef } from 'react';
import { Camera, VideoOff, X } from 'lucide-react';
import { CCTV_ROOMS, ZOMBIE_VARIANT_META, pruneExpiredPings } from '../shared/enhancements';
import { getRoomById } from '../shared/shipLayout';
import { isCctvDisabled, isMagneticStormActive } from '../shared/voyageSystems';
import { SUIT_COLORS, type PlayerState, type ShipHazardState } from '../shared/types';

interface CctvModalProps {
  open: boolean;
  onClose: () => void;
  players: PlayerState[];
  hazards: ShipHazardState | null;
  nowMs: number;
}

const COLOR_HEX = new Map(SUIT_COLORS.map((c) => [c.id, c.primary]));

function CameraFeedCanvas({
  roomId,
  players,
  hazards,
  offlineReason,
  nowMs,
}: {
  roomId: (typeof CCTV_ROOMS)[number];
  players: PlayerState[];
  hazards: ShipHazardState | null;
  offlineReason: string | null;
  nowMs: number;
}) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    if (offlineReason) {
      ctx.fillStyle = '#070b14';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 420; i++) {
        const rx = Math.random() * w;
        const ry = Math.random() * h;
        const v = Math.floor(Math.random() * 65);
        ctx.fillStyle = `rgb(${v},${v + 8},${v + 16})`;
        ctx.fillRect(rx, ry, 2, 2);
      }
      ctx.fillStyle = 'rgba(244,63,94,0.88)';
      ctx.font = '700 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(offlineReason, w / 2, h / 2);
      return;
    }

    const room = getRoomById(roomId);
    if (!room) return;

    // Background & room boundary
    ctx.fillStyle = '#09111f';
    ctx.fillRect(0, 0, w, h);

    const pad = 16;
    const scaleX = (w - pad * 2) / room.w;
    const scaleY = (h - pad * 2) / room.h;
    const scale = Math.min(scaleX, scaleY);
    const ox = (w - room.w * scale) / 2 - room.x * scale;
    const oy = (h - room.h * scale) / 2 - room.y * scale;

    ctx.fillStyle = room.floorBase;
    ctx.strokeStyle = room.wallTrim;
    ctx.lineWidth = 2;
    ctx.fillRect(room.x * scale + ox, room.y * scale + oy, room.w * scale, room.h * scale);
    ctx.strokeRect(room.x * scale + ox, room.y * scale + oy, room.w * scale, room.h * scale);

    // Subtle scanline grid
    ctx.fillStyle = 'rgba(56,189,248,0.04)';
    for (let sy = 0; sy < h; sy += 4) {
      ctx.fillRect(0, sy, w, 1);
    }

    // Disinfect fog overlay
    const hasFog = hazards?.outbreak?.fogZones?.some((f) => f.roomId === roomId && f.expiresAt > nowMs);
    if (hasFog) {
      ctx.fillStyle = 'rgba(34,211,238,0.22)';
      ctx.fillRect(room.x * scale + ox, room.y * scale + oy, room.w * scale, room.h * scale);
    }

    // Defenses
    for (const d of hazards?.defenses ?? []) {
      if (d.roomId !== roomId) continue;
      const sx = d.x * scale + ox;
      const sy = d.y * scale + oy;
      ctx.fillStyle = d.kind === 'turret' ? '#38bdf8' : '#fbbf24';
      ctx.fillRect(sx - 5, sy - 5, 10, 10);
    }

    // Acid pools
    for (const pool of hazards?.outbreak?.acidPools ?? []) {
      if (pool.x < room.x || pool.x > room.x + room.w || pool.y < room.y || pool.y > room.y + room.h) continue;
      ctx.fillStyle = 'rgba(132,204,22,0.55)';
      ctx.beginPath();
      ctx.arc(pool.x * scale + ox, pool.y * scale + oy, Math.max(4, pool.radius * scale), 0, Math.PI * 2);
      ctx.fill();
    }

    // Virus nests
    for (const nest of hazards?.outbreak?.nests ?? []) {
      if (nest.roomId !== roomId) continue;
      const sx = nest.x * scale + ox;
      const sy = nest.y * scale + oy;
      ctx.fillStyle = '#a3e635';
      ctx.beginPath();
      ctx.arc(sx, sy, 7, 0, Math.PI * 2);
      ctx.fill();
    }

    // Zombies
    for (const z of hazards?.outbreak?.zombies ?? []) {
      if (z.x < room.x - 10 || z.x > room.x + room.w + 10 || z.y < room.y - 10 || z.y > room.y + room.h + 10) continue;
      const sx = z.x * scale + ox;
      const sy = z.y * scale + oy;
      const vMeta = ZOMBIE_VARIANT_META[z.variant ?? 'normal'];
      ctx.fillStyle = vMeta.arm;
      ctx.beginPath();
      ctx.arc(sx, sy, z.variant === 'tank' ? 6.5 : 4.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Players (living only)
    for (const p of players) {
      if (p.isDead) continue;
      if (p.x < room.x - 10 || p.x > room.x + room.w + 10 || p.y < room.y - 10 || p.y > room.y + room.h + 10) continue;
      const sx = p.x * scale + ox;
      const sy = p.y * scale + oy;
      ctx.fillStyle = COLOR_HEX.get(p.colorId) ?? '#38bdf8';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(sx, sy, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Active pings
    for (const ping of pruneExpiredPings(hazards?.pings, nowMs)) {
      if (ping.roomId !== roomId) continue;
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(ping.x * scale + ox, ping.y * scale + oy, 9, 0, Math.PI * 2);
      ctx.stroke();
    }
  }, [roomId, players, hazards, offlineReason, nowMs]);

  return (
    <canvas
      ref={ref}
      width={260}
      height={150}
      className="h-[132px] w-full rounded-lg border border-slate-700/70 bg-[#060a12]"
    />
  );
}

export function CctvModal({ open, onClose, players, hazards, nowMs }: CctvModalProps) {
  if (!open) return null;
  const powerOutage = Boolean(hazards?.powerOutage);
  const storm = isMagneticStormActive(hazards?.voyage, nowMs);
  const sabotaged = isCctvDisabled(hazards?.voyage, nowMs) && !storm;
  const offlineReason = powerOutage
    ? 'MẤT TÍN HIỆU · MẤT ĐIỆN'
    : storm
    ? 'NHIỄU SÓNG · BÃO TỪ'
    : sabotaged
    ? 'CÁP CAMERA BỊ CẮT!'
    : null;
  const offlineDesc = powerOutage
    ? 'Hệ thống mất điện — toàn bộ camera tạm ngưng hoạt động.'
    : storm
    ? 'Bão từ vũ trụ đang gây nhiễu — ổn định tại Phòng Liên lạc hoặc bảng Hành trình.'
    : sabotaged
    ? `Nguồn camera bị kẻ phá hoại cắt! Khôi phục sau ${Math.max(0, Math.ceil(((hazards?.voyage?.cctvDisabledUntil ?? 0) - nowMs) / 1000))}s.`
    : 'Theo dõi trực tiếp 6 khu vực trọng yếu trên tàu K-8';

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/75 p-3 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="hud-surface flex max-h-[92dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl p-4 sm:p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex shrink-0 items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            {offlineReason ? (
              <VideoOff className="h-5 w-5 text-rose-400" />
            ) : (
              <Camera className="h-5 w-5 text-cyan-300" />
            )}
            <div>
              <h2 className="font-display text-lg font-bold tracking-wide text-slate-100">
                CAMERA AN NINH (CCTV)
              </h2>
              <p className="text-xs text-slate-400">{offlineDesc}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-700 bg-slate-800/80 p-1.5 text-slate-300 hover:border-cyan-400/50 hover:text-white"
            aria-label="Đóng CCTV"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto pr-0.5">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {CCTV_ROOMS.map((roomId, idx) => {
            const room = getRoomById(roomId);
            const zCount =
              hazards?.outbreak?.zombies.filter((z) => {
                if (!room) return false;
                return z.x >= room.x && z.x <= room.x + room.w && z.y >= room.y && z.y <= room.y + room.h;
              }).length ?? 0;
            const pCount = players.filter((p) => !p.isDead && p.roomId === roomId).length;
            return (
              <div
                key={roomId}
                className="rounded-xl border border-slate-700/70 bg-slate-900/70 p-2"
              >
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="font-mono font-semibold text-cyan-300">
                    CAM 0{idx + 1} · {room?.shortName ?? roomId}
                  </span>
                  <span className="font-mono text-[11px] text-slate-400">
                    {offlineReason ? 'OFF' : `👤${pCount}${zCount > 0 ? ` · ☣${zCount}` : ''}`}
                  </span>
                </div>
                <CameraFeedCanvas
                  roomId={roomId}
                  players={players}
                  hazards={hazards}
                  offlineReason={offlineReason}
                  nowMs={nowMs}
                />
              </div>
            );
          })}
        </div>
        </div>
      </div>
    </div>
  );
}
