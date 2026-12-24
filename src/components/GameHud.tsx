import { memo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Backpack,
  BookOpen,
  Bot,
  Briefcase,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Coins,
  Compass,
  Eye,
  EyeOff,
  Flame,
  HeartPulse,
  Copy,
  DoorClosed,
  Lock,
  VideoOff,
  LogIn,
  LogOut,
  Map as MapIcon,
  Megaphone,
  MessageSquare,
  Moon,
  Navigation,
  Send,
  Shield,
  Skull,
  Smile,
  Sparkles,
  SprayCan,
  Stethoscope,
  Sun,
  Sunset,
  Swords,
  Users,
  UtensilsCrossed,
  Volume2,
  VolumeX,
  Wrench,
  X,
  Zap,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  MIN_SLEEP_HOURS_PER_DAY,
  formatDayClock,
  getDayNightPhaseLabel,
  getSleepDebtHours,
  getSleepHoursToday,
  isPlayerFatigued,
  isSleepRoom,
} from '../shared/dayNight';
import { CREW_SPECIALTY_META } from '../shared/enhancements';
import {
  AI_COMMAND_LIST,
  ARMORY_WEAPON_RACK,
  CHECKUP_DOCTOR_PAY,
  CHECKUP_RANGE,
  isCheckupDue,
  type AiCommandKind,
} from '../shared/features';
import { INVENTORY_MAX_SLOTS, ITEM_CATALOG, getBestAntiZombieWeapon } from '../shared/inventory';
import {
  INITIAL_CREDITS,
  canJobDoMission,
  canJobRepair,
  canJobTreatDowned,
  canJobWeldBreach,
  getJobMeta,
} from '../shared/jobs';
import { FAULT_TYPE_META } from '../shared/repairs';
import { BLADDER_URGENT_THRESHOLD, getBladderValue } from '../shared/shipHazards';
import { getRoomById } from '../shared/shipLayout';
import {
  SUB_ROLE_META,
  canPlayerUseVent,
  canSabotageCctv,
  getMoraleValue,
} from '../shared/voyageSystems';
import {
  ARMORY_UPGRADE_CATALOG,
  ARMORY_UPGRADE_KEYS,
  BOSS_BATTLESHIP_WINS_UNLOCK,
  BRIDGE_CAPTURE_SECONDS,
  PRISONER_RANSOM_OPTIONS,
  SQUAD_ROLE_META,
  cycleSquadRole,
  getArmoryUpgradeCost,
  isNearBrigZone,
} from '../shared/tacticalBoarding';
import {
  PRISONER_RECRUIT_COST,
  getRankForPoints,
} from '../shared/crewProgress';
import {
  EMOTES,
  MAX_PLAYERS_PER_ROOM,
  SUIT_COLORS,
  type ActiveRepairTask,
  type ArmoryUpgrades,
  type BoardingSquadRole,
  type ChatMessage,
  type CrewJobId,
  type CrewSpecialty,
  type DeadBody,
  type EmoteId,
  type GameMode,
  type InventoryItem,
  type PlayerRole,
  type PlayerState,
  type PlayerVitals,
  type RepairRoundState,
  type RoomId,
  type RoomMissionDef,
  type ShipHazardState,
  type SocialState,
  type SubRole,
  type TacticalDeployableKind,
} from '../shared/types';
import { MinimapCanvas } from './MinimapCanvas';
import { RepairAlertBoard } from './RepairAlertBoard';

interface GameHudProps {
  roomCode: string;
  currentLocationName: string;
  currentRoomRole: string;
  players: PlayerState[];
  selfId: string;
  role: PlayerRole;
  selfIsDead: boolean;
  socialState: SocialState | null;
  fellowImpostorIds: Set<string>;
  chatMessages: ChatMessage[];
  targetRoomId: RoomId | null;
  repairRound: RepairRoundState | null;
  hazards: ShipHazardState | null;
  nowMs: number;
  nearestRepairTask: ActiveRepairTask | null;
  nearestMission: RoomMissionDef | null;
  nearestSprayTarget?: { kind: 'nest' | 'zombie'; id: string; label: string } | null;
  nearestKillTargetId: string | null;
  nearestKillTargetName: string | null;
  nearestBodyToReport: DeadBody | null;
  selfVitals?: PlayerVitals | null;
  repairToast: string | null;
  toastTone?: 'emerald' | 'cyan' | 'rose' | 'sky';
  muted: boolean;
  onToggleMute: () => void;
  onOpenMap: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onSendEmote: (emote: EmoteId) => void;
  onSendChat: (text: string) => void;
  onLeaveRoom: () => void;
  onOpenRepair: (stationId: string) => void;
  onOpenMission: (missionId: string) => void;
  onSprayAntivirus?: (targetKind: 'nest' | 'zombie', targetId: string) => void;
  onNavigateToRoom: (roomId: RoomId) => void;
  onKill: (targetId: string) => void;
  onOpenDoorPanel: () => void;
  onTriggerEmergency: () => void;
  onReportBody: (bodyId: string) => void;
  nearestVentId?: string | null;
  onOpenVentPanel?: () => void;
  gameMode?: GameMode;
  inventory?: InventoryItem[];
  onOpenInventory?: () => void;
  selfSpecialty?: CrewSpecialty | null;
  onOpenCctv?: () => void;
  onOpenUpgrades?: () => void;
  onOpenStory?: () => void;
  hasNewStoryLog?: boolean;
  currentRoomId?: RoomId | null;
  faultsRevealed?: boolean;
  nearestBreachId?: string | null;
  onWeldBreach?: (breachId: string) => void;
  onOpenHelmFlight?: () => void;
  onToggleSleep?: () => void;
  selfSubRole?: SubRole;
  onOpenVoyage?: () => void;
  onSabotageCctv?: () => void;
  selfJob?: CrewJobId;
  selfCredits?: number;
  selfIsDowned?: boolean;
  nearestDownedId?: string | null;
  nearestDownedName?: string | null;
  nearestDownedRoomId?: RoomId | null;
  nearestDownedCarriers?: number;
  selfCarryingDownedId?: string | null;
  onOpenJobHall?: () => void;
  onOpenDiningShop?: () => void;
  onUseRestroom?: () => void;
  onCarryDowned?: (targetId: string) => void;
  onDropDowned?: (targetId?: string) => void;
  onTreatDowned?: (targetId: string) => void;
  isSurvivalSaboteur?: boolean;
  onAiCommand?: (command: AiCommandKind) => void;
  onSaboteurBlackout?: () => void;
  onSaboteurDisguise?: () => void;
  onSaboteurDamage?: () => void;
  onLandPlanet?: () => void;
  onPerformCheckup?: (targetId: string) => void;
  onTakeArmoryWeapon?: (itemType: 'laser_rifle' | 'plasma_sprayer' | 'nano_shield') => void;
  onQuickEatRation?: (itemId: string) => void;
  nearAirlock?: boolean;
  selfShipId?: 'k8' | 'enemy';
  selfHp5?: number;
  boardingActive?: boolean;
  airlockOpen?: boolean;
  enemyShipName?: string | null;
  canSabotageRoom?: boolean;
  canLootRoom?: boolean;
  enemyAliveCount?: number;
  enemyDownedCount?: number;
  enemyHullHp?: number;
  enemyMaxHullHp?: number;
  onToggleAirlock?: () => void;
  onCrossAirlock?: () => void;
  onBoardingAttack?: () => void;
  onBoardingSabotage?: () => void;
  onBoardingLoot?: () => void;
  onBoardingRetreat?: () => void;
  onSetSquadRole?: (botId: string, role: BoardingSquadRole) => void;
  onDeployTactical?: (kind: TacticalDeployableKind) => void;
  onShipCaptureDecision?: (choice: 'salvage' | 'escort') => void;
  onCarryEnemyPrisoner?: (enemyId?: string) => void;
  onLockPrisonerBrig?: () => void;
  onRansomPrisoner?: (prisonerId: string, choice: 'credits' | 'supplies' | 'intel' | 'recruit') => void;
  onUpgradeArmory?: (key: keyof ArmoryUpgrades) => void;
  onStabilizeWeather?: () => void;
  onSpawnBossBattle?: () => void;
  onTriggerCounterRaid?: () => void;
  onSetPerfMode?: (perfMode: 'normal' | 'eco') => void;
  onTransferCredits?: (targetId: string, amount: number) => void;
}

const SUIT_MAP = new Map(SUIT_COLORS.map((c) => [c.id, c.primary]));

export const GameHud = memo(function GameHud({
  roomCode,
  currentLocationName,
  currentRoomRole,
  players,
  selfId,
  role,
  selfIsDead,
  socialState,
  fellowImpostorIds,
  chatMessages,
  targetRoomId,
  repairRound,
  hazards,
  nowMs,
  nearestRepairTask,
  nearestMission,
  nearestSprayTarget,
  nearestKillTargetId,
  nearestKillTargetName,
  nearestBodyToReport,
  selfVitals,
  repairToast,
  toastTone = 'emerald',
  muted,
  onToggleMute,
  onOpenMap,
  onZoomIn,
  onZoomOut,
  onSendEmote,
  onSendChat,
  onLeaveRoom,
  onOpenRepair,
  onOpenMission,
  onSprayAntivirus,
  onNavigateToRoom,
  onKill,
  onOpenDoorPanel,
  onTriggerEmergency,
  onReportBody,
  nearestVentId,
  onOpenVentPanel,
  gameMode = 'classic',
  inventory = [],
  onOpenInventory,
  selfSpecialty = null,
  onOpenCctv,
  onOpenUpgrades,
  onOpenStory,
  hasNewStoryLog = false,
  currentRoomId = null,
  faultsRevealed = true,
  nearestBreachId = null,
  onWeldBreach,
  onOpenHelmFlight,
  onToggleSleep,
  selfSubRole = 'normal',
  onOpenVoyage,
  onSabotageCctv,
  selfJob,
  selfCredits = INITIAL_CREDITS,
  selfIsDowned = false,
  nearestDownedId = null,
  nearestDownedName = null,
  nearestDownedRoomId = null,
  nearestDownedCarriers = 0,
  selfCarryingDownedId = null,
  onOpenJobHall,
  onOpenDiningShop,
  onUseRestroom,
  onCarryDowned,
  onDropDowned,
  onTreatDowned,
  isSurvivalSaboteur = false,
  onAiCommand,
  onSaboteurBlackout,
  onSaboteurDisguise,
  onSaboteurDamage,
  onLandPlanet,
  onPerformCheckup,
  onTakeArmoryWeapon,
  onQuickEatRation,
  nearAirlock = false,
  selfShipId = 'k8',
  selfHp5 = 10,
  boardingActive = false,
  airlockOpen = false,
  enemyShipName = null,
  canSabotageRoom = false,
  canLootRoom = false,
  enemyAliveCount = 0,
  enemyDownedCount = 0,
  enemyHullHp = 0,
  enemyMaxHullHp = 0,
  onToggleAirlock,
  onCrossAirlock,
  onBoardingAttack,
  onBoardingSabotage,
  onBoardingLoot,
  onBoardingRetreat,
  onSetSquadRole,
  onDeployTactical,
  onShipCaptureDecision,
  onCarryEnemyPrisoner,
  onLockPrisonerBrig,
  onRansomPrisoner,
  onUpgradeArmory,
  onStabilizeWeather,
  onSpawnBossBattle,
  onTriggerCounterRaid,
  onSetPerfMode,
  onTransferCredits,
}: GameHudProps) {
  const [panel, setPanel] = useState<'none' | 'crew' | 'chat'>('none');
  const [dismissedReportId, setDismissedReportId] = useState<string | null>(null);
  const [quickMenu, setQuickMenu] = useState<'none' | 'shift' | 'ai' | 'checkup' | 'armory'>('none');
  const [emotesOpen, setEmotesOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [copied, setCopied] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileStatusOpen, setMobileStatusOpen] = useState(false);
  const [mobileResourcesOpen, setMobileResourcesOpen] = useState(false);
  const [mobileTacticalOpen, setMobileTacticalOpen] = useState(false);
  const [boardingDetailsOpen, setBoardingDetailsOpen] = useState(false);
  const [mobilePrisonersOpen, setMobilePrisonersOpen] = useState(false);
  const [mobileVitalsOpen, setMobileVitalsOpen] = useState(false);
  const [hudHidden, setHudHidden] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('k8_hud_hidden') === '1';
    } catch {
      return false;
    }
  });
  const toggleHudHidden = () => {
    setHudHidden((prev) => {
      const next = !prev;
      if (next) {
        setPanel('none');
        setQuickMenu('none');
        setEmotesOpen(false);
        setMobileMenuOpen(false);
        setMobileStatusOpen(false);
        setBoardingDetailsOpen(false);
        setMobileTacticalOpen(false);
      }
      try {
        window.localStorage.setItem('k8_hud_hidden', next ? '1' : '0');
      } catch {
        // ignore storage failures
      }
      return next;
    });
  };

  const isImpostor = role === 'impostor' && gameMode === 'classic';
  const isAnySaboteur = isImpostor || (isSurvivalSaboteur && gameMode === 'survival');
  const canVent = canPlayerUseVent(role, selfSubRole) && (gameMode === 'classic' || isImpostor);
  const cctvSabCheck = canSabotageCctv(role, selfSubRole, Boolean(hazards?.powerOutage), hazards?.voyage, nowMs);
  const hasVoyageAlert = Boolean(
    (hazards?.voyage?.activeEvent && !hazards.voyage.activeEvent.resolved && nowMs < hazards.voyage.activeEvent.expiresAt) ||
      hazards?.voyage?.campaign?.bossActive ||
      hazards?.voyage?.campaign?.planetStopAvailable
  );
  const moraleVal = getMoraleValue(selfVitals);
  const bladderVal = getBladderValue(selfVitals);
  const selfPlayer = players.find((p) => p.id === selfId);
  const activeCombo =
    selfPlayer && (selfPlayer.missionCombo ?? 0) >= 2 && (selfPlayer.comboExpiresAt ?? 0) > nowMs
      ? selfPlayer.missionCombo ?? 0
      : 0;
  const effectiveSpecialty = selfSpecialty ?? selfPlayer?.specialty ?? null;
  const effectiveJob = selfJob ?? selfPlayer?.job;
  const activeBoarding = hazards?.boarding ?? null;
  const enemySurrendered = Boolean(
    boardingActive && (activeBoarding?.enemyShip?.surrendered || activeBoarding?.phase === 'surrendered')
  );
  const isBossBattle = Boolean(
    boardingActive && (activeBoarding?.isBossBattle || activeBoarding?.enemyShip?.isBoss)
  );
  const bridgeCaptureSec = activeBoarding?.bridgeCaptureProgress ?? 0;
  const activeWeather =
    activeBoarding?.weather && !activeBoarding.weather.resolved && nowMs < activeBoarding.weather.endsAt
      ? activeBoarding.weather
      : null;
  const friendlyBoarders = boardingActive
    ? players.filter((p) => p.isBot && !p.isDead)
    : [];
  const mineCount = inventory.filter((i) => i.type === 'laser_mine' && i.durability > 0).length;
  const smokeCount = inventory.filter((i) => i.type === 'smoke_bomb' && i.durability > 0).length;
  const prisoners = hazards?.prisoners ?? [];
  const boardingWins = hazards?.boardingWins ?? 0;
  const escortCount = hazards?.escortFleet?.length ?? 0;
  const carryingEnemyId = selfPlayer?.carryingEnemyId ?? null;
  const nearBrig = selfPlayer ? isNearBrigZone(selfPlayer.x, selfPlayer.y, selfPlayer.shipId ?? 'k8') : false;
  const nearDownedEnemy =
    boardingActive && selfPlayer && !carryingEnemyId
      ? activeBoarding?.enemyShip?.crew.find(
          (en) =>
            en.isDowned &&
            !en.inBrig &&
            !en.capturedByPlayerId &&
            en.shipId === (selfPlayer.shipId ?? 'k8') &&
            Math.hypot(en.x - selfPlayer.x, en.y - selfPlayer.y) <= 95
        ) ?? null
      : null;
  const armoryUpgrades = selfPlayer?.armoryUpgrades;
  const shipResources = hazards?.resources;
  const perfMode = hazards?.settings?.perfMode ?? 'normal';
  const counterRaidThreat = hazards?.counterRaidThreat ?? 0;
  const battleReport =
    !boardingActive &&
    activeBoarding?.lastBattleReport &&
    activeBoarding.lastBattleReport.id !== dismissedReportId
      ? activeBoarding.lastBattleReport
      : null;
  const selfJobMeta = getJobMeta(effectiveJob);
  const isMedic = (effectiveSpecialty === 'medic' || effectiveJob === 'doctor') && !isImpostor;
  const equippedWeapon = getBestAntiZombieWeapon(inventory);
  const hasWeaponOrSpray = Boolean(equippedWeapon) || (selfVitals?.antivirusCharges ?? 0) > 0;
  const zombiePrepActive =
    gameMode === 'zombie' &&
    Boolean(hazards?.outbreak?.prepEndsAt) &&
    !hazards?.outbreak?.started;
  const zombiePrepLeftSec = zombiePrepActive && hazards?.outbreak?.prepEndsAt
    ? Math.max(0, Math.ceil((hazards.outbreak.prepEndsAt - nowMs) / 1000))
    : 0;
  const maxNestLevel = hazards?.outbreak?.nests?.reduce((m, n) => Math.max(m, n.level ?? 1), 0) ?? 0;
  const killCooldownUntil = socialState?.killCooldowns[selfId] ?? 0;
  const killCooldownSec = Math.max(0, Math.ceil((killCooldownUntil - nowMs) / 1000));
  const blackoutCooldownSec = Math.max(0, Math.ceil(((socialState?.blackoutCooldowns?.[selfId] ?? 0) - nowMs) / 1000));
  const disguiseCooldownSec = Math.max(0, Math.ceil(((socialState?.disguiseCooldowns?.[selfId] ?? 0) - nowMs) / 1000));
  const damageCooldownSec = Math.max(0, Math.ceil(((socialState?.damageCooldowns?.[selfId] ?? 0) - nowMs) / 1000));
  const disguisedSecLeft = Math.max(0, Math.ceil(((selfPlayer?.disguisedUntil ?? 0) - nowMs) / 1000));
  const shiftGoals = selfPlayer?.shiftGoals ?? [];
  const claimedShiftCount = shiftGoals.filter((g) => g.claimed).length;
  const unfixedTaskCount =
    repairRound?.status === 'active'
      ? repairRound.tasks.reduce((acc, t) => acc + (t.fixed ? 0 : 1), 0)
      : 0;
  const enemyShipCrewCount = boardingActive
    ? players.reduce((acc, p) => acc + (!p.isDead && p.shipId === 'enemy' ? 1 : 0), 0)
    : 0;
  const openQuickMenu = (next: 'shift' | 'ai' | 'checkup' | 'armory') => {
    setMobileMenuOpen(false);
    setPanel('none');
    setQuickMenu((m) => (m === next ? 'none' : next));
  };
  const openPanel = (next: 'crew' | 'chat') => {
    setMobileMenuOpen(false);
    setQuickMenu('none');
    setPanel((p) => (p === next ? 'none' : next));
  };
  const isDoctorJob = effectiveJob === 'doctor' && !isImpostor;
  const dueCheckupPatients = isDoctorJob
    ? players.filter((p) => {
        if (p.id === selfId || p.isDead || p.isDowned) return false;
        const hp = p.vitals?.hp ?? 100;
        const injured = hp < 100 || (typeof p.hp5 === 'number' && p.hp5 < 10);
        return injured || isCheckupDue(p.nextCheckupAt, nowMs);
      })
    : [];
  const nearestCheckupPatient =
    isDoctorJob && selfPlayer
      ? dueCheckupPatients
          .map((p) => ({
            player: p,
            dist: Math.hypot(p.x - selfPlayer.x, p.y - selfPlayer.y),
            bothInMedbay: currentRoomId === 'medbay' && p.roomId === 'medbay',
          }))
          .filter((x) => x.dist <= CHECKUP_RANGE || x.bothInMedbay)
          .sort((a, b) => a.dist - b.dist)[0]?.player ?? null
      : null;
  const portableRationItem = inventory.find((it) => it.type === 'ration_pack' && it.durability > 0) ?? null;
  const emergencyCooldownUntil = socialState?.emergencyCooldownUntil ?? 0;
  const emergencyCooldownSec = Math.max(0, Math.ceil((emergencyCooldownUntil - nowMs) / 1000));
  const emergencyActive = Boolean(socialState?.emergency?.active);
  const emergencyLeftSec =
    socialState?.emergency?.active
      ? Math.max(0, Math.ceil((socialState.emergency.endsAt - nowMs) / 1000))
      : 0;
  const ejection =
    socialState?.lastEjection && nowMs < socialState.lastEjection.displayUntil
      ? socialState.lastEjection
      : null;

  const handleCopyInvite = async () => {
    const url = `${window.location.origin}${window.location.pathname}?room=${roomCode}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleSubmitChat = (e: FormEvent) => {
    e.preventDefault();
    const t = draft.trim();
    if (!t) return;
    onSendChat(t);
    setDraft('');
  };

  return (
    <div
      className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-2 sm:p-4"
      style={{
        paddingTop: 'max(0.5rem, env(safe-area-inset-top))',
        paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))',
        paddingLeft: 'max(0.5rem, env(safe-area-inset-left))',
        paddingRight: 'max(0.5rem, env(safe-area-inset-right))',
      }}
    >
      {/* Top Row: Compact Location Left + Minimap & Utility Buttons Right */}
      <div className="flex flex-wrap items-start justify-between gap-1.5 sm:flex-nowrap sm:gap-2">
        {/* Top-Left: Current Room + Room Code */}
        {!hudHidden ? (
        <div className="pointer-events-auto hud-surface flex min-w-0 max-w-full flex-col gap-0.5 rounded-lg px-2 py-1 sm:max-w-xs sm:px-3.5 sm:py-2.5">
          <div className="flex items-baseline justify-between gap-2">
            <span
              data-testid="current-room"
              className="font-display truncate text-xs font-bold tracking-wide text-white sm:text-base"
            >
              {currentLocationName}
            </span>
          </div>
          <p className="hidden truncate text-[11px] text-slate-300 sm:block">{currentRoomRole}</p>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-300">
            <span className="hidden text-slate-400 sm:inline">Mã phòng</span>
            <span data-testid="room-code" className="font-mono-num font-bold tracking-wider text-[#7dd3fc]">
              {roomCode}
            </span>
            <button
              type="button"
              onClick={handleCopyInvite}
              aria-label="Sao chép đường dẫn mời bạn"
              className="flex h-7 w-7 items-center justify-center rounded text-slate-300 hover:bg-slate-700/70 hover:text-white sm:h-6 sm:w-6"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            </button>
            <span
              data-testid="role-badge"
              className={`ml-auto flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-bold ${
                selfIsDead
                  ? 'border-sky-400/50 bg-sky-950/75 text-sky-200'
                  : isImpostor
                  ? 'border-rose-400/60 bg-rose-950/80 text-rose-200'
                  : 'border-emerald-400/50 bg-emerald-950/70 text-emerald-200'
              }`}
            >
              {selfIsDead ? (
                <>
                  <Skull className="h-3 w-3" /> Đã bị loại
                </>
              ) : isImpostor ? (
                <>
                  <Skull className="h-3 w-3" /> Sát nhân
                </>
              ) : isSurvivalSaboteur && gameMode === 'survival' ? (
                <>
                  <EyeOff className="h-3 w-3 text-rose-300" /> <span className="text-rose-200">Kẻ phá hoại</span>
                </>
              ) : (
                'Phi hành đoàn'
              )}
            </span>
            {effectiveSpecialty && !isImpostor && gameMode === 'classic' && (
              <span
                className="rounded border px-1.5 py-0.5 text-[10px] font-bold"
                style={{
                  borderColor: `${CREW_SPECIALTY_META[effectiveSpecialty].color}80`,
                  color: CREW_SPECIALTY_META[effectiveSpecialty].color,
                  backgroundColor: 'rgba(15,23,42,0.75)',
                }}
                title={CREW_SPECIALTY_META[effectiveSpecialty].desc}
              >
                {CREW_SPECIALTY_META[effectiveSpecialty].name}
              </span>
            )}
            {selfSubRole !== 'normal' && !isImpostor && gameMode === 'classic' && (
              <span
                className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${SUB_ROLE_META[selfSubRole].badgeClass}`}
                title={SUB_ROLE_META[selfSubRole].desc}
              >
                {SUB_ROLE_META[selfSubRole].name}
              </span>
            )}
            {activeCombo >= 2 && (
              <span className="font-mono-num rounded border border-amber-400/60 bg-amber-950/80 px-1.5 py-0.5 text-[10px] font-bold text-amber-200">
                Chuỗi x{activeCombo}
              </span>
            )}
            {gameMode !== 'classic' && (
              <span
                data-testid="mode-badge"
                className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${
                  gameMode === 'zombie'
                    ? 'border-lime-400/60 bg-lime-950/80 text-lime-200'
                    : 'border-cyan-400/60 bg-cyan-950/80 text-cyan-200'
                }`}
              >
                {gameMode === 'zombie' ? 'Đại dịch' : 'Cầm cự'}
              </span>
            )}
          </div>
        </div>
        ) : (
          <div />
        )}

        {/* Top-Center (collapsible summary pill on mobile so game screen stays open; full stack on tablet/desktop) */}
        {!hudHidden && (repairRound || hazards || emergencyActive || ejection || boardingActive || prisoners.length > 0) && (
          <div className="pointer-events-none order-3 flex w-full flex-col items-center gap-1 sm:fixed sm:top-2 sm:left-1/2 sm:order-none sm:w-auto sm:-translate-x-1/2">
            {/* Mobile Compact Summary Toggle Bar */}
            <div className="pointer-events-auto flex w-full max-w-[96vw] flex-wrap items-center justify-center gap-1 sm:hidden">
              <button
                type="button"
                data-testid="toggle-mobile-status-btn"
                onClick={() => setMobileStatusOpen((v) => !v)}
                aria-expanded={mobileStatusOpen}
                className={`hud-surface flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[10px] font-bold shadow-md ${
                  (hazards?.hullBreaches?.length ?? 0) > 0 || hazards?.powerOutage
                    ? 'border-rose-400/80 bg-rose-950/90 text-rose-100'
                    : 'border-slate-600/60 text-slate-200'
                }`}
              >
                {hazards && (
                  <>
                    <span className="font-mono-num text-cyan-200">🛡{hazards.shieldHitsLeft}/{hazards.maxShieldLayers * hazards.hitsPerLayer}</span>
                    <span className={`font-mono-num ${hazards.powerOutage || (hazards.powerLevel ?? 100) < 25 ? 'text-rose-300 animate-pulse' : 'text-yellow-300'}`}>
                      ⚡{Math.round(hazards.powerLevel ?? 100)}%
                    </span>
                    <span className="font-mono-num text-emerald-300">O₂{Math.round(hazards.oxygenLevel)}%</span>
                  </>
                )}
                {unfixedTaskCount > 0 && (
                  <span className="font-mono-num rounded bg-amber-500/25 px-1 text-amber-200">
                    🔧{unfixedTaskCount}
                  </span>
                )}
                {(hazards?.hullBreaches?.length ?? 0) > 0 && (
                  <span className="font-mono-num rounded bg-rose-500/35 px-1 text-rose-100 animate-pulse">
                    ⚠{hazards!.hullBreaches!.length}
                  </span>
                )}
                <span className="flex items-center gap-0.5 text-sky-300">
                  {mobileStatusOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                </span>
              </button>

              {prisoners.length > 0 && onRansomPrisoner && !enemySurrendered && (
                <button
                  type="button"
                  onClick={() => setMobilePrisonersOpen((v) => !v)}
                  aria-expanded={mobilePrisonersOpen}
                  className="hud-surface flex items-center gap-1 rounded-lg border border-violet-400/60 bg-violet-950/90 px-2 py-1 text-[10px] font-bold text-violet-100"
                >
                  <Lock className="h-3 w-3" />
                  <span>Tù binh ({prisoners.length})</span>
                  {mobilePrisonersOpen ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                </button>
              )}
            </div>

            {boardingActive && (
              <>
                <div
                  data-testid="boarding-status-banner"
                  className={`pointer-events-auto flex max-w-[96vw] flex-nowrap items-center justify-center gap-1 overflow-x-auto rounded-lg border px-2 py-0.5 text-[10px] font-bold shadow-lg backdrop-blur-sm ${
                    isBossBattle
                      ? 'border-amber-400/85 bg-rose-950/78 text-amber-100'
                      : activeBoarding?.isSurpriseAmbush || selfShipId === 'enemy'
                      ? 'border-rose-400/75 bg-rose-950/76 text-rose-100'
                      : 'border-sky-400/70 bg-slate-950/75 text-sky-100'
                  }`}
                >
                  <span className="flex shrink-0 items-center gap-1 font-extrabold text-amber-300">
                    <Swords className="h-3 w-3" />
                    {activeBoarding?.isSurpriseAmbush && !enemySurrendered ? (
                      <span className="text-rose-200 animate-pulse">🚨 ÚP</span>
                    ) : isBossBattle ? (
                      <span>BOSS</span>
                    ) : (
                      <span>{selfShipId === 'enemy' ? 'TÀU ĐỊCH' : 'ÁP SÁT'}</span>
                    )}
                  </span>
                  <span className="shrink-0 rounded bg-rose-500/20 px-1 py-0.5 text-rose-200 font-mono-num">
                    Vỏ {enemyHullHp}/{enemyMaxHullHp}
                  </span>
                  <span className="shrink-0 rounded bg-rose-900/55 px-1 py-0.5 text-rose-100 font-mono-num">
                    {enemyAliveCount} sống{enemyDownedCount > 0 ? `·${enemyDownedCount} gục` : ''}
                  </span>
                  <span className="shrink-0 rounded bg-sky-500/20 px-1 py-0.5 text-sky-200 font-mono-num">
                    HP {selfHp5}/10
                  </span>
                  {bridgeCaptureSec > 0 && !enemySurrendered && (
                    <span className="shrink-0 rounded bg-emerald-500/25 px-1 py-0.5 text-emerald-200 font-mono-num">
                      Lái {bridgeCaptureSec.toFixed(0)}/{BRIDGE_CAPTURE_SECONDS}s
                    </span>
                  )}
                  {activeWeather && !boardingDetailsOpen && (
                    <button
                      type="button"
                      onClick={() => (onStabilizeWeather ? onStabilizeWeather() : setBoardingDetailsOpen(true))}
                      className="shrink-0 rounded bg-amber-400/90 px-1.5 py-0.5 text-[9px] font-extrabold text-slate-950 animate-pulse"
                      title={activeWeather.title}
                    >
                      ⚡{onStabilizeWeather ? 'Ổn định' : 'Thời tiết'}
                    </button>
                  )}
                  {activeBoarding?.isCounterRaid || activeBoarding?.isSurpriseAmbush ? (
                    <span
                      data-testid="boarding-defender-badge"
                      title="Đang phòng thủ (Không thể rút lui)"
                      className="shrink-0 rounded border border-rose-400/60 bg-rose-900/70 px-1.5 py-0.5 text-[9px] font-extrabold text-rose-100"
                    >
                      🛡 Thủ
                    </span>
                  ) : activeBoarding?.phase === 'retreating' ? (
                    <span
                      data-testid="boarding-retreating-badge"
                      title="Đang rút lui · AI đang khiêng đồng đội về Tàu K-8"
                      className="shrink-0 rounded border border-amber-300/75 bg-amber-500/25 px-1.5 py-0.5 text-[9px] font-extrabold text-amber-100 animate-pulse"
                    >
                      ↩ Rút ({enemyShipCrewCount})
                    </span>
                  ) : (
                    onBoardingRetreat && (
                      <button
                        type="button"
                        data-testid="boarding-retreat-btn"
                        onClick={onBoardingRetreat}
                        title="Rút lui & Thu đồng đội"
                        className="shrink-0 rounded border border-amber-300/80 bg-amber-500 px-1.5 py-0.5 text-[9px] font-extrabold text-slate-950 hover:bg-amber-400 active:scale-95"
                      >
                        Rút lui
                      </button>
                    )
                  )}
                  <button
                    type="button"
                    data-testid="toggle-boarding-details-btn"
                    onClick={() => setBoardingDetailsOpen((v) => !v)}
                    aria-expanded={boardingDetailsOpen}
                    className="flex shrink-0 items-center gap-0.5 rounded border border-slate-500/60 bg-slate-900/75 px-1.5 py-0.5 text-[9px] font-bold text-slate-100 hover:border-sky-400/70"
                  >
                    <span>Chi tiết</span>
                    {boardingDetailsOpen ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                  </button>
                  {!selfIsDead && !enemySurrendered && (
                    <button
                      type="button"
                      data-testid="toggle-boarding-tactical-btn"
                      onClick={() => setMobileTacticalOpen((v) => !v)}
                      aria-expanded={mobileTacticalOpen}
                      className="flex shrink-0 items-center gap-0.5 rounded border border-sky-400/55 bg-slate-900/75 px-1.5 py-0.5 text-[9px] font-bold text-sky-200 hover:border-sky-300"
                    >
                      <span>Chiến thuật</span>
                      {mobileTacticalOpen ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                    </button>
                  )}
                </div>

                {/* Collapsible Enemy Info Details Panel (hidden by default so gameplay view stays unobstructed) */}
                {boardingDetailsOpen && (
                  <div className="pointer-events-auto flex max-w-[94vw] flex-wrap items-center justify-center gap-1.5 rounded-lg border border-slate-600/70 bg-slate-950/88 px-2.5 py-1.5 text-[10px] font-bold text-slate-100 shadow-xl backdrop-blur-md">
                    <span className="font-extrabold text-amber-300">
                      {isBossBattle ? 'BOSS · ' : ''}
                      {selfShipId === 'enemy' ? `ĐANG TRÊN ${enemyShipName ?? 'TÀU ĐỊCH'}` : `ÁP SÁT ${enemyShipName ?? 'TÀU ĐỊCH'}`}
                    </span>
                    <span className="rounded bg-rose-500/25 px-1.5 py-0.5 text-rose-200 font-mono-num">
                      Vỏ địch {enemyHullHp}/{enemyMaxHullHp}
                    </span>
                    <span className="rounded bg-rose-900/70 px-1.5 py-0.5 text-rose-200 font-mono-num">
                      Địch: {enemyAliveCount} sống · {enemyDownedCount} gục
                    </span>
                    {activeBoarding?.isSurpriseAmbush && !enemySurrendered && (
                      <span className="rounded border border-rose-300 bg-rose-600 px-1.5 py-0.5 text-white font-extrabold animate-pulse">
                        🚨 ĐỊCH ĐÁNH ÚP!
                      </span>
                    )}
                    {bridgeCaptureSec > 0 && !enemySurrendered && (
                      <span className="rounded border border-emerald-400/60 bg-emerald-500/25 px-1.5 py-0.5 text-emerald-200 font-mono-num">
                        Chiếm Buồng lái {bridgeCaptureSec.toFixed(1)}/{BRIDGE_CAPTURE_SECONDS}s
                      </span>
                    )}
                    {activeBoarding?.objectives && !enemySurrendered && (
                      <>
                        <span
                          className={`rounded px-1.5 py-0.5 font-mono-num ${
                            activeBoarding.objectives.coreSabotage.completed
                              ? 'bg-emerald-500/25 text-emerald-200 line-through'
                              : 'bg-orange-500/25 text-orange-200'
                          }`}
                        >
                          💥 Lõi {activeBoarding.objectives.coreSabotage.completed ? 'Xong' : activeBoarding.objectives.coreSabotage.progressSec > 0 ? `${activeBoarding.objectives.coreSabotage.progressSec.toFixed(1)}s` : 'Động cơ'}
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 font-mono-num ${
                            activeBoarding.objectives.hostageRescue.rescued
                              ? 'bg-emerald-500/25 text-emerald-200 line-through'
                              : 'bg-sky-500/25 text-sky-200'
                          }`}
                        >
                          🆘 Con tin {activeBoarding.objectives.hostageRescue.rescued ? 'Xong' : activeBoarding.objectives.hostageRescue.progressSec > 0 ? `${activeBoarding.objectives.hostageRescue.progressSec.toFixed(1)}s` : ''}
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 ${
                            activeBoarding.objectives.captainCaptured
                              ? 'bg-emerald-500/25 text-emerald-200 line-through'
                              : activeBoarding.objectives.captainDowned
                                ? 'bg-amber-500/30 text-amber-200'
                                : 'bg-rose-500/25 text-amber-200'
                          }`}
                        >
                          👑 {activeBoarding.objectives.captainCaptured ? 'Đã bắt TT' : activeBoarding.objectives.captainDowned ? 'TT gục (Bắt!)' : 'Thuyền trưởng'}
                        </span>
                      </>
                    )}
                    {hazards?.enemyIntelActive && (
                      <span className="rounded bg-cyan-500/25 px-1.5 py-0.5 text-cyan-200">
                        Bản đồ địch
                      </span>
                    )}
                    {activeBoarding?.isCounterRaid || activeBoarding?.isSurpriseAmbush ? (
                      <span className="rounded border border-rose-400/70 bg-rose-900/80 px-1.5 py-0.5 text-rose-100">
                        🛡 Đang phòng thủ (Không thể rút lui)
                      </span>
                    ) : activeBoarding?.phase === 'retreating' ? (
                      <span className="rounded border border-amber-300/80 bg-amber-500/25 px-1.5 py-0.5 text-amber-100">
                        ↩ Đang rút lui · AI đang khiêng đồng đội về ({players.filter((p) => !p.isDead && p.shipId === 'enemy').length} trên tàu địch)
                      </span>
                    ) : null}
                  </div>
                )}

                {/* Tactical Strip: Squad Roles + Mines/Smoke + Active Weather (collapsed by default on ALL screens) */}
                {!selfIsDead && !enemySurrendered && mobileTacticalOpen && (
                  <div className="pointer-events-auto flex max-w-[94vw] flex-wrap items-center justify-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-950/88 px-2.5 py-1 text-[10px] font-semibold text-slate-200 shadow-lg backdrop-blur-md">
                    {onDeployTactical && (
                      <>
                        <button
                          type="button"
                          onClick={() => onDeployTactical('laser_mine')}
                          className="rounded border border-rose-400/60 bg-rose-500/20 px-2 py-0.5 text-rose-100 hover:bg-rose-500/35"
                        >
                          Đặt mìn{mineCount > 0 ? ` (${mineCount})` : ''}
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeployTactical('smoke_bomb')}
                          className="rounded border border-slate-400/60 bg-slate-600/35 px-2 py-0.5 text-slate-100 hover:bg-slate-500/45"
                        >
                          Bom khói{smokeCount > 0 ? ` (${smokeCount})` : ''}
                        </button>
                      </>
                    )}
                    {onSetSquadRole &&
                      friendlyBoarders.map((bot) => {
                        const currentRole = bot.squadRole ?? (bot.boardingRole === 'stay_behind' ? 'caretaker' : 'assault');
                        const meta = SQUAD_ROLE_META[currentRole];
                        const nextRole = cycleSquadRole(currentRole);
                        return (
                          <button
                            key={bot.id}
                            type="button"
                            onClick={() => onSetSquadRole(bot.id, nextRole)}
                            title={`Đổi vai trò ${bot.name} (${meta.label}) sang ${SQUAD_ROLE_META[nextRole].label}`}
                            className="flex items-center gap-1 rounded border border-slate-600/80 bg-slate-900/90 px-1.5 py-0.5 text-[10px] text-slate-100 hover:border-sky-400/70"
                          >
                            <span className="max-w-[68px] truncate">{bot.name.split(' ').slice(-1)[0]}</span>
                            <span
                              className="rounded px-1 font-bold text-slate-950"
                              style={{ backgroundColor: meta.color }}
                            >
                              {meta.shortLabel}
                            </span>
                          </button>
                        );
                      })}
                    {activeWeather && (
                      <div className="flex items-center gap-1.5 rounded border border-amber-400/70 bg-amber-950/85 px-2 py-0.5 text-amber-200 animate-pulse">
                        <span>{activeWeather.title}</span>
                        {onStabilizeWeather && (
                          <button
                            type="button"
                            onClick={onStabilizeWeather}
                            className="rounded bg-amber-400 px-1.5 py-0.5 text-[9px] font-extrabold text-slate-950 hover:bg-amber-300"
                          >
                            Ổn định
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Surrender Capture Decision Banner */}
                {enemySurrendered && onShipCaptureDecision && (
                  <div className="pointer-events-auto flex max-w-[95vw] flex-wrap items-center justify-center gap-2 rounded-xl border-2 border-emerald-400 bg-[#06231a]/95 px-4 py-2.5 text-xs font-bold text-emerald-100 shadow-2xl">
                    <span className="font-display text-sm font-extrabold text-emerald-300">
                      {enemyShipName ?? 'Tàu địch'} ĐÃ ĐẦU HÀNG!
                    </span>
                    <button
                      type="button"
                      onClick={() => onShipCaptureDecision('salvage')}
                      className="rounded-lg border border-amber-200 bg-amber-500 px-3 py-1.5 text-xs font-extrabold text-slate-950 hover:bg-amber-400 active:scale-95"
                    >
                      Tháo rã (Tài nguyên hiếm)
                    </button>
                    <button
                      type="button"
                      onClick={() => onShipCaptureDecision('escort')}
                      className="rounded-lg border border-sky-200 bg-sky-500 px-3 py-1.5 text-xs font-extrabold text-slate-950 hover:bg-sky-400 active:scale-95"
                    >
                      Thu giữ làm tàu hộ tống ({escortCount}/3)
                    </button>
                  </div>
                )}
              </>
            )}

            {/* Prisoner Brig Ransom Strip (collapsed while boarding so it doesn't stack over battle view) */}
            {prisoners.length > 0 && onRansomPrisoner && !enemySurrendered && (
              <div className={`pointer-events-auto ${mobilePrisonersOpen ? 'flex' : boardingActive ? 'hidden' : 'hidden sm:flex'} max-w-[95vw] flex-wrap items-center justify-center gap-1.5 rounded-lg border border-violet-400/60 bg-violet-950/90 px-2.5 py-1 text-[10px] font-semibold text-violet-100 shadow-lg`}>
                <span className="font-bold text-violet-200">Phòng Giam ({prisoners.length} tù binh):</span>
                {prisoners.slice(0, 2).map((pr) => (
                  <span key={pr.id} className="flex items-center gap-1 rounded bg-slate-950/60 px-1.5 py-0.5">
                    <span className="max-w-[74px] truncate text-white">{pr.name}</span>
                    <button
                      type="button"
                      onClick={() => onRansomPrisoner(pr.id, 'credits')}
                      className="rounded bg-amber-500/85 px-1.5 py-0.5 text-[9px] font-extrabold text-slate-950 hover:bg-amber-400"
                    >
                      +{PRISONER_RANSOM_OPTIONS.credits.credits}🪙
                    </button>
                    <button
                      type="button"
                      onClick={() => onRansomPrisoner(pr.id, 'supplies')}
                      className="rounded bg-emerald-500/85 px-1.5 py-0.5 text-[9px] font-extrabold text-slate-950 hover:bg-emerald-400"
                    >
                      Vật tư
                    </button>
                    <button
                      type="button"
                      onClick={() => onRansomPrisoner(pr.id, 'intel')}
                      className="rounded bg-sky-500/85 px-1.5 py-0.5 text-[9px] font-extrabold text-slate-950 hover:bg-sky-400"
                    >
                      Bản đồ
                    </button>
                    <button
                      type="button"
                      onClick={() => onRansomPrisoner(pr.id, 'recruit')}
                      className="rounded bg-violet-400 px-1.5 py-0.5 text-[9px] font-extrabold text-slate-950 hover:bg-violet-300"
                      title={`Chiêu hàng tốn ${PRISONER_RECRUIT_COST.credits}🪙`}
                    >
                      Chiêu hàng ({PRISONER_RECRUIT_COST.credits}🪙)
                    </button>
                  </span>
                ))}
                {onTriggerCounterRaid && !boardingActive && counterRaidThreat >= 20 && (
                  <button
                    type="button"
                    onClick={onTriggerCounterRaid}
                    className="rounded border border-rose-300 bg-rose-600 px-2 py-0.5 text-[9px] font-extrabold text-white hover:bg-rose-500 animate-pulse"
                  >
                    Địch phản công ({counterRaidThreat}%)
                  </button>
                )}
              </div>
            )}

            {/* Post-Battle Report Chart Card */}
            {battleReport && (
              <div className="pointer-events-auto hud-surface w-[min(340px,94vw)] rounded-xl border border-amber-400/70 bg-slate-950/95 p-3 text-xs text-slate-100 shadow-2xl">
                <div className="mb-2 flex items-center justify-between border-b border-slate-700/70 pb-1.5">
                  <div>
                    <div className="font-display text-xs font-extrabold text-amber-300">
                      BÁO CÁO GIAO TRANH · {battleReport.outcome === 'captured' ? 'THU GIỮ' : battleReport.outcome === 'salvaged' ? 'THÁO RÃ' : battleReport.outcome === 'victory' ? 'THẮNG LỢI' : 'RÚT LUI'}
                    </div>
                    <div className="text-[10px] text-slate-400">
                      {battleReport.enemyShipName} · {battleReport.durationSec}s · Hạ {battleReport.enemiesDowned} địch · Phá {battleReport.sabotageCount} trạm
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDismissedReportId(battleReport.id)}
                    className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
                    aria-label="Đóng báo cáo giao tranh"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                {battleReport.entries.length === 0 ? (
                  <div className="py-1 text-center text-[11px] text-slate-400">Chưa ghi nhận sát thương.</div>
                ) : (
                  <div className="space-y-1.5">
                    {(() => {
                      const maxDmg = Math.max(1, ...battleReport.entries.map((e) => e.damageDealt));
                      return battleReport.entries.slice(0, 5).map((e) => (
                        <div key={e.id} className="space-y-0.5">
                          <div className="flex items-center justify-between text-[10px]">
                            <span className="truncate font-bold text-white">
                              {e.name} {e.isBot ? '(AI)' : ''}
                            </span>
                            <span className="font-mono text-amber-200">
                              {e.damageDealt} dmg · {e.kills} hạ{e.minesTriggered > 0 ? ` · ${e.minesTriggered} mìn` : ''}
                            </span>
                          </div>
                          <div className="h-1.5 overflow-hidden rounded-full bg-slate-800">
                            <div
                              className={`h-full rounded-full ${e.isBot ? 'bg-sky-400' : 'bg-amber-400'}`}
                              style={{ width: `${Math.round((e.damageDealt / maxDmg) * 100)}%` }}
                            />
                          </div>
                        </div>
                      ));
                    })()}
                  </div>
                )}
              </div>
            )}
            {emergencyActive && socialState?.emergency && (
              <button
                type="button"
                data-testid="emergency-alert-banner"
                onClick={() => onNavigateToRoom(socialState.emergency!.roomId)}
                className="pointer-events-auto flex items-center gap-2 rounded-lg border border-rose-400 bg-rose-950/95 px-3 py-1.5 text-xs font-extrabold text-rose-100 shadow-[0_0_24px_rgba(244,63,94,0.65)] transition-transform hover:scale-[1.02] animate-pulse"
              >
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-300" />
                <span className="truncate max-w-[60vw] sm:max-w-md">{socialState.emergency.label}</span>
                <span className="font-mono-num rounded bg-rose-500 px-1.5 py-0.5 text-[11px] text-white">
                  {emergencyLeftSec}s
                </span>
              </button>
            )}

            {ejection && (
              <div
                data-testid="ejection-banner"
                className={`pointer-events-auto rounded-lg border px-3.5 py-1.5 text-xs font-bold shadow-xl ${
                  ejection.reason === 'no_votes'
                    ? 'border-slate-500/70 bg-slate-900/95 text-slate-200'
                    : ejection.wasImpostor
                    ? 'border-emerald-400/80 bg-emerald-950/95 text-emerald-200'
                    : 'border-amber-400/80 bg-amber-950/95 text-amber-200'
                }`}
              >
                {ejection.reason === 'no_votes'
                  ? `Không có phiếu bầu · Còn ${ejection.remainingImpostors} sát nhân.`
                  : ejection.wasImpostor
                  ? `${ejection.ejectedName} bị trục xuất — LÀ SÁT NHÂN! Còn ${ejection.remainingImpostors} sát nhân.`
                  : `${ejection.ejectedName} bị trục xuất — KHÔNG phải sát nhân! Còn ${ejection.remainingImpostors} sát nhân.`}
              </div>
            )}

            <div className={`${mobileStatusOpen ? 'flex' : 'hidden'} w-full flex-col items-center gap-1 sm:flex sm:w-auto`}>
            {repairRound && (
              <RepairAlertBoard
                round={repairRound}
                nowMs={nowMs}
                targetRoomId={targetRoomId}
                faultsRevealed={faultsRevealed || currentRoomId === 'map_room'}
                onNavigateToRoom={onNavigateToRoom}
              />
            )}

            {hazards?.dayClock && (() => {
              const clk = hazards.dayClock;
              const phaseLabel = getDayNightPhaseLabel(clk.phase);
              const slept = getSleepHoursToday(selfVitals ?? undefined);
              const debt = getSleepDebtHours(selfVitals ?? undefined);
              const tired = isPlayerFatigued(selfVitals ?? undefined, clk);
              const isNight = clk.phase === 'night';
              const isTransition = clk.phase === 'dusk' || clk.phase === 'dawn';
              return (
                <div
                  data-testid="day-night-pill"
                  className={`hud-surface pointer-events-auto flex items-center gap-2 rounded-lg border px-2.5 py-1 text-[11px] font-bold shadow-md ${
                    tired || debt >= 1
                      ? 'border-rose-400/75 bg-rose-950/90 text-rose-100'
                      : isNight
                      ? 'border-indigo-400/65 bg-indigo-950/88 text-indigo-100'
                      : isTransition
                      ? 'border-amber-400/65 bg-amber-950/85 text-amber-100'
                      : 'border-sky-400/50 bg-slate-900/85 text-sky-100'
                  }`}
                  title="Chu kỳ ngày/đêm 24h — mỗi phi hành gia và AI cần ngủ đủ 6h/ngày tại Phòng ngủ hoặc Khoang ngủ đông"
                >
                  {isNight ? (
                    <Moon className="h-3.5 w-3.5 shrink-0 text-indigo-300" />
                  ) : isTransition ? (
                    <Sunset className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                  ) : (
                    <Sun className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                  )}
                  <span className="font-mono-num">
                    Ngày {clk.dayNumber} · {formatDayClock(clk)}
                  </span>
                  <span className="hidden sm:inline opacity-80">({phaseLabel})</span>
                  <span
                    className={`rounded px-1.5 py-0.5 font-mono-num text-[10px] ${
                      selfVitals?.isSleeping
                        ? 'bg-indigo-500/40 text-indigo-100 animate-pulse'
                        : slept >= MIN_SLEEP_HOURS_PER_DAY
                        ? 'bg-emerald-500/25 text-emerald-200'
                        : debt >= 1
                        ? 'bg-rose-500/35 text-rose-100'
                        : 'bg-slate-800/80 text-slate-200'
                    }`}
                  >
                    {selfVitals?.isSleeping ? '💤 ' : ''}Ngủ {slept.toFixed(1)}/{MIN_SLEEP_HOURS_PER_DAY}h
                    {debt >= 1 ? ` (thiếu ${debt.toFixed(1)}h)` : ''}
                  </span>
                </div>
              );
            })()}

            {(hazards?.hullBreaches?.length ?? 0) > 0 && (
              <div className="pointer-events-none flex items-center gap-1.5 rounded-lg border border-rose-400/80 bg-rose-950/92 px-2.5 py-1 text-[11px] font-bold text-rose-100 shadow-lg animate-pulse">
                <AlertTriangle className="h-3.5 w-3.5 text-rose-300" />
                <span>
                  {hazards?.hullBreaches?.length} vết nứt vỏ tàu · O₂ đang xì rất nhanh!
                </span>
              </div>
            )}

            {hazards && (
              <div
                data-testid="shield-status-strip"
                className="hud-surface pointer-events-auto flex items-center gap-2 rounded-lg border border-slate-500/45 px-2.5 py-1 text-[11px] font-bold text-slate-200 shadow-lg"
                title="Mỗi lớp khiên chắn được 2 thiên thạch"
              >
                <div className="flex items-center gap-1">
                  <Shield
                    className={`h-3.5 w-3.5 shrink-0 ${
                      hazards.shieldHitsLeft > 0 ? 'text-cyan-300' : 'text-rose-400'
                    }`}
                  />
                  {/* 3 shield layer pairs × 2 pips each = 6 max hits */}
                  <div className="flex items-center gap-1" aria-label={`Lá chắn: ${hazards.shieldHitsLeft} trên ${hazards.maxShieldLayers * hazards.hitsPerLayer} lần chắn`}>
                    {Array.from({ length: hazards.maxShieldLayers }).map((_, layerIdx) => (
                      <div
                        key={layerIdx}
                        className="flex items-center gap-0.5 rounded border border-slate-600/80 bg-slate-900/90 p-0.5"
                      >
                        {Array.from({ length: hazards.hitsPerLayer }).map((__, pipIdx) => {
                          const globalIdx = layerIdx * hazards.hitsPerLayer + pipIdx;
                          const active = globalIdx < hazards.shieldHitsLeft;
                          return (
                            <span
                              key={pipIdx}
                              className={`h-2.5 w-1.5 rounded-[2px] transition-colors ${
                                active ? 'bg-cyan-300 shadow-[0_0_5px_rgba(34,211,238,0.7)]' : 'bg-slate-700'
                              }`}
                            />
                          );
                        })}
                      </div>
                    ))}
                  </div>
                  <span data-testid="shield-hits-text" className="font-mono-num ml-0.5 text-cyan-200">
                    {hazards.shieldHitsLeft}/{hazards.maxShieldLayers * hazards.hitsPerLayer}
                  </span>
                </div>

                {hazards.asteroids.length > 0 && (() => {
                  const soonest = Math.min(...hazards.asteroids.map((a) => a.impactAt));
                  const sec = Math.max(0, Math.ceil((soonest - nowMs) / 1000));
                  return (
                    <span
                      data-testid="asteroid-warning"
                      className="font-mono-num flex items-center gap-1 rounded bg-rose-500/25 px-1.5 py-0.5 text-[10px] font-extrabold text-rose-200"
                    >
                      ☄ {sec}s
                    </span>
                  );
                })()}

                <span className="hidden items-center gap-1 text-[10px] text-emerald-300 sm:flex font-mono-num">
                  O₂ {Math.round(hazards.oxygenLevel)}%
                </span>
                <span
                  data-testid="power-level-text"
                  className={`flex items-center gap-0.5 text-[10px] font-mono-num ${
                    hazards.powerOutage || (hazards.powerLevel ?? 100) < 25
                      ? 'text-rose-400 animate-pulse'
                      : (hazards.powerLevel ?? 100) < 50
                      ? 'text-amber-300'
                      : 'text-yellow-300'
                  }`}
                  title="Điện năng tàu (duy trì bằng Dầu động cơ từ Phòng điều chế)"
                >
                  <Zap className="h-3 w-3 shrink-0" />
                  {Math.round(hazards.powerLevel ?? 100)}%
                </span>
                <span className="hidden items-center gap-1 text-[10px] text-amber-300 sm:flex font-mono-num">
                  ★ {hazards.crewScore}
                </span>
              </div>
            )}

            {hazards?.powerOutage && (
              <div
                data-testid="power-outage-alert"
                className="hud-surface pointer-events-auto flex items-center gap-1.5 rounded-lg border border-rose-400/85 bg-rose-950/90 px-2.5 py-1 text-[10px] font-extrabold text-rose-100 shadow-lg animate-pulse sm:text-[11px]"
              >
                <Zap className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                <span>MẤT ĐIỆN! Điều chế Dầu động cơ ngay</span>
              </div>
            )}

            {hazards?.resources && (
              <>
                <button
                  type="button"
                  onClick={() => setMobileResourcesOpen((v) => !v)}
                  className="hud-surface pointer-events-auto flex items-center gap-1 rounded-lg border border-slate-600/50 px-2 py-0.5 text-[10px] font-bold text-slate-200 sm:hidden"
                >
                  <span>Kho tàu</span>
                  {mobileResourcesOpen ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                </button>
                <div
                  data-testid="resource-strip"
                  className={`hud-surface pointer-events-auto ${mobileResourcesOpen ? 'flex' : 'hidden'} flex-wrap items-center justify-center gap-x-2.5 gap-y-0.5 rounded-lg border border-slate-600/45 px-2.5 py-1 text-[10px] font-semibold text-slate-200 shadow-lg font-mono-num sm:flex`}
                  title="Kho tự cung tự cấp toàn tàu (bắt đầu từ 0, sản xuất & tiêu thụ theo chuỗi nghề)"
                >
                  <span className="text-orange-300">Quặng {hazards.resources.rawOre}</span>
                  <span className="text-cyan-300">TT {hazards.resources.crystals}</span>
                  <span className="text-amber-300">Dầu {hazards.resources.engineOil}</span>
                  <span className="text-sky-300">Hàng {hazards.resources.supplyCrates}</span>
                  <span className="text-teal-300">LK {hazards.resources.spareParts ?? 0}</span>
                  <span className="text-lime-300">Lương {hazards.resources.rations}</span>
                  <span className="text-yellow-300">Suất {hazards.resources.cookedMeals ?? 0}</span>
                  <span className="text-rose-300">Y tế {hazards.resources.medkits}</span>
                  <span className="text-slate-100">Đạn {hazards.ammoCount}</span>
                </div>
              </>
            )}
            </div>

            {zombiePrepActive && (
              <div
                data-testid="zombie-prep-banner"
                className="hud-surface pointer-events-auto flex items-center gap-2 rounded-lg border border-amber-400/80 bg-amber-950/90 px-3 py-1.5 text-xs font-extrabold text-amber-100 shadow-lg"
              >
                <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                <span className="font-mono-num">
                  Chuẩn bị {String(Math.floor(zombiePrepLeftSec / 60)).padStart(2, '0')}:
                  {String(zombiePrepLeftSec % 60).padStart(2, '0')}
                </span>
                <span className="hidden sm:inline font-semibold text-amber-200">
                  · Thu thập & chế tạo đồ [I]
                </span>
              </div>
            )}

            {hazards?.outbreak?.active && (
              <div
                data-testid="outbreak-alert"
                className="hud-surface pointer-events-auto flex items-center gap-1.5 rounded-lg border border-lime-400/75 bg-lime-950/80 px-2.5 py-1 text-[10px] font-bold text-lime-200 shadow-lg sm:text-[11px]"
              >
                <span className="animate-pulse">☣</span>
                <span>
                  {hazards.outbreak.nests.length > 0
                    ? `${hazards.outbreak.nests.length} ổ (max Lv.${maxNestLevel}) · ${hazards.outbreak.zombies.length} zombie`
                    : `${hazards.outbreak.zombies.length} zombie`}
                  {' · '}
                  {(() => {
                    const revealed = hazards.outbreak.nests.filter((n) => n.revealed);
                    if (revealed.length > 0) {
                      return revealed
                        .slice(0, 3)
                        .map((n) => `${getRoomById(n.roomId)?.shortName ?? n.roomId} Lv.${n.level ?? 1}`)
                        .join(', ');
                    }
                    if (hazards.outbreak.nests.length > 0) {
                      return 'Dò tại Bản đồ/Liên lạc/Kháng virus';
                    }
                    return 'Diệt sạch zombie';
                  })()}
                </span>
              </div>
            )}
          </div>
        )}

        {/* Top-Right: Minimap (tablet/desktop) + Scrollable Compact Controls on Mobile */}
        <div className="pointer-events-auto order-2 flex w-full min-w-0 flex-col items-end gap-1.5 sm:order-none sm:w-auto sm:shrink-0 sm:gap-2">
          <div className={`flex w-full max-w-full flex-nowrap items-center ${hudHidden ? 'justify-end' : 'justify-start'} gap-1 overflow-x-auto pb-0.5 sm:w-auto sm:flex-wrap sm:justify-end sm:gap-1.5 sm:overflow-visible sm:pb-0`}>
            <button
              type="button"
              data-testid="toggle-hud-btn"
              onClick={toggleHudHidden}
              aria-label={hudHidden ? 'Hiện thông tin giao diện' : 'Ẩn thông tin giao diện'}
              aria-pressed={hudHidden}
              title={hudHidden ? 'Hiện lại toàn bộ thông tin' : 'Ẩn thông tin để màn hình thoáng hơn'}
              className={`hud-surface flex h-9 shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-bold transition-colors sm:h-10 sm:gap-1.5 sm:px-2.5 ${
                hudHidden
                  ? 'border-sky-400/85 bg-sky-950/90 text-sky-100 shadow-lg hover:bg-sky-900'
                  : 'text-slate-200 hover:border-sky-400/70 hover:text-white'
              }`}
            >
              {hudHidden ? <Eye className="h-4 w-4 shrink-0" /> : <EyeOff className="h-4 w-4 shrink-0" />}
              <span className="hidden sm:inline">{hudHidden ? 'Hiện thông tin' : 'Ẩn thông tin'}</span>
            </button>

            {!hudHidden && (
            <>
            <div
              data-testid="wallet-credits-badge"
              title="Tiền lương hiện có (làm việc, sửa chữa, chữa bệnh để kiếm tiền; mua đồ ăn tại Phòng ăn)"
              className="hud-surface flex h-9 shrink-0 items-center gap-1 rounded-lg border border-amber-400/40 px-2 text-xs font-bold text-amber-200 font-mono-num sm:h-10"
            >
              <Coins className="h-3.5 w-3.5 shrink-0 text-amber-300" />
              <span>{selfCredits}</span>
            </div>

            <button
              type="button"
              data-testid="toggle-mobile-menu-btn"
              onClick={() => {
                setPanel('none');
                setQuickMenu('none');
                setMobileMenuOpen((v) => !v);
              }}
              aria-expanded={mobileMenuOpen}
              aria-label={mobileMenuOpen ? 'Thu gọn menu tiện ích' : 'Mở thêm nút tiện ích'}
              className={`hud-surface relative flex h-9 shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-bold transition-colors sm:hidden ${
                mobileMenuOpen ? 'border-sky-400/80 text-sky-200' : 'text-slate-200'
              }`}
            >
              <span>Menu</span>
              {mobileMenuOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              {!mobileMenuOpen && (hasVoyageAlert || dueCheckupPatients.length > 0) && (
                <span className="absolute top-1 right-1 h-2 w-2 rounded-full bg-amber-400 animate-pulse" />
              )}
            </button>

            <div className="hidden sm:contents">
            {onOpenJobHall && (
              <button
                type="button"
                data-testid="open-job-hall-btn"
                onClick={onOpenJobHall}
                aria-label="Chọn hoặc đổi nghề nghiệp"
                title={selfJobMeta ? `Nghề hiện tại: ${selfJobMeta.name} [J]` : 'Phòng Phân công Nghề [J]'}
                className="hud-surface flex h-9 shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-sky-200 transition-colors hover:border-sky-400 hover:text-white sm:h-10"
              >
                {selfJobMeta ? (
                  <span className="text-sm leading-none">{selfJobMeta.icon}</span>
                ) : (
                  <Briefcase className="h-4 w-4" />
                )}
                <span className="hidden sm:inline">{selfJobMeta ? selfJobMeta.shortName : 'Nghề'}</span>
                <span className="hidden text-[10px] text-slate-400 sm:inline">[J]</span>
              </button>
            )}

            {onOpenVoyage && (
              <button
                type="button"
                data-testid="open-voyage-btn"
                onClick={onOpenVoyage}
                aria-label="Mở trung tâm Hành trình & Robot"
                title="Hành trình, Sự kiện & Robot [Y]"
                className={`hud-surface relative flex h-9 shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-semibold transition-colors hover:border-cyan-400 hover:text-white sm:h-10 ${
                  hasVoyageAlert ? 'border-amber-400/80 text-amber-200' : 'text-cyan-200'
                }`}
              >
                <Compass className="h-4 w-4" />
                <span className="hidden sm:inline">Hành trình</span>
                {(hazards?.voyage?.rescuedCount ?? 0) > 0 && (
                  <span className="font-mono-num rounded bg-emerald-500/25 px-1 text-[10px] text-emerald-200">
                    +{hazards?.voyage?.rescuedCount}
                  </span>
                )}
                <span className="hidden text-[10px] text-slate-400 sm:inline">[Y]</span>
                {hasVoyageAlert && (
                  <span className="absolute top-1 right-1 h-2 w-2 rounded-full bg-amber-400 animate-pulse" />
                )}
              </button>
            )}

            {onLandPlanet && hazards?.voyage?.campaign?.planetStopAvailable && !selfIsDead && (
              <button
                type="button"
                onClick={onLandPlanet}
                title="Hạ cánh xuống hành tinh đẹp để lấy vật tư & cứu người!"
                className="hud-surface flex h-9 shrink-0 items-center gap-1 rounded-lg border border-emerald-400/80 bg-emerald-950/85 px-2 text-xs font-extrabold text-emerald-200 animate-pulse hover:bg-emerald-900 sm:h-10"
              >
                <Compass className="h-4 w-4" />
                <span className="hidden sm:inline">Hạ cánh</span>
              </button>
            )}

            {isDoctorJob && !selfIsDead && (
              <button
                type="button"
                onClick={() => setQuickMenu((m) => (m === 'checkup' ? 'none' : 'checkup'))}
                title="Lịch khám định kỳ cho phi hành đoàn"
                className={`hud-surface relative flex h-9 shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-semibold transition-colors hover:border-emerald-400 hover:text-white sm:h-10 ${
                  quickMenu === 'checkup'
                    ? 'border-emerald-400 text-emerald-200'
                    : dueCheckupPatients.length > 0
                    ? 'border-emerald-400/75 text-emerald-200'
                    : 'text-slate-300'
                }`}
              >
                <Stethoscope className="h-4 w-4" />
                <span className="hidden sm:inline">Lịch khám</span>
                <span className="font-mono-num rounded bg-emerald-500/25 px-1 text-[10px] text-emerald-200">
                  {dueCheckupPatients.length}
                </span>
                {dueCheckupPatients.length > 0 && (
                  <span className="absolute top-1 right-1 h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                )}
              </button>
            )}

            {shiftGoals.length > 0 && !selfIsDead && (
              <button
                type="button"
                onClick={() => openQuickMenu('shift')}
                title="Nhật ký ca trực & thưởng chuỗi"
                className={`hud-surface flex h-9 shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-semibold transition-colors hover:border-teal-400 hover:text-white sm:h-10 ${
                  quickMenu === 'shift' ? 'border-teal-400 text-teal-200' : 'text-teal-200'
                }`}
              >
                <ClipboardList className="h-4 w-4" />
                <span className="font-mono-num text-[10px]">
                  {claimedShiftCount}/{shiftGoals.length}
                </span>
              </button>
            )}

            {onAiCommand && !selfIsDead && (
              <button
                type="button"
                onClick={() => openQuickMenu('ai')}
                title="Ra lệnh nhanh cho đồng đội AI"
                className={`hud-surface flex h-9 shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-semibold transition-colors hover:border-violet-400 hover:text-white sm:h-10 ${
                  quickMenu === 'ai' ? 'border-violet-400 text-violet-200' : 'text-violet-200'
                }`}
              >
                <Bot className="h-4 w-4" />
                <span className="hidden sm:inline">Lệnh AI</span>
              </button>
            )}

            {onOpenCctv && (
              <button
                type="button"
                onClick={onOpenCctv}
                aria-label="Mở camera an ninh (CCTV)"
                title="Camera an ninh CCTV [B]"
                className="hud-surface flex h-9 shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-cyan-200 transition-colors hover:border-cyan-400 hover:text-white sm:h-10"
              >
                <Camera className="h-4 w-4" />
                <span className="hidden sm:inline">CCTV</span>
              </button>
            )}

            {onOpenStory && (
              <button
                type="button"
                onClick={onOpenStory}
                aria-label="Mở hồ sơ cốt truyện K-8"
                title="Cốt truyện & Hộp đen [L]"
                className="hud-surface relative flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-sky-200 transition-colors hover:border-sky-400 hover:text-white sm:h-10 sm:w-10"
              >
                <BookOpen className="h-4 w-4" />
                {hasNewStoryLog && (
                  <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-amber-400" />
                )}
              </button>
            )}

            {onOpenUpgrades && (
              <button
                type="button"
                onClick={onOpenUpgrades}
                aria-label="Mở nâng cấp & phòng thủ"
                title="Nâng cấp & Phòng thủ [U]"
                className="hud-surface flex h-9 shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-amber-200 transition-colors hover:border-amber-400 hover:text-white sm:h-10"
              >
                <Sparkles className="h-4 w-4" />
                <span className="hidden text-[10px] text-slate-400 sm:inline">[U]</span>
              </button>
            )}

            {onSetPerfMode && (
              <button
                type="button"
                onClick={() => onSetPerfMode(perfMode === 'eco' ? 'normal' : 'eco')}
                title="Bật chế độ Tiết kiệm để giảm số AI và chống lag"
                className={`hud-surface flex h-9 shrink-0 items-center gap-1 rounded-lg px-2 text-[11px] font-bold transition-colors sm:h-10 ${
                  perfMode === 'eco'
                    ? 'border-emerald-400/80 bg-emerald-950/60 text-emerald-200'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <span>{perfMode === 'eco' ? '🍃 Eco' : '⚡ Chuẩn'}</span>
              </button>
            )}
            </div>

            {onOpenInventory && (
              <button
                type="button"
                data-testid="open-inventory-btn"
                onClick={onOpenInventory}
                aria-label={`Mở kho đồ (${inventory.length}/${INVENTORY_MAX_SLOTS})`}
                className="hud-surface flex h-9 shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-sky-200 transition-colors hover:border-[#38bdf8] hover:text-white sm:h-10 sm:gap-1.5 sm:px-2.5"
              >
                <Backpack className="h-4 w-4" />
                <span className="font-mono-num">
                  {inventory.length}/{INVENTORY_MAX_SLOTS}
                </span>
                <span className="hidden text-[10px] text-slate-400 sm:inline">[I]</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => openPanel('crew')}
              aria-label={`Danh sách thành viên (${players.length}/${MAX_PLAYERS_PER_ROOM})`}
              aria-pressed={panel === 'crew'}
              className={`hud-surface flex h-9 shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-semibold transition-colors sm:h-10 sm:gap-1.5 sm:px-2.5 ${
                panel === 'crew' ? 'border-[#38bdf8] text-white' : 'text-slate-200 hover:text-white'
              }`}
            >
              <Users className="h-4 w-4" />
              <span data-testid="player-count" className="font-mono-num">
                {players.length}/{MAX_PLAYERS_PER_ROOM}
              </span>
            </button>

            <button
              type="button"
              onClick={() => openPanel('chat')}
              aria-label="Mở khung trò chuyện"
              aria-pressed={panel === 'chat'}
              className={`hud-surface flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors sm:h-10 sm:w-10 ${
                panel === 'chat' ? 'border-[#38bdf8] text-white' : 'text-slate-200 hover:text-white'
              }`}
            >
              <MessageSquare className="h-4 w-4" />
            </button>

            {currentRoomId === 'map_room' && (
              <button
                type="button"
                onClick={onOpenMap}
                aria-label="Mở bản đồ toàn tàu"
                title="Xem bản đồ & lỗi cần sửa [M]"
                className="hud-surface flex h-9 shrink-0 items-center gap-1 rounded-lg border border-sky-400/70 bg-sky-500/20 px-2.5 text-xs font-semibold text-sky-100 hover:bg-sky-500/30 sm:h-10"
              >
                <MapIcon className="h-4 w-4" />
                <span>Bản đồ</span>
              </button>
            )}

            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
              className="hud-surface hidden h-10 w-10 items-center justify-center rounded-lg text-slate-200 hover:text-white sm:flex"
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={onLeaveRoom}
              aria-label="Rời phòng"
              className="hud-surface hidden h-10 w-10 items-center justify-center rounded-lg text-slate-300 hover:border-rose-400/70 hover:text-rose-200 sm:flex"
            >
              <LogOut className="h-4 w-4" />
            </button>
            </>
            )}
          </div>
          {!hudHidden && selfShipId !== 'enemy' && (
            <MinimapCanvas
              players={players}
              selfId={selfId}
              selfJob={effectiveJob}
              selfVitals={selfVitals}
              targetRoomId={targetRoomId}
              repairRound={repairRound}
              hazards={hazards}
              socialState={socialState}
              onOpenFullMap={onOpenMap}
              onNavigateToRoom={onNavigateToRoom}
            />
          )}
        </div>
      </div>

      {/* Mobile labeled utility drawer (replaces cramped horizontal icon strip) */}
      {mobileMenuOpen && !hudHidden && (
        <div
          role="dialog"
          aria-label="Menu tiện ích"
          className="pointer-events-auto hud-surface fixed top-[96px] right-2 z-40 max-h-[calc(100dvh-160px)] w-[min(300px,calc(100vw-16px))] overflow-y-auto rounded-xl border border-slate-600/80 p-2.5 shadow-2xl sm:hidden"
        >
          <div className="mb-2 flex items-center justify-between border-b border-slate-700/70 px-1 pb-1.5">
            <span className="font-display text-xs font-bold tracking-wide text-white">TIỆN ÍCH &amp; THU PHÓNG</span>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Đóng menu"
              className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {onOpenJobHall && (
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenJobHall();
                }}
                className="flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-700/70 bg-slate-900/80 px-2.5 text-left text-xs font-semibold text-sky-200 active:scale-[0.98]"
              >
                {selfJobMeta ? <span className="text-sm leading-none">{selfJobMeta.icon}</span> : <Briefcase className="h-4 w-4 shrink-0" />}
                <span className="truncate">{selfJobMeta ? selfJobMeta.shortName : 'Chọn nghề'}</span>
              </button>
            )}
            {onOpenVoyage && (
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenVoyage();
                }}
                className={`relative flex min-h-[40px] items-center gap-2 rounded-lg border bg-slate-900/80 px-2.5 text-left text-xs font-semibold active:scale-[0.98] ${
                  hasVoyageAlert ? 'border-amber-400/80 text-amber-200' : 'border-slate-700/70 text-cyan-200'
                }`}
              >
                <Compass className="h-4 w-4 shrink-0" />
                <span className="truncate">Hành trình</span>
                {hasVoyageAlert && <span className="ml-auto h-2 w-2 rounded-full bg-amber-400 animate-pulse" />}
              </button>
            )}
            {onLandPlanet && hazards?.voyage?.campaign?.planetStopAvailable && !selfIsDead && (
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onLandPlanet();
                }}
                className="col-span-2 flex min-h-[40px] items-center justify-center gap-2 rounded-lg border border-emerald-400/80 bg-emerald-950/85 px-2.5 text-xs font-extrabold text-emerald-200 animate-pulse"
              >
                <Compass className="h-4 w-4 shrink-0" />
                <span>Hạ cánh hành tinh</span>
              </button>
            )}
            {isDoctorJob && !selfIsDead && (
              <button
                type="button"
                onClick={() => openQuickMenu('checkup')}
                className="flex min-h-[40px] items-center gap-2 rounded-lg border border-emerald-400/50 bg-slate-900/80 px-2.5 text-left text-xs font-semibold text-emerald-200 active:scale-[0.98]"
              >
                <Stethoscope className="h-4 w-4 shrink-0" />
                <span className="truncate">Lịch khám ({dueCheckupPatients.length})</span>
              </button>
            )}
            {shiftGoals.length > 0 && !selfIsDead && (
              <button
                type="button"
                onClick={() => openQuickMenu('shift')}
                className="flex min-h-[40px] items-center gap-2 rounded-lg border border-teal-400/50 bg-slate-900/80 px-2.5 text-left text-xs font-semibold text-teal-200 active:scale-[0.98]"
              >
                <ClipboardList className="h-4 w-4 shrink-0" />
                <span className="truncate">Ca trực ({claimedShiftCount}/{shiftGoals.length})</span>
              </button>
            )}
            {onAiCommand && !selfIsDead && (
              <button
                type="button"
                onClick={() => openQuickMenu('ai')}
                className="flex min-h-[40px] items-center gap-2 rounded-lg border border-violet-400/50 bg-slate-900/80 px-2.5 text-left text-xs font-semibold text-violet-200 active:scale-[0.98]"
              >
                <Bot className="h-4 w-4 shrink-0" />
                <span className="truncate">Lệnh AI</span>
              </button>
            )}
            {onOpenCctv && (
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenCctv();
                }}
                className="flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-700/70 bg-slate-900/80 px-2.5 text-left text-xs font-semibold text-cyan-200 active:scale-[0.98]"
              >
                <Camera className="h-4 w-4 shrink-0" />
                <span className="truncate">Camera CCTV</span>
              </button>
            )}
            {onOpenUpgrades && (
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenUpgrades();
                }}
                className="flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-700/70 bg-slate-900/80 px-2.5 text-left text-xs font-semibold text-amber-200 active:scale-[0.98]"
              >
                <Sparkles className="h-4 w-4 shrink-0" />
                <span className="truncate">Nâng cấp</span>
              </button>
            )}
            {onOpenStory && (
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenStory();
                }}
                className="relative flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-700/70 bg-slate-900/80 px-2.5 text-left text-xs font-semibold text-sky-200 active:scale-[0.98]"
              >
                <BookOpen className="h-4 w-4 shrink-0" />
                <span className="truncate">Cốt truyện</span>
                {hasNewStoryLog && <span className="ml-auto h-2 w-2 rounded-full bg-amber-400" />}
              </button>
            )}
            {onSetPerfMode && (
              <button
                type="button"
                onClick={() => onSetPerfMode(perfMode === 'eco' ? 'normal' : 'eco')}
                className={`flex min-h-[40px] items-center gap-2 rounded-lg border px-2.5 text-left text-xs font-bold active:scale-[0.98] ${
                  perfMode === 'eco'
                    ? 'border-emerald-400/80 bg-emerald-950/60 text-emerald-200'
                    : 'border-slate-700/70 bg-slate-900/80 text-slate-300'
                }`}
              >
                <span className="truncate">{perfMode === 'eco' ? '🍃 Tiết kiệm' : '⚡ Chuẩn'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onZoomOut}
              className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-slate-700/70 bg-slate-900/80 px-2.5 text-xs font-semibold text-slate-200 active:scale-[0.98]"
            >
              <ZoomOut className="h-4 w-4" />
              <span>Thu nhỏ</span>
            </button>
            <button
              type="button"
              onClick={onZoomIn}
              className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-slate-700/70 bg-slate-900/80 px-2.5 text-xs font-semibold text-slate-200 active:scale-[0.98]"
            >
              <ZoomIn className="h-4 w-4" />
              <span>Phóng to</span>
            </button>
          </div>
        </div>
      )}

      {/* Quick Popovers: Shift Log, AI Commands, Doctor Checkup List & Armory Rack */}
      {quickMenu !== 'none' && !selfIsDead && (
        <div className="pointer-events-auto hud-surface fixed top-[96px] right-2 z-40 max-h-[calc(100dvh-160px)] w-[min(295px,calc(100vw-16px))] overflow-y-auto rounded-xl border border-slate-600/80 p-3 shadow-2xl sm:top-[64px] sm:right-4">
          <div className="mb-2 flex items-center justify-between border-b border-slate-700/70 pb-1.5">
            <span className="font-display text-xs font-bold tracking-wide text-white">
              {quickMenu === 'shift'
                ? 'NHẬT KÝ CA TRỰC'
                : quickMenu === 'ai'
                ? 'RA LỆNH NHANH CHO AI'
                : quickMenu === 'checkup'
                ? `LỊCH KHÁM ĐỊNH KỲ (+${CHECKUP_DOCTOR_PAY}🪙/lượt)`
                : 'TỦ VŨ KHÍ ĐỔ BỘ'}
            </span>
            <button
              type="button"
              onClick={() => setQuickMenu('none')}
              className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              aria-label="Đóng bảng nhanh"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          {quickMenu === 'shift' ? (
            <div className="space-y-2">
              {shiftGoals.map((g) => {
                const pct = Math.min(100, Math.round((g.progress / Math.max(1, g.target)) * 100));
                return (
                  <div
                    key={g.id}
                    className={`rounded-lg border p-2 text-xs ${
                      g.claimed
                        ? 'border-emerald-500/50 bg-emerald-950/35 text-emerald-200'
                        : 'border-slate-700/70 bg-slate-900/75 text-slate-200'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-semibold leading-snug">{g.label}</span>
                      <span className="font-mono-num shrink-0 text-[10px]">
                        {g.claimed ? '✓ Xong' : `${g.progress}/${g.target}`}
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-800">
                      <div
                        className={`h-full transition-all ${g.claimed ? 'bg-emerald-400' : 'bg-teal-400'}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="mt-1 font-mono text-[10px] text-amber-300">
                      Thưởng: +{g.rewardCredits}🪙 · +{g.rewardMorale} Tinh thần
                    </div>
                  </div>
                );
              })}
            </div>
          ) : quickMenu === 'ai' ? (
            <div className="space-y-1.5">
              {AI_COMMAND_LIST.map((cmd) => (
                <button
                  key={cmd.id}
                  type="button"
                  onClick={() => {
                    onAiCommand?.(cmd.id);
                    setQuickMenu('none');
                  }}
                  className="flex w-full items-start gap-2 rounded-lg border border-slate-700/70 bg-slate-900/80 px-2.5 py-2 text-left transition hover:border-violet-400/70 hover:bg-violet-950/35"
                >
                  <span className="text-base leading-none">{cmd.icon}</span>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white">{cmd.label}</div>
                    <div className="text-[10px] text-slate-400">{cmd.desc}</div>
                  </div>
                </button>
              ))}
            </div>
          ) : quickMenu === 'checkup' ? (
            <div className="max-h-64 space-y-1.5 overflow-y-auto">
              {dueCheckupPatients.length === 0 ? (
                <div className="rounded-lg border border-emerald-500/35 bg-emerald-950/30 p-3 text-center text-xs text-emerald-200">
                  Mọi phi hành đoàn đều khỏe mạnh! Chờ đợt khám định kỳ tiếp theo.
                </div>
              ) : (
                dueCheckupPatients.slice(0, 8).map((p) => {
                  const roomName = p.roomId ? getRoomById(p.roomId)?.shortName ?? 'Hành lang' : 'Hành lang';
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        if (p.roomId) onNavigateToRoom(p.roomId);
                        setQuickMenu('none');
                      }}
                      className="flex w-full items-center justify-between gap-2 rounded-lg border border-slate-700/70 bg-slate-900/80 px-2.5 py-2 text-left text-xs transition hover:border-emerald-400/70 hover:bg-emerald-950/35"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-bold text-white">{p.name}</div>
                        <div className="text-[10px] text-emerald-300">📍 {roomName}</div>
                      </div>
                      <span className="shrink-0 rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold text-emerald-200">
                        Đi tới
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          ) : (
            <div className="max-h-[65dvh] space-y-2.5 overflow-y-auto pr-0.5">
              <div className="space-y-1.5">
                {ARMORY_WEAPON_RACK.map((w) => {
                  const owned = inventory.some((it) => it.type === w.type && it.durability > 0);
                  return (
                    <button
                      key={w.type}
                      type="button"
                      onClick={() => {
                        onTakeArmoryWeapon?.(w.type);
                        setQuickMenu('none');
                      }}
                      className="flex w-full items-start justify-between gap-2 rounded-lg border border-slate-700/70 bg-slate-900/80 px-2.5 py-2 text-left transition hover:border-sky-400/70 hover:bg-sky-950/35"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white">{w.name}</div>
                        <div className="text-[10px] text-slate-400">{w.desc}</div>
                      </div>
                      <span className="shrink-0 rounded border border-sky-400/40 bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-bold text-sky-200">
                        {owned ? 'Nạp lại' : 'Lấy'}
                      </span>
                    </button>
                  );
                })}
              </div>

              {onUpgradeArmory && (
                <div className="border-t border-slate-700/80 pt-2">
                  <div className="mb-1.5 flex items-center justify-between text-[10px] font-bold text-amber-300">
                    <span>NÂNG CẤP VŨ KHÍ & GIÁP</span>
                    <span className="font-mono text-slate-300">
                      {selfCredits}🪙 · Q:{shipResources?.rawOre ?? 0} · TT:{shipResources?.crystals ?? 0}
                    </span>
                  </div>
                  <div className="space-y-1.5">
                    {ARMORY_UPGRADE_KEYS.map((key) => {
                      const meta = ARMORY_UPGRADE_CATALOG[key];
                      const lv = armoryUpgrades?.[key] ?? 0;
                      const cost = getArmoryUpgradeCost(armoryUpgrades, key);
                      const canAfford =
                        cost !== null &&
                        selfCredits >= cost.credits &&
                        (shipResources?.rawOre ?? 0) >= cost.rawOre &&
                        (shipResources?.crystals ?? 0) >= cost.crystals;
                      return (
                        <div
                          key={key}
                          className="flex items-center justify-between gap-2 rounded-lg border border-slate-700/70 bg-slate-900/80 px-2.5 py-1.5"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 text-[11px] font-bold text-white">
                              <span className="truncate">{meta.name}</span>
                              <span className="rounded bg-slate-800 px-1 font-mono text-[9px] text-sky-300">
                                Lv.{lv}/{meta.maxLv}
                              </span>
                            </div>
                            <div className="text-[9px] text-slate-400">
                              {cost
                                ? `${cost.credits}🪙 · ${cost.rawOre} Quặng${cost.crystals > 0 ? ` · ${cost.crystals} TT` : ''}`
                                : 'Đã đạt tối đa'}
                            </div>
                          </div>
                          {cost ? (
                            <button
                              type="button"
                              disabled={!canAfford}
                              onClick={() => onUpgradeArmory(key)}
                              className="shrink-0 rounded border border-amber-300/60 bg-amber-500 px-2 py-1 text-[10px] font-extrabold text-slate-950 hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              Nâng
                            </button>
                          ) : (
                            <span className="shrink-0 text-[10px] font-bold text-emerald-300">MAX</span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {onSpawnBossBattle && !boardingActive && (
                <div className="border-t border-slate-700/80 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      onSpawnBossBattle();
                      setQuickMenu('none');
                    }}
                    className="flex w-full items-center justify-between rounded-lg border border-rose-400/70 bg-rose-950/80 px-2.5 py-2 text-left text-xs font-bold text-rose-100 hover:bg-rose-900/90"
                  >
                    <span>Triệu hồi Boss Chiến hạm</span>
                    <span className="font-mono text-[10px] text-amber-300">
                      {boardingWins}/{BOSS_BATTLESHIP_WINS_UNLOCK} thắng
                    </span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Floating action notification toast removed per user request */}

      {/* Optional Slide-Over Crew / Chat Drawer */}
      {panel !== 'none' && (
        <div
          className={`pointer-events-auto hud-surface fixed top-[96px] right-2 z-40 flex max-h-[calc(100dvh-160px)] w-[min(300px,calc(100vw-16px))] flex-col overflow-hidden rounded-xl sm:right-4 sm:max-h-[62dvh] ${
            selfShipId === 'enemy' ? 'sm:top-[64px]' : 'sm:top-[246px]'
          }`}
          role="region"
          aria-label={panel === 'crew' ? 'Thành viên trong tàu' : 'Trò chuyện'}
        >
          <div className="flex items-center justify-between border-b border-slate-700/60 px-3.5 py-2.5">
            <h2 className="font-display text-sm font-bold text-white">
              {panel === 'crew'
                ? `Phi hành đoàn (${players.length}/${MAX_PLAYERS_PER_ROOM})`
                : selfIsDead
                ? 'Kênh quan sát (Ẩn)'
                : 'Trò chuyện nội bộ'}
            </h2>
            <button
              type="button"
              onClick={() => setPanel('none')}
              aria-label="Đóng bảng"
              className="flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {panel === 'crew' ? (
            <ul className="divide-y divide-slate-800/80 overflow-y-auto px-3 py-1">
              {players.map((p) => {
                const rm = getRoomById(p.roomId);
                const isFellow = fellowImpostorIds.has(p.id);
                return (
                  <li key={p.id} className={`flex items-center gap-2.5 py-2.5 ${p.isDead ? 'opacity-60' : ''}`}>
                    <span
                      className="h-3.5 w-3.5 shrink-0 rounded-full border border-slate-900"
                      style={{ backgroundColor: SUIT_MAP.get(p.colorId) ?? '#38bdf8' }}
                    />
                    <div className="min-w-0 flex-1">
                      <div
                        className={`flex items-center gap-1 truncate text-xs font-semibold ${
                          isFellow ? 'text-rose-300' : 'text-white'
                        }`}
                      >
                        <span className="truncate">
                          {p.name}
                          {p.id === selfId ? ' (Bạn)' : ''}
                        </span>
                        {!p.isDead && (
                          <span
                            className="shrink-0 rounded px-1 text-[9px] font-bold text-slate-950"
                            style={{ backgroundColor: getRankForPoints(p.rankPoints ?? 0).color }}
                          >
                            {getRankForPoints(p.rankPoints ?? 0).shortLabel}
                          </span>
                        )}
                        {p.isDead && <Skull className="h-3 w-3 shrink-0 text-sky-300" />}
                      </div>
                      <div className="truncate text-[11px] text-slate-400">
                        {p.isDead
                          ? 'Đã bị loại'
                          : p.isDowned
                          ? `🆘 Kiệt sức (${p.carrierIds?.length ?? 0}/2 khiêng)`
                          : rm
                          ? rm.name
                          : 'Hành lang'}
                        {boardingActive && !p.isDead && (
                          <span className={p.shipId === 'enemy' ? ' text-rose-300' : ' text-sky-300'}>
                            {p.shipId === 'enemy' ? ' · Tàu địch' : ' · Tàu K-8'}
                          </span>
                        )}
                        {!p.isDead && p.job && getJobMeta(p.job)
                          ? ` · ${getJobMeta(p.job)!.icon} ${getJobMeta(p.job)!.shortName}`
                          : !p.isDead && p.specialty && gameMode === 'classic'
                          ? ` · ${CREW_SPECIALTY_META[p.specialty].name}`
                          : ''}
                      </div>
                      {!p.isDead && p.currentTask && (
                        <div className="truncate text-[10px] text-cyan-300/85">
                          Việc: {p.currentTask}
                        </div>
                      )}
                      {!p.isDead && isMedic && (
                        <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                          <div
                            className="h-full rounded-full bg-emerald-400"
                            style={{ width: `${Math.max(0, Math.min(100, p.vitals?.hp ?? 100))}%` }}
                          />
                        </div>
                      )}
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <div className="flex items-center gap-1">
                        {!p.isDead && (() => {
                          const pCred = p.credits ?? INITIAL_CREDITS;
                          const isBroke = pCred < 22;
                          return (
                            <span
                              className={`font-mono-num rounded px-1 py-0.5 text-[9px] font-bold ${
                                isBroke
                                  ? 'border border-rose-400/60 bg-rose-950/80 text-rose-200 animate-pulse'
                                  : 'bg-amber-500/15 text-amber-200'
                              }`}
                              title={isBroke ? 'Sắp hết tiền — có thể chuyển khoản hỗ trợ' : 'Số dư tiền lương'}
                            >
                              {pCred}🪙
                            </span>
                          );
                        })()}
                        <span className="font-mono-num text-[10px] text-slate-400">
                          {p.id === selfId ? 'Máy' : p.isBot ? 'AI' : p.linkMode === 'p2p' ? 'P2P' : 'Relay'}
                        </span>
                      </div>
                      <div className="flex items-center gap-1">
                        {p.id !== selfId && !p.isDead && !selfIsDead && onTransferCredits && selfCredits >= 20 && (
                          <>
                            <button
                              type="button"
                              onClick={() => onTransferCredits(p.id, 20)}
                              title={`Chuyển 20🪙 cho ${p.name}`}
                              className="rounded border border-amber-400/60 bg-amber-500/20 px-1 py-0.5 text-[9px] font-bold text-amber-200 hover:bg-amber-500/35 active:scale-95"
                            >
                              +20
                            </button>
                            {selfCredits >= 50 && (
                              <button
                                type="button"
                                onClick={() => onTransferCredits(p.id, 50)}
                                title={`Chuyển 50🪙 cho ${p.name}`}
                                className="rounded border border-amber-400/60 bg-amber-500/25 px-1 py-0.5 text-[9px] font-bold text-amber-100 hover:bg-amber-500/40 active:scale-95"
                              >
                                +50
                              </button>
                            )}
                          </>
                        )}
                        {p.isBot && !p.isDead && onSetSquadRole && (() => {
                          const curRole = p.squadRole ?? (p.boardingRole === 'stay_behind' ? 'caretaker' : 'assault');
                          const meta = SQUAD_ROLE_META[curRole];
                          const nextRole = cycleSquadRole(curRole);
                          return (
                            <button
                              type="button"
                              onClick={() => onSetSquadRole(p.id, nextRole)}
                              title={`Chế độ: ${meta.label} — bấm đổi sang ${SQUAD_ROLE_META[nextRole].label}`}
                              className="rounded px-1.5 py-0.5 text-[9px] font-bold text-slate-950 transition hover:brightness-110 active:scale-95"
                              style={{ backgroundColor: meta.color }}
                            >
                              {meta.badge} {meta.shortLabel}
                            </button>
                          );
                        })()}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <>
              {selfIsDead && (
                <div className="border-b border-sky-500/30 bg-sky-950/60 px-3 py-1.5 text-[11px] text-sky-200">
                  Bạn đã bị loại — chỉ người đã bị loại khác thấy tin nhắn này.
                </div>
              )}
              <div className="flex-1 space-y-2 overflow-y-auto px-3 py-2.5 text-xs">
                {chatMessages.length === 0 ? (
                  <p className="py-4 text-center text-slate-400">Chưa có tin nhắn nào.</p>
                ) : (
                  chatMessages.map((m) => (
                    <div
                      key={m.id}
                      className={`leading-relaxed ${m.isGhost ? 'rounded bg-sky-950/50 px-1.5 py-0.5 text-sky-200' : ''}`}
                    >
                      <span
                        className="font-semibold"
                        style={{ color: m.isGhost ? '#7dd3fc' : SUIT_MAP.get(m.colorId) ?? '#7dd3fc' }}
                      >
                        {m.isGhost ? `[Quan sát] ${m.playerName}:` : `${m.playerName}:`}
                      </span>{' '}
                      <span className="text-slate-100">{m.text}</span>
                    </div>
                  ))
                )}
              </div>
              <form
                onSubmit={handleSubmitChat}
                className="flex items-center gap-1.5 border-t border-slate-700/60 p-2"
              >
                <label htmlFor="chat-input" className="sr-only">
                  Nhập tin nhắn
                </label>
                <input
                  id="chat-input"
                  type="text"
                  maxLength={140}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder={selfIsDead ? 'Nhắn với người đang quan sát...' : 'Nhắn với đồng đội...'}
                  className="min-h-[40px] flex-1 rounded-lg border border-slate-700 bg-[#0b1320] px-2.5 text-xs text-white placeholder:text-slate-500 focus:border-[#38bdf8] focus:outline-none"
                />
                <button
                  type="submit"
                  aria-label="Gửi tin nhắn"
                  className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#38bdf8] text-[#041421] hover:bg-[#7dd3fc]"
                >
                  <Send className="h-4 w-4" />
                </button>
              </form>
            </>
          )}
        </div>
      )}

      {/* Bottom Row: Compact Survival Vitals Left + Action Prompts Center + Zoom & Emotes Right */}
      <div className="flex flex-col items-stretch justify-end gap-1.5 sm:flex-row sm:items-end sm:justify-between sm:gap-2">
        {/* Compact Survival Vitals Strip */}
        {!hudHidden && selfVitals ? (
          <div
            data-testid="vitals-strip"
            className="pointer-events-auto hud-surface hidden flex-col gap-1 rounded-xl border border-slate-600/50 px-2.5 py-2 text-[10px] font-bold text-slate-200 sm:flex sm:w-44"
          >
            <div className="flex items-center gap-1.5">
              <span className="w-8 text-rose-300">Máu</span>
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-800">
                <div className="h-full bg-rose-400 transition-all" style={{ width: `${Math.round(selfVitals.hp)}%` }} />
              </div>
              <span className="font-mono-num w-7 text-right">{Math.round(selfVitals.hp)}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-8 text-amber-300">No</span>
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-800">
                <div className="h-full bg-amber-400 transition-all" style={{ width: `${Math.round(selfVitals.hunger)}%` }} />
              </div>
              <span className="font-mono-num w-7 text-right">{Math.round(selfVitals.hunger)}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-8 text-sky-300">Lực</span>
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-800">
                <div className="h-full bg-sky-400 transition-all" style={{ width: `${Math.round(selfVitals.stamina)}%` }} />
              </div>
              <span className="font-mono-num w-7 text-right">{Math.round(selfVitals.stamina)}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-8 text-fuchsia-300">TT</span>
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-800">
                <div
                  className={`h-full transition-all ${moraleVal < 35 ? 'bg-rose-400' : moraleVal >= 80 ? 'bg-emerald-400' : 'bg-fuchsia-400'}`}
                  style={{ width: `${Math.round(moraleVal)}%` }}
                />
              </div>
              <span className="font-mono-num w-7 text-right">{Math.round(moraleVal)}</span>
            </div>
            <div
              className={`flex items-center gap-1.5 ${bladderVal <= BLADDER_URGENT_THRESHOLD ? 'animate-pulse' : ''}`}
              title="Chỉ số cần đi vệ sinh — vào Phòng Vệ sinh nhấn [N] để giải quyết"
            >
              <span className={`w-8 ${bladderVal <= 15 ? 'text-rose-300' : bladderVal <= 35 ? 'text-amber-300' : 'text-cyan-300'}`}>WC</span>
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-800">
                <div
                  className={`h-full transition-all ${bladderVal <= 15 ? 'bg-rose-400' : bladderVal <= 35 ? 'bg-amber-400' : 'bg-cyan-400'}`}
                  style={{ width: `${Math.round(bladderVal)}%` }}
                />
              </div>
              <span className="font-mono-num w-7 text-right">{Math.round(bladderVal)}</span>
            </div>
            {bladderVal <= BLADDER_URGENT_THRESHOLD && (
              <div className="rounded bg-rose-500/20 px-1.5 py-0.5 text-center text-[9px] font-bold text-rose-200 animate-pulse">
                🚻 Cần đi vệ sinh ngay!
              </div>
            )}
            <div className="mt-0.5 flex items-center justify-between border-t border-slate-700/60 pt-1 text-[10px]">
              <span className="text-emerald-300">O₂ {Math.round(hazards?.oxygenLevel ?? 0)}%</span>
              <span data-testid="antivirus-count" className="font-mono-num text-lime-300">
                ☣ Thuốc {selfVitals.antivirusCharges}/6
              </span>
            </div>
          </div>
        ) : (
          <div className="hidden w-12 sm:block" />
        )}

        {/* Mobile collapsible compact vitals chip stacked cleanly ABOVE action buttons */}
        {!hudHidden && selfVitals && (
          <button
            type="button"
            data-testid="vitals-strip-mobile"
            onClick={() => setMobileVitalsOpen((v) => !v)}
            aria-expanded={mobileVitalsOpen}
            className="pointer-events-auto mx-auto flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 rounded-lg border border-slate-600/50 bg-[#0b1322]/90 px-2.5 py-1 text-[10px] font-bold text-slate-200 shadow sm:hidden"
          >
            <span className="font-mono-num text-rose-300">❤{Math.round(selfVitals.hp)}</span>
            <span className="font-mono-num text-amber-300">🍚{Math.round(selfVitals.hunger)}</span>
            <span className="font-mono-num text-sky-300">⚡{Math.round(selfVitals.stamina)}</span>
            {mobileVitalsOpen && (
              <>
                <span className="font-mono-num text-fuchsia-300">☺{Math.round(moraleVal)}</span>
                <span className={`font-mono-num ${bladderVal <= BLADDER_URGENT_THRESHOLD ? 'text-rose-300 animate-pulse' : 'text-cyan-300'}`}>
                  🚻{Math.round(bladderVal)}
                </span>
                <span className="font-mono-num text-emerald-300">O₂{Math.round(hazards?.oxygenLevel ?? 0)}%</span>
                <span className="font-mono-num text-lime-300">☣{selfVitals.antivirusCharges}</span>
              </>
            )}
            <span className="text-sky-300">
              {mobileVitalsOpen ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
            </span>
          </button>
        )}

        {/* Interactive Repair [E], Mission [F], Spray [G], Report [R], and Impostor [Q/C/X] prompts */}
        <div className="flex max-h-[34dvh] flex-1 flex-wrap items-center justify-center gap-1.5 overflow-y-auto pl-[108px] pr-1 pb-[48px] sm:max-h-none sm:gap-2 sm:overflow-visible sm:px-0 sm:pb-0">
          {selfIsDead && (
            <div className="hud-surface flex items-center gap-2 rounded-xl border border-sky-400/50 bg-sky-950/80 px-3.5 py-2 text-xs font-semibold text-sky-100">
              <Skull className="h-4 w-4 text-sky-300" />
              Bạn đã bị loại · Đang quan sát (chỉ hiện xác trên tàu)
            </div>
          )}

          {!selfIsDead && nearestRepairTask && (() => {
            const repairCheck = canJobRepair(effectiveJob, nearestRepairTask.roomId);
            return (
              <button
                type="button"
                data-testid="open-repair-btn"
                onClick={() => onOpenRepair(nearestRepairTask.stationId)}
                title={repairCheck.reason}
                className={`pointer-events-auto flex min-h-[48px] items-center gap-2 rounded-xl border px-4 py-2 text-sm font-extrabold shadow-lg transition-transform active:scale-95 ${
                  repairCheck.ok
                    ? 'border-amber-300 bg-amber-400 text-slate-950 shadow-[0_8px_24px_rgba(245,158,11,0.45)] hover:bg-amber-300'
                    : 'border-slate-500/70 bg-slate-800/90 text-slate-300 hover:bg-slate-700/90'
                }`}
              >
                {repairCheck.ok ? <Wrench className="h-4 w-4 shrink-0" /> : <Lock className="h-4 w-4 shrink-0 text-amber-300" />}
                <span className="truncate">
                  {repairCheck.ok
                    ? `Sửa: ${FAULT_TYPE_META[nearestRepairTask.type].shortName} [E]`
                    : `Cần ${repairCheck.requiredLabel} để sửa`}
                </span>
              </button>
            );
          })()}
          {!selfIsDead && nearestMission && !(nearestMission.id === 'mis_dining_cook' && currentRoomId === 'dining' && onOpenDiningShop && effectiveJob !== 'chef') && (() => {
            const missionCheck = canJobDoMission(effectiveJob, nearestMission.roomId);
            return (
              <button
                type="button"
                data-testid="open-mission-btn"
                onClick={() => onOpenMission(nearestMission.id)}
                title={missionCheck.reason}
                className={`pointer-events-auto flex min-h-[48px] items-center gap-2 rounded-xl border px-4 py-2 text-sm font-extrabold shadow-lg transition-transform active:scale-95 ${
                  missionCheck.ok
                    ? 'border-teal-200 bg-teal-400 text-teal-950 shadow-[0_8px_24px_rgba(45,212,191,0.4)] hover:bg-teal-300'
                    : 'border-slate-500/70 bg-slate-800/90 text-slate-300 hover:bg-slate-700/90'
                }`}
              >
                {missionCheck.ok ? <Sparkles className="h-4 w-4 shrink-0" /> : <Lock className="h-4 w-4 shrink-0 text-teal-300" />}
                <span className="truncate">
                  {missionCheck.ok
                    ? `${nearestMission.shortName} [F]`
                    : `Cần ${missionCheck.requiredJob?.shortName ?? 'đúng nghề'}: ${nearestMission.shortName}`}
                </span>
              </button>
            );
          })()}
          {!selfIsDead && !selfIsDowned && currentRoomId === 'dining' && onOpenDiningShop && (
            <button
              type="button"
              data-testid="open-dining-shop-btn"
              onClick={onOpenDiningShop}
              className="pointer-events-auto flex min-h-[48px] items-center gap-2 rounded-xl border border-amber-200 bg-amber-400 px-4 py-2 text-sm font-extrabold text-slate-950 shadow-[0_8px_24px_rgba(245,158,11,0.4)] transition-transform hover:bg-amber-300 active:scale-95"
            >
              <UtensilsCrossed className="h-4 w-4 shrink-0" />
              <span>{effectiveJob === 'chef' ? 'Căng tin & Nấu bếp [F]' : 'Mua đồ ăn [F]'}</span>
            </button>
          )}
          {!selfIsDead && !selfIsDowned && currentRoomId === 'restroom' && onUseRestroom && (
            <button
              type="button"
              data-testid="use-restroom-btn"
              onClick={onUseRestroom}
              className={`pointer-events-auto flex min-h-[48px] items-center gap-2 rounded-xl border px-4 py-2 text-sm font-extrabold shadow-lg transition-transform active:scale-95 ${
                bladderVal <= BLADDER_URGENT_THRESHOLD
                  ? 'border-rose-200 bg-cyan-400 text-slate-950 animate-pulse hover:bg-cyan-300'
                  : 'border-cyan-200 bg-cyan-500 text-slate-950 hover:bg-cyan-400'
              }`}
            >
              <span>🚻 Đi vệ sinh [N]</span>
            </button>
          )}
          {!selfIsDead && nearestSprayTarget && onSprayAntivirus && (
            <button
              type="button"
              data-testid="spray-antivirus-btn"
              onClick={() => onSprayAntivirus(nearestSprayTarget.kind, nearestSprayTarget.id)}
              className={`pointer-events-auto flex min-h-[48px] items-center gap-2 rounded-xl border px-4 py-2 text-sm font-extrabold shadow-lg transition-transform active:scale-95 ${
                hasWeaponOrSpray
                  ? 'border-lime-200 bg-lime-400 text-lime-950 hover:bg-lime-300'
                  : 'border-rose-400 bg-rose-950/90 text-rose-200'
              }`}
            >
              <SprayCan className="h-4 w-4 shrink-0" />
              <span className="truncate">
                {equippedWeapon
                  ? `${ITEM_CATALOG[equippedWeapon.type].shortName} (${equippedWeapon.durability}/${equippedWeapon.maxDurability}) · ${nearestSprayTarget.label} [G]`
                  : (selfVitals?.antivirusCharges ?? 0) > 0
                  ? `Xịt ${nearestSprayTarget.label} [G]`
                  : 'Hết vũ khí/thuốc! Mở kho [I]'}
              </span>
            </button>
          )}

          {!selfIsDead && nearestBreachId && onWeldBreach && (() => {
            const weldCheck = canJobWeldBreach(effectiveJob);
            return (
              <button
                type="button"
                data-testid="weld-breach-btn"
                onClick={() => onWeldBreach(nearestBreachId)}
                title={weldCheck.reason}
                className={`pointer-events-auto flex min-h-[48px] items-center gap-2 rounded-xl border px-4 py-2 text-sm font-extrabold shadow-lg transition-transform active:scale-95 ${
                  weldCheck.ok
                    ? 'border-amber-200 bg-rose-600 text-white shadow-[0_8px_24px_rgba(225,29,72,0.55)] hover:bg-rose-500 animate-pulse'
                    : 'border-slate-500/70 bg-slate-800/90 text-slate-300 hover:bg-slate-700/90'
                }`}
              >
                {weldCheck.ok ? <Wrench className="h-4 w-4 shrink-0" /> : <Lock className="h-4 w-4 shrink-0 text-rose-300" />}
                <span>{weldCheck.ok ? 'Hàn vết nứt vỏ tàu [H]' : `Cần ${weldCheck.requiredLabel} để hàn`}</span>
              </button>
            );
          })()}

          {!selfIsDead && currentRoomId === 'helm' && onOpenHelmFlight && (
            <button
              type="button"
              data-testid="open-helm-flight-btn"
              onClick={onOpenHelmFlight}
              className="pointer-events-auto flex min-h-[48px] items-center gap-2 rounded-xl border border-sky-200 bg-sky-500 px-4 py-2 text-sm font-extrabold text-slate-950 shadow-[0_8px_24px_rgba(56,189,248,0.45)] transition-transform hover:bg-sky-400 active:scale-95"
            >
              <Navigation className="h-4 w-4 shrink-0" />
              <span>Bản đồ vũ trụ [P]</span>
            </button>
          )}

          {!selfIsDead && !selfIsDowned && nearAirlock && onToggleAirlock && (
            <button
              type="button"
              data-testid="toggle-airlock-btn"
              onClick={onToggleAirlock}
              className={`pointer-events-auto flex min-h-[48px] items-center gap-2 rounded-xl border px-4 py-2 text-sm font-extrabold shadow-lg transition-transform active:scale-95 ${
                airlockOpen
                  ? 'border-amber-200 bg-amber-500 text-slate-950 hover:bg-amber-400'
                  : 'border-sky-200 bg-sky-600 text-white hover:bg-sky-500'
              }`}
            >
              <DoorClosed className="h-4 w-4 shrink-0" />
              <span>{airlockOpen ? 'Đóng cửa ra/vào tàu [O]' : 'Mở cửa ra/vào tàu [O]'}</span>
            </button>
          )}

          {!selfIsDead && !selfIsDowned && nearAirlock && boardingActive && airlockOpen && (
            <div className="pointer-events-none flex min-h-[40px] items-center gap-2 rounded-xl border border-emerald-400/60 bg-slate-950/90 px-3 py-1.5 text-xs font-bold text-emerald-200 shadow-lg">
              <span>{selfShipId === 'enemy' ? '▲ Đi lên qua cầu để về Tàu K-8' : '▲ Đi lên qua cầu đổ bộ sang tàu địch'}</span>
            </div>
          )}

          {!selfIsDead && !selfIsDowned && boardingActive && onBoardingAttack && (
            <button
              type="button"
              data-testid="boarding-attack-btn"
              onClick={onBoardingAttack}
              className="pointer-events-auto flex min-h-[48px] items-center gap-2 rounded-xl border border-rose-200 bg-rose-600 px-4 py-2 text-sm font-extrabold text-white shadow-[0_8px_24px_rgba(225,29,72,0.5)] transition-transform hover:bg-rose-500 active:scale-95"
            >
              <Swords className="h-4 w-4 shrink-0" />
              <span>Tấn công [Space]</span>
            </button>
          )}

          {!selfIsDead && !selfIsDowned && selfShipId === 'enemy' && canSabotageRoom && onBoardingSabotage && (
            <button
              type="button"
              data-testid="boarding-sabotage-btn"
              onClick={onBoardingSabotage}
              className="pointer-events-auto flex min-h-[48px] items-center gap-2 rounded-xl border border-amber-200 bg-orange-600 px-4 py-2 text-sm font-extrabold text-white shadow-lg transition-transform hover:bg-orange-500 active:scale-95 animate-pulse"
            >
              <Flame className="h-4 w-4 shrink-0" />
              <span>Đánh phá phòng [E]</span>
            </button>
          )}

          {!selfIsDead && !selfIsDowned && selfShipId === 'enemy' && canLootRoom && onBoardingLoot && (
            <button
              type="button"
              data-testid="boarding-loot-btn"
              onClick={onBoardingLoot}
              className="pointer-events-auto flex min-h-[48px] items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-500 px-4 py-2 text-sm font-extrabold text-emerald-950 shadow-lg transition-transform hover:bg-emerald-400 active:scale-95 animate-pulse"
            >
              <Coins className="h-4 w-4 shrink-0" />
              <span>Cướp đồ [F]</span>
            </button>
          )}

          {!selfIsDead && !selfIsDowned && nearDownedEnemy && onCarryEnemyPrisoner && (
            <button
              type="button"
              onClick={() => onCarryEnemyPrisoner(nearDownedEnemy.id)}
              className="pointer-events-auto flex min-h-[48px] items-center gap-2 rounded-xl border border-violet-200 bg-violet-600 px-4 py-2 text-sm font-extrabold text-white shadow-lg transition-transform hover:bg-violet-500 active:scale-95"
            >
              <Lock className="h-4 w-4 shrink-0" />
              <span>Bắt tù binh ({nearDownedEnemy.name})</span>
            </button>
          )}

          {!selfIsDead && !selfIsDowned && carryingEnemyId && nearBrig && onLockPrisonerBrig && (
            <button
              type="button"
              onClick={onLockPrisonerBrig}
              className="pointer-events-auto flex min-h-[48px] items-center gap-2 rounded-xl border border-violet-200 bg-violet-500 px-4 py-2 text-sm font-extrabold text-slate-950 shadow-lg transition-transform hover:bg-violet-400 active:scale-95 animate-pulse"
            >
              <Lock className="h-4 w-4 shrink-0" />
              <span>Nhốt vào Phòng Giam</span>
            </button>
          )}

          {!selfIsDead && !selfIsDowned && currentRoomId === 'armory' && (onTakeArmoryWeapon || onUpgradeArmory) && (
            <button
              type="button"
              onClick={() => setQuickMenu((m) => (m === 'armory' ? 'none' : 'armory'))}
              className="pointer-events-auto flex min-h-[48px] items-center gap-2 rounded-xl border border-sky-200 bg-sky-600 px-4 py-2 text-sm font-extrabold text-white shadow-[0_8px_24px_rgba(2,132,199,0.45)] transition-transform hover:bg-sky-500 active:scale-95"
            >
              <Swords className="h-4 w-4 shrink-0" />
              <span>Vũ khí & Nâng cấp</span>
            </button>
          )}

          {!selfIsDead &&
            !selfIsDowned &&
            portableRationItem &&
            onQuickEatRation &&
            (selfVitals?.hunger ?? 100) < 75 && (
              <button
                type="button"
                onClick={() => onQuickEatRation(portableRationItem.id)}
                className="pointer-events-auto flex min-h-[48px] items-center gap-2 rounded-xl border border-amber-200 bg-amber-500 px-3.5 py-2 text-xs font-extrabold text-slate-950 shadow-lg transition-transform hover:bg-amber-400 active:scale-95 sm:text-sm"
              >
                <UtensilsCrossed className="h-4 w-4 shrink-0" />
                <span>
                  Ăn lương khô ({portableRationItem.durability}/{portableRationItem.maxDurability})
                </span>
              </button>
            )}

          {!selfIsDead && !selfIsDowned && nearestCheckupPatient && onPerformCheckup && !(nearestDownedId && nearestDownedRoomId === 'medbay') && (
            <button
              type="button"
              onClick={() => onPerformCheckup(nearestCheckupPatient.id)}
              className="pointer-events-auto flex min-h-[48px] items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-500 px-4 py-2 text-sm font-extrabold text-emerald-950 shadow-[0_8px_24px_rgba(16,185,129,0.45)] transition-transform hover:bg-emerald-400 active:scale-95 animate-pulse"
            >
              <Stethoscope className="h-4 w-4 shrink-0" />
              <span>Khám định kỳ: {nearestCheckupPatient.name} [T]</span>
            </button>
          )}

          {selfIsDowned && !selfIsDead && (
            <div className="pointer-events-auto flex items-center gap-2 rounded-xl border border-rose-400/80 bg-rose-950/95 px-4 py-2.5 text-xs font-bold text-rose-100 shadow-lg animate-pulse sm:text-sm">
              <HeartPulse className="h-4 w-4 shrink-0 text-rose-300" />
              <span>
                {selfPlayer?.roomId === 'medbay'
                  ? 'Đang ở Phòng Y tế — chờ đồng đội/AI chữa trị!'
                  : `Bạn đang hết máu! Chờ đồng đội/AI khiêng về Phòng Y tế (1 người khiêng chậm, 2 người nhanh — ${selfPlayer?.carrierIds?.length ?? 0}/2)`}
              </span>
            </div>
          )}

          {!selfIsDead && !selfIsDowned && nearestDownedId && nearestDownedRoomId === 'medbay' && onTreatDowned && (() => {
            const docCheck = canJobTreatDowned(effectiveJob);
            return (
              <button
                type="button"
                data-testid="treat-downed-btn"
                onClick={() => onTreatDowned(nearestDownedId)}
                title={docCheck.reason}
                className={`pointer-events-auto flex min-h-[48px] items-center gap-2 rounded-xl border px-4 py-2 text-sm font-extrabold shadow-lg transition-transform active:scale-95 ${
                  docCheck.ok
                    ? 'border-emerald-200 bg-emerald-500 text-emerald-950 hover:bg-emerald-400 animate-pulse'
                    : 'border-slate-500/70 bg-slate-800/90 text-slate-300 hover:bg-slate-700/90'
                }`}
              >
                {docCheck.ok ? <HeartPulse className="h-4 w-4 shrink-0" /> : <Lock className="h-4 w-4 shrink-0 text-emerald-300" />}
                <span>
                  {docCheck.ok ? `Chữa trị: ${nearestDownedName ?? 'đồng đội'} [T]` : 'Cần Bác sĩ để chữa trị'}
                </span>
              </button>
            );
          })()}

          {!selfIsDead && !selfIsDowned && selfCarryingDownedId && onDropDowned && (() => {
            const carriedTarget = players.find((p) => p.id === selfCarryingDownedId);
            const carryingCount = carriedTarget?.carrierIds?.length ?? 1;
            return (
              <button
                type="button"
                data-testid="drop-downed-btn"
                onClick={() => onDropDowned(selfCarryingDownedId)}
                className="pointer-events-auto flex min-h-[48px] items-center gap-2 rounded-xl border border-amber-200 bg-amber-600 px-4 py-2 text-sm font-extrabold text-white shadow-lg transition-transform hover:bg-amber-500 active:scale-95"
              >
                <span>
                  {carryingCount >= 2
                    ? 'Đang khiêng nhanh (2/2) — Thả xuống [K]'
                    : 'Đang khiêng chậm (1/2) — Thả xuống [K]'}
                </span>
              </button>
            );
          })()}

          {!selfIsDead &&
            !selfIsDowned &&
            !selfCarryingDownedId &&
            nearestDownedId &&
            nearestDownedCarriers < 2 &&
            onCarryDowned && (
              <button
                type="button"
                data-testid="carry-downed-btn"
                onClick={() => onCarryDowned(nearestDownedId)}
                className="pointer-events-auto flex min-h-[48px] items-center gap-2 rounded-xl border border-rose-200 bg-rose-600 px-4 py-2 text-sm font-extrabold text-white shadow-lg transition-transform hover:bg-rose-500 active:scale-95 animate-pulse"
              >
                <HeartPulse className="h-4 w-4 shrink-0" />
                <span>
                  Khiêng {nearestDownedName ?? 'đồng đội'} ({nearestDownedCarriers}/2{nearestDownedCarriers === 0 ? ' · 1 người chậm' : ' · vào nhanh'}) [K]
                </span>
              </button>
            )}

          {!selfIsDead && !selfIsDowned && currentRoomId === 'career_hall' && onOpenJobHall && (
            <button
              type="button"
              data-testid="career-hall-btn"
              onClick={onOpenJobHall}
              className="pointer-events-auto flex min-h-[48px] items-center gap-2 rounded-xl border border-sky-200 bg-sky-500 px-4 py-2 text-sm font-extrabold text-slate-950 shadow-lg transition-transform hover:bg-sky-400 active:scale-95"
            >
              <Briefcase className="h-4 w-4 shrink-0" />
              <span>{selfJobMeta ? `Đổi nghề (${selfJobMeta.shortName}) [J]` : 'Chọn nghề [J]'}</span>
            </button>
          )}

          {!selfIsDead && currentRoomId === 'map_room' && (
            <button
              type="button"
              data-testid="open-map-room-btn"
              onClick={onOpenMap}
              className="pointer-events-auto flex min-h-[48px] items-center gap-2 rounded-xl border border-cyan-200 bg-cyan-600 px-4 py-2 text-sm font-extrabold text-white shadow-lg transition-transform hover:bg-cyan-500 active:scale-95"
            >
              <MapIcon className="h-4 w-4 shrink-0" />
              <span>Xem bản đồ & lỗi [M]</span>
            </button>
          )}

          {!selfIsDead && (isSleepRoom(currentRoomId) || selfVitals?.isSleeping) && onToggleSleep && (
            <button
              type="button"
              data-testid="toggle-sleep-btn"
              onClick={onToggleSleep}
              className={`pointer-events-auto flex min-h-[48px] items-center gap-2 rounded-xl border px-4 py-2 text-sm font-extrabold shadow-lg transition-transform active:scale-95 ${
                selfVitals?.isSleeping
                  ? 'border-indigo-200 bg-indigo-500 text-white hover:bg-indigo-400'
                  : 'border-indigo-300/80 bg-indigo-900/95 text-indigo-100 hover:bg-indigo-800'
              }`}
            >
              <Moon className="h-4 w-4 shrink-0" />
              <span>{selfVitals?.isSleeping ? 'Thức dậy [Z]' : 'Ngủ hồi sức [Z]'}</span>
            </button>
          )}

          {!selfIsDead && gameMode === 'classic' && nearestBodyToReport && (
            <button
              type="button"
              data-testid="report-body-btn"
              onClick={() => onReportBody(nearestBodyToReport.id)}
              className="pointer-events-auto flex min-h-[48px] items-center gap-2 rounded-xl border border-amber-200 bg-rose-600 px-4 py-2 text-sm font-extrabold text-white shadow-[0_8px_24px_rgba(225,29,72,0.55)] transition-transform hover:bg-rose-500 active:scale-95 animate-pulse"
            >
              <Megaphone className="h-4 w-4 shrink-0" />
              <span className="truncate">Báo cáo: {nearestBodyToReport.victimName} [R]</span>
            </button>
          )}

          {!selfIsDead && !isImpostor && canVent && nearestVentId && onOpenVentPanel && (
            <button
              type="button"
              data-testid="subrole-vent-btn"
              onClick={onOpenVentPanel}
              className="pointer-events-auto flex min-h-[48px] items-center gap-2 rounded-xl border border-amber-300/90 bg-amber-900/95 px-3.5 py-2 text-sm font-extrabold text-amber-50 shadow-lg transition-transform hover:bg-amber-800 active:scale-95"
            >
              <LogIn className="h-4 w-4 shrink-0" />
              <span>Chui cống [V]</span>
            </button>
          )}

          {!selfIsDead && onSabotageCctv && (isImpostor || selfSubRole === 'double_agent') && hazards?.powerOutage && (
            <button
              type="button"
              data-testid="sabotage-cctv-btn"
              disabled={!cctvSabCheck.ok}
              onClick={onSabotageCctv}
              title={cctvSabCheck.reason ?? 'Cắt nguồn Camera khi tàu mất điện'}
              className="pointer-events-auto flex min-h-[48px] items-center gap-2 rounded-xl border border-fuchsia-300/80 bg-fuchsia-950/95 px-3.5 py-2 text-sm font-extrabold text-fuchsia-100 shadow-lg transition-transform hover:bg-fuchsia-900 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <VideoOff className="h-4 w-4 shrink-0" />
              <span>{cctvSabCheck.ok ? 'Cắt Camera' : cctvSabCheck.reason ?? 'Hồi chiêu'}</span>
            </button>
          )}

          {!selfIsDead && isImpostor && (
            <>
              <button
                type="button"
                data-testid="impostor-kill-btn"
                disabled={!nearestKillTargetId || killCooldownSec > 0}
                onClick={() => nearestKillTargetId && onKill(nearestKillTargetId)}
                className="pointer-events-auto flex min-h-[48px] items-center gap-2 rounded-xl border border-rose-300 bg-rose-600 px-4 py-2 text-sm font-extrabold text-white shadow-[0_8px_24px_rgba(225,29,72,0.45)] transition-transform hover:bg-rose-500 active:scale-95 disabled:cursor-not-allowed disabled:border-slate-600 disabled:bg-slate-800/90 disabled:text-slate-400 disabled:shadow-none"
              >
                <Skull className="h-4 w-4 shrink-0" />
                <span className="font-mono-num truncate">
                  {killCooldownSec > 0
                    ? `Giết (${killCooldownSec}s)`
                    : nearestKillTargetName
                    ? `Giết: ${nearestKillTargetName} [Q]`
                    : 'Giết [Q]'}
                </span>
              </button>

              {nearestVentId && onOpenVentPanel && (
                <button
                  type="button"
                  data-testid="impostor-vent-btn"
                  onClick={onOpenVentPanel}
                  className="pointer-events-auto flex min-h-[48px] items-center gap-2 rounded-xl border border-rose-300/90 bg-rose-900/95 px-3.5 py-2 text-sm font-extrabold text-rose-50 shadow-[0_8px_20px_rgba(190,18,60,0.45)] transition-transform hover:bg-rose-800 active:scale-95"
                >
                  <LogIn className="h-4 w-4 shrink-0" />
                  <span>Chui cống [V]</span>
                </button>
              )}

              <button
                type="button"
                data-testid="impostor-door-btn"
                onClick={onOpenDoorPanel}
                className="pointer-events-auto flex min-h-[48px] items-center gap-2 rounded-xl border border-rose-400/80 bg-[#2a0f18]/95 px-3.5 py-2 text-sm font-bold text-rose-100 shadow-lg transition-transform hover:bg-rose-950 active:scale-95"
              >
                <DoorClosed className="h-4 w-4 shrink-0" />
                <span>Cửa [C]</span>
              </button>

              <button
                type="button"
                data-testid="impostor-emergency-btn"
                disabled={emergencyActive || emergencyCooldownSec > 0}
                onClick={onTriggerEmergency}
                className="pointer-events-auto flex min-h-[48px] items-center gap-2 rounded-xl border border-amber-400/80 bg-amber-600 px-3.5 py-2 text-sm font-extrabold text-slate-950 shadow-lg transition-transform hover:bg-amber-500 active:scale-95 disabled:cursor-not-allowed disabled:border-slate-600 disabled:bg-slate-800/90 disabled:text-slate-400 disabled:shadow-none"
              >
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span className="font-mono-num truncate">
                  {emergencyActive
                    ? `Đang lỗi (${emergencyLeftSec}s)`
                    : emergencyCooldownSec > 0
                    ? `Lỗi khẩn (${emergencyCooldownSec}s)`
                    : 'Lỗi khẩn [X]'}
                </span>
              </button>
            </>
          )}

          {!selfIsDead && isSurvivalSaboteur && gameMode === 'survival' && (
            <button
              type="button"
              data-testid="saboteur-knockout-btn"
              disabled={!nearestKillTargetId || killCooldownSec > 0}
              onClick={() => nearestKillTargetId && onKill(nearestKillTargetId)}
              className="pointer-events-auto flex min-h-[48px] items-center gap-2 rounded-xl border border-rose-300 bg-rose-700 px-3.5 py-2 text-sm font-extrabold text-white shadow-lg transition-transform hover:bg-rose-600 active:scale-95 disabled:cursor-not-allowed disabled:border-slate-600 disabled:bg-slate-800/90 disabled:text-slate-400"
            >
              <Skull className="h-4 w-4 shrink-0" />
              <span className="font-mono-num truncate">
                {killCooldownSec > 0
                  ? `Đánh gục (${killCooldownSec}s)`
                  : nearestKillTargetName
                  ? `Đánh gục: ${nearestKillTargetName} [Q]`
                  : 'Đánh gục [Q]'}
              </span>
            </button>
          )}

          {!selfIsDead && isAnySaboteur && (
            <>
              {onSaboteurBlackout && (
                <button
                  type="button"
                  disabled={blackoutCooldownSec > 0}
                  onClick={onSaboteurBlackout}
                  className="pointer-events-auto flex min-h-[48px] items-center gap-1.5 rounded-xl border border-violet-300/80 bg-violet-950/95 px-3 py-2 text-xs font-extrabold text-violet-100 shadow-lg hover:bg-violet-900 disabled:opacity-45 sm:text-sm"
                >
                  <Zap className="h-4 w-4 shrink-0 text-amber-300" />
                  <span className="font-mono-num">
                    {blackoutCooldownSec > 0 ? `Mất điện (${blackoutCooldownSec}s)` : 'Mất điện'}
                  </span>
                </button>
              )}
              {onSaboteurDisguise && (
                <button
                  type="button"
                  disabled={disguiseCooldownSec > 0}
                  onClick={onSaboteurDisguise}
                  className="pointer-events-auto flex min-h-[48px] items-center gap-1.5 rounded-xl border border-slate-300/80 bg-slate-900/95 px-3 py-2 text-xs font-extrabold text-slate-100 shadow-lg hover:bg-slate-800 disabled:opacity-45 sm:text-sm"
                >
                  <EyeOff className="h-4 w-4 shrink-0 text-sky-300" />
                  <span className="font-mono-num">
                    {disguisedSecLeft > 0
                      ? `Đang ẩn (${disguisedSecLeft}s)`
                      : disguiseCooldownSec > 0
                      ? `Ẩn da (${disguiseCooldownSec}s)`
                      : 'Ẩn màu da'}
                  </span>
                </button>
              )}
              {onSaboteurDamage && (
                <button
                  type="button"
                  disabled={damageCooldownSec > 0}
                  onClick={onSaboteurDamage}
                  className="pointer-events-auto flex min-h-[48px] items-center gap-1.5 rounded-xl border border-orange-300/80 bg-orange-950/95 px-3 py-2 text-xs font-extrabold text-orange-100 shadow-lg hover:bg-orange-900 disabled:opacity-45 sm:text-sm"
                >
                  <Flame className="h-4 w-4 shrink-0 text-orange-300" />
                  <span className="font-mono-num">
                    {damageCooldownSec > 0 ? `Phá tàu (${damageCooldownSec}s)` : 'Phá hoại'}
                  </span>
                </button>
              )}
            </>
          )}
        </div>

        {!hudHidden && (
        <div className="flex items-end justify-end gap-1.5 sm:gap-2">
        {emotesOpen && (
          <div className="pointer-events-auto hud-surface flex max-w-[calc(100vw-160px)] items-center gap-1 overflow-x-auto rounded-xl p-1 sm:max-w-none sm:p-1.5">
            {EMOTES.map((em) => (
              <button
                key={em.id}
                type="button"
                onClick={() => {
                  onSendEmote(em.id);
                  setEmotesOpen(false);
                }}
                aria-label={`Biểu cảm ${em.label}`}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-lg hover:bg-slate-700/60 active:scale-95 sm:h-11 sm:w-11 sm:text-xl"
              >
                {em.symbol}
              </button>
            ))}
          </div>
        )}

        <div className="pointer-events-auto flex flex-row items-center gap-1.5 sm:flex-col sm:items-end">
          <div className="flex flex-row items-center gap-1.5 sm:hidden">
            <button
              type="button"
              onClick={onLeaveRoom}
              aria-label="Rời phòng"
              className="hud-surface flex h-10 w-10 items-center justify-center rounded-full text-slate-300 hover:border-rose-400/70 hover:text-rose-200"
            >
              <LogOut className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
              className="hud-surface flex h-10 w-10 items-center justify-center rounded-full text-slate-200 hover:text-white"
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
          </div>

          <div className="hidden items-center gap-1 sm:flex">
            <button
              type="button"
              onClick={onZoomOut}
              aria-label="Thu nhỏ"
              className="hud-surface flex h-10 w-10 items-center justify-center rounded-lg text-slate-200 hover:text-white"
            >
              <ZoomOut className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onZoomIn}
              aria-label="Phóng to"
              className="hud-surface flex h-10 w-10 items-center justify-center rounded-lg text-slate-200 hover:text-white"
            >
              <ZoomIn className="h-4 w-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setEmotesOpen((o) => !o)}
            aria-label="Mở biểu cảm"
            aria-pressed={emotesOpen}
            className={`hud-surface flex h-10 w-10 items-center justify-center rounded-full transition-colors sm:h-12 sm:w-12 ${
              emotesOpen ? 'border-[#38bdf8] text-[#7dd3fc]' : 'text-slate-100 hover:text-white'
            }`}
          >
            <Smile className="h-5 w-5" />
          </button>
        </div>
        </div>
        )}
      </div>
    </div>
  );
});
