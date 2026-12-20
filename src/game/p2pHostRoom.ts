import { getMissionById } from '../shared/missions';
import {
  clampToWalkable,
  getRoomAtPoint,
  sanitizeChatText,
  sanitizePlayerName,
} from '../shared/physics';
import {
  addBonusTime,
  createRepairRound,
  markStationRepaired,
  resolveRoundStatus,
  spawnImpactFaults,
} from '../shared/repairs';
import {
  MEDBAY_RESPAWN_POINT,
  advanceShipHazards,
  applyAntivirusSpray,
  applyMissionRewardsToVitals,
  createInitialHazards,
  createInitialVitals,
  defeatNearestAsteroid,
  maybeSpawnOutbreakNest,
  rechargeShieldLayer,
  revealAllNests,
  spawnIncomingAsteroid,
  tickOutbreakAndZombies,
  tickPlayerVitals,
} from '../shared/shipHazards';
import { SPAWN_POINTS, getRoomById } from '../shared/shipLayout';
import {
  EMOTES,
  MAX_PLAYERS_PER_ROOM,
  SUIT_COLORS,
  type ChatMessage,
  type ClientToServerMessage,
  type EmoteId,
  type PlayerState,
  type RepairRoundState,
  type ServerToClientMessage,
  type ShipHazardState,
} from '../shared/types';

const VALID_COLORS = new Set(SUIT_COLORS.map((c) => c.id));
const VALID_EMOTES = new Set<EmoteId>(EMOTES.map((e) => e.id));
const MAX_CHAT_HISTORY = 40;

function makeId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function safeColor(raw: unknown): string {
  if (typeof raw === 'string' && VALID_COLORS.has(raw)) return raw;
  return SUIT_COLORS[0].id;
}

export interface HostRoomTransport {
  sendTo: (playerId: string, msg: ServerToClientMessage) => void;
  broadcast: (msg: ServerToClientMessage, excludeId?: string) => void;
}

interface RateRecord {
  lastMsgTime: number;
  msgCount: number;
}

/**
 * Browser-side authoritative room simulation for Host-Authoritative WebRTC P2P.
 * Reuses the exact shared physics, repairs, missions, hazards, and outbreak logic
 * as server.ts so rooms work on static hosts (Vercel, Netlify, GitHub Pages)
 * with zero backend server and zero Firebase write quota usage.
 */
export class P2PHostRoom {
  readonly code: string;
  readonly hostId: string;
  private players = new Map<string, PlayerState>();
  private rates = new Map<string, RateRecord>();
  private chat: ChatMessage[] = [];
  private repairs: RepairRoundState;
  private hazards: ShipHazardState;
  private transport: HostRoomTransport;
  private sweepTimer: number | null = null;

  constructor(code: string, hostId: string, transport: HostRoomTransport, now = Date.now()) {
    this.code = code;
    this.hostId = hostId;
    this.transport = transport;
    this.repairs = createRepairRound(now, { roundNumber: 1 });
    this.hazards = createInitialHazards(now);
  }

  start(): void {
    if (this.sweepTimer !== null) return;
    this.sweepTimer = window.setInterval(() => this.tick(Date.now()), 1000);
  }

  destroy(): void {
    if (this.sweepTimer !== null) {
      window.clearInterval(this.sweepTimer);
      this.sweepTimer = null;
    }
    this.players.clear();
    this.rates.clear();
  }

  getPlayerCount(): number {
    return this.players.size;
  }

  hasPlayer(id: string): boolean {
    return this.players.has(id);
  }

  addPlayer(playerId: string, rawName: unknown, rawColor: unknown, isHost: boolean): boolean {
    if (this.players.has(playerId)) {
      // Idempotent reconnect snapshot
      const existing = this.players.get(playerId)!;
      this.repairs = resolveRoundStatus(this.repairs, Date.now());
      this.transport.sendTo(playerId, {
        type: 'room_joined',
        roomCode: this.code,
        selfId: existing.id,
        players: Array.from(this.players.values()),
        chat: this.chat.slice(-MAX_CHAT_HISTORY),
        repairs: this.repairs,
        hazards: this.hazards,
        isHost,
      });
      return true;
    }

    if (this.players.size >= MAX_PLAYERS_PER_ROOM) {
      this.transport.sendTo(playerId, {
        type: 'error',
        message: `Phòng ${this.code} đã đủ ${MAX_PLAYERS_PER_ROOM} người chơi.`,
      });
      return false;
    }

    const spawnIdx = this.players.size % SPAWN_POINTS.length;
    const spawn = SPAWN_POINTS[spawnIdx];
    const name = sanitizePlayerName(typeof rawName === 'string' ? rawName : '');
    const colorId = safeColor(rawColor);

    const playerState: PlayerState = {
      id: playerId,
      name,
      colorId,
      x: spawn.x,
      y: spawn.y,
      vx: 0,
      vy: 0,
      facing: 0,
      roomId: getRoomAtPoint(spawn.x, spawn.y),
      emote: null,
      emoteUntil: 0,
      isMoving: false,
      linkMode: isHost ? 'local' : 'p2p',
      vitals: createInitialVitals(),
    };

    this.players.set(playerId, playerState);
    this.rates.set(playerId, { lastMsgTime: Date.now(), msgCount: 0 });
    this.repairs = resolveRoundStatus(this.repairs, Date.now());

    this.transport.sendTo(playerId, {
      type: 'room_joined',
      roomCode: this.code,
      selfId: playerId,
      players: Array.from(this.players.values()),
      chat: this.chat.slice(-MAX_CHAT_HISTORY),
      repairs: this.repairs,
      hazards: this.hazards,
      isHost,
    });

    this.transport.broadcast({ type: 'player_joined', player: playerState }, playerId);
    return true;
  }

  removePlayer(playerId: string): void {
    if (!this.players.delete(playerId)) return;
    this.rates.delete(playerId);
    this.transport.broadcast({ type: 'player_left', playerId });
  }

  handleMessage(senderId: string, msg: ClientToServerMessage, now = Date.now()): void {
    if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') return;

    // Rate limit per peer (max 90 msgs/sec)
    const rate = this.rates.get(senderId) ?? { lastMsgTime: now, msgCount: 0 };
    if (now - rate.lastMsgTime > 1000) {
      rate.lastMsgTime = now;
      rate.msgCount = 0;
    }
    rate.msgCount++;
    this.rates.set(senderId, rate);
    if (rate.msgCount > 90) return;

    switch (msg.type) {
      case 'join_room': {
        this.addPlayer(senderId, msg.name, msg.colorId, senderId === this.hostId);
        break;
      }

      case 'leave_room': {
        this.removePlayer(senderId);
        break;
      }

      case 'move': {
        const player = this.players.get(senderId);
        if (!player) return;

        const clamped = clampToWalkable(Number(msg.x), Number(msg.y), player.x, player.y);
        const vx = Number.isFinite(msg.vx) ? Math.max(-500, Math.min(500, Number(msg.vx))) : 0;
        const vy = Number.isFinite(msg.vy) ? Math.max(-500, Math.min(500, Number(msg.vy))) : 0;
        const facing = Number.isFinite(msg.facing) ? Number(msg.facing) : player.facing;
        const isMoving = Boolean(msg.isMoving);
        const roomId = getRoomAtPoint(clamped.x, clamped.y);

        player.x = clamped.x;
        player.y = clamped.y;
        player.vx = vx;
        player.vy = vy;
        player.facing = facing;
        player.isMoving = isMoving;
        player.roomId = roomId;

        this.transport.broadcast(
          {
            type: 'player_moved',
            playerId: senderId,
            x: clamped.x,
            y: clamped.y,
            vx,
            vy,
            facing,
            isMoving,
            roomId,
          },
          senderId
        );
        break;
      }

      case 'emote': {
        const player = this.players.get(senderId);
        if (!player) return;
        if (typeof msg.emote !== 'string' || !VALID_EMOTES.has(msg.emote)) return;

        const emoteUntil = now + 2600;
        player.emote = msg.emote;
        player.emoteUntil = emoteUntil;

        this.transport.broadcast({
          type: 'player_emote',
          playerId: senderId,
          emote: msg.emote,
          emoteUntil,
        });
        break;
      }

      case 'chat': {
        const player = this.players.get(senderId);
        if (!player) return;
        const text = sanitizeChatText(typeof msg.text === 'string' ? msg.text : '');
        if (!text) return;

        const chatMsg: ChatMessage = {
          id: makeId(),
          playerId: senderId,
          playerName: player.name,
          colorId: player.colorId,
          text,
          timestamp: now,
        };
        this.chat.push(chatMsg);
        if (this.chat.length > MAX_CHAT_HISTORY) {
          this.chat.shift();
        }
        this.transport.broadcast({ type: 'chat_message', message: chatMsg });
        break;
      }

      case 'update_profile': {
        const player = this.players.get(senderId);
        if (!player) return;
        player.name = sanitizePlayerName(typeof msg.name === 'string' ? msg.name : '');
        player.colorId = safeColor(msg.colorId);
        this.transport.broadcast({
          type: 'player_updated',
          playerId: senderId,
          name: player.name,
          colorId: player.colorId,
        });
        break;
      }

      case 'repair_complete': {
        const player = this.players.get(senderId);
        if (!player) return;
        if (typeof msg.stationId !== 'string' || msg.stationId.length === 0 || msg.stationId.length > 40) {
          return;
        }

        const prevStatus = this.repairs.status;
        if (prevStatus === 'failed') return;
        const res = markStationRepaired(this.repairs, msg.stationId, player.name, now);
        this.repairs = res.round;
        if (res.changed) {
          this.transport.broadcast({
            type: 'repair_state',
            repairs: this.repairs,
            lastFixed: { stationId: msg.stationId, playerName: player.name },
          });
        } else if (prevStatus !== this.repairs.status) {
          this.transport.broadcast({ type: 'repair_state', repairs: this.repairs });
        }
        break;
      }

      case 'repair_start_round': {
        if (!this.players.has(senderId)) return;
        this.repairs = resolveRoundStatus(this.repairs, now);
        if (this.repairs.status === 'active') return;

        if (this.repairs.status === 'failed') {
          this.repairs = createRepairRound(now, { roundNumber: 1 });
          this.hazards = createInitialHazards(now);
          let idx = 0;
          for (const player of this.players.values()) {
            const spawn = SPAWN_POINTS[idx % SPAWN_POINTS.length];
            idx++;
            player.x = spawn.x;
            player.y = spawn.y;
            player.vx = 0;
            player.vy = 0;
            player.isMoving = false;
            player.roomId = getRoomAtPoint(spawn.x, spawn.y);
            player.vitals = createInitialVitals();
            this.transport.sendTo(player.id, {
              type: 'player_vitals',
              playerId: player.id,
              vitals: player.vitals,
              respawned: { x: spawn.x, y: spawn.y, toSpawn: true },
            });
            this.transport.broadcast(
              {
                type: 'player_moved',
                playerId: player.id,
                x: spawn.x,
                y: spawn.y,
                vx: 0,
                vy: 0,
                facing: 0,
                isMoving: false,
                roomId: player.roomId,
              },
              player.id
            );
          }
          this.transport.broadcast({ type: 'hazard_state', hazards: this.hazards });
          this.transport.broadcast({ type: 'repair_state', repairs: this.repairs });
          break;
        }

        const nextRoundNumber = this.repairs.roundNumber + 1;
        const durationSec =
          typeof msg.durationSec === 'number' && Number.isFinite(msg.durationSec)
            ? msg.durationSec
            : undefined;
        const count =
          typeof msg.count === 'number' && Number.isFinite(msg.count) ? msg.count : undefined;
        this.repairs = createRepairRound(now, {
          roundNumber: nextRoundNumber,
          durationSec,
          count,
        });
        this.transport.broadcast({ type: 'repair_state', repairs: this.repairs });
        break;
      }

      case 'mission_complete': {
        const player = this.players.get(senderId);
        if (!player) return;
        if (this.repairs.status === 'failed') return;
        if (typeof msg.missionId !== 'string') return;
        const mission = getMissionById(msg.missionId);
        if (!mission) return;

        if (mission.cooldownSec > 0) {
          const readyAt = this.hazards.missionCooldowns[mission.id] ?? 0;
          if (now < readyAt) return;
        }

        let hz: ShipHazardState = { ...this.hazards };
        let repairsChanged = false;
        let eventKind: 'shield_recharged' | 'asteroid_defeated' | 'mission_done' = 'mission_done';
        let eventMessage = `${player.name} hoàn thành: ${mission.shortName}!`;

        const currentVitals = player.vitals ?? createInitialVitals();
        const updatedVitals = applyMissionRewardsToVitals(currentVitals, mission.type);
        player.vitals = updatedVitals;
        this.transport.sendTo(player.id, {
          type: 'player_vitals',
          playerId: player.id,
          vitals: updatedVitals,
        });

        switch (mission.type) {
          case 'recharge_shield':
            hz = rechargeShieldLayer({ ...hz, crewScore: hz.crewScore + 70 });
            eventKind = 'shield_recharged';
            eventMessage = `${player.name} nạp thêm khiên (${hz.shieldHitsLeft}/${hz.maxShieldLayers * hz.hitsPerLayer} lần chắn)!`;
            break;
          case 'shoot_asteroids': {
            const spentAmmo = Math.max(0, hz.ammoCount - 1);
            const def = defeatNearestAsteroid({ ...hz, ammoCount: spentAmmo });
            if (def.defeated) {
              hz = def.state;
              eventKind = 'asteroid_defeated';
              eventMessage = `${player.name} đã bắn tan ${def.defeated.label}!`;
            } else {
              hz = { ...hz, ammoCount: spentAmmo, crewScore: hz.crewScore + 65 };
              eventMessage = `${player.name} bắn tập thiên thạch (+65 điểm)!`;
            }
            break;
          }
          case 'dodge_asteroids': {
            const def = defeatNearestAsteroid(hz);
            if (def.defeated) {
              hz = def.state;
              eventKind = 'asteroid_defeated';
              eventMessage = `${player.name} đã né gọn ${def.defeated.label}!`;
            } else {
              hz = { ...hz, crewScore: hz.crewScore + 80 };
              eventMessage = `${player.name} giữ vững quỹ đạo an toàn (+80 điểm)!`;
            }
            break;
          }
          case 'cook':
            hz = { ...hz, crewScore: hz.crewScore + 100 };
            eventMessage = `${player.name} nấu xong bữa nóng (hồi độ no, máu, thể lực)!`;
            break;
          case 'heal':
            hz = {
              ...hz,
              crewScore: hz.crewScore + 90,
              oxygenLevel: Math.min(100, hz.oxygenLevel + 6),
            };
            eventMessage = `${player.name} sơ cứu & nhận thuốc kháng virus (+6% O₂)!`;
            break;
          case 'oxygen_garden':
            hz = {
              ...hz,
              crewScore: hz.crewScore + 75,
              oxygenLevel: Math.min(100, hz.oxygenLevel + 16),
            };
            eventMessage = `${player.name} tạo thêm ô xi từ Phòng thiên (+16% O₂)!`;
            break;
          case 'ammo_reload':
            hz = { ...hz, ammoCount: Math.min(99, hz.ammoCount + 12), crewScore: hz.crewScore + 60 };
            eventMessage = `${player.name} nạp thêm 12 đạn cho ụ pháo!`;
            break;
          case 'reactor_boost':
            hz = {
              ...hz,
              crewScore: hz.crewScore + 90,
              oxygenLevel: Math.min(100, hz.oxygenLevel + 8),
            };
            this.repairs = addBonusTime(this.repairs, 10);
            repairsChanged = true;
            eventMessage = `${player.name} tăng áp lò phản ứng (+10s, +8% O₂)!`;
            break;
          case 'power_balance':
            hz = {
              ...hz,
              crewScore: hz.crewScore + 80,
              oxygenLevel: Math.min(100, hz.oxygenLevel + 8),
            };
            eventMessage = `${player.name} cân bằng nguồn điện (+8% O₂)!`;
            break;
          case 'map_scan': {
            const rev = revealAllNests({ ...hz, crewScore: hz.crewScore + 90 });
            hz = rev.state;
            eventMessage =
              rev.revealedCount > 0
                ? `${player.name} đã định vị ${rev.revealedCount} ổ virus trên bản đồ!`
                : `${player.name} hoàn tất quét radar toàn tàu (+90 điểm)!`;
            break;
          }
          case 'sanitize':
            hz = {
              ...hz,
              crewScore: hz.crewScore + 70,
              oxygenLevel: Math.min(100, hz.oxygenLevel + 8),
            };
            eventMessage = `${player.name} khử khuẩn xong (+15 Máu, +8% O₂)!`;
            break;
          case 'rest_briefing':
            hz = { ...hz, crewScore: hz.crewScore + 65 };
            eventMessage = `${player.name} nghỉ ngơi hồi phục thể lực & máu!`;
            break;
          case 'lounge_coffee':
            hz = { ...hz, crewScore: hz.crewScore + 65 };
            eventMessage = `${player.name} pha cà phê hồi thể lực & độ no!`;
            break;
          case 'turbine_tune':
            hz = {
              ...hz,
              crewScore: hz.crewScore + 75,
              oxygenLevel: Math.min(100, hz.oxygenLevel + 6),
            };
            break;
          case 'craft_antivirus': {
            const rev = revealAllNests({ ...hz, crewScore: hz.crewScore + 85 });
            hz = rev.state;
            eventMessage = `${player.name} pha chế xong 3 bình xịt kháng virus${rev.revealedCount > 0 ? ' & định vị ổ dịch!' : '!'}`;
            break;
          }
          case 'sort_cargo':
            hz = { ...hz, ammoCount: Math.min(99, hz.ammoCount + 8), crewScore: hz.crewScore + 80 };
            eventMessage = `${player.name} phân loại hàng tiếp tế (+8 đạn, +1 thuốc, +20 độ no)!`;
            break;
          case 'hydro_harvest':
            hz = {
              ...hz,
              crewScore: hz.crewScore + 80,
              oxygenLevel: Math.min(100, hz.oxygenLevel + 14),
            };
            eventMessage = `${player.name} thu hoạch rau thủy canh (+32 độ no, +14% O₂)!`;
            break;
          case 'gym_workout':
            hz = { ...hz, crewScore: hz.crewScore + 75 };
            eventMessage = `${player.name} tập thể lực xong (+50 thể lực, +22 máu)!`;
            break;
          case 'comms_decode': {
            const rev = revealAllNests({ ...hz, crewScore: hz.crewScore + 85 });
            hz = rev.state;
            this.repairs = addBonusTime(this.repairs, 10);
            repairsChanged = true;
            eventMessage =
              rev.revealedCount > 0
                ? `${player.name} giải mã tín hiệu, lộ vị trí ${rev.revealedCount} ổ virus (+10s)!`
                : `${player.name} giải mã tín hiệu liên lạc (+85 điểm, +10s)!`;
            break;
          }
        }

        this.hazards = hz;
        if (repairsChanged) {
          this.transport.broadcast({ type: 'repair_state', repairs: this.repairs });
        }
        this.transport.broadcast({
          type: 'hazard_state',
          hazards: this.hazards,
          event: {
            id: makeId(),
            kind: eventKind,
            message: eventMessage,
            timestamp: now,
          },
        });
        break;
      }

      case 'spray_antivirus': {
        const player = this.players.get(senderId);
        if (!player) return;
        if (this.repairs.status === 'failed') return;
        const targetKind =
          msg.targetKind === 'nest' ? 'nest' : msg.targetKind === 'zombie' ? 'zombie' : null;
        if (!targetKind || typeof msg.targetId !== 'string') return;

        const vitals = player.vitals ?? createInitialVitals();
        if (vitals.antivirusCharges <= 0) {
          this.transport.sendTo(player.id, {
            type: 'error',
            message: 'Đã hết thuốc kháng virus! Hãy tới phòng Kháng virus hoặc Phòng khám để nạp thêm.',
          });
          return;
        }

        const res = applyAntivirusSpray(this.hazards, player.x, player.y, targetKind, msg.targetId);
        if (!res.ok) return;

        this.hazards = res.state;
        const nextVitals = { ...vitals, antivirusCharges: Math.max(0, vitals.antivirusCharges - 1) };
        player.vitals = nextVitals;
        this.transport.sendTo(player.id, {
          type: 'player_vitals',
          playerId: player.id,
          vitals: nextVitals,
        });

        const roomLabel = res.roomId ? getRoomById(res.roomId)?.shortName ?? res.roomId : '';
        let kind: 'nest_damaged' | 'nest_destroyed' | 'outbreak_cleared' | 'mission_done' = 'mission_done';
        let message = `${player.name} đã xịt kháng virus tiêu diệt 1 zombie! (+50 điểm)`;

        if (res.outcome === 'nest_damaged') {
          kind = 'nest_damaged';
          message = `${player.name} đã xịt thuốc vào ổ virus${roomLabel ? ` tại ${roomLabel}` : ''}!`;
        } else if (res.outcome === 'nest_destroyed') {
          kind = res.outbreakCleared ? 'outbreak_cleared' : 'nest_destroyed';
          message = res.outbreakCleared
            ? `${player.name} đã tiêu diệt ổ virus cuối cùng! Dịch bệnh đã được dập tắt!`
            : `${player.name} đã tiêu diệt 1 ổ virus${roomLabel ? ` tại ${roomLabel}` : ''}! (+180 điểm)`;
        } else if (res.outbreakCleared) {
          kind = 'outbreak_cleared';
          message = `${player.name} đã tiêu diệt zombie cuối cùng! Tàu K-8 an toàn!`;
        }

        this.transport.broadcast({
          type: 'hazard_state',
          hazards: this.hazards,
          event: {
            id: makeId(),
            kind,
            message,
            timestamp: now,
          },
        });
        break;
      }

      case 'trigger_asteroid': {
        if (!this.players.has(senderId)) return;
        if (this.repairs.status === 'failed') return;
        if (this.hazards.asteroids.length >= 4) return;
        const res = spawnIncomingAsteroid(this.hazards, now);
        this.hazards = res.state;
        this.transport.broadcast({ type: 'hazard_state', hazards: this.hazards });
        break;
      }
    }
  }

  private tick(now: number): void {
    if (this.players.size === 0) return;

    if (this.repairs.status === 'active') {
      const nextRep = resolveRoundStatus(this.repairs, now);
      if (nextRep.status !== this.repairs.status) {
        this.repairs = nextRep;
        this.transport.broadcast({ type: 'repair_state', repairs: this.repairs });
      }
    }

    if (this.repairs.status === 'failed') return;

    const hzTick = advanceShipHazards(this.hazards, now);
    let hzChanged =
      hzTick.spawned.length > 0 ||
      hzTick.blocked.length > 0 ||
      hzTick.impacted.length > 0;
    this.hazards = hzTick.state;

    const activeNestCount = this.hazards.outbreak?.nests.length ?? 0;
    const o2Drift = 0.22 + activeNestCount * 0.24;
    const prevO2Int = Math.round(this.hazards.oxygenLevel);
    this.hazards = {
      ...this.hazards,
      oxygenLevel: Math.max(0, Math.round((this.hazards.oxygenLevel - o2Drift) * 10) / 10),
    };
    if (Math.round(this.hazards.oxygenLevel) !== prevO2Int) {
      hzChanged = true;
    }

    if (hzTick.blocked.length > 0) {
      const last = hzTick.blocked[hzTick.blocked.length - 1];
      this.transport.broadcast({
        type: 'hazard_state',
        hazards: this.hazards,
        event: {
          id: makeId(),
          kind: 'shield_block',
          message: `Khiên đã chắn ${last.label}! Còn ${this.hazards.shieldHitsLeft}/${this.hazards.maxShieldLayers * this.hazards.hitsPerLayer} lần chắn.`,
          timestamp: now,
        },
      });
      hzChanged = false;
    }

    if (hzTick.impacted.length > 0) {
      let totalAdded = 0;
      let spawnedOutbreak = false;
      for (let i = 0; i < hzTick.impacted.length; i++) {
        const sp = spawnImpactFaults(this.repairs, now);
        this.repairs = sp.round;
        totalAdded += sp.added.length;

        const ob = maybeSpawnOutbreakNest(this.hazards, now);
        this.hazards = ob.state;
        if (ob.spawnedNest) spawnedOutbreak = true;
      }
      this.transport.broadcast({ type: 'repair_state', repairs: this.repairs });
      this.transport.broadcast({
        type: 'hazard_state',
        hazards: this.hazards,
        event: {
          id: makeId(),
          kind: spawnedOutbreak ? 'outbreak_started' : 'asteroid_impact',
          message: spawnedOutbreak
            ? `Thiên thạch va vào tàu (+${totalAdded} lỗi) và phát tán Ổ VIRUS! Hãy dò vị trí & xịt kháng virus!`
            : `Thiên thạch va vào tàu! Phát sinh thêm ${totalAdded} lỗi mới!`,
          timestamp: now,
        },
      });
      hzChanged = false;
    }

    const playerList = Array.from(this.players.values());
    const obTick = tickOutbreakAndZombies(this.hazards, playerList, now, 1);
    if (
      obTick.newlySpawnedZombies > 0 ||
      obTick.attacks.length > 0 ||
      (this.hazards.outbreak?.zombies.length ?? 0) > 0
    ) {
      this.hazards = obTick.state;
      hzChanged = true;
    }

    for (const atk of obTick.attacks) {
      const player = this.players.get(atk.playerId);
      if (!player) continue;
      const curV = player.vitals ?? createInitialVitals();
      const nextHp = Math.max(0, curV.hp - atk.damage);
      if (nextHp <= 0) {
        player.x = MEDBAY_RESPAWN_POINT.x;
        player.y = MEDBAY_RESPAWN_POINT.y;
        player.roomId = 'medbay';
        player.vitals = {
          hp: 75,
          hunger: 65,
          stamina: 75,
          antivirusCharges: Math.max(curV.antivirusCharges, 1),
        };
        this.transport.sendTo(player.id, {
          type: 'player_vitals',
          playerId: player.id,
          vitals: player.vitals,
          respawned: { ...MEDBAY_RESPAWN_POINT },
        });
        this.transport.broadcast(
          {
            type: 'player_moved',
            playerId: player.id,
            x: MEDBAY_RESPAWN_POINT.x,
            y: MEDBAY_RESPAWN_POINT.y,
            vx: 0,
            vy: 0,
            facing: 0,
            isMoving: false,
            roomId: 'medbay',
          },
          player.id
        );
        this.transport.broadcast({
          type: 'hazard_state',
          hazards: this.hazards,
          event: {
            id: makeId(),
            kind: 'player_respawn',
            message: `${player.name} bị zombie hạ gục, đã đưa về Phòng khám!`,
            timestamp: now,
          },
        });
        hzChanged = false;
      } else {
        player.vitals = { ...curV, hp: nextHp };
        this.transport.sendTo(player.id, {
          type: 'player_vitals',
          playerId: player.id,
          vitals: player.vitals,
        });
        this.transport.sendTo(player.id, {
          type: 'hazard_state',
          hazards: this.hazards,
          event: {
            id: makeId(),
            kind: 'zombie_hit',
            message: `Bạn bị zombie tấn công (-${atk.damage} máu)!`,
            timestamp: now,
          },
        });
      }
    }

    for (const player of this.players.values()) {
      const curV = player.vitals ?? createInitialVitals();
      const dr = tickPlayerVitals(curV, this.hazards.oxygenLevel, player.isMoving, 1);
      player.vitals = dr.vitals;
      if (dr.needsRespawn) {
        player.x = MEDBAY_RESPAWN_POINT.x;
        player.y = MEDBAY_RESPAWN_POINT.y;
        player.roomId = 'medbay';
        this.transport.sendTo(player.id, {
          type: 'player_vitals',
          playerId: player.id,
          vitals: dr.vitals,
          respawned: { ...MEDBAY_RESPAWN_POINT },
        });
        this.transport.broadcast(
          {
            type: 'player_moved',
            playerId: player.id,
            x: MEDBAY_RESPAWN_POINT.x,
            y: MEDBAY_RESPAWN_POINT.y,
            vx: 0,
            vy: 0,
            facing: 0,
            isMoving: false,
            roomId: 'medbay',
          },
          player.id
        );
      } else if (
        Math.floor(curV.hp) !== Math.floor(dr.vitals.hp) ||
        Math.floor(curV.hunger) !== Math.floor(dr.vitals.hunger) ||
        Math.floor(curV.stamina) !== Math.floor(dr.vitals.stamina)
      ) {
        this.transport.sendTo(player.id, {
          type: 'player_vitals',
          playerId: player.id,
          vitals: dr.vitals,
        });
      }
    }

    if (hzChanged) {
      this.transport.broadcast({ type: 'hazard_state', hazards: this.hazards });
    }
  }
}
