import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Compass,
  Crosshair,
  LocateFixed,
  Navigation,
  Radar,
  Shield,
  Swords,
  Users,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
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
  isSharedServer?: boolean;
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

const CANVAS_W = 920;
const CANVAS_H = 520;
const ZOOM_MIN = 0.45;
const ZOOM_MAX = 1.65;

export function SpaceMapModal({
  open,
  onClose,
  galaxy,
  roomCode,
  hazards,
  nowMs,
  isSharedServer = false,
  onMoveTo,
  onScanRadar,
  onAttackTarget,
  onSetEscortFormation,
  onRenameShip,
}: SpaceMapModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const camRef = useRef<{ x: number; y: number }>({ x: GALAXY_SIZE / 2, y: GALAXY_SIZE / 2 });
  const dragRef = useRef<{ active: boolean; moved: boolean; startX: number; startY: number; camStartX: number; camStartY: number }>({
    active: false,
    moved: false,
    startX: 0,
    startY: 0,
    camStartX: GALAXY_SIZE / 2,
    camStartY: GALAXY_SIZE / 2,
  });

  const [inputX, setInputX] = useState(String(GALAXY_SIZE / 2));
  const [inputY, setInputY] = useState(String(GALAXY_SIZE / 2));
  const [zoom, setZoom] = useState(0.95);
  const [followShip, setFollowShip] = useState(true);
  const [shipNameDraft, setShipNameDraft] = useState('');
  const [editingShipName, setEditingShipName] = useState(false);
  const [selected, setSelected] = useState<SelectedTarget>(null);
  const [hoverCoord, setHoverCoord] = useState<{ x: number; y: number } | null>(null);

  const selfShip = useMemo(
    () => galaxy?.ships.find((s) => s.isSelf) ?? null,
    [galaxy]
  );
  const otherPlayerShips = useMemo(
    () => (galaxy ? galaxy.ships.filter((s) => !s.isSelf) : []),
    [galaxy]
  );

  // Snap camera onto player ship when opening the map
  useEffect(() => {
    if (open && galaxy) {
      camRef.current = { x: galaxy.selfX, y: galaxy.selfY };
      setFollowShip(true);
      setInputX(String(galaxy.selfTargetX));
      setInputY(String(galaxy.selfTargetY));
    }
  }, [open]);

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

  // Helper to convert between world & canvas coordinates using current camera
  const worldToScreen = (wx: number, wy: number) => ({
    sx: CANVAS_W / 2 + (wx - camRef.current.x) * zoom,
    sy: CANVAS_H / 2 + (wy - camRef.current.y) * zoom,
  });

  const screenToWorld = (sx: number, sy: number) => ({
    wx: camRef.current.x + (sx - CANVAS_W / 2) / zoom,
    wy: camRef.current.y + (sy - CANVAS_H / 2) / zoom,
  });

  // Draw true open-space camera-follow map with scrolling grid, parallax stars & off-screen contact arrows
  useEffect(() => {
    if (!open) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (galaxy && followShip) {
      camRef.current.x += (galaxy.selfX - camRef.current.x) * 0.24;
      camRef.current.y += (galaxy.selfY - camRef.current.y) * 0.24;
    }

    const camX = camRef.current.x;
    const camY = camRef.current.y;
    const W = CANVAS_W;
    const H = CANVAS_H;
    const toPxX = (wx: number) => W / 2 + (wx - camX) * zoom;
    const toPxY = (wy: number) => H / 2 + (wy - camY) * zoom;

    // Deep space background
    const bg = ctx.createRadialGradient(W * 0.5, H * 0.45, 30, W * 0.5, H * 0.5, W * 0.72);
    bg.addColorStop(0, '#0b182c');
    bg.addColorStop(0.55, '#050b16');
    bg.addColorStop(1, '#02050b');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Parallax scrolling starfield keyed to camera position
    ctx.fillStyle = 'rgba(226,232,240,0.65)';
    for (let i = 0; i < 150; i++) {
      const depth = i % 3 === 0 ? 0.22 : i % 3 === 1 ? 0.4 : 0.6;
      const rawX = (((i * 257 + 53) * 1.3 - camX * depth) % W + W) % W;
      const rawY = (((i * 431 + 127) * 1.1 - camY * depth) % H + H) % H;
      const sz = i % 9 === 0 ? 2 : 1.15;
      ctx.globalAlpha = 0.2 + (i % 5) * 0.14;
      ctx.fillRect(rawX, rawY, sz, sz);
    }
    ctx.globalAlpha = 1;

    // Visible world bounds for dynamic scrolling coordinate grid
    const minWX = Math.floor((camX - W / (2 * zoom)) / 100) * 100;
    const maxWX = Math.ceil((camX + W / (2 * zoom)) / 100) * 100;
    const minWY = Math.floor((camY - H / (2 * zoom)) / 100) * 100;
    const maxWY = Math.ceil((camY + H / (2 * zoom)) / 100) * 100;

    ctx.lineWidth = 1;
    ctx.font = '600 10px ui-monospace, SFMono-Regular, monospace';
    for (let gx = Math.max(0, minWX); gx <= Math.min(GALAXY_SIZE, maxWX); gx += 100) {
      const px = toPxX(gx);
      ctx.strokeStyle =
        gx === 0 || gx === GALAXY_SIZE
          ? 'rgba(251,191,36,0.4)'
          : gx === GALAXY_SIZE / 2
            ? 'rgba(56,189,248,0.24)'
            : 'rgba(56,189,248,0.09)';
      ctx.beginPath();
      ctx.moveTo(px, Math.max(0, toPxY(0)));
      ctx.lineTo(px, Math.min(H, toPxY(GALAXY_SIZE)));
      ctx.stroke();
      if (px > 26 && px < W - 26 && gx % (zoom < 0.65 ? 200 : 100) === 0) {
        ctx.fillStyle = 'rgba(148,163,184,0.72)';
        ctx.textAlign = 'center';
        ctx.fillText(String(gx), px, 14);
      }
    }
    for (let gy = Math.max(0, minWY); gy <= Math.min(GALAXY_SIZE, maxWY); gy += 100) {
      const py = toPxY(gy);
      ctx.strokeStyle =
        gy === 0 || gy === GALAXY_SIZE
          ? 'rgba(251,191,36,0.4)'
          : gy === GALAXY_SIZE / 2
            ? 'rgba(56,189,248,0.24)'
            : 'rgba(56,189,248,0.09)';
      ctx.beginPath();
      ctx.moveTo(Math.max(0, toPxX(0)), py);
      ctx.lineTo(Math.min(W, toPxX(GALAXY_SIZE)), py);
      ctx.stroke();
      if (py > 24 && py < H - 14 && gy % (zoom < 0.65 ? 200 : 100) === 0) {
        ctx.fillStyle = 'rgba(148,163,184,0.72)';
        ctx.textAlign = 'left';
        ctx.fillText(String(gy), 6, py - 3);
      }
    }

    // Outer world border frame
    ctx.strokeStyle = 'rgba(251,191,36,0.38)';
    ctx.lineWidth = 2;
    ctx.strokeRect(toPxX(0), toPxY(0), GALAXY_SIZE * zoom, GALAXY_SIZE * zoom);

    if (!galaxy) {
      ctx.fillStyle = 'rgba(226,232,240,0.85)';
      ctx.font = 'bold 14px "Be Vietnam Pro", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Đang đồng bộ tọa độ Vũ trụ 000...', W / 2, H / 2);
      return;
    }

    const selfPxX = toPxX(galaxy.selfX);
    const selfPxY = toPxY(galaxy.selfY);
    const targetPxX = toPxX(galaxy.selfTargetX);
    const targetPxY = toPxY(galaxy.selfTargetY);

    // Radar sweep rings around player ship
    const radarR = GALAXY_RADAR_RANGE * zoom;
    const idR = GALAXY_IDENTIFY_RANGE * zoom;
    ctx.save();
    ctx.beginPath();
    ctx.arc(selfPxX, selfPxY, radarR, 0, Math.PI * 2);
    ctx.fillStyle = scanActive ? 'rgba(34,211,238,0.06)' : 'rgba(56,189,248,0.035)';
    ctx.fill();
    ctx.strokeStyle = scanActive ? 'rgba(34,211,238,0.58)' : 'rgba(56,189,248,0.28)';
    ctx.setLineDash([6, 6]);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.beginPath();
    ctx.arc(selfPxX, selfPxY, idR, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(56,189,248,0.18)';
    ctx.stroke();

    // Animated radar sweep line
    const sweepAngle = (nowMs / 1600) % (Math.PI * 2);
    ctx.beginPath();
    ctx.moveTo(selfPxX, selfPxY);
    ctx.lineTo(
      selfPxX + Math.cos(sweepAngle) * (scanActive ? Math.max(W, H) : radarR),
      selfPxY + Math.sin(sweepAngle) * (scanActive ? Math.max(W, H) : radarR)
    );
    ctx.strokeStyle = scanActive ? 'rgba(34,211,238,0.34)' : 'rgba(56,189,248,0.18)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();

    // Course line if flying
    if (Math.hypot(targetPxX - selfPxX, targetPxY - selfPxY) > 4) {
      ctx.save();
      ctx.strokeStyle = 'rgba(56,189,248,0.75)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([6, 6]);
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

    // Helper: draw directional arrow along viewport edge for off-screen targets
    const drawEdgeArrow = (
      wx: number,
      wy: number,
      color: string,
      label: string
    ) => {
      const px = toPxX(wx);
      const py = toPxY(wy);
      if (px >= 20 && px <= W - 20 && py >= 20 && py <= H - 20) return false;
      const dx = px - W / 2;
      const dy = py - H / 2;
      const pad = 28;
      const scale = Math.min(
        Math.abs((W / 2 - pad) / (dx || 0.001)),
        Math.abs((H / 2 - pad) / (dy || 0.001))
      );
      const ex = W / 2 + dx * scale;
      const ey = H / 2 + dy * scale;
      const ang = Math.atan2(dy, dx);
      ctx.save();
      ctx.translate(ex, ey);
      ctx.rotate(ang);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(10, 0);
      ctx.lineTo(-7, -6);
      ctx.lineTo(-4, 0);
      ctx.lineTo(-7, 6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = color;
      ctx.font = 'bold 9.5px "Be Vietnam Pro", sans-serif';
      ctx.textAlign = ex > W / 2 ? 'right' : 'left';
      ctx.fillText(label, ex + (ex > W / 2 ? -12 : 12), Math.max(24, Math.min(H - 12, ey + 3)));
      return true;
    };

    // AI Enemy ships
    for (const en of galaxy.enemies) {
      const ex = toPxX(en.x);
      const ey = toPxY(en.y);
      const isSel = resolvedSelected?.kind === 'enemy' && resolvedSelected.item.id === en.id;

      if (en.isBoss && (ex < 20 || ex > W - 20 || ey < 20 || ey > H - 20)) {
        drawEdgeArrow(en.x, en.y, '#fcd34d', `★ BOSS (${en.distFromSelf})`);
        continue;
      }
      if (ex < -30 || ex > W + 30 || ey < -30 || ey > H + 30) continue;

      ctx.save();
      if (!en.visible) {
        ctx.fillStyle = 'rgba(251,113,133,0.32)';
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
        ctx.arc(ex, ey, en.isBoss ? 18 : 14, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.translate(ex, ey);
      const sz = en.isBoss ? 11 : 8;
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
      ctx.font = en.isBoss ? 'bold 10.5px "Be Vietnam Pro", sans-serif' : '600 9.5px "Be Vietnam Pro", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(en.isBoss ? `★ ${en.name}` : en.name, ex, ey - 14);
      ctx.fillStyle = 'rgba(148,163,184,0.85)';
      ctx.font = '600 8.5px ui-monospace, monospace';
      ctx.fillText(`[${en.x}, ${en.y}]`, ex, ey + (en.isBoss ? 21 : 17));
    }

    // ALL other real player ships in Shared Galaxy 000 (with off-screen edge arrows!)
    for (const s of otherPlayerShips) {
      const px = toPxX(s.x);
      const py = toPxY(s.y);
      const label = s.identified ? `👤 ${s.shipName}` : '👤 Tàu người chơi';
      if (drawEdgeArrow(s.x, s.y, '#c084fc', `${label} (${s.distFromSelf})`)) {
        continue;
      }

      const isSel = resolvedSelected?.kind === 'player_ship' && resolvedSelected.item.shipCode === s.shipCode;
      const pulse = 0.5 + 0.5 * Math.sin(nowMs * 0.006);

      ctx.save();
      if (isSel) {
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(px, py, 17, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.strokeStyle = s.inBattle
        ? `rgba(244,63,94,${0.48 + pulse * 0.5})`
        : `rgba(192,132,252,${0.48 + pulse * 0.45})`;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(px, py, 11 + pulse * 3.5, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = s.identified ? '#a855f7' : '#f59e0b';
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(px, py, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = s.identified ? '#f3e8ff' : '#fde68a';
      ctx.font = 'bold 10.5px "Be Vietnam Pro", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(label, px, py - 16);
      ctx.fillStyle = 'rgba(203,213,225,0.92)';
      ctx.font = '600 8.5px ui-monospace, monospace';
      ctx.fillText(`[${s.x}, ${s.y}]`, px, py + 20);
    }

    // Self ship marker
    ctx.save();
    ctx.translate(selfPxX, selfPxY);
    const angle = Math.atan2(targetPxY - selfPxY, targetPxX - selfPxX);
    ctx.rotate(Math.hypot(targetPxX - selfPxX, targetPxY - selfPxY) > 4 ? angle : -Math.PI / 2);
    ctx.fillStyle = '#e0f2fe';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(12, 0);
    ctx.lineTo(-9, -7.5);
    ctx.lineTo(-5.5, 0);
    ctx.lineTo(-9, 7.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = '#7dd3fc';
    ctx.font = 'bold 11px "Be Vietnam Pro", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${selfShip?.shipName ?? 'Tàu của bạn'} [${galaxy.selfX}, ${galaxy.selfY}]`, selfPxX, selfPxY - 17);
  }, [open, galaxy, nowMs, scanActive, resolvedSelected, selfShip?.shipName, otherPlayerShips, zoom, followShip]);

  if (!open) return null;

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement> | React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const sx = ((e.clientX - rect.left) / rect.width) * CANVAS_W;
    const sy = ((e.clientY - rect.top) / rect.height) * CANVAS_H;
    return { sx, sy };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = getCanvasPoint(e);
    if (!pt) return;
    dragRef.current = {
      active: true,
      moved: false,
      startX: pt.sx,
      startY: pt.sy,
      camStartX: camRef.current.x,
      camStartY: camRef.current.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = getCanvasPoint(e);
    if (!pt) return;
    const { wx, wy } = screenToWorld(pt.sx, pt.sy);
    setHoverCoord({ x: clampGalaxyCoord(wx), y: clampGalaxyCoord(wy) });

    if (dragRef.current.active) {
      const dx = pt.sx - dragRef.current.startX;
      const dy = pt.sy - dragRef.current.startY;
      if (Math.hypot(dx, dy) > 8) {
        dragRef.current.moved = true;
        setFollowShip(false);
        camRef.current = {
          x: clampGalaxyCoord(dragRef.current.camStartX - dx / zoom),
          y: clampGalaxyCoord(dragRef.current.camStartY - dy / zoom),
        };
      }
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const wasDrag = dragRef.current.moved;
    dragRef.current.active = false;
    dragRef.current.moved = false;
    if (wasDrag || !galaxy) return;

    const pt = getCanvasPoint(e);
    if (!pt) return;
    const { wx, wy } = screenToWorld(pt.sx, pt.sy);
    const clickX = clampGalaxyCoord(wx);
    const clickY = clampGalaxyCoord(wy);
    const pickRadius = 32 / zoom;

    // 1. Check nearby player ships first
    let pickedShip: GalaxyShipSummary | null = null;
    let bestShipD = pickRadius;
    for (const s of otherPlayerShips) {
      const d = Math.hypot(s.x - wx, s.y - wy);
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

    // 2. Check nearby enemy AI ships
    let pickedEnemy: GalaxyEnemySummary | null = null;
    let bestEnD = pickRadius;
    for (const en of galaxy.enemies) {
      if (!en.visible) continue;
      const d = Math.hypot(en.x - wx, en.y - wy);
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

    // 3. Fly to clicked open-space coordinates & follow ship!
    setSelected(null);
    setFollowShip(true);
    setInputX(String(clickX));
    setInputY(String(clickY));
    onMoveTo(clickX, clickY);
  };

  const handleCoordSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const x = clampGalaxyCoord(Number(inputX));
    const y = clampGalaxyCoord(Number(inputY));
    setInputX(String(x));
    setInputY(String(y));
    setSelected(null);
    setFollowShip(true);
    onMoveTo(x, y);
  };

  const focusPlayerShip = (ship: GalaxyShipSummary) => {
    setSelected({ kind: 'player_ship', item: ship });
    setFollowShip(false);
    camRef.current = { x: ship.x, y: ship.y };
    setInputX(String(ship.x));
    setInputY(String(ship.y));
  };

  const selectedDist = resolvedSelected ? resolvedSelected.item.distFromSelf : Infinity;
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
                Camera tự bám tàu · Kéo để soi xung quanh · Nhấn tọa độ để bay
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`rounded-lg border px-2 py-1 text-[10px] font-bold ${
                isSharedServer
                  ? 'border-emerald-400/60 bg-emerald-950/70 text-emerald-200'
                  : 'border-amber-400/60 bg-amber-950/70 text-amber-200'
              }`}
            >
              {isSharedServer ? '● Online 000' : '○ Cục bộ / P2P'}
            </span>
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
                    className="w-32 rounded-md border border-sky-400/70 bg-slate-900 px-2 py-1 text-[11px] text-white outline-none"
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
              {galaxy?.onlineShipsCount ?? 1} tàu · Mã: <span className="font-mono text-amber-200">{roomCode}</span>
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

        {/* Main Interactive Camera-Follow Map */}
        <div className="relative min-h-0 flex-1 bg-[#030712] p-2 sm:p-3">
          <canvas
            ref={canvasRef}
            width={CANVAS_W}
            height={CANVAS_H}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerLeave={() => {
              dragRef.current.active = false;
              setHoverCoord(null);
            }}
            onWheel={(e) => {
              e.preventDefault();
              setZoom((z) => Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, Number((z + (e.deltaY < 0 ? 0.12 : -0.12)).toFixed(2)))));
            }}
            className="h-full max-h-[54vh] w-full cursor-crosshair touch-none rounded-xl border border-sky-500/30 object-contain sm:max-h-[58vh]"
          />

          {/* Corner Status + Online Players Chips */}
          <div className="pointer-events-none absolute left-4 top-4 right-4 flex flex-wrap items-start justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-700/70 bg-slate-950/78 px-2.5 py-1 text-[10px] font-semibold text-slate-200 backdrop-blur-sm">
              <span className="text-sky-300">▲ [{galaxy?.selfX ?? 1200}, {galaxy?.selfY ?? 1200}]</span>
              <span className="text-rose-300">▲ Địch AI</span>
              <span className="text-violet-300">● Người chơi ({otherPlayerShips.length})</span>
              {hoverCoord && (
                <span className="font-mono text-slate-400">
                  [{hoverCoord.x}, {hoverCoord.y}]
                </span>
              )}
              {isFlying && (
                <span className="text-emerald-300 animate-pulse">
                  → [{galaxy?.selfTargetX}, {galaxy?.selfTargetY}]
                </span>
              )}
            </div>

            {/* Camera Zoom & Follow Controls */}
            <div className="pointer-events-auto flex items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-950/82 p-1 backdrop-blur-sm">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(ZOOM_MIN, Number((z - 0.18).toFixed(2))))}
                className="rounded p-1 text-slate-200 hover:bg-slate-800 hover:text-white"
                title="Thu nhỏ"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </button>
              <span className="w-9 text-center font-mono text-[10px] text-sky-200">{Math.round(zoom * 100)}%</span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(ZOOM_MAX, Number((z + 0.18).toFixed(2))))}
                className="rounded p-1 text-slate-200 hover:bg-slate-800 hover:text-white"
                title="Phóng to"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setFollowShip(true);
                  if (galaxy) camRef.current = { x: galaxy.selfX, y: galaxy.selfY };
                }}
                className={`flex items-center gap-1 rounded px-2 py-1 text-[10px] font-bold ${
                  followShip ? 'bg-sky-500 text-slate-950' : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                }`}
                title="Khóa camera bám tàu của bạn"
              >
                <LocateFixed className="h-3.5 w-3.5" />
                {followShip ? 'Bám tàu' : 'Về tàu'}
              </button>
            </div>
          </div>

          {/* Quick Jump List for Other Online Player Ships */}
          {otherPlayerShips.length > 0 && (
            <div className="absolute bottom-4 left-4 flex max-w-[60vw] flex-wrap items-center gap-1.5 rounded-xl border border-violet-500/50 bg-slate-950/88 p-2 backdrop-blur-md">
              <span className="text-[10px] font-bold text-violet-200">Tàu người chơi:</span>
              {otherPlayerShips.map((s) => (
                <button
                  key={s.shipCode}
                  type="button"
                  onClick={() => focusPlayerShip(s)}
                  className="flex items-center gap-1 rounded-md border border-violet-400/50 bg-violet-950/75 px-2 py-0.5 text-[10px] font-bold text-violet-100 hover:border-amber-300 hover:text-white"
                >
                  <span>{s.identified ? s.shipName : 'Tàu lạ'}</span>
                  <span className="font-mono text-amber-200">({s.distFromSelf})</span>
                </button>
              ))}
            </div>
          )}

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
                    onClick={() => {
                      setFollowShip(true);
                      onMoveTo(resolvedSelected.item.x, resolvedSelected.item.y);
                    }}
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
                max={GALAXY_SIZE - 40}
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
                max={GALAXY_SIZE - 40}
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
