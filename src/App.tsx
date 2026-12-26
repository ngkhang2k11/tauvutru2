import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import { MobileControls } from './components/MobileControls';
import { TitleScreen } from './components/TitleScreen';
import { ShipGameEngine, type HudSnapshot } from './game/engine';

const CctvModal = lazy(() => import('./components/CctvModal').then((m) => ({ default: m.CctvModal })));
const DefeatModal = lazy(() => import('./components/DefeatModal').then((m) => ({ default: m.DefeatModal })));
const DiningShopModal = lazy(() => import('./components/DiningShopModal').then((m) => ({ default: m.DiningShopModal })));
const DoorControlModal = lazy(() => import('./components/DoorControlModal').then((m) => ({ default: m.DoorControlModal })));
const SpaceMapModal = lazy(() => import('./components/SpaceMapModal').then((m) => ({ default: m.SpaceMapModal })));
const HelmFlightModal = lazy(() => import('./components/HelmFlightModal').then((m) => ({ default: m.HelmFlightModal })));
const CareerModal = lazy(() => import('./components/CareerModal').then((m) => ({ default: m.CareerModal })));
const InventoryModal = lazy(() => import('./components/InventoryModal').then((m) => ({ default: m.InventoryModal })));
const JobHallModal = lazy(() => import('./components/JobHallModal').then((m) => ({ default: m.JobHallModal })));
const MatchEndModal = lazy(() => import('./components/MatchEndModal').then((m) => ({ default: m.MatchEndModal })));
const MeetingModal = lazy(() => import('./components/MeetingModal').then((m) => ({ default: m.MeetingModal })));
const MissionModal = lazy(() => import('./components/MissionModal').then((m) => ({ default: m.MissionModal })));
const PlanetLandingModal = lazy(() => import('./components/PlanetLandingModal').then((m) => ({ default: m.PlanetLandingModal })));
const RepairMinigameModal = lazy(() => import('./components/RepairMinigameModal').then((m) => ({ default: m.RepairMinigameModal })));
const ShipMapModal = lazy(() => import('./components/ShipMapModal').then((m) => ({ default: m.ShipMapModal })));
const ShipUpgradesModal = lazy(() => import('./components/ShipUpgradesModal').then((m) => ({ default: m.ShipUpgradesModal })));
const StoryCodexModal = lazy(() => import('./components/StoryCodexModal').then((m) => ({ default: m.StoryCodexModal })));
const VentTravelModal = lazy(() => import('./components/VentTravelModal').then((m) => ({ default: m.VentTravelModal })));
const AccountModal = lazy(() => import('./components/AccountModal').then((m) => ({ default: m.AccountModal })));
const SocialHubModal = lazy(() => import('./components/SocialHubModal').then((m) => ({ default: m.SocialHubModal })));
const BlackMarketModal = lazy(() => import('./components/BlackMarketModal').then((m) => ({ default: m.BlackMarketModal })));
const VoyageHubModal = lazy(() => import('./components/VoyageHubModal').then((m) => ({ default: m.VoyageHubModal })));
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { auth, googleProvider, isQuotaExceededError } from './firebase/client';
import {
  createCloudPlayerProfile,
  deleteCloudPlayerProfile,
  fetchCloudPlayerProfile,
  saveCloudIdentity,
  saveCloudProgress,
  type PlayerIdentityDraft,
} from './firebase/playerStore';
import {
  syncLeaderboardIfImproved,
  updateMyFriendRoomCode,
  upsertMyFriendCard,
} from './firebase/socialStore';
import {
  advanceDailyMission,
  claimDailyMission,
  claimDailyStreak,
  getBlackMarketCost,
  loadBlackMarketLevels,
  loadDailyState,
  saveBlackMarketLevels,
  type BlackMarketKey,
  type BlackMarketLevels,
  type DailyState,
} from './shared/dailyAndBlackMarket';
import { ShipNetworkClient } from './game/network';
import { sound } from './game/sound';
import { CREW_SPECIALTY_META } from './shared/enhancements';
import { CHECKUP_RANGE, isCheckupDue, type AiCommandKind, type PersonalUpgradeKey } from './shared/features';
import { isSleepRoom } from './shared/dayNight';
import {
  INITIAL_CREDITS,
  canJobDoMission,
  canJobRepair,
  canJobTreatDowned,
  canJobWeldBreach,
} from './shared/jobs';
import { getMissionById } from './shared/missions';
import { normalizeRoomCode } from './shared/physics';
import { REPAIR_STATION_MAP, ROUND_CLEAR_BONUS_SEC, formatCountdown, resolveRoundStatus } from './shared/repairs';
import { getRoomById } from './shared/shipLayout';
import { createInitialVitals } from './shared/shipHazards';
import { getBlackBoxLogByRoom, loadUnlockedLogIds, saveUnlockedLogIds } from './shared/storyLore';
import type { GalaxySnapshot } from './shared/openSpace';
import { getVentById } from './shared/vents';
import { SUB_ROLE_META, canPlayerUseVent } from './shared/voyageSystems';
import {
  awardCareerProgress,
  loadCareerProfile,
  purchaseOrEquipCosmetic,
  saveCareerProfile,
  type CareerProfile,
} from './shared/careerAndCosmetics';
import type {
  BoardingTactic,
  CampaignRouteKind,
  ChatMessage,
  CrewJobId,
  CrewSpecialty,
  DefenseKind,
  DroneKind,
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
  SubRole,
} from './shared/types';

function readInitialUrlParams() {
  const params = new URLSearchParams(window.location.search);
  return {
    autostart: params.get('autostart') === '1',
    roomCode: normalizeRoomCode(params.get('join') ?? params.get('room') ?? ''),
  };
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<ShipGameEngine | null>(null);
  const netRef = useRef<ShipNetworkClient | null>(null);

  const [urlParams] = useState(readInitialUrlParams);
  const [savedProfile, setSavedProfile] = useState(() => ({
    name: typeof window !== 'undefined' ? localStorage.getItem('k8_name') || '' : '',
    shipName: typeof window !== 'undefined' ? localStorage.getItem('k8_ship_name') || '' : '',
    color: typeof window !== 'undefined' ? localStorage.getItem('k8_color') || 'sky' : 'sky',
  }));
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
  const [helmMode, setHelmMode] = useState<'map' | 'flight'>('map');
  const [careerOpen, setCareerOpen] = useState(false);
  const [careerProfile, setCareerProfile] = useState<CareerProfile>(() => loadCareerProfile());
  const [socialHubOpen, setSocialHubOpen] = useState(false);
  const [blackMarketOpen, setBlackMarketOpen] = useState(false);
  const [dailyState, setDailyState] = useState<DailyState>(() => loadDailyState());
  const [blackMarketLevels, setBlackMarketLevels] = useState<BlackMarketLevels>(() => loadBlackMarketLevels());
  const [matchBonusCoins, setMatchBonusCoins] = useState(0);
  const blackMarketRef = useRef(blackMarketLevels);
  const [accountOpen, setAccountOpen] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [emailVerified, setEmailVerified] = useState(false);
  const [needsOnboarding, setNeedsOnboarding] = useState(false);
  const [accountLoading, setAccountLoading] = useState(false);
  const [accountError, setAccountError] = useState<string | null>(null);
  const [accountNotice, setAccountNotice] = useState<string | null>(null);
  const [syncStatus, setSyncStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [dirtySync, setDirtySync] = useState(false);
  const cloudReadyRef = useRef(false);
  const careerRef = useRef(careerProfile);
  const unlockedLogsRef = useRef(unlockedLogIds);
  const lastSyncedProgressSigRef = useRef('');
  const lastSyncedIdentitySigRef = useRef('');
  const [voyageOpen, setVoyageOpen] = useState(false);
  const [planetOpen, setPlanetOpen] = useState(false);
  const [planetLandCount, setPlanetLandCount] = useState(0);
  const [jobHallOpen, setJobHallOpen] = useState(false);
  const [diningShopOpen, setDiningShopOpen] = useState(false);
  const [muted, setMuted] = useState(false);
  const [gameMode, setGameMode] = useState<GameMode>('classic');
  const [roomSettings, setRoomSettings] = useState<RoomSettings | null>(null);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [repairRound, setRepairRound] = useState<RepairRoundState | null>(null);
  const [hazards, setHazards] = useState<ShipHazardState | null>(null);
  const [galaxy, setGalaxy] = useState<GalaxySnapshot | null>(null);
  const [socialState, setSocialState] = useState<SocialState | null>(null);
  const [selfRole, setSelfRole] = useState<PlayerRole>('crew');
  const [isSurvivalSaboteur, setIsSurvivalSaboteur] = useState(false);
  const [selfSubRole, setSelfSubRole] = useState<SubRole>('normal');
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
  const selfJobRef = useRef<CrewJobId | undefined>(undefined);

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
    selfIsDowned: false,
    selfJob: undefined,
    selfCredits: INITIAL_CREDITS,
    nearestDownedId: null,
    nearestDownedName: null,
    nearestDownedRoomId: null,
    nearestDownedCarriers: 0,
    selfCarryingDownedId: null,
    nearAirlock: false,
    selfShipId: 'k8',
    selfHp5: 10,
    boardingActive: false,
    airlockOpen: false,
    enemyShipName: null,
    canSabotageRoom: false,
    canLootRoom: false,
    enemyAliveCount: 0,
    enemyDownedCount: 0,
    enemyHullHp: 0,
    enemyMaxHullHp: 0,
  });

  useEffect(() => {
    selfIsDeadRef.current = hud.selfIsDead;
  }, [hud.selfIsDead]);

  useEffect(() => {
    selfJobRef.current = hud.selfJob;
  }, [hud.selfJob]);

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
        setVoyageOpen(false);
        setPlanetOpen(false);
        setJobHallOpen(false);
        setDiningShopOpen(false);
        setActiveRepairStationId(null);
        setActiveMissionId(null);
        setRepairRound(null);
        setHazards(null);
        setSocialState(null);
        setSelfRole('crew');
        setIsSurvivalSaboteur(false);
        setSelfSubRole('normal');
        setSelfSpecialty(null);
        setFellowImpostorIds([]);
        setGameMode('classic');
        setInventory([]);
        setRoomCode('');
        setChatMessages([]);
        setGalaxy(null);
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
        isSurvivalSaboteur: joinedSaboteur,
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
        setIsSurvivalSaboteur(Boolean(joinedSaboteur));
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
        setVoyageOpen(false);
        setJobHallOpen(false);
        setDiningShopOpen(false);
        engineRef.current?.setPlayersFromRoom(myId, players);
        engineRef.current?.setPlayerInventory(myId, me?.inventory ?? []);
        engineRef.current?.setRepairRound(repairs);
        engineRef.current?.setHazards(nextHazards);
        engineRef.current?.setSocialState(social ?? null);
        engineRef.current?.setRoleInfo(role ?? 'crew', fellowIds ?? [], 'normal');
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
      onPlayerRescueState: (payload) => {
        engineRef.current?.applyRescueState(payload);
        if (payload.shipId === 'enemy') {
          setSelfId((currentSelfId) => {
            if (payload.playerId === currentSelfId) setMapOpen(false);
            return currentSelfId;
          });
        }
      },
      onPlayerFeatures: (payload) => {
        engineRef.current?.setPlayerFeatures(payload);
      },
      onGalaxyState: (nextGalaxy) => {
        setGalaxy(nextGalaxy);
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
      onPlayerUpdated: ({ playerId, name, colorId, petId, trailId, suitSkinId }) => {
        engineRef.current?.applyProfileUpdate(playerId, name, colorId, { petId, trailId, suitSkinId });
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
          } else if (
            event.kind === 'outbreak_started' ||
            event.kind === 'zombie_prep_over' ||
            event.kind === 'nest_spread' ||
            event.kind === 'nest_leveled_up' ||
            event.kind === 'power_outage'
          ) {
            sound.playOutbreakAlert();
            engineRef.current?.triggerImpactShake();
          } else if (event.kind === 'zombie_hit' || event.kind === 'item_broken') {
            sound.playZombieHit();
            if (event.kind === 'zombie_hit') {
              engineRef.current?.triggerImpactShake();
            }
          } else if (event.kind === 'player_respawn') {
            sound.playRoundFailed();
          } else if (event.kind === 'nest_destroyed' || event.kind === 'outbreak_cleared') {
            sound.playRoundComplete();
          } else if (event.kind === 'power_restored') {
            sound.playShieldCharge();
          } else if (event.kind === 'door_bashed') {
            sound.playDoorBash();
            engineRef.current?.triggerImpactShake();
          } else if (event.kind === 'fog_activated') {
            sound.playFogHiss();
          } else if (event.kind === 'ping_sent') {
            sound.playPing();
          } else if (event.kind === 'shield_recharged') {
            sound.playShieldCharge();
            engineRef.current?.triggerShieldFlash();
          } else if (event.kind === 'hull_breach') {
            sound.playHullImpact();
            engineRef.current?.triggerImpactShake();
          } else if (event.kind === 'helm_hit') {
            sound.playHullImpact();
            engineRef.current?.triggerImpactShake();
          } else if (event.kind === 'breach_welded') {
            sound.playShieldCharge();
          } else if (event.kind === 'map_scanned') {
            sound.playClick();
          } else if (
            event.kind === 'voyage_event' ||
            event.kind === 'cctv_sabotaged'
          ) {
            sound.playPing();
          } else if (
            event.kind === 'sos_rescued' ||
            event.kind === 'boss_defeated' ||
            event.kind === 'planet_harvested' ||
            event.kind === 'drone_built' ||
            event.kind === 'drone_upgraded' ||
            event.kind === 'morale_boosted'
          ) {
            sound.playRoundComplete();
          } else if (event.kind === 'merchant_trade' || event.kind === 'boss_hit') {
            sound.playClick();
          } else if (event.kind === 'sector_advanced') {
            sound.playShieldCharge();
          } else if (event.kind === 'player_downed') {
            sound.playOutbreakAlert();
          } else if (event.kind === 'player_carried') {
            sound.playClick();
          } else if (event.kind === 'player_revived' || event.kind === 'job_changed' || event.kind === 'salary_paid') {
            sound.playRoundComplete();
          } else if (event.kind === 'food_bought' || event.kind === 'restroom_used') {
            sound.playShieldCharge();
          } else if (
            event.kind === 'shift_completed' ||
            event.kind === 'personal_upgrade' ||
            event.kind === 'planet_landed' ||
            event.kind === 'medical_checkup' ||
            event.kind === 'boarding_victory'
          ) {
            sound.playRoundComplete();
          } else if (event.kind === 'armory_weapon_taken') {
            sound.playShieldCharge();
          } else if (event.kind === 'boarding_defeat') {
            sound.playHullImpact();
          } else if (event.kind === 'airlock_toggled') {
            sound.playClick();
          } else if (event.kind === 'boarding_docked') {
            sound.playOutbreakAlert();
          } else if (event.kind === 'boarding_sabotage') {
            sound.playHullImpact();
          } else if (event.kind === 'boarding_loot' || event.kind === 'boarding_retreated') {
            sound.playRoundComplete();
          } else if (event.kind === 'ai_command') {
            sound.playClick();
          } else if (
            event.kind === 'ship_surrendered' ||
            event.kind === 'ship_salvaged' ||
            event.kind === 'ship_captured' ||
            event.kind === 'prisoner_captured' ||
            event.kind === 'prisoner_ransomed' ||
            event.kind === 'armory_upgraded'
          ) {
            sound.playRoundComplete();
          } else if (
            event.kind === 'tactical_deployed' ||
            event.kind === 'squad_role_changed'
          ) {
            sound.playClick();
          } else if (
            event.kind === 'mine_detonated' ||
            event.kind === 'blast_door_broken' ||
            event.kind === 'turret_destroyed' ||
            event.kind === 'escort_formation' ||
            event.kind === 'perf_mode_changed'
          ) {
            sound.playHullImpact();
            engineRef.current?.triggerImpactShake();
          } else if (
            event.kind === 'escort_upgraded' ||
            event.kind === 'prisoner_recruited' ||
            event.kind === 'rank_up'
          ) {
            sound.playRoundComplete();
          } else if (
            event.kind === 'weather_incident' ||
            event.kind === 'boss_spawned' ||
            event.kind === 'counter_raid'
          ) {
            sound.playOutbreakAlert();
            engineRef.current?.triggerImpactShake();
          } else if (
            event.kind === 'saboteur_blackout' ||
            event.kind === 'saboteur_damage' ||
            event.kind === 'saboteur_disguise'
          ) {
            sound.playOutbreakAlert();
            if (event.kind !== 'saboteur_disguise') engineRef.current?.triggerImpactShake();
          } else if (event.kind === 'fire_started') {
            sound.playRadioAlert('high');
            engineRef.current?.triggerImpactShake();
          } else if (event.kind === 'fire_extinguished' || event.kind === 'fire_vented') {
            sound.playExtinguish();
            const foamBonus = (blackMarketRef.current.rapid_foam ?? 0) * 10;
            setCareerProfile((prev) =>
              awardCareerProgress(prev, { firesExtinguished: 1, rankPoints: 15 }, 20 + foamBonus)
            );
            setDailyState((prev) => advanceDailyMission(prev, 'fire', 1));
          } else if (event.kind === 'boarding_tactic') {
            sound.playRadioAlert('normal');
          } else if (event.kind === 'wave_defense') {
            sound.playRadioAlert('high');
            if (nextHazards.waveDefense) {
              setCareerProfile((prev) =>
                awardCareerProgress(
                  prev,
                  { bestWave: nextHazards.waveDefense?.bestWave ?? 0, rankPoints: 10 },
                  15
                )
              );
              setDailyState((prev) => advanceDailyMission(prev, 'wave', 1));
            }
          }
          if (event.kind === 'asteroid_defeated') {
            setCareerProfile((prev) =>
              awardCareerProgress(prev, { asteroidsCleared: 1, rankPoints: 10 }, 12)
            );
            setDailyState((prev) => advanceDailyMission(prev, 'asteroid', 1));
          } else if (event.kind === 'boarding_victory') {
            setCareerProfile((prev) =>
              awardCareerProgress(prev, { enemiesDefeated: 2, matchesWon: 1, rankPoints: 35 }, 45)
            );
            setDailyState((prev) => advanceDailyMission(prev, 'enemy', 2));
          } else if (event.kind === 'sos_rescued') {
            setCareerProfile((prev) =>
              awardCareerProgress(prev, { survivorsRescued: 1, rankPoints: 20 }, 25)
            );
            setDailyState((prev) => advanceDailyMission(prev, 'rescue', 1));
          }
        }
      },
      onSocialState: (nextSocial) => {
        setSocialState(nextSocial);
        if (nextSocial.gameMode) {
          setGameMode(nextSocial.gameMode);
        }
        engineRef.current?.setSocialState(nextSocial);
      },
      onRoleAssigned: ({ role, isSurvivalSaboteur: assignedSaboteur, subRole, specialty, fellowImpostorIds: fellowIds }) => {
        const nextSub = subRole ?? 'normal';
        setSelfRole(role);
        setIsSurvivalSaboteur(Boolean(assignedSaboteur));
        setSelfSubRole(nextSub);
        setSelfSpecialty(specialty ?? null);
        setFellowImpostorIds(fellowIds);
        engineRef.current?.setRoleInfo(role, fellowIds, nextSub);
        if (role === 'impostor') {
          showRepairToast('Vai trò bí mật: BẠN LÀ KẺ SÁT NHÂN! [Q] Giết · [C] Cửa · [V] Cống · [X] Lỗi khẩn.', 'rose');
        } else if (assignedSaboteur) {
          showRepairToast('Vai trò bí mật: KẺ PHÁ HOẠI (Cầm cự)! Phá tàu, bật mất điện & ẩn màu da để tàu hỏng!', 'rose');
        } else if (nextSub !== 'normal') {
          const meta = SUB_ROLE_META[nextSub];
          showRepairToast(`Vai trò đặc biệt: ${meta.name}! ${meta.desc}`, 'cyan');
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
        const stRoom = REPAIR_STATION_MAP.get(stationId)?.roomId;
        const check = canJobRepair(selfJobRef.current, stRoom);
        if (!check.ok) {
          showRepairToast(check.reason ?? 'Không đúng chuyên ngành sửa chữa!', 'rose');
          return;
        }
        sound.playRepairOpen();
        setActiveRepairStationId(stationId);
      },
      onMissionStationTap: (missionId) => {
        if (selfIsDeadRef.current) return;
        if (missionId === 'mis_dining_cook' && selfJobRef.current !== 'chef') {
          sound.unlock();
          sound.playClick();
          setDiningShopOpen(true);
          return;
        }
        const m = getMissionById(missionId);
        const check = canJobDoMission(selfJobRef.current, m?.roomId);
        if (!check.ok) {
          showRepairToast(check.reason ?? 'Không đúng chuyên ngành!', 'rose');
          return;
        }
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
      onAutoCrossBridge: () => {
        if (selfIsDeadRef.current) return;
        sound.unlock();
        sound.playClick();
        net.sendCrossAirlock();
      },
    });
    engineRef.current = engine;
    engine.start();

    // Auto-start straight into a live room if ?autostart=1
    if (urlParams.autostart) {
      setConnecting(true);
      const savedName = localStorage.getItem('k8_name') || 'Phi hành gia';
      const savedShipName = localStorage.getItem('k8_ship_name') || '';
      const savedColor = localStorage.getItem('k8_color') || 'sky';
      if (urlParams.roomCode) {
        net.joinRoom(urlParams.roomCode, savedName, savedColor);
      } else {
        net.joinSharedGalaxy(savedName, savedColor, 'survival', undefined, savedShipName);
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

  const anyOverlayOpen =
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
    careerOpen ||
    socialHubOpen ||
    blackMarketOpen ||
    accountOpen ||
    voyageOpen ||
    planetOpen ||
    jobHallOpen ||
    diningShopOpen ||
    meetingActive ||
    Boolean(matchEnd) ||
    isDefeated;

  // Lock walking input while any modal/overlay is open
  useEffect(() => {
    engineRef.current?.setInteractionLocked(anyOverlayOpen);
  }, [anyOverlayOpen]);

  // Sync equipped cosmetics (mini pet, trail, suit trim) when entering a match
  useEffect(() => {
    if (phase !== 'playing') return;
    netRef.current?.sendSetCosmeticLoadout({
      petId: careerProfile.equippedPet,
      trailId: careerProfile.equippedTrail,
      suitSkinId: careerProfile.equippedSkin,
    });
  }, [phase, careerProfile.equippedPet, careerProfile.equippedTrail, careerProfile.equippedSkin]);

  useEffect(() => {
    careerRef.current = careerProfile;
  }, [careerProfile]);

  useEffect(() => {
    blackMarketRef.current = blackMarketLevels;
  }, [blackMarketLevels]);

  useEffect(() => {
    unlockedLogsRef.current = unlockedLogIds;
  }, [unlockedLogIds]);

  const computeProgressSig = useCallback((career: CareerProfile, logs: string[]) => {
    return JSON.stringify({
      c: career.coins,
      s: career.stats,
      p: career.unlockedPets,
      t: career.unlockedTrails,
      k: career.unlockedSkins,
      ep: career.equippedPet,
      et: career.equippedTrail,
      es: career.equippedSkin,
      l: logs,
    });
  }, []);

  const flushCloudProgress = useCallback(
    async (overrideCareer?: CareerProfile, overrideLogs?: string[]) => {
      const uid = auth.currentUser?.uid;
      if (!uid || !cloudReadyRef.current) return;
      const nextCareer = overrideCareer ?? careerRef.current;
      const nextLogs = overrideLogs ?? unlockedLogsRef.current;
      const sig = computeProgressSig(nextCareer, nextLogs);
      if (sig === lastSyncedProgressSigRef.current) {
        setDirtySync(false);
        return;
      }
      setSyncStatus('saving');
      setAccountError(null);
      try {
        await saveCloudProgress(uid, nextCareer, nextLogs);
        lastSyncedProgressSigRef.current = sig;
        setDirtySync(false);
        setSyncStatus('saved');
      } catch (err) {
        setSyncStatus('error');
        setAccountError(
          isQuotaExceededError(err)
            ? 'Đã chạm giới hạn lượt ghi miễn phí hôm nay. Dữ liệu vẫn lưu an toàn trên máy.'
            : 'Chưa thể đồng bộ tiến trình lên đám mây.'
        );
      }
    },
    [computeProgressSig]
  );

  const mapAuthErrorMessage = useCallback((err: unknown): string => {
    const code = (err as { code?: string })?.code ?? '';
    switch (code) {
      case 'auth/invalid-credential':
      case 'auth/wrong-password':
      case 'auth/user-not-found':
        return 'Email hoặc mật khẩu chưa đúng.';
      case 'auth/email-already-in-use':
        return 'Email này đã được đăng ký. Hãy chuyển sang mục Đăng nhập.';
      case 'auth/weak-password':
        return 'Mật khẩu quá yếu (cần tối thiểu 6 ký tự).';
      case 'auth/invalid-email':
        return 'Địa chỉ email không hợp lệ.';
      case 'auth/too-many-requests':
        return 'Bạn thao tác quá nhanh. Vui lòng đợi ít phút rồi thử lại.';
      case 'auth/operation-not-allowed':
        return 'Chưa bật đăng nhập Email/Password trong Firebase Console.';
      case 'auth/popup-blocked':
        return 'Trình duyệt đã chặn cửa sổ đăng nhập Google. Vui lòng cho phép popup.';
      case 'auth/popup-closed-by-user':
      case 'auth/cancelled-popup-request':
        return '';
      default:
        return 'Không thể xác thực tài khoản. Vui lòng thử lại.';
    }
  }, []);

  const hydrateVerifiedUser = useCallback(
    async (user: User) => {
      setAccountLoading(true);
      setAccountError(null);
      try {
        const cloud = await fetchCloudPlayerProfile(user.uid);
        if (cloud) {
          cloudReadyRef.current = true;
          setNeedsOnboarding(false);
          localStorage.setItem('k8_name', cloud.displayName);
          localStorage.setItem('k8_ship_name', cloud.shipName);
          localStorage.setItem('k8_color', cloud.colorId);
          setSavedProfile({
            name: cloud.displayName,
            shipName: cloud.shipName,
            color: cloud.colorId,
          });
          saveCareerProfile(cloud.career);
          setCareerProfile(cloud.career);
          saveUnlockedLogIds(cloud.unlockedLogIds);
          setUnlockedLogIds(cloud.unlockedLogIds);
          lastSyncedIdentitySigRef.current = JSON.stringify({
            n: cloud.displayName,
            s: cloud.shipName,
            c: cloud.colorId,
          });
          lastSyncedProgressSigRef.current = computeProgressSig(cloud.career, cloud.unlockedLogIds);
          setDirtySync(false);
          setSyncStatus('saved');
          void upsertMyFriendCard(
            user.uid,
            {
              displayName: cloud.displayName,
              shipName: cloud.shipName,
              colorId: cloud.colorId,
            },
            ''
          ).catch(() => {});
        } else {
          cloudReadyRef.current = false;
          setNeedsOnboarding(true);
          setSyncStatus('idle');
          setAccountOpen(true);
        }
      } catch (err) {
        cloudReadyRef.current = false;
        setSyncStatus('error');
        setAccountError(
          isQuotaExceededError(err)
            ? 'Đã chạm giới hạn lượt đọc miễn phí hôm nay. Thử lại sau hoặc chơi tạm chế độ Khách.'
            : 'Không tải được hồ sơ đám mây.'
        );
      } finally {
        setAccountLoading(false);
      }
    },
    [computeProgressSig]
  );

  // Subscribe once to Firebase Auth state (single getDoc read on verified sign-in, 0 writes)
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setAuthUser(user);
      setAccountError(null);
      if (!user) {
        cloudReadyRef.current = false;
        setEmailVerified(false);
        setNeedsOnboarding(false);
        setAccountNotice(null);
        setSyncStatus('idle');
        setDirtySync(false);
        setAuthReady(true);
        return;
      }
      setEmailVerified(user.emailVerified);
      if (!user.emailVerified) {
        cloudReadyRef.current = false;
        setNeedsOnboarding(false);
        setSyncStatus('idle');
        setAccountOpen(true);
        setAuthReady(true);
        return;
      }
      await hydrateVerifiedUser(user);
      setAuthReady(true);
    });
    return unsubscribe;
  }, [hydrateVerifiedUser]);

  // Mark progress dirty locally without spamming Firestore writes
  useEffect(() => {
    if (!authUser || !cloudReadyRef.current) return;
    const sig = computeProgressSig(careerProfile, unlockedLogIds);
    if (sig !== lastSyncedProgressSigRef.current) {
      setDirtySync(true);
      const timer = window.setTimeout(() => {
        void flushCloudProgress();
      }, 30_000);
      return () => window.clearTimeout(timer);
    }
  }, [authUser, careerProfile, unlockedLogIds, computeProgressSig, flushCloudProgress]);

  // Update friend invite card whenever user enters or leaves a room
  useEffect(() => {
    const uid = auth.currentUser?.uid;
    if (!uid || !emailVerified || !cloudReadyRef.current) return;
    const activeCode = phase === 'playing' && roomCode ? roomCode : '';
    void updateMyFriendRoomCode(uid, activeCode);
  }, [phase, roomCode, emailVerified]);

  // Flush batched progress, award MVP bonus coins, and sync leaderboard record when match ends
  const prevMatchEndRef = useRef<boolean>(false);
  useEffect(() => {
    const active = Boolean(matchEnd);
    if (active && !prevMatchEndRef.current && matchEnd) {
      const won =
        (selfRole === 'crew' && matchEnd.winner === 'crew') ||
        (selfRole === 'impostor' && matchEnd.winner === 'impostors');
      const mvpCount = (matchEnd.mvpAwards ?? []).filter((a) => a.playerId === selfId).length;
      const bonus = 20 + (won ? 35 : 0) + mvpCount * 25;
      setMatchBonusCoins(bonus);
      const updated = awardCareerProgress(
        careerRef.current,
        { matchesPlayed: 1, matchesWon: won ? 1 : 0, rankPoints: won ? 30 : 12 },
        bonus
      );
      setCareerProfile(updated);
      setDailyState((prev) => advanceDailyMission(prev, 'match', 1));
      void flushCloudProgress(updated, unlockedLogsRef.current);
      const uid = auth.currentUser?.uid;
      if (uid && emailVerified) {
        void syncLeaderboardIfImproved(
          uid,
          {
            displayName: savedProfile.name || 'Phi hành gia',
            shipName: savedProfile.shipName,
            colorId: savedProfile.color,
          },
          updated.stats
        ).catch(() => {});
      }
    }
    if (!active) {
      setMatchBonusCoins(0);
    }
    prevMatchEndRef.current = active;
  }, [matchEnd, selfId, selfRole, emailVerified, savedProfile.name, savedProfile.shipName, savedProfile.color, flushCloudProgress]);

  const handleGoogleSignIn = useCallback(async () => {
    sound.unlock();
    sound.playClick();
    setAccountError(null);
    setAccountNotice(null);
    setAccountLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = mapAuthErrorMessage(err);
      if (msg) setAccountError(msg);
    } finally {
      setAccountLoading(false);
    }
  }, [mapAuthErrorMessage]);

  const handleEmailSignIn = useCallback(
    async (email: string, password: string) => {
      sound.unlock();
      sound.playClick();
      setAccountError(null);
      setAccountNotice(null);
      setAccountLoading(true);
      try {
        await signInWithEmailAndPassword(auth, email, password);
      } catch (err) {
        const msg = mapAuthErrorMessage(err);
        if (msg) setAccountError(msg);
      } finally {
        setAccountLoading(false);
      }
    },
    [mapAuthErrorMessage]
  );

  const handleEmailSignUp = useCallback(
    async (email: string, password: string) => {
      sound.unlock();
      sound.playClick();
      setAccountError(null);
      setAccountNotice(null);
      setAccountLoading(true);
      try {
        const cred = await createUserWithEmailAndPassword(auth, email, password);
        await sendEmailVerification(cred.user);
        setAccountNotice('Đã tạo tài khoản và gửi email xác minh! Vui lòng mở hộp thư để xác nhận.');
      } catch (err) {
        const msg = mapAuthErrorMessage(err);
        if (msg) setAccountError(msg);
      } finally {
        setAccountLoading(false);
      }
    },
    [mapAuthErrorMessage]
  );

  const handlePasswordReset = useCallback(
    async (email: string) => {
      sound.unlock();
      sound.playClick();
      setAccountError(null);
      setAccountNotice(null);
      setAccountLoading(true);
      try {
        await sendPasswordResetEmail(auth, email);
        setAccountNotice('Đã gửi email đặt lại mật khẩu. Hãy kiểm tra hộp thư (cả Spam).');
      } catch (err) {
        const msg = mapAuthErrorMessage(err);
        if (msg) setAccountError(msg);
      } finally {
        setAccountLoading(false);
      }
    },
    [mapAuthErrorMessage]
  );

  const handleResendVerification = useCallback(async () => {
    const user = auth.currentUser;
    if (!user) return;
    sound.playClick();
    setAccountError(null);
    setAccountNotice(null);
    setAccountLoading(true);
    try {
      await sendEmailVerification(user);
      setAccountNotice('Đã gửi lại email xác minh. Vui lòng kiểm tra hộp thư.');
    } catch (err) {
      const msg = mapAuthErrorMessage(err);
      if (msg) setAccountError(msg);
    } finally {
      setAccountLoading(false);
    }
  }, [mapAuthErrorMessage]);

  const handleRefreshVerification = useCallback(async () => {
    const user = auth.currentUser;
    if (!user) return;
    sound.playClick();
    setAccountError(null);
    setAccountNotice(null);
    setAccountLoading(true);
    try {
      await user.reload();
      if (!user.emailVerified) {
        setAccountError('Email vẫn chưa được xác minh. Hãy nhấn liên kết trong email rồi thử lại.');
        return;
      }
      await user.getIdToken(true);
      setEmailVerified(true);
      setAccountNotice('Xác minh email thành công!');
      await hydrateVerifiedUser(user);
    } catch {
      setAccountError('Không thể kiểm tra trạng thái xác minh lúc này.');
    } finally {
      setAccountLoading(false);
    }
  }, [hydrateVerifiedUser]);

  const handleCompleteOnboarding = useCallback(
    async (draft: PlayerIdentityDraft) => {
      const uid = auth.currentUser?.uid;
      if (!uid) return;
      sound.playClick();
      setAccountLoading(true);
      setAccountError(null);
      try {
        const created = await createCloudPlayerProfile(
          uid,
          draft,
          careerRef.current,
          unlockedLogsRef.current
        );
        cloudReadyRef.current = true;
        setNeedsOnboarding(false);
        localStorage.setItem('k8_name', created.displayName);
        localStorage.setItem('k8_ship_name', created.shipName);
        localStorage.setItem('k8_color', created.colorId);
        setSavedProfile({
          name: created.displayName,
          shipName: created.shipName,
          color: created.colorId,
        });
        saveCareerProfile(created.career);
        setCareerProfile(created.career);
        saveUnlockedLogIds(created.unlockedLogIds);
        setUnlockedLogIds(created.unlockedLogIds);
        lastSyncedIdentitySigRef.current = JSON.stringify({
          n: created.displayName,
          s: created.shipName,
          c: created.colorId,
        });
        lastSyncedProgressSigRef.current = computeProgressSig(created.career, created.unlockedLogIds);
        setDirtySync(false);
        setSyncStatus('saved');
        sound.playMedalUnlock();
      } catch (err) {
        setSyncStatus('error');
        setAccountError(
          isQuotaExceededError(err)
            ? 'Đã chạm giới hạn lượt ghi miễn phí hôm nay.'
            : 'Không thể tạo hồ sơ mới. Vui lòng thử lại.'
        );
      } finally {
        setAccountLoading(false);
      }
    },
    [computeProgressSig]
  );

  const handleSaveIdentity = useCallback(async (draft: PlayerIdentityDraft) => {
    const uid = auth.currentUser?.uid;
    if (!uid || !cloudReadyRef.current) return;
    sound.playClick();
    const sig = JSON.stringify({
      n: draft.displayName.trim(),
      s: draft.shipName.trim(),
      c: draft.colorId,
    });
    if (sig === lastSyncedIdentitySigRef.current) return;
    setAccountLoading(true);
    setSyncStatus('saving');
    setAccountError(null);
    try {
      const saved = await saveCloudIdentity(uid, draft);
      localStorage.setItem('k8_name', saved.displayName);
      localStorage.setItem('k8_ship_name', saved.shipName);
      localStorage.setItem('k8_color', saved.colorId);
      setSavedProfile({
        name: saved.displayName,
        shipName: saved.shipName,
        color: saved.colorId,
      });
      lastSyncedIdentitySigRef.current = JSON.stringify({
        n: saved.displayName,
        s: saved.shipName,
        c: saved.colorId,
      });
      setSyncStatus('saved');
      sound.playMedalUnlock();
    } catch (err) {
      setSyncStatus('error');
      setAccountError(
        isQuotaExceededError(err)
          ? 'Đã chạm giới hạn lượt ghi miễn phí hôm nay.'
          : 'Không thể lưu thông tin tài khoản.'
      );
    } finally {
      setAccountLoading(false);
    }
  }, []);

  const handleSignOut = useCallback(async () => {
    sound.playClick();
    setAccountLoading(true);
    setAccountError(null);
    try {
      if (dirtySync) {
        await flushCloudProgress();
      }
      await signOut(auth);
      cloudReadyRef.current = false;
      setNeedsOnboarding(false);
      setAccountOpen(false);
    } catch {
      setAccountError('Không thể đăng xuất lúc này.');
    } finally {
      setAccountLoading(false);
    }
  }, [dirtySync, flushCloudProgress]);

  const handleDeleteAccountData = useCallback(async () => {
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    sound.playClick();
    setAccountLoading(true);
    setAccountError(null);
    try {
      await deleteCloudPlayerProfile(uid);
      await signOut(auth);
      cloudReadyRef.current = false;
      setNeedsOnboarding(false);
      setAccountOpen(false);
      setSyncStatus('idle');
      setDirtySync(false);
    } catch {
      setAccountError('Không thể xóa dữ liệu đám mây lúc này.');
    } finally {
      setAccountLoading(false);
    }
  }, []);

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
      setVoyageOpen(false);
      setPlanetOpen(false);
      setJobHallOpen(false);
      setDiningShopOpen(false);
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
    const check = canJobWeldBreach(hud.selfJob);
    if (!check.ok) {
      showRepairToast(check.reason ?? 'Không đúng chuyên ngành hàn vỏ tàu!', 'rose');
      return;
    }
    sound.unlock();
    sound.playClick();
    netRef.current?.sendWeldBreach(breachId);
  }, [hud.selfJob, showRepairToast]);

  const handleUseRestroom = useCallback(() => {
    if (hud.currentRoomId !== 'restroom' || hud.selfIsDead || hud.selfIsDowned) return;
    sound.unlock();
    sound.playClick();
    netRef.current?.sendUseRestroom();
  }, [hud.currentRoomId, hud.selfIsDead, hud.selfIsDowned]);

  const handleOpenHelmFlight = useCallback(() => {
    if (hud.currentRoomId !== 'helm' || hud.selfIsDead) return;
    sound.unlock();
    sound.playClick();
    setHelmOpen(true);
  }, [hud.currentRoomId, hud.selfIsDead]);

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
          !helmOpen &&
          !voyageOpen &&
          !planetOpen &&
          !jobHallOpen &&
          !diningShopOpen;

        if (key === 'm' && !activeRepairStationId && !activeMissionId && !inventoryOpen && !cctvOpen && !upgradesOpen && !storyOpen && !doorPanelOpen && !ventPanelOpen && !helmOpen && !voyageOpen && !jobHallOpen) {
          ev.preventDefault();
          handleOpenMap();
        } else if (key === 'y' && !activeRepairStationId && !activeMissionId && !mapOpen && !inventoryOpen && !cctvOpen && !upgradesOpen && !storyOpen && !doorPanelOpen && !ventPanelOpen && !helmOpen && !jobHallOpen) {
          ev.preventDefault();
          sound.playClick();
          setVoyageOpen((open) => !open);
        } else if (key === 'j' && !activeRepairStationId && !activeMissionId && !mapOpen && !inventoryOpen && !cctvOpen && !upgradesOpen && !storyOpen && !doorPanelOpen && !ventPanelOpen && !helmOpen && !voyageOpen) {
          ev.preventDefault();
          sound.playClick();
          setJobHallOpen((open) => !open);
        } else if (key === 'k' && noOverlay && !hud.selfIsDead && !hud.selfIsDowned) {
          if (hud.selfCarryingDownedId) {
            ev.preventDefault();
            netRef.current?.sendDropDowned(hud.selfCarryingDownedId);
          } else if (hud.nearestDownedId && hud.nearestDownedCarriers < 2) {
            ev.preventDefault();
            netRef.current?.sendCarryDowned(hud.nearestDownedId);
          }
        } else if (key === 't' && noOverlay && !hud.selfIsDead && !hud.selfIsDowned) {
          if (hud.nearestDownedId && hud.nearestDownedRoomId === 'medbay') {
            ev.preventDefault();
            const check = canJobTreatDowned(hud.selfJob);
            if (!check.ok) {
              showRepairToast(check.reason ?? 'Chỉ Bác sĩ mới chữa trị được!', 'rose');
            } else {
              netRef.current?.sendTreatDowned(hud.nearestDownedId);
            }
          } else if (hud.selfJob === 'doctor') {
            const selfP = hud.players.find((p) => p.id === selfId);
            if (selfP) {
              const nowCheck = Date.now();
              const dueTarget = hud.players.find(
                (p) => {
                  if (p.id === selfId || p.isDead || p.isDowned) return false;
                  const hp = p.vitals?.hp ?? 100;
                  const injured = hp < 100 || (typeof p.hp5 === 'number' && p.hp5 < 10);
                  if (!injured && !isCheckupDue(p.nextCheckupAt, nowCheck)) return false;
                  return (
                    Math.hypot(p.x - selfP.x, p.y - selfP.y) <= CHECKUP_RANGE ||
                    (selfP.roomId === 'medbay' && p.roomId === 'medbay')
                  );
                }
              );
              if (dueTarget) {
                ev.preventDefault();
                netRef.current?.sendPerformCheckup(dueTarget.id);
              }
            }
          }
        } else if (key === 'n' && noOverlay && !hud.selfIsDead && !hud.selfIsDowned && hud.currentRoomId === 'restroom') {
          ev.preventDefault();
          handleUseRestroom();
        } else if (key === 'p' && !activeRepairStationId && !activeMissionId && !mapOpen && !inventoryOpen && !cctvOpen && !upgradesOpen && !storyOpen && !doorPanelOpen && !ventPanelOpen && !voyageOpen && !jobHallOpen) {
          if (helmOpen) {
            ev.preventDefault();
            setHelmOpen(false);
          } else if (hud.currentRoomId === 'helm' && !hud.selfIsDead) {
            ev.preventDefault();
            handleOpenHelmFlight();
          }
        } else if (key === 'i' && !activeRepairStationId && !activeMissionId && !mapOpen && !cctvOpen && !upgradesOpen && !storyOpen && !doorPanelOpen && !ventPanelOpen && !helmOpen && !voyageOpen) {
          ev.preventDefault();
          sound.playClick();
          setInventoryOpen((open) => !open);
        } else if (key === 'u' && !activeRepairStationId && !activeMissionId && !mapOpen && !inventoryOpen && !cctvOpen && !storyOpen && !doorPanelOpen && !ventPanelOpen && !helmOpen && !voyageOpen) {
          ev.preventDefault();
          sound.playClick();
          setUpgradesOpen((open) => !open);
        } else if (key === 'b' && !activeRepairStationId && !activeMissionId && !mapOpen && !inventoryOpen && !upgradesOpen && !storyOpen && !doorPanelOpen && !ventPanelOpen && !helmOpen && !voyageOpen) {
          ev.preventDefault();
          sound.playClick();
          setCctvOpen((open) => !open);
        } else if (key === 'l' && !activeRepairStationId && !activeMissionId && !mapOpen && !inventoryOpen && !cctvOpen && !upgradesOpen && !doorPanelOpen && !ventPanelOpen && !helmOpen && !voyageOpen) {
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
        } else if (key === 'o' && noOverlay && !hud.selfIsDead && !hud.selfIsDowned && hud.nearAirlock) {
          ev.preventDefault();
          sound.playClick();
          netRef.current?.sendToggleAirlock();
        } else if (ev.key === ' ' && noOverlay && !hud.selfIsDead && !hud.selfIsDowned && hud.boardingActive) {
          ev.preventDefault();
          sound.unlock();
          sound.playSpray();
          netRef.current?.sendBoardingAttack();
        } else if (key === 'e' && noOverlay && !hud.selfIsDead) {
          if (hud.selfShipId === 'enemy' && hud.canSabotageRoom && hud.currentRoomId) {
            ev.preventDefault();
            sound.playHullImpact();
            netRef.current?.sendBoardingSabotage(hud.currentRoomId);
          } else if (hud.nearestRepairStationId) {
            ev.preventDefault();
            const stRoom = REPAIR_STATION_MAP.get(hud.nearestRepairStationId)?.roomId;
            const check = canJobRepair(hud.selfJob, stRoom);
            if (!check.ok) {
              showRepairToast(check.reason ?? 'Không đúng chuyên ngành sửa chữa!', 'rose');
            } else {
              sound.playRepairOpen();
              setActiveRepairStationId(hud.nearestRepairStationId);
            }
          }
        } else if (key === 'f' && !hud.selfIsDead) {
          if (diningShopOpen) {
            ev.preventDefault();
            setDiningShopOpen(false);
          } else if (noOverlay) {
            if (hud.selfShipId === 'enemy' && hud.canLootRoom && hud.currentRoomId) {
              ev.preventDefault();
              sound.playShieldCharge();
              netRef.current?.sendBoardingLoot(hud.currentRoomId);
            } else if (hud.nearestMissionId === 'mis_dining_cook' && hud.selfJob !== 'chef') {
              ev.preventDefault();
              sound.playClick();
              setDiningShopOpen(true);
            } else if (hud.nearestMissionId) {
              ev.preventDefault();
              const m = getMissionById(hud.nearestMissionId);
              const check = canJobDoMission(hud.selfJob, m?.roomId);
              if (!check.ok) {
                showRepairToast(check.reason ?? 'Không đúng chuyên ngành!', 'rose');
              } else {
                sound.playRepairOpen();
                setActiveMissionId(hud.nearestMissionId);
              }
            } else if (hud.currentRoomId === 'dining') {
              ev.preventDefault();
              sound.playClick();
              setDiningShopOpen(true);
            }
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
        } else if (key === 'v' && !activeRepairStationId && !activeMissionId && !mapOpen && !doorPanelOpen && !helmOpen && !voyageOpen && !hud.selfIsDead && canPlayerUseVent(selfRole, selfSubRole)) {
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
          setVoyageOpen(false);
          setPlanetOpen(false);
          setJobHallOpen(false);
          setDiningShopOpen(false);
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
    voyageOpen,
    planetOpen,
    jobHallOpen,
    diningShopOpen,
    selfRole,
    selfSubRole,
    selfId,
    selfVitals.isSleeping,
    gameMode,
    socialState,
    hud.players,
    hud.selfIsDead,
    hud.selfIsDowned,
    hud.selfJob,
    hud.selfCarryingDownedId,
    hud.currentRoomId,
    hud.nearAirlock,
    hud.selfShipId,
    hud.boardingActive,
    hud.canSabotageRoom,
    hud.canLootRoom,
    hud.nearestBreachId,
    hud.nearestRepairStationId,
    hud.nearestMissionId,
    hud.nearestSprayTarget,
    hud.nearestBodyToReport,
    hud.nearestKillTargetId,
    hud.nearestVentId,
    hud.nearestDownedId,
    hud.nearestDownedCarriers,
    hud.nearestDownedRoomId,
    handleOpenMap,
    handleOpenHelmFlight,
    handleWeldBreach,
    handleUseRestroom,
    handleToggleSleep,
    showRepairToast,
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

  const handleCreateRoom = (name: string, colorId: string, selectedMode: GameMode, settings?: RoomSettings, shipName?: string) => {
    sound.unlock();
    sound.playClick();
    const cleanShipName = (shipName ?? '').trim();
    localStorage.setItem('k8_name', name);
    localStorage.setItem('k8_ship_name', cleanShipName);
    localStorage.setItem('k8_color', colorId);
    setSavedProfile({ name, shipName: cleanShipName, color: colorId });
    if (auth.currentUser?.uid && cloudReadyRef.current) {
      const idSig = JSON.stringify({ n: name.trim(), s: cleanShipName, c: colorId });
      if (idSig !== lastSyncedIdentitySigRef.current) {
        void handleSaveIdentity({ displayName: name, shipName: cleanShipName, colorId });
      }
    }
    setErrorMessage(null);
    setConnecting(true);
    setGameMode(selectedMode);
    if (settings) setRoomSettings(settings);
    netRef.current?.joinSharedGalaxy(name, colorId, selectedMode, settings, shipName);
  };

  const handleJoinRoom = (code: string, name: string, colorId: string) => {
    sound.unlock();
    sound.playClick();
    localStorage.setItem('k8_name', name);
    localStorage.setItem('k8_color', colorId);
    setSavedProfile((prev) => ({ ...prev, name, color: colorId }));
    if (auth.currentUser?.uid && cloudReadyRef.current) {
      const idSig = JSON.stringify({ n: name.trim(), s: savedProfile.shipName, c: colorId });
      if (idSig !== lastSyncedIdentitySigRef.current) {
        void handleSaveIdentity({ displayName: name, shipName: savedProfile.shipName, colorId });
      }
    }
    setErrorMessage(null);
    setConnecting(true);
    netRef.current?.joinRoom(code, name, colorId);
  };

  const handleLeaveRoom = () => {
    sound.playClick();
    void flushCloudProgress();
    const uid = auth.currentUser?.uid;
    if (uid && emailVerified) {
      void updateMyFriendRoomCode(uid, '');
    }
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
    setVoyageOpen(false);
    setPlanetOpen(false);
    setJobHallOpen(false);
    setDiningShopOpen(false);
    setActiveRepairStationId(null);
    setActiveMissionId(null);
    setRepairRound(null);
    setHazards(null);
    setSocialState(null);
    setSelfRole('crew');
    setIsSurvivalSaboteur(false);
    setSelfSubRole('normal');
    setSelfSpecialty(null);
    setRoomSettings(null);
    setFellowImpostorIds([]);
    setGameMode('classic');
    setInventory([]);
    setRoomCode('');
    setChatMessages([]);
    setGalaxy(null);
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
    const stRoom = REPAIR_STATION_MAP.get(stationId)?.roomId;
    const check = canJobRepair(hud.selfJob, stRoom);
    if (!check.ok) {
      showRepairToast(check.reason ?? 'Không đúng chuyên ngành sửa chữa!', 'rose');
      return;
    }
    sound.unlock();
    sound.playRepairOpen();
    setActiveRepairStationId(stationId);
  }, [hud.selfJob, showRepairToast]);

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
    if (missionId === 'mis_dining_cook' && hud.selfJob !== 'chef') {
      sound.playClick();
      setDiningShopOpen(true);
      return;
    }
    const m = getMissionById(missionId);
    const check = canJobDoMission(hud.selfJob, m?.roomId);
    if (!check.ok) {
      showRepairToast(check.reason ?? 'Không đúng chuyên ngành!', 'rose');
      return;
    }
    sound.playRepairOpen();
    setActiveMissionId(missionId);
  }, [hud.selfJob, showRepairToast]);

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

  const handleVoyageAction = useCallback(
    (action: 'stabilize_storm' | 'rescue_sos' | 'claim_planet' | 'strike_boss' | 'boost_morale', bonusScore?: number) => {
      sound.unlock();
      sound.playClick();
      netRef.current?.sendVoyageAction(action, bonusScore);
    },
    []
  );

  const handleMerchantTrade = useCallback((offerId: string) => {
    sound.unlock();
    sound.playClick();
    netRef.current?.sendMerchantTrade(offerId);
  }, []);

  const handleSelectRoute = useCallback((route: CampaignRouteKind) => {
    sound.unlock();
    sound.playClick();
    netRef.current?.sendSelectRoute(route);
  }, []);

  const handleDroneAction = useCallback((action: 'build' | 'upgrade', kind: DroneKind) => {
    sound.unlock();
    sound.playClick();
    netRef.current?.sendDroneAction(action, kind);
  }, []);

  const handleSabotageCctv = useCallback(() => {
    sound.unlock();
    sound.playOutbreakAlert();
    netRef.current?.sendSabotageCctv();
  }, []);

  const handleLockSector = useCallback((rooms: RoomId[]) => {
    sound.unlock();
    sound.playClick();
    for (const r of rooms) {
      netRef.current?.sendToggleDoor(r, true);
    }
  }, []);

  const handleBuyPersonalUpgrade = useCallback((key: PersonalUpgradeKey | 'medkit') => {
    sound.unlock();
    sound.playClick();
    netRef.current?.sendBuyPersonalUpgrade(key);
  }, []);

  const handleAiCommand = useCallback((command: AiCommandKind) => {
    sound.unlock();
    sound.playPing();
    netRef.current?.sendAiCommand(command);
  }, []);

  const handleSaboteurBlackout = useCallback(() => {
    sound.unlock();
    sound.playOutbreakAlert();
    netRef.current?.sendSaboteurBlackout();
  }, []);

  const handleSaboteurDisguise = useCallback(() => {
    sound.unlock();
    sound.playVent();
    netRef.current?.sendSaboteurDisguise();
  }, []);

  const handleSaboteurDamage = useCallback(() => {
    sound.unlock();
    sound.playHullImpact();
    netRef.current?.sendSaboteurDamage();
  }, []);

  const handleOpenPlanetLanding = useCallback(() => {
    if (hud.selfIsDead) return;
    sound.unlock();
    sound.playShieldCharge();
    setVoyageOpen(false);
    setPlanetLandCount((c) => c + 1);
    setPlanetOpen(true);
  }, [hud.selfIsDead]);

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
          initialName={savedProfile.name}
          initialShipName={savedProfile.shipName}
          initialColorId={savedProfile.color}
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
          onOpenCareer={() => {
            sound.unlock();
            sound.playClick();
            setCareerOpen(true);
          }}
          onOpenAccount={() => {
            sound.unlock();
            sound.playClick();
            setAccountOpen(true);
          }}
          onOpenSocialHub={() => {
            sound.unlock();
            sound.playClick();
            setSocialHubOpen(true);
          }}
          dailyBadgeCount={
            (dailyState.streakClaimedToday ? 0 : 1) +
            dailyState.missions.filter((m) => !m.claimed && m.progress >= m.target).length
          }
          accountSignedIn={Boolean(authUser)}
          accountLabel={savedProfile.name || authUser?.displayName || null}
          careerCoins={careerProfile.coins}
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
            selfSubRole={selfSubRole}
            onOpenVoyage={() => {
              sound.unlock();
              sound.playClick();
              setVoyageOpen(true);
            }}
            onSabotageCctv={handleSabotageCctv}
            selfJob={hud.selfJob}
            selfCredits={hud.selfCredits}
            selfIsDowned={hud.selfIsDowned}
            nearestDownedId={hud.nearestDownedId}
            nearestDownedName={hud.nearestDownedName}
            nearestDownedRoomId={hud.nearestDownedRoomId}
            nearestDownedCarriers={hud.nearestDownedCarriers}
            selfCarryingDownedId={hud.selfCarryingDownedId}
            onOpenJobHall={() => {
              sound.unlock();
              sound.playClick();
              setJobHallOpen(true);
            }}
            onOpenDiningShop={() => {
              sound.unlock();
              sound.playClick();
              setDiningShopOpen(true);
            }}
            onUseRestroom={handleUseRestroom}
            onCarryDowned={(targetId) => {
              sound.unlock();
              sound.playClick();
              netRef.current?.sendCarryDowned(targetId);
            }}
            onDropDowned={(targetId) => {
              sound.unlock();
              sound.playClick();
              netRef.current?.sendDropDowned(targetId);
            }}
            onTreatDowned={(targetId) => {
              const check = canJobTreatDowned(hud.selfJob);
              if (!check.ok) {
                showRepairToast(check.reason ?? 'Chỉ Bác sĩ mới chữa trị được!', 'rose');
                return;
              }
              sound.unlock();
              sound.playClick();
              netRef.current?.sendTreatDowned(targetId);
            }}
            isSurvivalSaboteur={isSurvivalSaboteur}
            onAiCommand={handleAiCommand}
            onSaboteurBlackout={handleSaboteurBlackout}
            onSaboteurDisguise={handleSaboteurDisguise}
            onSaboteurDamage={handleSaboteurDamage}
            onLandPlanet={handleOpenPlanetLanding}
            onPerformCheckup={(targetId) => {
              sound.unlock();
              sound.playClick();
              netRef.current?.sendPerformCheckup(targetId);
            }}
            onTakeArmoryWeapon={(itemType) => {
              sound.unlock();
              sound.playClick();
              netRef.current?.sendTakeArmoryWeapon(itemType);
            }}
            onQuickEatRation={(itemId) => {
              handleUseItem(itemId);
            }}
            nearAirlock={hud.nearAirlock}
            selfShipId={hud.selfShipId}
            selfHp5={hud.selfHp5}
            boardingActive={hud.boardingActive}
            airlockOpen={hud.airlockOpen}
            enemyShipName={hud.enemyShipName}
            canSabotageRoom={hud.canSabotageRoom}
            canLootRoom={hud.canLootRoom}
            enemyAliveCount={hud.enemyAliveCount}
            enemyDownedCount={hud.enemyDownedCount}
            enemyHullHp={hud.enemyHullHp}
            enemyMaxHullHp={hud.enemyMaxHullHp}
            onToggleAirlock={() => {
              sound.unlock();
              sound.playClick();
              netRef.current?.sendToggleAirlock();
            }}
            onCrossAirlock={() => {
              sound.unlock();
              sound.playClick();
              netRef.current?.sendCrossAirlock();
            }}
            onBoardingAttack={() => {
              sound.unlock();
              sound.playSpray();
              netRef.current?.sendBoardingAttack();
            }}
            onBoardingSabotage={() => {
              if (!hud.currentRoomId) return;
              sound.unlock();
              sound.playHullImpact();
              netRef.current?.sendBoardingSabotage(hud.currentRoomId);
            }}
            onBoardingLoot={() => {
              if (!hud.currentRoomId) return;
              sound.unlock();
              sound.playShieldCharge();
              netRef.current?.sendBoardingLoot(hud.currentRoomId);
            }}
            onBoardingRetreat={() => {
              sound.unlock();
              sound.playRoundComplete();
              netRef.current?.sendBoardingRetreat();
            }}
            onSetSquadRole={(botId, role) => {
              sound.unlock();
              sound.playClick();
              netRef.current?.sendSetSquadRole(botId, role);
            }}
            onTransferCredits={(targetId, amount) => {
              sound.unlock();
              sound.playShieldCharge();
              netRef.current?.sendTransferCredits(targetId, amount);
            }}
            onDeployTactical={(kind) => {
              sound.unlock();
              sound.playClick();
              netRef.current?.sendDeployTactical(kind);
            }}
            onShipCaptureDecision={(choice) => {
              sound.unlock();
              sound.playRoundComplete();
              netRef.current?.sendShipCaptureDecision(choice);
            }}
            onCarryEnemyPrisoner={(enemyId) => {
              sound.unlock();
              sound.playClick();
              netRef.current?.sendCarryEnemyPrisoner(enemyId);
            }}
            onLockPrisonerBrig={() => {
              sound.unlock();
              sound.playRoundComplete();
              netRef.current?.sendLockPrisonerBrig();
            }}
            onRansomPrisoner={(prisonerId, choice) => {
              sound.unlock();
              sound.playShieldCharge();
              netRef.current?.sendRansomPrisoner(prisonerId, choice);
            }}
            onUpgradeArmory={(key) => {
              sound.unlock();
              sound.playShieldCharge();
              netRef.current?.sendUpgradeArmory(key);
            }}
            onStabilizeWeather={() => {
              sound.unlock();
              sound.playRoundComplete();
              netRef.current?.sendStabilizeWeather();
            }}
            onSpawnBossBattle={() => {
              sound.unlock();
              sound.playOutbreakAlert();
              netRef.current?.sendSpawnBossBattle();
            }}
            onTriggerCounterRaid={() => {
              sound.unlock();
              sound.playOutbreakAlert();
              netRef.current?.sendTriggerCounterRaid();
            }}
            onSetPerfMode={(perfMode) => {
              sound.unlock();
              sound.playClick();
              netRef.current?.sendSetPerfMode(perfMode);
            }}
          />

          {!anyOverlayOpen && (
            <MobileControls onMove={(x, y) => engineRef.current?.setJoystick(x, y)} />
          )}

          <Suspense fallback={null}>
            {!anyOverlayOpen && (
              <div className="pointer-events-none fixed bottom-3 left-1/2 z-30 flex -translate-x-1/2 flex-col items-center gap-1.5 px-2 max-w-[96vw]">
                {/* Active cabin fire suppression controls */}
                {(() => {
                  const fires = hazards?.fires ?? [];
                  if (fires.length === 0) return null;
                  const selfRoom = hud.currentRoomId;
                  const localFire = fires.find((f) => f.roomId === selfRoom) ?? fires[0];
                  return (
                    <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 rounded-xl border border-orange-400/60 bg-orange-950/90 px-2.5 py-1.5 shadow-lg backdrop-blur-sm">
                      <span className="text-[11px] font-bold text-orange-200">
                        🔥 {fires.length} đám cháy ({getRoomById(localFire.roomId)?.shortName ?? localFire.roomId})
                      </span>
                      <button
                        onClick={() => {
                          sound.unlock();
                          sound.playExtinguish();
                          netRef.current?.sendExtinguishFire(localFire.id, localFire.roomId);
                        }}
                        className="rounded-lg bg-amber-500 hover:bg-amber-400 px-2.5 py-1 text-[11px] font-bold text-slate-950 transition-colors"
                      >
                        🧯 Dập lửa
                      </button>
                      <button
                        onClick={() => {
                          sound.unlock();
                          sound.playExtinguish();
                          netRef.current?.sendVentRoomFire(localFire.roomId);
                        }}
                        className="rounded-lg border border-sky-400/60 bg-sky-900/80 hover:bg-sky-800 px-2.5 py-1 text-[11px] font-bold text-sky-100 transition-colors"
                      >
                        💨 Xả khí (-8% O₂)
                      </button>
                    </div>
                  );
                })()}

                {/* Boarding squad-wide tactic quick bar */}
                {hud.boardingActive && (
                  <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1 rounded-xl border border-rose-400/50 bg-slate-950/88 p-1 shadow-lg backdrop-blur-sm">
                    {(
                      [
                        { id: 'rally_bridge', label: '🛡️ Tập hợp cầu' },
                        { id: 'all_out', label: '⚔️ Tổng tấn công' },
                        { id: 'retreat_k8', label: '↩️ Rút về K-8' },
                        { id: 'auto', label: '🤖 Tự động' },
                      ] as { id: BoardingTactic; label: string }[]
                    ).map((opt) => {
                      const active = (hazards?.boarding?.tactic ?? 'auto') === opt.id;
                      return (
                        <button
                          key={opt.id}
                          onClick={() => {
                            sound.unlock();
                            sound.playRadioAlert('normal');
                            netRef.current?.sendSetBoardingTactic(opt.id);
                          }}
                          className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors ${
                            active
                              ? 'bg-rose-500 text-white shadow'
                              : 'text-slate-200 hover:bg-slate-800'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Compact quick access pill for revived Flight Combat only (keeps mobile clean) */}
                <div className="pointer-events-auto flex items-center gap-1.5">
                  <button
                    onClick={() => {
                      sound.unlock();
                      sound.playClick();
                      setHelmMode('flight');
                      setHelmOpen(true);
                    }}
                    className="rounded-full border border-cyan-400/45 bg-slate-950/85 hover:bg-cyan-950/80 px-3 py-1 text-[11px] font-bold text-cyan-200 shadow backdrop-blur-sm transition-colors"
                  >
                    🚀 Lái tàu chiến đấu
                  </button>
                  {hazards?.waveDefense?.active && (
                    <span className="rounded-full border border-indigo-400/60 bg-indigo-950/90 px-2.5 py-1 text-[11px] font-bold text-indigo-200 font-['JetBrains_Mono']">
                      🛡️ Đợt {hazards.waveDefense.wave}
                    </span>
                  )}
                </div>
              </div>
            )}

            {helmOpen && (
              <>
                <div className="fixed top-2 left-1/2 z-[60] flex max-w-[96vw] -translate-x-1/2 flex-wrap justify-center gap-1 rounded-full border border-cyan-500/40 bg-slate-950/95 p-1 shadow-xl backdrop-blur">
                  <button
                    onClick={() => setHelmMode('map')}
                    className={`rounded-full px-3 py-1 text-xs font-bold transition-colors ${
                      helmMode === 'map' ? 'bg-cyan-500 text-slate-950' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    🗺️ Bản đồ Không gian
                  </button>
                  <button
                    onClick={() => setHelmMode('flight')}
                    className={`rounded-full px-3 py-1 text-xs font-bold transition-colors ${
                      helmMode === 'flight' ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    🚀 Buồng lái Chiến đấu
                  </button>
                  <button
                    onClick={() => {
                      sound.unlock();
                      sound.playRadioAlert('high');
                      if (hazards?.waveDefense?.active) {
                        netRef.current?.sendStopWaveDefense();
                      } else {
                        netRef.current?.sendStartWaveDefense();
                      }
                    }}
                    className={`rounded-full px-3 py-1 text-xs font-bold transition-colors ${
                      hazards?.waveDefense?.active
                        ? 'bg-rose-600 text-white hover:bg-rose-500'
                        : 'bg-indigo-600/90 text-indigo-100 hover:bg-indigo-500'
                    }`}
                  >
                    {hazards?.waveDefense?.active
                      ? `🛡️ Tắt Đợt ${hazards.waveDefense.wave}`
                      : '🛡️ Thủ thành'}
                  </button>
                  <button
                    onClick={() => {
                      sound.unlock();
                      sound.playClick();
                      setBlackMarketOpen(true);
                    }}
                    className="rounded-full bg-fuchsia-600/85 px-3 py-1 text-xs font-bold text-white hover:bg-fuchsia-500"
                  >
                    🛒 Chợ Đen
                  </button>
                </div>

                {helmMode === 'flight' ? (
                  <HelmFlightModal
                    open={helmOpen}
                    onClose={() => setHelmOpen(false)}
                    players={hud.players}
                    selfId={selfId}
                    hazards={hazards}
                    onCombatEvent={(ev) => {
                      netRef.current?.sendHelmCombatEvent(ev.kind, ev.loot, ev.score);
                      if (ev.kind === 'asteroid_cleared') {
                        const laserBonus = (blackMarketRef.current.laser_mk2 ?? 0) * 3;
                        setCareerProfile((prev) =>
                          awardCareerProgress(prev, { asteroidsCleared: 1, rankPoints: 6 }, 8 + laserBonus)
                        );
                        setDailyState((prev) => advanceDailyMission(prev, 'asteroid', 1));
                      } else if (ev.kind === 'enemy_destroyed') {
                        const laserBonus = (blackMarketRef.current.laser_mk2 ?? 0) * 6;
                        setCareerProfile((prev) =>
                          awardCareerProgress(prev, { enemiesDefeated: 1, rankPoints: 15 }, 18 + laserBonus)
                        );
                        setDailyState((prev) => advanceDailyMission(prev, 'enemy', 1));
                      }
                    }}
                    onDockEnemyShip={(shipName, maxHullHp) => {
                      sound.unlock();
                      sound.playOutbreakAlert();
                      netRef.current?.sendDockEnemyShip(shipName, maxHullHp);
                      setHelmOpen(false);
                    }}
                    onSetEscortFormation={(formation) => {
                      sound.unlock();
                      sound.playClick();
                      netRef.current?.sendSetEscortFormation(formation);
                    }}
                    onUpgradeEscort={(escortId) => {
                      sound.unlock();
                      sound.playShieldCharge();
                      netRef.current?.sendUpgradeEscort(escortId);
                    }}
                    onSosRescued={(shipName) => {
                      sound.unlock();
                      sound.playRoundComplete();
                      netRef.current?.sendHelmSosRescued(shipName);
                      setCareerProfile((prev) =>
                        awardCareerProgress(prev, { survivorsRescued: 1, rankPoints: 15 }, 20)
                      );
                      setDailyState((prev) => advanceDailyMission(prev, 'rescue', 1));
                    }}
                  />
                ) : (
                  <SpaceMapModal
                    open={helmOpen}
                    onClose={() => setHelmOpen(false)}
                    galaxy={galaxy}
                    roomCode={roomCode}
                    hazards={hazards}
                    nowMs={nowMs}
                    isSharedServer={netRef.current?.getConnectionMode() === 'ws'}
                    credits={hud.players.find((p) => p.id === selfId)?.credits ?? 0}
                    onMoveTo={(x, y) => {
                      sound.unlock();
                      sound.playClick();
                      netRef.current?.sendGalaxyMove(x, y);
                    }}
                    onScanRadar={() => {
                      sound.unlock();
                      sound.playShieldCharge();
                      netRef.current?.sendGalaxyScan();
                    }}
                    onAttackTarget={(targetKind, targetId) => {
                      sound.unlock();
                      sound.playOutbreakAlert();
                      netRef.current?.sendGalaxyAttack(targetKind, targetId);
                      setHelmOpen(false);
                    }}
                    onSetEscortFormation={(formation) => {
                      sound.unlock();
                      sound.playClick();
                      netRef.current?.sendSetEscortFormation(formation);
                    }}
                    onRenameShip={(nextShipName) => {
                      sound.unlock();
                      sound.playClick();
                      localStorage.setItem('k8_ship_name', nextShipName);
                      setSavedProfile((prev) => ({ ...prev, shipName: nextShipName }));
                      netRef.current?.sendSetShipName(nextShipName);
                    }}
                    onSendGalaxyChat={(text) => {
                      sound.unlock();
                      sound.playClick();
                      netRef.current?.sendGalaxyChat(text);
                    }}
                    onAllianceAction={(action, opts) => {
                      sound.unlock();
                      sound.playClick();
                      netRef.current?.sendGalaxyAllianceAction(action, opts);
                    }}
                    onTrade={(targetShipCode, resourceKey) => {
                      sound.unlock();
                      sound.playClick();
                      netRef.current?.sendGalaxyTrade(targetShipCode, resourceKey);
                    }}
                    onUpgradeShip={(upgradeKind) => {
                      sound.unlock();
                      sound.playShieldCharge();
                      netRef.current?.sendGalaxyUpgradeShip(upgradeKind);
                    }}
                    onSetCosmetic={(cosmetic) => {
                      sound.unlock();
                      sound.playClick();
                      netRef.current?.sendGalaxySetCosmetic(cosmetic);
                    }}
                    onAssistAlly={(targetShipCode) => {
                      sound.unlock();
                      sound.playOutbreakAlert();
                      netRef.current?.sendGalaxyAssistAlly(targetShipCode);
                    }}
                    onSpawnWorldBoss={() => {
                      sound.unlock();
                      sound.playOutbreakAlert();
                      netRef.current?.sendGalaxySpawnWorldBoss();
                    }}
                  />
                )}
              </>
            )}

            {mapOpen && (
              <ShipMapModal
                open={mapOpen}
                onClose={() => setMapOpen(false)}
                players={hud.players}
                selfId={selfId}
                targetRoomId={hud.targetRoomId}
                repairRound={repairRound}
                hazards={hazards}
                isImpostor={selfRole === 'impostor' && gameMode === 'classic' && !hud.selfIsDead}
                selfShipId={hud.selfShipId}
                onSelectRoom={handleSelectRoom}
                onSendPing={handleSendPing}
              />
            )}

            {cctvOpen && (
              <CctvModal
                open={cctvOpen}
                onClose={() => setCctvOpen(false)}
                players={hud.players}
                hazards={hazards}
                nowMs={nowMs}
              />
            )}

            {upgradesOpen && (
              <ShipUpgradesModal
                open={upgradesOpen}
                onClose={() => setUpgradesOpen(false)}
                hazards={hazards}
                currentRoomId={hud.currentRoomId}
                selfIsDead={hud.selfIsDead}
                selfCredits={hud.selfCredits}
                personalUpgrades={hud.players.find((p) => p.id === selfId)?.personalUpgrades}
                onUpgradeShip={handleUpgradeShip}
                onPlaceDefense={handlePlaceDefense}
                onActivateFog={handleActivateFog}
                onBuyPersonalUpgrade={handleBuyPersonalUpgrade}
              />
            )}

            {inventoryOpen && (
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
            )}

            {voyageOpen && (
              <VoyageHubModal
                open={voyageOpen}
                onClose={() => setVoyageOpen(false)}
                hazards={hazards}
                players={hud.players}
                selfVitals={selfVitals}
                currentRoomId={hud.currentRoomId}
                selfIsDead={hud.selfIsDead}
                nowMs={nowMs}
                onVoyageAction={handleVoyageAction}
                onMerchantTrade={handleMerchantTrade}
                onSelectRoute={handleSelectRoute}
                onDroneAction={handleDroneAction}
                onLandPlanet={handleOpenPlanetLanding}
              />
            )}

            {planetOpen && (
              <PlanetLandingModal
                open={planetOpen}
                sectorIndex={(hazards?.voyage?.campaign?.sectorIndex ?? 0) + planetLandCount}
                gameMode={gameMode}
                onClose={() => {
                  setPlanetOpen(false);
                  netRef.current?.sendVoyageAction('claim_planet');
                }}
                onCollect={(payload) => {
                  sound.playShieldCharge();
                  netRef.current?.sendPlanetCollect(payload);
                }}
              />
            )}

            {jobHallOpen && (
              <JobHallModal
                open={jobHallOpen}
                currentJob={hud.selfJob}
                credits={hud.selfCredits}
                onSelectJob={(job: CrewJobId) => {
                  sound.unlock();
                  sound.playClick();
                  netRef.current?.sendSelectJob(job);
                }}
                onClose={() => setJobHallOpen(false)}
              />
            )}

            {diningShopOpen && (
              <DiningShopModal
                open={diningShopOpen}
                credits={hud.selfCredits}
                selfJob={hud.selfJob}
                selfVitals={selfVitals}
                currentRoomId={hud.currentRoomId}
                resources={hazards?.resources}
                onBuyFood={(itemId) => {
                  sound.unlock();
                  sound.playClick();
                  netRef.current?.sendBuyFood(itemId);
                }}
                onChefCook={() => {
                  sound.unlock();
                  sound.playClick();
                  netRef.current?.sendMissionComplete('mis_dining_cook');
                }}
                onClose={() => setDiningShopOpen(false)}
              />
            )}

            {selfRole === 'impostor' && !hud.selfIsDead && doorPanelOpen && (
              <DoorControlModal
                open={doorPanelOpen}
                doorLocks={socialState?.doorLocks ?? {}}
                nowMs={nowMs}
                powerOutage={Boolean(hazards?.powerOutage)}
                cctvCooldownSec={Math.max(
                  0,
                  Math.ceil(((hazards?.voyage?.cctvSabotageCooldownUntil ?? 0) - nowMs) / 1000)
                )}
                onToggleDoor={handleToggleDoor}
                onLockSector={handleLockSector}
                onSabotageCctv={handleSabotageCctv}
                onClose={() => setDoorPanelOpen(false)}
              />
            )}

            {canPlayerUseVent(selfRole, selfSubRole) && !hud.selfIsDead && ventPanelOpen && Boolean(hud.nearestVentId) && (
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
                bonusCoinsAwarded={matchBonusCoins}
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
          </Suspense>
        </>
      )}

      {storyOpen && (
        <Suspense fallback={null}>
          <StoryCodexModal
            open={storyOpen}
            onClose={() => setStoryOpen(false)}
            unlockedLogIds={unlockedLogIds}
          />
        </Suspense>
      )}

      {careerOpen && (
        <Suspense fallback={null}>
          <CareerModal
            open={careerOpen}
            onClose={() => setCareerOpen(false)}
            profile={careerProfile}
            waveDefenseActive={hazards?.waveDefense?.active}
            waveDefenseWave={hazards?.waveDefense?.wave}
            onToggleWaveDefense={
              phase === 'playing'
                ? () => {
                    sound.unlock();
                    sound.playRadioAlert('high');
                    if (hazards?.waveDefense?.active) {
                      netRef.current?.sendStopWaveDefense();
                    } else {
                      netRef.current?.sendStartWaveDefense();
                    }
                  }
                : undefined
            }
            onPurchaseOrEquip={(category, id) => {
              sound.unlock();
              const res = purchaseOrEquipCosmetic(careerProfile, category, id);
              if (!res.ok) {
                sound.playRepairError();
                setErrorMessage(res.reason ?? 'Không đủ xu vinh danh.');
                setTimeout(() => setErrorMessage(null), 2600);
                return;
              }
              sound.playMedalUnlock();
              setCareerProfile(res.profile);
              void flushCloudProgress(res.profile, unlockedLogsRef.current);
              if (phase === 'playing') {
                netRef.current?.sendSetCosmeticLoadout({
                  petId: res.profile.equippedPet,
                  trailId: res.profile.equippedTrail,
                  suitSkinId: res.profile.equippedSkin,
                });
              }
            }}
          />
        </Suspense>
      )}

      {accountOpen && (
        <Suspense fallback={null}>
          <AccountModal
            open={accountOpen}
            onClose={() => setAccountOpen(false)}
            authReady={authReady}
            user={authUser}
            emailVerified={emailVerified}
            needsOnboarding={needsOnboarding}
            loading={accountLoading}
            syncStatus={syncStatus}
            dirtySync={dirtySync}
            errorMessage={accountError}
            noticeMessage={accountNotice}
            initialName={savedProfile.name}
            initialShipName={savedProfile.shipName}
            initialColorId={savedProfile.color}
            careerProfile={careerProfile}
            unlockedLogCount={unlockedLogIds.length}
            onGoogleSignIn={() => void handleGoogleSignIn()}
            onEmailSignIn={(email, password) => void handleEmailSignIn(email, password)}
            onEmailSignUp={(email, password) => void handleEmailSignUp(email, password)}
            onPasswordReset={(email) => void handlePasswordReset(email)}
            onResendVerification={() => void handleResendVerification()}
            onRefreshVerification={() => void handleRefreshVerification()}
            onCompleteOnboarding={(draft) => void handleCompleteOnboarding(draft)}
            onSaveIdentity={(draft) => void handleSaveIdentity(draft)}
            onSyncNow={() => void flushCloudProgress()}
            onSignOut={() => void handleSignOut()}
            onDeleteAccountData={() => void handleDeleteAccountData()}
          />
        </Suspense>
      )}

      {socialHubOpen && (
        <Suspense fallback={null}>
          <SocialHubModal
            open={socialHubOpen}
            onClose={() => setSocialHubOpen(false)}
            user={authUser}
            emailVerified={emailVerified}
            identity={{
              displayName: savedProfile.name || 'Phi hành gia',
              shipName: savedProfile.shipName,
              colorId: savedProfile.color,
            }}
            careerProfile={careerProfile}
            dailyState={dailyState}
            onClaimDailyStreak={() => {
              sound.unlock();
              const res = claimDailyStreak(dailyState);
              if (res.coins > 0) {
                setDailyState(res.state);
                setCareerProfile((prev) => {
                  const next = awardCareerProgress(prev, { rankPoints: 10 }, res.coins);
                  void flushCloudProgress(next, unlockedLogsRef.current);
                  return next;
                });
                sound.playMedalUnlock();
              }
            }}
            onClaimDailyMission={(missionId) => {
              sound.unlock();
              const res = claimDailyMission(dailyState, missionId);
              if (res.coins > 0) {
                setDailyState(res.state);
                setCareerProfile((prev) => {
                  const next = awardCareerProgress(prev, { rankPoints: 15 }, res.coins);
                  void flushCloudProgress(next, unlockedLogsRef.current);
                  return next;
                });
                sound.playMedalUnlock();
              }
            }}
            onOpenAccount={() => setAccountOpen(true)}
            onJoinFriendRoom={(targetCode) => {
              handleJoinRoom(targetCode, savedProfile.name || 'Phi hành gia', savedProfile.color);
            }}
          />
        </Suspense>
      )}

      {blackMarketOpen && (
        <Suspense fallback={null}>
          <BlackMarketModal
            open={blackMarketOpen}
            onClose={() => setBlackMarketOpen(false)}
            coins={careerProfile.coins}
            levels={blackMarketLevels}
            onUpgrade={(key: BlackMarketKey) => {
              sound.unlock();
              const lv = blackMarketLevels[key] ?? 0;
              if (lv >= 3) return;
              const cost = getBlackMarketCost(key, lv);
              if (careerProfile.coins < cost) {
                sound.playRepairError();
                return;
              }
              const nextLevels: BlackMarketLevels = { ...blackMarketLevels, [key]: lv + 1 };
              saveBlackMarketLevels(nextLevels);
              setBlackMarketLevels(nextLevels);
              setCareerProfile((prev) => {
                const next: CareerProfile = { ...prev, coins: Math.max(0, prev.coins - cost) };
                saveCareerProfile(next);
                void flushCloudProgress(next, unlockedLogsRef.current);
                return next;
              });
              sound.playMedalUnlock();
            }}
          />
        </Suspense>
      )}
    </main>
  );
}
