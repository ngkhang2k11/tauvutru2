import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { WebSocket, WebSocketServer } from 'ws';
import {
  clampToWalkable,
  getRoomAtPoint,
  normalizeRoomCode,
  sanitizeChatText,
  sanitizePlayerName,
} from './src/shared/physics';
import { SPAWN_POINTS, getRoomById } from './src/shared/shipLayout';
import { getMissionById } from './src/shared/missions';
import {
  addBonusTime,
  createRepairRound,
  markStationRepaired,
  resolveRoundStatus,
  spawnImpactFaults,
} from './src/shared/repairs';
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
} from './src/shared/shipHazards';
import {
  EMOTES,
  MAX_PLAYERS_PER_ROOM,
  SUIT_COLORS,
  type ChatMessage,
  type ClientToServerMessage,
  type EmoteId,
  type PlayerState,
  type RepairRoundState,
  type RtcSignalPayload,
  type ServerToClientMessage,
  type ShipHazardState,
} from './src/shared/types';

const PORT = Number(process.env.PORT) || 3000;
const VALID_COLORS = new Set(SUIT_COLORS.map((c) => c.id));
const VALID_EMOTES = new Set<EmoteId>(EMOTES.map((e) => e.id));
const ROOM_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MAX_CHAT_HISTORY = 40;

interface ClientRecord {
  id: string;
  ws: WebSocket;
  roomCode: string | null;
  lastMsgTime: number;
  msgCount: number;
}

interface RoomRecord {
  code: string;
  hostId: string;
  players: Map<string, { state: PlayerState; client: ClientRecord }>;
  chat: ChatMessage[];
  repairs: RepairRoundState;
  hazards: ShipHazardState;
  createdAt: number;
}

const rooms = new Map<string, RoomRecord>();

function generateRoomCode(): string {
  for (let attempt = 0; attempt < 20; attempt++) {
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += ROOM_CHARS[crypto.randomInt(ROOM_CHARS.length)];
    }
    if (!rooms.has(code)) return code;
  }
  return crypto.randomBytes(3).toString('hex').toUpperCase();
}

function safeColor(raw: unknown): string {
  if (typeof raw === 'string' && VALID_COLORS.has(raw)) return raw;
  return SUIT_COLORS[0].id;
}

function send(ws: WebSocket, msg: ServerToClientMessage): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

function broadcast(room: RoomRecord, msg: ServerToClientMessage, excludeId?: string): void {
  const payload = JSON.stringify(msg);
  for (const [id, entry] of room.players) {
    if (excludeId && id === excludeId) continue;
    if (entry.client.ws.readyState === WebSocket.OPEN) {
      entry.client.ws.send(payload);
    }
  }
}

function leaveCurrentRoom(client: ClientRecord): void {
  if (!client.roomCode) return;
  const room = rooms.get(client.roomCode);
  client.roomCode = null;
  if (!room) return;

  room.players.delete(client.id);
  broadcast(room, { type: 'player_left', playerId: client.id });

  if (room.players.size === 0) {
    rooms.delete(room.code);
  } else if (room.hostId === client.id) {
    const nextHost = room.players.keys().next().value;
    if (nextHost) room.hostId = nextHost;
  }
}

function joinRoomInternal(
  client: ClientRecord,
  room: RoomRecord,
  rawName: unknown,
  rawColor: unknown,
  isHost: boolean
): void {
  const spawnIdx = room.players.size % SPAWN_POINTS.length;
  const spawn = SPAWN_POINTS[spawnIdx];
  const name = sanitizePlayerName(typeof rawName === 'string' ? rawName : '');
  const colorId = safeColor(rawColor);

  const playerState: PlayerState = {
    id: client.id,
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
    vitals: createInitialVitals(),
  };

  room.players.set(client.id, { state: playerState, client });
  client.roomCode = room.code;

  room.repairs = resolveRoundStatus(room.repairs, Date.now());
  send(client.ws, {
    type: 'room_joined',
    roomCode: room.code,
    selfId: client.id,
    players: Array.from(room.players.values()).map((p) => p.state),
    chat: room.chat.slice(-MAX_CHAT_HISTORY),
    repairs: room.repairs,
    hazards: room.hazards,
    isHost,
  });

  broadcast(room, { type: 'player_joined', player: playerState }, client.id);
}

function isValidRtcSignal(raw: unknown): raw is RtcSignalPayload {
  if (!raw || typeof raw !== 'object') return false;
  const s = raw as Record<string, unknown>;
  if (s.kind === 'offer' || s.kind === 'answer') {
    return typeof s.sdp === 'string' && s.sdp.length > 0 && s.sdp.length < 16000;
  }
  if (s.kind === 'ice') {
    return typeof s.candidate === 'object' && s.candidate !== null;
  }
  return false;
}

function handleClientMessage(client: ClientRecord, data: string): void {
  // Simple per-connection rate limit (max 90 msgs/sec to support smooth movement updates)
  const now = Date.now();
  if (now - client.lastMsgTime > 1000) {
    client.lastMsgTime = now;
    client.msgCount = 0;
  }
  client.msgCount++;
  if (client.msgCount > 90) return;

  let msg: ClientToServerMessage;
  try {
    msg = JSON.parse(data) as ClientToServerMessage;
  } catch {
    return;
  }
  if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') return;

  switch (msg.type) {
    case 'create_room': {
      leaveCurrentRoom(client);
      const preferred =
        typeof msg.preferredCode === 'string' ? normalizeRoomCode(msg.preferredCode) : '';
      let code = preferred.length === 6 && !rooms.has(preferred) ? preferred : generateRoomCode();
      const room: RoomRecord = {
        code,
        hostId: client.id,
        players: new Map(),
        chat: [],
        repairs: createRepairRound(now, { roundNumber: 1 }),
        hazards: createInitialHazards(now),
        createdAt: now,
      };
      rooms.set(code, room);
      joinRoomInternal(client, room, msg.name, msg.colorId, true);
      break;
    }

    case 'join_room': {
      const code = normalizeRoomCode(typeof msg.roomCode === 'string' ? msg.roomCode : '');
      if (code.length < 4) {
        send(client.ws, { type: 'error', message: 'Mã phòng không hợp lệ.' });
        return;
      }
      const room = rooms.get(code);
      if (!room) {
        send(client.ws, {
          type: 'error',
          message: `Không tìm thấy phòng ${code}. Hãy kiểm tra lại mã hoặc tạo phòng mới.`,
        });
        return;
      }
      if (room.players.size >= MAX_PLAYERS_PER_ROOM) {
        send(client.ws, {
          type: 'error',
          message: `Phòng ${code} đã đủ ${MAX_PLAYERS_PER_ROOM} người chơi.`,
        });
        return;
      }
      leaveCurrentRoom(client);
      joinRoomInternal(client, room, msg.name, msg.colorId, false);
      break;
    }

    case 'leave_room': {
      leaveCurrentRoom(client);
      break;
    }

    case 'move': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const entry = room.players.get(client.id);
      if (!entry) return;

      const clamped = clampToWalkable(Number(msg.x), Number(msg.y), entry.state.x, entry.state.y);
      const vx = Number.isFinite(msg.vx) ? Math.max(-500, Math.min(500, Number(msg.vx))) : 0;
      const vy = Number.isFinite(msg.vy) ? Math.max(-500, Math.min(500, Number(msg.vy))) : 0;
      const facing = Number.isFinite(msg.facing) ? Number(msg.facing) : entry.state.facing;
      const isMoving = Boolean(msg.isMoving);
      const roomId = getRoomAtPoint(clamped.x, clamped.y);

      entry.state.x = clamped.x;
      entry.state.y = clamped.y;
      entry.state.vx = vx;
      entry.state.vy = vy;
      entry.state.facing = facing;
      entry.state.isMoving = isMoving;
      entry.state.roomId = roomId;

      broadcast(
        room,
        {
          type: 'player_moved',
          playerId: client.id,
          x: clamped.x,
          y: clamped.y,
          vx,
          vy,
          facing,
          isMoving,
          roomId,
        },
        client.id
      );
      break;
    }

    case 'emote': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const entry = room.players.get(client.id);
      if (!entry) return;
      if (typeof msg.emote !== 'string' || !VALID_EMOTES.has(msg.emote)) return;

      const emoteUntil = now + 2600;
      entry.state.emote = msg.emote;
      entry.state.emoteUntil = emoteUntil;

      broadcast(room, {
        type: 'player_emote',
        playerId: client.id,
        emote: msg.emote,
        emoteUntil,
      });
      break;
    }

    case 'chat': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!entryIsInRoom(room, client.id)) return;
      const entry = room!.players.get(client.id)!;
      const text = sanitizeChatText(typeof msg.text === 'string' ? msg.text : '');
      if (!text) return;

      const chatMsg: ChatMessage = {
        id: crypto.randomUUID(),
        playerId: client.id,
        playerName: entry.state.name,
        colorId: entry.state.colorId,
        text,
        timestamp: now,
      };
      room!.chat.push(chatMsg);
      if (room!.chat.length > MAX_CHAT_HISTORY) {
        room!.chat.shift();
      }
      broadcast(room!, { type: 'chat_message', message: chatMsg });
      break;
    }

    case 'update_profile': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const entry = room.players.get(client.id);
      if (!entry) return;
      entry.state.name = sanitizePlayerName(typeof msg.name === 'string' ? msg.name : '');
      entry.state.colorId = safeColor(msg.colorId);
      broadcast(room, {
        type: 'player_updated',
        playerId: client.id,
        name: entry.state.name,
        colorId: entry.state.colorId,
      });
      break;
    }

    case 'rtc_signal': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      if (typeof msg.targetId !== 'string' || !isValidRtcSignal(msg.signal)) return;
      // Room isolation: only signal peers in the same room!
      const target = room.players.get(msg.targetId);
      if (!target) return;
      send(target.client.ws, {
        type: 'rtc_signal',
        fromId: client.id,
        signal: msg.signal,
      });
      break;
    }

    case 'repair_complete': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const entry = room.players.get(client.id);
      if (!entry) return;
      if (typeof msg.stationId !== 'string' || msg.stationId.length === 0 || msg.stationId.length > 40) return;

      const prevStatus = room.repairs.status;
      if (prevStatus === 'failed') return;
      const res = markStationRepaired(room.repairs, msg.stationId, entry.state.name, now);
      room.repairs = res.round;
      if (res.changed) {
        broadcast(room, {
          type: 'repair_state',
          repairs: room.repairs,
          lastFixed: { stationId: msg.stationId, playerName: entry.state.name },
        });
      } else if (prevStatus !== room.repairs.status) {
        broadcast(room, { type: 'repair_state', repairs: room.repairs });
      }
      break;
    }

    case 'repair_start_round': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      if (!entryIsInRoom(room, client.id)) return;
      room.repairs = resolveRoundStatus(room.repairs, now);
      // Do not allow regenerating repair faults while a round is still active
      if (room.repairs.status === 'active') return;

      if (room.repairs.status === 'failed') {
        // Full match restart after defeat
        room.repairs = createRepairRound(now, { roundNumber: 1 });
        room.hazards = createInitialHazards(now);
        let idx = 0;
        for (const entry of room.players.values()) {
          const spawn = SPAWN_POINTS[idx % SPAWN_POINTS.length];
          idx++;
          entry.state.x = spawn.x;
          entry.state.y = spawn.y;
          entry.state.vx = 0;
          entry.state.vy = 0;
          entry.state.isMoving = false;
          entry.state.roomId = getRoomAtPoint(spawn.x, spawn.y);
          entry.state.vitals = createInitialVitals();
          send(entry.client.ws, {
            type: 'player_vitals',
            playerId: entry.state.id,
            vitals: entry.state.vitals,
            respawned: { x: spawn.x, y: spawn.y, toSpawn: true },
          });
          broadcast(
            room,
            {
              type: 'player_moved',
              playerId: entry.state.id,
              x: spawn.x,
              y: spawn.y,
              vx: 0,
              vy: 0,
              facing: 0,
              isMoving: false,
              roomId: entry.state.roomId,
            },
            entry.state.id
          );
        }
        broadcast(room, { type: 'hazard_state', hazards: room.hazards });
        broadcast(room, { type: 'repair_state', repairs: room.repairs });
        break;
      }

      const nextRoundNumber = room.repairs.roundNumber + 1;
      const durationSec = typeof msg.durationSec === 'number' && Number.isFinite(msg.durationSec) ? msg.durationSec : undefined;
      const count = typeof msg.count === 'number' && Number.isFinite(msg.count) ? msg.count : undefined;
      room.repairs = createRepairRound(now, {
        roundNumber: nextRoundNumber,
        durationSec,
        count,
      });
      broadcast(room, { type: 'repair_state', repairs: room.repairs });
      break;
    }

    case 'mission_complete': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      if (room.repairs.status === 'failed') return;
      const entry = room.players.get(client.id);
      if (!entry) return;
      if (typeof msg.missionId !== 'string') return;
      const mission = getMissionById(msg.missionId);
      if (!mission) return;

      // Infinite repeatable missions: only enforce cooldown if mission explicitly defines > 0
      if (mission.cooldownSec > 0) {
        const readyAt = room.hazards.missionCooldowns[mission.id] ?? 0;
        if (now < readyAt) return;
      }

      let hz: ShipHazardState = { ...room.hazards };
      let repairsChanged = false;
      let eventKind: 'shield_recharged' | 'asteroid_defeated' | 'mission_done' = 'mission_done';
      let eventMessage = `${entry.state.name} hoàn thành: ${mission.shortName}!`;

      // Apply personal survival stat refills (Máu, Độ no, Thể lực, Thuốc kháng virus)
      const currentVitals = entry.state.vitals ?? createInitialVitals();
      const updatedVitals = applyMissionRewardsToVitals(currentVitals, mission.type);
      entry.state.vitals = updatedVitals;
      send(entry.client.ws, {
        type: 'player_vitals',
        playerId: entry.state.id,
        vitals: updatedVitals,
      });

      switch (mission.type) {
        case 'recharge_shield':
          hz = rechargeShieldLayer({ ...hz, crewScore: hz.crewScore + 70 });
          eventKind = 'shield_recharged';
          eventMessage = `${entry.state.name} nạp thêm khiên (${hz.shieldHitsLeft}/${hz.maxShieldLayers * hz.hitsPerLayer} lần chắn)!`;
          break;
        case 'shoot_asteroids': {
          const spentAmmo = Math.max(0, hz.ammoCount - 1);
          const def = defeatNearestAsteroid({ ...hz, ammoCount: spentAmmo });
          if (def.defeated) {
            hz = def.state;
            eventKind = 'asteroid_defeated';
            eventMessage = `${entry.state.name} đã bắn tan ${def.defeated.label}!`;
          } else {
            hz = { ...hz, ammoCount: spentAmmo, crewScore: hz.crewScore + 65 };
            eventMessage = `${entry.state.name} bắn tập thiên thạch (+65 điểm)!`;
          }
          break;
        }
        case 'dodge_asteroids': {
          const def = defeatNearestAsteroid(hz);
          if (def.defeated) {
            hz = def.state;
            eventKind = 'asteroid_defeated';
            eventMessage = `${entry.state.name} đã né gọn ${def.defeated.label}!`;
          } else {
            hz = { ...hz, crewScore: hz.crewScore + 80 };
            eventMessage = `${entry.state.name} giữ vững quỹ đạo an toàn (+80 điểm)!`;
          }
          break;
        }
        case 'cook':
          hz = { ...hz, crewScore: hz.crewScore + 100 };
          eventMessage = `${entry.state.name} nấu xong bữa nóng (hồi độ no, máu, thể lực)!`;
          break;
        case 'heal':
          hz = {
            ...hz,
            crewScore: hz.crewScore + 90,
            oxygenLevel: Math.min(100, hz.oxygenLevel + 6),
          };
          eventMessage = `${entry.state.name} sơ cứu & nhận thuốc kháng virus (+6% O₂)!`;
          break;
        case 'oxygen_garden':
          hz = {
            ...hz,
            crewScore: hz.crewScore + 75,
            oxygenLevel: Math.min(100, hz.oxygenLevel + 16),
          };
          eventMessage = `${entry.state.name} tạo thêm ô xi từ Phòng thiên (+16% O₂)!`;
          break;
        case 'ammo_reload':
          hz = { ...hz, ammoCount: Math.min(99, hz.ammoCount + 12), crewScore: hz.crewScore + 60 };
          eventMessage = `${entry.state.name} nạp thêm 12 đạn cho ụ pháo!`;
          break;
        case 'reactor_boost':
          hz = {
            ...hz,
            crewScore: hz.crewScore + 90,
            oxygenLevel: Math.min(100, hz.oxygenLevel + 8),
          };
          room.repairs = addBonusTime(room.repairs, 10);
          repairsChanged = true;
          eventMessage = `${entry.state.name} tăng áp lò phản ứng (+10s, +8% O₂)!`;
          break;
        case 'power_balance':
          hz = {
            ...hz,
            crewScore: hz.crewScore + 80,
            oxygenLevel: Math.min(100, hz.oxygenLevel + 8),
          };
          eventMessage = `${entry.state.name} cân bằng nguồn điện (+8% O₂)!`;
          break;
        case 'map_scan': {
          const rev = revealAllNests({ ...hz, crewScore: hz.crewScore + 90 });
          hz = rev.state;
          eventMessage =
            rev.revealedCount > 0
              ? `${entry.state.name} đã định vị ${rev.revealedCount} ổ virus trên bản đồ!`
              : `${entry.state.name} hoàn tất quét radar toàn tàu (+90 điểm)!`;
          break;
        }
        case 'sanitize':
          hz = {
            ...hz,
            crewScore: hz.crewScore + 70,
            oxygenLevel: Math.min(100, hz.oxygenLevel + 8),
          };
          eventMessage = `${entry.state.name} khử khuẩn xong (+15 Máu, +8% O₂)!`;
          break;
        case 'rest_briefing':
          hz = { ...hz, crewScore: hz.crewScore + 65 };
          eventMessage = `${entry.state.name} nghỉ ngơi hồi phục thể lực & máu!`;
          break;
        case 'lounge_coffee':
          hz = { ...hz, crewScore: hz.crewScore + 65 };
          eventMessage = `${entry.state.name} pha cà phê hồi thể lực & độ no!`;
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
          eventMessage = `${entry.state.name} pha chế xong 3 bình xịt kháng virus${rev.revealedCount > 0 ? ' & định vị ổ dịch!' : '!'}`;
          break;
        }
        case 'sort_cargo':
          hz = { ...hz, ammoCount: Math.min(99, hz.ammoCount + 8), crewScore: hz.crewScore + 80 };
          eventMessage = `${entry.state.name} phân loại hàng tiếp tế (+8 đạn, +1 thuốc, +20 độ no)!`;
          break;
        case 'hydro_harvest':
          hz = {
            ...hz,
            crewScore: hz.crewScore + 80,
            oxygenLevel: Math.min(100, hz.oxygenLevel + 14),
          };
          eventMessage = `${entry.state.name} thu hoạch rau thủy canh (+32 độ no, +14% O₂)!`;
          break;
        case 'gym_workout':
          hz = { ...hz, crewScore: hz.crewScore + 75 };
          eventMessage = `${entry.state.name} tập thể lực xong (+50 thể lực, +22 máu)!`;
          break;
        case 'comms_decode': {
          const rev = revealAllNests({ ...hz, crewScore: hz.crewScore + 85 });
          hz = rev.state;
          room.repairs = addBonusTime(room.repairs, 10);
          repairsChanged = true;
          eventMessage =
            rev.revealedCount > 0
              ? `${entry.state.name} giải mã tín hiệu, lộ vị trí ${rev.revealedCount} ổ virus (+10s)!`
              : `${entry.state.name} giải mã tín hiệu liên lạc (+85 điểm, +10s)!`;
          break;
        }
      }

      room.hazards = hz;
      if (repairsChanged) {
        broadcast(room, { type: 'repair_state', repairs: room.repairs });
      }
      broadcast(room, {
        type: 'hazard_state',
        hazards: room.hazards,
        event: {
          id: crypto.randomUUID(),
          kind: eventKind,
          message: eventMessage,
          timestamp: now,
        },
      });
      break;
    }

    case 'spray_antivirus': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      if (room.repairs.status === 'failed') return;
      const entry = room.players.get(client.id);
      if (!entry) return;
      const targetKind = msg.targetKind === 'nest' ? 'nest' : msg.targetKind === 'zombie' ? 'zombie' : null;
      if (!targetKind || typeof msg.targetId !== 'string') return;

      const vitals = entry.state.vitals ?? createInitialVitals();
      if (vitals.antivirusCharges <= 0) {
        send(entry.client.ws, {
          type: 'error',
          message: 'Đã hết thuốc kháng virus! Hãy tới phòng Kháng virus hoặc Phòng khám để nạp thêm.',
        });
        return;
      }

      const res = applyAntivirusSpray(room.hazards, entry.state.x, entry.state.y, targetKind, msg.targetId);
      if (!res.ok) return;

      room.hazards = res.state;
      const nextVitals = { ...vitals, antivirusCharges: Math.max(0, vitals.antivirusCharges - 1) };
      entry.state.vitals = nextVitals;
      send(entry.client.ws, {
        type: 'player_vitals',
        playerId: entry.state.id,
        vitals: nextVitals,
      });

      const roomLabel = res.roomId ? getRoomById(res.roomId)?.shortName ?? res.roomId : '';
      let kind: 'nest_damaged' | 'nest_destroyed' | 'outbreak_cleared' | 'mission_done' = 'mission_done';
      let message = `${entry.state.name} đã xịt kháng virus tiêu diệt 1 zombie! (+50 điểm)`;

      if (res.outcome === 'nest_damaged') {
        kind = 'nest_damaged';
        message = `${entry.state.name} đã xịt thuốc vào ổ virus${roomLabel ? ` tại ${roomLabel}` : ''}!`;
      } else if (res.outcome === 'nest_destroyed') {
        kind = res.outbreakCleared ? 'outbreak_cleared' : 'nest_destroyed';
        message = res.outbreakCleared
          ? `${entry.state.name} đã tiêu diệt ổ virus cuối cùng! Dịch bệnh đã được dập tắt!`
          : `${entry.state.name} đã tiêu diệt 1 ổ virus${roomLabel ? ` tại ${roomLabel}` : ''}! (+180 điểm)`;
      } else if (res.outbreakCleared) {
        kind = 'outbreak_cleared';
        message = `${entry.state.name} đã tiêu diệt zombie cuối cùng! Tàu K-8 an toàn!`;
      }

      broadcast(room, {
        type: 'hazard_state',
        hazards: room.hazards,
        event: {
          id: crypto.randomUUID(),
          kind,
          message,
          timestamp: now,
        },
      });
      break;
    }

    case 'trigger_asteroid': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      if (room.repairs.status === 'failed') return;
      if (!entryIsInRoom(room, client.id)) return;
      if (room.hazards.asteroids.length >= 4) return;
      const res = spawnIncomingAsteroid(room.hazards, now);
      room.hazards = res.state;
      broadcast(room, { type: 'hazard_state', hazards: room.hazards });
      break;
    }
  }
}

function entryIsInRoom(room: RoomRecord | undefined, playerId: string): boolean {
  return Boolean(room && room.players.has(playerId));
}

async function startServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '32kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: rooms.size });
  });

  app.get('/api/rooms/:code', (req, res) => {
    const code = normalizeRoomCode(String(req.params.code ?? ''));
    const room = rooms.get(code);
    if (!room) {
      res.status(404).json({ exists: false });
      return;
    }
    res.json({
      exists: true,
      code: room.code,
      playerCount: room.players.size,
      maxPlayers: MAX_PLAYERS_PER_ROOM,
      full: room.players.size >= MAX_PLAYERS_PER_ROOM,
    });
  });

  const server = http.createServer(app);

  // WebSocket server handling both room sync & WebRTC P2P signaling
  const wss = new WebSocketServer({
    server,
    path: '/ws',
    maxPayload: 24 * 1024,
  });

  const aliveMap = new WeakMap<WebSocket, boolean>();

  wss.on('connection', (ws) => {
    const client: ClientRecord = {
      id: crypto.randomUUID().slice(0, 12),
      ws,
      roomCode: null,
      lastMsgTime: Date.now(),
      msgCount: 0,
    };
    aliveMap.set(ws, true);

    ws.on('pong', () => {
      aliveMap.set(ws, true);
    });

    ws.on('message', (raw) => {
      const text = typeof raw === 'string' ? raw : raw.toString('utf8');
      handleClientMessage(client, text);
    });

    ws.on('close', () => {
      leaveCurrentRoom(client);
    });

    ws.on('error', () => {
      leaveCurrentRoom(client);
    });
  });

  // Heartbeat to prune dead mobile/dropped connections cleanly
  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (aliveMap.get(ws) === false) {
        ws.terminate();
        continue;
      }
      aliveMap.set(ws, false);
      ws.ping();
    }
  }, 25000);

  // Authoritative 1s sweep: repair deadline, asteroid/shield hits, virus outbreaks, zombies, and vitals
  const repairSweep = setInterval(() => {
    const now = Date.now();
    for (const room of rooms.values()) {
      if (room.repairs.status === 'active') {
        const nextRep = resolveRoundStatus(room.repairs, now);
        if (nextRep.status !== room.repairs.status) {
          room.repairs = nextRep;
          broadcast(room, { type: 'repair_state', repairs: room.repairs });
        }
      }

      // Freeze hazards, zombies, and survival drift after defeat
      if (room.repairs.status === 'failed') continue;

      const hzTick = advanceShipHazards(room.hazards, now);
      let hzChanged =
        hzTick.spawned.length > 0 ||
        hzTick.blocked.length > 0 ||
        hzTick.impacted.length > 0;
      room.hazards = hzTick.state;

      // Gentle O2 drift (faster when virus nests contaminate air!)
      const activeNestCount = room.hazards.outbreak?.nests.length ?? 0;
      const o2Drift = 0.22 + activeNestCount * 0.24;
      const prevO2Int = Math.round(room.hazards.oxygenLevel);
      room.hazards = {
        ...room.hazards,
        oxygenLevel: Math.max(0, Math.round((room.hazards.oxygenLevel - o2Drift) * 10) / 10),
      };
      if (Math.round(room.hazards.oxygenLevel) !== prevO2Int) {
        hzChanged = true;
      }

      if (hzTick.blocked.length > 0) {
        const last = hzTick.blocked[hzTick.blocked.length - 1];
        broadcast(room, {
          type: 'hazard_state',
          hazards: room.hazards,
          event: {
            id: crypto.randomUUID(),
            kind: 'shield_block',
            message: `Khiên đã chắn ${last.label}! Còn ${room.hazards.shieldHitsLeft}/${room.hazards.maxShieldLayers * room.hazards.hitsPerLayer} lần chắn.`,
            timestamp: now,
          },
        });
        hzChanged = false;
      }

      if (hzTick.impacted.length > 0) {
        let totalAdded = 0;
        let spawnedOutbreak = false;
        for (let i = 0; i < hzTick.impacted.length; i++) {
          const sp = spawnImpactFaults(room.repairs, now);
          room.repairs = sp.round;
          totalAdded += sp.added.length;

          const ob = maybeSpawnOutbreakNest(room.hazards, now);
          room.hazards = ob.state;
          if (ob.spawnedNest) spawnedOutbreak = true;
        }
        broadcast(room, { type: 'repair_state', repairs: room.repairs });
        broadcast(room, {
          type: 'hazard_state',
          hazards: room.hazards,
          event: {
            id: crypto.randomUUID(),
            kind: spawnedOutbreak ? 'outbreak_started' : 'asteroid_impact',
            message: spawnedOutbreak
              ? `Thiên thạch va vào tàu (+${totalAdded} lỗi) và phát tán Ổ VIRUS! Hãy dò vị trí & xịt kháng virus!`
              : `Thiên thạch va vào tàu! Phát sinh thêm ${totalAdded} lỗi mới!`,
            timestamp: now,
          },
        });
        hzChanged = false;
      }

      // Tick virus nests summoning & zombies chasing players
      const playerList = Array.from(room.players.values()).map((p) => p.state);
      const obTick = tickOutbreakAndZombies(room.hazards, playerList, now, 1);
      if (
        obTick.newlySpawnedZombies > 0 ||
        obTick.attacks.length > 0 ||
        room.hazards.outbreak?.zombies.length > 0
      ) {
        room.hazards = obTick.state;
        hzChanged = true;
      }

      // Apply zombie bites to players
      for (const atk of obTick.attacks) {
        const entry = room.players.get(atk.playerId);
        if (!entry) continue;
        const curV = entry.state.vitals ?? createInitialVitals();
        const nextHp = Math.max(0, curV.hp - atk.damage);
        if (nextHp <= 0) {
          entry.state.x = MEDBAY_RESPAWN_POINT.x;
          entry.state.y = MEDBAY_RESPAWN_POINT.y;
          entry.state.roomId = 'medbay';
          entry.state.vitals = {
            hp: 75,
            hunger: 65,
            stamina: 75,
            antivirusCharges: Math.max(curV.antivirusCharges, 1),
          };
          send(entry.client.ws, {
            type: 'player_vitals',
            playerId: entry.state.id,
            vitals: entry.state.vitals,
            respawned: { ...MEDBAY_RESPAWN_POINT },
          });
          broadcast(room, {
            type: 'player_moved',
            playerId: entry.state.id,
            x: MEDBAY_RESPAWN_POINT.x,
            y: MEDBAY_RESPAWN_POINT.y,
            vx: 0,
            vy: 0,
            facing: 0,
            isMoving: false,
            roomId: 'medbay',
          }, entry.state.id);
          broadcast(room, {
            type: 'hazard_state',
            hazards: room.hazards,
            event: {
              id: crypto.randomUUID(),
              kind: 'player_respawn',
              message: `${entry.state.name} bị zombie hạ gục, đã đưa về Phòng khám!`,
              timestamp: now,
            },
          });
          hzChanged = false;
        } else {
          entry.state.vitals = { ...curV, hp: nextHp };
          send(entry.client.ws, {
            type: 'player_vitals',
            playerId: entry.state.id,
            vitals: entry.state.vitals,
          });
          send(entry.client.ws, {
            type: 'hazard_state',
            hazards: room.hazards,
            event: {
              id: crypto.randomUUID(),
              kind: 'zombie_hit',
              message: `Bạn bị zombie tấn công (-${atk.damage} máu)!`,
              timestamp: now,
            },
          });
        }
      }

      // Tick gentle survival drift (hunger, stamina, low O2, starvation)
      for (const entry of room.players.values()) {
        const curV = entry.state.vitals ?? createInitialVitals();
        const dr = tickPlayerVitals(curV, room.hazards.oxygenLevel, entry.state.isMoving, 1);
        entry.state.vitals = dr.vitals;
        if (dr.needsRespawn) {
          entry.state.x = MEDBAY_RESPAWN_POINT.x;
          entry.state.y = MEDBAY_RESPAWN_POINT.y;
          entry.state.roomId = 'medbay';
          send(entry.client.ws, {
            type: 'player_vitals',
            playerId: entry.state.id,
            vitals: dr.vitals,
            respawned: { ...MEDBAY_RESPAWN_POINT },
          });
          broadcast(room, {
            type: 'player_moved',
            playerId: entry.state.id,
            x: MEDBAY_RESPAWN_POINT.x,
            y: MEDBAY_RESPAWN_POINT.y,
            vx: 0,
            vy: 0,
            facing: 0,
            isMoving: false,
            roomId: 'medbay',
          }, entry.state.id);
        } else if (
          Math.floor(curV.hp) !== Math.floor(dr.vitals.hp) ||
          Math.floor(curV.hunger) !== Math.floor(dr.vitals.hunger) ||
          Math.floor(curV.stamina) !== Math.floor(dr.vitals.stamina)
        ) {
          send(entry.client.ws, {
            type: 'player_vitals',
            playerId: entry.state.id,
            vitals: dr.vitals,
          });
        }
      }

      if (hzChanged) {
        broadcast(room, { type: 'hazard_state', hazards: room.hazards });
      }
    }
  }, 1000);

  server.on('close', () => {
    clearInterval(heartbeat);
    clearInterval(repairSweep);
  });

  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(process.cwd(), 'dist');

  if (!isProd || !fs.existsSync(distDir)) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
