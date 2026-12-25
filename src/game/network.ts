import Peer, { type DataConnection } from 'peerjs';
import { normalizeRoomCode } from '../shared/physics';
import { SHARED_GALAXY_CODE, type GalaxySnapshot } from '../shared/openSpace';
import type {
  AiCommandKind,
  PersonalUpgradeKey,
  PersonalUpgrades,
  PlayerMatchStats,
  ShiftGoal,
} from '../shared/features';
import type {
  ArmoryUpgrades,
  BoardingSquadRole,
  CampaignRouteKind,
  ChatMessage,
  ClientToServerMessage,
  CrewJobId,
  CrewSpecialty,
  DefenseKind,
  DroneKind,
  EmoteId,
  EscortFormation,
  GameMode,
  TacticalDeployableKind,
  InventoryItem,
  ItemType,
  MapPingKind,
  P2PMessage,
  PlayerRole,
  PlayerState,
  PlayerVitals,
  RepairRoundState,
  RoomId,
  RoomSettings,
  RtcSignalPayload,
  ServerToClientMessage,
  ShipEventNotice,
  ShipHazardState,
  ShipResources,
  ShipSide,
  ShipUpgrades,
  SocialState,
  SubRole,
} from '../shared/types';
import type { P2PHostRoom } from './p2pHostRoom';

export interface NetworkCallbacks {
  onConnected?: () => void;
  onDisconnected?: () => void;
  onHostClosed?: (message: string) => void;
  onError?: (message: string) => void;
  onRoomJoined?: (payload: {
    roomCode: string;
    selfId: string;
    players: PlayerState[];
    chat: ChatMessage[];
    repairs: RepairRoundState;
    hazards: ShipHazardState;
    social?: SocialState;
    role?: PlayerRole;
    fellowImpostorIds?: string[];
    killCooldownUntil?: number;
    isSurvivalSaboteur?: boolean;
    isHost: boolean;
    gameMode?: GameMode;
    specialty?: CrewSpecialty;
    settings?: RoomSettings;
  }) => void;
  onPlayerJoined?: (player: PlayerState) => void;
  onPlayerLeft?: (playerId: string) => void;
  onPlayerInventory?: (payload: { playerId: string; inventory: InventoryItem[] }) => void;
  onPlayerMoved?: (payload: {
    playerId: string;
    x: number;
    y: number;
    vx: number;
    vy: number;
    facing: number;
    isMoving: boolean;
    roomId: PlayerState['roomId'];
    viaP2P: boolean;
  }) => void;
  onPlayerUpdated?: (payload: { playerId: string; name: string; colorId: string; petId?: string; trailId?: string; suitSkinId?: string }) => void;
  onPlayerEmote?: (payload: { playerId: string; emote: EmoteId; emoteUntil: number }) => void;
  onChatMessage?: (message: ChatMessage) => void;
  onRepairState?: (repairs: RepairRoundState, lastFixed?: { stationId: string; playerName: string }) => void;
  onHazardState?: (hazards: ShipHazardState, event?: ShipEventNotice) => void;
  onGalaxyState?: (galaxy: GalaxySnapshot) => void;
  onSocialState?: (social: SocialState) => void;
  onRoleAssigned?: (payload: {
    role: PlayerRole;
    subRole?: SubRole;
    isSurvivalSaboteur?: boolean;
    fellowImpostorIds: string[];
    killCooldownUntil: number;
    specialty?: CrewSpecialty;
  }) => void;
  onPlayerFeatures?: (payload: {
    playerId: string;
    personalUpgrades?: PersonalUpgrades;
    shiftGoals?: ShiftGoal[];
    disguisedUntil?: number;
    matchStats?: PlayerMatchStats;
    nextCheckupAt?: number;
  }) => void;
  onPlayerVitals?: (payload: {
    playerId: string;
    vitals: PlayerVitals;
    respawned?: { x: number; y: number; toSpawn?: boolean; afterMeeting?: boolean };
  }) => void;
  onPlayerRescueState?: (payload: {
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
    shipId?: ShipSide;
    hp5?: number;
    maxHp5?: number;
    boardingRole?: 'stay_behind' | 'boarder';
    squadRole?: BoardingSquadRole;
    armoryUpgrades?: ArmoryUpgrades;
    carryingEnemyId?: string | null;
    rankPoints?: number;
  }) => void;
  onVentTeleported?: (payload: {
    playerId: string;
    x: number;
    y: number;
    roomId: RoomId;
    toVentId: string;
  }) => void;
  onPeerLinkChanged?: (peerId: string, mode: 'p2p' | 'relay') => void;
}

interface WsPeerLink {
  pc: RTCPeerConnection;
  dc: RTCDataChannel | null;
  connected: boolean;
}

type TransportMode = 'idle' | 'p2p-host' | 'p2p-guest' | 'ws';

const ROOM_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const PEER_PREFIX = 'tau-k8-room-';
const PEER_CONNECT_TIMEOUT_MS = 5000;
const GUEST_OPEN_TIMEOUT_MS = 7000;
const WS_OPEN_TIMEOUT_MS = 8000;

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
  ],
};

function generateRoomCode(): string {
  const bytes = new Uint8Array(6);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 6; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += ROOM_CHARS[bytes[i] % ROOM_CHARS.length];
  }
  return code;
}

function peerIdForRoom(code: string): string {
  return `${PEER_PREFIX}${normalizeRoomCode(code)}`;
}

function parseServerMessage(raw: unknown): ServerToClientMessage | null {
  if (!raw) return null;
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw) as ServerToClientMessage;
      return parsed && typeof parsed === 'object' && typeof parsed.type === 'string' ? parsed : null;
    } catch {
      return null;
    }
  }
  if (typeof raw === 'object' && typeof (raw as { type?: unknown }).type === 'string') {
    return raw as ServerToClientMessage;
  }
  return null;
}

function parseClientMessage(raw: unknown): ClientToServerMessage | null {
  if (!raw) return null;
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw) as ClientToServerMessage;
      return parsed && typeof parsed === 'object' && typeof parsed.type === 'string' ? parsed : null;
    } catch {
      return null;
    }
  }
  if (typeof raw === 'object' && typeof (raw as { type?: unknown }).type === 'string') {
    return raw as ClientToServerMessage;
  }
  return null;
}

/**
 * Serverless-friendly Hybrid P2P Multiplayer Client:
 * - Primary: Host-Authoritative WebRTC P2P using PeerJS DataChannels (zero Firebase writes,
 *   zero stateful backend needed — works directly on Vercel, Netlify, GitHub Pages, etc.).
 * - Fallback: Express + ws signaling/room server (/ws) if PeerJS signaling is unreachable
 *   or if joining a room hosted via the Node relay server.
 */
export class ShipNetworkClient {
  private cb: NetworkCallbacks;
  private mode: TransportMode = 'idle';
  private sessionEpoch = 0;

  // Room identity
  private selfId: string | null = null;
  private roomCode: string | null = null;

  // PeerJS P2P state
  private peer: Peer | null = null;
  private hostRoom: P2PHostRoom | null = null;
  private guestConns = new Map<string, DataConnection>();
  private hostConn: DataConnection | null = null;
  private peerJoinedRoom = false;

  // Move throttling
  private lastMoveSent = 0;
  private lastMoveWasMoving = false;

  // Fallback WS + WebRTC state
  private ws: WebSocket | null = null;
  private wsPeers = new Map<string, WsPeerLink>();
  private reconnectTimer: number | null = null;
  private shouldStayConnected = false;
  private pendingWsAction: ClientToServerMessage | null = null;

  constructor(callbacks: NetworkCallbacks) {
    this.cb = callbacks;
  }

  private getWsUrl(): string {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${protocol}//${window.location.host}/ws`;
  }

  createRoom(
    name: string,
    colorId: string,
    preferredCode?: string,
    gameMode: GameMode = 'classic',
    settings?: Partial<RoomSettings>
  ): void {
    this.resetSession();
    const epoch = this.sessionEpoch;
    const initialCode =
      preferredCode && normalizeRoomCode(preferredCode).length === 6
        ? normalizeRoomCode(preferredCode)
        : generateRoomCode();

    this.tryCreatePeerHost(epoch, initialCode, name, colorId, 0, gameMode, settings);
  }

  private startLocalOfflineHost(
    epoch: number,
    code: string,
    name: string,
    colorId: string,
    gameMode: GameMode = 'classic',
    settings?: Partial<RoomSettings>,
    shipName?: string
  ): void {
    if (epoch !== this.sessionEpoch) return;
    const localId = `local_${Math.random().toString(36).slice(2, 10)}`;
    this.selfId = localId;
    this.roomCode = code;
    this.mode = 'p2p-host';
    this.peerJoinedRoom = true;
    this.cb.onConnected?.();

    void import('./p2pHostRoom').then(({ P2PHostRoom: HostRoomCtor }) => {
      if (epoch !== this.sessionEpoch || this.mode !== 'p2p-host') return;
      const hostRoom = new HostRoomCtor(
        code,
        localId,
        {
          sendTo: (playerId, msg) => {
            if (playerId === this.selfId) this.handleServerMessage(msg);
          },
          broadcast: (msg, excludeId) => {
            if (excludeId !== this.selfId) this.handleServerMessage(msg);
          },
        },
        Date.now(),
        gameMode,
        settings
      );
      this.hostRoom = hostRoom;
      if (shipName?.trim()) {
        hostRoom.handleMessage(localId, { type: 'set_ship_name', shipName: shipName.trim() }, Date.now());
      }
      hostRoom.addPlayer(localId, name, colorId, true);
      hostRoom.start();
    });
  }

  private tryCreatePeerHost(
    epoch: number,
    code: string,
    name: string,
    colorId: string,
    attempt: number,
    gameMode: GameMode = 'classic',
    settings?: Partial<RoomSettings>,
    shipName?: string,
    skipWsFallback = false
  ): void {
    if (epoch !== this.sessionEpoch) return;

    const handleCreateFailure = () => {
      if (skipWsFallback) {
        this.startLocalOfflineHost(epoch, code, name, colorId, gameMode, settings, shipName);
      } else {
        this.fallbackCreateViaWs(epoch, name, colorId, code, gameMode, settings, shipName);
      }
    };

    let peer: Peer;
    try {
      peer = new Peer(peerIdForRoom(code), {
        config: RTC_CONFIG,
        debug: 0,
      });
    } catch {
      handleCreateFailure();
      return;
    }

    this.peer = peer;
    this.mode = 'p2p-host';
    let settled = false;

    const timer = window.setTimeout(() => {
      if (settled || epoch !== this.sessionEpoch) return;
      settled = true;
      this.cleanupPeerOnly();
      handleCreateFailure();
    }, PEER_CONNECT_TIMEOUT_MS);

    const hostRoomModulePromise = import('./p2pHostRoom');

    peer.on('open', (id) => {
      if (settled || epoch !== this.sessionEpoch) return;
      settled = true;
      window.clearTimeout(timer);

      this.selfId = id;
      this.roomCode = code;
      this.peerJoinedRoom = true;
      this.cb.onConnected?.();

      void hostRoomModulePromise
        .then(({ P2PHostRoom: HostRoomCtor }) => {
          if (epoch !== this.sessionEpoch || this.mode !== 'p2p-host') return;
          const hostRoom = new HostRoomCtor(
            code,
            id,
            {
              sendTo: (playerId, msg) => {
                if (playerId === this.selfId) {
                  this.handleServerMessage(msg);
                } else {
                  const conn = this.guestConns.get(playerId);
                  if (conn && conn.open) {
                    try {
                      conn.send(msg);
                    } catch {
                      // Ignore closed channel write
                    }
                  }
                }
              },
              broadcast: (msg, excludeId) => {
                if (excludeId !== this.selfId) {
                  this.handleServerMessage(msg);
                }
                for (const [guestId, conn] of this.guestConns) {
                  if (excludeId && guestId === excludeId) continue;
                  if (conn.open) {
                    try {
                      conn.send(msg);
                    } catch {
                      // Ignore closed channel write
                    }
                  }
                }
              },
            },
            Date.now(),
            gameMode,
            settings
          );

          this.hostRoom = hostRoom;
          if (shipName?.trim()) {
            hostRoom.handleMessage(id, { type: 'set_ship_name', shipName: shipName.trim() }, Date.now());
          }
          hostRoom.addPlayer(id, name, colorId, true);
          hostRoom.start();
        })
        .catch(() => {
          if (epoch !== this.sessionEpoch) return;
          if (skipWsFallback) {
            this.startLocalOfflineHost(epoch, code, name, colorId, gameMode, settings, shipName);
          } else {
            this.fallbackCreateViaWs(epoch, name, colorId, code, gameMode, settings, shipName);
          }
        });
    });

    peer.on('connection', (conn) => {
      if (epoch !== this.sessionEpoch || !this.hostRoom) {
        try {
          conn.close();
        } catch {
          // Ignore
        }
        return;
      }

      const guestId = conn.peer;
      const existing = this.guestConns.get(guestId);
      if (existing && existing !== conn) {
        try {
          existing.close();
        } catch {
          // Ignore
        }
      }
      this.guestConns.set(guestId, conn);

      conn.on('open', () => {
        if (epoch !== this.sessionEpoch) return;
        this.cb.onPeerLinkChanged?.(guestId, 'p2p');
      });

      conn.on('data', (raw) => {
        if (epoch !== this.sessionEpoch || !this.hostRoom) return;
        const msg = parseClientMessage(raw);
        if (!msg) return;
        this.hostRoom.handleMessage(guestId, msg);
      });

      const handleGuestClose = () => {
        if (this.guestConns.get(guestId) === conn) {
          this.guestConns.delete(guestId);
          this.hostRoom?.removePlayer(guestId);
        }
      };

      conn.on('close', handleGuestClose);
      conn.on('error', handleGuestClose);
    });

    peer.on('disconnected', () => {
      if (epoch !== this.sessionEpoch || peer.destroyed) return;
      // Keep existing WebRTC channels alive while reconnecting to signaling for new guests
      try {
        peer.reconnect();
      } catch {
        // Ignore transient reconnect errors
      }
    });

    peer.on('error', (err) => {
      if (epoch !== this.sessionEpoch) return;
      const errType = (err as { type?: string } | null)?.type ?? '';

      if (!settled) {
        settled = true;
        window.clearTimeout(timer);
        this.cleanupPeerOnly();

        if (errType === 'unavailable-id' && attempt < 4) {
          this.tryCreatePeerHost(
            epoch,
            generateRoomCode(),
            name,
            colorId,
            attempt + 1,
            gameMode,
            settings,
            shipName,
            skipWsFallback
          );
          return;
        }
        if (skipWsFallback) {
          this.startLocalOfflineHost(epoch, code, name, colorId, gameMode, settings, shipName);
        } else {
          this.fallbackCreateViaWs(epoch, name, colorId, code, gameMode, settings, shipName);
        }
      }
    });
  }

  joinSharedGalaxy(
    name: string,
    colorId: string,
    gameMode: GameMode = 'survival',
    settings?: Partial<RoomSettings>,
    shipName?: string
  ): void {
    this.resetSession();
    const epoch = this.sessionEpoch;
    const action: ClientToServerMessage = {
      type: 'create_room',
      name,
      colorId,
      gameMode,
      settings,
      sharedGalaxy: true,
      ...(shipName?.trim() ? { shipName: shipName.trim() } : {}),
    };

    const tryWs = (retriesLeft: number) => {
      if (epoch !== this.sessionEpoch) return;
      this.mode = 'ws';
      this.pendingWsAction = action;
      this.openFallbackWs(
        epoch,
        'Không thể kết nối tới Vũ trụ chung (000). Vui lòng kiểm tra mạng và thử lại.',
        () => {
          if (epoch !== this.sessionEpoch) return;
          if (retriesLeft > 0) {
            window.setTimeout(() => tryWs(retriesLeft - 1), 600);
            return;
          }
          // If the WebSocket server (/ws) is unreachable (e.g., static preview or blocked proxy),
          // fall back seamlessly to a P2P/local host so the player can always enter and play!
          this.tryCreatePeerHost(
            epoch,
            generateRoomCode(),
            name,
            colorId,
            0,
            gameMode,
            settings,
            shipName,
            true
          );
        }
      );
    };

    tryWs(1);
  }

  joinRoom(roomCode: string, name: string, colorId: string): void {
    const code = normalizeRoomCode(roomCode);
    if (code === SHARED_GALAXY_CODE) {
      this.joinSharedGalaxy(name, colorId);
      return;
    }
    if (code.length < 4) {
      this.cb.onError?.('Mã phòng không hợp lệ.');
      return;
    }

    this.resetSession();
    const epoch = this.sessionEpoch;
    this.tryJoinPeerHost(epoch, code, name, colorId);
  }

  private tryJoinPeerHost(epoch: number, code: string, name: string, colorId: string): void {
    if (epoch !== this.sessionEpoch) return;

    let peer: Peer;
    try {
      peer = new Peer({
        config: RTC_CONFIG,
        debug: 0,
      });
    } catch {
      this.fallbackJoinViaWs(epoch, code, name, colorId);
      return;
    }

    this.peer = peer;
    this.mode = 'p2p-guest';
    let settled = false;

    const failAndFallback = (notFound: boolean) => {
      if (settled || epoch !== this.sessionEpoch) return;
      settled = true;
      window.clearTimeout(timer);
      this.cleanupPeerOnly();
      this.fallbackJoinViaWs(
        epoch,
        code,
        name,
        colorId,
        notFound
          ? `Không tìm thấy phòng ${code}. Hãy kiểm tra lại mã hoặc đảm bảo chủ phòng đang mở game.`
          : `Không thể kết nối P2P tới phòng ${code}. Vui lòng kiểm tra mạng và thử lại.`
      );
    };

    const timer = window.setTimeout(() => failAndFallback(false), GUEST_OPEN_TIMEOUT_MS);

    peer.on('open', (myId) => {
      if (settled || epoch !== this.sessionEpoch) return;
      this.selfId = myId;
      this.roomCode = code;

      const conn = peer.connect(peerIdForRoom(code), { reliable: true });
      this.hostConn = conn;

      conn.on('open', () => {
        if (settled || epoch !== this.sessionEpoch) return;
        settled = true;
        window.clearTimeout(timer);
        this.cb.onConnected?.();
        try {
          conn.send({
            type: 'join_room',
            roomCode: code,
            name,
            colorId,
          } satisfies ClientToServerMessage);
        } catch {
          this.cb.onError?.('Không thể gửi yêu cầu vào phòng.');
        }
      });

      conn.on('data', (raw) => {
        if (epoch !== this.sessionEpoch) return;
        const msg = parseServerMessage(raw);
        if (!msg) return;
        if (msg.type === 'room_joined') {
          this.peerJoinedRoom = true;
          this.handleServerMessage(msg);
          for (const p of msg.players) {
            if (p.id !== msg.selfId) {
              this.cb.onPeerLinkChanged?.(p.id, 'p2p');
            }
          }
          return;
        }
        if (msg.type === 'player_joined' && msg.player.id !== this.selfId) {
          this.handleServerMessage(msg);
          this.cb.onPeerLinkChanged?.(msg.player.id, 'p2p');
          return;
        }
        this.handleServerMessage(msg);
      });

      conn.on('close', () => {
        if (epoch !== this.sessionEpoch) return;
        if (!settled) {
          failAndFallback(false);
          return;
        }
        if (this.peerJoinedRoom) {
          this.resetSession();
          this.cb.onHostClosed?.('Chủ phòng đã đóng phòng hoặc mất kết nối.');
        }
      });

      conn.on('error', () => {
        if (epoch !== this.sessionEpoch) return;
        if (!settled) {
          failAndFallback(false);
        }
      });
    });

    peer.on('error', (err) => {
      if (epoch !== this.sessionEpoch) return;
      const errType = (err as { type?: string } | null)?.type ?? '';
      if (!settled) {
        failAndFallback(errType === 'peer-unavailable');
      }
    });
  }

  private fallbackCreateViaWs(
    epoch: number,
    name: string,
    colorId: string,
    preferredCode?: string,
    gameMode: GameMode = 'classic',
    settings?: Partial<RoomSettings>,
    shipName?: string
  ): void {
    if (epoch !== this.sessionEpoch) return;
    this.mode = 'ws';
    this.pendingWsAction = {
      type: 'create_room',
      name,
      colorId,
      preferredCode,
      gameMode,
      settings,
      ...(shipName?.trim() ? { shipName: shipName.trim() } : {}),
    };
    this.openFallbackWs(
      epoch,
      'Không thể kết nối máy chủ P2P. Vui lòng kiểm tra kết nối mạng và thử lại.'
    );
  }

  private fallbackJoinViaWs(
    epoch: number,
    code: string,
    name: string,
    colorId: string,
    fallbackError = `Không tìm thấy phòng ${code}.`
  ): void {
    if (epoch !== this.sessionEpoch) return;
    this.mode = 'ws';
    this.pendingWsAction = { type: 'join_room', roomCode: code, name, colorId };
    this.openFallbackWs(epoch, fallbackError);
  }

  private openFallbackWs(
    epoch: number,
    failMessage: string,
    onOpenFailed?: () => void
  ): void {
    if (epoch !== this.sessionEpoch) return;
    this.shouldStayConnected = true;

    let ws: WebSocket;
    try {
      ws = new WebSocket(this.getWsUrl());
    } catch {
      this.mode = 'idle';
      this.shouldStayConnected = false;
      if (onOpenFailed) {
        onOpenFailed();
      } else {
        this.cb.onError?.(failMessage);
      }
      return;
    }

    this.ws = ws;
    let opened = false;
    let failedHandled = false;
    const handlePreOpenFailure = () => {
      if (opened || failedHandled || epoch !== this.sessionEpoch) return;
      failedHandled = true;
      window.clearTimeout(timer);
      this.ws = null;
      this.mode = 'idle';
      this.shouldStayConnected = false;
      if (onOpenFailed) {
        onOpenFailed();
      } else {
        this.cb.onError?.(failMessage);
      }
    };

    const timer = window.setTimeout(() => {
      if (opened || epoch !== this.sessionEpoch) return;
      try {
        ws.close();
      } catch {
        // Ignore
      }
      handlePreOpenFailure();
    }, WS_OPEN_TIMEOUT_MS);

    ws.addEventListener('open', () => {
      if (epoch !== this.sessionEpoch) {
        ws.close();
        return;
      }
      opened = true;
      window.clearTimeout(timer);
      this.cb.onConnected?.();
      if (this.pendingWsAction) {
        this.sendWs(this.pendingWsAction);
        this.pendingWsAction = null;
      }
    });

    ws.addEventListener('message', (ev) => {
      if (epoch !== this.sessionEpoch) return;
      const msg = parseServerMessage(String(ev.data));
      if (msg) this.handleServerMessage(msg);
    });

    ws.addEventListener('close', () => {
      if (epoch !== this.sessionEpoch) return;
      window.clearTimeout(timer);
      this.ws = null;
      if (!opened) {
        handlePreOpenFailure();
        return;
      }
      this.cb.onDisconnected?.();
      if (this.shouldStayConnected && this.roomCode) {
        this.scheduleWsReconnect(epoch);
      }
    });

    ws.addEventListener('error', () => {
      // Handled by close/timeout
    });
  }

  private scheduleWsReconnect(epoch: number): void {
    if (this.reconnectTimer !== null) return;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      if (epoch === this.sessionEpoch && this.shouldStayConnected && this.mode === 'ws') {
        this.openFallbackWs(epoch, 'Mất kết nối tới máy chủ phòng.');
      }
    }, 2200);
  }

  private sendWs(msg: ClientToServerMessage): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  private sendCommand(msg: ClientToServerMessage): void {
    if (this.mode === 'p2p-host') {
      if (this.hostRoom && this.selfId) {
        this.hostRoom.handleMessage(this.selfId, msg);
      }
      return;
    }
    if (this.mode === 'p2p-guest') {
      if (this.hostConn && this.hostConn.open) {
        try {
          this.hostConn.send(msg);
        } catch {
          // Ignore closed channel
        }
      }
      return;
    }
    if (this.mode === 'ws') {
      this.sendWs(msg);
    }
  }

  leaveRoom(): void {
    if (this.mode === 'ws') {
      this.sendWs({ type: 'leave_room' });
    } else if (this.mode === 'p2p-guest' && this.hostConn?.open) {
      try {
        this.hostConn.send({ type: 'leave_room' } satisfies ClientToServerMessage);
      } catch {
        // Ignore
      }
    }
    this.resetSession();
  }

  sendMove(x: number, y: number, vx: number, vy: number, facing: number, isMoving: boolean): void {
    if (!this.selfId || !this.roomCode) return;

    const now = performance.now();
    const stopTransition = !isMoving && this.lastMoveWasMoving;
    if (!stopTransition && now - this.lastMoveSent < 50) return;
    this.lastMoveSent = now;
    this.lastMoveWasMoving = isMoving;

    if (this.mode === 'p2p-host' || this.mode === 'p2p-guest') {
      this.sendCommand({ type: 'move', x, y, vx, vy, facing, isMoving });
      return;
    }

    // Fallback WS mode: also send over direct WebRTC channels if established
    const p2pPacket: P2PMessage = {
      type: 'move',
      id: this.selfId,
      x,
      y,
      vx,
      vy,
      facing,
      isMoving,
      t: Date.now(),
    };
    const encoded = JSON.stringify(p2pPacket);
    for (const peer of this.wsPeers.values()) {
      if (peer.connected && peer.dc && peer.dc.readyState === 'open') {
        try {
          peer.dc.send(encoded);
        } catch {
          // Ignore
        }
      }
    }
    this.sendWs({ type: 'move', x, y, vx, vy, facing, isMoving });
  }

  sendEmote(emote: EmoteId): void {
    if (!this.selfId) return;
    this.sendCommand({ type: 'emote', emote });
    if (this.mode === 'ws') {
      const pkt: P2PMessage = { type: 'emote', id: this.selfId, emote };
      const encoded = JSON.stringify(pkt);
      for (const peer of this.wsPeers.values()) {
        if (peer.connected && peer.dc && peer.dc.readyState === 'open') {
          try {
            peer.dc.send(encoded);
          } catch {
            // Relay via WS already sent
          }
        }
      }
    }
  }

  sendChat(text: string): void {
    this.sendCommand({ type: 'chat', text });
  }

  sendRepairComplete(stationId: string): void {
    this.sendCommand({ type: 'repair_complete', stationId });
  }

  sendStartRepairRound(durationSec?: number, count?: number): void {
    this.sendCommand({ type: 'repair_start_round', durationSec, count });
  }

  sendMissionComplete(missionId: string): void {
    this.sendCommand({ type: 'mission_complete', missionId });
  }

  sendTriggerAsteroid(): void {
    this.sendCommand({ type: 'trigger_asteroid' });
  }

  sendSprayAntivirus(targetKind: 'nest' | 'zombie', targetId: string): void {
    this.sendCommand({ type: 'spray_antivirus', targetKind, targetId });
  }

  sendKill(targetId: string): void {
    this.sendCommand({ type: 'impostor_kill', targetId });
  }

  sendToggleDoor(roomId: RoomId, closed: boolean): void {
    this.sendCommand({ type: 'toggle_door', roomId, closed });
  }

  sendVentTravel(fromVentId: string, toVentId: string): void {
    this.sendCommand({ type: 'vent_travel', fromVentId, toVentId });
  }

  sendTriggerEmergency(): void {
    this.sendCommand({ type: 'trigger_emergency' });
  }

  sendReportBody(bodyId: string): void {
    this.sendCommand({ type: 'report_body', bodyId });
  }

  sendCastVote(targetId: string): void {
    this.sendCommand({ type: 'cast_vote', targetId });
  }

  sendRestartMatch(gameMode?: GameMode, settings?: Partial<RoomSettings>): void {
    this.sendCommand({ type: 'restart_match', gameMode, settings });
  }

  sendCraftItem(itemType: ItemType): void {
    this.sendCommand({ type: 'craft_item', itemType });
  }

  sendUseItem(itemId: string): void {
    this.sendCommand({ type: 'use_item', itemId });
  }

  sendRepairItem(itemId: string): void {
    this.sendCommand({ type: 'repair_item', itemId });
  }

  sendDropItem(itemId: string): void {
    this.sendCommand({ type: 'drop_item', itemId });
  }

  sendPlaceDefense(kind: DefenseKind, roomId: RoomId, x?: number, y?: number): void {
    this.sendCommand({ type: 'place_defense', kind, roomId, x, y });
  }

  sendActivateFog(roomId: RoomId): void {
    this.sendCommand({ type: 'activate_fog', roomId });
  }

  sendUpgradeShip(upgrade: keyof ShipUpgrades): void {
    this.sendCommand({ type: 'upgrade_ship', upgrade });
  }

  sendPing(kind: MapPingKind, roomId: RoomId, x?: number, y?: number): void {
    this.sendCommand({ type: 'send_ping', kind, roomId, x, y });
  }

  sendWeldBreach(breachId: string): void {
    this.sendCommand({ type: 'weld_breach', breachId });
  }

  sendScanMap(): void {
    this.sendCommand({ type: 'scan_map' });
  }

  sendHelmCombatEvent(
    kind: 'enemy_destroyed' | 'asteroid_cleared' | 'ship_hit',
    loot?: { rawOre?: number; crystals?: number; engineOil?: number; supplyCrates?: number; ammo?: number },
    score?: number
  ): void {
    this.sendCommand({ type: 'helm_combat_event', kind, loot, score });
  }

  sendToggleSleep(sleeping?: boolean): void {
    this.sendCommand({ type: 'toggle_sleep', sleeping });
  }

  sendVoyageAction(
    action: 'stabilize_storm' | 'rescue_sos' | 'claim_planet' | 'strike_boss' | 'boost_morale',
    bonusScore?: number
  ): void {
    this.sendCommand({ type: 'voyage_action', action, bonusScore });
  }

  sendMerchantTrade(offerId: string): void {
    this.sendCommand({ type: 'merchant_trade', offerId });
  }

  sendSelectRoute(route: CampaignRouteKind): void {
    this.sendCommand({ type: 'select_route', route });
  }

  sendDroneAction(action: 'build' | 'upgrade', kind: DroneKind): void {
    this.sendCommand({ type: 'drone_action', action, kind });
  }

  sendSabotageCctv(): void {
    this.sendCommand({ type: 'sabotage_cctv' });
  }

  sendSelectJob(job: CrewJobId): void {
    this.sendCommand({ type: 'select_job', job });
  }

  sendBuyFood(itemId: string): void {
    this.sendCommand({ type: 'buy_food', itemId });
  }

  sendUseRestroom(): void {
    this.sendCommand({ type: 'use_restroom' });
  }

  sendCarryDowned(targetId: string): void {
    this.sendCommand({ type: 'carry_downed', targetId });
  }

  sendDropDowned(targetId?: string): void {
    this.sendCommand({ type: 'drop_downed', targetId });
  }

  sendTreatDowned(targetId: string): void {
    this.sendCommand({ type: 'treat_downed', targetId });
  }

  sendBuyPersonalUpgrade(key: PersonalUpgradeKey | 'medkit'): void {
    this.sendCommand({ type: 'buy_personal_upgrade', key });
  }

  sendAiCommand(command: AiCommandKind): void {
    this.sendCommand({ type: 'ai_command', command });
  }

  sendSaboteurBlackout(): void {
    this.sendCommand({ type: 'saboteur_blackout' });
  }

  sendSaboteurDisguise(): void {
    this.sendCommand({ type: 'saboteur_disguise' });
  }

  sendSaboteurDamage(): void {
    this.sendCommand({ type: 'saboteur_damage' });
  }

  sendPlanetCollect(payload: {
    loot?: Partial<ShipResources>;
    ammo?: number;
    rescuedName?: string;
    rescuedColorId?: string;
    secretSaboteur?: boolean;
  }): void {
    this.sendCommand({ type: 'planet_collect', ...payload });
  }

  sendPerformCheckup(targetId: string): void {
    this.sendCommand({ type: 'perform_checkup', targetId });
  }

  sendTakeArmoryWeapon(itemType: 'laser_rifle' | 'plasma_sprayer' | 'nano_shield'): void {
    this.sendCommand({ type: 'take_armory_weapon', itemType });
  }

  sendBoardingResult(payload: {
    outcome: 'victory' | 'defeat';
    enemiesDefeated: number;
    alliesSurvived: number;
    loot?: Partial<ShipResources>;
  }): void {
    this.sendCommand({ type: 'boarding_result', ...payload });
  }

  sendToggleAirlock(open?: boolean): void {
    this.sendCommand({ type: 'toggle_airlock', open });
  }

  sendDockEnemyShip(shipName?: string, maxHullHp?: number): void {
    this.sendCommand({ type: 'dock_enemy_ship', shipName, maxHullHp });
  }

  sendCrossAirlock(targetShip?: ShipSide): void {
    this.sendCommand({ type: 'cross_airlock', targetShip });
  }

  sendBoardingAttack(angle?: number): void {
    this.sendCommand({ type: 'boarding_attack', angle });
  }

  sendBoardingSabotage(roomId: RoomId): void {
    this.sendCommand({ type: 'boarding_sabotage', roomId });
  }

  sendBoardingLoot(roomId: RoomId): void {
    this.sendCommand({ type: 'boarding_loot', roomId });
  }

  sendBoardingRetreat(): void {
    this.sendCommand({ type: 'boarding_retreat' });
  }

  sendSetSquadRole(botId: string, role: BoardingSquadRole): void {
    this.sendCommand({ type: 'set_squad_role', botId, role });
  }

  sendTransferCredits(targetId: string, amount: number): void {
    this.sendCommand({ type: 'transfer_credits', targetId, amount });
  }

  sendDeployTactical(kind: TacticalDeployableKind): void {
    this.sendCommand({ type: 'deploy_tactical', kind });
  }

  sendShipCaptureDecision(choice: 'salvage' | 'escort'): void {
    this.sendCommand({ type: 'ship_capture_decision', choice });
  }

  sendCarryEnemyPrisoner(enemyId?: string): void {
    this.sendCommand({ type: 'carry_enemy_prisoner', enemyId });
  }

  sendLockPrisonerBrig(): void {
    this.sendCommand({ type: 'lock_prisoner_brig' });
  }

  sendRansomPrisoner(prisonerId: string, choice: 'credits' | 'supplies' | 'intel' | 'recruit'): void {
    this.sendCommand({ type: 'ransom_prisoner', prisonerId, choice });
  }

  sendUpgradeArmory(key: keyof ArmoryUpgrades): void {
    this.sendCommand({ type: 'upgrade_armory', key });
  }

  sendStabilizeWeather(): void {
    this.sendCommand({ type: 'stabilize_weather' });
  }

  sendSpawnBossBattle(): void {
    this.sendCommand({ type: 'spawn_boss_battle' });
  }

  sendSetEscortFormation(formation: EscortFormation): void {
    this.sendCommand({ type: 'set_escort_formation', formation });
  }

  sendUpgradeEscort(escortId: string): void {
    this.sendCommand({ type: 'upgrade_escort', escortId });
  }

  sendHelmSosRescued(shipName?: string): void {
    this.sendCommand({ type: 'helm_sos_rescued', shipName });
  }

  sendTriggerCounterRaid(): void {
    this.sendCommand({ type: 'trigger_counter_raid' });
  }

  sendSetPerfMode(perfMode: 'normal' | 'eco'): void {
    this.sendCommand({ type: 'set_perf_mode', perfMode });
  }

  sendSetBoardingTactic(tactic: import('../shared/types').BoardingTactic): void {
    this.sendCommand({ type: 'set_boarding_tactic', tactic });
  }

  sendExtinguishFire(fireId?: string, roomId?: RoomId): void {
    this.sendCommand({ type: 'extinguish_fire', fireId, roomId });
  }

  sendVentRoomFire(roomId: RoomId): void {
    this.sendCommand({ type: 'vent_room_fire', roomId });
  }

  sendStartWaveDefense(): void {
    this.sendCommand({ type: 'start_wave_defense' });
  }

  sendStopWaveDefense(): void {
    this.sendCommand({ type: 'stop_wave_defense' });
  }

  sendSetCosmeticLoadout(loadout: { petId?: string; trailId?: string; suitSkinId?: string }): void {
    this.sendCommand({ type: 'set_cosmetic_loadout', ...loadout });
  }

  sendGalaxyMove(x: number, y: number): void {
    this.sendCommand({ type: 'galaxy_move', x, y });
  }

  sendGalaxyScan(): void {
    this.sendCommand({ type: 'galaxy_scan' });
  }

  sendGalaxyAttack(targetKind: 'enemy' | 'player_ship', targetId: string): void {
    this.sendCommand({ type: 'galaxy_attack', targetKind, targetId });
  }

  sendSetShipName(shipName: string): void {
    this.sendCommand({ type: 'set_ship_name', shipName });
  }

  sendGalaxyChat(text: string): void {
    this.sendCommand({ type: 'galaxy_chat', text });
  }

  sendGalaxyAllianceAction(
    action: 'create' | 'invite' | 'accept' | 'decline' | 'leave',
    opts?: { name?: string; targetShipCode?: string }
  ): void {
    this.sendCommand({
      type: 'galaxy_alliance_action',
      action,
      name: opts?.name,
      targetShipCode: opts?.targetShipCode,
    });
  }

  sendGalaxyTrade(targetShipCode: string, resourceKey: import('../shared/openSpace').GalaxyTradeResourceKey): void {
    this.sendCommand({ type: 'galaxy_trade', targetShipCode, resourceKey });
  }

  sendGalaxyUpgradeShip(upgradeKind: import('../shared/openSpace').GalaxyShipUpgradeKind): void {
    this.sendCommand({ type: 'galaxy_upgrade_ship', upgradeKind });
  }

  sendGalaxySetCosmetic(cosmetic: { icon?: import('../shared/openSpace').ShipCosmeticIcon; colorHex?: string }): void {
    this.sendCommand({ type: 'galaxy_set_cosmetic', ...cosmetic });
  }

  sendGalaxyAssistAlly(targetShipCode: string): void {
    this.sendCommand({ type: 'galaxy_assist_ally', targetShipCode });
  }

  sendGalaxySpawnWorldBoss(): void {
    this.sendCommand({ type: 'galaxy_spawn_world_boss' });
  }

  updateProfile(name: string, colorId: string): void {
    this.sendCommand({ type: 'update_profile', name, colorId });
  }

  getConnectionMode(): TransportMode {
    return this.mode;
  }

  getPeerMode(peerId: string): 'p2p' | 'relay' {
    if (this.mode === 'p2p-host' || this.mode === 'p2p-guest') return 'p2p';
    return this.wsPeers.get(peerId)?.connected ? 'p2p' : 'relay';
  }

  private handleServerMessage(msg: ServerToClientMessage): void {
    switch (msg.type) {
      case 'error':
        this.cb.onError?.(msg.message);
        break;

      case 'room_joined': {
        this.roomCode = msg.roomCode;
        this.selfId = msg.selfId;
        this.closeAllWsPeers();
        this.cb.onRoomJoined?.({
          roomCode: msg.roomCode,
          selfId: msg.selfId,
          players: msg.players,
          chat: msg.chat,
          repairs: msg.repairs,
          hazards: msg.hazards,
          social: msg.social,
          role: msg.role,
          fellowImpostorIds: msg.fellowImpostorIds,
          killCooldownUntil: msg.killCooldownUntil,
          isSurvivalSaboteur: msg.isSurvivalSaboteur,
          isHost: msg.isHost,
          gameMode: msg.gameMode,
          specialty: msg.specialty,
          settings: msg.settings,
        });
        if (this.mode === 'ws') {
          for (const p of msg.players) {
            if (p.id !== msg.selfId) {
              this.initiateWsPeerConnection(p.id, msg.selfId > p.id);
            }
          }
        }
        break;
      }

      case 'player_joined':
        this.cb.onPlayerJoined?.(msg.player);
        if (this.mode === 'ws' && this.selfId && msg.player.id !== this.selfId) {
          this.initiateWsPeerConnection(msg.player.id, this.selfId > msg.player.id);
        }
        break;

      case 'player_left':
        this.closeWsPeer(msg.playerId);
        this.cb.onPlayerLeft?.(msg.playerId);
        break;

      case 'player_moved': {
        if (this.mode === 'p2p-host' || this.mode === 'p2p-guest') {
          this.cb.onPlayerMoved?.({
            playerId: msg.playerId,
            x: msg.x,
            y: msg.y,
            vx: msg.vx,
            vy: msg.vy,
            facing: msg.facing,
            isMoving: msg.isMoving,
            roomId: msg.roomId,
            viaP2P: true,
          });
          break;
        }
        const viaP2P = Boolean(this.wsPeers.get(msg.playerId)?.connected);
        if (!viaP2P) {
          this.cb.onPlayerMoved?.({
            playerId: msg.playerId,
            x: msg.x,
            y: msg.y,
            vx: msg.vx,
            vy: msg.vy,
            facing: msg.facing,
            isMoving: msg.isMoving,
            roomId: msg.roomId,
            viaP2P: false,
          });
        }
        break;
      }

      case 'player_moved_batch': {
        const isP2P = this.mode === 'p2p-host' || this.mode === 'p2p-guest';
        for (const m of msg.moves) {
          if (isP2P) {
            this.cb.onPlayerMoved?.({ ...m, viaP2P: true });
          } else if (!this.wsPeers.get(m.playerId)?.connected) {
            this.cb.onPlayerMoved?.({ ...m, viaP2P: false });
          }
        }
        break;
      }

      case 'player_updated':
        this.cb.onPlayerUpdated?.({
          playerId: msg.playerId,
          name: msg.name,
          colorId: msg.colorId,
          petId: msg.petId,
          trailId: msg.trailId,
          suitSkinId: msg.suitSkinId,
        });
        break;

      case 'player_emote':
        this.cb.onPlayerEmote?.({
          playerId: msg.playerId,
          emote: msg.emote,
          emoteUntil: msg.emoteUntil,
        });
        break;

      case 'chat_message':
        this.cb.onChatMessage?.(msg.message);
        break;

      case 'repair_state':
        this.cb.onRepairState?.(msg.repairs, msg.lastFixed);
        break;

      case 'hazard_state':
        this.cb.onHazardState?.(msg.hazards, msg.event);
        break;

      case 'social_state':
        this.cb.onSocialState?.(msg.social);
        break;

      case 'role_assigned':
        this.cb.onRoleAssigned?.({
          role: msg.role,
          subRole: msg.subRole,
          isSurvivalSaboteur: msg.isSurvivalSaboteur,
          fellowImpostorIds: msg.fellowImpostorIds,
          killCooldownUntil: msg.killCooldownUntil,
          specialty: msg.specialty,
        });
        break;

      case 'player_features':
        this.cb.onPlayerFeatures?.({
          playerId: msg.playerId,
          personalUpgrades: msg.personalUpgrades,
          shiftGoals: msg.shiftGoals,
          disguisedUntil: msg.disguisedUntil,
          matchStats: msg.matchStats,
          nextCheckupAt: msg.nextCheckupAt,
        });
        break;

      case 'player_vitals':
        this.cb.onPlayerVitals?.({
          playerId: msg.playerId,
          vitals: msg.vitals,
          respawned: msg.respawned,
        });
        break;

      case 'player_inventory':
        this.cb.onPlayerInventory?.({
          playerId: msg.playerId,
          inventory: msg.inventory,
        });
        break;

      case 'player_rescue_state':
        this.cb.onPlayerRescueState?.({
          playerId: msg.playerId,
          job: msg.job,
          credits: msg.credits,
          isDowned: msg.isDowned,
          downedAt: msg.downedAt,
          carrierIds: msg.carrierIds,
          treatmentProgress: msg.treatmentProgress,
          x: msg.x,
          y: msg.y,
          roomId: msg.roomId,
          shipId: msg.shipId,
          hp5: msg.hp5,
          maxHp5: msg.maxHp5,
          boardingRole: msg.boardingRole,
          squadRole: msg.squadRole,
          armoryUpgrades: msg.armoryUpgrades,
          carryingEnemyId: msg.carryingEnemyId,
          rankPoints: msg.rankPoints,
        });
        break;

      case 'vent_teleported':
        this.cb.onVentTeleported?.({
          playerId: msg.playerId,
          x: msg.x,
          y: msg.y,
          roomId: msg.roomId,
          toVentId: msg.toVentId,
        });
        break;

      case 'galaxy_state':
        this.cb.onGalaxyState?.(msg.galaxy);
        break;

      case 'rtc_signal':
        if (this.mode === 'ws') {
          this.handleRtcSignal(msg.fromId, msg.signal).catch(() => {});
        }
        break;
    }
  }

  private initiateWsPeerConnection(peerId: string, createOffer: boolean): WsPeerLink | null {
    if (typeof RTCPeerConnection === 'undefined') return null;
    const existing = this.wsPeers.get(peerId);
    if (existing) return existing;

    const pc = new RTCPeerConnection(RTC_CONFIG);
    const link: WsPeerLink = { pc, dc: null, connected: false };
    this.wsPeers.set(peerId, link);

    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        this.sendWs({
          type: 'rtc_signal',
          targetId: peerId,
          signal: { kind: 'ice', candidate: ev.candidate.toJSON() },
        });
      }
    };

    pc.onconnectionstatechange = () => {
      const isUp = pc.connectionState === 'connected' && link.dc?.readyState === 'open';
      if (link.connected !== isUp) {
        link.connected = isUp;
        this.cb.onPeerLinkChanged?.(peerId, isUp ? 'p2p' : 'relay');
      }
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
        link.connected = false;
        this.cb.onPeerLinkChanged?.(peerId, 'relay');
      }
    };

    const setupChannel = (dc: RTCDataChannel) => {
      link.dc = dc;
      dc.onopen = () => {
        link.connected = true;
        this.cb.onPeerLinkChanged?.(peerId, 'p2p');
      };
      dc.onclose = () => {
        link.connected = false;
        this.cb.onPeerLinkChanged?.(peerId, 'relay');
      };
      dc.onmessage = (ev) => {
        try {
          const pkt = JSON.parse(String(ev.data)) as P2PMessage;
          if (pkt.type === 'move' && pkt.id === peerId) {
            this.cb.onPlayerMoved?.({
              playerId: peerId,
              x: pkt.x,
              y: pkt.y,
              vx: pkt.vx,
              vy: pkt.vy,
              facing: pkt.facing,
              isMoving: pkt.isMoving,
              roomId: null,
              viaP2P: true,
            });
          } else if (pkt.type === 'emote' && pkt.id === peerId) {
            this.cb.onPlayerEmote?.({
              playerId: peerId,
              emote: pkt.emote,
              emoteUntil: Date.now() + 2600,
            });
          }
        } catch {
          // Ignore invalid peer packet
        }
      };
    };

    if (createOffer) {
      const dc = pc.createDataChannel('ship-sync', { ordered: false, maxRetransmits: 0 });
      setupChannel(dc);
      pc.createOffer()
        .then((offer) => pc.setLocalDescription(offer))
        .then(() => {
          if (pc.localDescription?.sdp) {
            this.sendWs({
              type: 'rtc_signal',
              targetId: peerId,
              signal: { kind: 'offer', sdp: pc.localDescription.sdp },
            });
          }
        })
        .catch(() => {});
    } else {
      pc.ondatachannel = (ev) => {
        setupChannel(ev.channel);
      };
    }

    return link;
  }

  private async handleRtcSignal(fromId: string, signal: RtcSignalPayload): Promise<void> {
    if (typeof RTCPeerConnection === 'undefined') return;
    let link = this.wsPeers.get(fromId);
    if (!link) {
      link = this.initiateWsPeerConnection(fromId, false) ?? undefined;
    }
    if (!link) return;

    if (signal.kind === 'offer') {
      await link.pc.setRemoteDescription({ type: 'offer', sdp: signal.sdp });
      const answer = await link.pc.createAnswer();
      await link.pc.setLocalDescription(answer);
      if (link.pc.localDescription?.sdp) {
        this.sendWs({
          type: 'rtc_signal',
          targetId: fromId,
          signal: { kind: 'answer', sdp: link.pc.localDescription.sdp },
        });
      }
    } else if (signal.kind === 'answer') {
      if (link.pc.signalingState === 'have-local-offer') {
        await link.pc.setRemoteDescription({ type: 'answer', sdp: signal.sdp });
      }
    } else if (signal.kind === 'ice') {
      if (link.pc.remoteDescription) {
        await link.pc.addIceCandidate(signal.candidate);
      }
    }
  }

  private closeWsPeer(peerId: string): void {
    const link = this.wsPeers.get(peerId);
    if (!link) return;
    try {
      link.dc?.close();
      link.pc.close();
    } catch {
      // Ignore close error
    }
    this.wsPeers.delete(peerId);
  }

  private closeAllWsPeers(): void {
    for (const id of Array.from(this.wsPeers.keys())) {
      this.closeWsPeer(id);
    }
  }

  private cleanupPeerOnly(): void {
    this.hostRoom?.destroy();
    this.hostRoom = null;

    if (this.hostConn) {
      try {
        this.hostConn.close();
      } catch {
        // Ignore
      }
      this.hostConn = null;
    }

    for (const conn of this.guestConns.values()) {
      try {
        conn.close();
      } catch {
        // Ignore
      }
    }
    this.guestConns.clear();

    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // Ignore
      }
      this.peer = null;
    }
    this.peerJoinedRoom = false;
  }

  private resetSession(): void {
    this.sessionEpoch++;
    this.shouldStayConnected = false;
    this.pendingWsAction = null;
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.cleanupPeerOnly();
    this.closeAllWsPeers();
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // Ignore
      }
      this.ws = null;
    }
    this.roomCode = null;
    this.selfId = null;
    this.mode = 'idle';
    this.lastMoveWasMoving = false;
  }

  destroy(): void {
    this.resetSession();
  }
}
