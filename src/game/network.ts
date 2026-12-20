import type {
  ChatMessage,
  ClientToServerMessage,
  EmoteId,
  P2PMessage,
  PlayerState,
  PlayerVitals,
  RepairRoundState,
  RtcSignalPayload,
  ServerToClientMessage,
  ShipEventNotice,
  ShipHazardState,
} from '../shared/types';

export interface NetworkCallbacks {
  onConnected?: () => void;
  onDisconnected?: () => void;
  onError?: (message: string) => void;
  onRoomJoined?: (payload: {
    roomCode: string;
    selfId: string;
    players: PlayerState[];
    chat: ChatMessage[];
    repairs: RepairRoundState;
    hazards: ShipHazardState;
    isHost: boolean;
  }) => void;
  onPlayerJoined?: (player: PlayerState) => void;
  onPlayerLeft?: (playerId: string) => void;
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
  onPlayerUpdated?: (payload: { playerId: string; name: string; colorId: string }) => void;
  onPlayerEmote?: (payload: { playerId: string; emote: EmoteId; emoteUntil: number }) => void;
  onChatMessage?: (message: ChatMessage) => void;
  onRepairState?: (repairs: RepairRoundState, lastFixed?: { stationId: string; playerName: string }) => void;
  onHazardState?: (hazards: ShipHazardState, event?: ShipEventNotice) => void;
  onPlayerVitals?: (payload: { playerId: string; vitals: PlayerVitals; respawned?: { x: number; y: number; toSpawn?: boolean } }) => void;
  onPeerLinkChanged?: (peerId: string, mode: 'p2p' | 'relay') => void;
}

interface PeerLink {
  pc: RTCPeerConnection;
  dc: RTCDataChannel | null;
  connected: boolean;
}

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

/**
 * Hybrid Multiplayer Client:
 * - Connects to Express + ws signaling/room server (/ws) for real room codes, max 8 players,
 *   authoritative presence, chat, and automatic relay fallback.
 * - Simultaneously establishes direct WebRTC DataChannel P2P links with peers in the same room
 *   for low-latency peer-to-peer movement and emote updates.
 */
export class ShipNetworkClient {
  private ws: WebSocket | null = null;
  private cb: NetworkCallbacks;
  private selfId: string | null = null;
  private roomCode: string | null = null;
  private peers = new Map<string, PeerLink>();
  private reconnectTimer: number | null = null;
  private shouldStayConnected = false;
  private pendingCreateOrJoin: ClientToServerMessage | null = null;
  private lastWsMoveSent = 0;

  constructor(callbacks: NetworkCallbacks) {
    this.cb = callbacks;
  }

  private getWsUrl(): string {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${protocol}//${window.location.host}/ws`;
  }

  connect(): void {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    this.shouldStayConnected = true;
    const ws = new WebSocket(this.getWsUrl());
    this.ws = ws;

    ws.addEventListener('open', () => {
      this.cb.onConnected?.();
      if (this.pendingCreateOrJoin) {
        this.sendWs(this.pendingCreateOrJoin);
        this.pendingCreateOrJoin = null;
      }
    });

    ws.addEventListener('message', (ev) => {
      try {
        const msg = JSON.parse(String(ev.data)) as ServerToClientMessage;
        this.handleServerMessage(msg);
      } catch {
        // Ignore malformed packets
      }
    });

    ws.addEventListener('close', () => {
      this.ws = null;
      this.cb.onDisconnected?.();
      if (this.shouldStayConnected && this.roomCode) {
        this.scheduleReconnect();
      }
    });

    ws.addEventListener('error', () => {
      // Handled by close event
    });
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer !== null) return;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      if (this.shouldStayConnected) {
        this.connect();
      }
    }, 2200);
  }

  private sendWs(msg: ClientToServerMessage): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  createRoom(name: string, colorId: string, preferredCode?: string): void {
    const msg: ClientToServerMessage = {
      type: 'create_room',
      name,
      colorId,
      preferredCode,
    };
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.sendWs(msg);
    } else {
      this.pendingCreateOrJoin = msg;
      this.connect();
    }
  }

  joinRoom(roomCode: string, name: string, colorId: string): void {
    const msg: ClientToServerMessage = {
      type: 'join_room',
      roomCode,
      name,
      colorId,
    };
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.sendWs(msg);
    } else {
      this.pendingCreateOrJoin = msg;
      this.connect();
    }
  }

  leaveRoom(): void {
    this.roomCode = null;
    this.selfId = null;
    this.pendingCreateOrJoin = null;
    this.closeAllPeers();
    this.sendWs({ type: 'leave_room' });
  }

  sendMove(x: number, y: number, vx: number, vy: number, facing: number, isMoving: boolean): void {
    if (!this.selfId || !this.roomCode) return;

    // 1. Broadcast directly over established WebRTC P2P data channels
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
    let anyRelayNeeded = this.peers.size === 0;
    for (const peer of this.peers.values()) {
      if (peer.connected && peer.dc && peer.dc.readyState === 'open') {
        try {
          peer.dc.send(encoded);
        } catch {
          anyRelayNeeded = true;
        }
      } else {
        anyRelayNeeded = true;
      }
    }

    // 2. Always keep server updated (throttled when all peers have active P2P)
    const now = performance.now();
    const minInterval = anyRelayNeeded ? 50 : 250;
    if (now - this.lastWsMoveSent >= minInterval) {
      this.lastWsMoveSent = now;
      this.sendWs({ type: 'move', x, y, vx, vy, facing, isMoving });
    }
  }

  sendEmote(emote: EmoteId): void {
    if (!this.selfId) return;
    this.sendWs({ type: 'emote', emote });
    const pkt: P2PMessage = { type: 'emote', id: this.selfId, emote };
    const encoded = JSON.stringify(pkt);
    for (const peer of this.peers.values()) {
      if (peer.connected && peer.dc && peer.dc.readyState === 'open') {
        try {
          peer.dc.send(encoded);
        } catch {
          // Relay via WS already sent
        }
      }
    }
  }

  sendChat(text: string): void {
    this.sendWs({ type: 'chat', text });
  }

  sendRepairComplete(stationId: string): void {
    this.sendWs({ type: 'repair_complete', stationId });
  }

  sendStartRepairRound(durationSec?: number, count?: number): void {
    this.sendWs({ type: 'repair_start_round', durationSec, count });
  }

  sendMissionComplete(missionId: string): void {
    this.sendWs({ type: 'mission_complete', missionId });
  }

  sendTriggerAsteroid(): void {
    this.sendWs({ type: 'trigger_asteroid' });
  }

  sendSprayAntivirus(targetKind: 'nest' | 'zombie', targetId: string): void {
    this.sendWs({ type: 'spray_antivirus', targetKind, targetId });
  }

  updateProfile(name: string, colorId: string): void {
    this.sendWs({ type: 'update_profile', name, colorId });
  }

  getPeerMode(peerId: string): 'p2p' | 'relay' {
    return this.peers.get(peerId)?.connected ? 'p2p' : 'relay';
  }

  private handleServerMessage(msg: ServerToClientMessage): void {
    switch (msg.type) {
      case 'error':
        this.cb.onError?.(msg.message);
        break;

      case 'room_joined': {
        this.roomCode = msg.roomCode;
        this.selfId = msg.selfId;
        this.closeAllPeers();
        this.cb.onRoomJoined?.({
          roomCode: msg.roomCode,
          selfId: msg.selfId,
          players: msg.players,
          chat: msg.chat,
          repairs: msg.repairs,
          hazards: msg.hazards,
          isHost: msg.isHost,
        });
        // Initiate WebRTC P2P connections to existing peers (polite deterministic tie-break)
        for (const p of msg.players) {
          if (p.id !== msg.selfId) {
            this.initiatePeerConnection(p.id, msg.selfId > p.id);
          }
        }
        break;
      }

      case 'player_joined':
        this.cb.onPlayerJoined?.(msg.player);
        if (this.selfId && msg.player.id !== this.selfId) {
          this.initiatePeerConnection(msg.player.id, this.selfId > msg.player.id);
        }
        break;

      case 'player_left':
        this.closePeer(msg.playerId);
        this.cb.onPlayerLeft?.(msg.playerId);
        break;

      case 'player_moved': {
        // Prefer direct P2P packet if connected; still apply server packet for reconciliation
        const viaP2P = Boolean(this.peers.get(msg.playerId)?.connected);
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

      case 'player_updated':
        this.cb.onPlayerUpdated?.({
          playerId: msg.playerId,
          name: msg.name,
          colorId: msg.colorId,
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

      case 'player_vitals':
        this.cb.onPlayerVitals?.({
          playerId: msg.playerId,
          vitals: msg.vitals,
          respawned: msg.respawned,
        });
        break;

      case 'rtc_signal':
        this.handleRtcSignal(msg.fromId, msg.signal).catch(() => {});
        break;
    }
  }

  private initiatePeerConnection(peerId: string, createOffer: boolean): PeerLink | null {
    if (typeof RTCPeerConnection === 'undefined') return null;
    const existing = this.peers.get(peerId);
    if (existing) return existing;

    const pc = new RTCPeerConnection(RTC_CONFIG);
    const link: PeerLink = { pc, dc: null, connected: false };
    this.peers.set(peerId, link);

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
    let link = this.peers.get(fromId);
    if (!link) {
      link = this.initiatePeerConnection(fromId, false) ?? undefined;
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

  private closePeer(peerId: string): void {
    const link = this.peers.get(peerId);
    if (!link) return;
    try {
      link.dc?.close();
      link.pc.close();
    } catch {
      // Ignore close error
    }
    this.peers.delete(peerId);
  }

  private closeAllPeers(): void {
    for (const id of Array.from(this.peers.keys())) {
      this.closePeer(id);
    }
  }

  destroy(): void {
    this.shouldStayConnected = false;
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.closeAllPeers();
    try {
      this.ws?.close();
    } catch {
      // Ignore
    }
    this.ws = null;
  }
}
