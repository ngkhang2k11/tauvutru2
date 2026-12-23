import { useEffect, useMemo, useRef, useState } from 'react';
import { Crosshair, Navigation, Shield, Sparkles, Users, Wind, X } from 'lucide-react';
import {
  ESCORT_FORMATIONS,
  ESCORT_FORMATION_META,
  getEscortUpgradeCost,
} from '../shared/crewProgress';
import type { EscortFormation, PlayerState, ShipHazardState } from '../shared/types';

export type HelmRole = 'pilot' | 'gunner';

export interface HelmCombatEventPayload {
  kind: 'enemy_destroyed' | 'asteroid_cleared' | 'ship_hit';
  loot?: { rawOre?: number; crystals?: number; engineOil?: number; supplyCrates?: number; ammo?: number };
  score?: number;
}

interface HelmFlightModalProps {
  open: boolean;
  onClose: () => void;
  players: PlayerState[];
  selfId: string;
  hazards: ShipHazardState | null;
  onCombatEvent: (event: HelmCombatEventPayload) => void;
  onDockEnemyShip?: (shipName: string, maxHullHp: number) => void;
  onSetEscortFormation?: (formation: EscortFormation) => void;
  onUpgradeEscort?: (escortId: string) => void;
  onSosRescued?: (shipName: string) => void;
}

interface Vec2 {
  x: number;
  y: number;
}

interface SpaceAsteroid {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  hp: number;
  rot: number;
  vrot: number;
}

interface EnemyShip {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  fireCd: number;
  facing: number;
  isFlagship?: boolean;
  label: string;
  disabled?: boolean;
  smokeCd?: number;
}

interface AllyShip {
  id: number;
  name: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: number;
  fireCd: number;
  power?: number;
  isBoss?: boolean;
  isCaptured?: boolean;
}

interface Bolt {
  x: number;
  y: number;
  vx: number;
  vy: number;
  fromPlayer: boolean;
  life: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
}

const ARENA_W = 920;
const ARENA_H = 520;
const SHIP_R = 14;

export function HelmFlightModal({
  open,
  onClose,
  players,
  selfId,
  hazards,
  onCombatEvent,
  onDockEnemyShip,
  onSetEscortFormation,
  onUpgradeEscort,
  onSosRescued,
}: HelmFlightModalProps) {
  const [stage, setStage] = useState<'setup' | 'flying'>('setup');
  const [role, setRole] = useState<HelmRole>('pilot');
  const formationRef = useRef<EscortFormation>(hazards?.escortFormation ?? 'defend');
  formationRef.current = hazards?.escortFormation ?? 'defend';
  const [selectedBotIds, setSelectedBotIds] = useState<string[]>([]);
  const [kills, setKills] = useState(0);
  const [rocksCleared, setRocksCleared] = useState(0);
  const [lootSummary, setLootSummary] = useState({ ore: 0, crystals: 0, oil: 0, ammo: 0, crates: 0 });
  const [recentNotice, setRecentNotice] = useState<string | null>(null);
  const [dockTarget, setDockTarget] = useState<{ label: string; maxHullHp: number; dist: number } | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const keysRef = useRef(new Set<string>());
  const mouseRef = useRef<{ x: number; y: number; down: boolean }>({
    x: ARENA_W * 0.7,
    y: ARENA_H * 0.5,
    down: false,
  });
  const onEventRef = useRef(onCombatEvent);
  onEventRef.current = onCombatEvent;
  const onDockRef = useRef(onDockEnemyShip);
  onDockRef.current = onDockEnemyShip;
  const dockTargetRef = useRef<{ label: string; maxHullHp: number; dist: number } | null>(null);
  const shieldRef = useRef(hazards?.shieldHitsLeft ?? 0);
  shieldRef.current = hazards?.shieldHitsLeft ?? 0;

  const availableBots = useMemo(
    () => players.filter((p) => p.id !== selfId && p.isBot && !p.isDead),
    [players, selfId]
  );

  // Reset stage cleanly whenever modal reopens
  useEffect(() => {
    if (open) {
      setStage('setup');
      setKills(0);
      setRocksCleared(0);
      setLootSummary({ ore: 0, crystals: 0, oil: 0, ammo: 0, crates: 0 });
      setRecentNotice(null);
      setDockTarget(null);
      dockTargetRef.current = null;
      setSelectedBotIds((prev) => {
        const valid = prev.filter((id) => availableBots.some((b) => b.id === id));
        if (valid.length >= 2) return valid;
        return availableBots.slice(0, Math.min(2, availableBots.length)).map((b) => b.id);
      });
    }
  }, [open, availableBots.length]);

  const toggleBot = (id: string) => {
    setSelectedBotIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : prev.length < 4 ? [...prev, id] : prev
    );
  };

  // Main 60fps flight & combat simulation
  useEffect(() => {
    if (!open || stage !== 'flying') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const crewCount = Math.max(2, selectedBotIds.length);
    const aiBonus = crewCount >= 3 ? 1.25 : 1.0;

    let shipX = ARENA_W / 2;
    let shipY = ARENA_H / 2;
    let shipVx = 0;
    let shipVy = 0;
    let shipFacing = 0;
    let invuln = 1.2;
    let playerFireCd = 0;
    let aiFireCd = 0.25;
    let nextId = 1;
    let rockSpawnCd = 0.8;
    let enemySpawnCd = 2.6;
    let hitFlash = 0;
    let noticeTimer = 0;

    const stars = Array.from({ length: 110 }, () => ({
      x: Math.random() * ARENA_W,
      y: Math.random() * ARENA_H,
      s: 0.6 + Math.random() * 1.8,
      spd: 12 + Math.random() * 34,
      a: 0.25 + Math.random() * 0.65,
    }));

    const rocks: SpaceAsteroid[] = [];
    const enemies: EnemyShip[] = [];
    const bolts: Bolt[] = [];
    const particles: Particle[] = [];

    const spawnBurst = (x: number, y: number, color: string, count = 14) => {
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 40 + Math.random() * 140;
        particles.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          life: 0.45 + Math.random() * 0.3,
          maxLife: 0.75,
          color,
        });
      }
    };

    const spawnRock = () => {
      const side = Math.floor(Math.random() * 4);
      let x = 0;
      let y = 0;
      if (side === 0) { x = -30; y = Math.random() * ARENA_H; }
      else if (side === 1) { x = ARENA_W + 30; y = Math.random() * ARENA_H; }
      else if (side === 2) { x = Math.random() * ARENA_W; y = -30; }
      else { x = Math.random() * ARENA_W; y = ARENA_H + 30; }
      const tx = ARENA_W * 0.25 + Math.random() * ARENA_W * 0.5;
      const ty = ARENA_H * 0.25 + Math.random() * ARENA_H * 0.5;
      const ang = Math.atan2(ty - y, tx - x);
      const spd = 60 + Math.random() * 58;
      const r = 14 + Math.random() * 16;
      rocks.push({
        id: nextId++,
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        r,
        hp: r > 22 ? 2 : 1,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 2.2,
      });
    };

    const allyShips: AllyShip[] = [
      { id: 1, name: 'Hộ tống Alpha', x: ARENA_W * 0.36, y: ARENA_H * 0.3, vx: 0, vy: 0, facing: 0, fireCd: 0.7 },
      { id: 2, name: 'Hộ tống Beta', x: ARENA_W * 0.36, y: ARENA_H * 0.7, vx: 0, vy: 0, facing: 0, fireCd: 1.0 },
      ...(hazards?.escortFleet ?? []).map((es, idx) => ({
        id: 10 + idx,
        name: es.name,
        x: ARENA_W * (0.28 + (idx % 2) * 0.14),
        y: ARENA_H * (0.2 + ((idx + 1) * 0.22) % 0.6),
        vx: 0,
        vy: 0,
        facing: 0,
        fireCd: 0.45 + idx * 0.15,
        power: es.power,
        isBoss: es.isBoss,
        isCaptured: true,
      })),
    ];

    // SOS civilian rescue pod event inside space flight
    let sosPod: { x: number; y: number; name: string; lifeSec: number; rescueSec: number } | null = null;
    let nextSosInSec = 14;
    const SOS_NAMES = ['Tàu Dân Sự Orion-7', 'Khoang Cứu Sinh Sao Mai', 'Tàu Thương Nhân Beta-3'];

    const ENEMY_SHIP_NAMES = [
      'Chiến hạm Xích Quỷ',
      'Tàu Cướp Biển Đỏ',
      'Thiết giáp hạm Vực Thẳm',
      'Tuần dương Hỏa Lang',
    ];
    let enemyNameIdx = 0;

    const spawnEnemy = (presetX?: number, presetY?: number, forceFlagship = false) => {
      const fromRight = Math.random() < 0.6;
      const x = presetX ?? (fromRight ? ARENA_W + 28 : -28);
      const y = presetY ?? (60 + Math.random() * (ARENA_H - 120));
      const isFlagship = forceFlagship || Math.random() < 0.35;
      const label = ENEMY_SHIP_NAMES[enemyNameIdx++ % ENEMY_SHIP_NAMES.length];
      enemies.push({
        id: nextId++,
        x,
        y,
        vx: fromRight ? -60 : 60,
        vy: (Math.random() - 0.5) * 40,
        hp: isFlagship ? 6 : 4,
        maxHp: isFlagship ? 6 : 4,
        fireCd: 1.35 + Math.random() * 1.0,
        facing: fromRight ? Math.PI : 0,
        isFlagship,
        label,
      });
    };

    // Spawn 1 enemy ship immediately so players can immediately shoot to disable & board!
    spawnEnemy(ARENA_W * 0.78, ARENA_H * 0.45, true);

    const pushNotice = (msg: string) => {
      setRecentNotice(msg);
      noticeTimer = 2.8;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if ((k === 'e' || k === 'b') && dockTargetRef.current) {
        e.stopPropagation();
        e.preventDefault();
        onDockRef.current?.(dockTargetRef.current.label, dockTargetRef.current.maxHullHp);
        return;
      }
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) {
        e.stopPropagation();
        if (k !== ' ') e.preventDefault();
        keysRef.current.add(k);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.key.toLowerCase());
    };
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('keyup', onKeyUp, true);

    let raf = 0;
    let lastTs = performance.now();

    const fireBolt = (x: number, y: number, ang: number, fromPlayer: boolean, spd: number) => {
      bolts.push({
        x: x + Math.cos(ang) * 16,
        y: y + Math.sin(ang) * 16,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        fromPlayer,
        life: fromPlayer ? 1.5 : 2.1,
      });
    };

    let aiDodgeBoost = 0;

    const step = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.008, (now - lastTs) / 1000));
      lastTs = now;

      if (invuln > 0) invuln = Math.max(0, invuln - dt);
      if (hitFlash > 0) hitFlash = Math.max(0, hitFlash - dt * 2.5);
      if (aiDodgeBoost > 0) aiDodgeBoost = Math.max(0, aiDodgeBoost - dt);
      if (noticeTimer > 0) {
        noticeTimer -= dt;
        if (noticeTimer <= 0) setRecentNotice(null);
      }

      // Spawn waves
      rockSpawnCd -= dt;
      if (rockSpawnCd <= 0 && rocks.length < 9) {
        spawnRock();
        rockSpawnCd = 1.45 + Math.random() * 0.9;
      }
      enemySpawnCd -= dt;
      if (enemySpawnCd <= 0 && enemies.length < 5) {
        spawnEnemy();
        enemySpawnCd = 4.6 + Math.random() * 2.4;
      }

      // --- PILOT CONTROL (Player OR Smart Predictive AI Pilot) ---
      let steerX = 0;
      let steerY = 0;
      let imminentThreat = false;

      if (role === 'pilot') {
        const ks = keysRef.current;
        if (ks.has('a') || ks.has('arrowleft')) steerX -= 1;
        if (ks.has('d') || ks.has('arrowright')) steerX += 1;
        if (ks.has('w') || ks.has('arrowup')) steerY -= 1;
        if (ks.has('s') || ks.has('arrowdown')) steerY += 1;
        // Touch/mouse drag steering so mobile players can pilot smoothly without WASD
        if (steerX === 0 && steerY === 0 && mouseRef.current.down) {
          const dx = mouseRef.current.x - shipX;
          const dy = mouseRef.current.y - shipY;
          const dist = Math.hypot(dx, dy);
          if (dist > 18) {
            steerX = dx / dist;
            steerY = dy / dist;
          }
        }
      } else {
        // Predictive Time-to-Closest-Approach (TCPA) evasion + tactical spacing
        const margin = 105;
        if (shipX < margin) steerX += ((margin - shipX) / margin) * 3.4;
        else if (shipX > ARENA_W - margin) steerX -= ((shipX - (ARENA_W - margin)) / margin) * 3.4;
        if (shipY < margin) steerY += ((margin - shipY) / margin) * 3.4;
        else if (shipY > ARENA_H - margin) steerY -= ((shipY - (ARENA_H - margin)) / margin) * 3.4;

        // Softly pull toward arena center when idle so ship never camps corners
        steerX += (ARENA_W / 2 - shipX) * 0.0018;
        steerY += (ARENA_H / 2 - shipY) * 0.0018;

        // Helper: compute predictive lateral dodge vector against a moving hazard
        const addPredictiveAvoid = (
          hx: number,
          hy: number,
          hvx: number,
          hvy: number,
          safeRadius: number,
          lookAhead: number,
          priority: number
        ) => {
          const rx = shipX - hx;
          const ry = shipY - hy;
          const dist = Math.hypot(rx, ry);
          if (dist < 1) return;

          // Immediate closeness repulsion fallback
          if (dist < safeRadius * 1.15) {
            const w = ((safeRadius * 1.15 - dist) / (safeRadius * 1.15)) * priority * 1.8;
            steerX += (rx / dist) * w;
            steerY += (ry / dist) * w;
            if (dist < safeRadius * 0.85) imminentThreat = true;
          }

          // Relative velocity (ship relative to hazard)
          const rvx = shipVx - hvx;
          const rvy = shipVy - hvy;
          const rv2 = rvx * rvx + rvy * rvy;
          if (rv2 < 4) return;

          const tcpa = Math.max(0, Math.min(lookAhead, -(rx * rvx + ry * rvy) / rv2));
          if (tcpa <= 0 && dist > safeRadius * 1.35) return;

          const cx = rx + rvx * tcpa;
          const cy = ry + rvy * tcpa;
          const minSep = Math.hypot(cx, cy);
          const threatBand = safeRadius + 38;

          if (minSep < threatBand) {
            const urgency = (1 - tcpa / lookAhead) * 0.65 + (1 - minSep / threatBand) * 0.9;
            // Choose perpendicular dodge side to hazard's velocity vector (moves cleanly out of flight lane!)
            const hspd = Math.hypot(hvx, hvy);
            let dodgeX = minSep > 1 ? cx / minSep : rx / dist;
            let dodgeY = minSep > 1 ? cy / minSep : ry / dist;
            if (hspd > 15) {
              const px = -hvy / hspd;
              const py = hvx / hspd;
              // Pick whichever perpendicular side gives more room away from arena walls and threat
              const sideScorePos =
                (px * rx + py * ry) * 0.7 +
                Math.min(shipX + px * 80, ARENA_W - (shipX + px * 80)) * 0.35 +
                Math.min(shipY + py * 80, ARENA_H - (shipY + py * 80)) * 0.35;
              const sideScoreNeg =
                (-px * rx - py * ry) * 0.7 +
                Math.min(shipX - px * 80, ARENA_W - (shipX - px * 80)) * 0.35 +
                Math.min(shipY - py * 80, ARENA_H - (shipY - py * 80)) * 0.35;
              const sign = sideScorePos >= sideScoreNeg ? 1 : -1;
              dodgeX = px * sign * 0.8 + dodgeX * 0.2;
              dodgeY = py * sign * 0.8 + dodgeY * 0.2;
            }
            const w = priority * Math.max(0.5, urgency * 1.9);
            steerX += dodgeX * w;
            steerY += dodgeY * w;
            if (tcpa < 0.6 && minSep < safeRadius + 16) {
              imminentThreat = true;
            }
          }
        };

        // 1. Dodge incoming enemy plasma bolts with highest priority
        for (const b of bolts) {
          if (b.fromPlayer) continue;
          addPredictiveAvoid(b.x, b.y, b.vx, b.vy, SHIP_R + 34, 1.35, 5.2);
        }

        // 2. Dodge moving asteroids early before getting trapped
        for (const r of rocks) {
          addPredictiveAvoid(r.x, r.y, r.vx, r.vy, r.r + SHIP_R + 32, 1.65, 3.8);
        }

        // 3. Maintain smart standoff orbit around nearest enemy ship (good firing angle, never rammed!)
        let nearestEn: EnemyShip | null = null;
        let nearestEnD = Infinity;
        for (const en of enemies) {
          if (en.disabled) continue;
          const d = Math.hypot(en.x - shipX, en.y - shipY);
          if (d < nearestEnD) {
            nearestEnD = d;
            nearestEn = en;
          }
        }
        if (nearestEn && nearestEnD > 1) {
          const ex = shipX - nearestEn.x;
          const ey = shipY - nearestEn.y;
          const idealDist = 290;
          if (nearestEnD < idealDist - 40) {
            steerX += (ex / nearestEnD) * 2.1;
            steerY += (ey / nearestEnD) * 2.1;
          } else if (nearestEnD > idealDist + 140) {
            steerX -= (ex / nearestEnD) * 0.85;
            steerY -= (ey / nearestEnD) * 0.85;
          }
          // Continuous slight lateral strafe makes enemy aimed shots miss naturally!
          const strafeDir = Math.sin(now * 0.0012) >= 0 ? 1 : -1;
          steerX += (-ey / nearestEnD) * 0.95 * strafeDir;
          steerY += (ex / nearestEnD) * 0.95 * strafeDir;
        } else {
          // If no active enemy, gently drift toward any disabled ship ready to be boarded
          const disabledEn = enemies.find((e) => e.disabled);
          if (disabledEn) {
            const dxD = disabledEn.x - shipX;
            const dyD = disabledEn.y - shipY;
            const distD = Math.hypot(dxD, dyD);
            if (distD > 110) {
              steerX += (dxD / distD) * 1.4;
              steerY += (dyD / distD) * 1.4;
            }
          }
        }

        if (imminentThreat) {
          aiDodgeBoost = 0.28;
        }
      }

      const slen = Math.hypot(steerX, steerY);
      const boostMul = role !== 'pilot' && aiDodgeBoost > 0 ? 1.85 : 1;
      const accel = role === 'pilot' ? 245 : 235 * aiBonus * boostMul;
      if (slen > 0.05) {
        const nx = steerX / Math.max(1, slen);
        const ny = steerY / Math.max(1, slen);
        shipVx += nx * accel * dt * 2.6;
        shipVy += ny * accel * dt * 2.6;
        shipFacing = role === 'pilot' ? Math.atan2(ny, nx) : Math.atan2(shipVy || ny, shipVx || nx);
      }
      const drag = role !== 'pilot' && aiDodgeBoost > 0 ? 0.14 : 0.07;
      shipVx *= Math.pow(drag, dt);
      shipVy *= Math.pow(drag, dt);
      shipX = Math.max(28, Math.min(ARENA_W - 28, shipX + shipVx * dt));
      shipY = Math.max(28, Math.min(ARENA_H - 28, shipY + shipVy * dt));

      // --- GUNNER CONTROL (Player OR AI Gunner with Lead Aim) ---
      playerFireCd = Math.max(0, playerFireCd - dt);
      aiFireCd = Math.max(0, aiFireCd - dt);
      if (role === 'gunner') {
        const aimAng = Math.atan2(mouseRef.current.y - shipY, mouseRef.current.x - shipX);
        shipFacing = aimAng;
        if ((mouseRef.current.down || keysRef.current.has(' ')) && playerFireCd <= 0) {
          fireBolt(shipX, shipY, aimAng, true, 560);
          playerFireCd = 0.2;
        }
      } else if (aiFireCd <= 0) {
        // AI Gunner leads moving targets slightly for crisp accuracy
        let target: { x: number; y: number; vx: number; vy: number } | null = null;
        let bestD = Infinity;
        for (const en of enemies) {
          if (en.disabled) continue;
          const d = Math.hypot(en.x - shipX, en.y - shipY);
          if (d < bestD) { bestD = d; target = en; }
        }
        if (!target) {
          for (const rk of rocks) {
            const d = Math.hypot(rk.x - shipX, rk.y - shipY);
            if (d < 400 && d < bestD) { bestD = d; target = rk; }
          }
        }
        if (target) {
          const boltSpd = 560;
          const leadT = Math.min(0.65, bestD / boltSpd);
          const lx = target.x + target.vx * leadT;
          const ly = target.y + target.vy * leadT;
          const ang = Math.atan2(ly - shipY, lx - shipX);
          fireBolt(shipX, shipY, ang, true, boltSpd);
          aiFireCd = 0.44 / aiBonus;
        }
      }

      // --- UPDATE ROCKS ---
      for (let i = rocks.length - 1; i >= 0; i--) {
        const r = rocks[i];
        r.x += r.vx * dt;
        r.y += r.vy * dt;
        r.rot += r.vrot * dt;
        if (r.x < -70 || r.x > ARENA_W + 70 || r.y < -70 || r.y > ARENA_H + 70) {
          rocks.splice(i, 1);
          continue;
        }
        if (invuln <= 0 && Math.hypot(r.x - shipX, r.y - shipY) < r.r + SHIP_R - 2) {
          rocks.splice(i, 1);
          invuln = 1.25;
          hitFlash = 1;
          const hadShield = shieldRef.current > 0;
          spawnBurst(shipX, shipY, hadShield ? '#38bdf8' : '#fb7185', 18);
          pushNotice(
            hadShield
              ? 'Lá chắn đã đỡ cú va thiên thạch!'
              : 'Vỏ tàu bị nứt! Hãy rời ghế lái để hàn vết nứt ngay!'
          );
          onEventRef.current({ kind: 'ship_hit' });
        }
      }

      // --- UPDATE ENEMIES ---
      let closestDisabled: { en: EnemyShip; dist: number } | null = null;
      for (let i = enemies.length - 1; i >= 0; i--) {
        const en = enemies[i];
        if (en.disabled) {
          // Disabled warship drifts gently & emits smoke/sparks waiting to be boarded!
          en.vx *= Math.pow(0.2, dt);
          en.vy *= Math.pow(0.2, dt);
          en.x = Math.max(46, Math.min(ARENA_W - 46, en.x + en.vx * dt));
          en.y = Math.max(46, Math.min(ARENA_H - 46, en.y + en.vy * dt));
          en.smokeCd = (en.smokeCd ?? 0) - dt;
          if (en.smokeCd <= 0) {
            en.smokeCd = 0.28;
            spawnBurst(en.x + (Math.random() - 0.5) * 20, en.y + (Math.random() - 0.5) * 14, '#f59e0b', 2);
          }
          const d = Math.hypot(en.x - shipX, en.y - shipY);
          if (!closestDisabled || d < closestDisabled.dist) {
            closestDisabled = { en, dist: d };
          }
          continue;
        }
        const dx = shipX - en.x;
        const dy = shipY - en.y;
        const d = Math.max(1, Math.hypot(dx, dy));
        en.facing = Math.atan2(dy, dx);
        // Strafe around ship at ~230px distance
        const ideal = 230;
        const push = d > ideal ? 1 : -0.45;
        en.vx += ((dx / d) * push * 90 - (dy / d) * 65) * dt;
        en.vy += ((dy / d) * push * 90 + (dx / d) * 65) * dt;
        en.vx *= Math.pow(0.25, dt);
        en.vy *= Math.pow(0.25, dt);
        en.x = Math.max(24, Math.min(ARENA_W - 24, en.x + en.vx * dt));
        en.y = Math.max(24, Math.min(ARENA_H - 24, en.y + en.vy * dt));

        en.fireCd -= dt;
        if (en.fireCd <= 0) {
          fireBolt(en.x, en.y, en.facing, false, en.isFlagship ? 335 : 300);
          en.fireCd = (en.isFlagship ? 1.55 : 2.0) + Math.random() * 0.9;
        }
      }

      if (closestDisabled) {
        const nextDock = {
          label: closestDisabled.en.label,
          maxHullHp: closestDisabled.en.isFlagship ? 120 : 100,
          dist: closestDisabled.dist,
        };
        const prev = dockTargetRef.current;
        if (!prev || prev.label !== nextDock.label || Math.abs(prev.dist - nextDock.dist) > 8) {
          dockTargetRef.current = nextDock;
          setDockTarget(nextDock);
        }
      } else if (dockTargetRef.current !== null) {
        dockTargetRef.current = null;
        setDockTarget(null);
      }

      // --- UPDATE SOS RESCUE POD ---
      if (!sosPod) {
        nextSosInSec -= dt;
        if (nextSosInSec <= 0) {
          sosPod = {
            x: 130 + Math.random() * (ARENA_W - 260),
            y: 90 + Math.random() * (ARENA_H - 180),
            name: SOS_NAMES[Math.floor(Math.random() * SOS_NAMES.length)],
            lifeSec: 28,
            rescueSec: 0,
          };
          nextSosInSec = 32;
        }
      } else {
        sosPod.lifeSec -= dt;
        const dPod = Math.hypot(sosPod.x - shipX, sosPod.y - shipY);
        if (dPod <= 115) {
          sosPod.rescueSec += dt;
          if (sosPod.rescueSec >= 2.8) {
            spawnBurst(sosPod.x, sosPod.y, '#34d399', 16);
            onSosRescued?.(sosPod.name);
            sosPod = null;
          }
        } else {
          sosPod.rescueSec = Math.max(0, sosPod.rescueSec - dt * 0.6);
        }
        if (sosPod && sosPod.lifeSec <= 0) {
          spawnBurst(sosPod.x, sosPod.y, '#fb7185', 14);
          sosPod = null;
        }
      }

      // --- UPDATE ALLIED ESCORT FIGHTERS (follows active escortFormation!) ---
      const formation = formationRef.current;
      for (let i = 0; i < allyShips.length; i++) {
        const al = allyShips[i];
        let nearestEnemy: EnemyShip | null = null;
        let ndEn = Infinity;
        for (const en of enemies) {
          if (en.disabled) continue;
          const d = Math.hypot(en.x - al.x, en.y - al.y);
          if (d < ndEn) { ndEn = d; nearestEnemy = en; }
        }
        let nearestRock: SpaceAsteroid | null = null;
        let ndRock = Infinity;
        for (const rk of rocks) {
          const d = Math.hypot(rk.x - al.x, rk.y - al.y);
          if (d < ndRock) { ndRock = d; nearestRock = rk; }
        }

        const orbitAng = now * 0.0008 + (i * Math.PI * 2) / Math.max(1, allyShips.length);
        let targetX = shipX + Math.cos(orbitAng) * (al.isBoss ? 120 : 95);
        let targetY = shipY + Math.sin(orbitAng) * (al.isBoss ? 96 : 78);
        if (formation === 'assault' && nearestEnemy) {
          targetX = nearestEnemy.x + Math.cos(orbitAng) * 115;
          targetY = nearestEnemy.y + Math.sin(orbitAng) * 115;
        } else if (formation === 'harvest' && nearestRock) {
          targetX = nearestRock.x + Math.cos(orbitAng) * 95;
          targetY = nearestRock.y + Math.sin(orbitAng) * 95;
        }

        al.vx += (targetX - al.x) * (formation === 'assault' ? 3.8 : 3.2) * dt;
        al.vy += (targetY - al.y) * (formation === 'assault' ? 3.8 : 3.2) * dt;
        al.vx *= Math.pow(0.12, dt);
        al.vy *= Math.pow(0.12, dt);
        al.x = Math.max(20, Math.min(ARENA_W - 20, al.x + al.vx * dt));
        al.y = Math.max(20, Math.min(ARENA_H - 20, al.y + al.vy * dt));

        const aimTarget = formation === 'harvest' && nearestRock ? nearestRock : nearestEnemy;
        const aimDist = formation === 'harvest' && nearestRock ? ndRock : ndEn;
        al.facing = aimTarget ? Math.atan2(aimTarget.y - al.y, aimTarget.x - al.x) : shipFacing;
        al.fireCd -= dt;
        if (aimTarget && aimDist < (al.isBoss ? 560 : 480) && al.fireCd <= 0) {
          fireBolt(al.x, al.y, al.facing, true, al.isBoss ? 560 : 490);
          if (al.isBoss) {
            fireBolt(al.x, al.y, al.facing + 0.09, true, 540);
            fireBolt(al.x, al.y, al.facing - 0.09, true, 540);
          }
          const powerScale = Math.max(0.45, 1 - ((al.power ?? 1) - 1) * 0.2);
          al.fireCd = (formation === 'assault' ? 0.68 : 0.85 + Math.random() * 0.35) * powerScale;
        }
      }

      // --- UPDATE BOLTS ---
      for (let i = bolts.length - 1; i >= 0; i--) {
        const b = bolts[i];
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.life -= dt;
        if (b.life <= 0 || b.x < -20 || b.x > ARENA_W + 20 || b.y < -20 || b.y > ARENA_H + 20) {
          bolts.splice(i, 1);
          continue;
        }

        if (b.fromPlayer) {
          let consumed = false;
          for (let j = enemies.length - 1; j >= 0; j--) {
            const en = enemies[j];
            if (en.disabled) continue;
            if (Math.hypot(en.x - b.x, en.y - b.y) < 18) {
              en.hp -= 1;
              consumed = true;
              spawnBurst(b.x, b.y, '#fbbf24', 7);
              if (en.hp <= 0) {
                en.hp = 0;
                en.disabled = true;
                en.vx *= 0.2;
                en.vy *= 0.2;
                spawnBurst(en.x, en.y, '#f97316', 24);
                const loot = {
                  rawOre: 2,
                  crystals: 1,
                  engineOil: 1,
                  ammo: 3,
                  supplyCrates: Math.random() < 0.55 ? 1 : 0,
                };
                setKills((k) => k + 1);
                setLootSummary((s) => ({
                  ore: s.ore + loot.rawOre,
                  crystals: s.crystals + loot.crystals,
                  oil: s.oil + loot.engineOil,
                  ammo: s.ammo + loot.ammo,
                  crates: s.crates + loot.supplyCrates,
                }));
                pushNotice(`Đã bắn hỏng ${en.label}! Lại gần để ấn ĐỔ BỘ!`);
                onEventRef.current({ kind: 'enemy_destroyed', loot, score: 150 });
              }
              break;
            }
          }
          if (!consumed) {
            for (let j = rocks.length - 1; j >= 0; j--) {
              const r = rocks[j];
              if (Math.hypot(r.x - b.x, r.y - b.y) < r.r + 3) {
                r.hp -= 1;
                consumed = true;
                spawnBurst(b.x, b.y, '#94a3b8', 6);
                if (r.hp <= 0) {
                  rocks.splice(j, 1);
                  spawnBurst(r.x, r.y, '#cbd5e1', 12);
                  setRocksCleared((c) => c + 1);
                  setLootSummary((s) => ({ ...s, ore: s.ore + 1 }));
                  onEventRef.current({ kind: 'asteroid_cleared', loot: { rawOre: 1 }, score: 35 });
                }
                break;
              }
            }
          }
          if (consumed) bolts.splice(i, 1);
        } else if (invuln <= 0 && Math.hypot(b.x - shipX, b.y - shipY) < SHIP_R + 4) {
          bolts.splice(i, 1);
          invuln = 1.25;
          hitFlash = 1;
          const hadShield = shieldRef.current > 0;
          spawnBurst(shipX, shipY, hadShield ? '#38bdf8' : '#fb7185', 16);
          pushNotice(
            hadShield
              ? 'Lá chắn chặn đạn tàu địch!'
              : 'Trúng đạn không khiên! Vỏ tàu nứt 3–4 chỗ!'
          );
          onEventRef.current({ kind: 'ship_hit' });
        }
      }

      // --- UPDATE PARTICLES ---
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.life -= dt;
        if (p.life <= 0) particles.splice(i, 1);
      }

      // --- DRAW WIDE SPACE ARENA ---
      ctx.fillStyle = '#040812';
      ctx.fillRect(0, 0, ARENA_W, ARENA_H);

      // Subtle tactical grid
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.05)';
      ctx.lineWidth = 1;
      for (let gx = 0; gx < ARENA_W; gx += 80) {
        ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, ARENA_H); ctx.stroke();
      }
      for (let gy = 0; gy < ARENA_H; gy += 80) {
        ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(ARENA_W, gy); ctx.stroke();
      }

      // Parallax stars
      for (const st of stars) {
        st.x -= st.spd * dt;
        if (st.x < 0) { st.x = ARENA_W; st.y = Math.random() * ARENA_H; }
        ctx.fillStyle = `rgba(226, 232, 240, ${st.a})`;
        ctx.fillRect(st.x, st.y, st.s, st.s);
      }

      // Asteroids
      for (const r of rocks) {
        ctx.save();
        ctx.translate(r.x, r.y);
        ctx.rotate(r.rot);
        ctx.fillStyle = '#334155';
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let k = 0; k < 7; k++) {
          const ang = (Math.PI * 2 * k) / 7;
          const rad = r.r * (k % 2 === 0 ? 1 : 0.8);
          if (k === 0) ctx.moveTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
          else ctx.lineTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // SOS Rescue Pod
      if (sosPod) {
        const pulse = 0.5 + 0.5 * Math.sin(now * 0.01);
        ctx.save();
        ctx.strokeStyle = `rgba(52, 211, 153, ${0.4 + pulse * 0.5})`;
        ctx.lineWidth = 2.5;
        ctx.setLineDash([7, 5]);
        ctx.beginPath();
        ctx.arc(sosPod.x, sosPod.y, 44 + pulse * 10, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = '#065f46';
        ctx.strokeStyle = '#6ee7b7';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(sosPod.x, sosPod.y, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fef08a';
        ctx.font = 'bold 11px "Be Vietnam Pro", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`🆘 ${sosPod.name} (${Math.ceil(sosPod.lifeSec)}s)`, sosPod.x, sosPod.y - 24);
        if (sosPod.rescueSec > 0) {
          const pct = Math.min(1, sosPod.rescueSec / 2.8);
          ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
          ctx.fillRect(sosPod.x - 28, sosPod.y + 18, 56, 6);
          ctx.fillStyle = '#34d399';
          ctx.fillRect(sosPod.x - 28, sosPod.y + 18, 56 * pct, 6);
        }
        ctx.restore();
      }

      // Allied Escort Fighters (BLUE/GREEN names; GOLD for captured Boss escorts)
      for (const al of allyShips) {
        const sc = al.isBoss ? 1.25 : 1;
        ctx.save();
        ctx.translate(al.x, al.y);
        ctx.rotate(al.facing);
        ctx.scale(sc, sc);
        ctx.fillStyle = al.isBoss ? '#92400e' : al.isCaptured ? '#1d4ed8' : '#0f766e';
        ctx.strokeStyle = al.isBoss ? '#fcd34d' : al.isCaptured ? '#93c5fd' : '#34d399';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(11, 0);
        ctx.lineTo(-9, -7);
        ctx.lineTo(-6, 0);
        ctx.lineTo(-9, 7);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
        ctx.fillStyle = al.isBoss ? '#fde68a' : al.isCaptured ? '#bae6fd' : '#38bdf8';
        ctx.font = 'bold 10px "Be Vietnam Pro", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(al.isBoss ? `★ ${al.name}` : al.name, al.x, al.y - 14 * sc);
      }

      // Enemy Raider & Flagship Warships (RED names) + Disabled Docking Ring!
      for (const en of enemies) {
        const sc = en.isFlagship ? 1.45 : 1;
        if (en.disabled) {
          const dist = Math.hypot(en.x - shipX, en.y - shipY);
          const ready = dist <= 165;
          const pulse = 0.5 + 0.5 * Math.sin(now * 0.008);
          if (ready) {
            ctx.strokeStyle = 'rgba(52, 211, 153, 0.85)';
            ctx.lineWidth = 2.5;
            ctx.setLineDash([8, 6]);
            ctx.beginPath();
            ctx.moveTo(shipX, shipY);
            ctx.lineTo(en.x, en.y);
            ctx.stroke();
            ctx.setLineDash([]);
          }
          ctx.strokeStyle = ready ? `rgba(52, 211, 153, ${0.55 + pulse * 0.45})` : `rgba(251, 191, 36, ${0.4 + pulse * 0.45})`;
          ctx.lineWidth = ready ? 3 : 2;
          ctx.beginPath();
          ctx.arc(en.x, en.y, 26 * sc + pulse * 8, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.save();
        ctx.translate(en.x, en.y);
        ctx.rotate(en.facing);
        ctx.scale(sc, sc);
        ctx.fillStyle = en.disabled ? '#27272a' : en.isFlagship ? '#4c0519' : '#881337';
        ctx.strokeStyle = en.disabled ? '#fbbf24' : '#fb7185';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(16, 0);
        ctx.lineTo(-12, -11);
        ctx.lineTo(-7, 0);
        ctx.lineTo(-12, 11);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
        if (en.disabled) {
          const dist = Math.hypot(en.x - shipX, en.y - shipY);
          ctx.fillStyle = dist <= 165 ? '#6ee7b7' : '#fde047';
          ctx.font = 'bold 11px "Be Vietnam Pro", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(dist <= 165 ? `⚓ ${en.label} · ẤN ĐỔ BỘ [E]` : `🔥 ${en.label} (HỎNG · LẠI GẦN)`, en.x, en.y - 30 * sc);
        } else {
          // HP bar + red name label
          const bw = en.isFlagship ? 44 : 32;
          ctx.fillStyle = 'rgba(15,23,42,0.85)';
          ctx.fillRect(en.x - bw / 2, en.y - 22 * sc, bw, 4);
          ctx.fillStyle = '#fb7185';
          ctx.fillRect(en.x - bw / 2 + 1, en.y - 22 * sc + 1, (bw - 2) * (en.hp / en.maxHp), 2);
          ctx.fillStyle = '#fb7185';
          ctx.font = en.isFlagship ? 'bold 11px "Be Vietnam Pro", sans-serif' : '600 9.5px "Be Vietnam Pro", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(en.label, en.x, en.y - 26 * sc);
        }
      }

      // Bolts
      for (const b of bolts) {
        ctx.fillStyle = b.fromPlayer ? '#38bdf8' : '#fb7185';
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.fromPlayer ? 3.5 : 4.2, 0, Math.PI * 2);
        ctx.fill();
      }

      // Particles
      for (const p of particles) {
        ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
      }
      ctx.globalAlpha = 1;

      // Miniature Tàu K-8 silhouette
      ctx.save();
      ctx.translate(shipX, shipY);
      if (shieldRef.current > 0) {
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.72)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, SHIP_R + 7, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.rotate(shipFacing);
      // Thruster flame (larger golden-cyan flare when AI fires emergency dodge boost)
      const isBoosting = role !== 'pilot' && aiDodgeBoost > 0;
      ctx.fillStyle = isBoosting ? 'rgba(52, 211, 153, 0.95)' : 'rgba(56, 189, 248, 0.85)';
      ctx.beginPath();
      ctx.moveTo(-14, isBoosting ? -6 : -4);
      ctx.lineTo((isBoosting ? -32 : -22) - Math.random() * 6, 0);
      ctx.lineTo(-14, isBoosting ? 6 : 4);
      ctx.closePath();
      ctx.fill();
      // Hull
      ctx.fillStyle = invuln > 0 && Math.floor(now / 80) % 2 === 0 ? '#fecdd3' : '#e2e8f0';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(18, 0);
      ctx.lineTo(-10, -10);
      ctx.lineTo(-14, -4);
      ctx.lineTo(-14, 4);
      ctx.lineTo(-10, 10);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Gunner reticle
      if (role === 'gunner') {
        const mx = mouseRef.current.x;
        const my = mouseRef.current.y;
        ctx.strokeStyle = 'rgba(250, 204, 21, 0.85)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(mx, my, 10, 0, Math.PI * 2);
        ctx.moveTo(mx - 15, my); ctx.lineTo(mx - 6, my);
        ctx.moveTo(mx + 6, my); ctx.lineTo(mx + 15, my);
        ctx.moveTo(mx, my - 15); ctx.lineTo(mx, my - 6);
        ctx.moveTo(mx, my + 6); ctx.lineTo(mx, my + 15);
        ctx.stroke();
      }

      if (hitFlash > 0) {
        ctx.fillStyle = `rgba(244, 63, 94, ${hitFlash * 0.25})`;
        ctx.fillRect(0, 0, ARENA_W, ARENA_H);
      }

      raf = window.requestAnimationFrame(step);
    };

    raf = window.requestAnimationFrame(step);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('keyup', onKeyUp, true);
      keysRef.current.clear();
    };
  }, [open, stage, role, selectedBotIds]);

  if (!open) return null;

  const breachCount = hazards?.hullBreaches?.length ?? 0;
  const shieldHits = hazards?.shieldHitsLeft ?? 0;
  const o2 = Math.round(hazards?.oxygenLevel ?? 100);
  const partnerNames = availableBots
    .filter((b) => selectedBotIds.includes(b.id))
    .map((b) => b.name);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/88 p-2 backdrop-blur-sm sm:p-4"
      onClick={onClose}
    >
      <div
        className="hud-surface flex max-h-[calc(100dvh-1rem)] w-full max-w-5xl flex-col overflow-hidden rounded-2xl sm:max-h-[calc(100dvh-2rem)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-700/60 px-4 py-2.5">
          <div className="flex items-center gap-2.5">
            <Navigation className="h-5 w-5 text-sky-300" />
            <div>
              <h2 className="font-display text-base font-bold tracking-wide text-white sm:text-lg">
                BUỒNG LÁI TÀU K-8 · GÓC NHÌN KHÔNG GIAN
              </h2>
              <p className="text-[11px] text-slate-400">
                {stage === 'setup'
                  ? 'Chọn ít nhất 2 AI làm cộng sự (1 lái tàu, 1 bắn đạn) và chọn vai trò của bạn.'
                  : role === 'pilot'
                  ? 'WASD / chạm giữ & kéo để lái né · AI cộng sự tự động ngắm bắn!'
                  : 'Chạm / di chuột & giữ để bắn tàu địch · AI cộng sự tự động lái né!'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:border-sky-400 hover:text-white"
          >
            <X className="h-4 w-4" />
            <span>Rời ghế lái</span>
          </button>
        </div>

        {stage === 'setup' ? (
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="min-h-0 flex-1 touch-pan-y space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-5">
              <div>
                <span className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                  <Crosshair className="h-4 w-4 text-amber-300" />
                  Chọn vai trò bạn đảm nhiệm
                </span>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setRole('pilot')}
                    className={`rounded-xl border p-3 text-left transition ${
                      role === 'pilot'
                        ? 'border-sky-400 bg-sky-500/20 text-white'
                        : 'border-slate-700 bg-slate-900/70 text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    <div className="flex items-center gap-2 font-bold">
                      <Navigation className="h-4 w-4 text-sky-300" /> Lái tàu (Pilot)
                    </div>
                    <p className="mt-1 text-xs text-slate-300">
                      Bạn lái tàu K-8 né thiên thạch & đạn địch; AI cộng sự tự động bắn trả.
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setRole('gunner')}
                    className={`rounded-xl border p-3 text-left transition ${
                      role === 'gunner'
                        ? 'border-amber-400 bg-amber-500/20 text-white'
                        : 'border-slate-700 bg-slate-900/70 text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    <div className="flex items-center gap-2 font-bold">
                      <Crosshair className="h-4 w-4 text-amber-300" /> Bắn đạn (Gunner)
                    </div>
                    <p className="mt-1 text-xs text-slate-300">
                      Bạn ngắm bắn tàu thù địch & thiên thạch; AI cộng sự tự động lái né.
                    </p>
                  </button>
                </div>
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between text-xs">
                  <span className="flex items-center gap-1.5 font-semibold text-slate-200">
                    <Users className="h-4 w-4 text-emerald-300" />
                    Chọn cộng sự AI (tối thiểu 2 AI)
                  </span>
                  <span className="font-mono text-emerald-300">
                    Đã chọn: {selectedBotIds.length}/4
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {availableBots.map((bot) => {
                    const picked = selectedBotIds.includes(bot.id);
                    return (
                      <button
                        key={bot.id}
                        type="button"
                        onClick={() => toggleBot(bot.id)}
                        className={`rounded-lg border px-2.5 py-2 text-left text-xs font-semibold transition ${
                          picked
                            ? 'border-emerald-400 bg-emerald-500/20 text-emerald-100'
                            : 'border-slate-700 bg-slate-900/70 text-slate-300 hover:border-slate-500'
                        }`}
                      >
                        <div className="truncate">{bot.name}</div>
                        <div className="text-[10px] font-normal text-slate-400">
                          {picked ? '✓ Cộng sự buồng lái' : 'Chọn hỗ trợ'}
                        </div>
                      </button>
                    );
                  })}
                </div>
                {availableBots.length < 2 && (
                  <p className="mt-2 text-xs text-rose-300">
                    Cần ít nhất 2 AI còn sống trên tàu để khởi động chế độ lái tàu.
                  </p>
                )}
              </div>

              {(hazards?.escortFleet?.length ?? 0) > 0 && (
                <div className="rounded-xl border border-sky-500/35 bg-sky-950/25 p-3">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-sky-200">
                      Hạm đội hộ tống đã thu giữ ({hazards!.escortFleet!.length}/3)
                    </span>
                    {onSetEscortFormation && (
                      <div className="flex items-center gap-1">
                        {ESCORT_FORMATIONS.map((f) => (
                          <button
                            key={f}
                            type="button"
                            onClick={() => onSetEscortFormation(f)}
                            className={`rounded border px-2 py-0.5 text-[10px] font-bold transition ${
                              (hazards?.escortFormation ?? 'defend') === f
                                ? 'border-sky-300 bg-sky-400 text-slate-950'
                                : 'border-slate-600 bg-slate-900/70 text-slate-300 hover:border-sky-400'
                            }`}
                          >
                            {ESCORT_FORMATION_META[f].label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
                    {hazards!.escortFleet!.map((es) => {
                      const lv = es.level ?? 1;
                      const cost = getEscortUpgradeCost(es);
                      return (
                        <div key={es.id} className="flex items-center justify-between gap-2 rounded-lg border border-slate-700/70 bg-slate-900/80 px-2.5 py-1.5 text-[11px]">
                          <div className="min-w-0">
                            <div className="truncate font-bold text-white">{es.isBoss ? `★ ${es.name}` : es.name}</div>
                            <div className="text-[10px] text-sky-300">Lv.{lv}/3 · Lực {es.power}</div>
                          </div>
                          {cost && onUpgradeEscort ? (
                            <button
                              type="button"
                              onClick={() => onUpgradeEscort(es.id)}
                              className="shrink-0 rounded bg-amber-500 px-2 py-1 text-[10px] font-extrabold text-slate-950 hover:bg-amber-400"
                              title={`Cần ${cost.credits}🪙 · ${cost.rawOre} Quặng · ${cost.crystals} TT`}
                            >
                              Nâng ({cost.credits}🪙)
                            </button>
                          ) : (
                            <span className="text-[10px] font-bold text-emerald-300">MAX</span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="flex shrink-0 items-center justify-between gap-2 border-t border-slate-700/60 bg-[#0d1624] px-4 py-3 sm:px-5">
              <span className="text-xs text-slate-400">
                {selectedBotIds.length < 2
                  ? 'Chọn tối thiểu 2 AI để xuất kích'
                  : `Sẵn sàng với ${selectedBotIds.length} cộng sự AI`}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={selectedBotIds.length < 2}
                  onClick={() => setStage('flying')}
                  className="shrink-0 rounded-xl bg-sky-400 px-5 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-sky-300 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  Bắt đầu xuất kích ({selectedBotIds.length} AI)
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col">
            {/* Compact top telemetry bar */}
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-[#050a14] px-3 py-1.5 font-mono text-[11px] sm:px-4">
              <div className="flex flex-wrap items-center gap-3">
                <span className="flex items-center gap-1 text-sky-300">
                  <Shield className="h-3.5 w-3.5" /> Khiên: {shieldHits}
                </span>
                <span className={`flex items-center gap-1 ${o2 < 45 ? 'text-rose-300' : 'text-emerald-300'}`}>
                  <Wind className="h-3.5 w-3.5" /> O₂: {o2}%
                </span>
                <span className={breachCount > 0 ? 'font-bold text-rose-400' : 'text-slate-400'}>
                  Vết nứt: {breachCount}
                </span>
                <span className="flex items-center gap-1 text-amber-300">
                  <Sparkles className="h-3.5 w-3.5" /> Hạ: {kills} tàu · {rocksCleared} đá
                </span>
                {(hazards?.escortFleet?.length ?? 0) > 0 && (
                  <span className="rounded border border-sky-400/50 bg-sky-500/20 px-1.5 py-0.5 text-sky-200">
                    Hộ tống: {hazards!.escortFleet!.length}/3
                  </span>
                )}
                {onSetEscortFormation && (
                  <span className="flex items-center gap-1">
                    {ESCORT_FORMATIONS.map((f) => (
                      <button
                        key={f}
                        type="button"
                        onClick={() => onSetEscortFormation(f)}
                        className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${
                          (hazards?.escortFormation ?? 'defend') === f
                            ? 'border-sky-300 bg-sky-400 text-slate-950'
                            : 'border-slate-700 bg-slate-900/80 text-slate-300 hover:border-sky-400'
                        }`}
                      >
                        {ESCORT_FORMATION_META[f].shortLabel}
                      </button>
                    ))}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2 text-slate-300">
                <span>
                  Quặng +{lootSummary.ore} · TT +{lootSummary.crystals} · Dầu +{lootSummary.oil} · Đạn +{lootSummary.ammo}
                  {partnerNames.length > 0 && ` · AI: ${partnerNames.join(', ')}`}
                </span>
              </div>
            </div>

            <div className="relative flex min-h-0 flex-1 items-center justify-center bg-[#040812]">
              <canvas
                ref={canvasRef}
                width={ARENA_W}
                height={ARENA_H}
                className="block h-auto max-h-full max-w-full w-full cursor-crosshair touch-none"
                onMouseMove={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  mouseRef.current.x = ((e.clientX - rect.left) / rect.width) * ARENA_W;
                  mouseRef.current.y = ((e.clientY - rect.top) / rect.height) * ARENA_H;
                }}
                onMouseDown={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  mouseRef.current.x = ((e.clientX - rect.left) / rect.width) * ARENA_W;
                  mouseRef.current.y = ((e.clientY - rect.top) / rect.height) * ARENA_H;
                  mouseRef.current.down = true;
                }}
                onMouseUp={() => { mouseRef.current.down = false; }}
                onMouseLeave={() => { mouseRef.current.down = false; }}
                onTouchStart={(e) => {
                  const t = e.touches[0];
                  if (!t) return;
                  const rect = e.currentTarget.getBoundingClientRect();
                  mouseRef.current.x = ((t.clientX - rect.left) / rect.width) * ARENA_W;
                  mouseRef.current.y = ((t.clientY - rect.top) / rect.height) * ARENA_H;
                  mouseRef.current.down = true;
                }}
                onTouchMove={(e) => {
                  const t = e.touches[0];
                  if (!t) return;
                  const rect = e.currentTarget.getBoundingClientRect();
                  mouseRef.current.x = ((t.clientX - rect.left) / rect.width) * ARENA_W;
                  mouseRef.current.y = ((t.clientY - rect.top) / rect.height) * ARENA_H;
                }}
                onTouchEnd={() => { mouseRef.current.down = false; }}
              />
              {recentNotice && (
                <div className="pointer-events-none absolute top-2 left-1/2 max-w-[92%] -translate-x-1/2 rounded-lg border border-sky-400/60 bg-slate-950/90 px-2.5 py-1 text-center text-[11px] font-semibold text-sky-100 sm:top-3 sm:px-3 sm:py-1.5 sm:text-xs">
                  {recentNotice}
                </div>
              )}
            </div>

            {((dockTarget && onDockEnemyShip) || breachCount > 0) && (
              <div
                className="flex shrink-0 flex-wrap items-center justify-center gap-2 border-t border-slate-800 bg-[#050a14] px-3 py-2"
                style={{ paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))' }}
              >
                {dockTarget && onDockEnemyShip && (
                  <button
                    type="button"
                    data-testid="dock-enemy-ship-btn"
                    onClick={() => onDockEnemyShip(dockTarget.label, dockTarget.maxHullHp)}
                    className={`w-full max-w-full rounded-xl border-2 px-4 py-2.5 text-xs font-extrabold shadow-lg transition active:scale-95 sm:w-auto sm:px-5 sm:text-sm ${
                      dockTarget.dist <= 165
                        ? 'animate-pulse border-emerald-200 bg-emerald-500 text-slate-950 shadow-[0_0_24px_rgba(16,185,129,0.55)] hover:bg-emerald-400'
                        : 'border-amber-200 bg-amber-400 text-slate-950 hover:bg-amber-300'
                    }`}
                  >
                    {dockTarget.dist <= 165
                      ? `⚓ ĐỔ BỘ VÀO ${dockTarget.label.toUpperCase()} [E]`
                      : `⚓ ĐỔ BỘ ${dockTarget.label.toUpperCase()} (${Math.round(dockTarget.dist)}m)`}
                  </button>
                )}
                {breachCount > 0 && (
                  <div className="pointer-events-none rounded-lg border border-rose-400/80 bg-rose-950/92 px-3 py-1.5 text-center text-[11px] font-bold text-rose-100 sm:text-xs">
                    ⚠ Có {breachCount} vết nứt vỏ tàu đang xì O₂! Hãy rời ghế lái để hàn ngay!
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
