import { useEffect, useRef, useState } from 'react';
import { Compass, HeartHandshake, Package, Rocket, Sparkles, X } from 'lucide-react';
import { generatePlanetSite, type PlanetSite } from '../shared/features';
import { SUIT_COLORS, type ShipResources } from '../shared/types';

interface PlanetLandingModalProps {
  open: boolean;
  sectorIndex: number;
  gameMode: string;
  onClose: () => void;
  onCollect: (payload: {
    loot: Partial<ShipResources>;
    ammo?: number;
    rescuedName?: string;
    rescuedColorId?: string;
    secretSaboteur?: boolean;
  }) => void;
}

const WORLD_W = 960;
const WORLD_H = 490;
const SUIT_MAP = new Map(SUIT_COLORS.map((c) => [c.id, c.primary]));

export function PlanetLandingModal({
  open,
  sectorIndex,
  gameMode,
  onClose,
  onCollect,
}: PlanetLandingModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [site, setSite] = useState<PlanetSite>(() => generatePlanetSite(sectorIndex));
  const [toast, setToast] = useState<string | null>(null);
  const [collectedCount, setCollectedCount] = useState(0);
  const [rescuedCount, setRescuedCount] = useState(0);

  const playerRef = useRef({ x: 210, y: 345, targetX: 210, targetY: 345, facing: 1 });
  const keysRef = useRef<Record<string, boolean>>({});
  const siteRef = useRef<PlanetSite>(site);
  const onCollectRef = useRef(onCollect);

  useEffect(() => {
    onCollectRef.current = onCollect;
  }, [onCollect]);

  useEffect(() => {
    siteRef.current = site;
  }, [site]);

  useEffect(() => {
    if (!open) return;
    const fresh = generatePlanetSite(sectorIndex);
    setSite(fresh);
    siteRef.current = fresh;
    setCollectedCount(0);
    setRescuedCount(0);
    setToast(`Đã đáp xuống ${fresh.name}! Di chuyển (WASD/Mũi tên hoặc chạm) để nhặt vật tư & cứu người.`);
    playerRef.current = { x: 210, y: 345, targetX: 210, targetY: 345, facing: 1 };
    const t = window.setTimeout(() => setToast(null), 4200);
    return () => window.clearTimeout(t);
  }, [open, sectorIndex]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: KeyboardEvent) => {
      keysRef.current[e.code] = true;
      if (e.code === 'Escape') onClose();
    };
    const onUp = (e: KeyboardEvent) => {
      keysRef.current[e.code] = false;
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
      keysRef.current = {};
    };
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    let raf = 0;
    let lastTs = performance.now();
    const stars = Array.from({ length: 65 }).map((_, i) => ({
      x: (i * 157.3) % WORLD_W,
      y: (i * 53.7) % 210,
      r: 0.9 + (i % 3) * 0.55,
      p: i * 1.1,
    }));
    const spores = Array.from({ length: 28 }).map((_, i) => ({
      x: (i * 73.9) % WORLD_W,
      y: 230 + ((i * 41.2) % 230),
      sp: 12 + (i % 5) * 6,
      ph: i * 0.8,
    }));

    const showLocalToast = (msg: string) => {
      setToast(msg);
      window.setTimeout(() => {
        setToast((cur) => (cur === msg ? null : cur));
      }, 3600);
    };

    const draw = (ts: number) => {
      const dt = Math.min(0.05, Math.max(0.008, (ts - lastTs) / 1000));
      lastTs = ts;
      const t = ts * 0.001;

      // Update player position
      const p = playerRef.current;
      let mx = 0;
      let my = 0;
      const k = keysRef.current;
      if (k.KeyW || k.ArrowUp) my -= 1;
      if (k.KeyS || k.ArrowDown) my += 1;
      if (k.KeyA || k.ArrowLeft) mx -= 1;
      if (k.KeyD || k.ArrowRight) mx += 1;

      const speed = 195;
      let moving = false;
      if (mx !== 0 || my !== 0) {
        const len = Math.hypot(mx, my);
        p.x += (mx / len) * speed * dt;
        p.y += (my / len) * speed * dt;
        p.targetX = p.x;
        p.targetY = p.y;
        if (mx !== 0) p.facing = mx > 0 ? 1 : -1;
        moving = true;
      } else {
        const dx = p.targetX - p.x;
        const dy = p.targetY - p.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 6) {
          const step = Math.min(dist, speed * dt);
          p.x += (dx / dist) * step;
          p.y += (dy / dist) * step;
          if (Math.abs(dx) > 2) p.facing = dx > 0 ? 1 : -1;
          moving = true;
        }
      }
      p.x = Math.max(40, Math.min(WORLD_W - 40, p.x));
      p.y = Math.max(275, Math.min(WORLD_H - 36, p.y));

      // Auto-collect supplies & rescue survivors on proximity
      const curSite = siteRef.current;
      let changed = false;
      for (const node of curSite.supplies) {
        if (node.collected) continue;
        if (Math.hypot(p.x - node.x, p.y - node.y) < 42) {
          node.collected = true;
          changed = true;
          setCollectedCount((c) => c + 1);
          onCollectRef.current({ loot: node.loot, ammo: node.ammo });
          showLocalToast(`Đã thu thập ${node.label} (+10🪙)`);
        }
      }
      for (const s of curSite.survivors) {
        if (s.rescued) continue;
        if (Math.hypot(p.x - s.x, p.y - s.y) < 48) {
          s.rescued = true;
          changed = true;
          setRescuedCount((c) => c + 1);
          onCollectRef.current({
            loot: { rations: 1 },
            rescuedName: s.name,
            rescuedColorId: s.colorId,
            secretSaboteur: s.secretSaboteur,
          });
          showLocalToast(
            gameMode === 'survival'
              ? `Đã cứu ${s.name} lên tàu K-8 (+30🪙)! Cẩn thận: có thể lẫn kẻ phá hoại...`
              : `Đã cứu ${s.name} lên tàu K-8 (+30🪙)! "${s.dialog}"`
          );
        }
      }
      if (changed) {
        setSite({ ...curSite, supplies: [...curSite.supplies], survivors: [...curSite.survivors] });
      }

      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (canvas && ctx) {
        // Sky gradient
        const sky = ctx.createLinearGradient(0, 0, 0, 300);
        sky.addColorStop(0, curSite.skyTop);
        sky.addColorStop(0.55, curSite.skyMid);
        sky.addColorStop(1, curSite.skyBottom);
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, WORLD_W, WORLD_H);

        // Stars
        for (const st of stars) {
          const twinkle = 0.45 + 0.55 * Math.sin(t * 2 + st.p);
          ctx.fillStyle = `rgba(255,255,255,${twinkle * 0.85})`;
          ctx.beginPath();
          ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2);
          ctx.fill();
        }

        // Aurora ribbon
        ctx.save();
        ctx.globalAlpha = 0.24;
        const aur = ctx.createLinearGradient(0, 60, WORLD_W, 180);
        aur.addColorStop(0, 'rgba(94,234,212,0)');
        aur.addColorStop(0.35, curSite.accent);
        aur.addColorStop(0.7, '#a78bfa');
        aur.addColorStop(1, 'rgba(125,211,252,0)');
        ctx.fillStyle = aur;
        ctx.beginPath();
        ctx.moveTo(0, 120);
        for (let x = 0; x <= WORLD_W; x += 60) {
          ctx.lineTo(x, 108 + Math.sin(x * 0.011 + t * 0.8) * 26);
        }
        for (let x = WORLD_W; x >= 0; x -= 60) {
          ctx.lineTo(x, 160 + Math.cos(x * 0.01 + t * 0.65) * 24);
        }
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        // Ringed giant planet in sky
        ctx.save();
        ctx.translate(715, 118);
        ctx.strokeStyle = 'rgba(255, 244, 214, 0.35)';
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.ellipse(0, 0, 108, 22, -0.22, Math.PI * 0.95, Math.PI * 2.05);
        ctx.stroke();

        const pGrad = ctx.createRadialGradient(-24, -22, 10, 0, 0, 68);
        pGrad.addColorStop(0, '#ffffff');
        pGrad.addColorStop(0.35, curSite.accent);
        pGrad.addColorStop(1, curSite.skyMid);
        ctx.fillStyle = pGrad;
        ctx.beginPath();
        ctx.arc(0, 0, 64, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = 'rgba(255, 244, 214, 0.62)';
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.ellipse(0, 0, 108, 22, -0.22, -0.05, Math.PI * 1.05);
        ctx.stroke();
        ctx.restore();

        // Twin small moon
        ctx.fillStyle = 'rgba(226, 232, 240, 0.72)';
        ctx.beginPath();
        ctx.arc(170, 88, 22, 0, Math.PI * 2);
        ctx.fill();

        // Far mountain range
        ctx.fillStyle = curSite.hillFar;
        ctx.beginPath();
        ctx.moveTo(0, 290);
        for (let x = 0; x <= WORLD_W; x += 80) {
          ctx.lineTo(x, 220 - Math.sin(x * 0.008) * 32 - Math.cos(x * 0.017) * 18);
        }
        ctx.lineTo(WORLD_W, WORLD_H);
        ctx.lineTo(0, WORLD_H);
        ctx.closePath();
        ctx.fill();

        // Near rolling hills
        ctx.fillStyle = curSite.hillNear;
        ctx.beginPath();
        ctx.moveTo(0, 310);
        for (let x = 0; x <= WORLD_W; x += 60) {
          ctx.lineTo(x, 266 + Math.sin(x * 0.011 + 1.2) * 16);
        }
        ctx.lineTo(WORLD_W, WORLD_H);
        ctx.lineTo(0, WORLD_H);
        ctx.closePath();
        ctx.fill();

        // Ground meadow / landing plain
        const gGrad = ctx.createLinearGradient(0, 275, 0, WORLD_H);
        gGrad.addColorStop(0, curSite.hillNear);
        gGrad.addColorStop(0.3, curSite.groundColor);
        gGrad.addColorStop(1, '#07131a');
        ctx.fillStyle = gGrad;
        ctx.fillRect(0, 275, WORLD_W, WORLD_H - 275);

        // Glowing flora silhouettes
        for (let i = 0; i < 11; i++) {
          const fx = 65 + i * 86;
          const fy = 282 + (i % 3) * 12;
          const sway = Math.sin(t * 1.8 + i) * 5;
          ctx.strokeStyle = 'rgba(15, 23, 42, 0.72)';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(fx, fy);
          ctx.quadraticCurveTo(fx + sway * 0.5, fy - 24, fx + sway, fy - 42);
          ctx.stroke();

          ctx.fillStyle = curSite.accent;
          ctx.globalAlpha = 0.72;
          ctx.beginPath();
          ctx.ellipse(fx + sway, fy - 44, 13, 7, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
        }

        // Landed K-8 Shuttle silhouette
        ctx.save();
        ctx.translate(curSite.shipX, curSite.shipY);
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.beginPath();
        ctx.ellipse(0, 44, 92, 16, 0, 0, Math.PI * 2);
        ctx.fill();

        // Thruster warm glow
        const glow = 0.4 + 0.3 * Math.sin(t * 6);
        ctx.fillStyle = `rgba(56, 189, 248, ${glow})`;
        ctx.beginPath();
        ctx.ellipse(-66, 14, 18, 12, 0, 0, Math.PI * 2);
        ctx.fill();

        // Hull
        ctx.fillStyle = '#cbd5e1';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-64, 24);
        ctx.lineTo(-42, -20);
        ctx.lineTo(48, -14);
        ctx.lineTo(82, 12);
        ctx.lineTo(64, 28);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Cockpit glass
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.moveTo(30, -10);
        ctx.lineTo(62, 6);
        ctx.lineTo(28, 8);
        ctx.closePath();
        ctx.fill();

        // Landing struts
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(-36, 24);
        ctx.lineTo(-50, 42);
        ctx.moveTo(38, 26);
        ctx.lineTo(52, 42);
        ctx.stroke();

        ctx.fillStyle = '#0f172a';
        ctx.font = '700 12px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText('TÀU K-8', 0, 12);
        ctx.restore();

        // Supply nodes
        for (const node of curSite.supplies) {
          if (node.collected) continue;
          const bob = Math.sin(t * 3.5 + node.x * 0.03) * 4;
          const color =
            node.kind === 'crystal'
              ? '#38bdf8'
              : node.kind === 'ore'
              ? '#fbbf24'
              : node.kind === 'oil'
              ? '#f97316'
              : node.kind === 'medkit'
              ? '#fb7185'
              : node.kind === 'ration'
              ? '#84cc16'
              : '#a78bfa';

          ctx.fillStyle = 'rgba(0,0,0,0.3)';
          ctx.beginPath();
          ctx.ellipse(node.x, node.y + 16, 16, 6, 0, 0, Math.PI * 2);
          ctx.fill();

          ctx.save();
          ctx.translate(node.x, node.y + bob);
          ctx.shadowColor = color;
          ctx.shadowBlur = 14;
          ctx.fillStyle = color;
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.roundRect(-12, -12, 24, 24, 6);
          ctx.fill();
          ctx.stroke();
          ctx.shadowBlur = 0;

          ctx.font = '700 12px "Be Vietnam Pro", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = '#0b1322';
          const icon =
            node.kind === 'crystal'
              ? '◆'
              : node.kind === 'ore'
              ? '⛏'
              : node.kind === 'oil'
              ? '⛽'
              : node.kind === 'medkit'
              ? '+'
              : node.kind === 'ration'
              ? '★'
              : '▣';
          ctx.fillText(icon, 0, 1);

          ctx.fillStyle = 'rgba(241,245,249,0.92)';
          ctx.font = '600 10px "Be Vietnam Pro", sans-serif';
          ctx.fillText(node.label, 0, -22);
          ctx.restore();
        }

        // Stranded SOS survivors
        for (const s of curSite.survivors) {
          if (s.rescued) continue;
          const wave = Math.sin(t * 7 + s.x) * 4;
          const suit = SUIT_MAP.get(s.colorId) ?? '#38bdf8';

          ctx.fillStyle = 'rgba(0,0,0,0.34)';
          ctx.beginPath();
          ctx.ellipse(s.x, s.y + 20, 15, 6, 0, 0, Math.PI * 2);
          ctx.fill();

          // Beacon ring
          const ringR = 24 + ((t * 28) % 24);
          ctx.strokeStyle = `rgba(52, 211, 153, ${Math.max(0, 1 - (ringR - 24) / 24) * 0.7})`;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.ellipse(s.x, s.y + 18, ringR, ringR * 0.35, 0, 0, Math.PI * 2);
          ctx.stroke();

          ctx.save();
          ctx.translate(s.x, s.y + wave * 0.2);
          ctx.fillStyle = suit;
          ctx.strokeStyle = '#090f1a';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.roundRect(-12, -14, 24, 28, 10);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = '#bae6fd';
          ctx.beginPath();
          ctx.ellipse(4, -5, 7, 5, 0, 0, Math.PI * 2);
          ctx.fill();

          // SOS badge
          ctx.fillStyle = '#065f46';
          ctx.strokeStyle = '#34d399';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.roundRect(-38, -42, 76, 20, 8);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#ecfdf5';
          ctx.font = '700 10px "Be Vietnam Pro", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(`SOS · ${s.name}`, 0, -32);
          ctx.restore();
        }

        // Player astronaut
        const pBob = moving ? Math.sin(t * 14) * 3.5 : Math.sin(t * 2.5) * 1.2;
        ctx.fillStyle = 'rgba(0,0,0,0.4)';
        ctx.beginPath();
        ctx.ellipse(p.x, p.y + 20, 16, 7, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.save();
        ctx.translate(p.x, p.y + pBob);
        ctx.strokeStyle = 'rgba(255,255,255,0.5)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(0, 18, 20, 8, 0, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = '#38bdf8';
        ctx.strokeStyle = '#090f1a';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.roundRect(-13, -15, 26, 30, 11);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#e0f2fe';
        ctx.beginPath();
        ctx.ellipse(p.facing * 5, -6, 8, 5.5, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.font = '700 11px "Be Vietnam Pro", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('Bạn', 0, -26);
        ctx.restore();

        // Ambient floating glowing spores
        for (const sp of spores) {
          const sx = (sp.x + t * sp.sp * 0.4) % WORLD_W;
          const sy = sp.y + Math.sin(t * 1.6 + sp.ph) * 16;
          ctx.fillStyle = curSite.accent;
          ctx.globalAlpha = 0.25 + 0.35 * Math.sin(t * 2.4 + sp.ph);
          ctx.beginPath();
          ctx.arc(sx, sy, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }

      raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [open, gameMode]);

  if (!open) return null;

  const totalSupplies = site.supplies.length;
  const totalSurvivors = site.survivors.length;
  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * WORLD_W;
    const y = ((e.clientY - rect.top) / rect.height) * WORLD_H;
    playerRef.current.targetX = Math.max(40, Math.min(WORLD_W - 40, x));
    playerRef.current.targetY = Math.max(275, Math.min(WORLD_H - 36, y));
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/82 p-2 backdrop-blur-sm sm:p-4"
    >
      <div className="hud-surface flex max-h-[calc(100dvh-1rem)] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-cyan-400/55 shadow-2xl sm:max-h-[calc(100dvh-2rem)]">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-700/70 px-4 py-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Compass className="h-5 w-5 shrink-0 text-cyan-300" />
            <div className="min-w-0">
              <h2 className="font-display truncate text-base font-bold text-white sm:text-lg">
                {site.name}
              </h2>
              <p className="truncate text-xs text-slate-300">{site.subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng khám phá hành tinh"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-700 bg-slate-800/80 text-slate-300 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Canvas viewport */}
        <div className="relative min-h-0 flex-1 overflow-hidden bg-[#061224]">
          <canvas
            ref={canvasRef}
            width={WORLD_W}
            height={WORLD_H}
            onClick={handleCanvasClick}
            className="block h-full max-h-[60dvh] w-full cursor-pointer object-contain"
          />
          {toast && (
            <div className="pointer-events-none absolute top-3 left-1/2 max-w-[90%] -translate-x-1/2 rounded-xl border border-cyan-300/70 bg-slate-950/90 px-3.5 py-2 text-center text-xs font-semibold text-cyan-100 shadow-xl">
              {toast}
            </div>
          )}
          {gameMode === 'survival' && (
            <div className="pointer-events-none absolute bottom-3 left-3 rounded-lg border border-amber-400/60 bg-amber-950/85 px-2.5 py-1 text-[11px] font-semibold text-amber-200">
              ⚠ Chế độ Cầm cự: người được cứu có thể bí mật là kẻ phá hoại tàu!
            </div>
          )}
        </div>

        {/* Pinned Footer */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-slate-700/70 bg-slate-950/85 px-4 py-3">
          <div className="flex flex-wrap items-center gap-3 text-xs font-bold">
            <span className="flex items-center gap-1.5 text-amber-300">
              <Package className="h-4 w-4" />
              Vật tư: {collectedCount}/{totalSupplies}
            </span>
            <span className="flex items-center gap-1.5 text-emerald-300">
              <HeartHandshake className="h-4 w-4" />
              Đã cứu: {rescuedCount}/{totalSurvivors}
            </span>
            <span className="hidden items-center gap-1 text-[11px] font-medium text-slate-400 sm:flex">
              <Sparkles className="h-3.5 w-3.5 text-cyan-300" />
              WASD / Mũi tên hoặc chạm lên bãi đất
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex min-h-[42px] items-center gap-2 rounded-xl bg-cyan-400 px-4 text-xs font-extrabold text-slate-950 hover:bg-cyan-300"
          >
            <Rocket className="h-4 w-4" />
            Quay về tàu K-8
          </button>
        </div>
      </div>
    </div>
  );
}
