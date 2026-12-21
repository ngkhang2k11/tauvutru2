import { useCallback, useEffect, useRef, useState } from 'react';
import { DefeatModal } from './components/DefeatModal';
import { GameHud } from './components/GameHud';
import { MissionModal } from './components/MissionModal';
import { MobileControls } from './components/MobileControls';
import { RepairMinigameModal } from './components/RepairMinigameModal';
import { ShipMapModal } from './components/ShipMapModal';
import { TitleScreen } from './components/TitleScreen';
import { ShipGameEngine, type HudSnapshot } from './game/engine';
import { ShipNetworkClient } from './game/network';
import { sound } from './game/sound';
import { getMissionById } from './shared/missions';
import { normalizeRoomCode } from './shared/physics';
import { ROUND_CLEAR_BONUS_SEC, formatCountdown, resolveRoundStatus } from './shared/repairs';
import { getRoomById } from './shared/shipLayout';
import { createInitialVitals } from './shared/shipHazards';
import type {
  ChatMessage,
  EmoteId,
  GamePhase,
  PlayerVitals,
  RepairRoundState,
  RoomId,
  ShipHazardState,
} from './shared/types';

function readInitialUrlParams() {
  const params = new URLSearchParams(window.location.search);
  return {
    autostart: params.get('autostart') === '1',
    roomCode: normalizeRoomCode(params.get('room') ?? ''),
  };
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<ShipGameEngine | null>(null);
  const netRef = useRef<ShipNetworkClient | null>(null);

  const [urlParams] = useState(readInitialUrlParams);
  const [phase, setPhase] = useState<GamePhase>('title');
  const [roomCode, setRoomCode] = useState('');
  const [selfId, setSelfId] = useState('local');
  const [connecting, setConnecting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [mapOpen, setMapOpen] = useState(false);
  const [muted, setMuted] = useState(false);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [repairRound, setRepairRound] = useState<RepairRoundState | null>(null);
  const [hazards, setHazards] = useState<ShipHazardState | null>(null);
  const [activeRepairStationId, setActiveRepairStationId] = useState<string | null>(null);
  const [activeMissionId, setActiveMissionId] = useState<string | null>(null);
  const [repairToast, setRepairToast] = useState<string | null>(null);
  const [toastTone, setToastTone] = useState<'emerald' | 'cyan' | 'rose' | 'sky'>('emerald');
  const [selfVitals, setSelfVitals] = useState<PlayerVitals>(() => createInitialVitals());
  const [nowMs, setNowMs] = useState(() => Date.now());
  const toastTimerRef = useRef<number | null>(null);
  const lastRoundStatusRef = useRef<string | null>(null);

  const [hud, setHud] = useState<HudSnapshot>({
    phase: 'title',
    currentRoomId: null,
    currentLocationName: 'Hành lang Trung tâm',
    currentRoomRole: 'Tàu viễn chinh K-8 · Đang di chuyển',
    players: [],
    zoom: 0.9,
    targetRoomId: null,
    nearestRepairStationId: null,
    nearestMissionId: null,
    nearestSprayTarget: null,
  });

  const showRepairToast = useCallback((text: string, tone: 'emerald' | 'cyan' | 'rose' | 'sky' = 'emerald') => {
    setToastTone(tone);
    setRepairToast(text);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setRepairToast(null);
      toastTimerRef.current = null;
    }, 3200);
  }, []);

  // Sync game phase to body dataset for accessibility & automated verification
  useEffect(() => {
    document.body.dataset.state = phase;
  }, [phase]);

  // Mount isolated Canvas2D simulation engine & hybrid P2P/WS network client once
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const net = new ShipNetworkClient({
      onError: (msg) => {
        setConnecting(false);
        setErrorMessage(msg);
      },
      onHostClosed: (msg) => {
        setConnecting(false);
        setErrorMessage(msg);
        engineRef.current?.setTargetRoom(null);
        engineRef.current?.setRepairRound(null);
        engineRef.current?.setHazards(null);
        engineRef.current?.setPhase('title');
        setPhase('title');
        setMapOpen(false);
        setActiveRepairStationId(null);
        setActiveMissionId(null);
        setRepairRound(null);
        setHazards(null);
        setRoomCode('');
        setChatMessages([]);
      },
      onRoomJoined: ({ roomCode: joinedCode, selfId: myId, players, chat, repairs, hazards: nextHazards }) => {
        setConnecting(false);
        setErrorMessage(null);
        setRoomCode(joinedCode);
        setSelfId(myId);
        setChatMessages(chat);
        setRepairRound(repairs);
        setHazards(nextHazards);
        const me = players.find((p) => p.id === myId);
        setSelfVitals(me?.vitals ?? createInitialVitals());
        lastRoundStatusRef.current = repairs.status;
        setActiveRepairStationId(null);
        setActiveMissionId(null);
        engineRef.current?.setPlayersFromRoom(myId, players);
        engineRef.current?.setRepairRound(repairs);
        engineRef.current?.setHazards(nextHazards);
        engineRef.current?.setPhase('playing');
        setPhase('playing');
        // Blur any focused button so keyboard WASD immediately steers the character
        (document.activeElement as HTMLElement | null)?.blur?.();
        canvas.focus?.();
      },
      onPlayerJoined: (player) => {
        engineRef.current?.upsertRemotePlayer(player);
      },
      onPlayerLeft: (id) => {
        engineRef.current?.removeRemotePlayer(id);
      },
      onPlayerMoved: ({ playerId, x, y, facing, isMoving, viaP2P }) => {
        engineRef.current?.applyRemoteMove(playerId, x, y, facing, isMoving, viaP2P);
      },
      onPeerLinkChanged: (peerId, mode) => {
        engineRef.current?.applyPeerLinkMode(peerId, mode);
      },
      onPlayerUpdated: ({ playerId, name, colorId }) => {
        engineRef.current?.applyProfileUpdate(playerId, name, colorId);
      },
      onPlayerEmote: ({ playerId, emote, emoteUntil }) => {
        engineRef.current?.applyEmote(playerId, emote, emoteUntil);
      },
      onChatMessage: (message) => {
        setChatMessages((prev) => {
          if (prev.some((m) => m.id === message.id)) return prev;
          return [...prev.slice(-39), message];
        });
        sound.playChat();
      },
      onRepairState: (repairs, lastFixed) => {
        const prevStatus = lastRoundStatusRef.current;
        lastRoundStatusRef.current = repairs.status;
        setRepairRound(repairs);
        engineRef.current?.setRepairRound(repairs);

        if (lastFixed) {
          const fixedTask = repairs.tasks.find((t) => t.stationId === lastFixed.stationId);
          const roomName = getRoomById(fixedTask?.roomId)?.shortName ?? 'trạm';
          showRepairToast(`${lastFixed.playerName} đã sửa xong ${roomName}!`);
        }

        if (prevStatus === 'active' && repairs.status === 'completed') {
          sound.playRoundComplete();
        } else if (prevStatus === 'active' && repairs.status === 'failed') {
          sound.playRoundFailed();
        } else if (prevStatus === 'completed' && repairs.status === 'active') {
          showRepairToast(
            `Đợt lỗi mới (#${repairs.roundNumber}) · Thời gian ${formatCountdown(repairs.durationSec * 1000)} (+${ROUND_CLEAR_BONUS_SEC}s thưởng)!`,
            'cyan'
          );
        }
      },
      onHazardState: (nextHazards, event) => {
        setHazards(nextHazards);
        engineRef.current?.setHazards(nextHazards);
        if (event) {
          if (event.kind === 'shield_block') {
            sound.playShieldBlock();
            engineRef.current?.triggerShieldFlash();
            showRepairToast(event.message, 'cyan');
          } else if (event.kind === 'asteroid_impact') {
            sound.playHullImpact();
            engineRef.current?.triggerImpactShake();
            showRepairToast(event.message, 'rose');
          } else if (event.kind === 'outbreak_started') {
            sound.playOutbreakAlert();
            engineRef.current?.triggerImpactShake();
            showRepairToast(event.message, 'rose');
          } else if (event.kind === 'zombie_hit') {
            sound.playZombieHit();
            engineRef.current?.triggerImpactShake();
            showRepairToast(event.message, 'rose');
          } else if (event.kind === 'player_respawn') {
            sound.playRoundFailed();
            showRepairToast(event.message, 'rose');
          } else if (event.kind === 'nest_destroyed' || event.kind === 'outbreak_cleared') {
            sound.playRoundComplete();
            showRepairToast(event.message, 'emerald');
          } else if (event.kind === 'shield_recharged') {
            sound.playShieldCharge();
            engineRef.current?.triggerShieldFlash();
            showRepairToast(event.message, 'sky');
          } else {
            showRepairToast(event.message, 'emerald');
          }
        }
      },
      onPlayerVitals: ({ vitals, respawned }) => {
        setSelfVitals(vitals);
        if (respawned) {
          engineRef.current?.applyRespawn(respawned.x, respawned.y);
          if (respawned.toSpawn) {
            showRepairToast('Bắt đầu ván mới! Toàn tàu đã sẵn sàng.', 'emerald');
          } else {
            showRepairToast('Bạn đã được đưa về Phòng khám để hồi sức!', 'sky');
          }
        }
      },
    });
    netRef.current = net;

    const engine = new ShipGameEngine(canvas, {
      onHudUpdate: (snap) => setHud(snap),
      onLocalMove: (x, y, vx, vy, facing, isMoving) => {
        net.sendMove(x, y, vx, vy, facing, isMoving);
      },
      onRepairStationTap: (stationId) => {
        sound.playRepairOpen();
        setActiveRepairStationId(stationId);
      },
      onMissionStationTap: (missionId) => {
        sound.playRepairOpen();
        setActiveMissionId(missionId);
      },
      onSprayTargetTap: (kind, id) => {
        sound.unlock();
        sound.playSpray();
        net.sendSprayAntivirus(kind, id);
      },
    });
    engineRef.current = engine;
    engine.start();

    // Auto-start straight into a live room if ?autostart=1
    if (urlParams.autostart) {
      setConnecting(true);
      const savedName = localStorage.getItem('k8_name') || 'Phi hành gia';
      const savedColor = localStorage.getItem('k8_color') || 'sky';
      if (urlParams.roomCode) {
        net.joinRoom(urlParams.roomCode, savedName, savedColor);
      } else {
        net.createRoom(savedName, savedColor);
      }
    }

    return () => {
      engine.destroy();
      net.destroy();
      engineRef.current = null;
      netRef.current = null;
    };
  }, [urlParams.autostart, urlParams.roomCode]);

  const isDefeated = repairRound?.status === 'failed';

  // Lock walking input while map, repair, mission, or defeat modal is open
  useEffect(() => {
    engineRef.current?.setInteractionLocked(
      Boolean(activeRepairStationId) || Boolean(activeMissionId) || mapOpen || isDefeated
    );
  }, [activeRepairStationId, activeMissionId, mapOpen, isDefeated]);

  // Close open overlays when repair time expires (defeat)
  useEffect(() => {
    if (isDefeated) {
      setActiveRepairStationId(null);
      setActiveMissionId(null);
      setMapOpen(false);
    }
  }, [isDefeated]);

  // Smooth 1Hz clock for repair countdown & incoming asteroid countdown
  useEffect(() => {
    if (phase !== 'playing' || (!repairRound && !hazards)) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => {
      const now = Date.now();
      setNowMs(now);
      setRepairRound((prev) => {
        if (!prev || prev.status !== 'active') return prev;
        const checked = resolveRoundStatus(prev, now);
        if (checked.status !== prev.status) {
          const prevStatus = lastRoundStatusRef.current;
          lastRoundStatusRef.current = checked.status;
          engineRef.current?.setRepairRound(checked);
          if (prevStatus === 'active' && checked.status === 'failed') {
            sound.playRoundFailed();
          }
          return checked;
        }
        return prev;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [phase, repairRound?.roundNumber, repairRound?.status, Boolean(hazards)]);

  // Global keyboard shortcuts (M = full ship map, E = open repair, F = open mission, Esc = close modal, Enter/Space on title = start)
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      const tag = (ev.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      if (phase === 'title' && (ev.key === 'Enter' || ev.key === ' ')) {
        const startBtn = document.querySelector<HTMLButtonElement>('[data-start="true"]');
        if (startBtn && !startBtn.disabled) {
          ev.preventDefault();
          startBtn.click();
        }
        return;
      }

      if (phase === 'playing') {
        if (isDefeated) return;
        if (ev.key.toLowerCase() === 'm' && !activeRepairStationId && !activeMissionId) {
          ev.preventDefault();
          setMapOpen((open) => !open);
        } else if (ev.key.toLowerCase() === 'e' && !activeRepairStationId && !activeMissionId && !mapOpen) {
          if (hud.nearestRepairStationId) {
            ev.preventDefault();
            sound.playRepairOpen();
            setActiveRepairStationId(hud.nearestRepairStationId);
          }
        } else if (ev.key.toLowerCase() === 'f' && !activeRepairStationId && !activeMissionId && !mapOpen) {
          if (hud.nearestMissionId) {
            ev.preventDefault();
            sound.playRepairOpen();
            setActiveMissionId(hud.nearestMissionId);
          }
        } else if (ev.key.toLowerCase() === 'g' && !activeRepairStationId && !activeMissionId && !mapOpen) {
          if (hud.nearestSprayTarget) {
            ev.preventDefault();
            sound.unlock();
            sound.playSpray();
            engineRef.current?.triggerSprayFx(hud.nearestSprayTarget.x, hud.nearestSprayTarget.y);
            netRef.current?.sendSprayAntivirus(hud.nearestSprayTarget.kind, hud.nearestSprayTarget.id);
          }
        } else if (ev.key === 'Escape') {
          setMapOpen(false);
          setActiveRepairStationId(null);
          setActiveMissionId(null);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, isDefeated, activeRepairStationId, activeMissionId, mapOpen, hud.nearestRepairStationId, hud.nearestMissionId, hud.nearestSprayTarget]);

  const handleCreateRoom = (name: string, colorId: string) => {
    sound.unlock();
    sound.playClick();
    localStorage.setItem('k8_name', name);
    localStorage.setItem('k8_color', colorId);
    setErrorMessage(null);
    setConnecting(true);
    netRef.current?.createRoom(name, colorId);
  };

  const handleJoinRoom = (code: string, name: string, colorId: string) => {
    sound.unlock();
    sound.playClick();
    localStorage.setItem('k8_name', name);
    localStorage.setItem('k8_color', colorId);
    setErrorMessage(null);
    setConnecting(true);
    netRef.current?.joinRoom(code, name, colorId);
  };

  const handleLeaveRoom = () => {
    sound.playClick();
    netRef.current?.leaveRoom();
    engineRef.current?.setTargetRoom(null);
    engineRef.current?.setRepairRound(null);
    engineRef.current?.setHazards(null);
    engineRef.current?.setPhase('title');
    setPhase('title');
    setMapOpen(false);
    setActiveRepairStationId(null);
    setActiveMissionId(null);
    setRepairRound(null);
    setHazards(null);
    setRoomCode('');
    setChatMessages([]);
  };

  const handleToggleMute = () => {
    setMuted(sound.toggleMute());
  };

  const handleSelectRoom = (roomId: RoomId | null) => {
    sound.playClick();
    engineRef.current?.setTargetRoom(roomId);
  };

  const handleSendEmote = (emote: EmoteId) => {
    sound.unlock();
    netRef.current?.sendEmote(emote);
    engineRef.current?.applyEmote(selfId, emote, Date.now() + 2600);
  };

  const handleSendChat = (text: string) => {
    netRef.current?.sendChat(text);
  };

  const handleOpenRepair = useCallback((stationId: string) => {
    sound.unlock();
    sound.playRepairOpen();
    setActiveRepairStationId(stationId);
  }, []);

  const handleCloseRepair = useCallback(() => {
    setActiveRepairStationId(null);
    canvasRef.current?.focus?.();
  }, []);

  const handleRepairComplete = useCallback((stationId: string) => {
    netRef.current?.sendRepairComplete(stationId);
  }, []);

  const handleStartNewRound = useCallback(() => {
    sound.playClick();
    netRef.current?.sendStartRepairRound();
  }, []);

  const handleOpenMission = useCallback((missionId: string) => {
    sound.unlock();
    sound.playRepairOpen();
    setActiveMissionId(missionId);
  }, []);

  const handleCloseMission = useCallback(() => {
    setActiveMissionId(null);
    canvasRef.current?.focus?.();
  }, []);

  const handleMissionComplete = useCallback((missionId: string) => {
    netRef.current?.sendMissionComplete(missionId);
  }, []);

  const handleSprayAntivirus = useCallback((kind: 'nest' | 'zombie', id: string) => {
    sound.unlock();
    sound.playSpray();
    if (hud.nearestSprayTarget && hud.nearestSprayTarget.id === id) {
      engineRef.current?.triggerSprayFx(hud.nearestSprayTarget.x, hud.nearestSprayTarget.y);
    }
    netRef.current?.sendSprayAntivirus(kind, id);
  }, [hud.nearestSprayTarget]);

  const activeRepairTask =
    activeRepairStationId && repairRound
      ? repairRound.tasks.find((t) => t.stationId === activeRepairStationId && !t.fixed) ?? null
      : null;

  const nearestRepairTask =
    hud.nearestRepairStationId && repairRound
      ? repairRound.tasks.find((t) => t.stationId === hud.nearestRepairStationId && !t.fixed) ?? null
      : null;

  const activeMission = activeMissionId ? getMissionById(activeMissionId) ?? null : null;
  const nearestMission = hud.nearestMissionId ? getMissionById(hud.nearestMissionId) ?? null : null;

  const savedName = typeof window !== 'undefined' ? localStorage.getItem('k8_name') || '' : '';
  const savedColor = typeof window !== 'undefined' ? localStorage.getItem('k8_color') || 'sky' : 'sky';

  return (
    <main className="relative h-full w-full overflow-hidden bg-[#060a12]">
      {/* Isolated Full-Viewport Game Canvas */}
      <canvas
        ref={canvasRef}
        data-testid="game-canvas"
        tabIndex={0}
        className="block h-full w-full touch-none outline-none"
      />

      {phase === 'title' && (
        <TitleScreen
          initialName={savedName}
          initialColorId={savedColor}
          initialRoomCode={urlParams.roomCode}
          errorMessage={errorMessage}
          connecting={connecting}
          onCreateRoom={handleCreateRoom}
          onJoinRoom={handleJoinRoom}
        />
      )}

      {phase === 'playing' && (
        <>
          <GameHud
            roomCode={roomCode}
            currentLocationName={hud.currentLocationName}
            currentRoomRole={hud.currentRoomRole}
            players={hud.players}
            selfId={selfId}
            chatMessages={chatMessages}
            targetRoomId={hud.targetRoomId}
            repairRound={repairRound}
            hazards={hazards}
            nowMs={nowMs}
            nearestRepairTask={nearestRepairTask}
            nearestMission={nearestMission}
            nearestSprayTarget={hud.nearestSprayTarget}
            selfVitals={selfVitals}
            repairToast={repairToast}
            toastTone={toastTone}
            muted={muted}
            onToggleMute={handleToggleMute}
            onOpenMap={() => setMapOpen(true)}
            onZoomIn={() => engineRef.current?.adjustZoom(0.15)}
            onZoomOut={() => engineRef.current?.adjustZoom(-0.15)}
            onSendEmote={handleSendEmote}
            onSendChat={handleSendChat}
            onLeaveRoom={handleLeaveRoom}
            onOpenRepair={handleOpenRepair}
            onOpenMission={handleOpenMission}
            onSprayAntivirus={handleSprayAntivirus}
            onNavigateToRoom={(rid) => handleSelectRoom(rid)}
          />

          <MobileControls onMove={(x, y) => engineRef.current?.setJoystick(x, y)} />

          <ShipMapModal
            open={mapOpen}
            onClose={() => setMapOpen(false)}
            players={hud.players}
            selfId={selfId}
            targetRoomId={hud.targetRoomId}
            repairRound={repairRound}
            hazards={hazards}
            onSelectRoom={handleSelectRoom}
          />

          {repairRound && activeRepairTask && (
            <RepairMinigameModal
              task={activeRepairTask}
              round={repairRound}
              nowMs={nowMs}
              onClose={handleCloseRepair}
              onComplete={handleRepairComplete}
            />
          )}

          {activeMission && (
            <MissionModal
              mission={activeMission}
              shieldHitsLeft={hazards?.shieldHitsLeft ?? 0}
              maxShieldHits={(hazards?.maxShieldLayers ?? 3) * (hazards?.hitsPerLayer ?? 2)}
              onClose={handleCloseMission}
              onComplete={handleMissionComplete}
            />
          )}

          {repairRound && isDefeated && (
            <DefeatModal
              round={repairRound}
              hazards={hazards}
              onRestart={handleStartNewRound}
              onLeave={handleLeaveRoom}
            />
          )}
        </>
      )}
    </main>
  );
}
