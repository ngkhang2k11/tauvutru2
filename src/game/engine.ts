import { getNearestAvailableMission, ROOM_MISSIONS } from '../shared/missions';
import { getLocationLabel, getRoomAtPoint, moveWithCollision } from '../shared/physics';
import { getNearestRepairableTask, REPAIR_STATION_MAP } from '../shared/repairs';
import { ROOMS, SPAWN_POINTS } from '../shared/shipLayout';
import {
  findNearestKillTarget,
  findNearestReportableBody,
  getClosedRoomSet,
} from '../shared/socialDeduction';
import { VENTS, findNearestVent, getConnectedVents } from '../shared/vents';
import { getSleepSpeedMultiplier } from '../shared/dayNight';
import { getPlayerSpeedMultiplier } from '../shared/enhancements';
import { HULL_BREACH_WELD_RANGE, getBladderSpeedMultiplier } from '../shared/shipHazards';
import { ITEM_CATALOG, getBestAntiZombieWeapon } from '../shared/inventory';
import { canPlayerUseVent, getMoraleSpeedMultiplier } from '../shared/voyageSystems';
import { getPersonalSpeedMul } from '../shared/features';
import { INITIAL_CREDITS, getJobSpeedMul } from '../shared/jobs';
import { CARRY_RANGE, TREAT_RANGE, getCarrySpeedMultiplier } from '../shared/rescue';
import {
  PLAYER_SPEED,
  SHIP_SCALE,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  type CrewJobId,
  type DeadBody,
  type EmoteId,
  type GamePhase,
  type InventoryItem,
  type PlayerRole,
  type PlayerState,
  type RepairRoundState,
  type RoomId,
  type ShipHazardState,
  type SocialState,
  type SubRole,
} from '../shared/types';
import { ShipRenderer } from './shipRenderer';
import { sound } from './sound';

export interface SprayTargetInfo {
  kind: 'nest' | 'zombie';
  id: string;
  label: string;
  x: number;
  y: number;
}

export interface HudSnapshot {
  phase: GamePhase;
  currentRoomId: RoomId | null;
  currentLocationName: string;
  currentRoomRole: string;
  players: PlayerState[];
  zoom: number;
  targetRoomId: RoomId | null;
  nearestRepairStationId: string | null;
  nearestMissionId: string | null;
  nearestSprayTarget: SprayTargetInfo | null;
  nearestKillTargetId: string | null;
  nearestKillTargetName: string | null;
  nearestBodyToReport: DeadBody | null;
  nearestVentId: string | null;
  nearestVentTargets: { id: string; roomId: RoomId }[];
  nearestBreachId: string | null;
  selfIsDead: boolean;
  selfIsDowned: boolean;
  selfJob: CrewJobId | undefined;
  selfCredits: number;
  nearestDownedId: string | null;
  nearestDownedName: string | null;
  nearestDownedRoomId: RoomId | null;
  nearestDownedCarriers: number;
  selfCarryingDownedId: string | null;
}

export interface EngineCallbacks {
  onHudUpdate: (snap: HudSnapshot) => void;
  onLocalMove: (x: number, y: number, vx: number, vy: number, facing: number, isMoving: boolean) => void;
  onRepairStationTap?: (stationId: string) => void;
  onMissionStationTap?: (missionId: string) => void;
  onSprayTargetTap?: (kind: 'nest' | 'zombie', id: string) => void;
  onVentTap?: (ventId: string) => void;
}

interface RemoteInterp {
  targetX: number;
  targetY: number;
  facing: number;
  isMoving: boolean;
}

const S = (v: number) => Math.round(v * SHIP_SCALE);
const TOUR_WAYPOINTS = [
  { x: S(1470), y: S(1740) }, // Phòng thiên (Oxygen Garden)
  { x: S(2150), y: S(1450) }, // Center Hub
  { x: S(2830), y: S(1120) }, // Phòng bản đồ
  { x: S(3780), y: S(1450) }, // Phòng điều khiển tàu (Helm + Asteroids!)
  { x: S(2830), y: S(2500) }, // Phòng bắn thiên thạch
  { x: S(1470), y: S(2480) }, // Phòng khám
  { x: S(490), y: S(1450) }, // Động cơ chính
];

export class ShipGameEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private renderer = new ShipRenderer();
  private cb: EngineCallbacks;

  private rafId: number | null = null;
  private lastTs = 0;
  private simTime = 0;
  private resizeObs: ResizeObserver | null = null;
  private viewportW = 1280;
  private viewportH = 720;

  private phase: GamePhase = 'title';
  private selfId = 'local';
  private players = new Map<string, PlayerState>();
  private remotes = new Map<string, RemoteInterp>();

  private camX = S(2150);
  private camY = S(1450);
  private zoom = 0.85;
  private targetZoom = 0.85;
  private tourIdx = 0;
  private tourTimer = 0;

  private keys = new Set<string>();
  private joyX = 0;
  private joyY = 0;
  private moveTarget: { x: number; y: number; alpha: number } | null = null;
  private targetRoomId: RoomId | null = null;

  private lastRoomId: RoomId | null = null;
  private lastMoveSend = 0;
  private lastHudPush = 0;
  private hudDirty = true;
  private repairRound: RepairRoundState | null = null;
  private hazards: ShipHazardState | null = null;
  private nearestRepairStationId: string | null = null;
  private nearestMissionId: string | null = null;
  private nearestSprayTarget: SprayTargetInfo | null = null;
  private socialState: SocialState | null = null;
  private selfRole: PlayerRole = 'crew';
  private selfSubRole: SubRole = 'normal';
  private fellowImpostorIds = new Set<string>();
  private nearestKillTargetId: string | null = null;
  private nearestKillTargetName: string | null = null;
  private nearestBodyToReport: DeadBody | null = null;
  private nearestBreachId: string | null = null;
  private nearestVentId: string | null = null;
  private nearestVentTargets: { id: string; roomId: RoomId }[] = [];
  private sprayFx: { x: number; y: number; alpha: number }[] = [];
  private ventFx: { x: number; y: number; alpha: number }[] = [];
  private shieldFlash = 0;
  private impactShake = 0;
  private interactionLocked = false;

  constructor(canvas: HTMLCanvasElement, callbacks: EngineCallbacks) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    this.cb = callbacks;

    // Seed local preview character for seamless immediate start
    const spawn = SPAWN_POINTS[0];
    this.players.set(this.selfId, {
      id: this.selfId,
      name: 'Phi hành gia',
      colorId: 'sky',
      x: spawn.x,
      y: spawn.y,
      vx: 0,
      vy: 0,
      facing: 0,
      roomId: getRoomAtPoint(spawn.x, spawn.y),
      emote: null,
      emoteUntil: 0,
      isMoving: false,
      linkMode: 'local',
    });

    this.camX = S(3680);
    this.camY = S(1450);
    this.handleResize();
    this.bindEvents();
  }

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    this.canvas.addEventListener('pointerdown', this.onCanvasPointerDown);
    this.canvas.addEventListener('wheel', this.onWheel, { passive: false });

    this.resizeObs = new ResizeObserver(() => this.handleResize());
    if (this.canvas.parentElement) {
      this.resizeObs.observe(this.canvas.parentElement);
    }
  }

  private handleResize(): void {
    const parent = this.canvas.parentElement;
    const w = parent ? parent.clientWidth : window.innerWidth;
    const h = parent ? parent.clientHeight : window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.viewportW = Math.max(320, w);
    this.viewportH = Math.max(240, h);
    this.canvas.width = Math.floor(this.viewportW * dpr);
    this.canvas.height = Math.floor(this.viewportH * dpr);
    this.canvas.style.width = `${this.viewportW}px`;
    this.canvas.style.height = `${this.viewportH}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Sensible default zoom for mobile vs desktop
    if (this.phase === 'title') {
      this.targetZoom = this.viewportW < 640 ? 0.56 : 0.78;
      this.zoom = this.targetZoom;
    }
  }

  private onKeyDown = (ev: KeyboardEvent): void => {
    const tag = (ev.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    const k = ev.key.toLowerCase();
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
      this.keys.add(k);
      this.moveTarget = null;
      ev.preventDefault();
    }
  };

  private onKeyUp = (ev: KeyboardEvent): void => {
    this.keys.delete(ev.key.toLowerCase());
  };

  private onBlur = (): void => {
    this.keys.clear();
    this.joyX = 0;
    this.joyY = 0;
  };

  private onVisibilityChange = (): void => {
    if (document.hidden) {
      this.keys.clear();
      this.joyX = 0;
      this.joyY = 0;
    }
  };

  private onWheel = (ev: WheelEvent): void => {
    if (this.phase !== 'playing') return;
    ev.preventDefault();
    const delta = ev.deltaY > 0 ? -0.1 : 0.1;
    this.setZoom(this.targetZoom + delta);
  };

  private onCanvasPointerDown = (ev: PointerEvent): void => {
    if (this.phase !== 'playing' || this.interactionLocked) return;
    if (ev.button !== 0 && ev.pointerType === 'mouse') return;
    sound.unlock();
    const rect = this.canvas.getBoundingClientRect();
    const sx = ev.clientX - rect.left;
    const sy = ev.clientY - rect.top;
    const wx = (sx - this.viewportW / 2) / this.zoom + this.camX;
    const wy = (sy - this.viewportH / 2) / this.zoom + this.camY;

    const selfPlayer = this.players.get(this.selfId);
    if (selfPlayer && !selfPlayer.isDead) {
      // Allow tapping directly on a nearby broken repair station to open it
      if (this.repairRound && this.repairRound.status === 'active') {
        for (const task of this.repairRound.tasks) {
          if (task.fixed) continue;
          const st = REPAIR_STATION_MAP.get(task.stationId);
          if (!st) continue;
          if (Math.hypot(wx - st.x, wy - st.y) <= 44 && Math.hypot(selfPlayer.x - st.x, selfPlayer.y - st.y) <= 135) {
            this.moveTarget = null;
            this.cb.onRepairStationTap?.(task.stationId);
            return;
          }
        }
      }

      // Allow tapping directly on a nearby zombie or virus nest to spray/shoot
      if (this.hazards?.outbreak?.active) {
        const tapWeapon = getBestAntiZombieWeapon(selfPlayer.inventory);
        const tapRange = Math.max(135, tapWeapon ? ITEM_CATALOG[tapWeapon.type].range ?? 145 : 135);
        for (const z of this.hazards.outbreak.zombies) {
          if (Math.hypot(wx - z.x, wy - z.y) <= 44 && Math.hypot(selfPlayer.x - z.x, selfPlayer.y - z.y) <= tapRange) {
            this.moveTarget = null;
            this.cb.onSprayTargetTap?.('zombie', z.id);
            return;
          }
        }
        for (const n of this.hazards.outbreak.nests) {
          if (Math.hypot(wx - n.x, wy - n.y) <= 48 && Math.hypot(selfPlayer.x - n.x, selfPlayer.y - n.y) <= tapRange) {
            this.moveTarget = null;
            this.cb.onSprayTargetTap?.('nest', n.id);
            return;
          }
        }
      }

      // Allow tapping directly on a nearby mission station to open it
      const now = Date.now();
      for (const mission of ROOM_MISSIONS) {
        const readyAt = this.hazards?.missionCooldowns?.[mission.id] ?? 0;
        if (mission.cooldownSec > 0 && now < readyAt) continue;
        if (Math.hypot(wx - mission.x, wy - mission.y) <= 44 && Math.hypot(selfPlayer.x - mission.x, selfPlayer.y - mission.y) <= 135) {
          this.moveTarget = null;
          this.cb.onMissionStationTap?.(mission.id);
          return;
        }
      }

      // Allow living impostors, underground engineers, and double agents to tap directly on a nearby vent
      if (
        canPlayerUseVent(this.selfRole, this.selfSubRole) &&
        !this.socialState?.meeting?.active &&
        !this.socialState?.matchEnd
      ) {
        for (const v of VENTS) {
          if (Math.hypot(wx - v.x, wy - v.y) <= 44 && Math.hypot(selfPlayer.x - v.x, selfPlayer.y - v.y) <= 135) {
            this.moveTarget = null;
            this.cb.onVentTap?.(v.id);
            return;
          }
        }
      }
    }

    this.moveTarget = {
      x: Math.max(0, Math.min(WORLD_WIDTH, wx)),
      y: Math.max(0, Math.min(WORLD_HEIGHT, wy)),
      alpha: 0.95,
    };
  };

  start(): void {
    if (this.rafId !== null) return;
    this.lastTs = performance.now();
    const loop = (ts: number) => {
      const rawDt = (ts - this.lastTs) / 1000;
      this.lastTs = ts;
      if (!document.hidden) {
        const dt = Math.min(rawDt, 0.05);
        this.tick(dt);
      }
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  destroy(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.resizeObs?.disconnect();
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.canvas.removeEventListener('pointerdown', this.onCanvasPointerDown);
    this.canvas.removeEventListener('wheel', this.onWheel);
  }

  setPhase(phase: GamePhase): void {
    this.phase = phase;
    this.keys.clear();
    this.joyX = 0;
    this.joyY = 0;
    this.moveTarget = null;
    if (phase === 'playing') {
      const self = this.players.get(this.selfId);
      if (self) {
        this.camX = self.x;
        this.camY = self.y;
      }
      this.targetZoom = this.viewportW < 640 ? 0.62 : 0.92;
      this.zoom = this.targetZoom;
    }
    this.hudDirty = true;
  }

  setJoystick(x: number, y: number): void {
    this.joyX = x;
    this.joyY = y;
    if (Math.hypot(x, y) > 0.1) {
      this.moveTarget = null;
    }
  }

  setZoom(next: number): void {
    this.targetZoom = Math.max(0.32, Math.min(1.45, next));
    this.hudDirty = true;
  }

  adjustZoom(delta: number): void {
    this.setZoom(this.targetZoom + delta);
  }

  setTargetRoom(roomId: RoomId | null): void {
    this.targetRoomId = roomId;
    this.hudDirty = true;
  }

  setRepairRound(round: RepairRoundState | null): void {
    this.repairRound = round;
    this.hudDirty = true;
  }

  setHazards(hazards: ShipHazardState | null): void {
    this.hazards = hazards;
    this.hudDirty = true;
  }

  setSocialState(social: SocialState | null): void {
    this.socialState = social;
    if (social?.deadIds) {
      const deadSet = new Set(social.deadIds);
      for (const p of this.players.values()) {
        p.isDead = deadSet.has(p.id);
      }
    }
    this.hudDirty = true;
  }

  setRoleInfo(role: PlayerRole, fellowIds: string[], subRole: SubRole = 'normal'): void {
    this.selfRole = role;
    this.selfSubRole = subRole;
    this.fellowImpostorIds = new Set(fellowIds);
    this.hudDirty = true;
  }

  setPlayerInventory(playerId: string, inventory: InventoryItem[]): void {
    const p = this.players.get(playerId);
    if (!p) return;
    p.inventory = inventory;
    this.hudDirty = true;
  }

  setPlayerFeatures(payload: {
    playerId: string;
    personalUpgrades?: PlayerState['personalUpgrades'];
    shiftGoals?: PlayerState['shiftGoals'];
    disguisedUntil?: number;
    matchStats?: PlayerState['matchStats'];
    nextCheckupAt?: number;
  }): void {
    const p = this.players.get(payload.playerId);
    if (!p) return;
    if (payload.personalUpgrades) p.personalUpgrades = payload.personalUpgrades;
    if (payload.shiftGoals) p.shiftGoals = payload.shiftGoals;
    if (typeof payload.disguisedUntil === 'number') p.disguisedUntil = payload.disguisedUntil;
    if (payload.matchStats) p.matchStats = payload.matchStats;
    if (typeof payload.nextCheckupAt === 'number') p.nextCheckupAt = payload.nextCheckupAt;
    this.hudDirty = true;
  }

  triggerShieldFlash(): void {
    this.shieldFlash = 1;
  }

  triggerImpactShake(): void {
    this.impactShake = 1;
  }

  triggerSprayFx(x: number, y: number): void {
    this.sprayFx.push({ x, y, alpha: 1 });
  }

  applyVentTeleport(x: number, y: number): void {
    const self = this.players.get(this.selfId);
    if (!self) return;
    this.ventFx.push({ x: self.x, y: self.y, alpha: 1 });
    this.ventFx.push({ x, y, alpha: 1 });
    self.x = x;
    self.y = y;
    self.vx = 0;
    self.vy = 0;
    self.isMoving = false;
    self.roomId = getRoomAtPoint(x, y);
    this.lastRoomId = self.roomId;
    this.camX = x;
    this.camY = y;
    this.moveTarget = null;
    this.hudDirty = true;
  }

  applyRespawn(x: number, y: number): void {
    const self = this.players.get(this.selfId);
    if (!self) return;
    self.x = x;
    self.y = y;
    self.vx = 0;
    self.vy = 0;
    self.isMoving = false;
    self.roomId = getRoomAtPoint(x, y);
    this.lastRoomId = self.roomId;
    this.camX = x;
    this.camY = y;
    this.moveTarget = null;
    this.hudDirty = true;
  }

  updatePlayerVitals(playerId: string, vitals: PlayerState['vitals']): void {
    const p = this.players.get(playerId);
    if (!p) return;
    p.vitals = vitals;
    this.hudDirty = true;
  }

  setInteractionLocked(locked: boolean): void {
    this.interactionLocked = locked;
    if (locked) {
      this.keys.clear();
      this.joyX = 0;
      this.joyY = 0;
      this.moveTarget = null;
    }
  }

  setPlayersFromRoom(selfId: string, list: PlayerState[]): void {
    this.selfId = selfId;
    this.players.clear();
    this.remotes.clear();
    for (const p of list) {
      this.players.set(p.id, {
        ...p,
        linkMode: p.id === selfId ? 'local' : 'relay',
      });
      if (p.id !== selfId) {
        this.remotes.set(p.id, {
          targetX: p.x,
          targetY: p.y,
          facing: p.facing,
          isMoving: p.isMoving,
        });
      }
    }
    const self = this.players.get(selfId);
    if (self) {
      this.camX = self.x;
      this.camY = self.y;
      this.lastRoomId = self.roomId;
    }
    this.hudDirty = true;
  }

  upsertRemotePlayer(p: PlayerState): void {
    if (p.id === this.selfId) return;
    if (this.players.has(p.id)) return;
    this.players.set(p.id, { ...p, linkMode: 'relay' });
    this.remotes.set(p.id, {
      targetX: p.x,
      targetY: p.y,
      facing: p.facing,
      isMoving: p.isMoving,
    });
    this.hudDirty = true;
  }

  removeRemotePlayer(id: string): void {
    this.players.delete(id);
    this.remotes.delete(id);
    this.hudDirty = true;
  }

  applyRemoteMove(
    playerId: string,
    x: number,
    y: number,
    facing: number,
    isMoving: boolean,
    viaP2P: boolean
  ): void {
    const p = this.players.get(playerId);
    if (!p || playerId === this.selfId) return;
    this.remotes.set(playerId, { targetX: x, targetY: y, facing, isMoving });
    p.linkMode = viaP2P ? 'p2p' : p.linkMode === 'p2p' ? 'p2p' : 'relay';
  }

  applyPeerLinkMode(playerId: string, mode: 'p2p' | 'relay'): void {
    const p = this.players.get(playerId);
    if (!p || playerId === this.selfId) return;
    if (p.linkMode !== mode) {
      p.linkMode = mode;
      this.hudDirty = true;
    }
  }

  applyProfileUpdate(playerId: string, name: string, colorId: string): void {
    const p = this.players.get(playerId);
    if (!p) return;
    p.name = name;
    p.colorId = colorId;
    this.hudDirty = true;
  }

  applyEmote(playerId: string, emote: EmoteId, emoteUntil: number): void {
    const p = this.players.get(playerId);
    if (!p) return;
    p.emote = emote;
    p.emoteUntil = emoteUntil;
    sound.playEmote();
  }

  applyRescueState(payload: {
    playerId: string;
    job?: CrewJobId;
    credits?: number;
    isDowned?: boolean;
    downedAt?: number;
    carrierIds?: string[];
    treatmentProgress?: number;
    x?: number;
    y?: number;
    roomId?: RoomId | null;
  }): void {
    const p = this.players.get(payload.playerId);
    if (!p) return;
    if (payload.job !== undefined) p.job = payload.job;
    if (payload.credits !== undefined) p.credits = payload.credits;
    if (payload.isDowned !== undefined) p.isDowned = payload.isDowned;
    if (payload.downedAt !== undefined) p.downedAt = payload.downedAt;
    if (payload.carrierIds !== undefined) p.carrierIds = [...payload.carrierIds];
    if (payload.treatmentProgress !== undefined) p.treatmentProgress = payload.treatmentProgress;
    if (payload.x !== undefined && payload.y !== undefined) {
      if (payload.playerId === this.selfId) {
        p.x = payload.x;
        p.y = payload.y;
      } else {
        const prev = this.remotes.get(payload.playerId);
        this.remotes.set(payload.playerId, {
          targetX: payload.x,
          targetY: payload.y,
          facing: prev?.facing ?? p.facing,
          isMoving: false,
        });
      }
    }
    if (payload.roomId !== undefined) p.roomId = payload.roomId;
    this.hudDirty = true;
  }

  getPlayersSnapshot(): PlayerState[] {
    return Array.from(this.players.values());
  }

  getSelfId(): string {
    return this.selfId;
  }

  private tick(dt: number): void {
    this.simTime += dt;
    this.renderer.updateAmbient(dt);

    // Smooth zoom damping
    this.zoom += (this.targetZoom - this.zoom) * Math.min(1, dt * 8);

    if (this.phase === 'title') {
      // Live camera tour across the living spaceship
      const wp = TOUR_WAYPOINTS[this.tourIdx];
      this.camX += (wp.x - this.camX) * Math.min(1, dt * 0.55);
      this.camY += (wp.y - this.camY) * Math.min(1, dt * 0.55);
      this.tourTimer += dt;
      if (this.tourTimer > 5.5) {
        this.tourTimer = 0;
        this.tourIdx = (this.tourIdx + 1) % TOUR_WAYPOINTS.length;
      }
    } else {
      this.updateLocalPlayer(dt);
      this.updateRemotePlayers(dt);
      const self = this.players.get(this.selfId);
      if (self) {
        // Gentle look-ahead camera damping
        const lookX = self.x + self.vx * 0.14;
        const lookY = self.y + self.vy * 0.14;
        this.camX += (lookX - this.camX) * Math.min(1, dt * 7.5);
        this.camY += (lookY - this.camY) * Math.min(1, dt * 7.5);
      }
    }

    const playerList = Array.from(this.players.values());
    const self = this.players.get(this.selfId);
    const nearest =
      this.phase === 'playing' && self && this.repairRound
        ? getNearestRepairableTask(self.x, self.y, this.repairRound)
        : null;
    const nextNearestId = nearest?.task.stationId ?? null;
    if (nextNearestId !== this.nearestRepairStationId) {
      this.nearestRepairStationId = nextNearestId;
      this.hudDirty = true;
    }

    const nearestMis =
      this.phase === 'playing' && self
        ? getNearestAvailableMission(self.x, self.y, this.hazards?.missionCooldowns ?? {}, Date.now())
        : null;
    const nextNearestMisId = nearestMis?.mission.id ?? null;
    if (nextNearestMisId !== this.nearestMissionId) {
      this.nearestMissionId = nextNearestMisId;
      this.hudDirty = true;
    }

    const nextSpray = this.findNearestSprayTarget(self);
    const prevSprayKey = this.nearestSprayTarget ? `${this.nearestSprayTarget.kind}:${this.nearestSprayTarget.id}` : '';
    const nextSprayKey = nextSpray ? `${nextSpray.kind}:${nextSpray.id}` : '';
    if (nextSprayKey !== prevSprayKey) {
      this.nearestSprayTarget = nextSpray;
      this.hudDirty = true;
    }

    let nextBreachId: string | null = null;
    if (this.phase === 'playing' && self && !self.isDead && (this.hazards?.hullBreaches?.length ?? 0) > 0) {
      let bestDist = HULL_BREACH_WELD_RANGE;
      for (const b of this.hazards?.hullBreaches ?? []) {
        const d = Math.hypot(b.x - self.x, b.y - self.y);
        if (d <= bestDist) {
          bestDist = d;
          nextBreachId = b.id;
        }
      }
    }
    if (nextBreachId !== this.nearestBreachId) {
      this.nearestBreachId = nextBreachId;
      this.hudDirty = true;
    }

    const killTarget =
      this.phase === 'playing' &&
      self &&
      !self.isDead &&
      this.selfRole === 'impostor' &&
      !this.socialState?.meeting?.active &&
      !this.socialState?.matchEnd
        ? findNearestKillTarget(self, playerList, this.fellowImpostorIds)
        : null;
    const nextKillId = killTarget?.id ?? null;
    if (nextKillId !== this.nearestKillTargetId) {
      this.nearestKillTargetId = nextKillId;
      this.nearestKillTargetName = killTarget?.name ?? null;
      this.hudDirty = true;
    }

    const reportBody =
      this.phase === 'playing' &&
      self &&
      !self.isDead &&
      this.socialState &&
      (this.socialState.gameMode ?? 'classic') === 'classic' &&
      !this.socialState.meeting?.active &&
      !this.socialState.matchEnd
        ? findNearestReportableBody(self, this.socialState.deadBodies)
        : null;
    const nextBodyId = reportBody?.id ?? null;
    if (nextBodyId !== (this.nearestBodyToReport?.id ?? null)) {
      this.nearestBodyToReport = reportBody;
      this.hudDirty = true;
    }

    const nearVent =
      this.phase === 'playing' &&
      self &&
      !self.isDead &&
      canPlayerUseVent(this.selfRole, this.selfSubRole) &&
      !this.socialState?.meeting?.active &&
      !this.socialState?.matchEnd
        ? findNearestVent(self.x, self.y)
        : null;
    const nextVentId = nearVent?.id ?? null;
    if (nextVentId !== this.nearestVentId) {
      this.nearestVentId = nextVentId;
      this.nearestVentTargets = nearVent
        ? getConnectedVents(nearVent.id).map((v) => ({ id: v.id, roomId: v.roomId }))
        : [];
      this.hudDirty = true;
    }

    // Decay shield flash, impact shake, spray mist & vent puff bursts smoothly
    if (this.shieldFlash > 0) this.shieldFlash = Math.max(0, this.shieldFlash - dt * 2.2);
    if (this.impactShake > 0) this.impactShake = Math.max(0, this.impactShake - dt * 1.8);
    if (this.sprayFx.length > 0) {
      for (const fx of this.sprayFx) fx.alpha -= dt * 2.4;
      this.sprayFx = this.sprayFx.filter((fx) => fx.alpha > 0.02);
    }
    if (this.ventFx.length > 0) {
      for (const fx of this.ventFx) fx.alpha -= dt * 2.1;
      this.ventFx = this.ventFx.filter((fx) => fx.alpha > 0.02);
    }

    this.renderer.render(
      this.ctx,
      this.viewportW,
      this.viewportH,
      this.camX,
      this.camY,
      this.zoom,
      this.simTime,
      playerList,
      this.selfId,
      this.targetRoomId,
      this.moveTarget,
      this.repairRound,
      this.nearestRepairStationId,
      this.hazards,
      this.nearestMissionId,
      this.shieldFlash,
      this.impactShake,
      this.nearestSprayTarget,
      this.sprayFx,
      this.socialState,
      this.fellowImpostorIds,
      this.ventFx,
      canPlayerUseVent(this.selfRole, this.selfSubRole),
      this.nearestVentId
    );

    // Push discrete HUD updates ONLY when state or quantized position actually changed
    const now = performance.now();
    if (this.hudDirty || now - this.lastHudPush > 250) {
      const sig = this.buildHudSignature(playerList);
      if (this.hudDirty || sig !== this.lastHudSig) {
        this.hudDirty = false;
        this.lastHudPush = now;
        this.lastHudSig = sig;
        const room = self?.roomId ? ROOMS.find((r) => r.id === self.roomId) : undefined;
        let nearestDowned: PlayerState | null = null;
        let carryingId: string | null = null;
        if (this.phase === 'playing' && self && !self.isDead) {
          let bestDist = Math.max(CARRY_RANGE, TREAT_RANGE);
          for (const pl of playerList) {
            if (!pl.isDowned || pl.isDead || pl.id === self.id) continue;
            if (pl.carrierIds?.includes(self.id)) {
              carryingId = pl.id;
            }
            const d = Math.hypot(pl.x - self.x, pl.y - self.y);
            if (d <= bestDist) {
              bestDist = d;
              nearestDowned = pl;
            }
          }
        }
        this.cb.onHudUpdate({
          phase: this.phase,
          currentRoomId: self?.roomId ?? null,
          currentLocationName: self ? getLocationLabel(self.x, self.y) : 'Hành lang Trung tâm',
          currentRoomRole: room ? room.role : 'Tàu viễn chinh K-8 · Đang di chuyển',
          players: playerList.map((pl) => ({ ...pl })),
          zoom: this.targetZoom,
          targetRoomId: this.targetRoomId,
          nearestRepairStationId: this.nearestRepairStationId,
          nearestMissionId: this.nearestMissionId,
          nearestSprayTarget: this.nearestSprayTarget,
          nearestKillTargetId: this.nearestKillTargetId,
          nearestKillTargetName: this.nearestKillTargetName,
          nearestBodyToReport: this.nearestBodyToReport,
          nearestVentId: this.nearestVentId,
          nearestVentTargets: this.nearestVentTargets,
          nearestBreachId: this.nearestBreachId,
          selfIsDead: Boolean(self?.isDead),
          selfIsDowned: Boolean(self?.isDowned),
          selfJob: self?.job,
          selfCredits: self?.credits ?? INITIAL_CREDITS,
          nearestDownedId: nearestDowned?.id ?? null,
          nearestDownedName: nearestDowned?.name ?? null,
          nearestDownedRoomId: nearestDowned?.roomId ?? null,
          nearestDownedCarriers: nearestDowned?.carrierIds?.length ?? 0,
          selfCarryingDownedId: carryingId,
        });
      }
    }
  }

  private findNearestSprayTarget(self: PlayerState | undefined): SprayTargetInfo | null {
    if (this.phase !== 'playing' || !self || !this.hazards?.outbreak?.active) return null;
    const activeWeapon = getBestAntiZombieWeapon(self.inventory);
    const maxDist = Math.max(125, activeWeapon ? ITEM_CATALOG[activeWeapon.type].range ?? 145 : 125);
    let best: { info: SprayTargetInfo; dist: number } | null = null;
    for (const z of this.hazards.outbreak.zombies) {
      const d = Math.hypot(self.x - z.x, self.y - z.y);
      if (d <= maxDist && (!best || d < best.dist)) {
        const zLv = z.level ?? 1;
        const hpTxt = z.maxHp > 1 ? ` (${z.hp}/${z.maxHp})` : '';
        best = {
          info: { kind: 'zombie', id: z.id, label: `Zombie Lv.${zLv}${hpTxt}`, x: z.x, y: z.y },
          dist: d,
        };
      }
    }
    for (const n of this.hazards.outbreak.nests) {
      const d = Math.hypot(self.x - n.x, self.y - n.y);
      if (d <= maxDist && (!best || d < best.dist)) {
        best = {
          info: {
            kind: 'nest',
            id: n.id,
            label: `Ổ Lv.${n.level ?? 1} (${n.hp}/${n.maxHp})`,
            x: n.x,
            y: n.y,
          },
          dist: d,
        };
      }
    }
    return best?.info ?? null;
  }

  private lastHudSig = '';

  private buildHudSignature(list: PlayerState[]): string {
    const parts = [
      this.phase,
      this.targetZoom.toFixed(2),
      this.targetRoomId ?? '',
      this.nearestRepairStationId ?? '',
      this.nearestMissionId ?? '',
      this.nearestSprayTarget ? `${this.nearestSprayTarget.kind}:${this.nearestSprayTarget.id}:${this.nearestSprayTarget.label}` : '',
      this.nearestKillTargetId ?? '',
      this.nearestBodyToReport?.id ?? '',
      this.nearestVentId ?? '',
      this.nearestBreachId ?? '',
      String(list.length),
    ];
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      parts.push(
        `${p.id}:${p.name}:${p.colorId}:${p.isDead ? 'D' : p.isDowned ? `K${p.carrierIds?.length ?? 0}` : 'A'}:${p.job ?? ''}:${p.credits ?? ''}:${p.roomId ?? ''}:${p.linkMode ?? ''}:${Math.round(p.x / 18)}:${Math.round(p.y / 18)}`
      );
    }
    return parts.join('|');
  }

  private updateLocalPlayer(dt: number): void {
    const self = this.players.get(this.selfId);
    if (!self) return;

    if (this.interactionLocked || (self.isDowned && !self.isDead)) {
      self.vx = 0;
      self.vy = 0;
      self.isMoving = false;
      return;
    }

    let ix = this.joyX;
    let iy = this.joyY;

    if (this.keys.has('w') || this.keys.has('arrowup')) iy -= 1;
    if (this.keys.has('s') || this.keys.has('arrowdown')) iy += 1;
    if (this.keys.has('a') || this.keys.has('arrowleft')) ix -= 1;
    if (this.keys.has('d') || this.keys.has('arrowright')) ix += 1;

    // Tap/click-to-move fallback if no direct key/joystick held
    if (Math.hypot(ix, iy) < 0.08 && this.moveTarget) {
      const dx = this.moveTarget.x - self.x;
      const dy = this.moveTarget.y - self.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 14) {
        ix = dx / dist;
        iy = dy / dist;
      } else {
        this.moveTarget = null;
      }
    }

    if (this.moveTarget) {
      this.moveTarget.alpha = Math.max(0, this.moveTarget.alpha - dt * 1.1);
      if (this.moveTarget.alpha <= 0.02) {
        this.moveTarget = null;
      }
    }

    const mag = Math.hypot(ix, iy);
    let vx = 0;
    let vy = 0;
    let carrySpeedMul = 1;
    for (const pl of this.players.values()) {
      if (pl.isDowned && !pl.isDead && pl.carrierIds?.includes(self.id)) {
        carrySpeedMul = getCarrySpeedMultiplier(pl.carrierIds.length);
        break;
      }
    }
    const speedMul =
      getPlayerSpeedMultiplier(self, this.hazards?.upgrades, Date.now()) *
      getSleepSpeedMultiplier(self.vitals, this.hazards?.dayClock) *
      getMoraleSpeedMultiplier(self.vitals) *
      getBladderSpeedMultiplier(self.vitals) *
      getJobSpeedMul(self.job) *
      getPersonalSpeedMul(self.personalUpgrades) *
      carrySpeedMul;
    if (mag > 0.05) {
      const scale = Math.min(1, mag);
      vx = (ix / mag) * PLAYER_SPEED * speedMul * scale;
      vy = (iy / mag) * PLAYER_SPEED * speedMul * scale;
    }

    // Ambient heartbeat on low HP or blackout, and distance-scaled zombie groan
    if (this.phase === 'playing' && !self.isDead) {
      const hp = self.vitals?.hp ?? 100;
      if (hp < 35) {
        sound.playHeartbeat(1 - hp / 35);
      } else if (this.hazards?.powerOutage) {
        sound.playHeartbeat(0.35);
      }
      const zombies = this.hazards?.outbreak?.zombies;
      if (zombies && zombies.length > 0) {
        let minD = Infinity;
        for (const z of zombies) {
          const d = Math.hypot(z.x - self.x, z.y - self.y);
          if (d < minD) minD = d;
        }
        if (minD < 680) {
          sound.playZombieGroan(1 - minD / 680);
        }
      }
    }

    const prevX = self.x;
    const prevY = self.y;
    const closedRooms = self.isDead
      ? null
      : getClosedRoomSet(this.socialState?.doorLocks, Date.now());
    const next = moveWithCollision(self.x, self.y, vx * dt, vy * dt, undefined, closedRooms);
    self.x = next.x;
    self.y = next.y;
    self.vx = vx;
    self.vy = vy;
    self.isMoving = Math.hypot(next.x - prevX, next.y - prevY) > 0.4;

    if (self.isMoving) {
      self.facing = Math.atan2(vy, vx);
      sound.playFootstep(self.roomId !== 'zen_oxygen');
    }

    const newRoom = getRoomAtPoint(self.x, self.y);
    if (newRoom !== this.lastRoomId) {
      this.lastRoomId = newRoom;
      self.roomId = newRoom;
      this.hudDirty = true;
      if (newRoom) {
        sound.playRoomEnter(newRoom === 'zen_oxygen');
        if (this.targetRoomId === newRoom) {
          this.targetRoomId = null;
        }
      }
    }

    // Broadcast movement smoothly (~20Hz while moving, 1 heartbeat when stopped)
    const now = performance.now();
    if ((self.isMoving && now - this.lastMoveSend >= 45) || (!self.isMoving && now - this.lastMoveSend >= 380)) {
      this.lastMoveSend = now;
      this.cb.onLocalMove(self.x, self.y, self.vx, self.vy, self.facing, self.isMoving);
    }
  }

  private updateRemotePlayers(dt: number): void {
    for (const [id, interp] of this.remotes) {
      const p = this.players.get(id);
      if (!p) continue;
      const t = Math.min(1, dt * 12);
      p.x += (interp.targetX - p.x) * t;
      p.y += (interp.targetY - p.y) * t;
      p.facing = interp.facing;
      p.isMoving = interp.isMoving || Math.hypot(interp.targetX - p.x, interp.targetY - p.y) > 2;
      const newRoom = getRoomAtPoint(p.x, p.y);
      if (newRoom !== p.roomId) {
        p.roomId = newRoom;
        this.hudDirty = true;
      }
    }
  }
}
