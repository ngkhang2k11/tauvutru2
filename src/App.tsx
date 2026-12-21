import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CctvModal } from './components/CctvModal';
import { DefeatModal } from './components/DefeatModal';
import { DoorControlModal } from './components/DoorControlModal';
import { GameHud } from './components/GameHud';
import { HelmFlightModal, type HelmCombatEventPayload } from './components/HelmFlightModal';
import { InventoryModal } from './components/InventoryModal';
import { MatchEndModal } from './components/MatchEndModal';
import { MeetingModal } from './components/MeetingModal';
import { MissionModal } from './components/MissionModal';
import { MobileControls } from './components/MobileControls';
import { RepairMinigameModal } from './components/RepairMinigameModal';
import { ShipMapModal } from './components/ShipMapModal';
import { ShipUpgradesModal } from './components/ShipUpgradesModal';
import { StoryCodexModal } from './components/StoryCodexModal';
import { TitleScreen } from './components/TitleScreen';
import { VentTravelModal } from './components/VentTravelModal';
import { ShipGameEngine, type HudSnapshot } from './game/engine';
import { ShipNetworkClient } from './game/network';
import { sound } from './game/sound';
import { CREW_SPECIALTY_META } from './shared/enhancements';
import { isSleepRoom } from './shared/dayNight';
import { getMissionById } from './shared/missions';
import { normalizeRoomCode } from './shared/physics';
import { ROUND_CLEAR_BONUS_SEC, formatCountdown, resolveRoundStatus } from './shared/repairs';
import { getRoomById } from './shared/shipLayout';
import { createInitialVitals } from './shared/shipHazards';
import { getBlackBoxLogByRoom, loadUnlockedLogIds, saveUnlockedLogIds } from './shared/storyLore';
import { getVentById } from './shared/vents';
import type {
  ChatMessage,
  CrewSpecialty,
  DefenseKind,
  EmoteId,
  GameMode,
  GamePhase,
  InventoryItem,
  ItemType,
  MapPingKind,
  PlayerRole,
  PlayerVitals,
  RepairRoundState,
  RoomId,
  RoomSettings,
  ShipHazardState,
  ShipUpgrades,
  SocialState,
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
  const [inventoryOpen, setInventoryOpen] = useState(false);
  const [cctvOpen, setCctvOpen] = useState(false);
  const [upgradesOpen, setUpgradesOpen] = useState(false);
  const [storyOpen, setStoryOpen] = useState(false);
  const [unlockedLogIds, setUnlockedLogIds] = useState<string[]>(() => loadUnlockedLogIds());
  const [hasNewStoryLog, setHasNewStoryLog] = useState(false);
  const [doorPanelOpen, setDoorPanelOpen] = useState(false);
  const [ventPanelOpen, setVentPanelOpen] = useState(false);
  const [helmOpen, setHelmOpen] = useState(false);
  const [muted, setMuted] = useState(false);
  const [gameMode, setGameMode] = useState<GameMode>('classic');
  const [roomSettings, setRoomSettings] = useState<RoomSettings | null>(null);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [repairRound, setRepairRound] = useState<RepairRoundState | null>(null);
  const [hazards, setHazards] = useState<ShipHazardState | null>(null);
  const [socialState, setSocialState] = useState<SocialState | null>(null);
  const [selfRole, setSelfRole] = useState<PlayerRole>('crew');
  const [selfSpecialty, setSelfSpecialty] = useState<CrewSpecialty | null>(null);
  const [fellowImpostorIds, setFellowImpostorIds] = useState<string[]>([]);
  const [activeRepairStationId, setActiveRepairStationId] = useState<string | null>(null);
  const [activeMissionId, setActiveMissionId] = useState<string | null>(null);
  const [repairToast, setRepairToast] = useState<string | null>(null);
  const [toastTone, setToastTone] = useState<'emerald' | 'cyan' | 'rose' | 'sky'>('emerald');
  const [selfVitals, setSelfVitals] = useState<PlayerVitals>(() => createInitialVitals());
  const [nowMs, setNowMs] = useState(() => Date.now());
  const toastTimerRef = useRef<number | null>(null);
  const lastRoundStatusRef = useRef<string | null>(null);
  const selfIsDeadRef = useRef(false);
  const selfIdRef = useRef('local');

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
    nearestKillTargetId: null,
    nearestKillTargetName: null,
    nearestBodyToReport: null,
    nearestVentId: null,
    nearestVentTargets: [],
    nearestBreachId: null,
    selfIsDead: false,
  });

  useEffect(() => {
    selfIsDeadRef.current = hud.selfIsDead;
  }, [hud.selfIsDead]);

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
        showRepairToast(msg, 'rose');
      },
      onHostClosed: (msg) => {
        setConnecting(false);
        setErrorMessage(msg);
        engineRef.current?.setTargetRoom(null);
        engineRef.current?.setRepairRound(null);
        engineRef.current?.setHazards(null);
        engineRef.current?.setSocialState(null);
        engineRef.current?.setRoleInfo('crew', []);
        engineRef.current?.setPhase('title');
        setPhase('title');
        setMapOpen(false);
        setInventoryOpen(false);
        setCctvOpen(false);
        setUpgradesOpen(false);
        setDoorPanelOpen(false);
        setVentPanelOpen(false);
        setHelmOpen(false);
        setActiveRepairStationId(null);
        setActiveMissionId(null);
        setRepairRound(null);
        setHazards(null);
        setSocialState(null);
        setSelfRole('crew');
        setSelfSpecialty(null);
        setFellowImpostorIds([]);
        setGameMode('classic');
        setInventory([]);
        setRoomCode('');
        setChatMessages([]);
      },
      onRoomJoined: ({
        roomCode: joinedCode,
        selfId: myId,
        players,
        chat,
        repairs,
        hazards: nextHazards,
        social,
        role,
        specialty,
        fellowImpostorIds: fellowIds,
        gameMode: joinedMode,
        settings,
      }) => {
        const resolvedMode: GameMode = joinedMode ?? social?.gameMode ?? 'classic';
        setConnecting(false);
        setErrorMessage(null);
        setRoomCode(joinedCode);
        setSelfId(myId);
        selfIdRef.current = myId;
        setGameMode(resolvedMode);
        if (settings) setRoomSettings(settings);
        setChatMessages(chat);
        setRepairRound(repairs);
        setHazards(nextHazards);
        setSocialState(social ?? null);
        setSelfRole(role ?? 'crew');
        setSelfSpecialty(specialty ?? null);
        setFellowImpostorIds(fellowIds ?? []);
        const me = players.find((p) => p.id === myId);
        setSelfVitals(me?.vitals ?? createInitialVitals());
        setInventory(me?.inventory ?? []);
        lastRoundStatusRef.current = repairs.status;
        setActiveRepairStationId(null);
        setActiveMissionId(null);
        setInventoryOpen(false);
        setDoorPanelOpen(false);
        setVentPanelOpen(false);
        setHelmOpen(false);
        engineRef.current?.setPlayersFromRoom(myId, players);
        engineRef.current?.setPlayerInventory(myId, me?.inventory ?? []);
        engineRef.current?.setRepairRound(repairs);
        engineRef.current?.setHazards(nextHazards);
        engineRef.current?.setSocialState(social ?? null);
        engineRef.current?.setRoleInfo(role ?? 'crew', fellowIds ?? []);
        engineRef.current?.setPhase('playing');
        setPhase('playing');
        // Blur any focused button so keyboard WASD immediately steers the character
        (document.activeElement as HTMLElement | null)?.blur?.();
        canvas.focus?.();
      },
      onPlayerInventory: ({ playerId, inventory: nextInv }) => {
        engineRef.current?.setPlayerInventory(playerId, nextInv);
        setSelfId((currentSelfId) => {
          if (playerId === currentSelfId) {
            setInventory(nextInv);
          }
          return currentSelfId;
        });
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

        // Skip routine player/AI repair-complete toasts so action buttons stay unobstructed.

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
          } else if (event.kind === 'asteroid_impact') {
            sound.playHullImpact();
            engineRef.current?.triggerImpactShake();
            showRepairToast(event.message, 'rose');
          } else if (
            event.kind === 'outbreak_started' ||
            event.kind === 'zombie_prep_over' ||
            event.kind === 'nest_spread' ||
            event.kind === 'nest_leveled_up' ||
            event.kind === 'power_outage'
          ) {
            sound.playOutbreakAlert();
            engineRef.current?.triggerImpactShake();
            showRepairToast(event.message, 'rose');
          } else if (event.kind === 'zombie_hit' || event.kind === 'item_broken') {
            sound.playZombieHit();
            if (event.kind === 'zombie_hit') {
              engineRef.current?.triggerImpactShake();
            }
            showRepairToast(event.message, 'rose');
          } else if (event.kind === 'player_respawn') {
            sound.playRoundFailed();
            showRepairToast(event.message, 'rose');
          } else if (event.kind === 'nest_destroyed' || event.kind === 'outbreak_cleared') {
            sound.playRoundComplete();
            showRepairToast(event.message, 'emerald');
          } else if (event.kind === 'power_restored') {
            sound.playShieldCharge();
            showRepairToast(event.message, 'emerald');
          } else if (event.kind === 'door_bashed') {
            sound.playDoorBash();
            engineRef.current?.triggerImpactShake();
            showRepairToast(event.message, 'rose');
          } else if (event.kind === 'fog_activated') {
            sound.playFogHiss();
          } else if (event.kind === 'ping_sent') {
            sound.playPing();
            showRepairToast(event.message, 'sky');
          } else if (event.kind === 'shield_recharged') {
            sound.playShieldCharge();
            engineRef.current?.triggerShieldFlash();
          } else if (event.kind === 'hull_breach') {
            sound.playHullImpact();
            engineRef.current?.triggerImpactShake();
            showRepairToast(event.message, 'rose');
          } else if (event.kind === 'helm_hit') {
            sound.playHullImpact();
            engineRef.current?.triggerImpactShake();
          } else if (event.kind === 'breach_welded') {
            sound.playShieldCharge();
          } else if (event.kind === 'map_scanned') {
            sound.playClick();
          }
          // Intentionally omit toasts for routine player/AI actions (shooting asteroids, missions, crafting, upgrades, defenses, welding, scanning, etc.)
        }
      },
      onSocialState: (nextSocial) => {
        setSocialState(nextSocial);
        if (nextSocial.gameMode) {
          setGameMode(nextSocial.gameMode);
        }
        engineRef.current?.setSocialState(nextSocial);
      },
      onRoleAssigned: ({ role, specialty, fellowImpostorIds: fellowIds }) => {
        setSelfRole(role);
        setSelfSpecialty(specialty ?? null);
        setFellowImpostorIds(fellowIds);
        engineRef.current?.setRoleInfo(role, fellowIds);
        if (role === 'impostor') {
          showRepairToast('Vai trò bí mật: BẠN LÀ KẺ SÁT NHÂN! [Q] Giết · [C] Cửa · [V] Cống · [X] Lỗi khẩn.', 'rose');
        } else if (specialty) {
          const meta = CREW_SPECIALTY_META[specialty];
          showRepairToast(`Vai trò: PHI HÀNH ĐOÀN · ${meta.name} (${meta.desc})`, 'emerald');
        } else {
          showRepairToast('Vai trò bí mật: PHI HÀNH ĐOÀN. Hoàn thành nhiệm vụ & bảo vệ tàu!', 'emerald');
        }
      },
      onPlayerVitals: ({ playerId, vitals, respawned }) => {
        engineRef.current?.updatePlayerVitals(playerId, vitals);
        if (playerId !== selfIdRef.current) return;
        setSelfVitals(vitals);
        if (respawned) {
          engineRef.current?.applyRespawn(respawned.x, respawned.y);
          if (respawned.afterMeeting) {
            showRepairToast('Kết thúc bỏ phiếu! Tiếp tục nhiệm vụ.', 'sky');
          } else if (respawned.toSpawn) {
            showRepairToast('Bắt đầu ván mới! Toàn tàu đã sẵn sàng.', 'emerald');
          } else {
            showRepairToast('Bạn đã được đưa về Phòng khám để hồi sức!', 'sky');
          }
        }
      },
      onVentTeleported: ({ x, y }) => {
        sound.playVent();
        engineRef.current?.applyVentTeleport(x, y);
        setVentPanelOpen(false);
      },
    });
    netRef.current = net;

    const engine = new ShipGameEngine(canvas, {
      onHudUpdate: (snap) => setHud(snap),
      onLocalMove: (x, y, vx, vy, facing, isMoving) => {
        net.sendMove(x, y, vx, vy, facing, isMoving);
      },
      onRepairStationTap: (stationId) => {
        if (selfIsDeadRef.current) return;
        sound.playRepairOpen();
        setActiveRepairStationId(stationId);
      },
      onMissionStationTap: (missionId) => {
        if (selfIsDeadRef.current) return;
        sound.playRepairOpen();
        setActiveMissionId(missionId);
      },
      onSprayTargetTap: (kind, id) => {
        if (selfIsDeadRef.current) return;
        sound.unlock();
        sound.playSpray();
        net.sendSprayAntivirus(kind, id);
      },
      onVentTap: () => {
        if (selfIsDeadRef.current) return;
        sound.unlock();
        sound.playClick();
        setVentPanelOpen(true);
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

  const meetingActive = Boolean(socialState?.meeting?.active);
  const matchEnd = socialState?.matchEnd ?? null;
  const isDefeated = repairRound?.status === 'failed' && !matchEnd;

  // Lock walking input while map, inventory, door panel, vent panel, helm flight, repair, mission, meeting, defeat, or match-end modal is open
  useEffect(() => {
    engineRef.current?.setInteractionLocked(
      Boolean(activeRepairStationId) ||
        Boolean(activeMissionId) ||
        mapOpen ||
        inventoryOpen ||
        cctvOpen ||
        upgradesOpen ||
        storyOpen ||
        doorPanelOpen ||
        ventPanelOpen ||
        helmOpen ||
        meetingActive ||
        Boolean(matchEnd) ||
        isDefeated
    );
  }, [activeRepairStationId, activeMissionId, mapOpen, inventoryOpen, cctvOpen, upgradesOpen, storyOpen, doorPanelOpen, ventPanelOpen, helmOpen, meetingActive, matchEnd, isDefeated]);

  // Close open overlays when meeting starts, match ends, or repair time expires
  useEffect(() => {
    if (isDefeated || meetingActive || matchEnd) {
      setActiveRepairStationId(null);
      setActiveMissionId(null);
      setMapOpen(false);
      setInventoryOpen(false);
      setCctvOpen(false);
      setUpgradesOpen(false);
      setDoorPanelOpen(false);
      setVentPanelOpen(false);
      setHelmOpen(false);
    }
  }, [isDefeated, meetingActive, matchEnd]);

  // Prevent soft-lock when AI or another player finishes repairing the station the player currently has open
  useEffect(() => {
    if (!activeRepairStationId) return;
    const stillBroken =
      repairRound?.status === 'active' &&
      repairRound.tasks.some((t) => t.stationId === activeRepairStationId && !t.fixed);
    if (!stillBroken) {
      setActiveRepairStationId(null);
      showRepairToast('Trạm này đã được sửa xong!', 'cyan');
    }
  }, [activeRepairStationId, repairRound, showRepairToast]);

  // Prevent soft-lock if player dies while a repair/mission/helm modal is open
  useEffect(() => {
    if (hud.selfIsDead) {
      setActiveRepairStationId(null);
      setActiveMissionId(null);
      setHelmOpen(false);
    }
  }, [hud.selfIsDead]);

  // Smooth 1Hz clock for repair countdown, asteroid countdown, and social-deduction cooldowns
  useEffect(() => {
    if (phase !== 'playing' || (!repairRound && !hazards && !socialState)) return;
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
  }, [phase, repairRound?.roundNumber, repairRound?.status, Boolean(hazards), Boolean(socialState)]);

  const handleOpenMap = useCallback(() => {
    if (mapOpen) {
      setMapOpen(false);
      return;
    }
    if (hud.currentRoomId !== 'map_room') {
      showRepairToast('Hãy tới Phòng bản đồ toàn tàu để xem bản đồ & vị trí lỗi!', 'sky');
      return;
    }
    sound.unlock();
    sound.playClick();
    netRef.current?.sendScanMap();
    setMapOpen(true);
  }, [mapOpen, hud.currentRoomId, showRepairToast]);

  const handleWeldBreach = useCallback((breachId: string) => {
    sound.unlock();
    sound.playClick();
    netRef.current?.sendWeldBreach(breachId);
  }, []);

  const handleOpenHelmFlight = useCallback(() => {
    if (hud.currentRoomId !== 'helm' || hud.selfIsDead) return;
    sound.unlock();
    sound.playClick();
    setHelmOpen(true);
  }, [hud.currentRoomId, hud.selfIsDead]);

  const handleHelmCombatEvent = useCallback((ev: HelmCombatEventPayload) => {
    netRef.current?.sendHelmCombatEvent(ev.kind, ev.loot, ev.score);
  }, []);

  const handleToggleSleep = useCallback(() => {
    if (!isSleepRoom(hud.currentRoomId) && !selfVitals.isSleeping) return;
    sound.unlock();
    sound.playClick();
    netRef.current?.sendToggleSleep();
  }, [hud.currentRoomId, selfVitals.isSleeping]);

  // Global keyboard shortcuts (M = map, E = repair, F = mission, G = spray, H = weld, P = helm flight, R = report, Q/C/X = impostor, Esc = close)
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
        if (isDefeated || meetingActive || matchEnd) return;
        const key = ev.key.toLowerCase();
        const noOverlay =
          !activeRepairStationId &&
          !activeMissionId &&
          !mapOpen &&
          !inventoryOpen &&
          !cctvOpen &&
          !upgradesOpen &&
          !storyOpen &&
          !doorPanelOpen &&
          !ventPanelOpen &&
          !helmOpen;

        if (key === 'm' && !activeRepairStationId && !activeMissionId && !inventoryOpen && !cctvOpen && !upgradesOpen && !storyOpen && !doorPanelOpen && !ventPanelOpen && !helmOpen) {
          ev.preventDefault();
          handleOpenMap();
        } else if (key === 'p' && !activeRepairStationId && !activeMissionId && !mapOpen && !inventoryOpen && !cctvOpen && !upgradesOpen && !storyOpen && !doorPanelOpen && !ventPanelOpen) {
          if (helmOpen) {
            ev.preventDefault();
            setHelmOpen(false);
          } else if (hud.currentRoomId === 'helm' && !hud.selfIsDead) {
            ev.preventDefault();
            handleOpenHelmFlight();
          }
        } else if (key === 'i' && !activeRepairStationId && !activeMissionId && !mapOpen && !cctvOpen && !upgradesOpen && !storyOpen && !doorPanelOpen && !ventPanelOpen && !helmOpen) {
          ev.preventDefault();
          sound.playClick();
          setInventoryOpen((open) => !open);
        } else if (key === 'u' && !activeRepairStationId && !activeMissionId && !mapOpen && !inventoryOpen && !cctvOpen && !storyOpen && !doorPanelOpen && !ventPanelOpen && !helmOpen) {
          ev.preventDefault();
          sound.playClick();
          setUpgradesOpen((open) => !open);
        } else if (key === 'b' && !activeRepairStationId && !activeMissionId && !mapOpen && !inventoryOpen && !upgradesOpen && !storyOpen && !doorPanelOpen && !ventPanelOpen && !helmOpen) {
          ev.preventDefault();
          sound.playClick();
          setCctvOpen((open) => !open);
        } else if (key === 'l' && !activeRepairStationId && !activeMissionId && !mapOpen && !inventoryOpen && !cctvOpen && !upgradesOpen && !doorPanelOpen && !ventPanelOpen && !helmOpen) {
          ev.preventDefault();
          sound.playClick();
          setHasNewStoryLog(false);
          setStoryOpen((open) => !open);
        } else if (key === 'h' && noOverlay && !hud.selfIsDead) {
          if (hud.nearestBreachId) {
            ev.preventDefault();
            handleWeldBreach(hud.nearestBreachId);
          }
        } else if (key === 'z' && noOverlay && !hud.selfIsDead) {
          if (isSleepRoom(hud.currentRoomId) || selfVitals.isSleeping) {
            ev.preventDefault();
            handleToggleSleep();
          }
        } else if (key === 'e' && noOverlay && !hud.selfIsDead) {
          if (hud.nearestRepairStationId) {
            ev.preventDefault();
            sound.playRepairOpen();
            setActiveRepairStationId(hud.nearestRepairStationId);
          }
        } else if (key === 'f' && noOverlay && !hud.selfIsDead) {
          if (hud.nearestMissionId) {
            ev.preventDefault();
            sound.playRepairOpen();
            setActiveMissionId(hud.nearestMissionId);
          }
        } else if (key === 'g' && noOverlay && !hud.selfIsDead) {
          if (hud.nearestSprayTarget) {
            ev.preventDefault();
            sound.unlock();
            sound.playSpray();
            engineRef.current?.triggerSprayFx(hud.nearestSprayTarget.x, hud.nearestSprayTarget.y);
            netRef.current?.sendSprayAntivirus(hud.nearestSprayTarget.kind, hud.nearestSprayTarget.id);
          }
        } else if (key === 'r' && noOverlay && !hud.selfIsDead && gameMode === 'classic') {
          if (hud.nearestBodyToReport) {
            ev.preventDefault();
            sound.playOutbreakAlert();
            netRef.current?.sendReportBody(hud.nearestBodyToReport.id);
          }
        } else if (key === 'q' && noOverlay && !hud.selfIsDead && selfRole === 'impostor') {
          if (hud.nearestKillTargetId) {
            const readyAt = socialState?.killCooldowns[selfId] ?? 0;
            if (Date.now() >= readyAt) {
              ev.preventDefault();
              sound.playHullImpact();
              netRef.current?.sendKill(hud.nearestKillTargetId);
            }
          }
        } else if (key === 'c' && !activeRepairStationId && !activeMissionId && !mapOpen && !ventPanelOpen && !helmOpen && !hud.selfIsDead && selfRole === 'impostor') {
          ev.preventDefault();
          setDoorPanelOpen((open) => !open);
        } else if (key === 'v' && !activeRepairStationId && !activeMissionId && !mapOpen && !doorPanelOpen && !helmOpen && !hud.selfIsDead && selfRole === 'impostor') {
          if (hud.nearestVentId || ventPanelOpen) {
            ev.preventDefault();
            sound.playClick();
            setVentPanelOpen((open) => !open);
          }
        } else if (key === 'x' && noOverlay && !hud.selfIsDead && selfRole === 'impostor') {
          if (!socialState?.emergency?.active && Date.now() >= (socialState?.emergencyCooldownUntil ?? 0)) {
            ev.preventDefault();
            sound.playOutbreakAlert();
            netRef.current?.sendTriggerEmergency();
          }
        } else if (ev.key === 'Escape') {
          setMapOpen(false);
          setInventoryOpen(false);
          setCctvOpen(false);
          setUpgradesOpen(false);
          setStoryOpen(false);
          setDoorPanelOpen(false);
          setVentPanelOpen(false);
          setHelmOpen(false);
          setActiveRepairStationId(null);
          setActiveMissionId(null);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    phase,
    isDefeated,
    meetingActive,
    matchEnd,
    activeRepairStationId,
    activeMissionId,
    mapOpen,
    inventoryOpen,
    cctvOpen,
    upgradesOpen,
    storyOpen,
    doorPanelOpen,
    ventPanelOpen,
    helmOpen,
    selfRole,
    selfId,
    gameMode,
    socialState,
    hud.selfIsDead,
    hud.currentRoomId,
    hud.nearestBreachId,
    hud.nearestRepairStationId,
    hud.nearestMissionId,
    hud.nearestSprayTarget,
    hud.nearestBodyToReport,
    hud.nearestKillTargetId,
    hud.nearestVentId,
    handleOpenMap,
    handleOpenHelmFlight,
    handleWeldBreach,
  ]);

  // Silently unlock black-box lore logs when entering key rooms (no intrusive toast)
  useEffect(() => {
    if (phase !== 'playing' || !hud.currentRoomId) return;
    const log = getBlackBoxLogByRoom(hud.currentRoomId);
    if (!log) return;
    setUnlockedLogIds((prev) => {
      if (prev.includes(log.id)) return prev;
      const next = [...prev, log.id];
      saveUnlockedLogIds(next);
      setHasNewStoryLog(true);
      return next;
    });
  }, [phase, hud.currentRoomId]);

  const handleCreateRoom = (name: string, colorId: string, selectedMode: GameMode, settings?: RoomSettings) => {
    sound.unlock();
    sound.playClick();
    localStorage.setItem('k8_name', name);
    localStorage.setItem('k8_color', colorId);
    setErrorMessage(null);
    setConnecting(true);
    setGameMode(selectedMode);
    if (settings) setRoomSettings(settings);
    netRef.current?.createRoom(name, colorId, undefined, selectedMode, settings);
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
    engineRef.current?.setSocialState(null);
    engineRef.current?.setRoleInfo('crew', []);
    engineRef.current?.setPhase('title');
    setPhase('title');
    setMapOpen(false);
    setInventoryOpen(false);
    setCctvOpen(false);
    setUpgradesOpen(false);
    setDoorPanelOpen(false);
    setVentPanelOpen(false);
    setHelmOpen(false);
    setActiveRepairStationId(null);
    setActiveMissionId(null);
    setRepairRound(null);
    setHazards(null);
    setSocialState(null);
    setSelfRole('crew');
    setSelfSpecialty(null);
    setRoomSettings(null);
    setFellowImpostorIds([]);
    setGameMode('classic');
    setInventory([]);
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

  const handleKill = useCallback((targetId: string) => {
    sound.unlock();
    sound.playHullImpact();
    netRef.current?.sendKill(targetId);
  }, []);

  const handleToggleDoor = useCallback((roomId: RoomId, closed: boolean) => {
    sound.unlock();
    sound.playClick();
    netRef.current?.sendToggleDoor(roomId, closed);
  }, []);

  const handleVentTravel = useCallback((fromVentId: string, toVentId: string) => {
    sound.unlock();
    netRef.current?.sendVentTravel(fromVentId, toVentId);
    setVentPanelOpen(false);
  }, []);

  const handleTriggerEmergency = useCallback(() => {
    sound.unlock();
    sound.playOutbreakAlert();
    netRef.current?.sendTriggerEmergency();
  }, []);

  const handleReportBody = useCallback((bodyId: string) => {
    sound.unlock();
    sound.playOutbreakAlert();
    netRef.current?.sendReportBody(bodyId);
  }, []);

  const handleCastVote = useCallback((targetId: string) => {
    sound.unlock();
    sound.playClick();
    netRef.current?.sendCastVote(targetId);
  }, []);

  const handleRestartMatch = useCallback(() => {
    sound.unlock();
    sound.playClick();
    netRef.current?.sendRestartMatch(gameMode, roomSettings ?? undefined);
  }, [gameMode, roomSettings]);

  const handleCraftItem = useCallback((itemType: ItemType) => {
    sound.unlock();
    sound.playClick();
    netRef.current?.sendCraftItem(itemType);
  }, []);

  const handleUseItem = useCallback((itemId: string) => {
    sound.unlock();
    sound.playClick();
    netRef.current?.sendUseItem(itemId);
  }, []);

  const handleRepairItem = useCallback((itemId: string) => {
    sound.unlock();
    sound.playClick();
    netRef.current?.sendRepairItem(itemId);
  }, []);

  const handleDropItem = useCallback((itemId: string) => {
    sound.unlock();
    sound.playClick();
    netRef.current?.sendDropItem(itemId);
  }, []);

  const handleUpgradeShip = useCallback((upgrade: keyof ShipUpgrades) => {
    sound.unlock();
    sound.playClick();
    netRef.current?.sendUpgradeShip(upgrade);
  }, []);

  const handlePlaceDefense = useCallback((kind: DefenseKind, targetRoomId: RoomId) => {
    sound.unlock();
    sound.playClick();
    netRef.current?.sendPlaceDefense(kind, targetRoomId);
  }, []);

  const handleActivateFog = useCallback((targetRoomId: RoomId) => {
    sound.unlock();
    sound.playFogHiss();
    netRef.current?.sendActivateFog(targetRoomId);
  }, []);

  const handleSendPing = useCallback((kind: MapPingKind, targetRoomId: RoomId) => {
    sound.unlock();
    sound.playPing();
    netRef.current?.sendPing(kind, targetRoomId);
  }, []);

  const fellowImpostorSet = useMemo(() => new Set(fellowImpostorIds), [fellowImpostorIds]);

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
  const faultsRevealed =
    !hazards?.mapScanRequired ||
    !repairRound ||
    hazards.faultsRevealedRound === repairRound.roundNumber;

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
          onOpenStory={() => {
            sound.unlock();
            sound.playClick();
            setHasNewStoryLog(false);
            setStoryOpen(true);
          }}
          unlockedLogCount={unlockedLogIds.length}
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
            role={selfRole}
            selfIsDead={hud.selfIsDead}
            socialState={socialState}
            fellowImpostorIds={fellowImpostorSet}
            chatMessages={chatMessages}
            targetRoomId={hud.targetRoomId}
            repairRound={repairRound}
            hazards={hazards}
            nowMs={nowMs}
            nearestRepairTask={nearestRepairTask}
            nearestMission={nearestMission}
            nearestSprayTarget={hud.nearestSprayTarget}
            nearestKillTargetId={hud.nearestKillTargetId}
            nearestKillTargetName={hud.nearestKillTargetName}
            nearestBodyToReport={hud.nearestBodyToReport}
            selfVitals={selfVitals}
            repairToast={repairToast}
            toastTone={toastTone}
            muted={muted}
            onToggleMute={handleToggleMute}
            onOpenMap={handleOpenMap}
            onZoomIn={() => engineRef.current?.adjustZoom(0.15)}
            onZoomOut={() => engineRef.current?.adjustZoom(-0.15)}
            onSendEmote={handleSendEmote}
            onSendChat={handleSendChat}
            onLeaveRoom={handleLeaveRoom}
            onOpenRepair={handleOpenRepair}
            onOpenMission={handleOpenMission}
            onSprayAntivirus={handleSprayAntivirus}
            onNavigateToRoom={(rid) => handleSelectRoom(rid)}
            onKill={handleKill}
            onOpenDoorPanel={() => setDoorPanelOpen(true)}
            onTriggerEmergency={handleTriggerEmergency}
            onReportBody={handleReportBody}
            nearestVentId={hud.nearestVentId}
            onOpenVentPanel={() => {
              sound.unlock();
              sound.playClick();
              setVentPanelOpen(true);
            }}
            gameMode={gameMode}
            inventory={inventory}
            selfSpecialty={selfSpecialty}
            onOpenInventory={() => {
              sound.unlock();
              sound.playClick();
              setInventoryOpen(true);
            }}
            onOpenCctv={() => {
              sound.unlock();
              sound.playClick();
              setCctvOpen(true);
            }}
            onOpenUpgrades={() => {
              sound.unlock();
              sound.playClick();
              setUpgradesOpen(true);
            }}
            onOpenStory={() => {
              sound.unlock();
              sound.playClick();
              setHasNewStoryLog(false);
              setStoryOpen(true);
            }}
            hasNewStoryLog={hasNewStoryLog}
            currentRoomId={hud.currentRoomId}
            faultsRevealed={faultsRevealed}
            nearestBreachId={hud.nearestBreachId}
            onWeldBreach={handleWeldBreach}
            onOpenHelmFlight={handleOpenHelmFlight}
            onToggleSleep={handleToggleSleep}
          />

          <MobileControls onMove={(x, y) => engineRef.current?.setJoystick(x, y)} />

          <HelmFlightModal
            open={helmOpen}
            onClose={() => setHelmOpen(false)}
            players={hud.players}
            selfId={selfId}
            hazards={hazards}
            onCombatEvent={handleHelmCombatEvent}
          />

          <ShipMapModal
            open={mapOpen}
            onClose={() => setMapOpen(false)}
            players={hud.players}
            selfId={selfId}
            targetRoomId={hud.targetRoomId}
            repairRound={repairRound}
            hazards={hazards}
            isImpostor={selfRole === 'impostor' && gameMode === 'classic' && !hud.selfIsDead}
            onSelectRoom={handleSelectRoom}
            onSendPing={handleSendPing}
          />

          <CctvModal
            open={cctvOpen}
            onClose={() => setCctvOpen(false)}
            players={hud.players}
            hazards={hazards}
            nowMs={nowMs}
          />

          <ShipUpgradesModal
            open={upgradesOpen}
            onClose={() => setUpgradesOpen(false)}
            hazards={hazards}
            currentRoomId={hud.currentRoomId}
            selfIsDead={hud.selfIsDead}
            onUpgradeShip={handleUpgradeShip}
            onPlaceDefense={handlePlaceDefense}
            onActivateFog={handleActivateFog}
          />

          <InventoryModal
            open={inventoryOpen}
            inventory={inventory}
            hazards={hazards}
            selfIsDead={hud.selfIsDead}
            onClose={() => setInventoryOpen(false)}
            onCraft={handleCraftItem}
            onUse={handleUseItem}
            onRepair={handleRepairItem}
            onDrop={handleDropItem}
          />

          {selfRole === 'impostor' && !hud.selfIsDead && (
            <>
              <DoorControlModal
                open={doorPanelOpen}
                doorLocks={socialState?.doorLocks ?? {}}
                nowMs={nowMs}
                onToggleDoor={handleToggleDoor}
                onClose={() => setDoorPanelOpen(false)}
              />
              <VentTravelModal
                open={ventPanelOpen && Boolean(hud.nearestVentId)}
                fromVentId={hud.nearestVentId}
                fromRoomId={getVentById(hud.nearestVentId)?.roomId ?? null}
                targets={hud.nearestVentTargets}
                doorLocks={socialState?.doorLocks ?? {}}
                nowMs={nowMs}
                onSelectTarget={handleVentTravel}
                onClose={() => setVentPanelOpen(false)}
              />
            </>
          )}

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
              hazards={hazards}
              nowMs={nowMs}
              onClose={handleCloseMission}
              onComplete={handleMissionComplete}
            />
          )}

          {socialState?.meeting?.active && (
            <MeetingModal
              meeting={socialState.meeting}
              players={hud.players}
              selfId={selfId}
              selfIsDead={hud.selfIsDead}
              fellowImpostorIds={fellowImpostorSet}
              chatMessages={chatMessages}
              nowMs={nowMs}
              onVote={handleCastVote}
              onSendChat={handleSendChat}
            />
          )}

          {matchEnd && (
            <MatchEndModal
              matchEnd={matchEnd}
              onRestart={handleRestartMatch}
              onLeave={handleLeaveRoom}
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

      <StoryCodexModal
        open={storyOpen}
        onClose={() => setStoryOpen(false)}
        unlockedLogIds={unlockedLogIds}
      />
    </main>
  );
}
