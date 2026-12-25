import type {
  AiCommandKind,
  MvpBadgeAward,
  PersonalUpgradeKey,
  PersonalUpgrades,
  PlayerMatchStats,
  ShiftGoal,
} from './features';

export type GamePhase = 'title' | 'playing';
export type GameMode = 'classic' | 'survival' | 'zombie';

export type RoomId =
  | 'helm'
  | 'turret'
  | 'map_room'
  | 'shields'
  | 'dining'
  | 'lounge'
  | 'dorm'
  | 'medbay'
  | 'restroom'
  | 'zen_oxygen'
  | 'electrical'
  | 'armory'
  | 'aux_engine_1'
  | 'aux_engine_2'
  | 'aux_engine_3'
  | 'main_engine'
  | 'bio_lab'
  | 'cargo_bay'
  | 'hydroponics'
  | 'gym'
  | 'comms'
  | 'supply_dock'
  | 'asteroid_collector'
  | 'ore_refinery'
  | 'observatory'
  | 'sleep_bay'
  | 'robotics_bay'
  | 'navigation_archive'
  | 'water_plant'
  | 'shuttle_bay'
  | 'career_hall';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type PropKind =
  | 'table_dining'
  | 'counter_galley'
  | 'sofa_lounge'
  | 'coffee_table'
  | 'plant_pot'
  | 'bunk_bed'
  | 'locker_bank'
  | 'med_bed'
  | 'med_scanner'
  | 'med_cabinet'
  | 'toilet_stall'
  | 'sink_counter'
  | 'helm_console'
  | 'pilot_chair'
  | 'turret_mount'
  | 'ammo_crate'
  | 'holo_table'
  | 'map_console'
  | 'shield_core'
  | 'shield_console'
  | 'zen_pond'
  | 'zen_tree'
  | 'zen_stone'
  | 'o2_tank'
  | 'elec_panel'
  | 'elec_coil'
  | 'weapon_rack'
  | 'armory_desk'
  | 'aux_turbine'
  | 'main_reactor'
  | 'pipe_console'
  | 'bio_tank'
  | 'cargo_crate'
  | 'hydro_bed'
  | 'gym_rack'
  | 'comms_dish'
  | 'supply_beacon'
  | 'mining_rig'
  | 'refinery_furnace';

export interface ShipProp {
  id: string;
  kind: PropKind;
  x: number;
  y: number;
  w: number;
  h: number;
  solid: boolean;
  label?: string;
}

export interface RoomDef {
  id: RoomId;
  name: string;
  shortName: string;
  role: string;
  x: number;
  y: number;
  w: number;
  h: number;
  floorBase: string;
  floorAccent: string;
  wallTrim: string;
  labelColor: string;
  waypointX: number;
  waypointY: number;
  sector: 'bow' | 'mid' | 'north' | 'south' | 'stern';
}

export interface CorridorDef extends Rect {
  id: string;
  label?: string;
}

export interface DoorwayDef extends Rect {
  id: string;
  roomId: RoomId;
  orientation: 'h' | 'v';
}

export interface SuitColor {
  id: string;
  name: string;
  primary: string;
  shadow: string;
  visor: string;
}

export const SUIT_COLORS: SuitColor[] = [
  { id: 'sky', name: 'Xanh trời', primary: '#38bdf8', shadow: '#0284c7', visor: '#e0f2fe' },
  { id: 'coral', name: 'Đỏ san hô', primary: '#f87171', shadow: '#b91c1c', visor: '#fee2e2' },
  { id: 'amber', name: 'Vàng hổ phách', primary: '#fbbf24', shadow: '#b45309', visor: '#fef3c7' },
  { id: 'jade', name: 'Xanh ngọc', primary: '#34d399', shadow: '#047857', visor: '#d1fae5' },
  { id: 'lavender', name: 'Tím oải hương', primary: '#a78bfa', shadow: '#6d28d9', visor: '#ede9fe' },
  { id: 'tangerine', name: 'Cam rực', primary: '#fb923c', shadow: '#c2410c', visor: '#ffedd5' },
  { id: 'ivory', name: 'Trắng ngà', primary: '#e2e8f0', shadow: '#64748b', visor: '#38bdf8' },
  { id: 'rose', name: 'Hồng phấn', primary: '#f472b6', shadow: '#be185d', visor: '#fce7f3' },
  { id: 'cyan', name: 'Xanh lơ', primary: '#22d3ee', shadow: '#0e7490', visor: '#cffafe' },
  { id: 'lime', name: 'Xanh cốm', primary: '#a3e635', shadow: '#4d7c0f', visor: '#ecfccb' },
  { id: 'indigo', name: 'Chàm sâu', primary: '#818cf8', shadow: '#4338ca', visor: '#e0e7ff' },
  { id: 'teal', name: 'Xanh mòng két', primary: '#2dd4bf', shadow: '#0f766e', visor: '#ccfbf1' },
  { id: 'crimson', name: 'Đỏ đô', primary: '#e11d48', shadow: '#881337', visor: '#ffe4e6' },
  { id: 'gold', name: 'Vàng đồng', primary: '#eab308', shadow: '#854d0e', visor: '#fef9c3' },
  { id: 'slate', name: 'Xám thép', primary: '#94a3b8', shadow: '#334155', visor: '#f1f5f9' },
  { id: 'fuchsia', name: 'Tím hồng', primary: '#e879f9', shadow: '#a21caf', visor: '#fae8ff' },
  // 16 expanded colors (32 total)
  { id: 'emerald', name: 'Lục bảo', primary: '#10b981', shadow: '#065f46', visor: '#a7f3d0' },
  { id: 'scarlet', name: 'Đỏ tươi', primary: '#ef4444', shadow: '#991b1b', visor: '#fecaca' },
  { id: 'navy', name: 'Xanh hải quân', primary: '#3b82f6', shadow: '#1e3a8a', visor: '#dbeafe' },
  { id: 'violet', name: 'Tím đậm', primary: '#8b5cf6', shadow: '#4c1d95', visor: '#ddd6fe' },
  { id: 'mint', name: 'Bạc hà', primary: '#6ee7b7', shadow: '#059669', visor: '#ecfdf5' },
  { id: 'peach', name: 'Cam đào', primary: '#fdba74', shadow: '#ea580c', visor: '#fff7ed' },
  { id: 'magenta', name: 'Đỏ thắm hồng', primary: '#ec4899', shadow: '#9d174d', visor: '#fdf2f8' },
  { id: 'sun', name: 'Vàng nắng', primary: '#fde047', shadow: '#a16207', visor: '#fefce8' },
  { id: 'aqua', name: 'Xanh biển', primary: '#06b6d4', shadow: '#155e75', visor: '#ecfeff' },
  { id: 'olive', name: 'Xanh ô liu', primary: '#84cc16', shadow: '#3f6212', visor: '#f7fee7' },
  { id: 'bronze', name: 'Đồng cổ', primary: '#d97706', shadow: '#78350f', visor: '#fef3c7' },
  { id: 'plum', name: 'Tím mận', primary: '#c026d3', shadow: '#701a75', visor: '#fdf4ff' },
  { id: 'cobalt', name: 'Xanh cô ban', primary: '#60a5fa', shadow: '#1d4ed8', visor: '#eff6ff' },
  { id: 'wine', name: 'Rượu vang', primary: '#fb7185', shadow: '#9f1239', visor: '#fff1f2' },
  { id: 'sand', name: 'Vàng cát', primary: '#d6d3d1', shadow: '#57534e', visor: '#38bdf8' },
  { id: 'obsidian', name: 'Than xanh', primary: '#475569', shadow: '#0f172a', visor: '#22d3ee' },
];

export type EmoteId = 'wave' | 'ok' | 'alert' | 'heart' | 'o2' | 'wrench';

export const EMOTES: { id: EmoteId; symbol: string; label: string }[] = [
  { id: 'wave', symbol: '👋', label: 'Chào' },
  { id: 'ok', symbol: '👍', label: 'Ổn' },
  { id: 'alert', symbol: '❗', label: 'Chú ý' },
  { id: 'heart', symbol: '❤️', label: 'Thích' },
  { id: 'o2', symbol: '🫧', label: 'Ô xi' },
  { id: 'wrench', symbol: '🔧', label: 'Sửa' },
];

export interface ChatMessage {
  id: string;
  playerId: string;
  playerName: string;
  colorId: string;
  text: string;
  timestamp: number;
  isGhost?: boolean;
}

export const MAX_PLAYERS_PER_ROOM = 32;
export const PLAYER_RADIUS = 18;
export const PLAYER_SPEED = 270;
export const SHIP_SCALE = 1.18;
export const BASE_WORLD_WIDTH = 6040;
export const BASE_WORLD_HEIGHT = 3300;
export const WORLD_WIDTH = 7127;
export const WORLD_HEIGHT = 3894;
export const CELL_SIZE = 20;

export type ItemType =
  | 'plasma_sprayer'
  | 'laser_rifle'
  | 'repair_wrench'
  | 'nano_shield'
  | 'med_injector'
  | 'ration_pack'
  | 'mining_drill'
  | 'flashlight'
  | 'laser_mine'
  | 'smoke_bomb';

export interface InventoryItem {
  id: string;
  type: ItemType;
  name: string;
  durability: number;
  maxDurability: number;
  createdAt: number;
}

export interface PlayerVitals {
  /** Health 0..100 (damaged by zombies, starvation, low O2) */
  hp: number;
  /** Fullness / Độ no 0..100 (restored by cooking, coffee, hydroponics) */
  hunger: number;
  /** Stamina / Thể lực 0..100 (restored by rest, gym, coffee) */
  stamina: number;
  /** Carried antivirus spray charges 0..6 (refilled at bio_lab & medbay) */
  antivirusCharges: number;
  /** True while resting inside a sleeping room (dorm / sleep_bay) */
  isSleeping?: boolean;
  /** Hours slept during the current 24h in-game day (target >= 6h) */
  sleepHoursToday?: number;
  /** Accumulated sleep deficit carried across days if < 6h/day */
  sleepDebtHours?: number;
  /** Crew morale / Tinh thần 0..100 */
  morale?: number;
  /** Bladder comfort / Vệ sinh 0..100 (100 = thoải mái, 0 = rất cần đi vệ sinh) */
  bladder?: number;
}

export type SubRole = 'normal' | 'underground_engineer' | 'double_agent';

export interface PlayerState {
  id: string;
  name: string;
  colorId: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: number; // radians
  roomId: RoomId | null;
  emote: EmoteId | null;
  emoteUntil: number;
  isMoving: boolean;
  linkMode?: 'local' | 'p2p' | 'relay';
  isBot?: boolean;
  isRescued?: boolean;
  isDead?: boolean;
  vitals?: PlayerVitals;
  inventory?: InventoryItem[];
  specialty?: CrewSpecialty;
  job?: CrewJobId;
  /** Tiền lương dùng để mua đồ ăn tại căng tin (Phòng nấu ăn) */
  credits?: number;
  subRole?: SubRole;
  currentTask?: string;
  missionCombo?: number;
  comboExpiresAt?: number;
  /** Non-classic downed state: stays in place until 2 players/AI carry to medbay & treat */
  isDowned?: boolean;
  downedAt?: number;
  carrierIds?: string[];
  treatmentProgress?: number;
  /** Personal credit upgrades & active shift goals */
  personalUpgrades?: PersonalUpgrades;
  shiftGoals?: ShiftGoal[];
  matchStats?: PlayerMatchStats;
  /** When active, hides player's true suit color and name from others (saboteur disguise) */
  disguisedUntil?: number;
  /** Timestamp when this crew member is due for their next routine medical checkup */
  nextCheckupAt?: number;
  /** Which full-size ship this player/AI is currently aboard during boarding */
  shipId?: 'k8' | 'enemy';
  /** Discrete 5-HP combat health (0..5) used for boarding & close-quarters fights */
  hp5?: number;
  maxHp5?: number;
  /** Faction tag for clear blue vs red nameplates */
  team?: 'ally' | 'enemy';
  /** Tactical split during boarding: some AI stay behind to run K-8 while others board */
  boardingRole?: 'stay_behind' | 'boarder';
  /** Cooldown timestamp for nano_shield hit absorption */
  nanoShieldReadyAt?: number;
  /** Optional equipped cosmetic mini pet following the player */
  petId?: 'none' | 'drone_orb' | 'star_cat' | 'nebula_jelly' | 'mini_rocket';
  /** Optional equipped footstep trail effect */
  trailId?: 'none' | 'spark' | 'frost' | 'aurora';
  /** Optional equipped suit trim skin */
  suitSkinId?: 'standard' | 'gold' | 'neon' | 'starlight';
  /** Assigned boarding squad role when boarding an enemy ship */
  squadRole?: BoardingSquadRole;
  /** Per-player Armory weapon & nano armor upgrade levels */
  armoryUpgrades?: ArmoryUpgrades;
  /** Downed enemy unit ID currently being carried back to K-8 Brig */
  carryingEnemyId?: string | null;
  /** Career rank experience points */
  rankPoints?: number;
}

// --- Special Crew Roles, Selectable Careers (0-1 per room) & Room Custom Settings ---
export type CrewSpecialty = 'engineer' | 'medic' | 'scout' | 'mechanic';
export type CrewJobId =
  | 'doctor'            // medbay
  | 'chef'              // dining
  | 'chief_pilot'       // helm
  | 'asteroid_breaker'  // turret
  | 'electrician'       // electrical
  | 'mechanic'          // main_engine
  | 'turbine_tech_1'    // aux_engine_1
  | 'turbine_tech_2'    // aux_engine_2
  | 'turbine_tech_3'    // aux_engine_3
  | 'shield_operator'   // shields
  | 'radar_scanner'     // map_room
  | 'patroller'         // armory
  | 'biologist'         // bio_lab
  | 'quartermaster'     // cargo_bay
  | 'botanist'          // hydroponics
  | 'zen_keeper'        // zen_oxygen
  | 'fitness_coach'     // gym
  | 'comms_officer'     // comms
  | 'miner'             // asteroid_collector
  | 'logistics_officer' // supply_dock
  | 'refinery_worker'   // ore_refinery
  | 'astronomer'        // observatory
  | 'robotics_engineer' // robotics_bay
  | 'archivist'         // navigation_archive
  | 'water_engineer'    // water_plant
  | 'shuttle_pilot';    // shuttle_bay
export type DifficultyLevel = 'easy' | 'normal' | 'hard';

export interface RoomSettings {
  targetCrewCount: number; // 6..32
  zombieSpeedMul: number; // 0.7..1.5
  zombiePrepSec: number; // 60..240
  faultsPerRound: number; // 3..8
  difficulty: DifficultyLevel;
  /** Eco mode trims AI count, tick rate & heavy canvas effects to prevent lag */
  perfMode?: 'normal' | 'eco';
}

// --- Social Deduction (Impostors, Ghosts, Doors, Emergency Sabotage, Meetings) ---
export type PlayerRole = 'crew' | 'impostor';

export interface DeadBody {
  id: string;
  victimId: string;
  victimName: string;
  colorId: string;
  x: number;
  y: number;
  roomId: RoomId | null;
  killedAt: number;
}

export interface DoorLockEntry {
  roomId: RoomId;
  closed: boolean;
  /** Timestamp when a closed door automatically reopens */
  closedUntil: number;
  /** Timestamp when this room's door can be closed again (20s cooldown) */
  cooldownUntil: number;
}

export interface EmergencySabotageState {
  active: boolean;
  stationId: string;
  roomId: RoomId;
  startedAt: number;
  endsAt: number;
  label: string;
}

export interface MeetingState {
  active: boolean;
  reporterId: string;
  reporterName: string;
  victimName: string;
  bodyRoomId: RoomId | null;
  startedAt: number;
  endsAt: number;
  /** Map of voterId -> targetPlayerId */
  votes: Record<string, string>;
}

export interface EjectionResult {
  ejectedId: string | null;
  ejectedName: string | null;
  wasImpostor: boolean;
  remainingImpostors: number;
  reason: 'voted' | 'no_votes';
  timestamp: number;
  displayUntil: number;
}

export type MatchWinner = 'crew' | 'impostors' | 'zombies';

export interface MatchEndState {
  winner: MatchWinner;
  reason:
    | 'impostors_eliminated'
    | 'crew_eliminated'
    | 'emergency_expired'
    | 'zombies_eradicated'
    | 'zombie_wiped'
    | 'ship_sabotaged';
  impostorIds: string[];
  impostorNames: string[];
  endedAt: number;
  leaderboard?: PlayerMatchStats[];
  mvpAwards?: MvpBadgeAward[];
}

export interface SocialState {
  deadIds: string[];
  deadBodies: DeadBody[];
  doorLocks: Partial<Record<RoomId, DoorLockEntry>>;
  emergency: EmergencySabotageState | null;
  emergencyCooldownUntil: number;
  meeting: MeetingState | null;
  lastEjection: EjectionResult | null;
  matchEnd: MatchEndState | null;
  /** Secret total impostor count in the room (not their identities!) */
  totalImpostors: number;
  livingImpostorCount: number;
  livingCrewCount: number;
  /** Per-player kill cooldown timestamps (only sent privately via role_assigned or sanitized) */
  killCooldowns: Record<string, number>;
  /** True once 5 minutes have elapsed since match start (no new bots/players until match ends) */
  rosterLocked?: boolean;
  /** Timestamp when roster locks (matchStartedAt + 5 minutes) */
  rosterLockAt?: number;
  /** Active match mode */
  gameMode?: GameMode;
  /** True if a hidden saboteur is active in survival mode (does not reveal identity) */
  survivalSaboteurActive?: boolean;
  /** Private cooldown maps for the recipient's saboteur abilities */
  disguiseCooldowns?: Record<string, number>;
  blackoutCooldowns?: Record<string, number>;
  damageCooldowns?: Record<string, number>;
}

export type RepairTaskType =
  | 'wires'
  | 'upload'
  | 'sequence'
  | 'breakers'
  | 'keypad'
  | 'frequency'
  | 'valves'
  | 'memory'
  | 'weld'
  | 'fuse';

export type RoomMissionType =
  | 'cook'
  | 'heal'
  | 'shoot_asteroids'
  | 'dodge_asteroids'
  | 'recharge_shield'
  | 'oxygen_garden'
  | 'ammo_reload'
  | 'reactor_boost'
  | 'power_balance'
  | 'map_scan'
  | 'sanitize'
  | 'rest_briefing'
  | 'turbine_tune'
  | 'lounge_coffee'
  | 'craft_antivirus'
  | 'sort_cargo'
  | 'hydro_harvest'
  | 'gym_workout'
  | 'comms_decode'
  | 'receive_supply'
  | 'collect_asteroid'
  | 'refine_ore'
  | 'observe_stars'
  | 'sleep_pod_check'
  | 'assemble_drone'
  | 'archive_data'
  | 'purify_water'
  | 'shuttle_prep'
  | 'assign_career';

export interface RepairStationDef {
  id: string;
  roomId: RoomId;
  label: string;
  x: number;
  y: number;
  defaultType: RepairTaskType;
  allowedTypes: RepairTaskType[];
}

export interface RoomMissionDef {
  id: string;
  roomId: RoomId;
  type: RoomMissionType;
  name: string;
  shortName: string;
  description: string;
  rewardLabel: string;
  color: string;
  x: number;
  y: number;
  cooldownSec: number;
}

export interface ActiveRepairTask {
  stationId: string;
  roomId: RoomId;
  type: RepairTaskType;
  title: string;
  fixed: boolean;
  fixedBy?: string;
  fixedAt?: number;
  seed: number;
  fromAsteroid?: boolean;
}

export type RepairRoundStatus = 'active' | 'completed' | 'failed';

export interface RepairRoundState {
  roundNumber: number;
  status: RepairRoundStatus;
  startedAt: number;
  endsAt: number;
  durationSec: number;
  tasks: ActiveRepairTask[];
  completedAt?: number;
  nextRoundAt?: number;
  savedRemainingMs?: number;
}

export interface IncomingAsteroid {
  id: string;
  label: string;
  size: 'small' | 'medium' | 'large';
  lane: number; // -1..1 visual offset around ship
  spawnedAt: number;
  impactAt: number;
}

export interface VirusNest {
  id: string;
  roomId: RoomId;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  level: number;
  spawnedAt: number;
  nextSpawnAt: number;
  nextLevelUpAt?: number;
  nextSpreadAt?: number;
  /** Whether players already scanned/pinpointed this nest on the map */
  revealed: boolean;
}

export type ZombieVariant = 'normal' | 'runner' | 'tank' | 'spitter';

export interface ZombieState {
  id: string;
  nestId: string;
  roomId: RoomId | null;
  x: number;
  y: number;
  facing: number;
  hp: number;
  maxHp: number;
  level?: number;
  variant?: ZombieVariant;
  speed?: number;
  damage?: number;
  lastAttackAt: number;
  lastSpitAt?: number;
  lastDoorBashAt?: number;
  targetRoomId?: RoomId | null;
  waypoints?: { x: number; y: number }[];
  nextRepathAt?: number;
  stuckTicks?: number;
}

export interface AcidPool {
  id: string;
  x: number;
  y: number;
  radius: number;
  expiresAt: number;
}

export interface DisinfectFogZone {
  id: string;
  roomId: RoomId;
  startedAt: number;
  expiresAt: number;
  activatedBy: string;
}

export type DefenseKind = 'barricade' | 'turret';

export interface ShipDefense {
  id: string;
  kind: DefenseKind;
  roomId: RoomId;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  lastFiredAt?: number;
  placedBy: string;
}

export interface ShipUpgrades {
  backupBattery: number; // 0..3 (slower power drain)
  moveSpeed: number; // 0..3 (faster crew walk speed)
  oxygenRegen: number; // 0..3 (passive O2 regen)
  flashlightBoost: number; // 0..3 (stronger flashlight cone)
}

export type MapPingKind = 'zombie' | 'need_oil' | 'on_my_way' | 'help';

export interface MapPing {
  id: string;
  kind: MapPingKind;
  roomId: RoomId;
  x: number;
  y: number;
  label: string;
  playerId: string;
  playerName: string;
  colorId: string;
  createdAt: number;
  expiresAt: number;
}

export type DayNightPhase = 'day' | 'dusk' | 'night' | 'dawn';

export interface DayNightState {
  dayNumber: number;
  /** Fractional hour in [0, 24) */
  hour: number;
  phase: DayNightPhase;
}

export interface HullBreach {
  id: string;
  roomId: RoomId;
  x: number;
  y: number;
  createdAt: number;
  source?: 'asteroid' | 'enemy_ship';
}

export interface OutbreakState {
  active: boolean;
  nests: VirusNest[];
  zombies: ZombieState[];
  eradicatedNests: number;
  zombiesDefeated: number;
  /** Zombie mode prep end timestamp */
  prepEndsAt?: number;
  /** True once initial Level-5 outbreak has spawned in zombie mode */
  started?: boolean;
  /** Highest nest level currently active or reached */
  maxNestLevel?: number;
  /** Toxic acid pools left by Spitter zombies */
  acidPools?: AcidPool[];
  /** Room-wide disinfection fog zones activated from bio_lab */
  fogZones?: DisinfectFogZone[];
}

export interface ShipResources {
  /** Thiên thạch thô (thu thập tại Phòng thu thập thiên thạch) */
  rawOre: number;
  /** Tinh thể (điều chế từ quặng thiên thạch tại Phòng điều chế) */
  crystals: number;
  /** Dầu động cơ (điều chế từ quặng thiên thạch tại Phòng điều chế) */
  engineOil: number;
  /** Kiện hàng tiếp tế (nhận từ tàu tiếp tế tại Phòng nhận hàng) */
  supplyCrates: number;
  /** Lương thực (nhận từ tàu tiếp tế hoặc thu hoạch nhà kính) */
  rations: number;
  /** Bộ vật tư y tế (nhận từ tàu tiếp tế hoặc kho hàng) */
  medkits: number;
  /** Suất ăn đã nấu chín (chỉ Đầu bếp nấu từ Lương thực tại Phòng ăn, dùng để bán ở Căng tin) */
  cookedMeals?: number;
  /** Linh kiện sửa chữa & hàn vỏ tàu (do Thợ luyện quặng, Kỹ sư Robot hoặc Thủ kho sản xuất) */
  spareParts?: number;
}

export interface ShipHazardState {
  /** Number of active full/partial shield layers (0..maxShieldLayers) */
  shieldLayers: number;
  maxShieldLayers: number;
  /** Remaining asteroid blocks across all active shield layers (each full layer = 2 hits) */
  shieldHitsLeft: number;
  hitsPerLayer: number;
  /** Total asteroids successfully blocked by shields */
  blockedCount: number;
  /** Total asteroids that hit the hull unshielded */
  impactCount: number;
  /** Total asteroids destroyed by turret or evaded by helm */
  defeatedCount: number;
  /** Live incoming asteroid threats approaching Tàu K-8 */
  asteroids: IncomingAsteroid[];
  nextAsteroidAt: number;
  /** Cumulative crew score earned from missions & defenses */
  crewScore: number;
  /** Oxygen level % (0..100) boosted in Phòng thiên & Nhà kính */
  oxygenLevel: number;
  /** Ship electrical power % (0..100); drains when engineOil is 0, triggers blackout at 0 */
  powerLevel?: number;
  /** True when the ship suffers a blackout (close-range visibility only) */
  powerOutage?: boolean;
  /** Defense ammo stock crafted/reloaded from raw materials */
  ammoCount: number;
  /** Shared ship material stockpile — ALL start at 0 */
  resources: ShipResources;
  /** Timestamp when next supply ship shipment can be received at supply_dock */
  supplyShipReadyAt: number;
  /** Kept for backwards compatibility (empty for infinite needs missions) */
  missionCooldowns: Record<string, number>;
  /** Active viral outbreak (virus nests & zombies) triggered by asteroid impacts */
  outbreak: OutbreakState;
  /** Player-built barricades & auto-turrets */
  defenses?: ShipDefense[];
  /** Shared ship upgrades purchased with ore/crystals */
  upgrades?: ShipUpgrades;
  /** Active tactical map pings shared across crew & AI */
  pings?: MapPing[];
  /** Active hull cracks draining O2 rapidly until welded shut */
  hullBreaches?: HullBreach[];
  /** Repair round number whose fault locations have been revealed via Map Room */
  faultsRevealedRound?: number;
  /** Timestamp when a player or AI last scanned the ship map inside map_room */
  faultsRevealedAt?: number;
  /** When true, faults stay hidden until scanned at map_room (enabled in live games) */
  mapScanRequired?: boolean;
  /** 24-hour day/night shift clock for Tàu K-8 */
  dayClock?: DayNightState;
  /** Room customization settings chosen by host */
  settings?: RoomSettings;
  /** Random events, campaign sectors, helper drones, SOS rescues, planet stops & CCTV sabotage */
  voyage?: VoyageState;
  /** Live ship airlock door & dual-ship 5-HP boarding battle state */
  boarding?: BoardingState;
  /** Captured enemy ships flying as K-8 escort wingmen in space combat */
  escortFleet?: EscortShip[];
  /** Active formation for captured escort wingmen */
  escortFormation?: EscortFormation;
  /** Captured enemy prisoners locked in K-8 West Wing Brig */
  prisoners?: CapturedPrisoner[];
  /** Total boarding battles won (unlocks/tracks Boss Command Battleship) */
  boardingWins?: number;
  /** True when prisoner interrogation revealed enemy ship intel */
  enemyIntelActive?: boolean;
  /** 0..100 retaliation threat built by wins & held prisoners (triggers counter-raids) */
  counterRaidThreat?: number;
  /** Active cabin fires that spread between adjacent rooms until extinguished or vented */
  fires?: CabinFireEntry[];
  /** Active Wave Defense survival challenge state */
  waveDefense?: WaveDefenseState;
}

export interface CabinFireEntry {
  id: string;
  roomId: RoomId;
  x: number;
  y: number;
  /** 1 = small flame, 2 = spreading fire, 3 = raging inferno */
  intensity: number;
  startedAt: number;
  nextSpreadAt: number;
}

export interface WaveDefenseState {
  active: boolean;
  wave: number;
  bestWave: number;
  phase: 'prep' | 'combat';
  nextWaveAt: number;
  totalWavesCleared: number;
  startedAt: number;
}

export type BoardingTactic = 'auto' | 'rally_bridge' | 'all_out' | 'retreat_k8';

export type ShipSide = 'k8' | 'enemy';
export type EnemyCrewRole = 'defender' | 'engineer' | 'medic' | 'counter_boarder';
export type BoardingSquadRole = 'assault' | 'guard' | 'medic' | 'caretaker';

export interface ArmoryUpgrades {
  laserDamage: number; // 0..3 (+damage & projectile speed)
  shieldPierce: number; // 0..3 (pierces nano shield & cover reduction)
  fireCooldown: number; // 0..3 (faster laser fire rate)
  magCapacity: number; // 0..3 (+4 mag capacity & faster reload)
  nanoArmor: number; // 0..3 (shorter nano shield CD & extra armor pips)
}

export type TacticalCoverKind = 'sandbag' | 'console' | 'crate';

export interface TacticalCover {
  id: string;
  shipId: ShipSide | 'both';
  kind: TacticalCoverKind;
  x: number;
  y: number;
  w: number;
  h: number;
  label?: string;
}

export type TacticalDeployableKind = 'laser_mine' | 'smoke_bomb';

export interface TacticalDeployable {
  id: string;
  kind: TacticalDeployableKind;
  shipId: ShipSide;
  team: 'ally' | 'enemy';
  ownerId: string;
  x: number;
  y: number;
  radius: number;
  createdAt: number;
  expiresAt: number;
  armed?: boolean;
}

export type EscortFormation = 'defend' | 'assault' | 'harvest';

export interface EscortShip {
  id: string;
  name: string;
  power: number; // 1..3 (boss escort = 3)
  level?: number; // 1..3 upgrade level
  capturedAt: number;
  isBoss?: boolean;
}

export type CrewRankId = 'rookie' | 'spacer' | 'officer' | 'commander' | 'admiral';

export interface BoardingBattleEntry {
  id: string;
  name: string;
  isBot: boolean;
  damageDealt: number;
  kills: number;
  minesTriggered: number;
}

export interface BoardingBattleReport {
  id: string;
  enemyShipName: string;
  outcome: 'victory' | 'salvaged' | 'captured' | 'retreated' | 'defeat';
  durationSec: number;
  endedAt: number;
  isBoss?: boolean;
  isCounterRaid?: boolean;
  enemiesDowned: number;
  sabotageCount: number;
  prisonersCaptured: number;
  entries: BoardingBattleEntry[];
}

export interface CapturedPrisoner {
  id: string;
  name: string;
  colorId: string;
  role: EnemyCrewRole;
  capturedAt: number;
  sourceShipName: string;
}

export type BoardingWeatherKind = 'meteor_shower' | 'magnetic_interference' | 'solar_flare';

export interface BoardingWeatherState {
  kind: BoardingWeatherKind;
  title: string;
  description: string;
  startedAt: number;
  endsAt: number;
  nextTickAt: number;
  resolved?: boolean;
}

export interface BossBlastDoor {
  id: string;
  roomId: RoomId;
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
  hp: number;
  maxHp: number;
  broken: boolean;
}

export interface BossAutoTurret {
  id: string;
  roomId: RoomId;
  label: string;
  x: number;
  y: number;
  facing: number;
  hp: number;
  maxHp: number;
  fireCd: number;
  destroyed: boolean;
}

export interface EnemyCrewUnit {
  id: string;
  name: string;
  colorId: string;
  role: EnemyCrewRole;
  shipId: ShipSide;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: number;
  roomId: RoomId | null;
  isMoving: boolean;
  hp5: number;
  maxHp5: number;
  isDowned: boolean;
  carrierIds: string[];
  carryingTargetId?: string | null;
  targetRoomId?: RoomId | null;
  fireCd: number;
  treatProgress: number;
  repathAt: number;
  waypoints?: { x: number; y: number }[];
  coverId?: string | null;
  peekPhaseUntil?: number;
  inSmoke?: boolean;
  capturedByPlayerId?: string | null;
  inBrig?: boolean;
  isCommander?: boolean;
}

export interface BoardingProjectile {
  id: string;
  shipId: ShipSide;
  team: 'ally' | 'enemy';
  ownerId: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  dmg: number;
  life: number;
  pierceShield?: boolean;
  fromTurret?: boolean;
}

export interface EnemyShipState {
  name: string;
  hullHp: number;
  maxHullHp: number;
  oxygenLevel: number;
  powerLevel: number;
  sabotagedRooms: RoomId[];
  lootedRooms: RoomId[];
  crew: EnemyCrewUnit[];
  /** Active repair timer per sabotaged room so enemy AI engineers fix faults */
  repairProgress: Partial<Record<RoomId, number>>;
  isBoss?: boolean;
  surrendered?: boolean;
}

export interface BoardingObjectiveCore {
  roomId: RoomId;
  x: number;
  y: number;
  progressSec: number;
  durationSec: number;
  completed: boolean;
  rewardCredits: number;
}

export interface BoardingObjectiveHostage {
  name: string;
  roomId: RoomId;
  x: number;
  y: number;
  progressSec: number;
  durationSec: number;
  rescued: boolean;
  rewardCredits: number;
}

export interface BoardingObjectivesState {
  coreSabotage: BoardingObjectiveCore;
  hostageRescue: BoardingObjectiveHostage;
  captainDowned?: boolean;
  captainCaptured?: boolean;
  /** Target room on K-8 that surprise-ambush enemies try to sabotage or breach */
  k8RaidTarget?: 'brig' | RoomId | null;
  k8RaidProgressSec?: number;
  k8RaidDurationSec?: number;
}

export interface BoardingState {
  active: boolean;
  airlockOpen: boolean;
  phase: 'idle' | 'prep' | 'engaged' | 'retreating' | 'surrendered' | 'victory' | 'retreated';
  startedAt: number;
  retreatStartedAt?: number;
  enemyShip: EnemyShipState | null;
  projectiles: BoardingProjectile[];
  lootCollected: Partial<ShipResources> & { ammo?: number; credits?: number };
  sabotageCount: number;
  enemiesDownedCount: number;
  alliesExtractedCount: number;
  lastActionAt?: number;
  lastSummary?: string;
  /** Placed tactical mines & active smoke bombs */
  deployables?: TacticalDeployable[];
  /** Holding enemy Bridge (helm) 0..10 seconds triggers surrender */
  bridgeCaptureProgress?: number;
  /** Active space weather incident during boarding battle */
  weather?: BoardingWeatherState | null;
  /** Timestamp for next space weather event during battle */
  nextWeatherAt?: number;
  /** Boss battleship breakable steel blast doors */
  blastDoors?: BossBlastDoor[];
  /** Boss battleship automated interior turrets */
  autoTurrets?: BossAutoTurret[];
  /** Per-player weapon ammo mag & fire cooldown tracking */
  lastShotAt?: Record<string, number>;
  magAmmo?: Record<string, number>;
  reloadingUntil?: Record<string, number>;
  /** True while this battle is a Boss Command Battleship encounter */
  isBossBattle?: boolean;
  /** True while defending K-8 against an enemy prisoner-rescue counter-raid */
  isCounterRaid?: boolean;
  /** True when the enemy ambushed K-8 spontaneously without player initiating boarding */
  isSurpriseAmbush?: boolean;
  /** Exciting in-ship objectives: Reactor Core sabotage, Hostage rescue, Captain bounty & K-8 raid goal */
  objectives?: BoardingObjectivesState | null;
  /** Live per-unit battle telemetry for post-battle chart */
  battleStats?: Record<string, BoardingBattleEntry>;
  /** Summary of the most recently finished boarding battle */
  lastBattleReport?: BoardingBattleReport | null;
  /** Active squad-wide tactical order issued from HUD */
  tactic?: BoardingTactic;
  /** Cooldown timestamps for AI tactical smoke bombs and laser mines */
  aiNextEnemySmokeAt?: number;
  aiNextEnemyMineAt?: number;
  aiNextAllySmokeAt?: number;
  /** True once attacking enemy AI triggers a tactical squad retreat due to heavy losses / being outnumbered */
  enemyRetreating?: boolean;
  enemyRetreatAnnounced?: boolean;
}

export type VoyageEventKind = 'magnetic_storm' | 'sos_ship' | 'merchant_ship';

export interface VoyageEventState {
  id: string;
  kind: VoyageEventKind;
  title: string;
  description: string;
  startedAt: number;
  expiresAt: number;
  resolved?: boolean;
  /** For SOS ships: number of survivors aboard waiting to be rescued */
  survivorCount?: number;
  /** For SOS ships: whether a hidden parasite might be aboard */
  hasRisk?: boolean;
  /** Result message shown after action */
  outcomeText?: string;
}

export type CampaignRouteKind = 'safe_detour' | 'risky_shortcut';

export type CampaignSectorId =
  | 'asteroid_belt'
  | 'abandoned_station'
  | 'toxic_nebula'
  | 'warzone_boss';

export interface CampaignState {
  sectorIndex: number; // 0..3
  sectorId: CampaignSectorId;
  sectorProgress: number; // 0..100
  selectedRoute: CampaignRouteKind;
  planetStopAvailable: boolean;
  planetClaimedCount: number;
  bossActive: boolean;
  bossName?: string;
  bossHp: number;
  bossMaxHp: number;
  completedChapters: number;
}

export type DroneKind = 'repair' | 'collector' | 'scout' | 'medic';

export interface ShipDrone {
  id: string;
  kind: DroneKind;
  name: string;
  level: number; // 1..3
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  roomId: RoomId | null;
  lastActionAt: number;
  statusLabel: string;
  /** ID of the station, breach, or player currently reserved by this drone so drones don't pile onto the same room */
  targetEntityId?: string;
}

export interface VoyageState {
  activeEvent: VoyageEventState | null;
  nextEventAt: number;
  campaign: CampaignState;
  drones: ShipDrone[];
  /** Number of survivors rescued from SOS ships during this voyage */
  rescuedCount: number;
  /** Timestamp until which CCTV feeds are disabled by impostor sabotage */
  cctvDisabledUntil?: number;
  /** Timestamp when impostor can sabotage CCTV again */
  cctvSabotageCooldownUntil?: number;
  /** Timestamp when observatory last scanned the next route */
  lastObservatoryScanAt?: number;
  /** Pending trade offers from active merchant ship */
  merchantTradesLeft?: number;
}

export interface ShipEventNotice {
  id: string;
  kind:
    | 'shield_block'
    | 'asteroid_impact'
    | 'shield_recharged'
    | 'asteroid_defeated'
    | 'mission_done'
    | 'repair_fixed'
    | 'outbreak_started'
    | 'nest_damaged'
    | 'nest_destroyed'
    | 'zombie_hit'
    | 'player_respawn'
    | 'outbreak_cleared'
    | 'zombie_prep_over'
    | 'nest_leveled_up'
    | 'nest_spread'
    | 'item_broken'
    | 'item_crafted'
    | 'power_outage'
    | 'power_restored'
    | 'defense_placed'
    | 'defense_broken'
    | 'fog_activated'
    | 'upgrade_done'
    | 'door_bashed'
    | 'ping_sent'
    | 'combo_bonus'
    | 'hull_breach'
    | 'breach_welded'
    | 'helm_loot'
    | 'helm_hit'
    | 'map_scanned'
    | 'voyage_event'
    | 'sos_rescued'
    | 'merchant_trade'
    | 'drone_built'
    | 'drone_upgraded'
    | 'sector_advanced'
    | 'planet_harvested'
    | 'boss_hit'
    | 'boss_defeated'
    | 'cctv_sabotaged'
    | 'morale_boosted'
    | 'job_changed'
    | 'player_downed'
    | 'player_carried'
    | 'player_revived'
    | 'salary_paid'
    | 'food_bought'
    | 'restroom_used'
    | 'personal_upgrade'
    | 'shift_completed'
    | 'ai_command'
    | 'saboteur_blackout'
    | 'saboteur_disguise'
    | 'saboteur_damage'
    | 'planet_landed'
    | 'medical_checkup'
    | 'armory_weapon_taken'
    | 'boarding_victory'
    | 'boarding_defeat'
    | 'airlock_toggled'
    | 'boarding_docked'
    | 'boarding_sabotage'
    | 'boarding_loot'
    | 'boarding_retreated'
    | 'tactical_deployed'
    | 'mine_detonated'
    | 'ship_surrendered'
    | 'ship_salvaged'
    | 'ship_captured'
    | 'prisoner_captured'
    | 'prisoner_ransomed'
    | 'armory_upgraded'
    | 'weather_incident'
    | 'blast_door_broken'
    | 'turret_destroyed'
    | 'squad_role_changed'
    | 'boss_spawned'
    | 'escort_upgraded'
    | 'escort_formation'
    | 'prisoner_recruited'
    | 'rank_up'
    | 'counter_raid'
    | 'perf_mode_changed'
    | 'boarding_tactic'
    | 'fire_started'
    | 'fire_extinguished'
    | 'fire_vented'
    | 'wave_defense';
  message: string;
  timestamp: number;
}

// Protocol messages between client and signaling/room server
export type ClientToServerMessage =
  | { type: 'create_room'; name: string; colorId: string; preferredCode?: string; gameMode?: GameMode; settings?: Partial<RoomSettings>; sharedGalaxy?: boolean; shipName?: string }
  | { type: 'join_room'; roomCode: string; name: string; colorId: string }
  | { type: 'leave_room' }
  | { type: 'move'; x: number; y: number; vx: number; vy: number; facing: number; isMoving: boolean }
  | { type: 'emote'; emote: EmoteId }
  | { type: 'chat'; text: string }
  | { type: 'update_profile'; name: string; colorId: string }
  | { type: 'rtc_signal'; targetId: string; signal: RtcSignalPayload }
  | { type: 'repair_complete'; stationId: string }
  | { type: 'repair_start_round'; durationSec?: number; count?: number }
  | { type: 'mission_complete'; missionId: string }
  | { type: 'trigger_asteroid' }
  | { type: 'spray_antivirus'; targetKind: 'nest' | 'zombie'; targetId: string }
  | { type: 'impostor_kill'; targetId: string }
  | { type: 'toggle_door'; roomId: RoomId; closed: boolean }
  | { type: 'trigger_emergency' }
  | { type: 'report_body'; bodyId: string }
  | { type: 'cast_vote'; targetId: string }
  | { type: 'vent_travel'; fromVentId: string; toVentId: string }
  | { type: 'craft_item'; itemType: ItemType }
  | { type: 'use_item'; itemId: string }
  | { type: 'repair_item'; itemId: string }
  | { type: 'drop_item'; itemId: string }
  | { type: 'place_defense'; kind: DefenseKind; roomId: RoomId; x?: number; y?: number }
  | { type: 'activate_fog'; roomId: RoomId }
  | { type: 'upgrade_ship'; upgrade: keyof ShipUpgrades }
  | { type: 'send_ping'; kind: MapPingKind; roomId: RoomId; x?: number; y?: number }
  | { type: 'weld_breach'; breachId: string }
  | { type: 'scan_map' }
  | {
      type: 'helm_combat_event';
      kind: 'enemy_destroyed' | 'asteroid_cleared' | 'ship_hit';
      loot?: { rawOre?: number; crystals?: number; engineOil?: number; supplyCrates?: number; ammo?: number };
      score?: number;
    }
  | { type: 'toggle_sleep'; sleeping?: boolean }
  | { type: 'voyage_action'; action: 'stabilize_storm' | 'rescue_sos' | 'claim_planet' | 'strike_boss' | 'boost_morale'; bonusScore?: number }
  | { type: 'merchant_trade'; offerId: string }
  | { type: 'select_route'; route: CampaignRouteKind }
  | { type: 'drone_action'; action: 'build' | 'upgrade'; kind: DroneKind }
  | { type: 'sabotage_cctv' }
  | { type: 'select_job'; job: CrewJobId }
  | { type: 'buy_food'; itemId: string }
  | { type: 'use_restroom' }
  | { type: 'carry_downed'; targetId: string }
  | { type: 'drop_downed'; targetId?: string }
  | { type: 'treat_downed'; targetId: string }
  | { type: 'buy_personal_upgrade'; key: PersonalUpgradeKey | 'medkit' }
  | { type: 'ai_command'; command: AiCommandKind }
  | { type: 'saboteur_blackout' }
  | { type: 'saboteur_disguise' }
  | { type: 'saboteur_damage' }
  | {
      type: 'planet_collect';
      loot?: Partial<ShipResources>;
      ammo?: number;
      rescuedName?: string;
      rescuedColorId?: string;
      secretSaboteur?: boolean;
    }
  | { type: 'perform_checkup'; targetId: string }
  | { type: 'take_armory_weapon'; itemType: 'laser_rifle' | 'plasma_sprayer' | 'nano_shield' }
  | {
      type: 'boarding_result';
      outcome: 'victory' | 'defeat';
      enemiesDefeated: number;
      alliesSurvived: number;
      loot?: Partial<ShipResources>;
    }
  | { type: 'toggle_airlock'; open?: boolean }
  | { type: 'dock_enemy_ship'; shipName?: string; maxHullHp?: number }
  | { type: 'cross_airlock'; targetShip?: ShipSide }
  | { type: 'boarding_attack'; angle?: number }
  | { type: 'boarding_sabotage'; roomId: RoomId }
  | { type: 'boarding_loot'; roomId: RoomId }
  | { type: 'boarding_retreat' }
  | { type: 'set_squad_role'; botId: string; role: BoardingSquadRole }
  | { type: 'deploy_tactical'; kind: TacticalDeployableKind }
  | { type: 'ship_capture_decision'; choice: 'salvage' | 'escort' }
  | { type: 'carry_enemy_prisoner'; enemyId?: string }
  | { type: 'lock_prisoner_brig' }
  | { type: 'ransom_prisoner'; prisonerId: string; choice: 'credits' | 'supplies' | 'intel' | 'recruit' }
  | { type: 'upgrade_armory'; key: keyof ArmoryUpgrades }
  | { type: 'stabilize_weather' }
  | { type: 'spawn_boss_battle' }
  | { type: 'set_escort_formation'; formation: EscortFormation }
  | { type: 'upgrade_escort'; escortId: string }
  | { type: 'helm_sos_rescued'; shipName?: string }
  | { type: 'trigger_counter_raid' }
  | { type: 'set_perf_mode'; perfMode: 'normal' | 'eco' }
  | { type: 'set_boarding_tactic'; tactic: BoardingTactic }
  | { type: 'extinguish_fire'; fireId?: string; roomId?: RoomId }
  | { type: 'vent_room_fire'; roomId: RoomId }
  | { type: 'start_wave_defense' }
  | { type: 'stop_wave_defense' }
  | { type: 'set_cosmetic_loadout'; petId?: string; trailId?: string; suitSkinId?: string }
  | { type: 'transfer_credits'; targetId: string; amount: number }
  | { type: 'galaxy_move'; x: number; y: number }
  | { type: 'galaxy_scan' }
  | { type: 'galaxy_attack'; targetKind: 'enemy' | 'player_ship'; targetId: string }
  | { type: 'set_ship_name'; shipName: string }
  | { type: 'galaxy_chat'; text: string }
  | {
      type: 'galaxy_alliance_action';
      action: 'create' | 'invite' | 'accept' | 'decline' | 'leave';
      name?: string;
      targetShipCode?: string;
    }
  | {
      type: 'galaxy_trade';
      targetShipCode: string;
      resourceKey: import('./openSpace').GalaxyTradeResourceKey;
    }
  | {
      type: 'galaxy_upgrade_ship';
      upgradeKind: import('./openSpace').GalaxyShipUpgradeKind;
    }
  | {
      type: 'galaxy_set_cosmetic';
      icon?: import('./openSpace').ShipCosmeticIcon;
      colorHex?: string;
    }
  | { type: 'galaxy_assist_ally'; targetShipCode: string }
  | { type: 'galaxy_spawn_world_boss' }
  | { type: 'restart_match'; gameMode?: GameMode; settings?: Partial<RoomSettings> };

export type RtcSignalPayload =
  | { kind: 'offer'; sdp: string }
  | { kind: 'answer'; sdp: string }
  | { kind: 'ice'; candidate: RTCIceCandidateInit };

export type ServerToClientMessage =
  | { type: 'error'; message: string }
  | {
      type: 'room_joined';
      roomCode: string;
      selfId: string;
      players: PlayerState[];
      chat: ChatMessage[];
      repairs: RepairRoundState;
      hazards: ShipHazardState;
      social?: SocialState;
      role?: PlayerRole;
      specialty?: CrewSpecialty;
      fellowImpostorIds?: string[];
      killCooldownUntil?: number;
      isSurvivalSaboteur?: boolean;
      gameMode?: GameMode;
      settings?: RoomSettings;
      isHost: boolean;
    }
  | { type: 'player_joined'; player: PlayerState }
  | { type: 'player_left'; playerId: string }
  | { type: 'player_moved'; playerId: string; x: number; y: number; vx: number; vy: number; facing: number; isMoving: boolean; roomId: RoomId | null }
  | { type: 'player_moved_batch'; moves: { playerId: string; x: number; y: number; vx: number; vy: number; facing: number; isMoving: boolean; roomId: RoomId | null }[] }
  | { type: 'player_updated'; playerId: string; name: string; colorId: string; petId?: string; trailId?: string; suitSkinId?: string }
  | { type: 'player_emote'; playerId: string; emote: EmoteId; emoteUntil: number }
  | { type: 'chat_message'; message: ChatMessage }
  | { type: 'repair_state'; repairs: RepairRoundState; lastFixed?: { stationId: string; playerName: string } }
  | { type: 'hazard_state'; hazards: ShipHazardState; event?: ShipEventNotice }
  | { type: 'social_state'; social: SocialState }
  | { type: 'role_assigned'; role: PlayerRole; specialty?: CrewSpecialty; subRole?: SubRole; isSurvivalSaboteur?: boolean; fellowImpostorIds: string[]; killCooldownUntil: number }
  | { type: 'vent_teleported'; playerId: string; x: number; y: number; roomId: RoomId; toVentId: string }
  | { type: 'player_vitals'; playerId: string; vitals: PlayerVitals; respawned?: { x: number; y: number; toSpawn?: boolean; afterMeeting?: boolean } }
  | { type: 'player_inventory'; playerId: string; inventory: InventoryItem[] }
  | {
      type: 'player_features';
      playerId: string;
      personalUpgrades?: PersonalUpgrades;
      shiftGoals?: ShiftGoal[];
      disguisedUntil?: number;
      matchStats?: PlayerMatchStats;
      nextCheckupAt?: number;
    }
  | {
      type: 'player_rescue_state';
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
    }
  | { type: 'galaxy_state'; galaxy: import('./openSpace').GalaxySnapshot }
  | { type: 'rtc_signal'; fromId: string; signal: RtcSignalPayload };

// Fast peer-to-peer data channel packet
export type P2PMessage =
  | { type: 'move'; id: string; x: number; y: number; vx: number; vy: number; facing: number; isMoving: boolean; t: number }
  | { type: 'emote'; id: string; emote: EmoteId };
