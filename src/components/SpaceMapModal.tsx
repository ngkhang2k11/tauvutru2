import { useEffect, useMemo, useRef, useState } from 'react';
import { Compass, Crosshair, Navigation, Radar, Shield, Swords, Users, X } from 'lucide-react';
import {
  GALAXY_DOCK_RANGE,
  GALAXY_IDENTIFY_RANGE,
  GALAXY_RADAR_RANGE,
  GALAXY_SIZE,
  SHARED_GALAXY_CODE,
  clampGalaxyCoord,
  type GalaxyEnemySummary,
  type GalaxyShipSummary,
  type GalaxySnapshot,
} from '../shared/openSpace';
import type { EscortFormation, ShipHazardState } from '../shared/types';
import { ESCORT_FORMATIONS, ESCORT_FORMATION_META } from '../shared/crewProgress';

interface SpaceMapModalProps {
  open: boolean;
  onClose: () => void;
  galaxy: GalaxySnapshot | null;
  roomCode: string;
  hazards: ShipHazardState | null;
  nowMs: number;
  onMoveTo: (x: number, y: number) => void;
  onScanRadar: () => void;
  onAttackTarget: (targetKind: 'enemy' | 'player_ship', targetId: string) => void;
  onSetEscortFormation?: (formation: EscortFormation) => void;
  onRenameShip?: (shipName: string) => void;
}

type SelectedTarget =
  | { kind: 'enemy'; item: GalaxyEnemySummary }
  | { kind: 'player_ship'; item: GalaxyShipSummary }
  | null;

export function SpaceMapModal({
  open,
  onClose,
  galaxy,
  roomCode,
  hazards,
  nowMs,
  onMoveTo,
  onScanRadar,
  onAttackTarget,
  onSetEscortFormation,
  onRenameShip,
}: SpaceMapModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [inputX, setInputX] = useState('500');
  const [inputY, setInputY] = useState('500');
  const [shipNameDraft, setShipNameDraft] = useState('');
  const [editingShipName, setEditingShipName] = useState(false);
  const [selected, setSelected] = useState<SelectedTarget>(null);
  const [hoverCoord, setHoverCoord] = useState<{ x: number; y: number } | null>(null);

  const selfShip = useMemo(
    () => galaxy?.ships.find((s) => s.isSelf) ?? null,
    [galaxy]
  );

  useEffect(() => {
    if (open && galaxy) {
      setInputX(String(galaxy.selfTargetX));
      setInputY(String(galaxy.selfTargetY));
    }
  }, [open, galaxy?.selfTargetX, galaxy?.selfTargetY]);

  useEffect(() => {
    if (open && selfShip && !editingShipName) {
      setShipNameDraft(selfShip.shipName);
    }
  }, [open, selfShip?.shipName, editingShipName]);

  const scanActive = Boolean(galaxy && nowMs < galaxy.scanActiveUntil);
  const scanLeftSec = scanActive && galaxy ? Math.max(0, Math.ceil((galaxy.scanActiveUntil - nowMs) / 1000)) : 0;

  const isFlying = Boolean(
    galaxy && Math.hypot(galaxy.selfTargetX - galaxy.selfX, galaxy.selfTargetY - galaxy.selfY) > 6
  );

  // Sync selected target with latest galaxy snapshot
  const resolvedSelected = useMemo<SelectedTarget>(() => {
    if (!selected || !galaxy) return null;
    if (selected.kind === 'enemy') {
      const found = galaxy.enemies.find((e) => e.id === selected.item.id);
      return found ? { kind: 'enemy', item: found } : null;
    }
    const found = galaxy.ships.find((s) => s.shipCode === selected.item.shipCode && !s.isSelf);
    return found ? { kind: 'player_ship', item: found } : null;
  }, [selected, galaxy]);

  // Draw crisp open-space coordinate map on canvas
  useEffect(() => {
    if (!open) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = canvas.width;
    const H = canvas.height;
    const toPxX = (gx: number) => (gx / GALAXY_SIZE) * W;
    const toPxY = (gy: number) => (gy / GALAXY_SIZE) * H;

    // Deep space background with subtle radial nebula tint
    const bg = ctx.createRadialGradient(W * 0.5, H * 0.45, 20, W * 0.5, H * 0.5, W * 0.72);
    bg.addColorStop(0, '#0a1628');
    bg.addColorStop(0.55, '#050b16');
    bg.addColorStop(1, '#02050c');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Deterministic background stars
    ctx.fillStyle = 'rgba(226,232,240,0.45)';
    for (let i = 0; i < 120; i++) {
      const sx = ((i * 197 + 53) % 997) / 997 * W;
      const sy = ((i * 389 + 127) % 991) / 991 * H;
      const sz = i % 7 === 0 ? 1.8 : 1;
      ctx.globalAlpha = 0.25 + (i % 5) * 0.14;
      ctx.fillRect(sx, sy, sz, sz);
    }
    ctx.globalAlpha = 1;

    // Coordinate gridlines (every 100 units)
    ctx.lineWidth = 1;
    ctx.font = '600 10px ui-monospace, SFMono-Regular, monospace';
    for (let g = 100; g < GALAXY_SIZE; g += 100) {
      const px = toPxX(g);
      const py = toPxY(g);
      ctx.strokeStyle = g === 500 ? 'rgba(56,189,248,0.22)' : 'rgba(56,189,248,0.09)';
      ctx.beginPath();
      ctx.moveTo(px, 0);
      ctx.lineTo(px, H);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, py);
      ctx.lineTo(W, py);
      ctx.stroke();

      ctx.fillStyle = 'rgba(148,163,184,0.65)';
      ctx.textAlign = 'center';
      ctx.fillText(String(g), px, 13);
      ctx.textAlign = 'left';
      ctx.fillText(String(g), 6, py - 3);
    }

    if (!galaxy) {
      ctx.fillStyle = 'rgba(226,232,240,0.8)';
      ctx.font = 'bold 14px "Be Vietnam Pro", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Đang đồng bộ tọa độ Vũ trụ 000...', W / 2, H / 2);
      return;
    }

    const selfPxX = toPxX(galaxy.selfX);
    const selfPxY = toPxY(galaxy.selfY);
    const targetPxX = toPxX(galaxy.selfTargetX);
    const targetPxY = toPxY(galaxy.selfTargetY);

    // Radar sweep circle around player ship
    const radarR = (GALAXY_RADAR_RANGE / GALAXY_SIZE) * W;
    const idR = (GALAXY_IDENTIFY_RANGE / GALAXY_SIZE) * W;
    ctx.save();
    ctx.beginPath();
    ctx.arc(selfPxX, selfPxY, radarR, 0, Math.PI * 2);
    ctx.fillStyle = scanActive ? 'rgba(34,211,238,0.06)' : 'rgba(56,189,248,0.035)';
    ctx.fill();
    ctx.strokeStyle = scanActive ? 'rgba(34,211,238,0.55)' : 'rgba(56,189,248,0.28)';
    ctx.setLineDash([6, 6]);
    ctx.stroke();
    ctx.setLineDash([]);

    // Identify inner ring
    ctx.beginPath();
    ctx.arc(selfPxX, selfPxY, idR, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(56,189,248,0.16)';
    ctx.stroke();

    // Animated radar sweep line
    const sweepAngle = (nowMs / 1600) % (Math.PI * 2);
    ctx.beginPath();
    ctx.moveTo(selfPxX, selfPxY);
    ctx.lineTo(selfPxX + Math.cos(sweepAngle) * (scanActive ? W : radarR), selfPxY + Math.sin(sweepAngle) * (scanActive ? W : radarR));
    ctx.strokeStyle = scanActive ? 'rgba(34,211,238,0.35)' : 'rgba(56,189,248,0.18)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();

    // Course line if flying
    if (Math.hypot(targetPxX - selfPxX, targetPxY - selfPxY) > 4) {
      ctx.save();
      ctx.strokeStyle = 'rgba(56,189,248,0.75)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(selfPxX, selfPxY);
      ctx.lineTo(targetPxX, targetPxY);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(targetPxX, targetPxY, 6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // AI Enemy ships
    for (const en of galaxy.enemies) {
      const ex = toPxX(en.x);
      const ey = toPxY(en.y);
      const isSel = resolvedSelected?.kind === 'enemy' && resolvedSelected.item.id === en.id;

      ctx.save();
      if (!en.visible) {
        // Faint unknown signal
        ctx.fillStyle = 'rgba(251,113,133,0.28)';
        ctx.beginPath();
        ctx.arc(ex, ey, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        continue;
      }
      if (isSel) {
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(ex, ey, en.isBoss ? 17 : 13, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.translate(ex, ey);
      const sz = en.isBoss ? 10 : 7;
      ctx.fillStyle = en.isBoss ? '#991b1b' : '#e11d48';
      ctx.strokeStyle = en.isBoss ? '#fcd34d' : '#fda4af';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(0, -sz);
      ctx.lineTo(sz * 0.9, sz * 0.8);
      ctx.lineTo(0, sz * 0.35);
      ctx.lineTo(-sz * 0.9, sz * 0.8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = en.isBoss ? '#fde68a' : '#fda4af';
      ctx.font = en.isBoss ? 'bold 10px "Be Vietnam Pro", sans-serif' : '600 9.5px "Be Vietnam Pro", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(en.isBoss ? `★ ${en.name}` : en.name, ex, ey - 13);
      ctx.fillStyle = 'rgba(148,163,184,0.85)';
      ctx.font = '600 8.5px ui-monospace, monospace';
      ctx.fillText(`[${en.x}, ${en.y}]`, ex, ey + (en.isBoss ? 20 : 16));
    }

    // Other real player ships in Shared Galaxy 000
    for (const s of galaxy.ships) {
      if (s.isSelf) continue;
      const px = toPxX(s.x);
      const py = toPxY(s.y);
      const isSel = resolvedSelected?.kind === 'player_ship' && resolvedSelected.item.shipCode === s.shipCode;
      const pulse = 0.5 + 0.5 * Math.sin(nowMs * 0.006);

      ctx.save();
      if (isSel) {
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(px, py, 16, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.strokeStyle = s.inBattle
        ? `rgba(244,63,94,${0.45 + pulse * 0.5})`
        : `rgba(192,132,252,${0.45 + pulse * 0.45})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(px, py, 10 + pulse * 3, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = s.identified ? '#a855f7' : '#f59e0b';
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(px, py, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = s.identified ? '#e9d5ff' : '#fde68a';
      ctx.font = 'bold 10px "Be Vietnam Pro", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(s.identified ? `👤 ${s.shipName}` : '📡 Tàu lạ', px, py - 15);
      ctx.fillStyle = 'rgba(203,213,225,0.9)';
      ctx.font = '600 8.5px ui-monospace, monospace';
      ctx.fillText(`[${s.x}, ${s.y}]`, px, py + 19);
    }

    // Self ship marker (Tàu K-8)
    ctx.save();
    ctx.translate(selfPxX, selfPxY);
    const angle = Math.atan2(targetPxY - selfPxY, targetPxX - selfPxX);
    ctx.rotate(Math.hypot(targetPxX - selfPxX, targetPxY - selfPxY) > 4 ? angle : -Math.PI / 2);
    ctx.fillStyle = '#e0f2fe';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(11, 0);
    ctx.lineTo(-8, -7);
    ctx.lineTo(-5, 0);
    ctx.lineTo(-8, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = '#7dd3fc';
    ctx.font = 'bold 10.5px "Be Vietnam Pro", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${selfShip?.shipName ?? 'Tàu của bạn'} [${galaxy.selfX}, ${galaxy.selfY}]`, selfPxX, selfPxY - 16);
  }, [open, galaxy, nowMs, scanActive, resolvedSelected, selfShip?.shipName]);

  if (!open) return null;

  const getMapCoordsFromEvent = (e: React.MouseEvent<HTMLCanvasElement>): { x: number; y: number } | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const rx = ((e.clientX - rect.left) / rect.width) * GALAXY_SIZE;
    const ry = ((e.clientY - rect.top) / rect.height) * GALAXY_SIZE;
    return { x: clampGalaxyCoord(rx), y: clampGalaxyCoord(ry) };
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const pt = getMapCoordsFromEvent(e);
    if (!pt || !galaxy) return;

    // 1. Check if clicking near another player ship first
    let pickedShip: GalaxyShipSummary | null = null;
    let bestShipD = 42;
    for (const s of galaxy.ships) {
      if (s.isSelf) continue;
      const d = Math.hypot(s.x - pt.x, s.y - pt.y);
      if (d < bestShipD) {
        bestShipD = d;
        pickedShip = s;
      }
    }
    if (pickedShip) {
      setSelected({ kind: 'player_ship', item: pickedShip });
      setInputX(String(pickedShip.x));
      setInputY(String(pickedShip.y));
      return;
    }

    // 2. Check if clicking near an enemy AI ship
    let pickedEnemy: GalaxyEnemySummary | null = null;
    let bestEnD = 42;
    for (const en of galaxy.enemies) {
      if (!en.visible) continue;
      const d = Math.hypot(en.x - pt.x, en.y - pt.y);
      if (d < bestEnD) {
        bestEnD = d;
        pickedEnemy = en;
      }
    }
    if (pickedEnemy) {
      setSelected({ kind: 'enemy', item: pickedEnemy });
      setInputX(String(pickedEnemy.x));
      setInputY(String(pickedEnemy.y));
      return;
    }

    // 3. Otherwise fly straight to clicked open-space coordinates!
    setSelected(null);
    setInputX(String(pt.x));
    setInputY(String(pt.y));
    onMoveTo(pt.x, pt.y);
  };

  const handleCoordSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const x = clampGalaxyCoord(Number(inputX));
    const y = clampGalaxyCoord(Number(inputY));
    setInputX(String(x));
    setInputY(String(y));
    setSelected(null);
    onMoveTo(x, y);
  };

  const selectedDist = resolvedSelected
    ? resolvedSelected.item.distFromSelf
    : Infinity;
  const selectedName = resolvedSelected
    ? resolvedSelected.kind === 'enemy'
      ? resolvedSelected.item.name
      : resolvedSelected.item.shipName
    : '';
  const inDockRange = selectedDist <= GALAXY_DOCK_RANGE + 35;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/88 p-2 backdrop-blur-sm sm:p-4"
      onClick={onClose}
    >
      <div
        data-testid="space-map-modal"
        className="hud-surface flex max-h-[calc(100dvh-1rem)] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-sky-500/40 sm:max-h-[calc(100dvh-2rem)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-700/60 bg-slate-950/85 px-4 py-2.5">
          <div className="flex items-center gap-2.5">
            <Compass className="h-5 w-5 text-sky-300" />
            <div>
              <h2 className="font-display text-sm font-extrabold tracking-wide text-white sm:text-base">
                BẢN ĐỒ VŨ TRỤ MỞ · PHÒNG CHUNG {SHARED_GALAXY_CODE}
              </h2>
              <p className="text-[11px] text-slate-300">
                Nhấp lên bản đồ hoặc nhập tọa độ (X, Y) để di chuyển · Gặp tàu người chơi khác khi tình cờ đến gần &amp; đổ bộ!
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {onRenameShip && (
              editingShipName ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    onRenameShip(shipNameDraft.trim());
                    setEditingShipName(false);
                  }}
                  className="flex items-center gap-1"
                >
                  <input
                    type="text"
                    maxLength={22}
                    value={shipNameDraft}
                    onChange={(e) => setShipNameDraft(e.target.value)}
                    placeholder="Tên tàu mới..."
                    autoFocus
                    className="w-36 rounded-md border border-sky-400/70 bg-slate-900 px-2 py-1 text-[11px] text-white outline-none"
                  />
                  <button
                    type="submit"
                    className="rounded-md bg-sky-500 px-2 py-1 text-[10px] font-bold text-slate-950 hover:bg-sky-400"
                  >
                    Lưu
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingShipName(false)}
                    className="rounded-md border border-slate-600 px-1.5 py-1 text-[10px] text-slate-300 hover:bg-slate-800"
                  >
                    Hủy
                  </button>
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setShipNameDraft(selfShip?.shipName ?? '');
                    setEditingShipName(true);
                  }}
                  className="rounded-lg border border-sky-400/50 bg-sky-950/60 px-2 py-1 text-[10px] font-bold text-sky-100 hover:border-sky-300 hover:text-white"
                >
                  Đổi tên: {selfShip?.shipName ?? 'Tàu K-8'}
                </button>
              )
            )}
            <span className="flex items-center gap-1 rounded-lg border border-violet-400/50 bg-violet-950/70 px-2 py-1 text-[10px] font-bold text-violet-100">
              <Users className="h-3.5 w-3.5" />
              {galaxy?.onlineShipsCount ?? 1} tàu · Mã tàu: <span className="font-mono text-amber-200">{roomCode}</span>
            </span>
            <button
              type="button"
              onClick={onClose}
              className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:border-sky-400 hover:text-white"
            >
              <X className="h-4 w-4" />
              <span>Đóng</span>
            </button>
          </div>
        </div>

        {/* Main Interactive Coordinate Map */}
        <div className="relative min-h-0 flex-1 bg-[#030712] p-2 sm:p-3">
          <canvas
            ref={canvasRef}
            width={920}
            height={520}
            onClick={handleCanvasClick}
            onMouseMove={(e) => setHoverCoord(getMapCoordsFromEvent(e))}
            onMouseLeave={() => setHoverCoord(null)}
            className="h-full max-h-[56vh] w-full cursor-crosshair rounded-xl border border-sky-500/30 object-contain sm:max-h-[60vh]"
          />

          {/* Compact Corner Legend */}
          <div className="pointer-events-none absolute left-4 top-4 flex flex-wrap items-center gap-2 rounded-lg border border-slate-700/70 bg-slate-950/78 px-2.5 py-1 text-[10px] font-semibold text-slate-200 backdrop-blur-sm">
            <span className="text-sky-300">▲ Tàu bạn [{galaxy?.selfX ?? 500}, {galaxy?.selfY ?? 500}]</span>
            <span className="text-rose-300">▲ Tàu địch AI</span>
            <span className="text-violet-300">● Tàu người chơi khác</span>
            {hoverCoord && (
              <span className="font-mono text-slate-400">
                Con trỏ: [{hoverCoord.x}, {hoverCoord.y}]
              </span>
            )}
            {isFlying && (
              <span className="text-emerald-300 animate-pulse">
                → Đang bay tới [{galaxy?.selfTargetX}, {galaxy?.selfTargetY}]
              </span>
            )}
          </div>

          {/* Selected Target Action Popover */}
          {resolvedSelected && (
            <div className="absolute bottom-4 right-4 flex w-[min(300px,88vw)] flex-col gap-2 rounded-xl border border-amber-400/70 bg-slate-950/92 p-3 text-xs text-slate-100 shadow-2xl backdrop-blur-md">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5 font-extrabold text-amber-200">
                    {resolvedSelected.kind === 'enemy' ? (
                      <Crosshair className="h-4 w-4 text-rose-400" />
                    ) : (
                      <Users className="h-4 w-4 text-violet-300" />
                    )}
                    <span>{selectedName}</span>
                  </div>
                  <div className="mt-0.5 font-mono text-[10px] text-slate-300">
                    Tọa độ [{resolvedSelected.item.x}, {resolvedSelected.item.y}] · Cách {selectedDist} đv
                    {resolvedSelected.kind === 'enemy' && (
                      <> · Vỏ {resolvedSelected.item.maxHullHp} {resolvedSelected.item.isBoss ? '· BOSS' : ''}</>
                    )}
                    {resolvedSelected.kind === 'player_ship' && (
                      <> · {resolvedSelected.item.crewCount} thuyền viên{resolvedSelected.item.inBattle ? ' · Đang giao tranh' : ''}</>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="rounded p-0.5 text-slate-400 hover:bg-slate-800 hover:text-white"
                  aria-label="Bỏ chọn mục tiêu"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="flex gap-1.5">
                {!inDockRange && (
                  <button
                    type="button"
                    onClick={() => onMoveTo(resolvedSelected.item.x, resolvedSelected.item.y)}
                    className="flex flex-1 items-center justify-center gap-1 rounded-lg border border-sky-400/70 bg-sky-500/20 px-2.5 py-1.5 text-[11px] font-bold text-sky-100 hover:bg-sky-500/35"
                  >
                    <Navigation className="h-3.5 w-3.5" />
                    Bay tới
                  </button>
                )}
                <button
                  type="button"
                  data-testid="space-map-attack-btn"
                  onClick={() => {
                    onAttackTarget(
                      resolvedSelected.kind,
                      resolvedSelected.kind === 'enemy' ? resolvedSelected.item.id : resolvedSelected.item.shipCode
                    );
                    onClose();
                  }}
                  className="flex flex-1 items-center justify-center gap-1 rounded-lg border border-rose-300/80 bg-rose-600 px-2.5 py-1.5 text-[11px] font-extrabold text-white hover:bg-rose-500 active:scale-95"
                >
                  <Swords className="h-3.5 w-3.5" />
                  Đổ bộ tấn công
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Bottom Coordinate Bar & Quick Actions */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-slate-700/60 bg-slate-950/92 px-3 py-2.5 text-xs">
          <form onSubmit={handleCoordSubmit} className="flex flex-wrap items-center gap-1.5">
            <label className="flex items-center gap-1 text-[11px] font-bold text-slate-300">
              X:
              <input
                type="number"
                min={40}
                max={960}
                value={inputX}
                onChange={(e) => setInputX(e.target.value)}
                className="w-16 rounded-lg border border-slate-600 bg-slate-900 px-2 py-1 font-mono text-xs text-white focus:border-sky-400 focus:outline-none"
              />
            </label>
            <label className="flex items-center gap-1 text-[11px] font-bold text-slate-300">
              Y:
              <input
                type="number"
                min={40}
                max={960}
                value={inputY}
                onChange={(e) => setInputY(e.target.value)}
                className="w-16 rounded-lg border border-slate-600 bg-slate-900 px-2 py-1 font-mono text-xs text-white focus:border-sky-400 focus:outline-none"
              />
            </label>
            <button
              type="submit"
              data-testid="space-map-fly-btn"
              className="flex items-center gap-1 rounded-lg bg-sky-500 px-3 py-1 text-xs font-extrabold text-slate-950 hover:bg-sky-400 active:scale-95"
            >
              <Navigation className="h-3.5 w-3.5" />
              Bay tới
            </button>
          </form>

          <div className="flex flex-wrap items-center gap-2">
            <span className="flex items-center gap-1 rounded bg-slate-900 px-2 py-1 font-mono text-[10px] text-cyan-200">
              <Shield className="h-3.5 w-3.5" />
              Khiên {hazards?.shieldHitsLeft ?? 0}
            </span>
            {onSetEscortFormation && (hazards?.escortFleet?.length ?? 0) > 0 && (
              <div className="flex items-center gap-1">
                {ESCORT_FORMATIONS.map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => onSetEscortFormation(f)}
                    className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${
                      (hazards?.escortFormation ?? 'defend') === f
                        ? 'border-sky-300 bg-sky-500 text-slate-950'
                        : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-sky-400'
                    }`}
                  >
                    {ESCORT_FORMATION_META[f].label}
                  </button>
                ))}
              </div>
            )}
            <button
              type="button"
              data-testid="space-map-scan-btn"
              onClick={onScanRadar}
              disabled={scanActive}
              className="flex items-center gap-1 rounded-lg border border-cyan-400/70 bg-cyan-500/20 px-3 py-1 text-xs font-bold text-cyan-100 hover:bg-cyan-500/35 disabled:opacity-65"
            >
              <Radar className={`h-3.5 w-3.5 ${scanActive ? 'animate-spin' : ''}`} />
              {scanActive ? `Đang quét (${scanLeftSec}s)` : 'Quét Radar'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
