import { ROOM_LAYOUT_DELTAS } from './shipLayout';
import { SHIP_SCALE, type PlayerRole, type PlayerState, type RoomId, type SubRole } from './types';

export const VENT_INTERACT_RANGE = 125;
export const VENT_COOLDOWN_MS = 1000;

export interface VentNode {
  id: string;
  roomId: RoomId;
  x: number;
  y: number;
  /** Directly connected vent IDs (bidirectional network) */
  connections: string[];
}

const BASE_VENTS: VentNode[] = [
  // --- STERN / WEST ENGINE LOOP ---
  {
    id: 'vent_aux1',
    roomId: 'aux_engine_1',
    x: 580,
    y: 320,
    connections: ['vent_main', 'vent_electrical'],
  },
  {
    id: 'vent_main',
    roomId: 'main_engine',
    x: 220,
    y: 1040,
    connections: ['vent_aux1', 'vent_aux2', 'vent_zen_oxygen'],
  },
  {
    id: 'vent_aux2',
    roomId: 'aux_engine_2',
    x: 580,
    y: 2300,
    connections: ['vent_main', 'vent_medbay', 'vent_hydroponics', 'vent_asteroid'],
  },

  // --- NORTH WING ---
  {
    id: 'vent_electrical',
    roomId: 'electrical',
    x: 1240,
    y: 390,
    connections: ['vent_aux1', 'vent_dorm', 'vent_aux3'],
  },
  {
    id: 'vent_dorm',
    roomId: 'dorm',
    x: 1920,
    y: 390,
    connections: ['vent_electrical', 'vent_armory', 'vent_dining'],
  },
  {
    id: 'vent_armory',
    roomId: 'armory',
    x: 2810,
    y: 240,
    connections: ['vent_dorm', 'vent_bio_lab', 'vent_map_room'],
  },

  // --- MID UPPER & LOWER (CENTRAL HUB) ---
  {
    id: 'vent_aux3',
    roomId: 'aux_engine_3',
    x: 1390,
    y: 1080,
    connections: ['vent_electrical', 'vent_dining', 'vent_zen_oxygen'],
  },
  {
    id: 'vent_dining',
    roomId: 'dining',
    x: 1920,
    y: 1230,
    connections: ['vent_dorm', 'vent_aux3', 'vent_map_room', 'vent_lounge'],
  },
  {
    id: 'vent_map_room',
    roomId: 'map_room',
    x: 2690,
    y: 1230,
    connections: ['vent_armory', 'vent_dining', 'vent_shields', 'vent_helm'],
  },
  {
    id: 'vent_zen_oxygen',
    roomId: 'zen_oxygen',
    x: 1330,
    y: 1700,
    connections: ['vent_main', 'vent_aux3', 'vent_lounge', 'vent_medbay'],
  },
  {
    id: 'vent_lounge',
    roomId: 'lounge',
    x: 2160,
    y: 1880,
    connections: ['vent_dining', 'vent_zen_oxygen', 'vent_shields', 'vent_restroom'],
  },
  {
    id: 'vent_shields',
    roomId: 'shields',
    x: 2810,
    y: 1880,
    connections: ['vent_map_room', 'vent_lounge', 'vent_helm', 'vent_turret'],
  },

  // --- BOW & EXPANDED EAST WINGS ---
  {
    id: 'vent_bio_lab',
    roomId: 'bio_lab',
    x: 3520,
    y: 550,
    connections: ['vent_armory', 'vent_helm'],
  },
  {
    id: 'vent_helm',
    roomId: 'helm',
    x: 3500,
    y: 1080,
    connections: ['vent_bio_lab', 'vent_map_room', 'vent_shields', 'vent_cargo_bay'],
  },
  {
    id: 'vent_cargo_bay',
    roomId: 'cargo_bay',
    x: 3520,
    y: 2290,
    connections: ['vent_helm', 'vent_turret', 'vent_comms', 'vent_supply'],
  },

  // --- SOUTH & DEEP SOUTH ---
  {
    id: 'vent_medbay',
    roomId: 'medbay',
    x: 1360,
    y: 2580,
    connections: ['vent_aux2', 'vent_zen_oxygen', 'vent_restroom', 'vent_hydroponics', 'vent_career_hall'],
  },
  {
    id: 'vent_restroom',
    roomId: 'restroom',
    x: 2010,
    y: 2520,
    connections: ['vent_lounge', 'vent_medbay', 'vent_turret', 'vent_gym'],
  },
  {
    id: 'vent_turret',
    roomId: 'turret',
    x: 3050,
    y: 2520,
    connections: ['vent_shields', 'vent_restroom', 'vent_cargo_bay', 'vent_comms'],
  },
  {
    id: 'vent_hydroponics',
    roomId: 'hydroponics',
    x: 1450,
    y: 3060,
    connections: ['vent_aux2', 'vent_medbay', 'vent_gym', 'vent_asteroid', 'vent_sleep_bay'],
  },
  {
    id: 'vent_gym',
    roomId: 'gym',
    x: 1920,
    y: 3270,
    connections: ['vent_restroom', 'vent_hydroponics', 'vent_comms', 'vent_robotics_bay'],
  },
  {
    id: 'vent_comms',
    roomId: 'comms',
    x: 2780,
    y: 3060,
    connections: ['vent_turret', 'vent_gym', 'vent_cargo_bay', 'vent_refinery', 'vent_archive'],
  },
  // --- 3 NEW RESOURCE & LOGISTICS ROOM VENTS ---
  {
    id: 'vent_asteroid',
    roomId: 'asteroid_collector',
    x: 770,
    y: 2780,
    connections: ['vent_aux2', 'vent_hydroponics', 'vent_observatory'],
  },
  {
    id: 'vent_supply',
    roomId: 'supply_dock',
    x: 3525,
    y: 2710,
    connections: ['vent_cargo_bay', 'vent_refinery'],
  },
  {
    id: 'vent_refinery',
    roomId: 'ore_refinery',
    x: 3685,
    y: 3075,
    connections: ['vent_comms', 'vent_supply', 'vent_water_plant'],
  },
  // --- 6 NEW DEEP-SPACE WING VENTS ---
  {
    id: 'vent_observatory',
    roomId: 'observatory',
    x: 780,
    y: 3860,
    connections: ['vent_asteroid', 'vent_sleep_bay'],
  },
  {
    id: 'vent_sleep_bay',
    roomId: 'sleep_bay',
    x: 1345,
    y: 3960,
    connections: ['vent_observatory', 'vent_hydroponics', 'vent_robotics_bay'],
  },
  {
    id: 'vent_robotics_bay',
    roomId: 'robotics_bay',
    x: 2150,
    y: 4005,
    connections: ['vent_sleep_bay', 'vent_gym', 'vent_archive'],
  },
  {
    id: 'vent_archive',
    roomId: 'navigation_archive',
    x: 3015,
    y: 4060,
    connections: ['vent_robotics_bay', 'vent_comms', 'vent_water_plant', 'vent_shuttle_bay', 'vent_career_hall'],
  },
  {
    id: 'vent_water_plant',
    roomId: 'water_plant',
    x: 3785,
    y: 3665,
    connections: ['vent_refinery', 'vent_archive', 'vent_shuttle_bay'],
  },
  {
    id: 'vent_shuttle_bay',
    roomId: 'shuttle_bay',
    x: 3655,
    y: 4225,
    connections: ['vent_water_plant', 'vent_archive'],
  },
  {
    id: 'vent_career_hall',
    roomId: 'career_hall',
    x: 1980,
    y: 4610,
    connections: ['vent_medbay', 'vent_archive'],
  },
];

export const VENTS: VentNode[] = BASE_VENTS.map((v) => {
  const d = ROOM_LAYOUT_DELTAS[v.roomId];
  return {
    ...v,
    x: Math.round((v.x + d.dx) * SHIP_SCALE),
    y: Math.round((v.y + d.dy) * SHIP_SCALE),
  };
});

export const VENT_MAP = new Map<string, VentNode>(VENTS.map((v) => [v.id, v]));
export const VENT_BY_ROOM = new Map<RoomId, VentNode>(VENTS.map((v) => [v.roomId, v]));

/** Unique undirected edges for rendering dashed vent lines on the impostor map. */
export const VENT_EDGES: { from: VentNode; to: VentNode }[] = (() => {
  const seen = new Set<string>();
  const edges: { from: VentNode; to: VentNode }[] = [];
  for (const v of VENTS) {
    for (const tid of v.connections) {
      const target = VENT_MAP.get(tid);
      if (!target) continue;
      const key = v.id < tid ? `${v.id}:${tid}` : `${tid}:${v.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      edges.push({ from: v, to: target });
    }
  }
  return edges;
})();

export function getVentById(id: string | null | undefined): VentNode | undefined {
  if (!id) return undefined;
  return VENT_MAP.get(id);
}

export function getVentByRoom(roomId: RoomId | null | undefined): VentNode | undefined {
  if (!roomId) return undefined;
  return VENT_BY_ROOM.get(roomId);
}

export function getConnectedVents(ventId: string): VentNode[] {
  const v = VENT_MAP.get(ventId);
  if (!v) return [];
  const out: VentNode[] = [];
  for (const tid of v.connections) {
    const t = VENT_MAP.get(tid);
    if (t) out.push(t);
  }
  return out;
}

export function areVentsConnected(fromVentId: string, toVentId: string): boolean {
  if (fromVentId === toVentId) return false;
  const from = VENT_MAP.get(fromVentId);
  if (!from) return false;
  return from.connections.includes(toVentId) && VENT_MAP.has(toVentId);
}

export function findNearestVent(
  x: number,
  y: number,
  maxDist = VENT_INTERACT_RANGE
): VentNode | null {
  let best: VentNode | null = null;
  let bestDist = Infinity;
  for (const v of VENTS) {
    const d = Math.hypot(x - v.x, y - v.y);
    if (d <= maxDist && d < bestDist) {
      bestDist = d;
      best = v;
    }
  }
  return best;
}

/**
 * Authoritative validation ensuring ONLY living impostors can travel between
 * directly connected vents (bypasses locked room doors completely!).
 */
export function canUseVentTravel(
  actor: PlayerState | undefined,
  role: PlayerRole | undefined,
  fromVentId: string,
  toVentId: string,
  meetingActive: boolean,
  matchEnded: boolean,
  lastVentAt: number,
  now: number,
  subRole?: SubRole
): { ok: boolean; from?: VentNode; to?: VentNode; reason?: string } {
  if (!actor || actor.isDead || meetingActive || matchEnded) {
    return { ok: false, reason: 'Không thể sử dụng cống lúc này.' };
  }
  const canVent =
    role === 'impostor' || subRole === 'underground_engineer' || subRole === 'double_agent';
  if (!canVent) {
    return { ok: false, reason: 'Chỉ sát nhân, Kỹ sư ngầm hoặc Đặc vụ hai mang mới đi đường cống!' };
  }
  if (now - lastVentAt < VENT_COOLDOWN_MS) {
    return { ok: false, reason: 'Cống đang hồi chiêu ngắn.' };
  }
  const from = VENT_MAP.get(fromVentId);
  const to = VENT_MAP.get(toVentId);
  if (!from || !to) {
    return { ok: false, reason: 'Cống không hợp lệ.' };
  }
  if (!areVentsConnected(from.id, to.id)) {
    return { ok: false, reason: 'Hai cống này không thông nhau.' };
  }
  if (Math.hypot(actor.x - from.x, actor.y - from.y) > VENT_INTERACT_RANGE + 25) {
    return { ok: false, reason: 'Hãy đứng gần miệng cống hơn.' };
  }
  return { ok: true, from, to };
}
