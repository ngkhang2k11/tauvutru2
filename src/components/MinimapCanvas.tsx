import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Map as MapIcon } from 'lucide-react';
import { getSleepDebtHours } from '../shared/dayNight';
import { canJobRepair, canJobWeldBreach, getJobMeta } from '../shared/jobs';
import { BLADDER_URGENT_THRESHOLD, getBladderValue } from '../shared/shipHazards';
import { CORRIDORS, ROOMS, getRoomById } from '../shared/shipLayout';
import { K8_BRIG_ZONE } from '../shared/tacticalBoarding';
import {
  SUIT_COLORS,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  type CrewJobId,
  type PlayerState,
  type PlayerVitals,
  type RepairRoundState,
  type RoomId,
  type ShipHazardState,
  type SocialState,
} from '../shared/types';

interface MinimapCanvasProps {
  players: PlayerState[];
  selfId: string;
  selfJob?: CrewJobId;
  selfVitals?: PlayerVitals | null;
  targetRoomId: RoomId | null;
  repairRound?: RepairRoundState | null;
  hazards?: ShipHazardState | null;
  socialState?: SocialState | null;
  onOpenFullMap: () => void;
  onNavigateToRoom?: (roomId: RoomId) => void;
}

const SUIT_MAP = new Map(SUIT_COLORS.map((c) => [c.id, c.primary]));

export const MinimapCanvas = memo(function MinimapCanvas({
  players,
  selfId,
  selfJob,
  selfVitals,
  targetRoomId,
  repairRound,
  hazards,
  socialState,
  onOpenFullMap,
  onNavigateToRoom,
}: MinimapCanvasProps) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const [collapsed, setCollapsed] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false
  );

  const summary = useMemo(() => {
    const jobMeta = getJobMeta(selfJob);
    const workplaceRoomId: RoomId = jobMeta?.homeRoomId ?? 'career_hall';

    const brokenCounts = new Map<RoomId, { count: number; impact: boolean; forMe: boolean }>();
    let totalFaults = 0;
    let myTaskCount = 0;

    if (repairRound) {
      for (const t of repairRound.tasks) {
        if (t.fixed) continue;
        totalFaults++;
        const forMe = canJobRepair(selfJob, t.roomId).ok;
        const prev = brokenCounts.get(t.roomId) ?? { count: 0, impact: false, forMe: false };
        brokenCounts.set(t.roomId, {
          count: prev.count + 1,
          impact: prev.impact || Boolean(t.fromAsteroid),
          forMe: prev.forMe || forMe,
        });
      }
    }

    const breachRooms = new Set<RoomId>();
    const canWeld = canJobWeldBreach(selfJob).ok;
    for (const b of hazards?.hullBreaches ?? []) {
      breachRooms.add(b.roomId);
      totalFaults++;
    }

    const emergencyRoomId = socialState?.emergency?.active ? socialState.emergency.roomId : null;
    if (emergencyRoomId) {
      totalFaults++;
    }

    const nestRooms = new Set<RoomId>(
      (hazards?.outbreak?.nests ?? []).filter((n) => n.revealed).map((n) => n.roomId)
    );

    // Rooms where the current player specifically needs to go
    const myTaskRooms = new Set<RoomId>();
    for (const [rid, info] of brokenCounts) {
      if (info.forMe) myTaskRooms.add(rid);
    }
    if (canWeld) {
      for (const rid of breachRooms) myTaskRooms.add(rid);
    }
    if (emergencyRoomId && canJobRepair(selfJob, emergencyRoomId).ok) {
      myTaskRooms.add(emergencyRoomId);
    }

    // Personal urgent needs
    const bladderVal = getBladderValue(selfVitals);
    if (bladderVal <= BLADDER_URGENT_THRESHOLD) {
      myTaskRooms.add('restroom');
    }
    if ((selfVitals?.hunger ?? 100) <= 30) {
      myTaskRooms.add('dining');
    }
    if (getSleepDebtHours(selfVitals ?? undefined) >= 1) {
      myTaskRooms.add('sleep_bay');
      myTaskRooms.add('dorm');
    }

    // Downed teammates: doctors rush to medbay or downed location; crew can help carry
    const hasDowned = players.some((p) => !p.isDead && p.isDowned && p.id !== selfId);
    if (hasDowned) {
      for (const p of players) {
        if (!p.isDead && p.isDowned && p.id !== selfId && p.roomId) {
          myTaskRooms.add(p.roomId);
        }
      }
      if (selfJob === 'doctor') {
        myTaskRooms.add('medbay');
      }
    }

    // Include workplace room count hint
    if (!selfJob) {
      myTaskRooms.add('career_hall');
    }
    myTaskCount = myTaskRooms.size;

    const workplaceName = jobMeta ? `${jobMeta.icon} ${getRoomById(workplaceRoomId)?.shortName ?? jobMeta.shortName}` : 'Chọn nghề';
    const faultRoomList: RoomId[] = [];
    if (emergencyRoomId) faultRoomList.push(emergencyRoomId);
    for (const rid of breachRooms) if (!faultRoomList.includes(rid)) faultRoomList.push(rid);
    for (const rid of brokenCounts.keys()) if (!faultRoomList.includes(rid)) faultRoomList.push(rid);
    for (const rid of nestRooms) if (!faultRoomList.includes(rid)) faultRoomList.push(rid);

    return {
      workplaceRoomId,
      workplaceName,
      brokenCounts,
      breachRooms,
      emergencyRoomId,
      nestRooms,
      myTaskRooms,
      faultRoomList,
      totalFaults,
      myTaskCount,
    };
  }, [selfJob, selfVitals, repairRound, hazards, socialState, players, selfId]);

  useEffect(() => {
    if (collapsed) return;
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

    const {
      workplaceRoomId,
      brokenCounts,
      breachRooms,
      emergencyRoomId,
      nestRooms,
      myTaskRooms,
    } = summary;

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(7, 13, 24, 0.95)';
    ctx.fillRect(0, 0, w, h);

    // Corridors
    ctx.fillStyle = 'rgba(71, 85, 105, 0.7)';
    for (const c of CORRIDORS) {
      ctx.fillRect(ox + c.x * scale, oy + c.y * scale, c.w * scale, c.h * scale);
    }

    // All rooms with clear semantic color coding
    for (const r of ROOMS) {
      const isWorkplace = r.id === workplaceRoomId;
      const isMyTask = myTaskRooms.has(r.id);
      const isTarget = r.id === targetRoomId;
      const info = brokenCounts.get(r.id);
      const isBroken = Boolean(info);
      const isImpact = Boolean(info?.impact);
      const hasBreach = breachRooms.has(r.id);
      const isEmergency = r.id === emergencyRoomId;
      const hasNest = nestRooms.has(r.id);
      const hasFault = isEmergency || hasBreach || isBroken || hasNest;

      if (isEmergency || hasBreach) {
        ctx.fillStyle = 'rgba(244, 63, 94, 0.45)';
      } else if (hasNest) {
        ctx.fillStyle = 'rgba(132, 204, 22, 0.36)';
      } else if (isImpact) {
        ctx.fillStyle = 'rgba(244, 63, 94, 0.34)';
      } else if (isBroken) {
        ctx.fillStyle = 'rgba(245, 158, 11, 0.32)';
      } else if (isMyTask) {
        ctx.fillStyle = 'rgba(56, 189, 248, 0.34)';
      } else if (isWorkplace) {
        ctx.fillStyle = 'rgba(45, 212, 191, 0.30)';
      } else if (isTarget) {
        ctx.fillStyle = 'rgba(56, 189, 248, 0.28)';
      } else {
        ctx.fillStyle = 'rgba(30, 41, 59, 0.94)';
      }

      const rx = ox + r.x * scale;
      const ry = oy + r.y * scale;
      const rw = r.w * scale;
      const rh = r.h * scale;
      ctx.fillRect(rx, ry, rw, rh);

      if (isEmergency || hasBreach) {
        ctx.strokeStyle = '#fb7185';
        ctx.lineWidth = 2;
      } else if (hasNest) {
        ctx.strokeStyle = '#a3e635';
        ctx.lineWidth = 1.8;
      } else if (isTarget) {
        ctx.strokeStyle = '#e0f2fe';
        ctx.lineWidth = 2;
      } else if (isMyTask) {
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1.9;
      } else if (isWorkplace) {
        ctx.strokeStyle = '#2dd4bf';
        ctx.lineWidth = 1.9;
      } else if (isImpact) {
        ctx.strokeStyle = '#fb7185';
        ctx.lineWidth = 1.7;
      } else if (isBroken) {
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 1.6;
      } else {
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
        ctx.lineWidth = 0.85;
      }
      ctx.strokeRect(rx, ry, rw, rh);

      const cx = rx + rw / 2;
      const cy = ry + rh / 2;

      // Workplace diamond marker (teal)
      if (isWorkplace) {
        ctx.fillStyle = '#2dd4bf';
        ctx.beginPath();
        ctx.moveTo(cx, cy - 3.6);
        ctx.lineTo(cx + 3.6, cy);
        ctx.lineTo(cx, cy + 3.6);
        ctx.lineTo(cx - 3.6, cy);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#06201f';
        ctx.lineWidth = 0.9;
        ctx.stroke();
      }

      // Personal task marker (bright sky ring if also workplace or standalone dot)
      if (isMyTask && !hasFault) {
        ctx.strokeStyle = '#7dd3fc';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(cx, cy, isWorkplace ? 5.2 : 3.2, 0, Math.PI * 2);
        ctx.stroke();
        if (!isWorkplace) {
          ctx.fillStyle = '#38bdf8';
          ctx.beginPath();
          ctx.arc(cx, cy, 1.9, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Fault markers (ship faults / breaches / emergency / virus nest)
      if (hasFault) {
        const dotColor = isEmergency || hasBreach || isImpact
          ? '#fb7185'
          : hasNest
          ? '#a3e635'
          : '#fbbf24';
        ctx.fillStyle = dotColor;
        ctx.beginPath();
        ctx.arc(cx, cy, isEmergency || hasBreach || hasNest || (info && info.count > 1) ? 4.2 : 3.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = isMyTask ? '#7dd3fc' : '#0f172a';
        ctx.lineWidth = isMyTask ? 1.5 : 0.9;
        ctx.stroke();
      }
    }

    // West Wing Brig marker (Phòng Giam Cánh Tây)
    const selfCarryingPrisoner = Boolean(players.find((p) => p.id === selfId)?.carryingEnemyId);
    const brigCount = hazards?.prisoners?.length ?? 0;
    const bx = ox + K8_BRIG_ZONE.x * scale;
    const by = oy + K8_BRIG_ZONE.y * scale;
    const bw = Math.max(8, K8_BRIG_ZONE.w * scale);
    const bh = Math.max(6, K8_BRIG_ZONE.h * scale);
    ctx.save();
    ctx.fillStyle = selfCarryingPrisoner ? 'rgba(167, 139, 250, 0.55)' : 'rgba(139, 92, 246, 0.28)';
    ctx.strokeStyle = selfCarryingPrisoner ? '#f5d0fe' : '#a78bfa';
    ctx.lineWidth = selfCarryingPrisoner ? 2.2 : 1.2;
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeRect(bx, by, bw, bh);
    if (brigCount > 0 || selfCarryingPrisoner) {
      ctx.fillStyle = '#f5d0fe';
      ctx.font = 'bold 8px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(brigCount > 0 ? `G${brigCount}` : 'G', bx + bw / 2, by + bh / 2);
    }
    ctx.restore();

    // Navigation line from self to selected target room (or Brig when carrying a prisoner!)
    const selfPlayer = players.find((p) => p.id === selfId && !p.isDead);
    if (selfPlayer && selfCarryingPrisoner) {
      ctx.save();
      ctx.strokeStyle = 'rgba(216, 180, 254, 0.95)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([3, 2]);
      ctx.beginPath();
      ctx.moveTo(ox + selfPlayer.x * scale, oy + selfPlayer.y * scale);
      ctx.lineTo(ox + K8_BRIG_ZONE.centerX * scale, oy + K8_BRIG_ZONE.centerY * scale);
      ctx.stroke();
      ctx.restore();
    } else if (selfPlayer && targetRoomId) {
      const target = getRoomById(targetRoomId);
      if (target) {
        ctx.save();
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
        ctx.lineWidth = 1.2;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(ox + selfPlayer.x * scale, oy + selfPlayer.y * scale);
        ctx.lineTo(ox + (target.x + target.w / 2) * scale, oy + (target.y + target.h / 2) * scale);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Other living players (subtle)
    for (const p of players) {
      if (p.isDead || p.id === selfId) continue;
      const px = ox + p.x * scale;
      const py = oy + p.y * scale;
      ctx.fillStyle = p.isDowned ? '#fb7185' : SUIT_MAP.get(p.colorId) ?? '#cbd5e1';
      ctx.beginPath();
      ctx.arc(px, py, p.isDowned ? 3.2 : 2.1, 0, Math.PI * 2);
      ctx.fill();
      if (p.isDowned) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }

    // Self marker on top with crisp white ring
    if (selfPlayer) {
      const sx = ox + selfPlayer.x * scale;
      const sy = oy + selfPlayer.y * scale;
      ctx.fillStyle = SUIT_MAP.get(selfPlayer.colorId) ?? '#ffffff';
      ctx.beginPath();
      ctx.arc(sx, sy, 3.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }, [collapsed, players, selfId, targetRoomId, summary]);

  return (
    <div
      data-testid="corner-minimap"
      className="hud-surface flex flex-col overflow-hidden rounded-lg border border-slate-600/60 p-1 text-left shadow-lg"
    >
      <div className="flex items-center justify-between gap-1 px-1 pb-1">
        <button
          type="button"
          onClick={onOpenFullMap}
          className="flex items-center gap-1 text-[10px] font-bold tracking-wider text-slate-200 hover:text-white"
          title="Nhấn để mở bản đồ lớn toàn tàu [M]"
        >
          <MapIcon className="h-3 w-3 text-sky-300" />
          <span>K-8</span>
          {summary.totalFaults > 0 && (
            <span className="font-mono-num rounded bg-amber-500/25 px-1 text-[9px] text-amber-300">
              {summary.totalFaults} lỗi
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          aria-label={collapsed ? 'Mở bản đồ nhỏ' : 'Thu gọn bản đồ nhỏ'}
          className="flex h-5 w-5 items-center justify-center rounded text-slate-400 hover:bg-slate-800 hover:text-white"
        >
          {collapsed ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
        </button>
      </div>

      {!collapsed && (
        <>
          <div className="overflow-hidden rounded-[5px] border border-slate-700/70 transition-colors hover:border-[#38bdf8]/80">
            <canvas
              ref={ref}
              width={216}
              height={142}
              onClick={(e) => {
                const canvas = ref.current;
                if (!canvas) return;
                const rect = canvas.getBoundingClientRect();
                const cx = ((e.clientX - rect.left) / rect.width) * canvas.width;
                const cy = ((e.clientY - rect.top) / rect.height) * canvas.height;
                const pad = 6;
                const scale = Math.min((canvas.width - pad * 2) / WORLD_WIDTH, (canvas.height - pad * 2) / WORLD_HEIGHT);
                const ox = (canvas.width - WORLD_WIDTH * scale) / 2;
                const oy = (canvas.height - WORLD_HEIGHT * scale) / 2;
                const wx = (cx - ox) / scale;
                const wy = (cy - oy) / scale;
                const hit = ROOMS.find((r) => wx >= r.x && wx <= r.x + r.w && wy >= r.y && wy <= r.y + r.h);
                if (hit && onNavigateToRoom) {
                  onNavigateToRoom(hit.id);
                } else {
                  onOpenFullMap();
                }
              }}
              aria-label="Chạm trực tiếp vào phòng để dẫn đường nhanh"
              title="Chạm phòng để dẫn đường ngay (hoặc nhấn [M] mở bản đồ lớn)"
              className="block h-[84px] w-[128px] cursor-pointer sm:h-[118px] sm:w-[180px]"
            />
          </div>
          <div className="mt-1 flex flex-wrap items-center justify-between gap-x-1 gap-y-0.5 px-0.5 text-[10px] font-semibold leading-tight text-slate-300 sm:text-[9px]">
            <button
              type="button"
              onClick={() => onNavigateToRoom?.(summary.workplaceRoomId)}
              className="flex items-center gap-0.5 rounded px-1 py-1 hover:bg-teal-500/20 hover:text-teal-200 sm:px-0.5 sm:py-0.5"
              title={`Dẫn đường tới nơi làm việc: ${summary.workplaceName}`}
            >
              <span className="inline-block h-1.5 w-1.5 rotate-45 bg-teal-300" />
              Làm việc
            </button>
            <button
              type="button"
              onClick={() => {
                const first = Array.from(summary.myTaskRooms)[0];
                if (first && onNavigateToRoom) onNavigateToRoom(first);
                else onOpenFullMap();
              }}
              className="flex items-center gap-0.5 rounded px-1 py-1 hover:bg-sky-500/20 hover:text-sky-200 sm:px-0.5 sm:py-0.5"
              title="Dẫn đường tới việc cần làm / nhu cầu khẩn"
            >
              <span className="inline-block h-1.5 w-1.5 rounded-full bg-sky-400" />
              Việc tôi{summary.myTaskCount > 0 ? `(${summary.myTaskCount})` : ''}
            </button>
            <button
              type="button"
              onClick={() => {
                const first = summary.faultRoomList[0];
                if (first && onNavigateToRoom) onNavigateToRoom(first);
                else onOpenFullMap();
              }}
              className="flex items-center gap-0.5 rounded px-1 py-1 hover:bg-amber-500/20 hover:text-amber-200 sm:px-0.5 sm:py-0.5"
              title="Dẫn đường tới lỗi tàu / vết nứt gần nhất"
            >
              <span className="inline-block h-1.5 w-1.5 rounded-full bg-amber-400" />
              Lỗi tàu
            </button>
          </div>
          <button
            type="button"
            onClick={onOpenFullMap}
            className="mt-0.5 hidden w-full items-center justify-between truncate rounded px-0.5 text-[9px] text-slate-400 hover:text-sky-200 sm:flex"
          >
            <span className="truncate">{summary.workplaceName}</span>
            <span className="font-mono-num ml-1 shrink-0">[M]</span>
          </button>
        </>
      )}
    </div>
  );
});
