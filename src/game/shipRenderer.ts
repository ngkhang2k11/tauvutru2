import { getDayNightTint } from '../shared/dayNight';
import {
  MAP_PING_META,
  ZOMBIE_VARIANT_META,
  getFlashlightProfile,
  pruneExpiredPings,
} from '../shared/enhancements';
import { getPersonalVisionMul } from '../shared/features';
import { ROOM_MISSIONS } from '../shared/missions';
import { FAULT_TYPE_META, REPAIR_STATIONS, REPAIR_STATION_MAP } from '../shared/repairs';
import { CORRIDORS, DOORWAYS, PROPS, ROOMS, ROOM_MAP } from '../shared/shipLayout';
import { VENTS } from '../shared/vents';
import { getJobMeta } from '../shared/jobs';
import { getRankForPoints } from '../shared/crewProgress';
import { DRONE_META, isMagneticStormActive } from '../shared/voyageSystems';
import {
  AIRLOCK_BRIDGE_LENGTH,
  ENEMY_LOOT_ROOMS,
  ENEMY_SABOTAGE_ROOMS,
  MAX_BOARDING_HP,
  SHIP_AIRLOCK,
  getUnitHp5,
} from '../shared/boarding';
import {
  BRIDGE_CAPTURE_SECONDS,
  K8_BRIG_ZONE,
  SQUAD_ROLE_META,
  TACTICAL_COVERS,
} from '../shared/tacticalBoarding';
import {
  EMOTES,
  SHIP_SCALE,
  SUIT_COLORS,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  type DeadBody,
  type EnemyCrewUnit,
  type PlayerState,
  type RepairRoundState,
  type RoomDef,
  type RoomId,
  type ShipHazardState,
  type ShipProp,
  type ShipSide,
  type SocialState,
} from '../shared/types';

interface Star {
  x: number;
  y: number;
  size: number;
  alpha: number;
  layer: number;
  tint: string;
}

interface Asteroid {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  rot: number;
  vrot: number;
  points: number[];
  shade: string;
  craterX: number;
  craterY: number;
}

interface O2Mote {
  x: number;
  y: number;
  speed: number;
  phase: number;
  radius: number;
}

interface EngineSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
}

const SUIT_MAP = new Map(SUIT_COLORS.map((c) => [c.id, c]));
const EMOTE_MAP = new Map(EMOTES.map((e) => [e.id, e]));
const MAX_TEXT_CACHE = 400;

export class ShipRenderer {
  private stars: Star[] = [];
  private asteroids: Asteroid[] = [];
  private o2Motes: O2Mote[] = [];
  private sparks: EngineSpark[] = [];
  private deckCache: HTMLCanvasElement | null = null;
  private cacheScale = 0.4;
  private textWidthCache = new Map<string, number>();

  private measureTextCached(ctx: CanvasRenderingContext2D, text: string): number {
    const key = `${ctx.font}|${text}`;
    const hit = this.textWidthCache.get(key);
    if (hit !== undefined) return hit;
    const width = ctx.measureText(text).width;
    if (this.textWidthCache.size >= MAX_TEXT_CACHE) {
      const oldest = this.textWidthCache.keys().next().value;
      if (oldest !== undefined) this.textWidthCache.delete(oldest);
    }
    this.textWidthCache.set(key, width);
    return width;
  }

  constructor() {
    this.initSpaceEnvironment();
    this.initO2Motes();
    this.initEngineSparks();
  }

  private initSpaceEnvironment(): void {
    const tints = ['#ffffff', '#dbeafe', '#fef3c7', '#cffafe', '#fbcfe8'];
    let s = 4219;
    const rand = () => {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };

    for (let i = 0; i < 420; i++) {
      const layer = i < 250 ? 0 : i < 355 ? 1 : 2;
      this.stars.push({
        x: rand() * WORLD_WIDTH,
        y: rand() * WORLD_HEIGHT,
        size: layer === 0 ? 1.1 + rand() * 0.9 : layer === 1 ? 1.5 + rand() * 1.2 : 2.1 + rand() * 1.8,
        alpha: layer === 0 ? 0.35 + rand() * 0.35 : 0.55 + rand() * 0.4,
        layer,
        tint: tints[Math.floor(rand() * tints.length)],
      });
    }

    for (let i = 0; i < 26; i++) {
      const pts: number[] = [];
      const sides = 7 + Math.floor(rand() * 4);
      for (let k = 0; k < sides; k++) {
        pts.push(0.72 + rand() * 0.36);
      }
      this.asteroids.push({
        x: rand() * (WORLD_WIDTH + 1600) - 800,
        y: rand() * (WORLD_HEIGHT + 1200) - 600,
        vx: -28 - rand() * 52,
        vy: (rand() - 0.5) * 14,
        radius: 18 + rand() * 42,
        rot: rand() * Math.PI * 2,
        vrot: (rand() - 0.5) * 0.45,
        points: pts,
        shade: rand() > 0.5 ? '#615a54' : '#4f5561',
        craterX: (rand() - 0.5) * 0.5,
        craterY: (rand() - 0.5) * 0.5,
      });
    }
  }

  private initO2Motes(): void {
    const zen = ROOM_MAP.get('zen_oxygen');
    if (!zen) return;
    for (let i = 0; i < 32; i++) {
      this.o2Motes.push({
        x: zen.x + 36 + Math.random() * (zen.w - 72),
        y: zen.y + 36 + Math.random() * (zen.h - 72),
        speed: 14 + Math.random() * 20,
        phase: Math.random() * Math.PI * 2,
        radius: 2 + Math.random() * 2.8,
      });
    }
  }

  private initEngineSparks(): void {
    for (let i = 0; i < 28; i++) {
      this.sparks.push(this.spawnSpark(Math.random()));
    }
  }

  private spawnSpark(lifeFrac = 0): EngineSpark {
    const nozzleY = Math.random() > 0.5 ? 1250 : 1730;
    const maxLife = 0.65 + Math.random() * 0.55;
    return {
      x: 130 - lifeFrac * 240,
      y: nozzleY + (Math.random() - 0.5) * 90,
      vx: -260 - Math.random() * 140,
      vy: (Math.random() - 0.5) * 38,
      life: lifeFrac * maxLife,
      maxLife,
      size: 2.5 + Math.random() * 3,
    };
  }

  private ensureDeckCache(): HTMLCanvasElement {
    if (this.deckCache) return this.deckCache;
    const scale = this.cacheScale;
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(WORLD_WIDTH * scale);
    canvas.height = Math.ceil(WORLD_HEIGHT * scale);
    const ctx = canvas.getContext('2d')!;
    ctx.scale(scale, scale);

    this.drawHullExterior(ctx);
    this.drawWalkableShellWalls(ctx);
    this.drawCorridors(ctx);
    this.drawRoomsBase(ctx);
    this.drawDoorwayThresholds(ctx);
    this.drawFloorConduitsAndCables(ctx);
    this.drawStaticProps(ctx);
    this.drawAmbientLightPools(ctx);
    this.drawFloorLabels(ctx);

    this.deckCache = canvas;
    return canvas;
  }

  updateAmbient(dt: number): void {
    for (const a of this.asteroids) {
      a.x += a.vx * dt;
      a.y += a.vy * dt;
      a.rot += a.vrot * dt;
      if (a.x < -700) {
        a.x = WORLD_WIDTH + 600;
        a.y = Math.random() * (WORLD_HEIGHT + 800) - 400;
      }
      if (a.y < -600) a.y = WORLD_HEIGHT + 500;
      if (a.y > WORLD_HEIGHT + 600) a.y = -500;
    }

    const zen = ROOM_MAP.get('zen_oxygen');
    if (zen) {
      for (const m of this.o2Motes) {
        m.y -= m.speed * dt;
        m.phase += dt * 1.5;
        if (m.y < zen.y + 24) {
          m.y = zen.y + zen.h - 24;
          m.x = zen.x + 36 + Math.random() * (zen.w - 72);
        }
      }
    }

    for (let i = 0; i < this.sparks.length; i++) {
      const sp = this.sparks[i];
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      sp.life += dt;
      if (sp.life >= sp.maxLife) {
        this.sparks[i] = this.spawnSpark(0);
      }
    }
  }

  render(
    ctx: CanvasRenderingContext2D,
    viewportW: number,
    viewportH: number,
    camX: number,
    camY: number,
    zoom: number,
    time: number,
    players: PlayerState[],
    selfId: string | null,
    targetRoomId: RoomId | null,
    moveTarget: { x: number; y: number; alpha: number } | null,
    repairRound: RepairRoundState | null = null,
    nearestStationId: string | null = null,
    hazards: ShipHazardState | null = null,
    nearestMissionId: string | null = null,
    shieldFlash = 0,
    impactShake = 0,
    nearestSprayTarget: { kind: 'nest' | 'zombie'; id: string } | null = null,
    sprayFx: { x: number; y: number; alpha: number }[] = [],
    socialState: SocialState | null = null,
    fellowImpostorIds: ReadonlySet<string> | null = null,
    ventFx: { x: number; y: number; alpha: number }[] = [],
    selfIsImpostor = false,
    nearestVentId: string | null = null
  ): void {
    // 1. Deep space base + subtle atmospheric tint bands
    ctx.fillStyle = '#050912';
    ctx.fillRect(0, 0, viewportW, viewportH);

    // Cheap soft nebula patches (flat translucent ovals — very fast!)
    ctx.save();
    ctx.globalAlpha = 0.08;
    ctx.fillStyle = '#0ea5e9';
    ctx.beginPath();
    ctx.ellipse(viewportW * 0.82, viewportH * 0.25, viewportW * 0.34, viewportH * 0.28, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f59e0b';
    ctx.globalAlpha = 0.045;
    ctx.beginPath();
    ctx.ellipse(viewportW * 0.14, viewportH * 0.78, viewportW * 0.3, viewportH * 0.24, 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 2. Parallax stars (fillRect for crisp 60fps performance)
    for (let i = 0; i < this.stars.length; i++) {
      const st = this.stars[i];
      const parallax = st.layer === 0 ? 0.08 : st.layer === 1 ? 0.18 : 0.3;
      const sx = (((st.x - camX * parallax) % (viewportW + 40)) + (viewportW + 40)) % (viewportW + 40) - 20;
      const sy = (((st.y - camY * parallax) % (viewportH + 40)) + (viewportH + 40)) % (viewportH + 40) - 20;
      const twinkle = 0.76 + 0.24 * Math.sin(time * 1.9 + st.x * 0.03);
      ctx.globalAlpha = st.alpha * twinkle;
      ctx.fillStyle = st.tint;
      ctx.fillRect(sx, sy, st.size, st.size);
    }
    ctx.globalAlpha = 1;

    const halfW = viewportW / (2 * zoom) + 90;
    const halfH = viewportH / (2 * zoom) + 90;
    const viewMinX = camX - halfW;
    const viewMaxX = camX + halfW;
    const viewMinY = camY - halfH;
    const viewMaxY = camY + halfH;

    // 3. World transform (+ gentle camera shake on hull impact)
    const shakeX = impactShake > 0.01 ? (Math.sin(time * 58) * impactShake * 16) : 0;
    const shakeY = impactShake > 0.01 ? (Math.cos(time * 47) * impactShake * 13) : 0;
    ctx.save();
    ctx.translate(viewportW / 2 + shakeX, viewportH / 2 + shakeY);
    ctx.scale(zoom, zoom);
    ctx.translate(-camX, -camY);

    // 4. Exterior drifting asteroids
    this.drawAsteroids(ctx, viewMinX, viewMaxX, viewMinY, viewMaxY);

    // 5. Animated Engine Thruster Plumes & sparks
    if (viewMinX < 620) {
      this.drawThrusterPlumes(ctx, time);
    }

    // 6. Blit visible slice of richly-detailed cached ship
    const cache = this.ensureDeckCache();
    const s = this.cacheScale;
    const srcX = Math.max(0, Math.floor(viewMinX * s));
    const srcY = Math.max(0, Math.floor(viewMinY * s));
    const srcR = Math.min(cache.width, Math.ceil(viewMaxX * s));
    const srcB = Math.min(cache.height, Math.ceil(viewMaxY * s));
    const srcW = srcR - srcX;
    const srcH = srcB - srcY;
    if (srcW > 0 && srcH > 0) {
      ctx.drawImage(cache, srcX, srcY, srcW, srcH, srcX / s, srcY / s, srcW / s, srcH / s);
    }

    // 7. Animated exterior hull beacons, windows, machinery, live screens & Zen bubbles
    this.drawExteriorBeacons(ctx, time, viewMinX, viewMaxX, viewMinY, viewMaxY);
    this.drawPanoramicWindows(ctx, time, viewMinX, viewMaxX, viewMinY, viewMaxY);
    this.drawAnimatedProps(ctx, time, players, viewMinX, viewMaxX, viewMinY, viewMaxY);
    this.drawRoomLiveAccents(ctx, time, viewMinX, viewMaxX, viewMinY, viewMaxY);
    this.drawO2Motes(ctx, viewMinX, viewMaxX, viewMinY, viewMaxY);
    this.drawMissionMarkers(ctx, time, hazards, nearestMissionId, viewMinX, viewMaxX, viewMinY, viewMaxY);
    this.drawRepairMarkers(ctx, time, repairRound, nearestStationId, viewMinX, viewMaxX, viewMinY, viewMaxY);
    this.drawDisinfectFogZones(ctx, time, hazards);
    this.drawAcidPools(ctx, time, hazards, viewMinX, viewMaxX, viewMinY, viewMaxY);
    this.drawDefenses(ctx, time, hazards, viewMinX, viewMaxX, viewMinY, viewMaxY);
    this.drawHullBreaches(ctx, time, hazards, viewMinX, viewMaxX, viewMinY, viewMaxY);
    this.drawVirusNestsAndZombies(ctx, time, hazards, nearestSprayTarget, viewMinX, viewMaxX, viewMinY, viewMaxY);
    this.drawSprayFx(ctx, sprayFx);
    this.drawShieldEnvelope(ctx, time, hazards, shieldFlash, viewMinX, viewMaxX, viewMinY, viewMaxY);
    this.drawIncomingAsteroids(ctx, time, hazards);
    this.drawShipDrones(ctx, time, hazards, viewMinX, viewMaxX, viewMinY, viewMaxY);
    this.drawMapPings(ctx, time, hazards);

    // 8. Destination waypoint beacon
    const targetRoom = targetRoomId ? ROOM_MAP.get(targetRoomId) : undefined;
    if (targetRoom) {
      const pulse = (Math.sin(time * 4) + 1) * 0.5;
      ctx.save();
      ctx.strokeStyle = `rgba(56, 189, 248, ${0.48 + pulse * 0.45})`;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(targetRoom.waypointX, targetRoom.waypointY, 26 + pulse * 14, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
      ctx.beginPath();
      ctx.arc(targetRoom.waypointX, targetRoom.waypointY, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 9. Tap/click-to-move ring
    if (moveTarget && moveTarget.alpha > 0.02) {
      ctx.save();
      ctx.strokeStyle = `rgba(45, 212, 191, ${moveTarget.alpha})`;
      ctx.lineWidth = 3;
      const r = 10 + (1 - moveTarget.alpha) * 18;
      ctx.beginPath();
      ctx.arc(moveTarget.x, moveTarget.y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 9.5 Floor vents (impostor-only active highlight), locked room blast doors & reported dead bodies
    const selfPlayer = selfId ? players.find((p) => p.id === selfId) : undefined;
    const viewerIsDead = Boolean(selfPlayer?.isDead);
    const selfShipId: ShipSide = selfPlayer?.shipId ?? 'k8';
    const boardingActive = Boolean(hazards?.boarding?.active);

    // 9.4 Animated Cửa ra/vào tàu (Airlock Hatch) & Docking Bridge at top of east_spine
    this.drawAirlockHatchAndBridge(ctx, time, hazards, selfShipId);

    // 9.4b Enemy ship sabotage/loot room overlays when aboard the enemy warship
    if (boardingActive && selfShipId === 'enemy') {
      this.drawEnemyShipOverlays(ctx, time, hazards);
      this.drawBossStructures(ctx, time, hazards);
      this.drawBoardingObjectivesOverlay(ctx, time, hazards, 'enemy');
    }

    // 9.4c West Wing Brig (Phòng Giam Cánh Tây) & ambush raid target when aboard K-8
    if (selfShipId === 'k8') {
      this.drawK8BrigZone(ctx, time, hazards);
      if (boardingActive) {
        this.drawBoardingObjectivesOverlay(ctx, time, hazards, 'k8');
      }
    }

    // 9.4d Tactical Cover blocks (sandbags, consoles, crates) on BOTH ships!
    this.drawTacticalCovers(ctx, selfShipId, viewMinX, viewMaxX, viewMinY, viewMaxY);

    // 9.4e Placed laser mines
    if (boardingActive && hazards?.boarding?.deployables) {
      this.drawTacticalMines(ctx, hazards.boarding.deployables, selfShipId, time);
    }

    this.drawVents(ctx, time, selfIsImpostor && !viewerIsDead, nearestVentId, viewMinX, viewMaxX, viewMinY, viewMaxY);
    this.drawVentFx(ctx, ventFx);
    if (selfShipId === 'k8') {
      this.drawLockedDoors(ctx, time, socialState, viewMinX, viewMaxX, viewMinY, viewMaxY);
      this.drawDeadBodies(ctx, time, socialState, viewMinX, viewMaxX, viewMinY, viewMaxY);
    }

    // 10. Depth-sorted visible crewmates on the SAME ship (culled to camera viewport)
    const visiblePlayers = players
      .filter(
        (p) =>
          (p.shipId ?? 'k8') === selfShipId &&
          p.x >= viewMinX - 80 &&
          p.x <= viewMaxX + 80 &&
          p.y >= viewMinY - 120 &&
          p.y <= viewMaxY + 80
      )
      .sort((a, b) => a.y - b.y);
    for (const p of visiblePlayers) {
      const isFellow = Boolean(fellowImpostorIds && fellowImpostorIds.has(p.id));
      this.drawPlayer(ctx, p, p.id === selfId, time, viewerIsDead, isFellow, boardingActive);
    }

    // 10.5 Enemy crew units on the SAME ship (RED names + 10 HP pips)
    if (boardingActive && hazards?.boarding?.enemyShip) {
      const visibleEnemies = hazards.boarding.enemyShip.crew
        .filter(
          (en) =>
            !en.inBrig &&
            en.shipId === selfShipId &&
            en.x >= viewMinX - 80 &&
            en.x <= viewMaxX + 80 &&
            en.y >= viewMinY - 120 &&
            en.y <= viewMaxY + 80
        )
        .sort((a, b) => a.y - b.y);
      for (const en of visibleEnemies) {
        this.drawEnemyCrewUnit(ctx, en, time);
      }
      this.drawBoardingProjectiles(ctx, hazards.boarding.projectiles, selfShipId);
      if (hazards.boarding.deployables) {
        this.drawSmokeClouds(ctx, hazards.boarding.deployables, selfShipId, time);
      }
    }

    // 11. Orbiting navigation arrow around self toward selected room
    if (targetRoom && selfPlayer) {
      const brokenTask = repairRound?.tasks.find((t) => !t.fixed && t.roomId === targetRoom.id);
      const brokenSt = brokenTask ? REPAIR_STATION_MAP.get(brokenTask.stationId) : undefined;
      const tx = brokenSt ? brokenSt.x : targetRoom.waypointX;
      const ty = brokenSt ? brokenSt.y : targetRoom.waypointY;
      const dx = tx - selfPlayer.x;
      const dy = ty - selfPlayer.y;
      if (Math.hypot(dx, dy) > 85) {
        const ang = Math.atan2(dy, dx);
        ctx.save();
        ctx.translate(selfPlayer.x + Math.cos(ang) * 58, selfPlayer.y + Math.sin(ang) * 58);
        ctx.rotate(ang);
        ctx.fillStyle = brokenSt ? '#fbbf24' : '#38bdf8';
        ctx.strokeStyle = brokenSt ? '#451a03' : '#082f49';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(14, 0);
        ctx.lineTo(-9, -9);
        ctx.lineTo(-4, 0);
        ctx.lineTo(-9, 9);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }

    // 11.2 Pulsing violet arrow straight to Phòng Giam Cánh Tây when carrying a captured enemy!
    if (selfPlayer && selfPlayer.carryingEnemyId && !viewerIsDead) {
      const gx = selfShipId === 'enemy' ? SHIP_AIRLOCK.portalX : K8_BRIG_ZONE.centerX;
      const gy = selfShipId === 'enemy' ? SHIP_AIRLOCK.portalY : K8_BRIG_ZONE.centerY;
      const dx = gx - selfPlayer.x;
      const dy = gy - selfPlayer.y;
      if (Math.hypot(dx, dy) > 80) {
        const ang = Math.atan2(dy, dx);
        const pulse = 0.72 + Math.sin(time * 0.01) * 0.28;
        ctx.save();
        ctx.translate(selfPlayer.x + Math.cos(ang) * 78, selfPlayer.y + Math.sin(ang) * 78);
        ctx.rotate(ang);
        ctx.globalAlpha = pulse;
        ctx.fillStyle = '#c084fc';
        ctx.strokeStyle = '#3b0764';
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.moveTo(18, 0);
        ctx.lineTo(-10, -11);
        ctx.lineTo(-5, 0);
        ctx.lineTo(-10, 11);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      ctx.save();
      ctx.fillStyle = '#f5d0fe';
      ctx.font = 'bold 12px "Be Vietnam Pro", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        selfShipId === 'enemy' ? '→ Về cửa ra/vào tàu' : '→ Phòng Giam Cánh Tây',
        selfPlayer.x,
        selfPlayer.y - 54
      );
      ctx.restore();
    }

    // 11.5 Helpful pulsing beacon arrow toward Cửa ra/vào tàu during active boarding
    if (boardingActive && selfPlayer && !viewerIsDead) {
      const dAir = Math.hypot(SHIP_AIRLOCK.portalX - selfPlayer.x, SHIP_AIRLOCK.portalY - selfPlayer.y);
      if (selfShipId === 'k8' && dAir > 180) {
        const ang = Math.atan2(SHIP_AIRLOCK.portalY - selfPlayer.y, SHIP_AIRLOCK.portalX - selfPlayer.x);
        ctx.save();
        ctx.translate(selfPlayer.x + Math.cos(ang) * 72, selfPlayer.y + Math.sin(ang) * 72);
        ctx.rotate(ang);
        ctx.fillStyle = hazards?.boarding?.airlockOpen ? '#34d399' : '#f59e0b';
        ctx.strokeStyle = '#060a12';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(12, 0);
        ctx.lineTo(-8, -7);
        ctx.lineTo(-4, 0);
        ctx.lineTo(-8, 7);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }

    ctx.restore();

    // Subtle crimson warship atmospheric tint when standing aboard the full-size enemy ship
    if (boardingActive && selfShipId === 'enemy') {
      ctx.save();
      ctx.fillStyle = 'rgba(136, 19, 55, 0.14)';
      ctx.fillRect(0, 0, viewportW, viewportH);
      const borderPulse = 0.25 + 0.15 * Math.sin(time * 4);
      ctx.strokeStyle = `rgba(244, 63, 94, ${borderPulse})`;
      ctx.lineWidth = 8;
      ctx.strokeRect(4, 4, viewportW - 8, viewportH - 8);
      ctx.restore();
    }

    // Boarding space weather atmosphere (magnetic interference flicker / meteor sparks)
    const bWeather = hazards?.boarding?.weather;
    if (boardingActive && bWeather && Date.now() < bWeather.endsAt) {
      ctx.save();
      if (bWeather.kind === 'magnetic_interference') {
        const flick = Math.sin(time * 27) > 0.65 ? 0.32 : 0.08;
        ctx.fillStyle = `rgba(15, 23, 42, ${flick})`;
        ctx.fillRect(0, 0, viewportW, viewportH);
      } else if (bWeather.kind === 'meteor_shower') {
        ctx.strokeStyle = 'rgba(251, 146, 60, 0.45)';
        ctx.lineWidth = 2;
        for (let m = 0; m < 6; m++) {
          const px = ((time * 420 + m * 210) % (viewportW + 160)) - 80;
          const py = ((time * 260 + m * 145) % (viewportH + 160)) - 80;
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(px - 36, py - 22);
          ctx.stroke();
        }
      } else if (bWeather.kind === 'solar_flare') {
        ctx.fillStyle = `rgba(245, 158, 11, ${0.06 + 0.05 * Math.sin(time * 3)})`;
        ctx.fillRect(0, 0, viewportW, viewportH);
      }
      ctx.restore();
    }

    // Directional arrow around self pointing toward the newest active map ping
    const activePings = pruneExpiredPings(hazards?.pings, Date.now());
    if (activePings.length > 0 && selfPlayer && !viewerIsDead) {
      const latest = activePings[activePings.length - 1];
      const dx = latest.x - selfPlayer.x;
      const dy = latest.y - selfPlayer.y;
      if (Math.hypot(dx, dy) > 120) {
        const meta = MAP_PING_META[latest.kind];
        const ang = Math.atan2(dy, dx);
        const sx = viewportW / 2 + shakeX + Math.cos(ang) * Math.min(viewportW, viewportH) * 0.34;
        const sy = viewportH / 2 + shakeY + Math.sin(ang) * Math.min(viewportW, viewportH) * 0.34;
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(ang);
        ctx.fillStyle = meta.color;
        ctx.strokeStyle = '#060a12';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(13, 0);
        ctx.lineTo(-9, -8);
        ctx.lineTo(-4, 0);
        ctx.lineTo(-9, 8);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }

    // 24h Day / Night cycle ambient lighting tint
    if (hazards?.dayClock) {
      const tint = getDayNightTint(hazards.dayClock);
      if (tint.alpha > 0.005) {
        ctx.save();
        ctx.globalAlpha = tint.alpha;
        ctx.fillStyle = tint.color;
        ctx.fillRect(0, 0, viewportW, viewportH);
        ctx.restore();
      }
    }

    // Close-range & directional cone flashlight overlay during ship power outage (living players only)
    if (hazards?.powerOutage && selfPlayer && !viewerIsDead) {
      const selfScreenX = viewportW / 2 + shakeX + (selfPlayer.x - camX) * zoom;
      const selfScreenY = viewportH / 2 + shakeY + (selfPlayer.y - camY) * zoom;
      const profile = getFlashlightProfile(selfPlayer.inventory, hazards.upgrades, selfPlayer.specialty);
      const opticMul = getPersonalVisionMul(selfPlayer.personalUpgrades);
      const innerR = Math.max(70, profile.innerR * opticMul * zoom);
      const outerR = Math.max(115, profile.outerR * opticMul * zoom);

      ctx.save();
      if (profile.hasFlashlight) {
        // Offscreen-free soft cone mask using clip evenodd? Use layered dark overlay with lighter cone cutout via temp canvas fallback
        const grad = ctx.createRadialGradient(selfScreenX, selfScreenY, innerR * 0.3, selfScreenX, selfScreenY, outerR * 1.35);
        grad.addColorStop(0, 'rgba(2, 5, 12, 0)');
        grad.addColorStop(0.55, 'rgba(2, 5, 12, 0.32)');
        grad.addColorStop(0.85, 'rgba(2, 5, 12, 0.84)');
        grad.addColorStop(1, 'rgba(2, 5, 12, 0.94)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, viewportW, viewportH);

        // Bright directional beam cone along facing direction
        const coneLen = profile.coneLen * opticMul * zoom;
        const coneGrad = ctx.createRadialGradient(selfScreenX, selfScreenY, 8, selfScreenX, selfScreenY, coneLen);
        coneGrad.addColorStop(0, 'rgba(254, 249, 195, 0.28)');
        coneGrad.addColorStop(0.6, 'rgba(253, 224, 71, 0.14)');
        coneGrad.addColorStop(1, 'rgba(253, 224, 71, 0)');
        ctx.fillStyle = coneGrad;
        ctx.beginPath();
        ctx.moveTo(selfScreenX, selfScreenY);
        ctx.arc(selfScreenX, selfScreenY, coneLen, selfPlayer.facing - profile.coneHalfAngle, selfPlayer.facing + profile.coneHalfAngle);
        ctx.closePath();
        ctx.fill();
      } else {
        const grad = ctx.createRadialGradient(selfScreenX, selfScreenY, innerR * 0.25, selfScreenX, selfScreenY, outerR);
        grad.addColorStop(0, 'rgba(2, 5, 12, 0)');
        grad.addColorStop(0.52, 'rgba(2, 5, 12, 0.36)');
        grad.addColorStop(0.82, 'rgba(2, 5, 12, 0.9)');
        grad.addColorStop(1, 'rgba(2, 5, 12, 0.97)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, viewportW, viewportH);
      }

      const rim = ctx.createRadialGradient(selfScreenX, selfScreenY, innerR * 0.15, selfScreenX, selfScreenY, innerR);
      rim.addColorStop(0, profile.hasFlashlight ? 'rgba(254, 240, 138, 0.1)' : 'rgba(251, 191, 36, 0.06)');
      rim.addColorStop(1, 'rgba(251, 191, 36, 0)');
      ctx.fillStyle = rim;
      ctx.beginPath();
      ctx.arc(selfScreenX, selfScreenY, innerR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Subtle pulsing red/amber emergency edge glow when repair timer is low, power is out, night alert, or HP is critical
    const lowTimer = repairRound?.status === 'active' && repairRound.endsAt - Date.now() < 25000;
    const lowHp = Boolean(selfPlayer && !viewerIsDead && (selfPlayer.vitals?.hp ?? 100) < 35);
    const isNightAlert = hazards?.dayClock?.phase === 'night';
    if (lowTimer || hazards?.powerOutage || lowHp || isNightAlert) {
      const pulse = (Math.sin(time * (lowHp ? 6.5 : isNightAlert && !lowTimer ? 1.8 : 3.2)) + 1) * 0.5;
      const alpha = lowHp ? 0.18 + pulse * 0.18 : lowTimer || hazards?.powerOutage ? 0.07 + pulse * 0.09 : 0.045 + pulse * 0.04;
      const color = lowHp || lowTimer || hazards?.powerOutage ? '244, 63, 94' : '99, 102, 241';
      ctx.save();
      const edge = ctx.createRadialGradient(
        viewportW / 2,
        viewportH / 2,
        Math.min(viewportW, viewportH) * 0.32,
        viewportW / 2,
        viewportH / 2,
        Math.max(viewportW, viewportH) * 0.65
      );
      edge.addColorStop(0, `rgba(${color}, 0)`);
      edge.addColorStop(1, `rgba(${color}, ${alpha})`);
      ctx.fillStyle = edge;
      ctx.fillRect(0, 0, viewportW, viewportH);
      ctx.restore();
    }

    // Magnetic storm electromagnetic interference & flickering static overlay
    if (isMagneticStormActive(hazards?.voyage, Date.now())) {
      const flicker = 0.08 + ((Math.sin(time * 23) * Math.sin(time * 7.3) + 1) * 0.5) * 0.11;
      ctx.save();
      ctx.fillStyle = `rgba(124, 58, 237, ${flicker})`;
      ctx.fillRect(0, 0, viewportW, viewportH);
      ctx.fillStyle = `rgba(196, 181, 253, ${0.06 + (Math.sin(time * 19) + 1) * 0.04})`;
      const scanOffset = Math.floor((time * 180) % 24);
      for (let y = scanOffset; y < viewportH; y += 24) {
        if ((y / 24 + Math.floor(time * 10)) % 3 === 0) {
          ctx.fillRect(0, y, viewportW, 2);
        }
      }
      ctx.restore();
    }

    // Subtle screen-edge flash when shield blocks or asteroid impacts hull
    if (shieldFlash > 0.02) {
      ctx.save();
      ctx.strokeStyle = `rgba(34, 211, 238, ${Math.min(0.65, shieldFlash * 0.65)})`;
      ctx.lineWidth = 18;
      ctx.strokeRect(0, 0, viewportW, viewportH);
      ctx.restore();
    }
    if (impactShake > 0.04) {
      ctx.save();
      ctx.fillStyle = `rgba(244, 63, 94, ${Math.min(0.28, impactShake * 0.28)})`;
      ctx.fillRect(0, 0, viewportW, viewportH);
      ctx.restore();
    }
  }

  private drawAsteroids(
    ctx: CanvasRenderingContext2D,
    minX: number,
    maxX: number,
    minY: number,
    maxY: number
  ): void {
    for (const a of this.asteroids) {
      if (a.x + a.radius < minX || a.x - a.radius > maxX || a.y + a.radius < minY || a.y - a.radius > maxY) {
        continue;
      }
      ctx.save();
      ctx.translate(a.x, a.y);
      ctx.rotate(a.rot);
      ctx.fillStyle = a.shade;
      ctx.strokeStyle = '#26252a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      const n = a.points.length;
      for (let i = 0; i < n; i++) {
        const ang = (i / n) * Math.PI * 2;
        const rad = a.radius * a.points[i];
        if (i === 0) ctx.moveTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
        else ctx.lineTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Shaded craters
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.beginPath();
      ctx.arc(a.craterX * a.radius, a.craterY * a.radius, a.radius * 0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.1)';
      ctx.beginPath();
      ctx.arc(-a.radius * 0.26, -a.radius * 0.22, a.radius * 0.22, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawThrusterPlumes(ctx: CanvasRenderingContext2D, time: number): void {
    const drawPlume = (x: number, y: number, len: number, width: number, hue: 'orange' | 'amber') => {
      const flick = 0.88 + 0.14 * Math.sin(time * 22 + y * 0.05) + 0.08 * Math.cos(time * 37);
      const l = len * flick;
      const g = ctx.createLinearGradient(x, y, x - l, y);
      if (hue === 'orange') {
        g.addColorStop(0, 'rgba(255, 248, 224, 0.98)');
        g.addColorStop(0.28, 'rgba(251, 146, 60, 0.86)');
        g.addColorStop(0.68, 'rgba(234, 88, 12, 0.36)');
        g.addColorStop(1, 'rgba(234, 88, 12, 0)');
      } else {
        g.addColorStop(0, 'rgba(254, 243, 199, 0.92)');
        g.addColorStop(0.35, 'rgba(245, 158, 11, 0.72)');
        g.addColorStop(1, 'rgba(217, 119, 6, 0)');
      }
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(x, y - width / 2);
      ctx.quadraticCurveTo(x - l * 0.6, y - width * 0.22, x - l, y);
      ctx.quadraticCurveTo(x - l * 0.6, y + width * 0.22, x, y + width / 2);
      ctx.closePath();
      ctx.fill();
    };

    drawPlume(140, 1250, 320, 158, 'orange');
    drawPlume(140, 1730, 320, 158, 'orange');
    drawPlume(300, 340, 180, 96, 'amber');
    drawPlume(300, 2220, 180, 96, 'amber');

    // Trailing reactor embers
    for (const sp of this.sparks) {
      const a = Math.max(0, 1 - sp.life / sp.maxLife);
      ctx.globalAlpha = a * 0.85;
      ctx.fillStyle = '#fde68a';
      ctx.fillRect(sp.x, sp.y, sp.size, sp.size);
    }
    ctx.globalAlpha = 1;
  }

  private drawExteriorBeacons(
    ctx: CanvasRenderingContext2D,
    time: number,
    minX: number,
    maxX: number,
    minY: number,
    maxY: number
  ): void {
    const beacons = [
      { x: 1060 * SHIP_SCALE, y: 110 * SHIP_SCALE, color: '#ef4444' }, // Port North Red
      { x: 5020 * SHIP_SCALE, y: 110 * SHIP_SCALE, color: '#ef4444' },
      { x: 1060 * SHIP_SCALE, y: 2890 * SHIP_SCALE, color: '#22c55e' }, // Starboard South Green
      { x: 4200 * SHIP_SCALE, y: 3220 * SHIP_SCALE, color: '#22c55e' },
      { x: 5990 * SHIP_SCALE, y: 1520 * SHIP_SCALE, color: '#e0f2fe' }, // Bow White Strobe
    ];
    const blink = (Math.sin(time * 4.5) + 1) * 0.5;
    for (const b of beacons) {
      if (b.x < minX || b.x > maxX || b.y < minY || b.y > maxY) continue;
      ctx.fillStyle = b.color;
      ctx.globalAlpha = 0.25 + blink * 0.4;
      ctx.beginPath();
      ctx.arc(b.x, b.y, 14 + blink * 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.95;
      ctx.beginPath();
      ctx.arc(b.x, b.y, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  private drawHullExterior(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.scale(SHIP_SCALE, SHIP_SCALE);
    // External communications dishes & radiator fins behind armor hull
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(2700, 100);
    ctx.lineTo(2700, 40);
    ctx.moveTo(2900, 100);
    ctx.lineTo(2900, 62);
    ctx.stroke();
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.arc(2700, 36, 22, Math.PI * 0.2, Math.PI * 1.1);
    ctx.fill();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Heat-sink radiator fins along Stern flanks
    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 3;
    for (let fy = 1050; fy <= 1910; fy += 54) {
      ctx.fillRect(68, fy, 42, 24);
      ctx.strokeRect(68, fy, 42, 24);
    }

    // Main armored hull contour (sleek Horizontal Cruiser K-8 wrapping all 30 rooms)
    ctx.beginPath();
    ctx.moveTo(280, 100);
    ctx.lineTo(5040, 100);
    ctx.lineTo(5200, 100);
    ctx.lineTo(5860, 110);
    ctx.lineTo(5900, 1040);
    ctx.quadraticCurveTo(6050, 1520, 5900, 2000);
    ctx.lineTo(5860, 2870);
    ctx.lineTo(5200, 2880);
    ctx.lineTo(4220, 2880);
    ctx.lineTo(4160, 3220);
    ctx.lineTo(3320, 3220);
    ctx.lineTo(3240, 2880);
    ctx.lineTo(2580, 2880);
    ctx.lineTo(2480, 2360);
    ctx.lineTo(1040, 2360);
    ctx.lineTo(900, 2940);
    ctx.lineTo(280, 2940);
    ctx.lineTo(250, 2020);
    ctx.lineTo(120, 1960);
    ctx.lineTo(120, 1040);
    ctx.lineTo(250, 980);
    ctx.closePath();

    const hullGrad = ctx.createLinearGradient(0, 100, 0, 3240);
    hullGrad.addColorStop(0, '#222f42');
    hullGrad.addColorStop(0.5, '#172233');
    hullGrad.addColorStop(1, '#111a28');
    ctx.fillStyle = hullGrad;
    ctx.fill();

    ctx.lineWidth = 12;
    ctx.strokeStyle = '#3b4c63';
    ctx.stroke();

    // Inner clipped hull armor plates, rivets & painted racing stripe
    ctx.save();
    ctx.clip();

    // Armor panel seam lines + corner rivets
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.1)';
    ctx.lineWidth = 2;
    for (let x = 200; x < WORLD_WIDTH; x += 220) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, WORLD_HEIGHT);
      ctx.stroke();
    }
    for (let y = 200; y < WORLD_HEIGHT; y += 220) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(WORLD_WIDTH, y);
      ctx.stroke();
    }

    // Subtle rivets along armor grid intersections
    ctx.fillStyle = 'rgba(203, 213, 225, 0.18)';
    for (let x = 200; x < WORLD_WIDTH; x += 220) {
      for (let y = 200; y < WORLD_HEIGHT; y += 220) {
        ctx.fillRect(x + 8, y + 8, 4, 4);
        ctx.fillRect(x - 12, y + 8, 4, 4);
        ctx.fillRect(x + 8, y - 12, 4, 4);
      }
    }

    // Industrial amber-slate exterior wing markings
    ctx.fillStyle = 'rgba(245, 158, 11, 0.14)';
    ctx.fillRect(320, 180, 560, 26);
    ctx.fillRect(320, 2694, 560, 26);

    // Subtle exterior "K-8" hull stencil near bow wings
    ctx.fillStyle = 'rgba(148, 163, 184, 0.14)';
    ctx.font = '700 84px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('K-8', 3560, 895);
    ctx.fillText('K-8', 3560, 2065);

    // Engine nozzle housings
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 6;
    const nozzles = [
      [110, 1125, 56, 170],
      [110, 1605, 56, 170],
      [290, 405, 52, 110],
      [290, 2385, 52, 110],
    ];
    for (const [nx, ny, nw, nh] of nozzles) {
      ctx.fillRect(nx, ny, nw, nh);
      ctx.strokeRect(nx, ny, nw, nh);
      // Nozzle ribs
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 2;
      for (let ry = ny + 22; ry < ny + nh - 12; ry += 22) {
        ctx.beginPath();
        ctx.moveTo(nx + 4, ry);
        ctx.lineTo(nx + nw - 4, ry);
        ctx.stroke();
      }
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 6;
    }

    ctx.restore();
    ctx.restore();
  }

  private drawWalkableShellWalls(ctx: CanvasRenderingContext2D): void {
    const wallThick = 20;
    // Outer deep shadow bevel framing all interiors
    ctx.fillStyle = '#080e19';
    for (const c of CORRIDORS) {
      ctx.fillRect(c.x - wallThick, c.y - wallThick, c.w + wallThick * 2, c.h + wallThick * 2);
    }
    for (const d of DOORWAYS) {
      ctx.fillRect(d.x - wallThick, d.y - wallThick, d.w + wallThick * 2, d.h + wallThick * 2);
    }
    for (const r of ROOMS) {
      ctx.fillRect(r.x - wallThick, r.y - wallThick, r.w + wallThick * 2, r.h + wallThick * 2);
    }

    // Thick metallic bulkhead wall cap rim
    ctx.fillStyle = '#1b2738';
    for (const c of CORRIDORS) {
      ctx.fillRect(c.x - 10, c.y - 10, c.w + 20, c.h + 20);
    }
    for (const d of DOORWAYS) {
      ctx.fillRect(d.x - 10, d.y - 10, d.w + 20, d.h + 20);
    }
    for (const r of ROOMS) {
      ctx.fillRect(r.x - 12, r.y - 12, r.w + 24, r.h + 24);
      // Colored accent trim line on room outer bulkhead
      ctx.strokeStyle = r.wallTrim;
      ctx.lineWidth = 4;
      ctx.globalAlpha = 0.65;
      ctx.strokeRect(r.x - 10, r.y - 10, r.w + 20, r.h + 20);
      ctx.globalAlpha = 1;
    }
  }

  private drawCorridors(ctx: CanvasRenderingContext2D): void {
    for (const c of CORRIDORS) {
      ctx.fillStyle = '#293444';
      ctx.fillRect(c.x, c.y, c.w, c.h);

      // Subtle grate deck paneling
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.42)';
      ctx.lineWidth = 2;
      if (c.w > c.h) {
        for (let x = c.x + 80; x < c.x + c.w; x += 80) {
          ctx.beginPath();
          ctx.moveTo(x, c.y);
          ctx.lineTo(x, c.y + c.h);
          ctx.stroke();
        }
        // Recessed floor grating strip
        ctx.fillStyle = '#212b3a';
        ctx.fillRect(c.x, c.y + c.h / 2 - 30, c.w, 60);
        // Fine grate ticks
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.1)';
        ctx.lineWidth = 2;
        for (let x = c.x + 12; x < c.x + c.w; x += 24) {
          ctx.beginPath();
          ctx.moveTo(x, c.y + c.h / 2 - 26);
          ctx.lineTo(x, c.y + c.h / 2 + 26);
          ctx.stroke();
        }
        // Center walkway dashed guide line
        ctx.strokeStyle = 'rgba(226, 232, 240, 0.2)';
        ctx.setLineDash([28, 22]);
        ctx.beginPath();
        ctx.moveTo(c.x + 20, c.y + c.h / 2);
        ctx.lineTo(c.x + c.w - 20, c.y + c.h / 2);
        ctx.stroke();
        ctx.setLineDash([]);

        // Side conduit pipes along corridor walls
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.35)'; // power pipe
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(c.x + 16, c.y + 12);
        ctx.lineTo(c.x + c.w - 16, c.y + 12);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(45, 212, 191, 0.3)'; // O2/coolant pipe
        ctx.beginPath();
        ctx.moveTo(c.x + 16, c.y + c.h - 12);
        ctx.lineTo(c.x + c.w - 16, c.y + c.h - 12);
        ctx.stroke();

        // Bulkhead wall sconce light mounts every 260px
        for (let lx = c.x + 120; lx < c.x + c.w - 80; lx += 260) {
          ctx.fillStyle = '#e2e8f0';
          ctx.fillRect(lx - 10, c.y + 2, 20, 5);
          ctx.fillRect(lx - 10, c.y + c.h - 7, 20, 5);
        }
      } else {
        for (let y = c.y + 80; y < c.y + c.h; y += 80) {
          ctx.beginPath();
          ctx.moveTo(c.x, y);
          ctx.lineTo(c.x + c.w, y);
          ctx.stroke();
        }
        ctx.fillStyle = '#212b3a';
        ctx.fillRect(c.x + c.w / 2 - 26, c.y, 52, c.h);
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.1)';
        ctx.lineWidth = 2;
        for (let y = c.y + 12; y < c.y + c.h; y += 24) {
          ctx.beginPath();
          ctx.moveTo(c.x + c.w / 2 - 22, y);
          ctx.lineTo(c.x + c.w / 2 + 22, y);
          ctx.stroke();
        }
        ctx.strokeStyle = 'rgba(226, 232, 240, 0.2)';
        ctx.setLineDash([28, 22]);
        ctx.beginPath();
        ctx.moveTo(c.x + c.w / 2, c.y + 20);
        ctx.lineTo(c.x + c.w / 2, c.y + c.h - 20);
        ctx.stroke();
        ctx.setLineDash([]);

        // Side vertical pipes
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.28)';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(c.x + 10, c.y + 16);
        ctx.lineTo(c.x + 10, c.y + c.h - 16);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.28)';
        ctx.beginPath();
        ctx.moveTo(c.x + c.w - 10, c.y + 16);
        ctx.lineTo(c.x + c.w - 10, c.y + c.h - 16);
        ctx.stroke();
      }
    }

    // Center Spawn Hub compass medallion (center_spine just north of Phòng khách)
    ctx.save();
    ctx.scale(SHIP_SCALE, SHIP_SCALE);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
    ctx.beginPath();
    ctx.arc(3030, 1540, 68, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(3030, 1540, 64, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([10, 8]);
    ctx.beginPath();
    ctx.arc(3030, 1540, 50, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(186, 230, 253, 0.72)';
    ctx.font = '700 20px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('K-8', 3030, 1540);

    // Subtle corridor directional signs painted on floor
    ctx.fillStyle = 'rgba(203, 213, 225, 0.26)';
    ctx.font = '700 14px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('HÀNH LANG BẮC', 2000, 780);
    ctx.fillText('HÀNH LANG BẮC', 4000, 780);
    ctx.fillText('HÀNH LANG NAM', 2000, 2200);
    ctx.fillText('HÀNH LANG NAM', 4000, 2200);
    ctx.fillText('TRỤC ĐIỀU KHIỂN →', 4250, 1540);
    ctx.fillText('← ĐỘNG CƠ CHÍNH', 1750, 1540);
    ctx.restore();
  }

  private drawRoomsBase(ctx: CanvasRenderingContext2D): void {
    for (const r of ROOMS) {
      ctx.fillStyle = r.floorBase;
      ctx.fillRect(r.x, r.y, r.w, r.h);

      // Floor panel tiles + subtle checkerboard depth
      const tile = 64;
      for (let x = r.x; x < r.x + r.w; x += tile) {
        for (let y = r.y; y < r.y + r.h; y += tile) {
          const w = Math.min(tile, r.x + r.w - x);
          const h = Math.min(tile, r.y + r.h - y);
          const alt = (Math.floor((x - r.x) / tile) + Math.floor((y - r.y) / tile)) % 2 === 0;
          if (alt) {
            ctx.fillStyle = 'rgba(255,255,255,0.025)';
            ctx.fillRect(x, y, w, h);
          }
          ctx.strokeStyle = r.floorAccent;
          ctx.lineWidth = 1.5;
          ctx.strokeRect(x, y, w, h);
        }
      }

      // Room-specific floor artwork
      this.drawRoomFloorDetail(ctx, r);

      // 2.5D top-down interior wall drop shadow along North & West edges
      const topSh = ctx.createLinearGradient(0, r.y, 0, r.y + 34);
      topSh.addColorStop(0, 'rgba(0,0,0,0.42)');
      topSh.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = topSh;
      ctx.fillRect(r.x, r.y, r.w, 34);

      const leftSh = ctx.createLinearGradient(r.x, 0, r.x + 28, 0);
      leftSh.addColorStop(0, 'rgba(0,0,0,0.34)');
      leftSh.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = leftSh;
      ctx.fillRect(r.x, r.y, 28, r.h);

      // Crisp corner bracket rivets inside each room
      ctx.strokeStyle = r.wallTrim;
      ctx.globalAlpha = 0.45;
      ctx.lineWidth = 3;
      const b = 22;
      ctx.beginPath();
      ctx.moveTo(r.x + 8, r.y + 8 + b);
      ctx.lineTo(r.x + 8, r.y + 8);
      ctx.lineTo(r.x + 8 + b, r.y + 8);
      ctx.moveTo(r.x + r.w - 8 - b, r.y + 8);
      ctx.lineTo(r.x + r.w - 8, r.y + 8);
      ctx.lineTo(r.x + r.w - 8, r.y + 8 + b);
      ctx.moveTo(r.x + 8, r.y + r.h - 8 - b);
      ctx.lineTo(r.x + 8, r.y + r.h - 8);
      ctx.lineTo(r.x + 8 + b, r.y + r.h - 8);
      ctx.moveTo(r.x + r.w - 8 - b, r.y + r.h - 8);
      ctx.lineTo(r.x + r.w - 8, r.y + r.h - 8);
      ctx.lineTo(r.x + r.w - 8, r.y + r.h - 8 - b);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  private drawRoomFloorDetail(ctx: CanvasRenderingContext2D, r: RoomDef): void {
    switch (r.id) {
      case 'lounge': {
        // Grand 4-door hub woven rug & cross walkway runner connecting N/S/E/W!
        ctx.fillStyle = 'rgba(20, 184, 166, 0.14)';
        ctx.fillRect(r.x + r.w / 2 - 52, r.y + 4, 104, r.h - 8);
        ctx.fillRect(r.x + 4, r.y + r.h / 2 - 46, r.w - 8, 92);

        // Ornamental oval center carpet
        ctx.fillStyle = '#334d47';
        ctx.strokeStyle = '#5eead4';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(r.x + r.w / 2, r.y + r.h / 2, 118, 86, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 0.45;
        ctx.stroke();
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(r.x + r.w / 2, r.y + r.h / 2, 100, 70, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
        break;
      }

      case 'dining':
        // Warm terracotta kitchen tile strip along north wall
        ctx.fillStyle = '#47362c';
        ctx.fillRect(r.x + 16, r.y + 16, r.w - 32, 92);
        ctx.strokeStyle = 'rgba(251, 146, 60, 0.25)';
        ctx.lineWidth = 3;
        ctx.strokeRect(r.x + 16, r.y + 16, r.w - 32, 92);
        break;

      case 'dorm':
        // Soft indigo carpets under bunk wings
        ctx.fillStyle = 'rgba(99, 102, 241, 0.12)';
        this.roundRect(ctx, r.x + 28, r.y + 24, 246, 166, 12);
        ctx.fill();
        this.roundRect(ctx, r.x + 306, r.y + 24, 246, 166, 12);
        ctx.fill();
        break;

      case 'medbay':
        // Medical cross emblem on clean clinic floor + perimeter mint border
        ctx.strokeStyle = 'rgba(14, 165, 233, 0.28)';
        ctx.lineWidth = 4;
        ctx.strokeRect(r.x + 22, r.y + 22, r.w - 44, r.h - 44);
        ctx.fillStyle = 'rgba(14, 165, 233, 0.18)';
        ctx.fillRect(r.x + r.w / 2 - 22, r.y + 92, 44, 128);
        ctx.fillRect(r.x + r.w / 2 - 64, r.y + 134, 128, 44);
        break;

      case 'restroom':
        // Ceramic mosaic drain grate in center
        ctx.fillStyle = '#8fa6b0';
        ctx.fillRect(r.x + r.w / 2 - 24, r.y + 150, 48, 48);
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 2;
        for (let gx = r.x + r.w / 2 - 16; gx < r.x + r.w / 2 + 24; gx += 8) {
          ctx.beginPath();
          ctx.moveTo(gx, r.y + 154);
          ctx.lineTo(gx, r.y + 194);
          ctx.stroke();
        }
        break;

      case 'zen_oxygen':
        // Wooden boardwalk deck border around mossy botanical sanctuary
        ctx.fillStyle = '#3b2e24';
        ctx.fillRect(r.x + 12, r.y + 12, r.w - 24, r.h - 24);
        ctx.fillStyle = '#204231';
        this.roundRect(ctx, r.x + 34, r.y + 34, r.w - 68, r.h - 68, 22);
        ctx.fill();
        ctx.strokeStyle = '#4ade80';
        ctx.globalAlpha = 0.25;
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.globalAlpha = 1;
        break;

      case 'electrical':
      case 'main_engine':
      case 'aux_engine_1':
      case 'aux_engine_2':
      case 'aux_engine_3':
        // Industrial yellow/orange hazard border stripes
        this.drawHazardRect(
          ctx,
          r.x + 20,
          r.y + 20,
          r.w - 40,
          r.h - 40,
          r.id === 'electrical' ? '#eab308' : '#f97316'
        );
        break;

      case 'armory':
        ctx.strokeStyle = 'rgba(239, 68, 68, 0.32)';
        ctx.lineWidth = 4;
        ctx.setLineDash([20, 10]);
        ctx.strokeRect(r.x + 24, r.y + 24, r.w - 48, r.h - 48);
        ctx.setLineDash([]);
        break;

      case 'map_room':
        // Glowing cyan radial floor compass lines radiating from holo table
        ctx.strokeStyle = 'rgba(34, 211, 238, 0.16)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(r.x + r.w / 2, r.y + 158, 130, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(r.x + r.w / 2, r.y + 158, 195, 0, Math.PI * 2);
        ctx.stroke();
        break;

      case 'shields':
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.22)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(r.x + r.w / 2, r.y + 170, 118, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(r.x + r.w / 2, r.y + 170, 152, 0, Math.PI * 2);
        ctx.stroke();
        break;

      case 'helm':
        // Stepped bridge command deck markings + radial navigation arc
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.18)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(r.x + 340, r.y + r.h / 2, 260, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(r.x + 340, r.y + r.h / 2, 180, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = 'rgba(56, 189, 248, 0.08)';
        ctx.beginPath();
        ctx.arc(r.x + 340, r.y + r.h / 2, 110, 0, Math.PI * 2);
        ctx.fill();
        break;

      case 'turret':
        // Concentric targeting reticle rings on floor
        ctx.strokeStyle = 'rgba(244, 63, 94, 0.28)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(r.x + r.w / 2, r.y + 280, 145, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(r.x + r.w / 2, r.y + 280, 108, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(r.x + r.w / 2 - 165, r.y + 280);
        ctx.lineTo(r.x + r.w / 2 + 165, r.y + 280);
        ctx.moveTo(r.x + r.w / 2, r.y + 115);
        ctx.lineTo(r.x + r.w / 2, r.y + 425);
        ctx.stroke();
        break;

      case 'bio_lab':
        ctx.strokeStyle = 'rgba(16, 185, 129, 0.28)';
        ctx.lineWidth = 3;
        ctx.strokeRect(r.x + 24, r.y + 24, r.w - 48, r.h - 48);
        ctx.fillStyle = 'rgba(16, 185, 129, 0.1)';
        ctx.beginPath();
        ctx.arc(r.x + 220, r.y + 230, 88, 0, Math.PI * 2);
        ctx.fill();
        break;

      case 'cargo_bay':
        this.drawHazardRect(ctx, r.x + 22, r.y + 22, r.w - 44, r.h - 44, '#f59e0b');
        break;

      case 'hydroponics':
        ctx.fillStyle = 'rgba(34, 197, 94, 0.11)';
        this.roundRect(ctx, r.x + 24, r.y + 24, r.w - 48, r.h - 48, 18);
        ctx.fill();
        ctx.strokeStyle = 'rgba(74, 222, 128, 0.28)';
        ctx.lineWidth = 3;
        ctx.stroke();
        break;

      case 'gym':
        // Soft purple workout mat in center
        ctx.fillStyle = 'rgba(168, 85, 247, 0.16)';
        this.roundRect(ctx, r.x + 195, r.y + 135, 190, 145, 16);
        ctx.fill();
        ctx.strokeStyle = 'rgba(192, 132, 252, 0.35)';
        ctx.lineWidth = 3;
        ctx.stroke();
        break;

      case 'comms':
        ctx.strokeStyle = 'rgba(6, 182, 212, 0.2)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(r.x + r.w / 2, r.y + 205, 110, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(r.x + r.w / 2, r.y + 205, 170, 0, Math.PI * 2);
        ctx.stroke();
        break;

      case 'asteroid_collector':
        this.drawHazardRect(ctx, r.x + 26, r.y + 26, r.w - 52, r.h - 52, '#f97316');
        ctx.fillStyle = 'rgba(249, 115, 22, 0.1)';
        this.roundRect(ctx, r.x + 60, r.y + 110, 150, 180, 14);
        ctx.fill();
        break;

      case 'supply_dock':
        this.drawHazardRect(ctx, r.x + 24, r.y + 24, r.w - 48, r.h - 48, '#38bdf8');
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.26)';
        ctx.lineWidth = 3;
        ctx.setLineDash([12, 10]);
        ctx.strokeRect(r.x + 180, r.y + 90, 220, 160);
        ctx.setLineDash([]);
        break;

      case 'ore_refinery':
        this.drawHazardRect(ctx, r.x + 24, r.y + 24, r.w - 48, r.h - 48, '#fbbf24');
        ctx.fillStyle = 'rgba(251, 191, 36, 0.1)';
        ctx.beginPath();
        ctx.arc(r.x + 170, r.y + 170, 92, 0, Math.PI * 2);
        ctx.fill();
        break;

      case 'observatory':
        ctx.strokeStyle = 'rgba(129, 140, 248, 0.28)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(r.x + r.w / 2, r.y + r.h / 2, 130, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(r.x + r.w / 2, r.y + r.h / 2, 72, 0, Math.PI * 2);
        ctx.stroke();
        break;

      case 'sleep_bay':
        ctx.fillStyle = 'rgba(129, 140, 248, 0.08)';
        this.roundRect(ctx, r.x + 28, r.y + 28, r.w - 56, r.h - 56, 16);
        ctx.fill();
        ctx.strokeStyle = 'rgba(165, 180, 252, 0.22)';
        ctx.lineWidth = 2.5;
        ctx.strokeRect(r.x + 48, r.y + 62, r.w - 96, r.h - 124);
        break;

      case 'robotics_bay':
        this.drawHazardRect(ctx, r.x + 24, r.y + 24, r.w - 48, r.h - 48, '#f59e0b');
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.24)';
        ctx.lineWidth = 3;
        ctx.strokeRect(r.x + 165, r.y + 115, 250, 175);
        break;

      case 'navigation_archive':
        ctx.fillStyle = 'rgba(56, 189, 248, 0.07)';
        this.roundRect(ctx, r.x + 30, r.y + 30, r.w - 60, r.h - 60, 12);
        ctx.fill();
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.22)';
        ctx.lineWidth = 2;
        for (let lineY = r.y + 88; lineY < r.y + r.h - 60; lineY += 56) {
          ctx.beginPath();
          ctx.moveTo(r.x + 60, lineY);
          ctx.lineTo(r.x + r.w - 60, lineY);
          ctx.stroke();
        }
        break;

      case 'water_plant':
        this.drawHazardRect(ctx, r.x + 24, r.y + 24, r.w - 48, r.h - 48, '#06b6d4');
        ctx.fillStyle = 'rgba(34, 211, 238, 0.1)';
        ctx.beginPath();
        ctx.arc(r.x + 170, r.y + 190, 86, 0, Math.PI * 2);
        ctx.arc(r.x + 390, r.y + 190, 86, 0, Math.PI * 2);
        ctx.fill();
        break;

      case 'shuttle_bay':
        this.drawHazardRect(ctx, r.x + 24, r.y + 24, r.w - 48, r.h - 48, '#a78bfa');
        ctx.strokeStyle = 'rgba(167, 139, 250, 0.34)';
        ctx.lineWidth = 3;
        ctx.setLineDash([16, 10]);
        ctx.strokeRect(r.x + 120, r.y + 85, r.w - 240, r.h - 170);
        ctx.setLineDash([]);
        break;

      case 'career_hall':
        this.drawHazardRect(ctx, r.x + 24, r.y + 24, r.w - 48, r.h - 48, '#38bdf8');
        ctx.fillStyle = 'rgba(56, 189, 248, 0.08)';
        ctx.beginPath();
        ctx.arc(r.x + r.w / 2, r.y + r.h / 2, 110, 0, Math.PI * 2);
        ctx.fill();
        break;
    }
  }

  private drawHazardRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    color: string
  ): void {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.28;
    ctx.lineWidth = 5;
    ctx.setLineDash([18, 12]);
    ctx.strokeRect(x, y, w, h);
    ctx.setLineDash([]);
    ctx.restore();
  }

  private drawDoorwayThresholds(ctx: CanvasRenderingContext2D): void {
    for (const d of DOORWAYS) {
      ctx.fillStyle = '#334155';
      ctx.fillRect(d.x, d.y, d.w, d.h);
      const room = ROOM_MAP.get(d.roomId);
      const trim = room ? room.wallTrim : '#94a3b8';

      // Ribbed metal threshold plates
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.45)';
      ctx.lineWidth = 2;
      if (d.orientation === 'v') {
        for (let py = d.y + 14; py < d.y + d.h; py += 16) {
          ctx.beginPath();
          ctx.moveTo(d.x + 12, py);
          ctx.lineTo(d.x + d.w - 12, py);
          ctx.stroke();
        }
        // Steel side bulkhead jambs + green unlocked keypad indicator
        ctx.fillStyle = '#1e293b';
        ctx.strokeStyle = '#64748b';
        ctx.fillRect(d.x, d.y + 8, 14, d.h - 16);
        ctx.fillRect(d.x + d.w - 14, d.y + 8, 14, d.h - 16);
        ctx.strokeRect(d.x, d.y + 8, 14, d.h - 16);
        ctx.strokeRect(d.x + d.w - 14, d.y + 8, 14, d.h - 16);
        ctx.fillStyle = '#34d399';
        ctx.fillRect(d.x + 4, d.y + d.h / 2 - 6, 6, 12);
        ctx.fillRect(d.x + d.w - 10, d.y + d.h / 2 - 6, 6, 12);
        // Glowing room-coded door rail
        ctx.fillStyle = trim;
        ctx.globalAlpha = 0.78;
        ctx.fillRect(d.x + 16, d.y + d.h / 2 - 2.5, d.w - 32, 5);
        ctx.globalAlpha = 1;
      } else {
        for (let px = d.x + 14; px < d.x + d.w; px += 16) {
          ctx.beginPath();
          ctx.moveTo(px, d.y + 12);
          ctx.lineTo(px, d.y + d.h - 12);
          ctx.stroke();
        }
        ctx.fillStyle = '#1e293b';
        ctx.strokeStyle = '#64748b';
        ctx.fillRect(d.x + 8, d.y, d.w - 16, 14);
        ctx.fillRect(d.x + 8, d.y + d.h - 14, d.w - 16, 14);
        ctx.strokeRect(d.x + 8, d.y, d.w - 16, 14);
        ctx.strokeRect(d.x + 8, d.y + d.h - 14, d.w - 16, 14);
        ctx.fillStyle = '#34d399';
        ctx.fillRect(d.x + d.w / 2 - 6, d.y + 4, 12, 6);
        ctx.fillRect(d.x + d.w / 2 - 6, d.y + d.h - 10, 12, 6);
        ctx.fillStyle = trim;
        ctx.globalAlpha = 0.78;
        ctx.fillRect(d.x + d.w / 2 - 2.5, d.y + 16, 5, d.h - 32);
        ctx.globalAlpha = 1;
      }
    }
  }

  private drawFloorConduitsAndCables(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Thick copper coolant pipes in Main Engine feeding twin reactors
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.moveTo(358, 1200);
    ctx.lineTo(358, 1700);
    ctx.moveTo(465, 1200);
    ctx.lineTo(585, 1200);
    ctx.moveTo(465, 1700);
    ctx.lineTo(585, 1700);
    ctx.stroke();

    // Thick insulated power cables in Electrical room
    ctx.strokeStyle = '#ca8a04';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(1285, 345);
    ctx.lineTo(1285, 425);
    ctx.moveTo(1655, 345);
    ctx.lineTo(1655, 425);
    ctx.moveTo(1340, 285);
    ctx.lineTo(1600, 285);
    ctx.stroke();

    // Cyan energy conduits in Shields room
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(2770, 1780);
    ctx.lineTo(2686, 1855);
    ctx.moveTo(2950, 1780);
    ctx.lineTo(3034, 1855);
    ctx.stroke();

    // Data lines under Map Room holo-table
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.38)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(2715, 1118);
    ctx.lineTo(2627, 1049);
    ctx.moveTo(2945, 1118);
    ctx.lineTo(3032, 1049);
    ctx.stroke();

    // Ammo feed belts in Turret room
    ctx.strokeStyle = '#78716c';
    ctx.lineWidth = 10;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(2672, 2588);
    ctx.lineTo(2760, 2565);
    ctx.moveTo(2985, 2588);
    ctx.lineTo(2900, 2565);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.restore();
  }

  private drawStaticProps(ctx: CanvasRenderingContext2D): void {
    for (const p of PROPS) {
      this.drawProp(ctx, p);
    }
  }

  private drawProp(ctx: CanvasRenderingContext2D, p: ShipProp): void {
    ctx.save();
    if (p.solid) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
      this.roundRect(ctx, p.x + 5, p.y + 7, p.w, p.h, 8);
      ctx.fill();
    }

    switch (p.kind) {
      case 'table_dining':
        // Cushioned stools around table
        for (let sx = p.x + 22; sx < p.x + p.w - 10; sx += 38) {
          ctx.fillStyle = '#7c2d12';
          ctx.strokeStyle = '#431407';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(sx, p.y - 9, 10, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(sx, p.y + p.h + 9, 10, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        // Rich wood-grain table with runner
        ctx.fillStyle = '#b45309';
        ctx.strokeStyle = '#78350f';
        ctx.lineWidth = 3;
        this.roundRect(ctx, p.x, p.y, p.w, p.h, 10);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = 'rgba(255, 237, 213, 0.16)';
        ctx.fillRect(p.x + 6, p.y + p.h / 2 - 12, p.w - 12, 24);
        // Plates, food & mugs
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        ctx.arc(p.x + 28, p.y + 24, 10, 0, Math.PI * 2);
        ctx.arc(p.x + p.w - 28, p.y + p.h - 24, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#22c55e';
        ctx.beginPath();
        ctx.arc(p.x + 28, p.y + 24, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath();
        ctx.arc(p.x + p.w - 28, p.y + p.h - 24, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(p.x + 54, p.y + 22, 4.5, 0, Math.PI * 2);
        ctx.arc(p.x + p.w - 54, p.y + p.h - 22, 4.5, 0, Math.PI * 2);
        ctx.fill();
        break;

      case 'counter_galley':
        ctx.fillStyle = '#64748b';
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 3;
        this.roundRect(ctx, p.x, p.y, p.w, p.h, 6);
        ctx.fill();
        ctx.stroke();
        // Stove burners
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(p.x + 12, p.y + 10, 52, 36);
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(p.x + 26, p.y + 20, 6, 0, Math.PI * 2);
        ctx.arc(p.x + 50, p.y + 20, 6, 0, Math.PI * 2);
        ctx.arc(p.x + 26, p.y + 36, 5, 0, Math.PI * 2);
        ctx.arc(p.x + 50, p.y + 36, 5, 0, Math.PI * 2);
        ctx.fill();
        // Stainless sink
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(p.x + 76, p.y + 11, 44, 34);
        ctx.fillStyle = '#7dd3fc';
        ctx.fillRect(p.x + 82, p.y + 17, 32, 22);
        // Coffee brewer
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(p.x + 132, p.y + 12, 30, 32);
        ctx.fillStyle = '#92400e';
        ctx.beginPath();
        ctx.arc(p.x + 147, p.y + 32, 7, 0, Math.PI * 2);
        ctx.fill();
        break;

      case 'sofa_lounge':
        ctx.fillStyle = '#115e59';
        ctx.strokeStyle = '#042f2e';
        ctx.lineWidth = 3;
        this.roundRect(ctx, p.x, p.y, p.w, p.h, 12);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#0f766e';
        this.roundRect(ctx, p.x + 8, p.y + 6, p.w - 16, Math.min(18, p.h * 0.28), 6);
        ctx.fill();
        ctx.fillStyle = '#14b8a6';
        this.roundRect(ctx, p.x + 12, p.y + 20, (p.w - 30) / 2, p.h - 28, 6);
        ctx.fill();
        this.roundRect(ctx, p.x + 18 + (p.w - 30) / 2, p.y + 20, (p.w - 30) / 2, p.h - 28, 6);
        ctx.fill();
        ctx.fillStyle = '#fbbf24';
        this.roundRect(ctx, p.x + p.w - 30, p.y + 12, 16, 14, 4);
        ctx.fill();
        break;

      case 'coffee_table':
        ctx.fillStyle = '#7c2d12';
        ctx.strokeStyle = '#431407';
        ctx.lineWidth = 3;
        this.roundRect(ctx, p.x, p.y, p.w, p.h, 12);
        ctx.fill();
        ctx.stroke();
        // Coffee mugs & magazine
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        ctx.arc(p.x + 18, p.y + 16, 5, 0, Math.PI * 2);
        ctx.arc(p.x + p.w - 18, p.y + p.h - 14, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(p.x + 30, p.y + 12, 18, 22);
        break;

      case 'plant_pot': {
        const cx = p.x + p.w / 2;
        const cy = p.y + p.h / 2;
        const pr = Math.max(12, Math.min(p.w, p.h) * 0.44);
        ctx.fillStyle = '#9a3412';
        ctx.strokeStyle = '#7c2d12';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cy, pr, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#15803d';
        for (let i = 0; i < 6; i++) {
          const ang = (i * Math.PI) / 3;
          ctx.beginPath();
          ctx.arc(cx + Math.cos(ang) * (pr * 0.48), cy + Math.sin(ang) * (pr * 0.48), pr * 0.4, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#4ade80';
        ctx.beginPath();
        ctx.arc(cx, cy, pr * 0.32, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      case 'bunk_bed':
        ctx.fillStyle = '#334155';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 3;
        this.roundRect(ctx, p.x, p.y, p.w, p.h, 8);
        ctx.fill();
        ctx.stroke();
        // Ladder rails on side
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(p.x + p.w - 6, p.y + 18);
        ctx.lineTo(p.x + p.w - 6, p.y + 52);
        ctx.stroke();
        // Mattress + duvet + pillow + fold crease
        ctx.fillStyle = '#e2e8f0';
        this.roundRect(ctx, p.x + 8, p.y + 8, p.w - 16, p.h - 16, 6);
        ctx.fill();
        ctx.fillStyle = '#4f46e5';
        this.roundRect(ctx, p.x + 8, p.y + 44, p.w - 16, p.h - 52, 4);
        ctx.fill();
        ctx.fillStyle = '#6366f1';
        ctx.fillRect(p.x + 8, p.y + 44, p.w - 16, 12);
        ctx.fillStyle = '#f8fafc';
        this.roundRect(ctx, p.x + 16, p.y + 14, p.w - 32, 24, 6);
        ctx.fill();
        if (p.label) {
          ctx.fillStyle = 'rgba(255,255,255,0.85)';
          ctx.font = '700 13px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          ctx.fillText(p.label, p.x + p.w / 2, p.y + p.h - 22);
        }
        break;

      case 'locker_bank':
        ctx.fillStyle = '#475569';
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 2.5;
        ctx.fillRect(p.x, p.y, p.w, p.h);
        ctx.strokeRect(p.x, p.y, p.w, p.h);
        for (let lx = p.x; lx < p.x + p.w; lx += 26) {
          ctx.beginPath();
          ctx.moveTo(lx, p.y);
          ctx.lineTo(lx, p.y + p.h);
          ctx.stroke();
          // Vent slots & handle
          ctx.fillStyle = '#1e293b';
          ctx.fillRect(lx + 6, p.y + 6, 14, 3);
          ctx.fillRect(lx + 6, p.y + 12, 14, 3);
          ctx.fillStyle = '#94a3b8';
          ctx.fillRect(lx + 19, p.y + 20, 3, 8);
        }
        break;

      case 'med_bed':
        ctx.fillStyle = '#94a3b8';
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 3;
        this.roundRect(ctx, p.x, p.y, p.w, p.h, 8);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        this.roundRect(ctx, p.x + 8, p.y + 10, p.w - 16, p.h - 20, 6);
        ctx.fill();
        ctx.fillStyle = '#0ea5e9';
        this.roundRect(ctx, p.x + 8, p.y + 62, p.w - 16, p.h - 72, 4);
        ctx.fill();
        ctx.fillStyle = '#e0f2fe';
        this.roundRect(ctx, p.x + 18, p.y + 16, p.w - 36, 24, 6);
        ctx.fill();
        break;

      case 'med_cabinet':
        ctx.fillStyle = '#f8fafc';
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 2.5;
        ctx.fillRect(p.x, p.y, p.w, p.h);
        ctx.strokeRect(p.x, p.y, p.w, p.h);
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(p.x + p.w / 2 - 4, p.y + 10, 8, 24);
        ctx.fillRect(p.x + p.w / 2 - 12, p.y + 18, 24, 8);
        break;

      case 'toilet_stall':
        ctx.fillStyle = '#94a3b8';
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 3;
        ctx.fillRect(p.x, p.y, p.w, p.h);
        ctx.strokeRect(p.x, p.y, p.w, p.h);
        // Inner tiled stall floor
        ctx.fillStyle = '#dbeafe';
        ctx.fillRect(p.x + 8, p.y + 8, p.w - 16, p.h - 16);
        // Ceramic toilet tank + bowl
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 2;
        ctx.fillRect(p.x + p.w / 2 - 20, p.y + 20, 40, 22);
        ctx.strokeRect(p.x + p.w / 2 - 20, p.y + 20, 40, 22);
        ctx.beginPath();
        ctx.ellipse(p.x + p.w / 2, p.y + p.h * 0.56, 21, 28, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Stall lock plate
        ctx.fillStyle = '#334155';
        ctx.fillRect(p.x + 12, p.y + p.h - 8, p.w - 24, 8);
        break;

      case 'sink_counter':
        ctx.fillStyle = '#e2e8f0';
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 2.5;
        this.roundRect(ctx, p.x, p.y, p.w, p.h, 6);
        ctx.fill();
        ctx.stroke();
        // Mirror strip glow
        ctx.fillStyle = '#bae6fd';
        ctx.fillRect(p.x + (p.x < 2100 ? 4 : p.w - 9), p.y + 10, 5, p.h - 20);
        // Basins & faucets
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(p.x + p.w / 2, p.y + 38, 12, 0, Math.PI * 2);
        ctx.arc(p.x + p.w / 2, p.y + p.h - 38, 12, 0, Math.PI * 2);
        ctx.fill();
        break;

      case 'helm_console':
        ctx.fillStyle = '#1e293b';
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 3.5;
        this.roundRect(ctx, p.x, p.y, p.w, p.h, 24);
        ctx.fill();
        ctx.stroke();
        // Multiple angled glowing flight displays
        ctx.fillStyle = '#0284c7';
        ctx.fillRect(p.x + 26, p.y + 42, 38, 120);
        ctx.fillRect(p.x + 26, p.y + p.h - 162, 38, 120);
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(p.x + 26, p.y + p.h / 2 - 58, 46, 116);
        // Throttle levers & control stick accents
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(p.x + 88, p.y + p.h / 2 - 36, 18, 10);
        ctx.fillRect(p.x + 88, p.y + p.h / 2 + 26, 18, 10);
        ctx.fillStyle = '#22c55e';
        for (let b = 0; b < 5; b++) {
          ctx.fillRect(p.x + 92, p.y + 64 + b * 18, 8, 8);
          ctx.fillRect(p.x + 92, p.y + p.h - 144 + b * 18, 8, 8);
        }
        break;

      case 'pilot_chair':
        ctx.fillStyle = '#334155';
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 2.5;
        this.roundRect(ctx, p.x, p.y, p.w, p.h, 12);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(p.x + 12, p.y + 10, 34, 40);
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(p.x + 6, p.y + 14, 6, 32);
        break;

      case 'map_console':
      case 'pipe_console':
      case 'shield_console':
      case 'armory_desk':
        ctx.fillStyle = '#243040';
        ctx.strokeStyle =
          p.kind === 'shield_console'
            ? '#38bdf8'
            : p.kind === 'armory_desk'
            ? '#ef4444'
            : p.kind === 'pipe_console'
            ? '#f59e0b'
            : '#22d3ee';
        ctx.lineWidth = 2.5;
        this.roundRect(ctx, p.x, p.y, p.w, p.h, 8);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#0b1320';
        ctx.fillRect(p.x + 10, p.y + 10, p.w - 20, p.h - 20);
        // Tiny screen chart lines
        ctx.fillStyle = ctx.strokeStyle;
        ctx.globalAlpha = 0.65;
        ctx.fillRect(p.x + 16, p.y + 16, (p.w - 32) * 0.45, 5);
        ctx.fillRect(p.x + 16, p.y + 26, (p.w - 32) * 0.72, 4);
        ctx.globalAlpha = 1;
        break;

      case 'ammo_crate':
        ctx.fillStyle = '#44403c';
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 2.5;
        this.roundRect(ctx, p.x, p.y, p.w, p.h, 6);
        ctx.fill();
        ctx.stroke();
        // Diagonal tactical strap bands
        ctx.fillStyle = '#292524';
        ctx.fillRect(p.x + 14, p.y + 2, 10, p.h - 4);
        ctx.fillRect(p.x + p.w - 24, p.y + 2, 10, p.h - 4);
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(p.x + p.w / 2 - 8, p.y + p.h / 2 - 3, 16, 6);
        break;

      case 'weapon_rack':
        ctx.fillStyle = '#1c1917';
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 2.5;
        this.roundRect(ctx, p.x, p.y, p.w, p.h, 6);
        ctx.fill();
        ctx.stroke();
        // Crisp blaster/rifle silhouettes
        for (let rx = p.x + 18; rx < p.x + p.w - 20; rx += 32) {
          ctx.fillStyle = '#64748b';
          ctx.fillRect(rx, p.y + 10, 7, p.h - 20);
          ctx.fillStyle = '#334155';
          ctx.fillRect(rx - 3, p.y + 24, 13, 10);
          ctx.fillStyle = '#ef4444';
          ctx.fillRect(rx + 2, p.y + 12, 3, 4);
        }
        break;

      case 'elec_panel':
        ctx.fillStyle = '#3f3f46';
        ctx.strokeStyle = '#eab308';
        ctx.lineWidth = 3;
        this.roundRect(ctx, p.x, p.y, p.w, p.h, 6);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#18181b';
        ctx.fillRect(p.x + 12, p.y + 12, p.w - 24, p.h - 24);
        // Breaker switches & colored indicator LEDs
        ctx.fillStyle = '#facc15';
        ctx.fillRect(p.x + 20, p.y + 20, 14, 8);
        ctx.fillRect(p.x + p.w - 34, p.y + 20, 14, 8);
        ctx.fillStyle = '#22c55e';
        ctx.fillRect(p.x + 20, p.y + 34, 8, 8);
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(p.x + 34, p.y + 34, 8, 8);
        break;

      case 'o2_tank':
        ctx.fillStyle = '#0f766e';
        ctx.strokeStyle = '#5eead4';
        ctx.lineWidth = 3;
        this.roundRect(ctx, p.x, p.y, p.w, p.h, 24);
        ctx.fill();
        ctx.stroke();
        // Pressurized glass gauge bar
        ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
        ctx.fillRect(p.x + p.w / 2 - 14, p.y + 16, 28, p.h - 32);
        ctx.fillStyle = '#5eead4';
        ctx.globalAlpha = 0.35;
        ctx.fillRect(p.x + p.w / 2 - 12, p.y + 28, 24, p.h - 46);
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#ccfbf1';
        ctx.font = '700 14px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('O₂', p.x + p.w / 2, p.y + p.h / 2);
        break;

      case 'zen_tree': {
        const cx = p.x + p.w / 2;
        const cy = p.y + p.h / 2;
        // Soil bed ring
        ctx.fillStyle = '#422006';
        ctx.beginPath();
        ctx.arc(cx, cy, 41, 0, Math.PI * 2);
        ctx.fill();
        // Layered botanical canopy
        ctx.fillStyle = '#14532d';
        ctx.beginPath();
        ctx.arc(cx, cy, 37, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#15803d';
        ctx.beginPath();
        ctx.arc(cx - 10, cy - 8, 24, 0, Math.PI * 2);
        ctx.arc(cx + 12, cy + 6, 22, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#4ade80';
        ctx.beginPath();
        ctx.arc(cx - 6, cy - 12, 12, 0, Math.PI * 2);
        ctx.fill();
        // Tiny white zen blossoms
        ctx.fillStyle = '#fce7f3';
        ctx.beginPath();
        ctx.arc(cx + 14, cy - 12, 4, 0, Math.PI * 2);
        ctx.arc(cx - 16, cy + 12, 3.5, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      case 'zen_stone':
        ctx.fillStyle = '#94a3b8';
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(p.x + p.w / 2, p.y + p.h / 2, p.w / 2, p.h / 2, 0.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        break;

      case 'bio_tank':
        ctx.fillStyle = '#0f2f2b';
        ctx.strokeStyle = '#10b981';
        ctx.lineWidth = 3;
        this.roundRect(ctx, p.x, p.y, p.w, p.h, 24);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = 'rgba(16, 185, 129, 0.38)';
        this.roundRect(ctx, p.x + 12, p.y + 14, p.w - 24, p.h - 28, 16);
        ctx.fill();
        ctx.fillStyle = '#6ee7b7';
        ctx.beginPath();
        ctx.arc(p.x + p.w * 0.42, p.y + p.h * 0.38, 7, 0, Math.PI * 2);
        ctx.arc(p.x + p.w * 0.62, p.y + p.h * 0.64, 5, 0, Math.PI * 2);
        ctx.fill();
        break;

      case 'cargo_crate':
        ctx.fillStyle = '#573b22';
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 3;
        this.roundRect(ctx, p.x, p.y, p.w, p.h, 8);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.45)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(p.x + 10, p.y + 10);
        ctx.lineTo(p.x + p.w - 10, p.y + p.h - 10);
        ctx.moveTo(p.x + p.w - 10, p.y + 10);
        ctx.lineTo(p.x + 10, p.y + p.h - 10);
        ctx.stroke();
        break;

      case 'hydro_bed':
        ctx.fillStyle = '#334155';
        ctx.strokeStyle = '#4ade80';
        ctx.lineWidth = 3;
        this.roundRect(ctx, p.x, p.y, p.w, p.h, 10);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#14532d';
        ctx.fillRect(p.x + 10, p.y + 12, p.w - 20, p.h - 24);
        ctx.fillStyle = '#4ade80';
        for (let ry = p.y + 28; ry < p.y + p.h - 18; ry += 32) {
          for (let rx = p.x + 28; rx < p.x + p.w - 18; rx += 32) {
            ctx.beginPath();
            ctx.arc(rx, ry, 10, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        break;

      case 'gym_rack':
        ctx.fillStyle = '#1e1b2e';
        ctx.strokeStyle = '#a855f7';
        ctx.lineWidth = 3;
        this.roundRect(ctx, p.x, p.y, p.w, p.h, 10);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(p.x + 14, p.y + 26, p.w - 28, 7);
        ctx.fillRect(p.x + 14, p.y + p.h - 33, p.w - 28, 7);
        ctx.fillStyle = '#475569';
        ctx.fillRect(p.x + 10, p.y + 16, 12, 27);
        ctx.fillRect(p.x + p.w - 22, p.y + 16, 12, 27);
        ctx.fillRect(p.x + 10, p.y + p.h - 43, 12, 27);
        ctx.fillRect(p.x + p.w - 22, p.y + p.h - 43, 12, 27);
        break;

      case 'comms_dish': {
        const cx = p.x + p.w / 2;
        const cy = p.y + p.h / 2;
        ctx.fillStyle = '#1e293b';
        ctx.strokeStyle = '#06b6d4';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(cx, cy, p.w * 0.46, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = '#67e8f9';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cy, p.w * 0.28, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#22d3ee';
        ctx.beginPath();
        ctx.arc(cx, cy, 8, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      case 'mining_rig': {
        ctx.fillStyle = '#292524';
        ctx.strokeStyle = '#f97316';
        ctx.lineWidth = 3;
        this.roundRect(ctx, p.x, p.y, p.w, p.h, 10);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fb923c';
        ctx.fillRect(p.x + 10, p.y + 10, p.w - 20, 12);
        ctx.fillStyle = '#44403c';
        ctx.beginPath();
        ctx.arc(p.x + p.w * 0.5, p.y + p.h * 0.6, Math.min(p.w, p.h) * 0.26, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fdba74';
        ctx.lineWidth = 2;
        ctx.stroke();
        break;
      }

      case 'supply_beacon': {
        const cx = p.x + p.w / 2;
        const cy = p.y + p.h / 2;
        ctx.fillStyle = '#0f172a';
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 3;
        this.roundRect(ctx, p.x, p.y, p.w, p.h, 14);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = '#7dd3fc';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cy, Math.min(p.w, p.h) * 0.3, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(cx, cy, 8, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      case 'refinery_furnace': {
        ctx.fillStyle = '#1f2937';
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 3;
        this.roundRect(ctx, p.x, p.y, p.w, p.h, 14);
        ctx.fill();
        ctx.stroke();
        const grad = ctx.createRadialGradient(
          p.x + p.w / 2,
          p.y + p.h / 2,
          6,
          p.x + p.w / 2,
          p.y + p.h / 2,
          Math.max(p.w, p.h) * 0.45
        );
        grad.addColorStop(0, '#fef08a');
        grad.addColorStop(0.55, '#f59e0b');
        grad.addColorStop(1, '#78350f');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(p.x + p.w / 2, p.y + p.h / 2, Math.min(p.w, p.h) * 0.32, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      default:
        break;
    }
    ctx.restore();
  }

  private drawAmbientLightPools(ctx: CanvasRenderingContext2D): void {
    const specs: { roomId: RoomId; r: number; c: string; dx?: number; dy?: number }[] = [
      { roomId: 'main_engine', r: 210, c: 'rgba(251, 146, 60, 0.16)', dy: -250 },
      { roomId: 'main_engine', r: 210, c: 'rgba(251, 146, 60, 0.16)', dy: 250 },
      { roomId: 'zen_oxygen', r: 220, c: 'rgba(52, 211, 153, 0.14)' },
      { roomId: 'map_room', r: 210, c: 'rgba(34, 211, 238, 0.14)' },
      { roomId: 'shields', r: 200, c: 'rgba(56, 189, 248, 0.15)' },
      { roomId: 'helm', r: 280, c: 'rgba(56, 189, 248, 0.14)' },
      { roomId: 'lounge', r: 190, c: 'rgba(251, 191, 36, 0.08)' },
      { roomId: 'bio_lab', r: 210, c: 'rgba(16, 185, 129, 0.14)' },
      { roomId: 'cargo_bay', r: 200, c: 'rgba(245, 158, 11, 0.11)' },
      { roomId: 'hydroponics', r: 210, c: 'rgba(74, 222, 128, 0.13)' },
      { roomId: 'gym', r: 200, c: 'rgba(168, 85, 247, 0.13)' },
      { roomId: 'comms', r: 210, c: 'rgba(6, 182, 212, 0.14)' },
      { roomId: 'asteroid_collector', r: 200, c: 'rgba(249, 115, 22, 0.14)' },
      { roomId: 'supply_dock', r: 200, c: 'rgba(56, 189, 248, 0.14)' },
      { roomId: 'ore_refinery', r: 210, c: 'rgba(251, 191, 36, 0.15)' },
      { roomId: 'dorm', r: 190, c: 'rgba(129, 140, 248, 0.13)' },
      { roomId: 'observatory', r: 210, c: 'rgba(129, 140, 248, 0.16)' },
      { roomId: 'sleep_bay', r: 220, c: 'rgba(165, 180, 252, 0.15)' },
      { roomId: 'robotics_bay', r: 210, c: 'rgba(245, 158, 11, 0.14)' },
      { roomId: 'navigation_archive', r: 210, c: 'rgba(56, 189, 248, 0.14)' },
      { roomId: 'water_plant', r: 210, c: 'rgba(6, 182, 212, 0.15)' },
      { roomId: 'shuttle_bay', r: 210, c: 'rgba(167, 139, 250, 0.15)' },
      { roomId: 'career_hall', r: 215, c: 'rgba(56, 189, 248, 0.15)' },
    ];
    ctx.save();
    for (const spec of specs) {
      const room = ROOM_MAP.get(spec.roomId);
      if (!room) continue;
      const lx = room.x + room.w / 2 + (spec.dx ?? 0) * SHIP_SCALE;
      const ly = room.y + room.h / 2 + (spec.dy ?? 0) * SHIP_SCALE;
      const lr = spec.r * SHIP_SCALE;
      const g = ctx.createRadialGradient(lx, ly, 12 * SHIP_SCALE, lx, ly, lr);
      g.addColorStop(0, spec.c);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(lx, ly, lr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawFloorLabels(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const r of ROOMS) {
      ctx.font = '700 20px "Be Vietnam Pro", sans-serif';
      const ly =
        r.id === 'helm'
          ? r.y + 62
          : r.id === 'main_engine'
          ? r.y + 64
          : r.id === 'lounge'
          ? r.y + 132
          : r.y + 28;
      ctx.fillStyle = r.labelColor;
      ctx.strokeStyle = r.id === 'medbay' || r.id === 'restroom' ? 'rgba(255,255,255,0.75)' : 'rgba(6,10,18,0.88)';
      ctx.lineWidth = 5;
      ctx.lineJoin = 'round';
      ctx.globalAlpha = r.id === 'medbay' || r.id === 'restroom' ? 0.94 : 0.88;
      ctx.strokeText(r.name, r.x + r.w / 2, ly);
      ctx.fillText(r.name, r.x + r.w / 2, ly);
    }
    ctx.restore();
  }

  private drawPanoramicWindows(
    ctx: CanvasRenderingContext2D,
    time: number,
    minX: number,
    maxX: number,
    minY: number,
    maxY: number
  ): void {
    const helm = ROOM_MAP.get('helm');
    if (
      helm &&
      maxX >= helm.x &&
      minX <= helm.x + helm.w + 180 * SHIP_SCALE &&
      maxY >= helm.y &&
      minY <= helm.y + helm.h
    ) {
      const bx = (helm.x + helm.w) / SHIP_SCALE - 70;
      const byTop = (helm.y + 80 * SHIP_SCALE) / SHIP_SCALE;
      const byBot = (helm.y + helm.h - 80 * SHIP_SCALE) / SHIP_SCALE;
      const byMid = (byTop + byBot) / 2;
      const rx = (helm.x + helm.w * 0.5) / SHIP_SCALE;
      ctx.save();
      ctx.scale(SHIP_SCALE, SHIP_SCALE);
      // Multi-pane curved glass canopy frame
      ctx.beginPath();
      ctx.moveTo(bx, byTop);
      ctx.quadraticCurveTo(bx + 160, byMid, bx, byBot);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 9;
      ctx.stroke();

      ctx.fillStyle = 'rgba(14, 165, 233, 0.14)';
      ctx.beginPath();
      ctx.moveTo(bx - 30, byTop);
      ctx.quadraticCurveTo(bx + 130, byMid, bx - 30, byBot);
      ctx.lineTo(bx, byBot);
      ctx.quadraticCurveTo(bx + 160, byMid, bx, byTop);
      ctx.closePath();
      ctx.fill();

      // Structural canopy ribs
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(bx - 25, byMid - 180);
      ctx.lineTo(bx + 50, byMid - 180);
      ctx.moveTo(bx - 25, byMid + 180);
      ctx.lineTo(bx + 50, byMid + 180);
      ctx.stroke();

      // Live rotating bridge radar sweep
      const sweepAng = (time * 0.9) % (Math.PI * 2);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(rx, byMid);
      ctx.lineTo(rx + Math.cos(sweepAng) * 230, byMid + Math.sin(sweepAng) * 230);
      ctx.stroke();
      ctx.restore();
    }

    const turret = ROOM_MAP.get('turret');
    if (
      turret &&
      maxX >= turret.x &&
      minX <= turret.x + turret.w &&
      maxY >= turret.y &&
      minY <= turret.y + turret.h
    ) {
      ctx.save();
      ctx.strokeStyle = 'rgba(244, 63, 94, 0.72)';
      ctx.lineWidth = 6 * SHIP_SCALE;
      ctx.beginPath();
      ctx.moveTo(turret.x + 110 * SHIP_SCALE, turret.y + turret.h - 24 * SHIP_SCALE);
      ctx.lineTo(turret.x + turret.w - 110 * SHIP_SCALE, turret.y + turret.h - 24 * SHIP_SCALE);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawRoomLiveAccents(
    ctx: CanvasRenderingContext2D,
    time: number,
    minX: number,
    maxX: number,
    minY: number,
    maxY: number
  ): void {
    // Live ECG heart-rate monitor pulse inside Phòng khám
    const medbay = ROOM_MAP.get('medbay');
    if (
      medbay &&
      maxX >= medbay.x &&
      minX <= medbay.x + medbay.w &&
      maxY >= medbay.y &&
      minY <= medbay.y + medbay.h
    ) {
      const mx = medbay.x + 54 * SHIP_SCALE;
      const my = medbay.y + 114 * SHIP_SCALE;
      ctx.save();
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(mx, my, 78, 26);
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 2;
      ctx.beginPath();
      const phase = time * 4;
      for (let i = 0; i <= 26; i++) {
        const px = mx + 4 + i * 2.7;
        const p = ((i * 0.25 - phase) % 1 + 1) % 1;
        let py = my + 14;
        if (p > 0.42 && p < 0.5) py -= 9;
        else if (p >= 0.5 && p < 0.56) py += 6;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.restore();
    }

    // Electric arc flicker jumping between twin coils in Phòng điện
    const electrical = ROOM_MAP.get('electrical');
    if (
      electrical &&
      maxX >= electrical.x &&
      minX <= electrical.x + electrical.w &&
      maxY >= electrical.y &&
      minY <= electrical.y + electrical.h
    ) {
      if (Math.sin(time * 24) > 0.35) {
        const ax = electrical.x;
        const ay = electrical.y + 110 * SHIP_SCALE;
        ctx.save();
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(ax + 160 * SHIP_SCALE, ay);
        ctx.lineTo(ax + 230 * SHIP_SCALE, ay - 10 + Math.sin(time * 43) * 14);
        ctx.lineTo(ax + 290 * SHIP_SCALE, ay + 6 + Math.cos(time * 31) * 12);
        ctx.lineTo(ax + 360 * SHIP_SCALE, ay - 8 + Math.sin(time * 29) * 12);
        ctx.lineTo(ax + 420 * SHIP_SCALE, ay);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  private drawAnimatedProps(
    ctx: CanvasRenderingContext2D,
    time: number,
    players: PlayerState[],
    minX: number,
    maxX: number,
    minY: number,
    maxY: number
  ): void {
    for (const p of PROPS) {
      if (p.x + p.w + 40 < minX || p.x - 40 > maxX || p.y + p.h + 40 < minY || p.y - 40 > maxY) {
        continue;
      }
      const cx = p.x + p.w / 2;
      const cy = p.y + p.h / 2;

      switch (p.kind) {
        case 'main_reactor': {
          const pulse = 0.78 + 0.22 * Math.sin(time * 3.5);
          ctx.fillStyle = '#291c18';
          ctx.strokeStyle = '#ea580c';
          ctx.lineWidth = 6;
          ctx.beginPath();
          ctx.arc(cx, cy, p.w * 0.48, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = `rgba(251, 146, 60, ${0.42 + pulse * 0.36})`;
          ctx.beginPath();
          ctx.arc(cx, cy, p.w * 0.32, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = '#fef3c7';
          ctx.beginPath();
          ctx.arc(cx, cy, p.w * 0.14 * (0.9 + pulse * 0.15), 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = '#fed7aa';
          ctx.lineWidth = 4;
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(time * 0.9);
          for (let i = 0; i < 4; i++) {
            ctx.beginPath();
            ctx.arc(0, 0, p.w * 0.38, i * (Math.PI / 2), i * (Math.PI / 2) + 0.75);
            ctx.stroke();
          }
          ctx.restore();
          break;
        }

        case 'aux_turbine': {
          ctx.fillStyle = '#29221e';
          ctx.strokeStyle = '#d97706';
          ctx.lineWidth = 4;
          this.roundRect(ctx, p.x, p.y, p.w, p.h, 12);
          ctx.fill();
          ctx.stroke();

          const r = Math.min(p.w, p.h) * 0.38;
          ctx.save();
          ctx.translate(cx, cy);
          ctx.strokeStyle = 'rgba(245, 158, 11, 0.3)';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(0, 0, r + 4, 0, Math.PI * 2);
          ctx.stroke();
          ctx.rotate(time * 2.2);
          ctx.strokeStyle = '#fbbf24';
          ctx.lineWidth = 6;
          for (let i = 0; i < 3; i++) {
            const ang = (i * Math.PI * 2) / 3;
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(Math.cos(ang) * r, Math.sin(ang) * r);
            ctx.stroke();
          }
          ctx.fillStyle = '#fde68a';
          ctx.beginPath();
          ctx.arc(0, 0, 11, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
          break;
        }

        case 'zen_pond': {
          ctx.fillStyle = '#0e7490';
          ctx.strokeStyle = '#34d399';
          ctx.lineWidth = 4;
          this.roundRect(ctx, p.x, p.y, p.w, p.h, 32);
          ctx.fill();
          ctx.stroke();

          const rip = (time * 0.45) % 1;
          ctx.strokeStyle = `rgba(167, 243, 208, ${1 - rip})`;
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.ellipse(cx, cy, 18 + rip * 44, 12 + rip * 30, 0, 0, Math.PI * 2);
          ctx.stroke();

          ctx.fillStyle = '#22c55e';
          ctx.beginPath();
          ctx.arc(p.x + 42, p.y + 42, 13, 0.2, Math.PI * 2 - 0.2);
          ctx.lineTo(p.x + 42, p.y + 42);
          ctx.fill();
          ctx.beginPath();
          ctx.arc(p.x + p.w - 44, p.y + p.h - 38, 12, 0.8, Math.PI * 2 + 0.3);
          ctx.lineTo(p.x + p.w - 44, p.y + p.h - 38);
          ctx.fill();

          // Blooming pink lotus
          ctx.fillStyle = '#f9a8d4';
          for (let bi = 0; bi < 5; bi++) {
            const ba = (bi * Math.PI * 2) / 5 + time * 0.25;
            ctx.beginPath();
            ctx.arc(p.x + 42 + Math.cos(ba) * 5, p.y + 42 + Math.sin(ba) * 5, 3.8, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.fillStyle = '#fde047';
          ctx.beginPath();
          ctx.arc(p.x + 42, p.y + 42, 2.5, 0, Math.PI * 2);
          ctx.fill();
          break;
        }

        case 'elec_coil': {
          const glow = 0.65 + 0.35 * Math.sin(time * 9 + p.x);
          ctx.fillStyle = '#27272a';
          ctx.strokeStyle = '#eab308';
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.arc(cx, cy, p.w * 0.46, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          ctx.strokeStyle = `rgba(250, 204, 21, ${glow})`;
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.arc(cx, cy, p.w * 0.28, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = '#fef08a';
          ctx.beginPath();
          ctx.arc(cx, cy, 8, 0, Math.PI * 2);
          ctx.fill();
          break;
        }

        case 'shield_core': {
          const pulse = 0.7 + 0.3 * Math.sin(time * 2.8);
          ctx.fillStyle = '#0f2537';
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 4;
          this.roundRect(ctx, p.x, p.y, p.w, p.h, 24);
          ctx.fill();
          ctx.stroke();

          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(-time * 0.8);
          ctx.strokeStyle = `rgba(125, 211, 252, ${pulse})`;
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          for (let i = 0; i < 6; i++) {
            const ang = (i * Math.PI) / 3;
            const px = Math.cos(ang) * 44;
            const py = Math.sin(ang) * 44;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.stroke();
          ctx.rotate(time * 1.9);
          ctx.strokeStyle = 'rgba(224, 242, 254, 0.72)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(0, 0, 28, 0, Math.PI * 1.25);
          ctx.stroke();
          ctx.fillStyle = 'rgba(56, 189, 248, 0.55)';
          ctx.beginPath();
          ctx.arc(0, 0, 18, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
          break;
        }

        case 'turret_mount': {
          ctx.fillStyle = '#1e293b';
          ctx.strokeStyle = '#f43f5e';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(cx, cy, 74, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          // Bolt ring around turret mount
          ctx.fillStyle = '#64748b';
          for (let i = 0; i < 8; i++) {
            const ba = (i * Math.PI) / 4;
            ctx.beginPath();
            ctx.arc(cx + Math.cos(ba) * 62, cy + Math.sin(ba) * 62, 4, 0, Math.PI * 2);
            ctx.fill();
          }

          const aim = Math.PI / 2 + Math.sin(time * 0.7) * 0.65;
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(aim);
          ctx.fillStyle = '#475569';
          ctx.fillRect(16, -20, 72, 13);
          ctx.fillRect(16, 7, 72, 13);
          ctx.fillStyle = '#fda4af';
          ctx.fillRect(82, -18, 8, 9);
          ctx.fillRect(82, 9, 8, 9);
          ctx.fillStyle = '#e11d48';
          ctx.beginPath();
          ctx.arc(0, 0, 28, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
          break;
        }

        case 'med_scanner': {
          ctx.fillStyle = '#64748b';
          ctx.strokeStyle = '#0ea5e9';
          ctx.lineWidth = 4;
          this.roundRect(ctx, p.x, p.y, p.w, p.h, 28);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#0f172a';
          ctx.beginPath();
          ctx.arc(cx, cy, 42, 0, Math.PI * 2);
          ctx.fill();
          const scanY = cy - 28 + ((time * 36) % 56);
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(cx - 28, scanY);
          ctx.lineTo(cx + 28, scanY);
          ctx.stroke();
          break;
        }

        case 'holo_table': {
          ctx.fillStyle = '#0b1e2d';
          ctx.strokeStyle = '#22d3ee';
          ctx.lineWidth = 4;
          this.roundRect(ctx, p.x, p.y, p.w, p.h, 14);
          ctx.fill();
          ctx.stroke();

          // Live miniature blueprint of Tàu K-8
          const mx = p.x + 16;
          const my = p.y + 14;
          const mw = p.w - 32;
          const mh = p.h - 28;
          ctx.fillStyle = 'rgba(34, 211, 238, 0.28)';
          for (const rm of ROOMS) {
            const rx = mx + (rm.x / WORLD_WIDTH) * mw;
            const ry = my + (rm.y / WORLD_HEIGHT) * mh;
            const rw = Math.max(2, (rm.w / WORLD_WIDTH) * mw);
            const rh = Math.max(2, (rm.h / WORLD_HEIGHT) * mh);
            ctx.fillRect(rx, ry, rw, rh);
          }
          // Animated holo scanline
          const scanX = mx + ((time * 38) % mw);
          ctx.strokeStyle = 'rgba(103, 232, 249, 0.55)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(scanX, my);
          ctx.lineTo(scanX, my + mh);
          ctx.stroke();

          for (const pl of players) {
            const px = mx + (pl.x / WORLD_WIDTH) * mw;
            const py = my + (pl.y / WORLD_HEIGHT) * mh;
            ctx.fillStyle = SUIT_MAP.get(pl.colorId)?.primary ?? '#fff';
            ctx.beginPath();
            ctx.arc(px, py, 3.2, 0, Math.PI * 2);
            ctx.fill();
          }
          break;
        }
      }
    }
  }

  private drawO2Motes(
    ctx: CanvasRenderingContext2D,
    minX: number,
    maxX: number,
    minY: number,
    maxY: number
  ): void {
    if (maxX < 1180 || minX > 1700 || maxY < 1610 || minY > 1940) return;
    ctx.save();
    for (const m of this.o2Motes) {
      const mx = m.x + Math.sin(m.phase) * 8;
      ctx.fillStyle = 'rgba(110, 231, 183, 0.62)';
      ctx.fillRect(mx - m.radius, m.y - m.radius, m.radius * 2, m.radius * 2);
    }
    ctx.restore();
  }

  private drawShieldEnvelope(
    ctx: CanvasRenderingContext2D,
    time: number,
    hazards: ShipHazardState | null,
    shieldFlash: number,
    viewMinX: number,
    viewMaxX: number,
    viewMinY: number,
    viewMaxY: number
  ): void {
    if (!hazards || hazards.shieldHitsLeft <= 0) return;
    // Skip expensive giant ellipse rasterization when the camera is deep inside the ship hull
    if (
      shieldFlash <= 0.02 &&
      viewMinX > 260 &&
      viewMaxX < 4140 &&
      viewMinY > 240 &&
      viewMaxY < 3340
    ) {
      return;
    }
    const layers = Math.max(0, hazards.shieldLayers);
    const pulse = 0.5 + 0.5 * Math.sin(time * 2.2);
    ctx.save();
    for (let i = 0; i < layers; i++) {
      const rx = 2240 + i * 36;
      const ry = 1790 + i * 32;
      const alpha = (0.18 + pulse * 0.09 + shieldFlash * 0.35) * (1 - i * 0.16);
      ctx.strokeStyle = `rgba(56, 189, 248, ${Math.min(0.88, alpha)})`;
      ctx.lineWidth = i === 0 ? 5 : 3;
      ctx.beginPath();
      ctx.ellipse(2210, 1800, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawVirusNestsAndZombies(
    ctx: CanvasRenderingContext2D,
    time: number,
    hazards: ShipHazardState | null,
    nearestTarget: { kind: 'nest' | 'zombie'; id: string } | null,
    minX: number,
    maxX: number,
    minY: number,
    maxY: number
  ): void {
    const outbreak = hazards?.outbreak;
    if (!outbreak || (!outbreak.active && outbreak.nests.length === 0 && outbreak.zombies.length === 0)) {
      return;
    }

    ctx.save();
    // 1. Pulsing bio-hazard Virus Nests
    for (const nest of outbreak.nests) {
      if (nest.x + 120 < minX || nest.x - 120 > maxX || nest.y + 120 < minY || nest.y - 120 > maxY) {
        continue;
      }
      const pulse = (Math.sin(time * 4.2 + nest.x * 0.02) + 1) * 0.5;
      const isNear = nearestTarget?.kind === 'nest' && nearestTarget.id === nest.id;
      const lv = nest.level ?? 1;
      const dangerRatio = Math.min(1, (lv - 1) / 9);
      const nestRadius = 22 + dangerRatio * 10;
      const nestColor = lv >= 8 ? '#ef4444' : lv >= 5 ? '#f59e0b' : '#a3e635';
      const nestPuddleColor =
        lv >= 8
          ? `rgba(239, 68, 68, ${0.18 + pulse * 0.14})`
          : lv >= 5
          ? `rgba(245, 158, 11, ${0.18 + pulse * 0.12})`
          : `rgba(132, 204, 22, ${0.18 + pulse * 0.12})`;

      // Toxic spore puddle scaled by nest level
      ctx.fillStyle = nestPuddleColor;
      ctx.beginPath();
      ctx.arc(nest.x, nest.y, 44 + dangerRatio * 18 + pulse * 12, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = nestColor;
      ctx.globalAlpha = 0.55 + pulse * 0.35;
      ctx.lineWidth = isNear ? 4.5 : 2.5 + dangerRatio * 1.5;
      ctx.beginPath();
      ctx.arc(nest.x, nest.y, 32 + dangerRatio * 12 + pulse * 8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;

      // Organic spore core pods
      ctx.fillStyle = lv >= 8 ? '#450a0a' : lv >= 5 ? '#451a03' : '#365314';
      ctx.strokeStyle = nestColor;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(nest.x, nest.y, nestRadius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = lv >= 8 ? '#f43f5e' : '#a855f7';
      ctx.beginPath();
      ctx.arc(nest.x - 7, nest.y - 6, 7 + pulse * 2, 0, Math.PI * 2);
      ctx.arc(nest.x + 8, nest.y + 5, 6 + pulse * 1.5, 0, Math.PI * 2);
      ctx.fill();

      // HP bar above nest (clean bar works for both low and Lv.10 high-HP nests)
      const barW = 54 + dangerRatio * 18;
      const barH = 7;
      const hpRatio = Math.max(0, Math.min(1, nest.hp / Math.max(1, nest.maxHp)));
      ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      this.roundRect(ctx, nest.x - barW / 2 - 1, nest.y - nestRadius - 22, barW + 2, barH + 2, 4);
      ctx.fill();
      ctx.fillStyle = nestColor;
      this.roundRect(ctx, nest.x - barW / 2, nest.y - nestRadius - 21, Math.max(0, barW * hpRatio), barH, 3);
      ctx.fill();

      // Level badge centered on nest
      ctx.font = '700 11px "Chakra Petch", sans-serif';
      ctx.fillStyle = '#fefce8';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`Lv.${lv}`, nest.x, nest.y);

      // Label
      ctx.font = '700 12px "Be Vietnam Pro", sans-serif';
      const label = isNear ? `Ổ Lv.${lv} · Bắn/Xịt [G]` : `☣ Ổ Lv.${lv} (${nest.hp}/${nest.maxHp})`;
      const tw = this.measureTextCached(ctx, label) + 12;
      ctx.fillStyle = isNear ? 'rgba(16, 185, 129, 0.94)' : 'rgba(15, 23, 42, 0.9)';
      this.roundRect(ctx, nest.x - tw / 2, nest.y + nestRadius + 8, tw, 19, 5);
      ctx.fill();
      ctx.fillStyle = '#ecfccb';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, nest.x, nest.y + nestRadius + 18);
    }

    // 2. Zombies chasing crewmates
    for (const z of outbreak.zombies) {
      if (z.x + 70 < minX || z.x - 70 > maxX || z.y + 70 < minY || z.y - 70 > maxY) {
        continue;
      }
      const isNear = nearestTarget?.kind === 'zombie' && nearestTarget.id === z.id;
      const zLv = z.level ?? 1;
      const variant = z.variant ?? 'normal';
      const vMeta = ZOMBIE_VARIANT_META[variant];
      const zScale = (1 + Math.min(0.45, (zLv - 1) * 0.05)) * vMeta.scale;
      const bob = Math.sin(time * (9 + zLv * 0.4) + z.x * 0.08) * 3;
      const cos = Math.cos(z.facing);
      const sin = Math.sin(z.facing);

      ctx.save();
      ctx.translate(z.x, z.y);

      if (isNear) {
        ctx.strokeStyle = '#34d399';
        ctx.lineWidth = 2.5;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.arc(0, 0, 29 * zScale, time * 2, time * 2 + Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Shadow
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.beginPath();
      ctx.ellipse(0, 14 * zScale, 14 * zScale, 7 * zScale, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.translate(0, bob);
      ctx.scale(zScale, zScale);

      const armColor = variant === 'normal' ? (zLv >= 8 ? '#b91c1c' : zLv >= 5 ? '#b45309' : '#65a30d') : vMeta.arm;
      const bodyColor = variant === 'normal' ? (zLv >= 8 ? '#7f1d1d' : zLv >= 5 ? '#78350f' : '#4d7c0f') : vMeta.body;
      const borderColor = variant === 'normal' ? (zLv >= 8 ? '#fca5a5' : zLv >= 5 ? '#fcd34d' : '#1a2e05') : vMeta.border;

      // Outstretched zombie arms
      ctx.strokeStyle = armColor;
      ctx.lineWidth = variant === 'tank' ? 7 : 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-4, -2);
      ctx.lineTo(cos * 18 - sin * 6, sin * 18 + cos * 6);
      ctx.moveTo(4, 2);
      ctx.lineTo(cos * 18 + sin * 6, sin * 18 - cos * 6);
      ctx.stroke();

      // Torso/head
      ctx.fillStyle = bodyColor;
      ctx.strokeStyle = borderColor;
      ctx.lineWidth = variant === 'tank' ? 4 : 3;
      this.roundRect(ctx, -13, -17, 26, 28, variant === 'tank' ? 6 : 10);
      ctx.fill();
      ctx.stroke();

      // Glowing red/amber/toxic eyes
      ctx.fillStyle = variant === 'spitter' ? '#d9f99d' : variant === 'runner' ? '#fde68a' : variant === 'tank' ? '#fca5a5' : zLv >= 8 ? '#fef08a' : '#ef4444';
      ctx.beginPath();
      ctx.arc(cos * 6 - 3, -6 + sin * 2, 2.7, 0, Math.PI * 2);
      ctx.arc(cos * 6 + 3, -6 + sin * 2, 2.7, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();

      ctx.save();
      ctx.translate(z.x, z.y + bob);
      // HP bar for tougher zombies
      if (z.maxHp > 1) {
        const bw = variant === 'tank' ? 44 : 34;
        const hpR = Math.max(0, Math.min(1, z.hp / z.maxHp));
        ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.fillRect(-bw / 2 - 1, -28 * zScale, bw + 2, 5);
        ctx.fillStyle = variant === 'normal' ? (zLv >= 8 ? '#ef4444' : zLv >= 5 ? '#f59e0b' : '#a3e635') : vMeta.arm;
        ctx.fillRect(-bw / 2, -27 * zScale, bw * hpR, 3);
      }

      ctx.font = '700 11px "Be Vietnam Pro", sans-serif';
      const vBadge = variant !== 'normal' ? ` ${vMeta.label}` : '';
      const label = isNear ? `Bắn/Xịt [G]` : zLv > 1 ? `Zombie${vBadge} Lv.${zLv}` : `Zombie${vBadge}`;
      const tw = this.measureTextCached(ctx, label) + 10;
      ctx.fillStyle = isNear ? 'rgba(16, 185, 129, 0.94)' : 'rgba(127, 29, 29, 0.85)';
      this.roundRect(ctx, -tw / 2, -48 * zScale, tw, 17, 4);
      ctx.fill();
      ctx.fillStyle = '#fef2f2';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, 0, -39 * zScale);

      ctx.restore();
    }

    ctx.restore();
  }

  private drawAcidPools(
    ctx: CanvasRenderingContext2D,
    time: number,
    hazards: ShipHazardState | null,
    minX: number,
    maxX: number,
    minY: number,
    maxY: number
  ): void {
    const pools = hazards?.outbreak?.acidPools;
    if (!pools || pools.length === 0) return;
    ctx.save();
    for (const p of pools) {
      if (p.x + p.radius < minX || p.x - p.radius > maxX || p.y + p.radius < minY || p.y - p.radius > maxY) continue;
      const pulse = (Math.sin(time * 5 + p.x * 0.05) + 1) * 0.5;
      ctx.fillStyle = `rgba(132, 204, 22, ${0.26 + pulse * 0.14})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `rgba(190, 242, 100, ${0.5 + pulse * 0.3})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius * (0.72 + pulse * 0.14), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawDisinfectFogZones(
    ctx: CanvasRenderingContext2D,
    time: number,
    hazards: ShipHazardState | null
  ): void {
    const zones = hazards?.outbreak?.fogZones;
    if (!zones || zones.length === 0) return;
    const now = Date.now();
    ctx.save();
    for (const fz of zones) {
      if (fz.expiresAt <= now) continue;
      const room = ROOM_MAP.get(fz.roomId);
      if (!room) continue;
      const pulse = (Math.sin(time * 2.5 + room.x * 0.01) + 1) * 0.5;
      ctx.fillStyle = `rgba(34, 211, 238, ${0.12 + pulse * 0.07})`;
      ctx.fillRect(room.x, room.y, room.w, room.h);
      ctx.strokeStyle = `rgba(103, 232, 249, ${0.38 + pulse * 0.25})`;
      ctx.lineWidth = 3;
      ctx.setLineDash([12, 8]);
      ctx.strokeRect(room.x + 4, room.y + 4, room.w - 8, room.h - 8);
      ctx.setLineDash([]);
    }
    ctx.restore();
  }

  private drawHullBreaches(
    ctx: CanvasRenderingContext2D,
    time: number,
    hazards: ShipHazardState | null,
    minX: number,
    maxX: number,
    minY: number,
    maxY: number
  ): void {
    const breaches = hazards?.hullBreaches ?? [];
    const fires = hazards?.fires ?? [];
    if (breaches.length === 0 && fires.length === 0) return;
    ctx.save();
    for (const f of fires) {
      if (f.x + 110 < minX || f.x - 110 > maxX || f.y + 110 < minY || f.y - 110 > maxY) continue;
      const flicker = 0.85 + Math.sin(time * 14 + f.x * 0.08) * 0.15;
      const baseR = (26 + f.intensity * 10) * flicker;
      const grad = ctx.createRadialGradient(f.x, f.y, 4, f.x, f.y, baseR * 1.9);
      grad.addColorStop(0, 'rgba(254, 240, 138, 0.92)');
      grad.addColorStop(0.45, 'rgba(249, 115, 22, 0.72)');
      grad.addColorStop(1, 'rgba(220, 38, 38, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(f.x, f.y, baseR * 1.9, 0, Math.PI * 2);
      ctx.fill();

      // Flickering flame tongues
      for (let k = -1; k <= 1; k++) {
        const fx = f.x + k * 14;
        const fh = (22 + f.intensity * 8 + (k === 0 ? 10 : 0)) * (0.88 + Math.sin(time * 17 + k * 2.1) * 0.18);
        ctx.fillStyle = k === 0 ? '#fef08a' : '#fb923c';
        ctx.beginPath();
        ctx.moveTo(fx - 10, f.y + 8);
        ctx.quadraticCurveTo(fx - 6, f.y - fh * 0.5, fx + Math.sin(time * 11 + k) * 4, f.y - fh);
        ctx.quadraticCurveTo(fx + 6, f.y - fh * 0.5, fx + 10, f.y + 8);
        ctx.closePath();
        ctx.fill();
      }
      ctx.font = '700 11px "Be Vietnam Pro", sans-serif';
      const fTxt = `🔥 Cháy cấp ${f.intensity}`;
      const ftw = this.measureTextCached(ctx, fTxt) + 12;
      ctx.fillStyle = 'rgba(154, 52, 18, 0.92)';
      this.roundRect(ctx, f.x - ftw / 2, f.y - 54, ftw, 18, 5);
      ctx.fill();
      ctx.fillStyle = '#ffedd5';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(fTxt, f.x, f.y - 45);
    }
    for (const b of breaches) {
      if (b.x + 80 < minX || b.x - 80 > maxX || b.y + 80 < minY || b.y - 80 > maxY) continue;
      const pulse = (Math.sin(time * 7 + b.x * 0.1) + 1) * 0.5;
      // Pulsing red alert ring
      ctx.strokeStyle = `rgba(244, 63, 94, ${0.42 + pulse * 0.45})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(b.x, b.y, 26 + pulse * 10, 0, Math.PI * 2);
      ctx.stroke();

      // Jagged crack lines
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.strokeStyle = '#020617';
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-20, -10);
      ctx.lineTo(-4, 3);
      ctx.lineTo(10, -8);
      ctx.lineTo(22, 12);
      ctx.moveTo(-4, 3);
      ctx.lineTo(-10, 18);
      ctx.stroke();

      ctx.strokeStyle = '#fb7185';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Escaping white/cyan O2 vapor streaks
      ctx.strokeStyle = `rgba(224, 242, 254, ${0.35 + pulse * 0.35})`;
      ctx.lineWidth = 2;
      for (let k = 0; k < 4; k++) {
        const ang = time * 1.4 + k * (Math.PI / 2);
        const r1 = 6 + ((time * 26 + k * 9) % 18);
        const r2 = r1 + 12;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ang) * r1, Math.sin(ang) * r1);
        ctx.lineTo(Math.cos(ang) * r2, Math.sin(ang) * r2);
        ctx.stroke();
      }
      ctx.restore();

      ctx.font = '700 11px "Be Vietnam Pro", sans-serif';
      const txt = 'Hàn vết nứt [H]';
      const tw = this.measureTextCached(ctx, txt) + 12;
      ctx.fillStyle = 'rgba(136, 19, 55, 0.92)';
      this.roundRect(ctx, b.x - tw / 2, b.y - 44, tw, 18, 5);
      ctx.fill();
      ctx.fillStyle = '#ffe4e6';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(txt, b.x, b.y - 35);
    }
    ctx.restore();
  }

  private drawDefenses(
    ctx: CanvasRenderingContext2D,
    time: number,
    hazards: ShipHazardState | null,
    minX: number,
    maxX: number,
    minY: number,
    maxY: number
  ): void {
    const defs = hazards?.defenses;
    if (!defs || defs.length === 0) return;
    ctx.save();
    for (const d of defs) {
      if (d.x + 80 < minX || d.x - 80 > maxX || d.y + 80 < minY || d.y - 80 > maxY) continue;
      const hpRatio = Math.max(0, Math.min(1, d.hp / Math.max(1, d.maxHp)));
      ctx.save();
      ctx.translate(d.x, d.y);
      if (d.kind === 'barricade') {
        ctx.fillStyle = '#334155';
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 3;
        this.roundRect(ctx, -22, -11, 44, 22, 5);
        ctx.fill();
        ctx.stroke();
        // Diagonal caution stripes
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-14, -7);
        ctx.lineTo(-4, 7);
        ctx.moveTo(0, -7);
        ctx.lineTo(10, 7);
        ctx.stroke();
      } else {
        // Range ring
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.arc(0, 0, 220, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        // Turret base
        ctx.fillStyle = '#0f172a';
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Rotating barrel
        const ang = time * 1.1;
        ctx.rotate(ang);
        ctx.fillStyle = '#7dd3fc';
        this.roundRect(ctx, 2, -4, 18, 8, 3);
        ctx.fill();
      }
      ctx.restore();
      // HP bar
      const bw = 36;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.fillRect(d.x - bw / 2, d.y - 26, bw, 5);
      ctx.fillStyle = d.kind === 'turret' ? '#38bdf8' : '#fbbf24';
      ctx.fillRect(d.x - bw / 2 + 1, d.y - 25, (bw - 2) * hpRatio, 3);
    }
    ctx.restore();
  }

  private drawShipDrones(
    ctx: CanvasRenderingContext2D,
    time: number,
    hazards: ShipHazardState | null,
    viewMinX: number,
    viewMaxX: number,
    viewMinY: number,
    viewMaxY: number
  ): void {
    const drones = hazards?.voyage?.drones;
    if (!drones || drones.length === 0) return;
    ctx.save();
    for (const d of drones) {
      if (d.x < viewMinX - 50 || d.x > viewMaxX + 50 || d.y < viewMinY - 60 || d.y > viewMaxY + 50) continue;
      const meta = DRONE_META[d.kind];
      const bob = Math.sin(time * 5 + d.x * 0.05) * 4;
      const dy = d.y + bob;
      // Soft ground shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
      ctx.beginPath();
      ctx.ellipse(d.x, d.y + 16, 12, 5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Rotating halo ring
      ctx.save();
      ctx.translate(d.x, dy);
      ctx.rotate(time * 2.4);
      ctx.strokeStyle = meta.color;
      ctx.lineWidth = 2;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.arc(0, 0, 17, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // Chassis body
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = meta.color;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(d.x, dy, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Glowing core eye
      ctx.fillStyle = meta.color;
      ctx.beginPath();
      ctx.arc(d.x, dy, 4.5, 0, Math.PI * 2);
      ctx.fill();

      // Level & status tag
      const tag = `${meta.shortName} Lv.${d.level}`;
      ctx.font = '700 10px "JetBrains Mono", monospace';
      const tw = this.measureTextCached(ctx, tag) + 10;
      ctx.fillStyle = 'rgba(6, 10, 18, 0.88)';
      this.roundRect(ctx, d.x - tw / 2, dy - 33, tw, 15, 4);
      ctx.fill();
      ctx.fillStyle = meta.color;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tag, d.x, dy - 25.5);
    }
    ctx.restore();
  }

  private drawMapPings(
    ctx: CanvasRenderingContext2D,
    time: number,
    hazards: ShipHazardState | null
  ): void {
    const pings = pruneExpiredPings(hazards?.pings, Date.now());
    if (pings.length === 0) return;
    ctx.save();
    for (const p of pings) {
      const meta = MAP_PING_META[p.kind];
      const pulse = (Math.sin(time * 6) + 1) * 0.5;
      ctx.strokeStyle = meta.color;
      ctx.lineWidth = 3;
      ctx.globalAlpha = 0.45 + pulse * 0.45;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 20 + pulse * 24, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.font = '700 12px "Be Vietnam Pro", sans-serif';
      const txt = `${meta.short} · ${p.playerName}`;
      const tw = this.measureTextCached(ctx, txt) + 14;
      ctx.fillStyle = 'rgba(6, 10, 18, 0.9)';
      this.roundRect(ctx, p.x - tw / 2, p.y - 44, tw, 22, 6);
      ctx.fill();
      ctx.strokeStyle = meta.color;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = meta.color;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(txt, p.x, p.y - 33);
    }
    ctx.restore();
  }

  private drawSprayFx(
    ctx: CanvasRenderingContext2D,
    fxList: { x: number; y: number; alpha: number }[]
  ): void {
    if (fxList.length === 0) return;
    ctx.save();
    for (const fx of fxList) {
      const r = 18 + (1 - fx.alpha) * 58;
      ctx.fillStyle = `rgba(52, 211, 153, ${fx.alpha * 0.35})`;
      ctx.beginPath();
      ctx.arc(fx.x, fx.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `rgba(167, 243, 208, ${fx.alpha * 0.8})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(fx.x, fx.y, r * 0.72, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawIncomingAsteroids(
    ctx: CanvasRenderingContext2D,
    time: number,
    hazards: ShipHazardState | null
  ): void {
    if (!hazards || hazards.asteroids.length === 0) return;
    const now = Date.now();
    ctx.save();
    for (const ast of hazards.asteroids) {
      const total = Math.max(1000, ast.impactAt - ast.spawnedAt);
      const prog = Math.max(0, Math.min(1, (now - ast.spawnedAt) / total));
      const targetY = 1520 * SHIP_SCALE + ast.lane * 760 * SHIP_SCALE;
      const startX = WORLD_WIDTH + 900;
      const endX = hazards.shieldHitsLeft > 0 ? 5980 * SHIP_SCALE : 5760 * SHIP_SCALE;
      const x = startX + (endX - startX) * prog;
      const y = targetY + Math.sin(time * 2 + ast.lane * 4) * 14;
      const rad = ast.size === 'large' ? 46 : ast.size === 'medium' ? 34 : 24;

      // Glowing reentry tail
      const g = ctx.createLinearGradient(x, y, x + 150, y);
      g.addColorStop(0, 'rgba(251, 146, 60, 0.85)');
      g.addColorStop(0.5, 'rgba(244, 63, 94, 0.35)');
      g.addColorStop(1, 'rgba(244, 63, 94, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(x, y - rad * 0.7);
      ctx.lineTo(x + 155, y);
      ctx.lineTo(x, y + rad * 0.7);
      ctx.closePath();
      ctx.fill();

      // Rocky asteroid body
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(time * 1.4 + ast.lane);
      ctx.fillStyle = '#78716c';
      ctx.strokeStyle = '#fb7185';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        const r = rad * (i % 2 === 0 ? 1.04 : 0.82);
        if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      const secLeft = Math.max(0, Math.ceil((ast.impactAt - now) / 1000));
      ctx.font = '700 13px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffe4e6';
      ctx.fillText(`☄ ${secLeft}s`, x, y - rad - 12);
    }
    ctx.restore();
  }

  private drawMissionMarkers(
    ctx: CanvasRenderingContext2D,
    time: number,
    hazards: ShipHazardState | null,
    nearestMissionId: string | null,
    minX: number,
    maxX: number,
    minY: number,
    maxY: number
  ): void {
    const now = Date.now();
    ctx.save();
    for (const mission of ROOM_MISSIONS) {
      if (mission.x + 95 < minX || mission.x - 95 > maxX || mission.y + 95 < minY || mission.y - 95 > maxY) {
        continue;
      }
      const readyAt = hazards?.missionCooldowns?.[mission.id] ?? 0;
      const onCooldown = now < readyAt;
      const isNear = mission.id === nearestMissionId && !onCooldown;
      const pulse = (Math.sin(time * 3.4 + mission.x * 0.01) + 1) * 0.5;

      // Soft translucent diamond pad on floor
      ctx.save();
      ctx.translate(mission.x, mission.y);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = onCooldown ? 'rgba(30, 41, 59, 0.45)' : 'rgba(15, 23, 42, 0.72)';
      ctx.strokeStyle = onCooldown ? 'rgba(100, 116, 139, 0.55)' : mission.color;
      ctx.lineWidth = isNear ? 4 : 2.5;
      ctx.beginPath();
      ctx.rect(-18, -18, 36, 36);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      if (!onCooldown) {
        ctx.strokeStyle = mission.color;
        ctx.globalAlpha = 0.25 + pulse * 0.35;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(mission.x, mission.y, 26 + pulse * 8, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      if (isNear) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.5;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.arc(mission.x, mission.y, 40, -time * 1.4, -time * 1.4 + Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Star icon center
      ctx.fillStyle = onCooldown ? '#64748b' : mission.color;
      ctx.font = '700 16px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(onCooldown ? '⏳' : '★', mission.x, mission.y + 1);

      // Compact label under pad
      ctx.font = '700 11px "Be Vietnam Pro", sans-serif';
      const label = onCooldown
        ? `${Math.ceil((readyAt - now) / 1000)}s`
        : isNear
        ? `${mission.shortName} · [F]`
        : mission.shortName;
      const tw = this.measureTextCached(ctx, label) + 12;
      ctx.fillStyle = isNear
        ? 'rgba(13, 148, 136, 0.94)'
        : onCooldown
        ? 'rgba(15, 23, 42, 0.7)'
        : 'rgba(15, 23, 42, 0.85)';
      this.roundRect(ctx, mission.x - tw / 2, mission.y + 24, tw, 18, 5);
      ctx.fill();
      ctx.fillStyle = onCooldown ? '#94a3b8' : '#f0fdfa';
      ctx.fillText(label, mission.x, mission.y + 33);
    }
    ctx.restore();
  }

  private drawRepairMarkers(
    ctx: CanvasRenderingContext2D,
    time: number,
    round: RepairRoundState | null,
    nearestStationId: string | null,
    minX: number,
    maxX: number,
    minY: number,
    maxY: number
  ): void {
    const activeByStation = new Map((round?.tasks ?? []).map((t) => [t.stationId, t]));
    ctx.save();

    // 1. Subtle idle maintenance plates so every room visibly displays its 3–4 regular repair spots
    for (const st of REPAIR_STATIONS) {
      if (activeByStation.has(st.id)) continue;
      if (st.x + 50 < minX || st.x - 50 > maxX || st.y + 50 < minY || st.y - 50 > maxY) {
        continue;
      }
      ctx.fillStyle = 'rgba(15, 23, 42, 0.42)';
      ctx.strokeStyle = 'rgba(100, 116, 139, 0.42)';
      ctx.lineWidth = 1.5;
      this.roundRect(ctx, st.x - 10, st.y - 10, 20, 20, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(148, 163, 184, 0.48)';
      ctx.fillRect(st.x - 3, st.y - 3, 6, 6);
    }

    if (!round || round.tasks.length === 0) {
      ctx.restore();
      return;
    }

    // 2. Active & fixed task markers
    for (const task of round.tasks) {
      const st = REPAIR_STATION_MAP.get(task.stationId);
      if (!st) continue;
      if (st.x + 110 < minX || st.x - 110 > maxX || st.y + 110 < minY || st.y - 110 > maxY) {
        continue;
      }

      const meta = FAULT_TYPE_META[task.type];
      const isNear = task.stationId === nearestStationId && !task.fixed && round.status === 'active';

      if (task.fixed) {
        // Calm completed emerald junction pad
        ctx.fillStyle = 'rgba(16, 185, 129, 0.14)';
        ctx.strokeStyle = 'rgba(52, 211, 153, 0.65)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(st.x, st.y, 24, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#064e3b';
        ctx.strokeStyle = '#34d399';
        ctx.lineWidth = 2;
        this.roundRect(ctx, st.x - 12, st.y - 12, 24, 24, 6);
        ctx.fill();
        ctx.stroke();

        ctx.strokeStyle = '#6ee7b7';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(st.x - 5, st.y);
        ctx.lineTo(st.x - 1, st.y + 4);
        ctx.lineTo(st.x + 6, st.y - 4);
        ctx.stroke();
        continue;
      }

      // Active fault: pulsing beacon ring + spark flicker + asteroid-impact halo if spawned by hit
      const pulse = (Math.sin(time * 5.2 + task.seed * 0.01) + 1) * 0.5;
      const urgent = Boolean(task.fromAsteroid) || round.status === 'failed' || Date.now() >= round.endsAt - 30000;
      const ringColor = task.fromAsteroid ? '#f43f5e' : urgent ? '#fb7185' : meta.color;

      // Ground hazard halo
      ctx.fillStyle = task.fromAsteroid
        ? `rgba(244, 63, 94, ${0.16 + pulse * 0.14})`
        : urgent
        ? `rgba(244, 63, 94, ${0.12 + pulse * 0.12})`
        : `rgba(251, 191, 36, ${0.12 + pulse * 0.12})`;
      ctx.beginPath();
      ctx.arc(st.x, st.y, 34 + pulse * 10, 0, Math.PI * 2);
      ctx.fill();

      // Expanding warning ring
      ctx.strokeStyle = ringColor;
      ctx.globalAlpha = 0.55 + pulse * 0.4;
      ctx.lineWidth = isNear ? 4.5 : 3;
      ctx.beginPath();
      ctx.arc(st.x, st.y, 26 + pulse * 16, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;

      if (isNear) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.5;
        ctx.setLineDash([7, 5]);
        ctx.beginPath();
        ctx.arc(st.x, st.y, 44, time * 1.4, time * 1.4 + Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Repair terminal floor plate
      ctx.fillStyle = '#1e293b';
      ctx.strokeStyle = isNear ? '#ffffff' : ringColor;
      ctx.lineWidth = 3;
      this.roundRect(ctx, st.x - 16, st.y - 16, 32, 32, 8);
      ctx.fill();
      ctx.stroke();

      // Animated electric fault sparks around broken terminal
      const sparkPhase = time * 11 + task.seed;
      if (Math.sin(sparkPhase) > 0.35) {
        ctx.strokeStyle = task.fromAsteroid ? '#fda4af' : '#fef08a';
        ctx.lineWidth = 2;
        const sx = st.x + Math.cos(sparkPhase * 1.7) * 18;
        const sy = st.y + Math.sin(sparkPhase * 1.3) * 18;
        ctx.beginPath();
        ctx.moveTo(st.x, st.y);
        ctx.lineTo(sx, sy);
        ctx.stroke();
      }

      // Floating alert exclamation icon (or meteor symbol if asteroid damage)
      const bobY = st.y - 34 - Math.sin(time * 4.5 + task.seed) * 4;
      ctx.fillStyle = task.fromAsteroid ? '#e11d48' : urgent ? '#e11d48' : '#d97706';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(st.x, bobY, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 15px "Chakra Petch", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(task.fromAsteroid ? '☄' : '!', st.x, bobY + 1);

      // Compact fault tag underneath
      ctx.font = '700 12px "Be Vietnam Pro", sans-serif';
      const tag = isNear ? `${meta.shortName} · [E]` : meta.shortName;
      const tw = this.measureTextCached(ctx, tag) + 14;
      ctx.fillStyle = isNear ? 'rgba(14, 165, 233, 0.94)' : 'rgba(15, 23, 42, 0.88)';
      this.roundRect(ctx, st.x - tw / 2, st.y + 22, tw, 20, 6);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillText(tag, st.x, st.y + 32);
    }

    ctx.restore();
  }

  private drawVents(
    ctx: CanvasRenderingContext2D,
    time: number,
    showImpostorCue: boolean,
    nearestVentId: string | null,
    viewMinX: number,
    viewMaxX: number,
    viewMinY: number,
    viewMaxY: number
  ): void {
    ctx.save();
    for (const v of VENTS) {
      if (v.x < viewMinX - 60 || v.x > viewMaxX + 60 || v.y < viewMinY - 60 || v.y > viewMaxY + 60) {
        continue;
      }
      const isNear = showImpostorCue && nearestVentId === v.id;

      // Impostor pulsing ring cue
      if (showImpostorCue) {
        const pulse = (Math.sin(time * 4.5 + v.x * 0.01) + 1) * 0.5;
        ctx.strokeStyle = isNear
          ? `rgba(251, 113, 133, ${0.72 + pulse * 0.28})`
          : `rgba(244, 63, 94, ${0.28 + pulse * 0.2})`;
        ctx.lineWidth = isNear ? 3.5 : 2;
        ctx.beginPath();
        ctx.arc(v.x, v.y, isNear ? 30 + pulse * 5 : 25 + pulse * 3, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Recessed dark steel grate
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = isNear ? '#fb7185' : showImpostorCue ? '#be123c' : '#475569';
      ctx.lineWidth = isNear ? 3 : 2;
      this.roundRect(ctx, v.x - 19, v.y - 14, 38, 28, 5);
      ctx.fill();
      ctx.stroke();

      // Inner louvers
      ctx.fillStyle = '#1e293b';
      for (let i = -9; i <= 9; i += 6) {
        ctx.fillRect(v.x - 14, v.y + i - 1.5, 28, 3);
      }

      // Corner rivets
      ctx.fillStyle = '#64748b';
      ctx.fillRect(v.x - 16, v.y - 11, 2.5, 2.5);
      ctx.fillRect(v.x + 13.5, v.y - 11, 2.5, 2.5);
      ctx.fillRect(v.x - 16, v.y + 8.5, 2.5, 2.5);
      ctx.fillRect(v.x + 13.5, v.y + 8.5, 2.5, 2.5);

      // Action prompt tag strictly for living impostors
      if (isNear) {
        ctx.font = '700 12px "Be Vietnam Pro", sans-serif';
        const tag = '[V] Cống';
        const tw = this.measureTextCached(ctx, tag) + 14;
        ctx.fillStyle = 'rgba(159, 18, 57, 0.94)';
        this.roundRect(ctx, v.x - tw / 2, v.y + 20, tw, 20, 6);
        ctx.fill();
        ctx.fillStyle = '#ffe4e6';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(tag, v.x, v.y + 30);
      }
    }
    ctx.restore();
  }

  private drawVentFx(
    ctx: CanvasRenderingContext2D,
    ventFx: { x: number; y: number; alpha: number }[]
  ): void {
    if (ventFx.length === 0) return;
    ctx.save();
    for (const fx of ventFx) {
      const progress = 1 - fx.alpha;
      const r = 16 + progress * 34;
      ctx.strokeStyle = `rgba(251, 113, 133, ${fx.alpha * 0.7})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(fx.x, fx.y, r, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = `rgba(148, 163, 184, ${fx.alpha * 0.35})`;
      ctx.beginPath();
      ctx.arc(fx.x, fx.y, 12 + progress * 20, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawLockedDoors(
    ctx: CanvasRenderingContext2D,
    time: number,
    social: SocialState | null,
    viewMinX: number,
    viewMaxX: number,
    viewMinY: number,
    viewMaxY: number
  ): void {
    if (!social?.doorLocks) return;
    const now = Date.now();
    const closedRooms = new Set<RoomId>();
    for (const [rid, entry] of Object.entries(social.doorLocks) as [RoomId, { closed: boolean; closedUntil: number } | undefined][]) {
      if (entry && entry.closed && now < entry.closedUntil) closedRooms.add(rid);
    }
    if (closedRooms.size === 0) return;

    const pulse = 0.72 + 0.28 * Math.sin(time * 9);
    ctx.save();
    for (const d of DOORWAYS) {
      if (!closedRooms.has(d.roomId)) continue;
      if (d.x + d.w < viewMinX || d.x > viewMaxX || d.y + d.h < viewMinY || d.y > viewMaxY) continue;
      ctx.fillStyle = `rgba(127, 29, 29, ${0.86 * pulse})`;
      ctx.fillRect(d.x, d.y, d.w, d.h);

      // Diagonal hazard stripes
      ctx.strokeStyle = 'rgba(248, 113, 113, 0.85)';
      ctx.lineWidth = 4;
      ctx.strokeRect(d.x + 2, d.y + 2, d.w - 4, d.h - 4);

      const cx = d.x + d.w / 2;
      const cy = d.y + d.h / 2;
      ctx.fillStyle = '#090f1a';
      ctx.beginPath();
      ctx.arc(cx, cy, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#f87171';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      ctx.font = '700 13px "JetBrains Mono", monospace';
      ctx.fillStyle = '#fecaca';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('🔒', cx, cy + 1);
    }
    ctx.restore();
  }

  private drawDeadBodies(
    ctx: CanvasRenderingContext2D,
    time: number,
    social: SocialState | null,
    viewMinX: number,
    viewMaxX: number,
    viewMinY: number,
    viewMaxY: number
  ): void {
    const bodies: DeadBody[] = social?.deadBodies ?? [];
    if (bodies.length === 0) return;
    const pulse = (Math.sin(time * 5.2) + 1) * 0.5;
    ctx.save();
    for (const b of bodies) {
      if (b.x < viewMinX - 80 || b.x > viewMaxX + 80 || b.y < viewMinY - 80 || b.y > viewMaxY + 80) continue;
      const suit = SUIT_MAP.get(b.colorId) ?? SUIT_COLORS[0];
      ctx.save();
      ctx.translate(b.x, b.y);

      // Alert ring so players spot the body clearly
      ctx.strokeStyle = `rgba(244, 63, 94, ${0.42 + pulse * 0.45})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(0, 6, 26 + pulse * 8, 16 + pulse * 4, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Ground shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.beginPath();
      ctx.ellipse(0, 9, 20, 10, 0, 0, Math.PI * 2);
      ctx.fill();

      // Fallen suit lower half
      ctx.fillStyle = suit.primary;
      ctx.strokeStyle = '#090f1a';
      ctx.lineWidth = 3;
      this.roundRect(ctx, -18, -4, 30, 18, 9);
      ctx.fill();
      ctx.stroke();

      // Cut inner bone highlight
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.ellipse(10, 4, 6, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#991b1b';
      ctx.beginPath();
      ctx.arc(10, 4, 2.6, 0, Math.PI * 2);
      ctx.fill();

      // Name label
      ctx.font = '700 12px "Be Vietnam Pro", sans-serif';
      const label = `Xác: ${b.victimName}`;
      const lw = this.measureTextCached(ctx, label) + 12;
      ctx.fillStyle = 'rgba(136, 19, 55, 0.9)';
      this.roundRect(ctx, -lw / 2, -30, lw, 18, 5);
      ctx.fill();
      ctx.fillStyle = '#ffe4e6';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, 0, -21);

      ctx.restore();
    }
    ctx.restore();
  }

  private drawPlayer(
    ctx: CanvasRenderingContext2D,
    p: PlayerState,
    isSelf: boolean,
    time: number,
    _viewerIsDead: boolean,
    isFellowImpostor: boolean,
    boardingActive = false
  ): void {
    // Dead players leave bodies on the floor only — no ghosts are rendered for anyone.
    if (p.isDead) return;

    const isDisguised = Boolean(p.disguisedUntil && p.disguisedUntil > Date.now() && !p.isDead);
    const suit = isDisguised
      ? { id: 'stealth', label: 'Ẩn', primary: '#1e293b', shadow: '#090d16', visor: '#64748b' }
      : SUIT_MAP.get(p.colorId) ?? SUIT_COLORS[0];
    const bob = p.isDead
      ? Math.sin(time * 3.4 + p.x * 0.04) * 6 - 6
      : p.isMoving
      ? Math.sin(time * 14 + p.x * 0.05) * 3.5
      : Math.sin(time * 2.5) * 1.1;

    ctx.save();
    ctx.translate(p.x, p.y);
    if (p.isDead) {
      ctx.globalAlpha = isSelf ? 0.62 : 0.45;
    } else if (isDisguised) {
      ctx.globalAlpha = isSelf ? 0.58 : 0.72;
    }

    if (isSelf) {
      ctx.strokeStyle = p.isDead ? 'rgba(125, 211, 252, 0.55)' : 'rgba(255, 255, 255, 0.45)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(0, 14, 21, 10, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (!p.isDead) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
      ctx.beginPath();
      ctx.ellipse(0, 14, 15, 8, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    const isDowned = Boolean(p.isDowned && !p.isDead);
    const pulse = 0.5 + 0.5 * Math.sin(time * 7);
    if (isDowned) {
      ctx.strokeStyle = `rgba(244, 63, 94, ${0.45 + pulse * 0.45})`;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.ellipse(0, 8, 28 + pulse * 7, 16 + pulse * 4, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.translate(0, isDowned ? 8 : bob);

    const faceCos = Math.cos(p.facing);
    const faceSin = Math.sin(p.facing);
    const flipX = faceCos < -0.15 ? -1 : 1;

    ctx.save();
    if (isDowned) {
      ctx.rotate(Math.PI / 2.2);
    }

    if (!p.isDead && !isDowned) {
      const step = p.isMoving ? Math.sin(time * 14 + p.x * 0.05) * 5 : 0;
      ctx.fillStyle = suit.shadow;
      ctx.beginPath();
      ctx.ellipse(-6, 12 + step * 0.5, 5, 4, 0, 0, Math.PI * 2);
      ctx.ellipse(6, 12 - step * 0.5, 5, 4, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = suit.shadow;
    ctx.strokeStyle = '#090f1a';
    ctx.lineWidth = 2.5;
    this.roundRect(ctx, flipX === 1 ? -19 : 7, -10, 12, 22, 5);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = suit.primary;
    ctx.strokeStyle = isDowned ? '#fb7185' : p.isDead ? '#bae6fd' : '#090f1a';
    ctx.lineWidth = 3;
    this.roundRect(ctx, -14, -18, 28, 30, 12);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    this.roundRect(ctx, -10, -15, 20, 8, 4);
    ctx.fill();

    const vx = faceCos * 6;
    const vy = -6 + faceSin * 3;
    ctx.fillStyle = suit.visor;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(vx, vy, 9, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath();
    ctx.ellipse(vx - 2.5, vy - 2, 3, 1.5, -0.3, 0, Math.PI * 2);
    ctx.fill();

    // Draw weapon barrel on armed allies during boarding so both teams look identical
    if (boardingActive && !p.isDead && !isDowned) {
      ctx.strokeStyle = '#7dd3fc';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(faceCos * 6, -2 + faceSin * 4);
      ctx.lineTo(faceCos * 26, -2 + faceSin * 20);
      ctx.stroke();
    }
    ctx.restore();

    const jobMeta = getJobMeta(p.job);
    const jobPrefix = jobMeta ? `${jobMeta.icon} ` : '';
    const rankMeta = getRankForPoints(p.rankPoints ?? 0);
    const rankPrefix = rankMeta.id !== 'rookie' && !p.isDead && !isDowned ? `${rankMeta.icon} ` : '';
    const hideIdentity = isDisguised && !isSelf && !isFellowImpostor;
    const labelText = p.isDead
      ? `${p.name} (Hồn)`
      : isDowned
      ? `🆘 ${hideIdentity ? '???' : p.name}`
      : hideIdentity
      ? '???'
      : isDisguised && isSelf
      ? `${p.name} (Ẩn)`
      : p.isRescued
      ? `★ ${rankPrefix}${jobPrefix}${p.name}`
      : `${rankPrefix}${jobPrefix}${p.name}`;
    ctx.font = '600 13px "Be Vietnam Pro", sans-serif';
    const textW = Math.max(40, this.measureTextCached(ctx, labelText) + 12);
    ctx.fillStyle = isDowned
      ? 'rgba(136, 19, 55, 0.92)'
      : hideIdentity
      ? 'rgba(15, 23, 42, 0.92)'
      : isSelf
      ? 'rgba(15, 23, 42, 0.88)'
      : p.isRescued
      ? 'rgba(6, 78, 59, 0.82)'
      : 'rgba(15, 23, 42, 0.72)';
    this.roundRect(ctx, -textW / 2, -44, textW, 20, 6);
    ctx.fill();
    // Living impostors look identical to crewmates — only fellow impostors see a red name label!
    // During boarding/combat, ALL friendly Tàu K-8 crew & players wear unmistakable BLUE name labels!
    ctx.fillStyle = p.isDead
      ? '#bae6fd'
      : isDowned
      ? '#fecdd3'
      : hideIdentity
      ? '#94a3b8'
      : isFellowImpostor
      ? '#fb7185'
      : boardingActive
      ? '#60a5fa'
      : isSelf
      ? '#ffffff'
      : p.isRescued
      ? '#6ee7b7'
      : '#e2e8f0';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(labelText, 0, -34);

    // 10-HP segmented pip bar (always visible during boarding, or when damaged)
    const hp5 = getUnitHp5(p);
    if (boardingActive || hp5 < MAX_BOARDING_HP) {
      this.drawHp5Pips(ctx, 0, -52, hp5, MAX_BOARDING_HP, 'ally');
    }

    // Compact tactical squad role badge above friendly AI head!
    if ((boardingActive || p.squadRole === 'caretaker') && p.isBot && p.squadRole && !p.isDead && !isDowned) {
      const rm = SQUAD_ROLE_META[p.squadRole];
      ctx.font = '700 10px "JetBrains Mono", monospace';
      const badgeTxt = `${rm.badge} ${rm.shortLabel}`;
      const bw = 42;
      ctx.fillStyle = 'rgba(6, 10, 18, 0.88)';
      ctx.strokeStyle = rm.color;
      ctx.lineWidth = 1.5;
      this.roundRect(ctx, -bw / 2, -74, bw, 16, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = rm.color;
      ctx.fillText(badgeTxt, 0, -66);
    }

    if (isDowned) {
      const carryCount = p.carrierIds?.length ?? 0;
      const statusText = p.roomId === 'medbay' ? 'Chữa trị tại Y tế!' : `Khiêng: ${carryCount}/2`;
      ctx.font = '700 11px "JetBrains Mono", monospace';
      const sw = Math.max(84, this.measureTextCached(ctx, statusText) + 14);
      ctx.fillStyle = p.roomId === 'medbay' ? 'rgba(6, 95, 70, 0.95)' : 'rgba(120, 53, 15, 0.95)';
      ctx.strokeStyle = p.roomId === 'medbay' ? '#34d399' : '#fbbf24';
      ctx.lineWidth = 1.5;
      this.roundRect(ctx, -sw / 2, -76, sw, 20, 10);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = p.roomId === 'medbay' ? '#d1fae5' : '#fef3c7';
      ctx.fillText(statusText, 0, -66);
    }

    if (p.emote && p.emoteUntil > Date.now() && !p.isDead) {
      const em = EMOTE_MAP.get(p.emote);
      if (em) {
        const floatY = -74 - Math.sin(time * 5) * 4;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, floatY, 18, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.font = '20px system-ui, sans-serif';
        ctx.fillText(em.symbol, 0, floatY + 1);
      }
    }

    if (p.vitals?.isSleeping && !p.isDead) {
      const zzzY = -70 - Math.sin(time * 2.4) * 5;
      ctx.fillStyle = 'rgba(30, 27, 75, 0.92)';
      ctx.strokeStyle = 'rgba(165, 180, 252, 0.85)';
      ctx.lineWidth = 2;
      this.roundRect(ctx, -20, zzzY - 12, 40, 24, 12);
      ctx.fill();
      ctx.stroke();
      ctx.font = '700 13px "Be Vietnam Pro", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#e0e7ff';
      ctx.fillText('💤', 0, zzzY);
    }

    // Cosmetic suit skin trim ring
    if (!p.isDead && p.suitSkinId && p.suitSkinId !== 'standard') {
      const skinColor =
        p.suitSkinId === 'gold'
          ? 'rgba(251, 191, 36, 0.72)'
          : p.suitSkinId === 'neon'
          ? 'rgba(34, 211, 238, 0.78)'
          : 'rgba(232, 121, 249, 0.78)';
      ctx.strokeStyle = skinColor;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(0, 6, 26, 12, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Cosmetic footstep trail sparkles while moving
    if (!p.isDead && p.isMoving && p.trailId && p.trailId !== 'none') {
      const trailColors =
        p.trailId === 'spark'
          ? ['#fef08a', '#facc15', '#fb923c']
          : p.trailId === 'frost'
          ? ['#e0f2fe', '#7dd3fc', '#38bdf8']
          : ['#c084fc', '#38bdf8', '#34d399'];
      for (let i = 0; i < 3; i++) {
        const backX = -Math.cos(p.facing) * (18 + i * 11) + Math.sin(time * 12 + i * 2) * 5;
        const backY = -Math.sin(p.facing) * (14 + i * 9) + 14;
        ctx.fillStyle = trailColors[i % trailColors.length];
        ctx.globalAlpha = 0.75 - i * 0.2;
        ctx.beginPath();
        ctx.arc(backX, backY, 4.5 - i * 1.1, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    // Cosmetic floating mini pet
    if (!p.isDead && p.petId && p.petId !== 'none') {
      const petEmoji =
        p.petId === 'drone_orb'
          ? '🛸'
          : p.petId === 'star_cat'
          ? '🐱'
          : p.petId === 'nebula_jelly'
          ? '🪼'
          : '🚀';
      const px = (Math.cos(p.facing) >= 0 ? -1 : 1) * 32;
      const py = -18 + Math.sin(time * 3.8 + p.x * 0.05) * 6;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.65)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(px, py, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.font = '14px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(petEmoji, px, py + 1);
    }

    ctx.restore();
  }

  private drawHp5Pips(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    hp: number,
    maxHp: number,
    team: 'ally' | 'enemy'
  ): void {
    const pipCount = Math.max(1, maxHp);
    const pipW = pipCount >= 10 ? 5.5 : 10;
    const pipH = 6;
    const gap = pipCount >= 10 ? 1.5 : 2.5;
    const barW = pipCount * pipW + (pipCount - 1) * gap;
    const numW = 28;
    const totalW = barW + 4 + numW;
    const startX = cx - totalW / 2;
    ctx.fillStyle = 'rgba(2, 6, 23, 0.9)';
    this.roundRect(ctx, startX - 3.5, cy - 3, totalW + 7, pipH + 6, 4);
    ctx.fill();
    const isLow = hp > 0 && hp <= Math.ceil(pipCount * 0.3);
    for (let i = 0; i < pipCount; i++) {
      const filled = i < hp;
      ctx.fillStyle = filled
        ? isLow
          ? '#fbbf24'
          : team === 'enemy'
          ? '#f87171'
          : '#38bdf8'
        : 'rgba(100, 116, 139, 0.35)';
      ctx.fillRect(startX + i * (pipW + gap), cy, pipW, pipH);
    }
    ctx.font = '700 9px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = team === 'enemy' ? '#fca5a5' : '#bae6fd';
    ctx.fillText(`${hp}/${pipCount}`, startX + barW + 4, cy + pipH / 2 + 0.5);
  }

  private drawAirlockHatchAndBridge(
    ctx: CanvasRenderingContext2D,
    time: number,
    hazards: ShipHazardState | null,
    selfShipId: ShipSide
  ): void {
    const boarding = hazards?.boarding;
    const isOpen = Boolean(boarding?.airlockOpen);
    const isDocked = Boolean(boarding?.active && boarding.enemyShip);
    const pulse = 0.5 + 0.5 * Math.sin(time * 5);
    const { doorX, doorY, doorW, doorH, portalX, portalY } = SHIP_AIRLOCK;

    ctx.save();

    // Walkable Docking Bridge Tunnel extending North into space when docked with an enemy warship!
    if (isDocked) {
      const bridgeY = doorY - AIRLOCK_BRIDGE_LENGTH;
      const deckX = doorX + 12;
      const deckW = doorW - 24;

      // Exterior bulkhead stub of the OTHER ship at the far end of the bridge
      ctx.fillStyle = selfShipId === 'k8' ? '#3b1521' : '#162538';
      ctx.strokeStyle = selfShipId === 'k8' ? '#f43f5e' : '#38bdf8';
      ctx.lineWidth = 4;
      ctx.fillRect(deckX - 58, bridgeY - 46, deckW + 116, 64);
      ctx.strokeRect(deckX - 58, bridgeY - 46, deckW + 116, 64);

      // Glowing open portal inside the far ship's hatch
      ctx.fillStyle = isOpen
        ? `rgba(52, 211, 153, ${0.32 + pulse * 0.25})`
        : 'rgba(15, 23, 42, 0.9)';
      ctx.fillRect(deckX + 18, bridgeY - 12, deckW - 36, 30);

      // Bridge outer steel rails & shadows
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(deckX - 8, bridgeY + 12, deckW + 16, AIRLOCK_BRIDGE_LENGTH);

      // Steel deck surface
      ctx.fillStyle = '#1e293b';
      ctx.strokeStyle = isOpen ? '#34d399' : '#f59e0b';
      ctx.lineWidth = 5;
      ctx.fillRect(deckX, bridgeY + 12, deckW, AIRLOCK_BRIDGE_LENGTH);
      ctx.strokeRect(deckX, bridgeY + 12, deckW, AIRLOCK_BRIDGE_LENGTH);

      // Crosswalk steel grating lines along the bridge
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.24)';
      ctx.lineWidth = 2;
      for (let gy = doorY; gy > bridgeY + 18; gy -= 22) {
        ctx.beginPath();
        ctx.moveTo(deckX + 10, gy);
        ctx.lineTo(deckX + deckW - 10, gy);
        ctx.stroke();
      }

      // Guardrail side lights
      for (let ly = doorY - 10; ly > bridgeY + 24; ly -= 48) {
        ctx.fillStyle = isOpen ? '#6ee7b7' : '#fbbf24';
        ctx.fillRect(deckX - 4, ly - 5, 7, 10);
        ctx.fillRect(deckX + deckW - 3, ly - 5, 7, 10);
      }

      // Animated directional chevron lights pointing across the bridge
      ctx.fillStyle = isOpen ? `rgba(52, 211, 153, ${0.45 + pulse * 0.45})` : 'rgba(245, 158, 11, 0.35)';
      for (let sy = doorY - 22; sy > bridgeY + 36; sy -= 48) {
        ctx.beginPath();
        ctx.moveTo(portalX, sy - 14);
        ctx.lineTo(portalX - 24, sy + 4);
        ctx.lineTo(portalX + 24, sy + 4);
        ctx.closePath();
        ctx.fill();
      }

      // Far-end ship destination banner
      ctx.font = '700 18px "Chakra Petch", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = selfShipId === 'k8' ? '#fda4af' : '#7dd3fc';
      ctx.fillText(
        selfShipId === 'k8' ? `▲ ${boarding?.enemyShip?.name ?? 'TÀU ĐỊCH'}` : '▲ VỀ TÀU K-8',
        portalX,
        bridgeY - 20
      );
      if (isOpen) {
        ctx.font = '700 13px "Chakra Petch", sans-serif';
        ctx.fillStyle = '#6ee7b7';
        ctx.fillText('ĐI QUA CẦU ĐỂ ĐỔ BỘ ▲', portalX, bridgeY + 34);
      }
    }

    // Airlock steel floor pad inside top of east_spine
    ctx.fillStyle = selfShipId === 'enemy' ? '#3b1521' : '#162538';
    ctx.strokeStyle = isOpen ? '#34d399' : '#f59e0b';
    ctx.lineWidth = 4;
    this.roundRect(ctx, doorX, doorY, doorW, doorH + 56, 12);
    ctx.fill();
    ctx.stroke();

    // Hazard chevron stripes across the threshold
    ctx.save();
    ctx.beginPath();
    ctx.rect(doorX + 8, doorY + doorH - 18, doorW - 16, 20);
    ctx.clip();
    ctx.fillStyle = '#f59e0b';
    for (let sx = doorX - 20; sx < doorX + doorW + 20; sx += 28) {
      ctx.beginPath();
      ctx.moveTo(sx, doorY + doorH + 4);
      ctx.lineTo(sx + 14, doorY + doorH + 4);
      ctx.lineTo(sx + 28, doorY + doorH - 22);
      ctx.lineTo(sx + 14, doorY + doorH - 22);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Sliding heavy hydraulic airlock blast doors
    const panelW = (doorW - 20) / 2;
    const slide = isOpen ? panelW * 0.78 : 0;
    ctx.fillStyle = '#334155';
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 3;
    ctx.fillRect(doorX + 10 - slide, doorY + 12, panelW, doorH - 34);
    ctx.strokeRect(doorX + 10 - slide, doorY + 12, panelW, doorH - 34);
    ctx.fillRect(doorX + 10 + panelW + slide, doorY + 12, panelW, doorH - 34);
    ctx.strokeRect(doorX + 10 + panelW + slide, doorY + 12, panelW, doorH - 34);

    // Open portal energy shimmer
    if (isOpen) {
      ctx.fillStyle = isDocked
        ? `rgba(52, 211, 153, ${0.22 + pulse * 0.22})`
        : `rgba(56, 189, 248, ${0.18 + pulse * 0.16})`;
      ctx.fillRect(doorX + 26, doorY + 12, doorW - 52, doorH - 34);
    }

    // Crisp status LED sign
    ctx.fillStyle = 'rgba(2, 6, 23, 0.92)';
    ctx.strokeStyle = isOpen ? '#34d399' : '#f43f5e';
    ctx.lineWidth = 2.5;
    this.roundRect(ctx, portalX - 102, doorY + doorH + 10, 204, 34, 8);
    ctx.fill();
    ctx.stroke();

    ctx.font = '700 14px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = isOpen ? '#6ee7b7' : '#fda4af';
    const label = isDocked
      ? isOpen
        ? 'CỬA RA/VÀO: MỞ [O]'
        : 'CỬA RA/VÀO: ĐÓNG [O]'
      : isOpen
      ? 'CỬA TÀU: ĐANG MỞ [O]'
      : 'CỬA RA/VÀO TÀU [O]';
    ctx.fillText(label, portalX, doorY + doorH + 27);

    // Outer subtle beacon ring around portal center
    ctx.strokeStyle = isOpen ? `rgba(52, 211, 153, ${0.35 + pulse * 0.4})` : `rgba(245, 158, 11, ${0.25 + pulse * 0.3})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(portalX, portalY, 44 + pulse * 8, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }

  private drawEnemyShipOverlays(
    ctx: CanvasRenderingContext2D,
    time: number,
    hazards: ShipHazardState | null
  ): void {
    const enemy = hazards?.boarding?.enemyShip;
    if (!enemy) return;
    const pulse = 0.5 + 0.5 * Math.sin(time * 5);

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Sabotage targets
    for (const [rid, meta] of Object.entries(ENEMY_SABOTAGE_ROOMS)) {
      const room = ROOM_MAP.get(rid as RoomId);
      if (!room || !meta) continue;
      const done = enemy.sabotagedRooms.includes(rid as RoomId);
      ctx.fillStyle = done ? 'rgba(6, 78, 59, 0.85)' : `rgba(159, 18, 57, ${0.72 + pulse * 0.2})`;
      ctx.strokeStyle = done ? '#34d399' : '#fb7185';
      ctx.lineWidth = 2.5;
      this.roundRect(ctx, room.waypointX - 74, room.waypointY - 58, 148, 28, 8);
      ctx.fill();
      ctx.stroke();
      ctx.font = '700 13px "Be Vietnam Pro", sans-serif';
      ctx.fillStyle = done ? '#a7f3d0' : '#ffe4e6';
      ctx.fillText(done ? '✓ ĐÃ PHÁ HỦY' : '💥 ĐÁNH PHÁ [E]', room.waypointX, room.waypointY - 44);
    }

    // Loot targets
    for (const [rid, meta] of Object.entries(ENEMY_LOOT_ROOMS)) {
      const room = ROOM_MAP.get(rid as RoomId);
      if (!room || !meta) continue;
      const done = enemy.lootedRooms.includes(rid as RoomId);
      ctx.fillStyle = done ? 'rgba(30, 41, 59, 0.78)' : `rgba(146, 64, 14, ${0.78 + pulse * 0.18})`;
      ctx.strokeStyle = done ? '#64748b' : '#fbbf24';
      ctx.lineWidth = 2.5;
      this.roundRect(ctx, room.waypointX - 68, room.waypointY + 34, 136, 28, 8);
      ctx.fill();
      ctx.stroke();
      ctx.font = '700 13px "Be Vietnam Pro", sans-serif';
      ctx.fillStyle = done ? '#94a3b8' : '#fef3c7';
      ctx.fillText(done ? '✓ ĐÃ CƯỚP' : '💰 CƯỚP ĐỒ [F]', room.waypointX, room.waypointY + 48);
    }
    ctx.restore();
  }

  private drawEnemyCrewUnit(ctx: CanvasRenderingContext2D, en: EnemyCrewUnit, time: number): void {
    const suit = SUIT_MAP.get(en.colorId) ?? SUIT_COLORS[1];
    const isDowned = en.isDowned;
    const pulse = 0.5 + 0.5 * Math.sin(time * 7);
    const bob = isDowned
      ? 8
      : en.isMoving
      ? Math.sin(time * 14 + en.x * 0.05) * 3.5
      : Math.sin(time * 2.5) * 1.1;

    ctx.save();
    ctx.translate(en.x, en.y);

    // Same soft ground shadow as friendly crew
    ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
    ctx.beginPath();
    ctx.ellipse(0, 14, 15, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    if (isDowned) {
      ctx.strokeStyle = `rgba(244, 63, 94, ${0.45 + pulse * 0.45})`;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.ellipse(0, 8, 28 + pulse * 7, 16 + pulse * 4, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.translate(0, isDowned ? 8 : bob);

    const faceCos = Math.cos(en.facing);
    const faceSin = Math.sin(en.facing);
    const flipX = faceCos < -0.15 ? -1 : 1;

    ctx.save();
    if (isDowned) {
      ctx.rotate(Math.PI / 2.2);
    }

    // Identical walking feet swing animation as friendly astronauts
    if (!isDowned) {
      const step = en.isMoving ? Math.sin(time * 14 + en.x * 0.05) * 5 : 0;
      ctx.fillStyle = suit.shadow;
      ctx.beginPath();
      ctx.ellipse(-6, 12 + step * 0.5, 5, 4, 0, 0, Math.PI * 2);
      ctx.ellipse(6, 12 - step * 0.5, 5, 4, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Identical rounded backpack
    ctx.fillStyle = suit.shadow;
    ctx.strokeStyle = '#090f1a';
    ctx.lineWidth = 2.5;
    this.roundRect(ctx, flipX === 1 ? -19 : 7, -10, 12, 22, 5);
    ctx.fill();
    ctx.stroke();

    // Identical astronaut suit body (with subtle crimson outline tint for downed/enemy clarity)
    ctx.fillStyle = suit.primary;
    ctx.strokeStyle = isDowned ? '#fb7185' : '#090f1a';
    ctx.lineWidth = 3;
    this.roundRect(ctx, -14, -18, 28, 30, 12);
    ctx.fill();
    ctx.stroke();

    // Identical top glossy highlight
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    this.roundRect(ctx, -10, -15, 20, 8, 4);
    ctx.fill();

    // Identical directional visor + white specular reflection
    const vx = faceCos * 6;
    const vy = -6 + faceSin * 3;
    ctx.fillStyle = suit.visor;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(vx, vy, 9, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath();
    ctx.ellipse(vx - 2.5, vy - 2, 3, 1.5, -0.3, 0, Math.PI * 2);
    ctx.fill();

    // Weapon barrel
    if (!isDowned) {
      ctx.strokeStyle = '#fca5a5';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(faceCos * 6, -2 + faceSin * 4);
      ctx.lineTo(faceCos * 26, -2 + faceSin * 20);
      ctx.stroke();
    }
    ctx.restore();

    // Unmistakable RED enemy nameplate (golden crown for Captain / Commander!)
    const roleTag = en.isCommander
      ? '👑 '
      : en.role === 'medic'
        ? '🩺 '
        : en.role === 'engineer'
          ? '🔧 '
          : en.role === 'counter_boarder'
            ? '⚡ '
            : '⚔ ';
    const labelText = isDowned ? `🆘 ${en.name}` : `${roleTag}${en.name}`;
    ctx.font = '700 13px "Be Vietnam Pro", sans-serif';
    const textW = Math.max(44, this.measureTextCached(ctx, labelText) + 12);
    ctx.fillStyle = en.isCommander && !isDowned ? 'rgba(69, 26, 3, 0.94)' : 'rgba(76, 5, 25, 0.92)';
    ctx.strokeStyle = en.isCommander && !isDowned ? '#fbbf24' : 'rgba(248, 113, 113, 0.8)';
    ctx.lineWidth = 1.5;
    this.roundRect(ctx, -textW / 2, -44, textW, 20, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f87171';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(labelText, 0, -34);

    // 10-HP segmented pip bar (RED for enemy team)
    this.drawHp5Pips(ctx, 0, -54, en.hp5, en.maxHp5, 'enemy');

    if (isDowned) {
      const carryText = en.roomId === 'medbay' ? 'Địch đang cứu!' : `Địch khiêng: ${en.carrierIds.length}/2`;
      ctx.font = '700 11px "JetBrains Mono", monospace';
      const sw = Math.max(90, this.measureTextCached(ctx, carryText) + 12);
      ctx.fillStyle = 'rgba(136, 19, 55, 0.95)';
      ctx.strokeStyle = '#fb7185';
      ctx.lineWidth = 1.5;
      this.roundRect(ctx, -sw / 2, -76, sw, 20, 10);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffe4e6';
      ctx.fillText(carryText, 0, -66);
    }

    ctx.restore();
  }

  private drawBoardingProjectiles(
    ctx: CanvasRenderingContext2D,
    projectiles: { shipId: ShipSide; x: number; y: number; color: string; vx: number; vy: number }[],
    selfShipId: ShipSide
  ): void {
    if (!projectiles || projectiles.length === 0) return;
    ctx.save();
    for (const pr of projectiles) {
      if (pr.shipId !== selfShipId) continue;
      ctx.strokeStyle = pr.color;
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(pr.x, pr.y);
      ctx.lineTo(pr.x - pr.vx * 0.025, pr.y - pr.vy * 0.025);
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawTacticalCovers(
    ctx: CanvasRenderingContext2D,
    selfShipId: ShipSide,
    viewMinX: number,
    viewMaxX: number,
    viewMinY: number,
    viewMaxY: number
  ): void {
    ctx.save();
    for (const c of TACTICAL_COVERS) {
      if (c.shipId !== 'both' && c.shipId !== selfShipId) continue;
      if (c.x + c.w < viewMinX - 40 || c.x > viewMaxX + 40 || c.y + c.h < viewMinY - 40 || c.y > viewMaxY + 40) continue;
      // Soft drop shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
      this.roundRect(ctx, c.x + 4, c.y + 6, c.w, c.h, 6);
      ctx.fill();
      if (c.kind === 'sandbag') {
        ctx.fillStyle = '#92400e';
        ctx.strokeStyle = '#fbbf24';
      } else if (c.kind === 'console') {
        ctx.fillStyle = '#1e293b';
        ctx.strokeStyle = '#38bdf8';
      } else {
        ctx.fillStyle = '#334155';
        ctx.strokeStyle = '#94a3b8';
      }
      ctx.lineWidth = 2.5;
      this.roundRect(ctx, c.x, c.y, c.w, c.h, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.fillRect(c.x + 5, c.y + 4, Math.max(8, c.w - 10), Math.max(3, c.h * 0.25));
      ctx.font = '700 9px "Chakra Petch", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(226, 232, 240, 0.85)';
      ctx.fillText('🛡 CHE', c.x + c.w / 2, c.y + c.h / 2 + 2);
    }
    ctx.restore();
  }

  private drawTacticalMines(
    ctx: CanvasRenderingContext2D,
    deployables: NonNullable<ShipHazardState['boarding']>['deployables'],
    selfShipId: ShipSide,
    time: number
  ): void {
    if (!deployables) return;
    const pulse = 0.5 + 0.5 * Math.sin(time * 9);
    ctx.save();
    for (const d of deployables) {
      if (d.kind !== 'laser_mine' || d.shipId !== selfShipId) continue;
      ctx.strokeStyle = `rgba(244, 63, 94, ${0.35 + pulse * 0.45})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(d.x, d.y, 18 + pulse * 8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#1f2937';
      ctx.strokeStyle = '#fb7185';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(d.x, d.y, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = pulse > 0.5 ? '#ff2a55' : '#881337';
      ctx.beginPath();
      ctx.arc(d.x, d.y, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawSmokeClouds(
    ctx: CanvasRenderingContext2D,
    deployables: NonNullable<ShipHazardState['boarding']>['deployables'],
    selfShipId: ShipSide,
    time: number
  ): void {
    if (!deployables) return;
    const now = Date.now();
    ctx.save();
    for (const d of deployables) {
      if (d.kind !== 'smoke_bomb' || d.shipId !== selfShipId || now >= d.expiresAt) continue;
      const leftRatio = Math.min(1, (d.expiresAt - now) / 2500);
      const grad = ctx.createRadialGradient(d.x, d.y, 12, d.x, d.y, d.radius);
      grad.addColorStop(0, `rgba(226, 232, 240, ${0.68 * leftRatio})`);
      grad.addColorStop(0.65, `rgba(148, 163, 184, ${0.46 * leftRatio})`);
      grad.addColorStop(1, 'rgba(100, 116, 139, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius + Math.sin(time * 2.5) * 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = '700 11px "Chakra Petch", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = `rgba(15, 23, 42, ${0.85 * leftRatio})`;
      ctx.fillText('KHÓI CHE TẦM NHÌN', d.x, d.y);
    }
    ctx.restore();
  }

  private drawK8BrigZone(ctx: CanvasRenderingContext2D, time: number, hazards: ShipHazardState | null): void {
    const { x, y, w, h, centerX, centerY } = K8_BRIG_ZONE;
    const prisoners = hazards?.prisoners ?? [];
    const pulse = 0.5 + 0.5 * Math.sin(time * 3);
    ctx.save();
    ctx.fillStyle = 'rgba(30, 41, 59, 0.72)';
    ctx.strokeStyle = prisoners.length > 0 ? `rgba(251, 191, 36, ${0.65 + pulse * 0.35})` : 'rgba(148, 163, 184, 0.5)';
    ctx.lineWidth = 3;
    this.roundRect(ctx, x, y, w, h, 12);
    ctx.fill();
    ctx.stroke();

    // Vertical laser cell bars
    ctx.strokeStyle = prisoners.length > 0 ? 'rgba(251, 191, 36, 0.35)' : 'rgba(148, 163, 184, 0.2)';
    ctx.lineWidth = 2;
    for (let bx = x + 22; bx < x + w - 16; bx += 22) {
      ctx.beginPath();
      ctx.moveTo(bx, y + 8);
      ctx.lineTo(bx, y + h - 8);
      ctx.stroke();
    }

    ctx.font = '700 13px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = prisoners.length > 0 ? '#fde68a' : '#cbd5e1';
    ctx.fillText(`🔒 PHÒNG GIAM (${prisoners.length})`, centerX, centerY - 12);
    ctx.font = '600 10px "Be Vietnam Pro", sans-serif';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText('Nhốt tù binh · Chuộc quân', centerX, centerY + 8);
    ctx.restore();
  }

  private drawBossStructures(ctx: CanvasRenderingContext2D, time: number, hazards: ShipHazardState | null): void {
    const boarding = hazards?.boarding;
    if (!boarding?.active) return;
    ctx.save();

    if (boarding.isBossBattle) {
      // Draw breakable steel blast doors
      if (boarding.blastDoors) {
        for (const door of boarding.blastDoors) {
          if (door.broken) continue;
          ctx.fillStyle = '#1e293b';
          ctx.strokeStyle = '#f59e0b';
          ctx.lineWidth = 3;
          this.roundRect(ctx, door.x, door.y, door.w, door.h, 6);
          ctx.fill();
          ctx.stroke();
          const pct = Math.max(0, door.hp / Math.max(1, door.maxHp));
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(door.x + 8, door.y + door.h - 10, door.w - 16, 6);
          ctx.fillStyle = '#f59e0b';
          ctx.fillRect(door.x + 8, door.y + door.h - 10, (door.w - 16) * pct, 6);
          ctx.font = '700 10px "Chakra Petch", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillStyle = '#fde68a';
          ctx.fillText(`🔒 ${door.hp}/${door.maxHp}`, door.x + door.w / 2, door.y + 16);
        }
      }

      // Draw Boss automated laser turrets
      if (boarding.autoTurrets) {
        const pulse = 0.5 + 0.5 * Math.sin(time * 8);
        for (const tur of boarding.autoTurrets) {
          if (tur.destroyed) continue;
          ctx.save();
          ctx.translate(tur.x, tur.y);
          ctx.fillStyle = '#334155';
          ctx.strokeStyle = `rgba(249, 115, 22, ${0.7 + pulse * 0.3})`;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(0, 0, 20, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.rotate(tur.facing);
          ctx.fillStyle = '#fb923c';
          ctx.fillRect(6, -5, 18, 4);
          ctx.fillRect(6, 1, 18, 4);
          ctx.restore();
          const pct = Math.max(0, tur.hp / Math.max(1, tur.maxHp));
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(tur.x - 18, tur.y - 30, 36, 5);
          ctx.fillStyle = '#fb923c';
          ctx.fillRect(tur.x - 18, tur.y - 30, 36 * pct, 5);
        }
      }
    }

    // Bridge capture ring when enemy helm is being captured (ALL boarding battles!)
    const capPct = (boarding.bridgeCaptureProgress ?? 0) / BRIDGE_CAPTURE_SECONDS;
    const helm = ROOM_MAP.get('helm');
    if (helm && capPct > 0.01) {
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(helm.waypointX, helm.waypointY, 68, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, capPct));
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawBoardingObjectivesOverlay(
    ctx: CanvasRenderingContext2D,
    time: number,
    hazards: ShipHazardState | null,
    shipId: ShipSide
  ): void {
    const boarding = hazards?.boarding;
    const obj = boarding?.objectives;
    if (!boarding?.active || !obj || boarding.enemyShip?.surrendered) return;
    const pulse = 0.5 + 0.5 * Math.sin(time * 5);
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (shipId === 'enemy') {
      // Enemy Reactor Core Sabotage marker
      if (!obj.coreSabotage.completed) {
        const { x, y, progressSec, durationSec } = obj.coreSabotage;
        const pct = Math.min(1, progressSec / Math.max(1, durationSec));
        ctx.fillStyle = `rgba(249, 115, 22, ${0.18 + pulse * 0.14})`;
        ctx.strokeStyle = `rgba(251, 146, 60, ${0.7 + pulse * 0.3})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(x, y, 58, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        if (pct > 0.01) {
          ctx.strokeStyle = '#fef08a';
          ctx.lineWidth = 6;
          ctx.beginPath();
          ctx.arc(x, y, 66, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * pct);
          ctx.stroke();
        }
        ctx.font = '800 12px "Chakra Petch", sans-serif';
        ctx.fillStyle = '#fed7aa';
        ctx.fillText('💥 PHÁ LÕI PHẢN ỨNG', x, y - 6);
        ctx.font = '700 10px "JetBrains Mono", monospace';
        ctx.fillStyle = '#fef08a';
        ctx.fillText(
          pct > 0 ? `${progressSec.toFixed(1)}/${durationSec}s` : `Đứng gần ${durationSec}s (+${obj.coreSabotage.rewardCredits}🪙)`,
          x,
          y + 12
        );
      }

      // Hostage Rescue marker
      if (!obj.hostageRescue.rescued) {
        const { x, y, name, progressSec, durationSec } = obj.hostageRescue;
        const pct = Math.min(1, progressSec / Math.max(1, durationSec));
        ctx.fillStyle = `rgba(14, 165, 233, ${0.18 + pulse * 0.14})`;
        ctx.strokeStyle = `rgba(56, 189, 248, ${0.7 + pulse * 0.3})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(x, y, 50, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        if (pct > 0.01) {
          ctx.strokeStyle = '#34d399';
          ctx.lineWidth = 6;
          ctx.beginPath();
          ctx.arc(x, y, 58, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * pct);
          ctx.stroke();
        }
        ctx.font = '800 12px "Chakra Petch", sans-serif';
        ctx.fillStyle = '#e0f2fe';
        ctx.fillText(`🆘 CỨU ${name.toUpperCase()}`, x, y - 6);
        ctx.font = '700 10px "JetBrains Mono", monospace';
        ctx.fillStyle = '#6ee7b7';
        ctx.fillText(
          pct > 0 ? `${progressSec.toFixed(1)}/${durationSec}s` : `Giữ ${durationSec}s (+${obj.hostageRescue.rewardCredits}🪙)`,
          x,
          y + 12
        );
      }
    } else if (boarding.isCounterRaid && obj.k8RaidTarget) {
      // K-8 Surprise Ambush target warning ring so defenders immediately know where to rally!
      const raidTarget = obj.k8RaidTarget;
      const isBrig = raidTarget === 'brig';
      const targetRoom = raidTarget === 'brig' ? null : ROOM_MAP.get(raidTarget);
      const tx = isBrig ? K8_BRIG_ZONE.centerX : (targetRoom?.waypointX ?? K8_BRIG_ZONE.centerX);
      const ty = isBrig ? K8_BRIG_ZONE.centerY : (targetRoom?.waypointY ?? K8_BRIG_ZONE.centerY);
      const dur = obj.k8RaidDurationSec ?? 8;
      const prog = obj.k8RaidProgressSec ?? 0;
      const pct = Math.min(1, prog / Math.max(1, dur));
      ctx.strokeStyle = `rgba(244, 63, 94, ${0.65 + pulse * 0.35})`;
      ctx.lineWidth = 4;
      ctx.setLineDash([10, 6]);
      ctx.beginPath();
      ctx.arc(tx, ty, 78 + pulse * 8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      if (pct > 0.01) {
        ctx.strokeStyle = '#fb7185';
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.arc(tx, ty, 88, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * pct);
        ctx.stroke();
      }
      ctx.font = '800 12px "Chakra Petch", sans-serif';
      ctx.fillStyle = '#fecdd3';
      ctx.fillText(
        isBrig ? '🚨 BẢO VỆ PHÒNG GIAM!' : `🚨 ĐỊCH PHÁ ${(targetRoom?.shortName ?? 'MỤC TIÊU').toUpperCase()}!`,
        tx,
        ty - 94
      );
    }

    ctx.restore();
  }

  private roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }
}
