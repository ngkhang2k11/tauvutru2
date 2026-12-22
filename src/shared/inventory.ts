import { MAX_RESOURCE_STACK, getShipResources } from './shipHazards';
import type {
  InventoryItem,
  ItemType,
  PlayerVitals,
  ShipHazardState,
  ShipResources,
} from './types';

export const INVENTORY_MAX_SLOTS = 6;

export interface ItemRecipeCost {
  rawOre?: number;
  crystals?: number;
  engineOil?: number;
  supplyCrates?: number;
  rations?: number;
  medkits?: number;
  ammo?: number;
}

export interface ItemCatalogEntry {
  type: ItemType;
  name: string;
  shortName: string;
  description: string;
  maxDurability: number;
  kind: 'weapon' | 'tool' | 'armor' | 'consumable';
  cost: ItemRecipeCost;
  repairCost: ItemRecipeCost;
  costLabel: string;
  repairCostLabel: string;
  damage?: number;
  range?: number;
  color: string;
}

export const ITEM_CATALOG: Record<ItemType, ItemCatalogEntry> = {
  plasma_sprayer: {
    type: 'plasma_sprayer',
    name: 'Bình xịt kháng virus',
    shortName: 'Bình xịt',
    description: 'Xịt tiêu diệt zombie & ổ virus (1 sát thương/lần).',
    maxDurability: 10,
    kind: 'weapon',
    cost: { crystals: 1 },
    repairCost: { crystals: 1 },
    costLabel: '1 Tinh thể',
    repairCostLabel: '1 Tinh thể',
    damage: 1,
    range: 145,
    color: '#a3e635',
  },
  laser_rifle: {
    type: 'laser_rifle',
    name: 'Súng plasma',
    shortName: 'Súng plasma',
    description: 'Sát thương cao (2/lần) & tầm bắn xa chống zombie trâu.',
    maxDurability: 12,
    kind: 'weapon',
    cost: { crystals: 1, ammo: 2 },
    repairCost: { ammo: 2 },
    costLabel: '1 Tinh thể · 2 Đạn',
    repairCostLabel: '2 Đạn',
    damage: 2,
    range: 200,
    color: '#38bdf8',
  },
  nano_shield: {
    type: 'nano_shield',
    name: 'Giáp nano cá nhân',
    shortName: 'Giáp nano',
    description: 'Tự giảm 60% sát thương khi bị zombie cắn (mất 1 bền/lần).',
    maxDurability: 6,
    kind: 'armor',
    cost: { crystals: 1, supplyCrates: 1 },
    repairCost: { crystals: 1 },
    costLabel: '1 Tinh thể · 1 Tiếp tế',
    repairCostLabel: '1 Tinh thể',
    color: '#22d3ee',
  },
  repair_wrench: {
    type: 'repair_wrench',
    name: 'Cờ-lê cường lực',
    shortName: 'Cờ-lê',
    description: 'Sửa trạm nhanh hơn (+15 thể lực & +30 điểm mỗi lần sửa).',
    maxDurability: 8,
    kind: 'tool',
    cost: { rawOre: 1 },
    repairCost: { rawOre: 1 },
    costLabel: '1 Quặng thô',
    repairCostLabel: '1 Quặng thô',
    color: '#fbbf24',
  },
  mining_drill: {
    type: 'mining_drill',
    name: 'Khoan thiên thạch',
    shortName: 'Khoan TT',
    description: 'Tăng sản lượng khoan (+2 quặng thô mỗi lần thu thập).',
    maxDurability: 6,
    kind: 'tool',
    cost: { engineOil: 1 },
    repairCost: { engineOil: 1 },
    costLabel: '1 Dầu động cơ',
    repairCostLabel: '1 Dầu động cơ',
    color: '#f97316',
  },
  med_injector: {
    type: 'med_injector',
    name: 'Ống tiêm hồi máu',
    shortName: 'Ống tiêm',
    description: 'Sử dụng ngay: hồi +40 Máu & +20 Thể lực.',
    maxDurability: 3,
    kind: 'consumable',
    cost: { medkits: 1 },
    repairCost: { medkits: 1 },
    costLabel: '1 Bộ y tế',
    repairCostLabel: '1 Bộ y tế',
    color: '#fb7185',
  },
  ration_pack: {
    type: 'ration_pack',
    name: 'Gói lương khô',
    shortName: 'Lương khô',
    description: 'Sử dụng ngay: hồi +45 Độ no & +25 Thể lực.',
    maxDurability: 2,
    kind: 'consumable',
    cost: { rations: 1 },
    repairCost: { rations: 1 },
    costLabel: '1 Lương thực',
    repairCostLabel: '1 Lương thực',
    color: '#4ade80',
  },
  flashlight: {
    type: 'flashlight',
    name: 'Đèn pin công năng cao',
    shortName: 'Đèn pin',
    description: 'Soi xa theo hình nón khi mất điện (hao pin dần trong bóng tối).',
    maxDurability: 100,
    kind: 'tool',
    cost: { rawOre: 1, crystals: 1 },
    repairCost: { rawOre: 1 },
    costLabel: '1 Quặng · 1 Tinh thể',
    repairCostLabel: '1 Quặng thô',
    color: '#fef08a',
  },
  laser_mine: {
    type: 'laser_mine',
    name: 'Mìn laser phòng thủ',
    shortName: 'Mìn laser',
    description: 'Đặt chặn cửa cầu đổ bộ [Z]: gây 4 sát thương diện rộng khi địch giẫm phải.',
    maxDurability: 3,
    kind: 'consumable',
    cost: { rawOre: 1, ammo: 2 },
    repairCost: { ammo: 2 },
    costLabel: '1 Quặng · 2 Đạn',
    repairCostLabel: '2 Đạn',
    color: '#fb7185',
  },
  smoke_bomb: {
    type: 'smoke_bomb',
    name: 'Bom khói chiến thuật',
    shortName: 'Bom khói',
    description: 'Ném màn khói che tầm nhìn địch 9 giây [B] để rút lui hoặc khiêng đồng đội.',
    maxDurability: 3,
    kind: 'consumable',
    cost: { crystals: 1, engineOil: 1 },
    repairCost: { engineOil: 1 },
    costLabel: '1 Tinh thể · 1 Dầu',
    repairCostLabel: '1 Dầu động cơ',
    color: '#cbd5e1',
  },
};

export const ALL_ITEM_TYPES: ItemType[] = [
  'plasma_sprayer',
  'laser_rifle',
  'nano_shield',
  'flashlight',
  'laser_mine',
  'smoke_bomb',
  'med_injector',
  'ration_pack',
  'repair_wrench',
  'mining_drill',
];

export function createInventoryItem(type: ItemType, now: number, suffix = ''): InventoryItem {
  const entry = ITEM_CATALOG[type];
  return {
    id: `itm_${type}_${now}_${suffix || Math.floor(Math.random() * 9999)}`,
    type,
    name: entry.name,
    durability: entry.maxDurability,
    maxDurability: entry.maxDurability,
    createdAt: now,
  };
}

export function checkRecipeCost(
  state: ShipHazardState,
  cost: ItemRecipeCost
): { ok: boolean; reason?: string } {
  const res = getShipResources(state);
  if ((cost.rawOre ?? 0) > res.rawOre) return { ok: false, reason: `Thiếu Quặng thô (cần ${cost.rawOre}).` };
  if ((cost.crystals ?? 0) > res.crystals) return { ok: false, reason: `Thiếu Tinh thể (cần ${cost.crystals}).` };
  if ((cost.engineOil ?? 0) > res.engineOil) return { ok: false, reason: `Thiếu Dầu động cơ (cần ${cost.engineOil}).` };
  if ((cost.supplyCrates ?? 0) > res.supplyCrates) return { ok: false, reason: `Thiếu Kiện tiếp tế (cần ${cost.supplyCrates}).` };
  if ((cost.rations ?? 0) > res.rations) return { ok: false, reason: `Thiếu Lương thực (cần ${cost.rations}).` };
  if ((cost.medkits ?? 0) > res.medkits) return { ok: false, reason: `Thiếu Bộ y tế (cần ${cost.medkits}).` };
  if ((cost.ammo ?? 0) > state.ammoCount) return { ok: false, reason: `Thiếu Đạn (cần ${cost.ammo}).` };
  return { ok: true };
}

export function applyRecipeCost(state: ShipHazardState, cost: ItemRecipeCost): ShipHazardState {
  const clampR = (v: number) => Math.max(0, Math.min(MAX_RESOURCE_STACK, v));
  const res: ShipResources = { ...getShipResources(state) };
  if (cost.rawOre) res.rawOre = clampR(res.rawOre - cost.rawOre);
  if (cost.crystals) res.crystals = clampR(res.crystals - cost.crystals);
  if (cost.engineOil) res.engineOil = clampR(res.engineOil - cost.engineOil);
  if (cost.supplyCrates) res.supplyCrates = clampR(res.supplyCrates - cost.supplyCrates);
  if (cost.rations) res.rations = clampR(res.rations - cost.rations);
  if (cost.medkits) res.medkits = clampR(res.medkits - cost.medkits);
  const ammoCount = cost.ammo ? clampR(state.ammoCount - cost.ammo) : state.ammoCount;
  return { ...state, resources: res, ammoCount };
}

export function canCraftItem(
  state: ShipHazardState,
  inventory: InventoryItem[] | undefined,
  itemType: ItemType
): { ok: boolean; reason?: string } {
  const inv = inventory ?? [];
  const existing = inv.find((i) => i.type === itemType);
  if (!existing && inv.length >= INVENTORY_MAX_SLOTS) {
    return { ok: false, reason: `Kho đồ đã đầy (${INVENTORY_MAX_SLOTS}/${INVENTORY_MAX_SLOTS} ô).` };
  }
  return checkRecipeCost(state, ITEM_CATALOG[itemType].cost);
}

/**
 * Adds a freshly crafted item, or restores durability of an existing same-type item
 * if the inventory already holds one.
 */
export function addOrRefillInventoryItem(
  inventory: InventoryItem[] | undefined,
  itemType: ItemType,
  now: number
): { inventory: InventoryItem[]; item: InventoryItem; refilled: boolean } {
  const inv = (inventory ?? []).map((i) => ({ ...i }));
  const entry = ITEM_CATALOG[itemType];
  const existingIdx = inv.findIndex((i) => i.type === itemType);
  if (existingIdx >= 0) {
    const updated: InventoryItem = {
      ...inv[existingIdx],
      durability: entry.maxDurability,
      maxDurability: entry.maxDurability,
    };
    inv[existingIdx] = updated;
    return { inventory: inv, item: updated, refilled: true };
  }
  if (inv.length >= INVENTORY_MAX_SLOTS) {
    return {
      inventory: inv,
      item: createInventoryItem(itemType, now, 'overflow'),
      refilled: false,
    };
  }
  const created = createInventoryItem(itemType, now);
  inv.push(created);
  return { inventory: inv, item: created, refilled: false };
}

export function getBestAntiZombieWeapon(inventory: InventoryItem[] | undefined): InventoryItem | null {
  const inv = inventory ?? [];
  const rifle = inv.find((i) => i.type === 'laser_rifle' && i.durability > 0);
  if (rifle) return rifle;
  const sprayer = inv.find((i) => i.type === 'plasma_sprayer' && i.durability > 0);
  if (sprayer) return sprayer;
  return null;
}

export function getActiveItemByType(
  inventory: InventoryItem[] | undefined,
  itemType: ItemType
): InventoryItem | null {
  return (inventory ?? []).find((i) => i.type === itemType && i.durability > 0) ?? null;
}

/**
 * Reduces durability of a matching item. Removes item once durability reaches 0
 * and returns the broken item so callers can notify the player.
 */
export function consumeItemDurability(
  inventory: InventoryItem[] | undefined,
  itemId: string,
  amount = 1
): { inventory: InventoryItem[]; used: boolean; brokeItem: InventoryItem | null } {
  const inv = (inventory ?? []).map((i) => ({ ...i }));
  const idx = inv.findIndex((i) => i.id === itemId);
  if (idx < 0 || inv[idx].durability <= 0) {
    return { inventory: inv, used: false, brokeItem: null };
  }
  const nextDur = Math.max(0, inv[idx].durability - amount);
  if (nextDur <= 0) {
    const [removed] = inv.splice(idx, 1);
    return { inventory: inv, used: true, brokeItem: { ...removed, durability: 0 } };
  }
  inv[idx] = { ...inv[idx], durability: nextDur };
  return { inventory: inv, used: true, brokeItem: null };
}

export function canRepairInventoryItem(
  state: ShipHazardState,
  item: InventoryItem | undefined
): { ok: boolean; reason?: string } {
  if (!item) return { ok: false, reason: 'Không tìm thấy vật phẩm.' };
  if (item.durability >= item.maxDurability) {
    return { ok: false, reason: 'Vật phẩm đang đạt độ bền tối đa.' };
  }
  return checkRecipeCost(state, ITEM_CATALOG[item.type].repairCost);
}

export function repairInventoryItem(
  inventory: InventoryItem[] | undefined,
  itemId: string
): { inventory: InventoryItem[]; item: InventoryItem | null } {
  const inv = (inventory ?? []).map((i) => ({ ...i }));
  const idx = inv.findIndex((i) => i.id === itemId);
  if (idx < 0) return { inventory: inv, item: null };
  const entry = ITEM_CATALOG[inv[idx].type];
  inv[idx] = {
    ...inv[idx],
    durability: entry.maxDurability,
    maxDurability: entry.maxDurability,
  };
  return { inventory: inv, item: inv[idx] };
}

export function useConsumableItem(
  inventory: InventoryItem[] | undefined,
  vitals: PlayerVitals,
  itemId: string
): {
  ok: boolean;
  inventory: InventoryItem[];
  vitals: PlayerVitals;
  brokeItem: InventoryItem | null;
  reason?: string;
} {
  const inv = inventory ?? [];
  const item = inv.find((i) => i.id === itemId);
  if (!item || item.durability <= 0) {
    return { ok: false, inventory: inv, vitals, brokeItem: null, reason: 'Không có vật phẩm khả dụng.' };
  }
  const clamp = (v: number) => Math.max(0, Math.min(100, v));
  let nextVitals: PlayerVitals = { ...vitals };

  if (item.type === 'med_injector') {
    nextVitals.hp = clamp(nextVitals.hp + 40);
    nextVitals.stamina = clamp(nextVitals.stamina + 20);
  } else if (item.type === 'ration_pack') {
    nextVitals.hunger = clamp(nextVitals.hunger + 45);
    nextVitals.stamina = clamp(nextVitals.stamina + 25);
    nextVitals.morale = clamp((nextVitals.morale ?? 80) + 6);
  } else {
    return {
      ok: false,
      inventory: inv,
      vitals,
      brokeItem: null,
      reason: 'Vật phẩm này được kích hoạt tự động khi chiến đấu / làm việc.',
    };
  }

  const consumed = consumeItemDurability(inv, item.id, 1);
  return {
    ok: true,
    inventory: consumed.inventory,
    vitals: nextVitals,
    brokeItem: consumed.brokeItem,
  };
}

export function removeInventoryItem(
  inventory: InventoryItem[] | undefined,
  itemId: string
): InventoryItem[] {
  return (inventory ?? []).filter((i) => i.id !== itemId);
}
