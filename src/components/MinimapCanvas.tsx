import { useEffect, useRef } from 'react';
import { CORRIDORS, ROOMS } from '../shared/shipLayout';
import {
  SUIT_COLORS,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  type PlayerState,
  type RepairRoundState,
  type RoomId,
  type ShipHazardState,
} from '../shared/types';

interface MinimapCanvasProps {
  players: PlayerState[];
  selfId: string;
  targetRoomId: RoomId | null;
  repairRound?: RepairRoundState | null;
  hazards?: ShipHazardState | null;
  onOpenFullMap: () => void;
}

const SUIT_MAP = new Map(SUIT_COLORS.map((c) => [c.id, c.primary]));

export function MinimapCanvas({
  players,
  selfId,
  targetRoomId,
  repairRound,
  hazards,
  onOpenFullMap,
}: MinimapCanvasProps) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const pad = 6;
    const scale = Math.min((w - pad * 2) / WORLD_WIDTH, (h - pad * 2) / WORLD_HEIGHT);
    const ox = (w - WORLD_WIDTH * scale) / 2;
    const oy = (h - WORLD_HEIGHT * scale) / 2;

    const brokenCounts = new Map<RoomId, { count: number; impact: boolean }>();
    if (repairRound) {
      for (const t of repairRound.tasks) {
        if (t.fixed) continue;
        const prev = brokenCounts.get(t.roomId) ?? { count: 0, impact: false };
        brokenCounts.set(t.roomId, { count: prev.count + 1, impact: prev.impact || Boolean(t.fromAsteroid) });
      }
    }

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(7, 13, 24, 0.94)';
    ctx.fillRect(0, 0, w, h);

    // Corridors
    ctx.fillStyle = 'rgba(71, 85, 105, 0.72)';
    for (const c of CORRIDORS) {
      ctx.fillRect(ox + c.x * scale, oy + c.y * scale, c.w * scale, c.h * scale);
    }

    const nestRooms = new Set<RoomId>(
      (hazards?.outbreak?.nests ?? []).filter((n) => n.revealed).map((n) => n.roomId)
    );

    // All 24 rooms colored subtly by trim (lime for virus nest, amber/rose for repair)
    for (const r of ROOMS) {
      const isTarget = r.id === targetRoomId;
      const info = brokenCounts.get(r.id);
      const isBroken = Boolean(info);
      const isImpact = Boolean(info?.impact);
      const hasNest = nestRooms.has(r.id);
      ctx.fillStyle = hasNest
        ? 'rgba(132, 204, 22, 0.36)'
        : isTarget
        ? 'rgba(56, 189, 248, 0.45)'
        : isImpact
        ? 'rgba(244, 63, 94, 0.34)'
        : isBroken
        ? 'rgba(245, 158, 11, 0.28)'
        : 'rgba(30, 41, 59, 0.95)';
      ctx.fillRect(ox + r.x * scale, oy + r.y * scale, r.w * scale, r.h * scale);
      ctx.strokeStyle = hasNest ? '#a3e635' : isTarget ? '#38bdf8' : isImpact ? '#fb7185' : isBroken ? '#fbbf24' : r.wallTrim;
      ctx.lineWidth = hasNest || isTarget || isBroken ? 1.8 : 1;
      ctx.strokeRect(ox + r.x * scale, oy + r.y * scale, r.w * scale, r.h * scale);

      if (hasNest || isBroken) {
        const cx = ox + (r.x + r.w / 2) * scale;
        const cy = oy + (r.y + r.h / 2) * scale;
        ctx.fillStyle = hasNest ? '#a3e635' : isImpact ? '#fb7185' : '#fbbf24';
        ctx.beginPath();
        ctx.arc(cx, cy, hasNest || (info && info.count > 1) ? 4.4 : 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }

    // Players (only living crew — dead players leave bodies only, no ghosts)
    for (const p of players) {
      if (p.isDead) continue;
      const px = ox + p.x * scale;
      const py = oy + p.y * scale;
      ctx.fillStyle = SUIT_MAP.get(p.colorId) ?? '#ffffff';
      ctx.beginPath();
      ctx.arc(px, py, p.id === selfId ? 3.8 : 2.8, 0, Math.PI * 2);
      ctx.fill();
      if (p.id === selfId) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
    }
  }, [players, selfId, targetRoomId, repairRound, hazards]);

  return (
    <button
      type="button"
      onClick={onOpenFullMap}
      aria-label="Mở bản đồ toàn tàu"
      className="hud-surface group overflow-hidden rounded-lg p-1 text-left transition-colors hover:border-[#38bdf8]/70 focus-visible:outline-2 focus-visible:outline-[#38bdf8]"
    >
      <canvas ref={ref} width={164} height={108} className="block h-[80px] w-[122px] sm:h-[100px] sm:w-[152px] rounded-[5px]" />
      <div className="mt-1 flex items-center justify-between px-1 pb-0.5 font-mono-num text-[10px] font-bold tracking-wider text-slate-300 group-hover:text-white">
        <span>TÀU K-8</span>
        <span>[M]</span>
      </div>
    </button>
  );
}
