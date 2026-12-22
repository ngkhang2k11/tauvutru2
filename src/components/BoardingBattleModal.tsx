import { useEffect, useMemo, useRef, useState } from 'react';
import { Crosshair, Shield, Swords, Trophy, X } from 'lucide-react';
import { ARMORY_WEAPON_RACK } from '../shared/features';
import { SUIT_COLORS, type InventoryItem, type PlayerState, type ShipResources } from '../shared/types';

export interface BoardingBattleOutcome {
  outcome: 'victory' | 'defeat';
  enemiesDefeated: number;
  alliesSurvived: number;
  loot: Partial<ShipResources>;
}

interface BoardingBattleModalProps {
  open: boolean;
  players: PlayerState[];
  selfId: string;
  inventory: InventoryItem[];
  onTakeWeapon?: (itemType: 'laser_rifle' | 'plasma_sprayer' | 'nano_shield') => void;
  onFinish: (result: BoardingBattleOutcome) => void;
  onClose: () => void;
}

interface Combatant {
  id: string;
  name: string;
  team: 'ally' | 'enemy';
  isPlayer: boolean;
  isBoss?: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  color: string;
  nameColor: string;
  facing: number;
  fireCd: number;
  laneY: number;
  alive: boolean;
}

interface Projectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  team: 'ally' | 'enemy';
  dmg: number;
  color: string;
  life: number;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
}

const ARENA_W = 960;
const ARENA_H = 520;

const K8_RECT = { x: 34, y: 46, w: 342, h: 428 };
const ENEMY_RECT = { x: 584, y: 46, w: 342, h: 428 };
const BRIDGE_TOP = { x: 368, y: 132, w: 224, h: 66 };
const BRIDGE_BOT = { x: 368, y: 322, w: 224, h: 66 };
const ARMORY_BOX = { x: 52, y: 194, w: 102, h: 132 };

const ENEMY_NAMES = [
  'Lính Xâm Nhập 1',
  'Xạ Thủ Địch 2',
  'Đặc Nhiệm Đỏ 3',
  'Lính Đột Kích 4',
  'Hộ Vệ Chiến Hạm',
  'Pháo Thủ Địch',
  'Chiến Binh Hầm Tàu',
  'Vệ Binh Đỏ',
];

function isWalkable(x: number, y: number): boolean {
  const pad = 12;
  const inRect = (r: { x: number; y: number; w: number; h: number }) =>
    x >= r.x + pad && x <= r.x + r.w - pad && y >= r.y + pad && y <= r.y + r.h - pad;
  if (inRect(K8_RECT) || inRect(ENEMY_RECT)) return true;
  if (
    x >= BRIDGE_TOP.x - 4 &&
    x <= BRIDGE_TOP.x + BRIDGE_TOP.w + 4 &&
    y >= BRIDGE_TOP.y + 8 &&
    y <= BRIDGE_TOP.y + BRIDGE_TOP.h - 8
  ) {
    return true;
  }
  if (
    x >= BRIDGE_BOT.x - 4 &&
    x <= BRIDGE_BOT.x + BRIDGE_BOT.w + 4 &&
    y >= BRIDGE_BOT.y + 8 &&
    y <= BRIDGE_BOT.y + BRIDGE_BOT.h - 8
  ) {
    return true;
  }
  return false;
}

function resolveColorHex(colorId: string | undefined, fallback: string): string {
  const c = SUIT_COLORS.find((s) => s.id === colorId);
  return c?.primary ?? fallback;
}

export function BoardingBattleModal({
  open,
  players,
  selfId,
  inventory,
  onTakeWeapon,
  onFinish,
  onClose,
}: BoardingBattleModalProps) {
  const hasLaser = inventory.some((i) => i.type === 'laser_rifle' && i.durability > 0);
  const hasSprayer = inventory.some((i) => i.type === 'plasma_sprayer' && i.durability > 0);
  const hasShield = inventory.some((i) => i.type === 'nano_shield' && i.durability > 0);

  const [activeWeapon, setActiveWeapon] = useState<'laser_rifle' | 'plasma_sprayer' | 'standard'>('standard');
  const [shieldOn, setShieldOn] = useState(false);
  const [alliesAlive, setAlliesAlive] = useState(0);
  const [enemiesAlive, setEnemiesAlive] = useState(0);
  const [playerHp, setPlayerHp] = useState(140);
  const [kills, setKills] = useState(0);
  const [nearArmory, setNearArmory] = useState(false);
  const [result, setResult] = useState<BoardingBattleOutcome | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const keysRef = useRef(new Set<string>());
  const mouseRef = useRef<{ x: number; y: number; down: boolean; moved: boolean }>({
    x: 720,
    y: ARENA_H / 2,
    down: false,
    moved: false,
  });
  const weaponRef = useRef(activeWeapon);
  weaponRef.current = activeWeapon;
  const shieldRef = useRef(shieldOn);
  shieldRef.current = shieldOn;
  const finishedRef = useRef(false);
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  const roster = useMemo(() => {
    const self = players.find((p) => p.id === selfId);
    const mates = players.filter((p) => p.id !== selfId && !p.isDead).slice(0, 8);
    return { self, mates };
  }, [players, selfId]);

  // Sync equipped gear when opening or taking weapons
  useEffect(() => {
    if (!open) return;
    if (hasLaser) setActiveWeapon('laser_rifle');
    else if (hasSprayer) setActiveWeapon('plasma_sprayer');
    else setActiveWeapon('standard');
    setShieldOn(hasShield);
  }, [open, hasLaser, hasSprayer, hasShield]);

  const handleEquipFromRack = (itemType: 'laser_rifle' | 'plasma_sprayer' | 'nano_shield') => {
    if (itemType === 'nano_shield') setShieldOn(true);
    else setActiveWeapon(itemType);
    onTakeWeapon?.(itemType);
  };

  useEffect(() => {
    if (!open) return;
    finishedRef.current = false;
    setResult(null);
    setKills(0);

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const units: Combatant[] = [];
    const projectiles: Projectile[] = [];
    const sparks: Spark[] = [];

    // Player starts near K-8 center-left (right next to the Armory rack)
    const selfColor = resolveColorHex(roster.self?.colorId, '#38bdf8');
    units.push({
      id: selfId,
      name: `${roster.self?.name ?? 'Bạn'} (BẠN)`,
      team: 'ally',
      isPlayer: true,
      x: 215,
      y: ARENA_H / 2,
      vx: 0,
      vy: 0,
      hp: 140,
      maxHp: 140,
      color: selfColor,
      nameColor: '#38bdf8',
      facing: 0,
      fireCd: 0,
      laneY: ARENA_H / 2,
      alive: true,
    });

    // Up to 8 allied crewmembers storm across both boarding bridges (BLUE/GREEN names)
    const allySlots = roster.mates.length > 0 ? roster.mates : [
      { id: 'a1', name: 'An', colorId: 'sky' },
      { id: 'a2', name: 'Bình', colorId: 'jade' },
      { id: 'a3', name: 'Chi', colorId: 'cyan' },
      { id: 'a4', name: 'Dũng', colorId: 'emerald' },
      { id: 'a5', name: 'Hà', colorId: 'teal' },
      { id: 'a6', name: 'Khang', colorId: 'mint' },
      { id: 'a7', name: 'Linh', colorId: 'aqua' },
      { id: 'a8', name: 'Minh', colorId: 'sky' },
    ];
    allySlots.slice(0, 8).forEach((mate, idx) => {
      const topLane = idx % 2 === 0;
      const laneY = topLane ? BRIDGE_TOP.y + BRIDGE_TOP.h / 2 : BRIDGE_BOT.y + BRIDGE_BOT.h / 2;
      units.push({
        id: mate.id,
        name: mate.name,
        team: 'ally',
        isPlayer: false,
        x: 185 + (idx % 3) * 52,
        y: (topLane ? 115 : 305) + Math.floor(idx / 2) * 28,
        vx: 0,
        vy: 0,
        hp: 95,
        maxHp: 95,
        color: resolveColorHex(mate.colorId, '#34d399'),
        nameColor: idx % 2 === 0 ? '#38bdf8' : '#34d399',
        facing: 0,
        fireCd: 0.35 + Math.random() * 0.5,
        laneY,
        alive: true,
      });
    });

    // 8 enemy soldiers + 1 Enemy Captain (RED names)
    ENEMY_NAMES.forEach((name, idx) => {
      const topLane = idx % 2 === 0;
      const laneY = topLane ? BRIDGE_TOP.y + BRIDGE_TOP.h / 2 : BRIDGE_BOT.y + BRIDGE_BOT.h / 2;
      units.push({
        id: `enemy_${idx}`,
        name,
        team: 'enemy',
        isPlayer: false,
        x: 645 + (idx % 3) * 78,
        y: (topLane ? 105 : 295) + Math.floor(idx / 2) * 32,
        vx: 0,
        vy: 0,
        hp: 80,
        maxHp: 80,
        color: '#e11d48',
        nameColor: '#fb7185',
        facing: Math.PI,
        fireCd: 0.5 + Math.random() * 0.7,
        laneY,
        alive: true,
      });
    });
    units.push({
      id: 'enemy_captain',
      name: 'Thuyền Trưởng Địch',
      team: 'enemy',
      isPlayer: false,
      isBoss: true,
      x: 840,
      y: ARENA_H / 2,
      vx: 0,
      vy: 0,
      hp: 210,
      maxHp: 210,
      color: '#9f1239',
      nameColor: '#ff4d6d',
      facing: Math.PI,
      fireCd: 0.8,
      laneY: ARENA_H / 2,
      alive: true,
    });

    const initialEnemies = units.filter((u) => u.team === 'enemy').length;
    setAlliesAlive(units.filter((u) => u.team === 'ally').length);
    setEnemiesAlive(initialEnemies);
    setPlayerHp(140);

    const spawnSparks = (x: number, y: number, color: string, count: number) => {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const s = 40 + Math.random() * 140;
        sparks.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.25 + Math.random() * 0.25, maxLife: 0.5, color });
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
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

    const stars = Array.from({ length: 70 }).map(() => ({
      x: Math.random() * ARENA_W,
      y: Math.random() * ARENA_H,
      s: Math.random() < 0.7 ? 1.5 : 2.3,
      a: 0.35 + Math.random() * 0.5,
    }));

    let raf = 0;
    let lastTs = performance.now();
    let syncCd = 0;

    const step = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.008, (now - lastTs) / 1000));
      lastTs = now;

      if (!finishedRef.current) {
        const player = units[0];
        // Player movement
        if (player.alive) {
          let mx = 0;
          let my = 0;
          const ks = keysRef.current;
          if (ks.has('a') || ks.has('arrowleft')) mx -= 1;
          if (ks.has('d') || ks.has('arrowright')) mx += 1;
          if (ks.has('w') || ks.has('arrowup')) my -= 1;
          if (ks.has('s') || ks.has('arrowdown')) my += 1;
          const len = Math.hypot(mx, my);
          const spd = 195;
          if (len > 0) {
            const nx = player.x + (mx / len) * spd * dt;
            const ny = player.y + (my / len) * spd * dt;
            if (isWalkable(nx, player.y)) player.x = nx;
            if (isWalkable(player.x, ny)) player.y = ny;
          }
          const inArmory =
            player.x >= ARMORY_BOX.x - 10 &&
            player.x <= ARMORY_BOX.x + ARMORY_BOX.w + 18 &&
            player.y >= ARMORY_BOX.y - 10 &&
            player.y <= ARMORY_BOX.y + ARMORY_BOX.h + 10;
          setNearArmory(inArmory);

          // Aim & Fire
          let aimAng = Math.atan2(mouseRef.current.y - player.y, mouseRef.current.x - player.x);
          if (!mouseRef.current.moved) {
            let best: Combatant | null = null;
            let bd = Infinity;
            for (const u of units) {
              if (u.alive && u.team === 'enemy') {
                const d = Math.hypot(u.x - player.x, u.y - player.y);
                if (d < bd) { bd = d; best = u; }
              }
            }
            if (best) aimAng = Math.atan2(best.y - player.y, best.x - player.x);
          }
          player.facing = aimAng;
          player.fireCd = Math.max(0, player.fireCd - dt);

          if ((mouseRef.current.down || ks.has(' ')) && player.fireCd <= 0) {
            const wpn = weaponRef.current;
            if (wpn === 'laser_rifle') {
              projectiles.push({
                x: player.x + Math.cos(aimAng) * 16,
                y: player.y + Math.sin(aimAng) * 16,
                vx: Math.cos(aimAng) * 610,
                vy: Math.sin(aimAng) * 610,
                team: 'ally',
                dmg: 28,
                color: '#38bdf8',
                life: 1.25,
              });
              player.fireCd = 0.24;
            } else if (wpn === 'plasma_sprayer') {
              for (const spread of [-0.09, 0, 0.09]) {
                const a = aimAng + spread;
                projectiles.push({
                  x: player.x + Math.cos(a) * 15,
                  y: player.y + Math.sin(a) * 15,
                  vx: Math.cos(a) * 510,
                  vy: Math.sin(a) * 510,
                  team: 'ally',
                  dmg: 14,
                  color: '#a3e635',
                  life: 0.72,
                });
              }
              player.fireCd = 0.19;
            } else {
              projectiles.push({
                x: player.x + Math.cos(aimAng) * 15,
                y: player.y + Math.sin(aimAng) * 15,
                vx: Math.cos(aimAng) * 520,
                vy: Math.sin(aimAng) * 520,
                team: 'ally',
                dmg: 18,
                color: '#7dd3fc',
                life: 1.0,
              });
              player.fireCd = 0.28;
            }
          }
        }

        // AI Movement & Combat for allies and enemies
        for (const u of units) {
          if (!u.alive || u.isPlayer) continue;
          let target: Combatant | null = null;
          let bestD = Infinity;
          for (const other of units) {
            if (!other.alive || other.team === u.team) continue;
            const d = Math.hypot(other.x - u.x, other.y - u.y);
            if (d < bestD) { bestD = d; target = other; }
          }
          if (!target) continue;

          // Cross bridges smartly so allies storm onto enemy ship & enemies defend/push
          let goalX = target.x;
          let goalY = target.y;
          const onLeft = u.x < 370;
          const onRight = u.x > 590;
          const targetLeft = target.x < 370;
          const targetRight = target.x > 590;

          if ((onLeft && targetRight) || (onRight && targetLeft)) {
            goalX = onLeft ? 480 : 480;
            goalY = u.laneY;
          } else if (u.team === 'ally' && onLeft && bestD > 260) {
            goalX = 480;
            goalY = u.laneY;
          }

          const dx = goalX - u.x;
          const dy = goalY - u.y;
          const distGoal = Math.hypot(dx, dy);
          const desiredRange = u.isBoss ? 190 : u.team === 'ally' ? 145 : 175;
          const spd = u.isBoss ? 68 : u.team === 'ally' ? 96 : 82;
          if (bestD > desiredRange || ((onLeft && targetRight) || (onRight && targetLeft))) {
            const nx = u.x + (dx / Math.max(1, distGoal)) * spd * dt;
            const ny = u.y + (dy / Math.max(1, distGoal)) * spd * dt;
            if (isWalkable(nx, u.y)) u.x = nx;
            if (isWalkable(u.x, ny)) u.y = ny;
          } else {
            // Subtle strafing
            const sdir = (Math.sin(now * 0.002 + u.laneY) >= 0 ? 1 : -1) * 30 * dt;
            if (isWalkable(u.x, u.y + sdir)) u.y += sdir;
          }

          u.facing = Math.atan2(target.y - u.y, target.x - u.x);
          u.fireCd -= dt;
          if (u.fireCd <= 0 && bestD < 430) {
            const jitter = (Math.random() - 0.5) * 0.14;
            const a = u.facing + jitter;
            projectiles.push({
              x: u.x + Math.cos(a) * 14,
              y: u.y + Math.sin(a) * 14,
              vx: Math.cos(a) * (u.team === 'ally' ? 420 : 350),
              vy: Math.sin(a) * (u.team === 'ally' ? 420 : 350),
              team: u.team,
              dmg: u.isBoss ? 13 : u.team === 'ally' ? 11 : 8,
              color: u.team === 'ally' ? '#34d399' : '#fb7185',
              life: 1.25,
            });
            u.fireCd = u.isBoss ? 0.58 : u.team === 'ally' ? 0.72 + Math.random() * 0.35 : 0.92 + Math.random() * 0.45;
          }
        }

        // Light unit separation so crews spread nicely across the bridges
        for (let i = 0; i < units.length; i++) {
          const a = units[i];
          if (!a.alive) continue;
          for (let j = i + 1; j < units.length; j++) {
            const b = units[j];
            if (!b.alive) continue;
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const d = Math.hypot(dx, dy);
            if (d > 0.1 && d < 24) {
              const push = (24 - d) * 0.15;
              const px = (dx / d) * push;
              const py = (dy / d) * push;
              if (!a.isPlayer && isWalkable(a.x - px, a.y - py)) { a.x -= px; a.y -= py; }
              if (!b.isPlayer && isWalkable(b.x + px, b.y + py)) { b.x += px; b.y += py; }
            }
          }
        }

        // Projectiles
        for (let i = projectiles.length - 1; i >= 0; i--) {
          const p = projectiles[i];
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.life -= dt;
          if (p.life <= 0 || p.x < 0 || p.x > ARENA_W || p.y < 0 || p.y > ARENA_H) {
            projectiles.splice(i, 1);
            continue;
          }
          let hit = false;
          for (const u of units) {
            if (!u.alive || u.team === p.team) continue;
            const r = u.isBoss ? 17 : 12;
            if (Math.hypot(u.x - p.x, u.y - p.y) < r) {
              const dmg = u.isPlayer && shieldRef.current ? Math.ceil(p.dmg * 0.4) : p.dmg;
              u.hp -= dmg;
              hit = true;
              spawnSparks(p.x, p.y, p.color, 5);
              if (u.hp <= 0) {
                u.hp = 0;
                u.alive = false;
                spawnSparks(u.x, u.y, u.team === 'enemy' ? '#fb7185' : '#38bdf8', 16);
              }
              break;
            }
          }
          if (hit) projectiles.splice(i, 1);
        }

        // Update sparks
        for (let i = sparks.length - 1; i >= 0; i--) {
          const s = sparks[i];
          s.x += s.vx * dt;
          s.y += s.vy * dt;
          s.life -= dt;
          if (s.life <= 0) sparks.splice(i, 1);
        }

        syncCd -= dt;
        const aLeft = units.filter((u) => u.alive && u.team === 'ally').length;
        const eLeft = units.filter((u) => u.alive && u.team === 'enemy').length;
        const defeated = initialEnemies - eLeft;
        if (syncCd <= 0) {
          syncCd = 0.1;
          setAlliesAlive(aLeft);
          setEnemiesAlive(eLeft);
          setKills(defeated);
          setPlayerHp(Math.max(0, Math.round(units[0].hp)));
        }

        if (eLeft === 0 || aLeft === 0) {
          finishedRef.current = true;
          const outcome: 'victory' | 'defeat' = eLeft === 0 ? 'victory' : 'defeat';
          const payload: BoardingBattleOutcome = {
            outcome,
            enemiesDefeated: defeated,
            alliesSurvived: aLeft,
            loot: outcome === 'victory'
              ? { rawOre: 4, crystals: 2, engineOil: 2, supplyCrates: 2, spareParts: 3 }
              : {},
          };
          setAlliesAlive(aLeft);
          setEnemiesAlive(eLeft);
          setKills(defeated);
          setPlayerHp(Math.max(0, Math.round(units[0].hp)));
          setResult(payload);
          onFinishRef.current(payload);
        }
      }

      // --- DRAW DUAL-SHIP BOARDING ARENA ---
      ctx.fillStyle = '#040812';
      ctx.fillRect(0, 0, ARENA_W, ARENA_H);
      for (const st of stars) {
        ctx.fillStyle = `rgba(226, 232, 240, ${st.a})`;
        ctx.fillRect(st.x, st.y, st.s, st.s);
      }

      // Left ship: TÀU K-8
      ctx.fillStyle = '#112036';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 3;
      ctx.fillRect(K8_RECT.x, K8_RECT.y, K8_RECT.w, K8_RECT.h);
      ctx.strokeRect(K8_RECT.x, K8_RECT.y, K8_RECT.w, K8_RECT.h);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.12)';
      ctx.lineWidth = 1;
      for (let gx = K8_RECT.x + 40; gx < K8_RECT.x + K8_RECT.w; gx += 40) {
        ctx.beginPath(); ctx.moveTo(gx, K8_RECT.y); ctx.lineTo(gx, K8_RECT.y + K8_RECT.h); ctx.stroke();
      }
      ctx.fillStyle = 'rgba(56, 189, 248, 0.9)';
      ctx.font = 'bold 14px "Chakra Petch", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('TÀU K-8 (PHE MÌNH)', K8_RECT.x + K8_RECT.w / 2, K8_RECT.y - 12);

      // On-ship PHÒNG VŨ KHÍ rack inside K-8
      ctx.fillStyle = 'rgba(14, 165, 233, 0.18)';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.fillRect(ARMORY_BOX.x, ARMORY_BOX.y, ARMORY_BOX.w, ARMORY_BOX.h);
      ctx.strokeRect(ARMORY_BOX.x, ARMORY_BOX.y, ARMORY_BOX.w, ARMORY_BOX.h);
      ctx.fillStyle = '#7dd3fc';
      ctx.font = 'bold 11px "Chakra Petch", sans-serif';
      ctx.fillText('PHÒNG VŨ KHÍ', ARMORY_BOX.x + ARMORY_BOX.w / 2, ARMORY_BOX.y + 18);
      ctx.font = '10px "Be Vietnam Pro", sans-serif';
      ctx.fillStyle = '#e0f2fe';
      ctx.fillText('⚔ Plasma · Xịt', ARMORY_BOX.x + ARMORY_BOX.w / 2, ARMORY_BOX.y + 48);
      ctx.fillText('🛡 Giáp Nano', ARMORY_BOX.x + ARMORY_BOX.w / 2, ARMORY_BOX.y + 70);
      ctx.fillStyle = '#bae6fd';
      ctx.fillText('Bấm nút phía dưới', ARMORY_BOX.x + ARMORY_BOX.w / 2, ARMORY_BOX.y + 106);

      // Docking Bridges
      for (const br of [BRIDGE_TOP, BRIDGE_BOT]) {
        ctx.fillStyle = '#1e293b';
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 2.5;
        ctx.fillRect(br.x, br.y, br.w, br.h);
        ctx.strokeRect(br.x, br.y, br.w, br.h);
        ctx.fillStyle = 'rgba(251, 191, 36, 0.25)';
        for (let sx = br.x + 20; sx < br.x + br.w; sx += 36) {
          ctx.fillRect(sx, br.y + 4, 16, 4);
          ctx.fillRect(sx, br.y + br.h - 8, 16, 4);
        }
      }
      ctx.fillStyle = '#fbbf24';
      ctx.font = 'bold 11px "JetBrains Mono", monospace';
      ctx.fillText('CẦU ĐỔ BỘ 1', BRIDGE_TOP.x + BRIDGE_TOP.w / 2, BRIDGE_TOP.y - 6);
      ctx.fillText('CẦU ĐỔ BỘ 2', BRIDGE_BOT.x + BRIDGE_BOT.w / 2, BRIDGE_BOT.y + BRIDGE_BOT.h + 15);

      // Right ship: CHIẾN HẠM ĐỊCH
      ctx.fillStyle = '#2d121d';
      ctx.strokeStyle = '#fb7185';
      ctx.lineWidth = 3;
      ctx.fillRect(ENEMY_RECT.x, ENEMY_RECT.y, ENEMY_RECT.w, ENEMY_RECT.h);
      ctx.strokeRect(ENEMY_RECT.x, ENEMY_RECT.y, ENEMY_RECT.w, ENEMY_RECT.h);
      ctx.strokeStyle = 'rgba(251, 113, 133, 0.14)';
      ctx.lineWidth = 1;
      for (let gx = ENEMY_RECT.x + 40; gx < ENEMY_RECT.x + ENEMY_RECT.w; gx += 40) {
        ctx.beginPath(); ctx.moveTo(gx, ENEMY_RECT.y); ctx.lineTo(gx, ENEMY_RECT.y + ENEMY_RECT.h); ctx.stroke();
      }
      ctx.fillStyle = 'rgba(251, 113, 133, 0.95)';
      ctx.font = 'bold 14px "Chakra Petch", sans-serif';
      ctx.fillText('CHIẾN HẠM ĐỊCH (PHE ĐỎ)', ENEMY_RECT.x + ENEMY_RECT.w / 2, ENEMY_RECT.y - 12);

      // Units
      for (const u of units) {
        if (!u.alive) continue;
        const rad = u.isBoss ? 15 : 10;
        if (u.isPlayer && shieldRef.current) {
          ctx.strokeStyle = 'rgba(34, 211, 238, 0.85)';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(u.x, u.y, rad + 6, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.fillStyle = u.color;
        ctx.strokeStyle = u.team === 'ally' ? '#e0f2fe' : '#fecdd3';
        ctx.lineWidth = u.isPlayer ? 2.5 : 1.5;
        ctx.beginPath();
        ctx.arc(u.x, u.y, rad, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Gun barrel
        ctx.strokeStyle = u.team === 'ally' ? '#bae6fd' : '#fda4af';
        ctx.lineWidth = u.isBoss ? 4 : 2.5;
        ctx.beginPath();
        ctx.moveTo(u.x, u.y);
        ctx.lineTo(u.x + Math.cos(u.facing) * (rad + 7), u.y + Math.sin(u.facing) * (rad + 7));
        ctx.stroke();

        // HP bar
        const bw = u.isBoss ? 38 : 26;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
        ctx.fillRect(u.x - bw / 2, u.y - rad - 10, bw, 4);
        ctx.fillStyle = u.team === 'ally' ? '#34d399' : '#fb7185';
        ctx.fillRect(u.x - bw / 2 + 1, u.y - rad - 9, (bw - 2) * Math.max(0, u.hp / u.maxHp), 2);

        // Name tag (BLUE/GREEN for allies, RED for enemies)
        ctx.font = u.isPlayer || u.isBoss ? 'bold 11px "Be Vietnam Pro", sans-serif' : '600 10px "Be Vietnam Pro", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = u.nameColor;
        ctx.fillText(u.name, u.x, u.y - rad - 14);
      }

      // Projectiles
      for (const p of projectiles) {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }

      // Sparks
      for (const s of sparks) {
        ctx.globalAlpha = Math.max(0, s.life / s.maxLife);
        ctx.fillStyle = s.color;
        ctx.fillRect(s.x - 2, s.y - 2, 4, 4);
      }
      ctx.globalAlpha = 1;

      raf = requestAnimationFrame(step);
    };

    raf = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('keyup', onKeyUp, true);
    };
  }, [open, roster, selfId]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 p-2 backdrop-blur-sm sm:p-4">
      <div className="hud-surface flex max-h-[calc(100dvh-1rem)] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-rose-400/35 sm:max-h-[calc(100dvh-2rem)]">
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-700/60 bg-[#0d1424] px-4 py-2.5">
          <div className="flex items-center gap-2.5">
            <Swords className="h-5 w-5 text-rose-400" />
            <div>
              <h2 className="font-display text-base font-bold tracking-wide text-white sm:text-lg">
                ĐỔ BỘ GIÁP LÁ CÀ · TÀU K-8 VS CHIẾN HẠM ĐỊCH
              </h2>
              <p className="text-[11px] text-slate-300">
                Phe mình <span className="font-semibold text-sky-300">tên xanh</span> · Phe địch{' '}
                <span className="font-semibold text-rose-400">tên đỏ</span> · WASD/Mũi tên di chuyển · Chuột/Space bắn
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:border-sky-400 hover:text-white"
          >
            <X className="h-4 w-4" />
            <span>Rút về tàu</span>
          </button>
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-[#050a14] px-4 py-1.5 font-mono text-[11px]">
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-bold text-sky-300">PHE MÌNH: {alliesAlive}</span>
            <span className="font-bold text-rose-400">PHE ĐỊCH: {enemiesAlive}</span>
            <span className="text-emerald-300">HP của bạn: {playerHp}/140</span>
            <span className="text-amber-300">Đã hạ: {kills}</span>
          </div>
          <div className="flex items-center gap-2">
            {shieldOn && (
              <span className="flex items-center gap-1 rounded border border-cyan-400/50 bg-cyan-500/20 px-2 py-0.5 text-cyan-200">
                <Shield className="h-3 w-3" /> Giáp Nano Bật
              </span>
            )}
            <span className="flex items-center gap-1 text-slate-300">
              <Crosshair className="h-3.5 w-3.5 text-sky-300" />
              Vũ khí: {activeWeapon === 'laser_rifle' ? 'Súng Plasma' : activeWeapon === 'plasma_sprayer' ? 'Súng Xịt Liên Thanh' : 'Súng tiêu chuẩn'}
            </span>
          </div>
        </div>

        <div className="relative flex min-h-0 flex-1 items-center justify-center bg-[#040812]">
          <canvas
            ref={canvasRef}
            width={ARENA_W}
            height={ARENA_H}
            className="block h-auto max-h-[64vh] w-full max-w-full cursor-crosshair touch-none"
            onMouseMove={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              mouseRef.current.x = ((e.clientX - rect.left) / rect.width) * ARENA_W;
              mouseRef.current.y = ((e.clientY - rect.top) / rect.height) * ARENA_H;
              mouseRef.current.moved = true;
            }}
            onMouseDown={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              mouseRef.current.x = ((e.clientX - rect.left) / rect.width) * ARENA_W;
              mouseRef.current.y = ((e.clientY - rect.top) / rect.height) * ARENA_H;
              mouseRef.current.moved = true;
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
              mouseRef.current.moved = true;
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

          {result && (
            <div className="absolute inset-0 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs">
              <div className="w-full max-w-md rounded-2xl border border-white/15 bg-[#0c1424] p-5 text-center shadow-2xl">
                <Trophy
                  className={`mx-auto h-10 w-10 ${
                    result.outcome === 'victory' ? 'text-amber-300' : 'text-rose-400'
                  }`}
                />
                <h3 className="mt-2 font-display text-2xl font-bold text-white">
                  {result.outcome === 'victory' ? 'CHIẾN THẮNG GIÁP LÁ CÀ!' : 'ĐOÀN ĐỔ BỘ RÚT LUI'}
                </h3>
                <p className="mt-1.5 text-sm text-slate-300">
                  Đã hạ <strong className="text-amber-300">{result.enemiesDefeated}</strong> lính địch ·{' '}
                  <strong className="text-sky-300">{result.alliesSurvived}</strong> đồng đội sống sót.
                </p>
                {result.outcome === 'victory' ? (
                  <p className="mt-2 rounded-lg border border-emerald-400/35 bg-emerald-500/15 px-3 py-2 text-xs text-emerald-200">
                    Chiến lợi phẩm: +4 Quặng · +2 Tinh thể · +2 Dầu · +2 Tiếp tế · +3 Linh kiện · +8 Đạn
                  </p>
                ) : (
                  <p className="mt-2 rounded-lg border border-rose-400/35 bg-rose-500/15 px-3 py-2 text-xs text-rose-200">
                    Tàu K-8 bị nứt 2 khoang khi rút lui — hãy nhanh chóng vá vỏ tàu!
                  </p>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="mt-4 w-full rounded-xl bg-sky-400 py-2.5 text-sm font-bold text-slate-950 hover:bg-sky-300"
                >
                  Quay lại Tàu K-8
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-slate-700/60 bg-[#0d1624] px-4 py-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-[11px] font-semibold text-sky-200">
              {nearArmory ? '✓ Đang cạnh Phòng Vũ khí:' : 'Lấy nhanh ở Phòng Vũ khí:'}
            </span>
            {ARMORY_WEAPON_RACK.map((w) => {
              const selected =
                (w.type === 'nano_shield' && shieldOn) ||
                (w.type !== 'nano_shield' && activeWeapon === w.type);
              return (
                <button
                  key={w.type}
                  type="button"
                  onClick={() => handleEquipFromRack(w.type)}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                    selected
                      ? 'border-sky-300 bg-sky-500/25 text-white'
                      : 'border-slate-600 bg-slate-800/80 text-slate-200 hover:border-sky-400'
                  }`}
                >
                  {selected ? '✓ ' : '+ '}{w.name}
                </button>
              );
            })}
          </div>
          <span className="text-[11px] text-slate-400">
            Nhấn giữ chuột hoặc Space để bắn liên tục
          </span>
        </div>
      </div>
    </div>
  );
}
