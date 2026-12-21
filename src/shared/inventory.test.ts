import assert from 'node:assert/strict';
import test from 'node:test';
import {
  INVENTORY_MAX_SLOTS,
  ITEM_CATALOG,
  addOrRefillInventoryItem,
  applyRecipeCost,
  canCraftItem,
  canRepairInventoryItem,
  consumeItemDurability,
  getBestAntiZombieWeapon,
  repairInventoryItem,
  useConsumableItem,
} from './inventory';
import { createInitialHazards, createInitialVitals } from './shipHazards';
import type { InventoryItem } from './types';

test('inventory starts empty, gates crafting by ship resources, and enforces 6-slot limit', () => {
  let hz = createInitialHazards(1000);
  let inv: InventoryItem[] = [];

  // With zero resources, crafting must fail
  assert.equal(canCraftItem(hz, inv, 'plasma_sprayer').ok, false);
  assert.equal(canCraftItem(hz, inv, 'laser_rifle').ok, false);
  assert.equal(canCraftItem(hz, inv, 'nano_shield').ok, false);

  // Supply ship resources and craft plasma sprayer
  hz = {
    ...hz,
    ammoCount: 10,
    resources: {
      rawOre: 5,
      crystals: 5,
      engineOil: 5,
      supplyCrates: 5,
      rations: 5,
      medkits: 5,
    },
  };
  assert.equal(canCraftItem(hz, inv, 'plasma_sprayer').ok, true);
  hz = applyRecipeCost(hz, ITEM_CATALOG.plasma_sprayer.cost);
  const added1 = addOrRefillInventoryItem(inv, 'plasma_sprayer', 1000);
  inv = added1.inventory;
  assert.equal(inv.length, 1);
  assert.equal(inv[0].durability, ITEM_CATALOG.plasma_sprayer.maxDurability);
  assert.equal(hz.resources.crystals, 4);

  // Fill all 6 slots with distinct items
  const typesToFill = [
    'laser_rifle',
    'nano_shield',
    'repair_wrench',
    'mining_drill',
    'med_injector',
  ] as const;
  for (const t of typesToFill) {
    assert.equal(canCraftItem(hz, inv, t).ok, true);
    inv = addOrRefillInventoryItem(inv, t, 2000).inventory;
  }
  assert.equal(inv.length, INVENTORY_MAX_SLOTS);

  // A 7th unique item must be blocked while existing items can still be refilled
  assert.equal(canCraftItem(hz, inv, 'ration_pack').ok, false);
  assert.equal(canCraftItem(hz, inv, 'plasma_sprayer').ok, true);
});

test('weapon selection prefers laser_rifle and durability depletes until broken', () => {
  let inv: InventoryItem[] = [];
  inv = addOrRefillInventoryItem(inv, 'plasma_sprayer', 1).inventory;
  assert.equal(getBestAntiZombieWeapon(inv)?.type, 'plasma_sprayer');

  inv = addOrRefillInventoryItem(inv, 'laser_rifle', 2).inventory;
  assert.equal(getBestAntiZombieWeapon(inv)?.type, 'laser_rifle');

  const rifle = inv.find((i) => i.type === 'laser_rifle')!;
  const step1 = consumeItemDurability(inv, rifle.id, 1);
  assert.equal(step1.used, true);
  assert.equal(step1.brokeItem, null);
  assert.equal(step1.inventory.find((i) => i.id === rifle.id)?.durability, rifle.maxDurability - 1);

  const breakStep = consumeItemDurability(step1.inventory, rifle.id, rifle.maxDurability);
  assert.equal(breakStep.used, true);
  assert.ok(breakStep.brokeItem);
  assert.equal(breakStep.inventory.some((i) => i.id === rifle.id), false);
  // Falls back to plasma_sprayer after rifle breaks
  assert.equal(getBestAntiZombieWeapon(breakStep.inventory)?.type, 'plasma_sprayer');
});

test('repair restores durability using ship resources and consumables heal vitals', () => {
  let hz = createInitialHazards(1000);
  hz = {
    ...hz,
    resources: {
      rawOre: 0,
      crystals: 2,
      engineOil: 0,
      supplyCrates: 0,
      rations: 0,
      medkits: 1,
    },
  };

  let inv = addOrRefillInventoryItem([], 'plasma_sprayer', 1).inventory;
  inv = addOrRefillInventoryItem(inv, 'med_injector', 2).inventory;
  const sprayer = inv.find((i) => i.type === 'plasma_sprayer')!;

  // At full durability, repair is rejected
  assert.equal(canRepairInventoryItem(hz, sprayer).ok, false);

  // Damage sprayer -> repair restores durability to max
  inv = consumeItemDurability(inv, sprayer.id, 4).inventory;
  const damaged = inv.find((i) => i.id === sprayer.id)!;
  assert.equal(canRepairInventoryItem(hz, damaged).ok, true);
  hz = applyRecipeCost(hz, ITEM_CATALOG.plasma_sprayer.repairCost);
  inv = repairInventoryItem(inv, sprayer.id).inventory;
  assert.equal(inv.find((i) => i.id === sprayer.id)?.durability, ITEM_CATALOG.plasma_sprayer.maxDurability);
  assert.equal(hz.resources.crystals, 1);

  // Consumable restores HP & stamina and reduces durability by 1
  const inj = inv.find((i) => i.type === 'med_injector')!;
  const vitals = { ...createInitialVitals(), hp: 40, stamina: 50 };
  const used = useConsumableItem(inv, vitals, inj.id);
  assert.equal(used.ok, true);
  assert.equal(used.vitals.hp, 80);
  assert.equal(used.vitals.stamina, 70);
  assert.equal(used.inventory.find((i) => i.id === inj.id)?.durability, inj.maxDurability - 1);
});
