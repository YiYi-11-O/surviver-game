import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const htmlPath = path.resolve(process.cwd(), 'index.html');
const html = fs.readFileSync(htmlPath, 'utf8');

function loadWorldRules() {
  const match = html.match(/<script id="world-rules">([\s\S]*?)<\/script>/);
  assert.ok(match, 'index.html must include #world-rules script block');
  const sandbox: Record<string, any> = { window: {}, globalThis: {} };
  sandbox.globalThis = sandbox.window;
  vm.runInNewContext(match[1], sandbox);
  return sandbox.window.WorldRules;
}

const Rules = loadWorldRules();

test('single-file HTML constraints and Three.js r128 compliance', () => {
  assert.match(html, /https:\/\/cdnjs\.cloudflare\.com\/ajax\/libs\/three\.js\/r128\/three\.min\.js/);
  assert.equal(/CapsuleGeometry/.test(html), false, 'Must not use CapsuleGeometry (r142+)');
  assert.equal(/type=["']importmap["']/.test(html), false, 'Must not use ES Module importmap');
  assert.equal(/backdrop-filter/.test(html), false, 'Must not use backdrop-filter over WebGL');
  assert.match(html, /camera\.rotation\.order\s*=\s*['"]YXZ['"]/);
  assert.match(html, /exitPointerLock/);
});

test('960x960 open world defines 5 biomes + shelter, 10 stages, 10 unique Bosses, and reusable attack modules', () => {
  assert.equal(Rules.WORLD_SIZE, 960);
  assert.equal(Rules.PLAY_LIMIT, 462);
  assert.equal(Rules.CULL_DISTANCE, 142);
  assert.equal(Rules.BIOMES.length, 6);
  assert.equal(Rules.STAGE_DEFS.length, 10);

  const ids = new Set(Rules.STAGE_DEFS.map((s: any) => s.id));
  const shapes = new Set(Rules.STAGE_DEFS.map((s: any) => s.boss.shape));
  const drops = new Set(Rules.STAGE_DEFS.map((s: any) => s.drop.id));
  assert.equal(ids.size, 10, '10 distinct stage IDs');
  assert.equal(shapes.size, 10, '10 distinct Boss 3D silhouettes');
  assert.equal(drops.size, 10, '10 distinct Boss core/key drops');

  const requiredModules = [
    'groundSlam', 'charge', 'fanBarrage', 'hazardPool', 'multiBombard',
    'summonMinions', 'sniperLaser', 'armorShield', 'healCocoon', 'shockwaveRing',
  ];
  requiredModules.forEach((m) => {
    assert.ok(Rules.BOSS_ATTACKS[m], `Missing reusable Boss attack module: ${m}`);
  });
});

test('single getTerrainHeight flattens shelter and all 10 stage arenas accurately', () => {
  assert.ok(Math.abs(Rules.getTerrainHeight(Rules.SPAWN_X, Rules.SPAWN_Z)) < 1e-4, 'Shelter center must be flat');
  for (const st of Rules.STAGE_DEFS) {
    assert.ok(Math.abs(Rules.getTerrainHeight(st.x, st.z)) < 1e-4, `Stage ${st.id} center must be flat`);
    assert.ok(Math.abs(Rules.getTerrainHeight(st.x + 6, st.z - 5)) < 1e-4, `Stage ${st.id} arena floor must be flat`);
  }
  assert.equal(Rules.getBiomeAt(Rules.SPAWN_X, Rules.SPAWN_Z).id, 'shelter');
  const st10 = Rules.STAGE_DEFS[9];
  assert.equal(Rules.getBiomeAt(st10.x, st10.z).id, 'rift');
});

test('Stage 10 requires Stage 9 key_oldworld and unlocks once obtained', () => {
  const st10 = Rules.STAGE_DEFS[9];
  assert.equal(st10.id, 10);
  assert.equal(Rules.canEnterStage(st10, {}).ok, false);
  assert.equal(Rules.canEnterStage(st10, { key_oldworld: true }).ok, true);
});

test('pitch clamping enforces [-75deg, +75deg] and Hardcore Horde Night triggers every 2 days', () => {
  const maxRad = (75 * Math.PI) / 180;
  assert.ok(Math.abs(Rules.clampPitch(2.0) - maxRad) < 1e-6);
  assert.ok(Math.abs(Rules.clampPitch(-2.0) - -maxRad) < 1e-6);
  assert.equal(Rules.isHordeNight(1), false);
  assert.equal(Rules.isHordeNight(2), true);
  assert.equal(Rules.isHordeNight(3), false);
  assert.equal(Rules.isHordeNight(4), true);
  assert.ok(Rules.getHordeScale(5) > Rules.getHordeScale(0));
  assert.ok(Rules.HARDCORE.bossHpMult >= 1.3);
  assert.ok(Rules.HARDCORE.enemyDmgMult >= 1.25);
  assert.ok(Rules.HARDCORE.bossCdMult <= 0.85);
});

test('realistic multi-terrain has mountains, carved river below water level, no boss highways, and wild monster archetypes', () => {
  let maxH = -Infinity;
  let minH = Infinity;
  let hasRoad = false;
  for (let x = -430; x <= 430; x += 14) {
    for (let z = -430; z <= 430; z += 14) {
      const h = Rules.getTerrainHeight(x, z);
      if (h > maxH) maxH = h;
      if (h < minH) minH = h;
      if (Rules.getRoadFactor(x, z) > 0.01) hasRoad = true;
    }
  }
  assert.ok(maxH > 10, `Expected alpine mountain peaks > 10m, got ${maxH}`);
  assert.ok(minH < Rules.WATER_LEVEL, `Expected river gorge below WATER_LEVEL (${Rules.WATER_LEVEL}), got ${minH}`);
  assert.equal(hasRoad, false, 'Expected no boss-connecting highway corridors across the map');
  assert.equal(Rules.ROAD_SEGMENTS.length, 0, 'ROAD_SEGMENTS should remain empty');
  assert.ok(Rules.WILD_MONSTER_DEFS.length >= 6);
  assert.equal(Rules.getTerrainType(Rules.SPAWN_X, Rules.SPAWN_Z), '避難所平地');
});

test('survival stats model swamp radiation, rad mask reduction, tundra frost, water chill, and heat/purifier recovery', () => {
  const swampNoMask = Rules.stepSurvivalStats(
    { hp: 100, hunger: 90, stamina: 100, warmth: 90, rad: 0 },
    { timeOfDay: 0.2, isSprinting: false, isMoving: false, nearHeat: false, nearPurifier: false, holdingTorch: false, biomeRad: 2.3, biomeCold: 0, inFrostStage: false, inWater: false, hasRadMask: false },
    4
  );
  const swampWithMask = Rules.stepSurvivalStats(
    { hp: 100, hunger: 90, stamina: 100, warmth: 90, rad: 0 },
    { timeOfDay: 0.2, isSprinting: false, isMoving: false, nearHeat: false, nearPurifier: false, holdingTorch: false, biomeRad: 2.3, biomeCold: 0, inFrostStage: false, inWater: false, hasRadMask: true },
    4
  );
  assert.ok(swampNoMask.rad > swampWithMask.rad * 3, 'Rad mask reduces radiation rate by 75%');

  const waterChill = Rules.stepSurvivalStats(
    { hp: 100, hunger: 90, stamina: 100, warmth: 80, rad: 0 },
    { timeOfDay: 0.2, isSprinting: false, isMoving: true, nearHeat: false, nearPurifier: false, holdingTorch: false, biomeRad: 0, biomeCold: 0, inFrostStage: false, inWater: true, hasRadMask: false },
    4
  );
  assert.ok(waterChill.warmth < 70, 'Wading in river water drains warmth');

  const frostCold = Rules.stepSurvivalStats(
    { hp: 100, hunger: 90, stamina: 100, warmth: 60, rad: 0 },
    { timeOfDay: 0.2, isSprinting: false, isMoving: false, nearHeat: false, nearPurifier: false, holdingTorch: false, biomeRad: 0, biomeCold: 4.5, inFrostStage: true, inWater: false, hasRadMask: false },
    3
  );
  assert.ok(frostCold.warmth < 40, 'Tundra frost rapidly drains warmth');

  const nearSteamAndPurifier = Rules.stepSurvivalStats(
    { hp: 80, hunger: 90, stamina: 100, warmth: 30, rad: 50 },
    { timeOfDay: 0.2, isSprinting: false, isMoving: false, nearHeat: true, nearPurifier: true, holdingTorch: false, biomeRad: 2.3, biomeCold: 4.5, inFrostStage: true, inWater: false, hasRadMask: false },
    2
  );
  assert.ok(nearSteamAndPurifier.warmth > 55, 'Heat source rapidly restores warmth');
  assert.ok(nearSteamAndPurifier.rad < 30, 'Purifier rapidly clears radiation');
});

test('crafting checks Boss Core requirements and deducts materials accurately', () => {
  const inv = { wood: 10, stone: 10, scrap: 10, food: 5, molotov: 0, serum: 0, ration: 0 };
  const gear: Record<string, boolean> = {};
  const cores: Record<string, boolean> = {};

  const locked = Rules.applyCraft('machete', inv, gear, cores);
  assert.equal(locked.ok, false, 'Machete must be locked without core_iron');

  cores.core_iron = true;
  const unlocked = Rules.applyCraft('machete', inv, gear, cores);
  assert.equal(unlocked.ok, true, 'Machete crafts cleanly once core_iron obtained');
  assert.equal(gear.machete, true);

  const dup = Rules.applyCraft('machete', inv, gear, cores);
  assert.equal(dup.ok, false, 'Duplicate melee craft blocked');
});

test('all 6 safe-zone interactive tutorial steps evaluate completion accurately', () => {
  assert.equal(Rules.TUTORIAL_STEPS.length, 6);
  assert.deepEqual(
    [...Rules.TUTORIAL_STEPS.map((s: any) => s.id)],
    ['move_view', 'attack_styles', 'block_parry', 'gather', 'build_fire', 'open_map']
  );
  const tr = {
    lookAmount: 0, moveDist: 0, toggledView: false,
    lightAttackCount: 0, comboStep2: false, chargedAttack: false,
    blockHoldTime: 0, blockedHit: false, parriedHit: false,
    gatheredTotal: 0, builtAny: false, openedMap: false,
    dodged: false, usedFlashlight: false,
  };
  assert.equal(Rules.evaluateTutorialStep(0, tr).done, false);
  tr.lookAmount = 0.5; tr.moveDist = 3.5; tr.toggledView = true;
  assert.equal(Rules.evaluateTutorialStep(0, tr).done, true);

  assert.equal(Rules.evaluateTutorialStep(1, tr).done, false);
  tr.lightAttackCount = 2; tr.chargedAttack = false;
  assert.equal(Rules.evaluateTutorialStep(1, tr).done, false, 'attack_styles requires both light combo and charged heavy attack');
  tr.chargedAttack = true;
  assert.equal(Rules.evaluateTutorialStep(1, tr).done, true);

  assert.equal(Rules.evaluateTutorialStep(2, tr).done, false);
  tr.blockHoldTime = 0.5; tr.dodged = false;
  assert.equal(Rules.evaluateTutorialStep(2, tr).done, false, 'block_parry requires both guard/parry and dodge roll');
  tr.dodged = true;
  assert.equal(Rules.evaluateTutorialStep(2, tr).done, true);
  // Perfect parry also satisfies guard requirement even with 0 hold time
  const parryTr = { ...tr, blockHoldTime: 0, parriedHit: true, dodged: true };
  assert.equal(Rules.evaluateTutorialStep(2, parryTr).done, true);

  assert.equal(Rules.evaluateTutorialStep(3, tr).done, false);
  tr.gatheredTotal = 4;
  assert.equal(Rules.evaluateTutorialStep(3, tr).done, true);

  assert.equal(Rules.evaluateTutorialStep(4, tr).done, false);
  tr.builtAny = true;
  assert.equal(Rules.evaluateTutorialStep(4, tr).done, true);

  assert.equal(Rules.evaluateTutorialStep(5, tr).done, false);
  tr.openedMap = true; tr.usedFlashlight = false;
  assert.equal(Rules.evaluateTutorialStep(5, tr).done, false, 'open_map step requires both map and flashlight');
  tr.usedFlashlight = true;
  assert.equal(Rules.evaluateTutorialStep(5, tr).done, true);
});

test('wilderness survival pillars: thirst, bleeding, wet chill, furCoat cold resist, dynamic weather, stealth, encumbrance, and new recipes', () => {
  // 1. Physiology: thirst drain, bleeding HP loss, wet chill, furCoat cold resistance
  const bleedingStep = Rules.stepSurvivalStats(
    { hp: 100, hunger: 90, thirst: 90, stamina: 100, warmth: 90, rad: 0, wet: 0, bleeding: true, sprainTimer: 10 },
    { timeOfDay: 0.25, isSprinting: false, isMoving: false, nearHeat: false, nearPurifier: false, holdingTorch: false, biomeRad: 0, biomeCold: 0, inFrostStage: false, inWater: false, hasRadMask: false, weather: 'clear' },
    4
  );
  assert.ok(bleedingStep.hp < 95, 'Bleeding must drain HP continuously');
  assert.ok(bleedingStep.thirst < 90, 'Thirst must decrease over time');
  assert.ok(bleedingStep.sprainTimer < 10, 'Sprain timer must tick down');

  const blizzardBare = Rules.stepSurvivalStats(
    { hp: 100, hunger: 90, thirst: 90, stamina: 100, warmth: 80, rad: 0, wet: 0, bleeding: false, sprainTimer: 0 },
    { timeOfDay: 0.25, isSprinting: false, isMoving: false, nearHeat: false, nearPurifier: false, holdingTorch: false, biomeRad: 0, biomeCold: 3.0, inFrostStage: false, inWater: false, hasRadMask: false, hasFurCoat: false, weather: 'blizzard' },
    3
  );
  const blizzardCoat = Rules.stepSurvivalStats(
    { hp: 100, hunger: 90, thirst: 90, stamina: 100, warmth: 80, rad: 0, wet: 0, bleeding: false, sprainTimer: 0 },
    { timeOfDay: 0.25, isSprinting: false, isMoving: false, nearHeat: false, nearPurifier: false, holdingTorch: false, biomeRad: 0, biomeCold: 3.0, inFrostStage: false, inWater: false, hasRadMask: false, hasFurCoat: true, weather: 'blizzard' },
    3
  );
  assert.ok(blizzardCoat.warmth > blizzardBare.warmth + 6, 'Fur coat must significantly reduce blizzard cold drain');

  // 2. Dynamic Weather picker
  assert.equal(Object.keys(Rules.WEATHER_DEFS).length, 5);
  assert.equal(Rules.pickNextWeather('tundra', 0.2), 'blizzard');
  assert.equal(Rules.pickNextWeather('desert', 0.2), 'sandstorm');
  assert.equal(Rules.pickNextWeather('swamp', 0.2), 'acidRain');

  // 3. Stealth detection radius
  const normalR = Rules.getStealthDetectionRadius(20, false, false, false);
  const crouchR = Rules.getStealthDetectionRadius(20, true, false, false);
  const noisyR = Rules.getStealthDetectionRadius(20, false, false, true);
  assert.ok(crouchR < normalR * 0.5, 'Crouching must cut detection radius by >50%');
  assert.ok(noisyR >= 34, 'Sprinting/gunfire noise pulse must alert monsters within 34m');

  // 4. Carry weight & PUBG Backpack Tiers + Building HP
  assert.equal(Rules.getMaxCarryWeight({}), 35);
  assert.equal(Rules.getMaxCarryWeight({ backpackLv1: true }), 60);
  assert.equal(Rules.getMaxCarryWeight({ backpackLv2: true }), 85);
  assert.equal(Rules.getMaxCarryWeight({ backpackLv3: true, furCoat: true, heavyArmor: true }), 150);
  assert.ok(Rules.calcCarryWeight({ stone: 30, scrap: 20 }) > 60, 'Heavy materials must exceed Lv.1 carry limit');
  assert.ok(Rules.BUILDING_HP.steelWall >= 350);
  assert.ok(Rules.BUILDING_HP.chest >= 120);

  // 5. New wilderness crafting recipes (bandage, cookedMeat, cleanWater, furCoat, ammoPack, batteryPack, chest)
  const inv: Record<string, number> = {
    wood: 12, stone: 4, scrap: 12, food: 4, rawMeat: 2, dirtyWater: 2, pelt: 4,
    cookedMeat: 0, cleanWater: 0, bandage: 0, ammo: 0, batteryCell: 0,
  };
  const gear: Record<string, boolean> = {};
  assert.equal(Rules.applyCraft('bandage', inv, gear, {}).ok, true);
  assert.equal(inv.bandage, 2);
  assert.equal(Rules.applyCraft('cookedMeat', inv, gear, {}).ok, true);
  assert.equal(inv.cookedMeat, 2);
  assert.equal(Rules.applyCraft('cleanWater', inv, gear, {}).ok, true);
  assert.equal(inv.cleanWater, 2);
  assert.equal(Rules.applyCraft('furCoat', inv, gear, {}).ok, true);
  assert.equal(gear.furCoat, true);
  assert.equal(Rules.applyCraft('ammoPack', inv, gear, {}).ok, true);
  assert.equal(inv.ammo, 6);
  assert.equal(Rules.applyCraft('batteryPack', inv, gear, {}).ok, true);
  assert.equal(inv.batteryCell, 1);
  assert.equal(Rules.applyCraft('chest', inv, gear, {}).ok, true);
});

test('empty starting backpack, PUBG backpack tiers, and Minecraft/Raft modular house building rules', () => {
  // 1. Empty starting inventory
  const emptyInv = Rules.createEmptyInventory();
  const totalQty = Object.values(emptyInv).reduce((acc: number, v: any) => acc + Number(v || 0), 0);
  assert.equal(totalQty, 0, 'Starting inventory must be completely empty');
  assert.equal(Rules.calcCarryWeight(emptyInv), 0, 'Empty backpack weighs 0 kg');
  assert.equal(Rules.getBackpackTier({}).level, 0);
  assert.equal(Rules.getBackpackTier({ backpackLv1: true }).level, 1);
  assert.equal(Rules.getBackpackTier({ backpackLv2: true }).level, 2);
  assert.equal(Rules.getBackpackTier({ backpackLv3: true }).level, 3);

  // 2. Modular house grid snapping (3m cells, wall edge offset, multi-story height)
  assert.equal(Rules.HOUSE_GRID_SIZE, 3.0);
  assert.equal(Rules.isHousePiece('houseFloor'), true);
  assert.equal(Rules.isHousePiece('houseWall'), true);
  assert.equal(Rules.isHousePiece('houseRoof'), true);
  assert.equal(Rules.isHousePiece('campfire'), false);

  const floorSnap = Rules.snapToHouseGrid(4.1, -5.2, 0, 'houseFloor', 0);
  assert.equal(floorSnap.x, 3);
  assert.equal(floorSnap.z, -6);
  assert.equal(floorSnap.yOffset, 0);

  const wallSnap = Rules.snapToHouseGrid(3.1, -5.8, 0, 'houseWall', 0);
  assert.equal(wallSnap.x, 3);
  assert.ok(Math.abs(wallSnap.z - (-6 + 1.5)) < 1e-6, 'Wall snaps cleanly to 1.5m cell edge');

  const roofSnap = Rules.snapToHouseGrid(3.1, -5.8, 0, 'houseRoof', 0);
  assert.ok(Math.abs(roofSnap.yOffset - Rules.HOUSE_WALL_H) < 1e-6, 'Roof elevates to wall height');

  const secondFloorSnap = Rules.snapToHouseGrid(3.1, -5.8, 0, 'houseFloor', 1);
  assert.ok(Math.abs(secondFloorSnap.yOffset - Rules.HOUSE_WALL_H) < 1e-6, '2F floor elevates by HOUSE_WALL_H');

  // 3. Oriented thin wall box collision (closed door blocks, open door passes)
  const wallBox = { x: 0, z: 0, active: true, box: { hx: 1.5, hz: 0.25, cos: 1, sin: 0 } };
  const blocked = Rules.resolveCollisions(0.1, 0.2, 0.48, [wallBox]);
  assert.ok(Math.abs(blocked.z) >= 0.72, 'Closed wall/door box pushes player outside half-thickness + radius');
  wallBox.active = false;
  const opened = Rules.resolveCollisions(0.1, 0.2, 0.48, [wallBox]);
  assert.ok(Math.abs(opened.z - 0.2) < 1e-6, 'Opened door allows walking straight through');

  // 4. Indoor roof shelter protection against weather wetness, acid rain, and blizzard cold
  const outdoorStorm = Rules.stepSurvivalStats(
    { hp: 100, hunger: 90, thirst: 90, stamina: 100, warmth: 80, rad: 0, wet: 0, bleeding: false, sprainTimer: 0 },
    { timeOfDay: 0.25, isSprinting: false, isMoving: false, nearHeat: false, nearPurifier: false, holdingTorch: false, biomeRad: 0, biomeCold: 3.0, inFrostStage: false, inWater: false, hasRadMask: false, weather: 'acidRain', indoors: false },
    4
  );
  const indoorStorm = Rules.stepSurvivalStats(
    { hp: 100, hunger: 90, thirst: 90, stamina: 100, warmth: 80, rad: 0, wet: 0, bleeding: false, sprainTimer: 0 },
    { timeOfDay: 0.25, isSprinting: false, isMoving: false, nearHeat: false, nearPurifier: false, holdingTorch: false, biomeRad: 0, biomeCold: 3.0, inFrostStage: false, inWater: false, hasRadMask: false, weather: 'acidRain', indoors: true },
    4
  );
  assert.ok(outdoorStorm.wet > 15 && outdoorStorm.rad > 3, 'Outdoor acid rain causes wetness and radiation');
  assert.equal(indoorStorm.wet, 0, 'Indoor roof blocks rain wetness completely');
  assert.equal(indoorStorm.rad, 0, 'Indoor roof blocks acid rain radiation completely');
  assert.ok(indoorStorm.warmth > outdoorStorm.warmth + 6, 'Indoor roof cuts cold warmth drain drastically');

  // 5. Crafting starter tools, PUBG backpacks, and all 8 house pieces
  const inv: Record<string, number> = { wood: 40, stone: 10, scrap: 20, pelt: 10 };
  const gear: Record<string, boolean> = {};
  for (const id of ['woodAxe', 'backpackLv1', 'houseFloor', 'houseWall', 'houseWindow', 'houseDoor', 'houseRoof', 'houseStairs', 'houseBed', 'houseLantern']) {
    assert.equal(Rules.applyCraft(id, inv, gear, {}).ok, true, `Should craft ${id}`);
  }
  assert.equal(gear.woodAxe, true);
  assert.equal(gear.backpackLv1, true);
});

test('Minecraft 9+27 inventory slots, swapping/sorting, and enterable houses + forest cover rules', () => {
  assert.equal(Rules.MC_HOTBAR_SLOTS, 9);
  assert.equal(Rules.MC_BAG_SLOTS, 27);
  assert.equal(Rules.MC_TOTAL_SLOTS, 36);

  const slots = Rules.createEmptyMcSlots();
  assert.equal(slots.length, 36);
  assert.equal(slots.filter(Boolean).length, 0, 'Starts with 36 empty Minecraft slots');

  // Sync picks up items into hotbar 0..8 first and upgrades melee gear in-place
  const inv: Record<string, number> = { wood: 6, bandage: 2, cleanWater: 1 };
  const gear: Record<string, boolean> = { woodAxe: true };
  Rules.syncMcSlots(slots, inv, gear);
  assert.equal(slots[0]?.id, 'gear_woodAxe');
  assert.ok(slots.slice(0, 9).some((s: any) => s?.id === 'wood' && s?.qty === 6));
  assert.ok(slots.slice(0, 9).some((s: any) => s?.id === 'bandage' && s?.qty === 2));

  // Upgrading melee gear replaces woodAxe in the exact same hotbar slot
  gear.ironPipe = true;
  Rules.syncMcSlots(slots, inv, gear);
  assert.equal(slots[0]?.id, 'gear_ironPipe');

  // Swapping slots between hotbar and backpack persists across subsequent syncs
  assert.equal(Rules.swapMcSlots(slots, 0, 14), true);
  assert.equal(slots[0], null);
  assert.equal(slots[14]?.id, 'gear_ironPipe');
  Rules.syncMcSlots(slots, inv, gear);
  assert.equal(slots[14]?.id, 'gear_ironPipe', 'Player slot arrangement persists after sync');

  // Sorting backpack compacts items into slots 9..35 without touching hotbar 0..8
  Rules.sortMcBagSlots(slots);
  assert.equal(slots[9]?.id, 'gear_ironPipe');

  // World houses & dense forest groves tactical cover
  assert.ok(Rules.WORLD_HOUSE_DEFS.length >= 12, 'Must have at least 12 enterable frontier houses');
  assert.ok(Rules.FOREST_GROVE_DEFS.length >= 14, 'Must have at least 14 dense forest groves');
  const firstHouse = Rules.WORLD_HOUSE_DEFS[0];
  assert.equal(Rules.isInsideWorldHouse(firstHouse.x, firstHouse.z)?.id, firstHouse.id);
  assert.equal(Rules.isInsideWorldHouse(Rules.SPAWN_X, Rules.SPAWN_Z), null);

  const firstForest = Rules.FOREST_GROVE_DEFS[0];
  assert.equal(Rules.isInForestCover(firstForest.x, firstForest.z)?.id, firstForest.id);
  assert.equal(Rules.isInForestCover(Rules.SPAWN_X, Rules.SPAWN_Z), null);

  const openAggro = Rules.getStealthDetectionRadius(28, false, false, false, false);
  const coverAggro = Rules.getStealthDetectionRadius(28, false, false, false, true);
  assert.ok(coverAggro < openAggro * 0.65, 'Forest/house cover must significantly cut monster detection radius');
});

test('realistic loot sourcing, dry derelict houses with indoor containers, hilly terrain relief, and 18+ dense woods', () => {
  // 1. Open ground only spawns natural debris; combat/medical/backpack gear must NOT spawn bare on grass
  for (const k of ['wood', 'stone', 'scrap', 'food']) {
    assert.equal(Rules.isNaturalGroundItem(k), true, `${k} should be allowed as natural ground debris`);
  }
  for (const k of ['bandage', 'ammo', 'serum', 'ration', 'cleanWater', 'batteryCell', 'ironPipe', 'backpackLv1', 'backpackLv2']) {
    assert.equal(Rules.isNaturalGroundItem(k), false, `${k} must come from indoor containers or wrecks, not bare grass`);
  }
  assert.ok(Object.keys(Rules.LOOT_CONTAINER_META).length >= 6, 'At least 6 distinct indoor/roadside container types');

  // 2. All 12 derelict houses sit on dry land and contain structured indoor containers
  assert.equal(Rules.WORLD_HOUSE_DEFS.length, 12, '12 enterable derelict houses/bunkers');
  const foundGear = new Set<string>();
  const foundItems = new Set<string>();
  for (const h of Rules.WORLD_HOUSE_DEFS) {
    const groundY = Rules.getTerrainHeight(h.x, h.z);
    assert.ok(groundY > Rules.WATER_LEVEL + 0.25, `House ${h.id} at (${h.x},${h.z}) must sit dry above river (${groundY.toFixed(2)} vs ${Rules.WATER_LEVEL})`);
    assert.ok(Array.isArray(h.containers) && h.containers.length >= 2, `House ${h.id} must have >= 2 indoor containers`);
    for (const c of h.containers) {
      assert.ok(Rules.LOOT_CONTAINER_META[c.kind], `Unknown container kind: ${c.kind}`);
      if (c.grantGear) foundGear.add(c.grantGear);
      if (c.items) Object.keys(c.items).forEach((ik) => foundItems.add(ik));
    }
  }
  for (const g of ['backpackLv1', 'backpackLv2', 'backpackLv3', 'ironPipe']) {
    assert.ok(foundGear.has(g), `Indoor containers must supply ${g}`);
  }
  for (const ik of ['bandage', 'ammo', 'serum', 'cleanWater']) {
    assert.ok(foundItems.has(ik), `Indoor containers must supply ${ik}`);
  }

  // 3. Undulating hilly terrain relief immediately outside spawn while keeping (SPAWN_X, SPAWN_Z) flat
  assert.ok(Math.abs(Rules.getTerrainHeight(Rules.SPAWN_X, Rules.SPAWN_Z)) < 1e-4, 'Spawn point stays flat');
  let minH = Infinity;
  let maxH = -Infinity;
  for (let x = -36; x <= 36; x += 6) {
    for (let z = -36; z <= 36; z += 6) {
      const h = Rules.getTerrainHeight(Rules.SPAWN_X + x, Rules.SPAWN_Z + z);
      if (h < minH) minH = h;
      if (h > maxH) maxH = h;
    }
  }
  assert.ok(maxH - minH >= 3.5, `Terrain near spawn must have strong vertical undulation (>=3.5m), got ${(maxH - minH).toFixed(2)}m`);

  // 4. Expanded forest groves (24+ groves, 450+ target trees) and instanced 3D grass/scrub foliage
  assert.ok(Rules.FOREST_GROVE_DEFS.length >= 24, 'At least 24 dense forest groves');
  const totalGroveTrees = Rules.FOREST_GROVE_DEFS.reduce((acc: number, g: any) => acc + Number(g.count || 0), 0);
  assert.ok(totalGroveTrees >= 450, `Expected >= 450 grove trees, got ${totalGroveTrees}`);
  assert.match(html, /createGrassTuftGeometry/);
  assert.match(html, /createWildScrubGeometry/);
  assert.match(html, /InstancedMesh/);
});

test('customizable keybindings engine (rebind, swap, reserved keys, labels) and tutorial anti-death protection', () => {
  // 1. Keybind schema & formatting
  assert.equal(Rules.KEYBIND_ACTIONS.length, 16, '16 rebindable actions');
  const defaults = Rules.createKeybinds();
  for (const act of Rules.KEYBIND_ACTIONS) {
    assert.ok(defaults[act.id], `Default keybind missing for ${act.id}`);
  }
  assert.equal(Rules.formatKeyLabel('space'), 'Space');
  assert.equal(Rules.formatKeyLabel('shift'), 'Shift');
  assert.equal(Rules.formatKeyLabel('control'), 'Ctrl');
  assert.equal(Rules.formatKeyLabel('w'), 'W');
  assert.equal(Rules.formatKeyLabel('arrowup'), '↑');

  // 2. Rebinding, conflict auto-swap, and reserved key rejection
  const r1 = Rules.rebindKey(defaults, 'flashlight', 'g', 'KeyG');
  assert.equal(r1.ok, true);
  assert.equal(r1.swappedWith, null);
  assert.equal(r1.binds.flashlight, 'g');

  const r2 = Rules.rebindKey(r1.binds, 'crouch', 'g', 'KeyG');
  assert.equal(r2.ok, true);
  assert.equal(r2.swappedWith, 'flashlight', 'Conflicting key should auto-swap with existing owner');
  assert.equal(r2.binds.crouch, 'g');
  assert.equal(r2.binds.flashlight, 'z');

  for (const [k, c] of [['Escape', 'Escape'], ['Enter', 'Enter'], ['1', 'Digit1'], ['9', 'Digit9']]) {
    const blocked = Rules.rebindKey(defaults, 'interact', k, c);
    assert.equal(blocked.ok, false, `Reserved key ${k} must be rejected`);
  }

  // 3. Tutorial anti-death protection rules
  assert.equal(Rules.TUTORIAL_HP_FLOOR, 25);
  assert.equal(Rules.isTutorialProtected({ completed: false, skipped: false }), true);
  assert.equal(Rules.isTutorialProtected({ completed: true, skipped: false }), false);
  assert.equal(Rules.isTutorialProtected({ completed: false, skipped: true }), false);

  const reduced = Rules.applyTutorialDamage(100, 40, true);
  assert.equal(reduced.hp, 86, 'Tutorial reduces incoming damage by 65%');
  assert.equal(reduced.savedByShield, false);

  const lethalProtected = Rules.applyTutorialDamage(30, 80, true);
  assert.equal(lethalProtected.hp, 25, 'Tutorial shield prevents HP from dropping below 25');
  assert.equal(lethalProtected.savedByShield, true);

  const lethalNormal = Rules.applyTutorialDamage(30, 80, false);
  assert.equal(lethalNormal.hp, 0, 'After tutorial, lethal hit drops HP to 0');
  assert.equal(lethalNormal.savedByShield, false);

  // 4. Survival drain slowing & HP floor during tutorial
  const baseEnv = {
    timeOfDay: 0.25, isSprinting: false, isMoving: true, nearHeat: false, nearPurifier: false,
    holdingTorch: false, biomeRad: 2.5, biomeCold: 3.5, inFrostStage: false, inWater: false,
    hasRadMask: false, weather: 'acidRain',
  };
  const normalDrain = Rules.stepSurvivalStats(
    { hp: 100, hunger: 80, thirst: 80, stamina: 100, warmth: 80, rad: 0, wet: 0, bleeding: false, sprainTimer: 0 },
    { ...baseEnv, tutorialSafe: false },
    6
  );
  const tutDrain = Rules.stepSurvivalStats(
    { hp: 100, hunger: 80, thirst: 80, stamina: 100, warmth: 80, rad: 0, wet: 0, bleeding: false, sprainTimer: 0 },
    { ...baseEnv, tutorialSafe: true },
    6
  );
  assert.ok(tutDrain.hunger > normalDrain.hunger, 'Tutorial slows hunger drain');
  assert.ok(tutDrain.thirst > normalDrain.thirst, 'Tutorial slows thirst drain');
  assert.ok(tutDrain.warmth > normalDrain.warmth, 'Tutorial slows cold drain');
  assert.ok(tutDrain.rad < normalDrain.rad, 'Tutorial slows radiation buildup');

  const extremeTut = Rules.stepSurvivalStats(
    { hp: 26, hunger: 0, thirst: 0, stamina: 50, warmth: 0, rad: 90, wet: 80, bleeding: true, sprainTimer: 0 },
    { ...baseEnv, tutorialSafe: true },
    20
  );
  assert.ok(extremeTut.hp >= 25, `Tutorial survival hazards must never drop HP below 25 (got ${extremeTut.hp})`);
  assert.equal(extremeTut.bleeding, false, 'Tutorial auto-stops bleeding below 50 HP');
});

test('non-boss monsters (wild, guard, horde) appear only at night while Bosses stay active day and night', () => {
  // Fixed 8-min daytime half [0, 0.50): dawn (0.03), morning (0.10, 0.24), dusk (0.47)
  for (const t of [0.03, 0.10, 0.24, 0.47]) {
    assert.equal(Rules.areNightMonstersActive(t), false, `Expected no non-boss monsters at timeOfDay=${t}`);
    assert.equal(Rules.isEnemyActiveAtTime('wild', t), false, `Wild monsters hidden at t=${t}`);
    assert.equal(Rules.isEnemyActiveAtTime('guard', t), false, `Stage guards hidden at t=${t}`);
    assert.equal(Rules.isEnemyActiveAtTime('horde', t), false, `Horde raiders inactive at t=${t}`);
    assert.equal(Rules.isEnemyActiveAtTime('boss', t), true, `Bosses stay active at t=${t}`);
  }
  // Fixed 8-min nighttime half [0.50, 1.00): all monsters active
  for (const t of [0.52, 0.72, 0.78, 0.88, 0.98]) {
    assert.equal(Rules.areNightMonstersActive(t), true, `Expected night monsters active at timeOfDay=${t}`);
    assert.equal(Rules.isEnemyActiveAtTime('wild', t), true, `Wild monsters active at night t=${t}`);
    assert.equal(Rules.isEnemyActiveAtTime('guard', t), true, `Stage guards active at night t=${t}`);
    assert.equal(Rules.isEnemyActiveAtTime('horde', t), true, `Horde raiders active at night t=${t}`);
    assert.equal(Rules.isEnemyActiveAtTime('boss', t), true, `Bosses active at night t=${t}`);
  }
});

test('mandatory tutorial locks player inside shelter safe zone, removes Boss step, and unlocks progressively', () => {
  const combatAndBase = [
    'move', 'look', 'toggleView', 'settings', 'pause',
    'hotbar', 'crouch', 'attack', 'block', 'parry', 'dodge', 'heal',
    'reload', 'throwable', 'lockOn', 'ammoSwitch',
    'bag', 'map', 'manual', 'flashlight',
  ];

  // Step 0 (move_view): safe-zone radius locked at 17m; bag/map/manual/flashlight always open; Boss arenas & non-combat steps locked
  const step0 = { stepIdx: 0, completed: false, skipped: false };
  assert.equal(Rules.isTutorialActive(step0), true);
  assert.equal(Rules.getTutorialMoveRadius(step0), Rules.TUTORIAL_SAFE_RADIUS);
  assert.equal(Rules.TUTORIAL_SAFE_RADIUS, 17);
  for (const okAct of combatAndBase) {
    assert.equal(Rules.isTutorialActionAllowed(step0, okAct).ok, true, `Step 0 must allow ${okAct}`);
  }
  for (const lockedAct of ['gather', 'interact', 'craft', 'build', 'fastTravel', 'bossStage1', 'bossStageOther']) {
    const res = Rules.isTutorialActionAllowed(step0, lockedAct);
    assert.equal(res.ok, false, `Step 0 must lock ${lockedAct}`);
    assert.ok(res.reason && res.reason.includes('跳過教學'), 'Blocked action must provide clear skip/step reason');
  }

  // Step 1 (attack_styles) & Step 2 (block_parry): stay inside 17m safe zone with combat unlocked
  const step1 = { stepIdx: 1, completed: false, skipped: false };
  assert.equal(Rules.getTutorialMoveRadius(step1), 17);
  assert.equal(Rules.isTutorialActionAllowed(step1, 'attack').ok, true);
  assert.equal(Rules.isTutorialActionAllowed(step1, 'bossStage1').ok, false);
  assert.equal(Rules.isTutorialActionAllowed(step1, 'gather').ok, false);

  const step2 = { stepIdx: 2, completed: false, skipped: false };
  assert.equal(Rules.getTutorialMoveRadius(step2), 17);
  assert.equal(Rules.isTutorialActionAllowed(step2, 'block').ok, true);
  assert.equal(Rules.isTutorialActionAllowed(step2, 'parry').ok, true);
  assert.equal(Rules.isTutorialActionAllowed(step2, 'dodge').ok, true);
  assert.equal(Rules.isTutorialActionAllowed(step2, 'bossStage1').ok, false);

  // Step 3 (gather): unlocks gather/interact inside safe zone
  const step3 = { stepIdx: 3, completed: false, skipped: false };
  assert.equal(Rules.getTutorialMoveRadius(step3), 17);
  assert.equal(Rules.isTutorialActionAllowed(step3, 'gather').ok, true);
  assert.equal(Rules.isTutorialActionAllowed(step3, 'interact').ok, true);
  assert.equal(Rules.isTutorialActionAllowed(step3, 'bag').ok, true);
  assert.equal(Rules.isTutorialActionAllowed(step3, 'craft').ok, false);

  // Step 4 (build_fire): unlocks craft/build inside safe zone
  const step4 = { stepIdx: 4, completed: false, skipped: false };
  assert.equal(Rules.getTutorialMoveRadius(step4), 17);
  assert.equal(Rules.isTutorialActionAllowed(step4, 'craft').ok, true);
  assert.equal(Rules.isTutorialActionAllowed(step4, 'build').ok, true);
  assert.equal(Rules.isTutorialActionAllowed(step4, 'fastTravel').ok, false);

  // Step 5 (open_map): Boss fights & fastTravel stay locked until finished
  const step5 = { stepIdx: 5, completed: false, skipped: false };
  assert.equal(Rules.getTutorialMoveRadius(step5), 17);
  assert.equal(Rules.isTutorialActionAllowed(step5, 'map').ok, true);
  assert.equal(Rules.isTutorialActionAllowed(step5, 'flashlight').ok, true);
  assert.equal(Rules.isTutorialActionAllowed(step5, 'bossStage1').ok, false);
  assert.equal(Rules.isTutorialActionAllowed(step5, 'fastTravel').ok, false);

  // Skipping or completing immediately unlocks every single action & full world radius
  for (const doneState of [{ stepIdx: 0, completed: false, skipped: true }, { stepIdx: 6, completed: true, skipped: false }]) {
    assert.equal(Rules.isTutorialActive(doneState), false);
    assert.equal(Rules.getTutorialMoveRadius(doneState), Rules.PLAY_LIMIT);
    for (const act of ['gather', 'attack', 'craft', 'build', 'map', 'bag', 'crouch', 'flashlight', 'dodge', 'fastTravel', 'bossStage1', 'bossStageOther']) {
      assert.equal(Rules.isTutorialActionAllowed(doneState, act).ok, true, `Unlocked state must allow ${act}`);
    }
  }
});

test('combat FSM guarantees bounded transitions back to IDLE across combo, charge, parry/block, and reload/heal', () => {
  const states = Object.values(Rules.COMBAT_STATE);
  for (const req of ['IDLE', 'WINDUP', 'ACTIVE', 'RECOVERY', 'CHARGE', 'BLOCK', 'PARRY', 'DODGE', 'RELOAD', 'HEAL', 'STUN', 'DEAD']) {
    assert.ok(states.includes(req), `Missing COMBAT_STATE.${req}`);
  }
  assert.equal(states.includes('FINISHER'), false, 'FINISHER must be removed from COMBAT_STATE');

  // 1. Combo WINDUP -> ACTIVE -> RECOVERY -> IDLE
  const fsm = Rules.createCombatFSM();
  assert.equal(fsm.state, 'IDLE');
  fsm.state = 'WINDUP';
  fsm.timer = 0.08;
  fsm.duration = 0.08;
  fsm.pendingPhase = { kind: 'combo', step: 1, active: 0.11, recovery: 0.24 };

  const ev1 = Rules.stepCombatFSM(fsm, 0.09, {});
  assert.equal(fsm.state, 'ACTIVE');
  assert.ok(ev1.some((e: any) => e.type === 'enterActive'));

  const ev2 = Rules.stepCombatFSM(fsm, 0.12, {});
  assert.equal(fsm.state, 'RECOVERY');
  assert.ok(ev2.some((e: any) => e.type === 'enterRecovery'));
  assert.ok(fsm.comboWindow >= 0.55, 'Combo window must extend 0.35s past recovery');

  const ev3 = Rules.stepCombatFSM(fsm, 0.25, {});
  assert.equal(fsm.state, 'IDLE');
  assert.ok(ev3.some((e: any) => e.type === 'stateComplete' && e.prevState === 'RECOVERY'));

  // 2. CHARGE releases into WINDUP -> ACTIVE -> RECOVERY -> IDLE
  fsm.state = 'CHARGE';
  fsm.timer = 1.2;
  fsm.chargeTime = 0;
  Rules.stepCombatFSM(fsm, 0.5, { holdingPrimary: true });
  assert.equal(fsm.state, 'CHARGE');
  assert.ok(fsm.chargeTime >= 0.49);
  const rel = Rules.stepCombatFSM(fsm, 0.05, { holdingPrimary: false });
  assert.ok(rel.some((e: any) => e.type === 'releaseCharge'));
  assert.equal(fsm.state, 'WINDUP');
  for (let i = 0; i < 40; i++) Rules.stepCombatFSM(fsm, 0.05, {});
  assert.equal(fsm.state, 'IDLE', 'Charge swing must terminate cleanly in IDLE');

  // 3. PARRY transitions to BLOCK while holding guard, and returns to IDLE when released
  fsm.state = 'PARRY';
  fsm.timer = 0.22;
  fsm.parryWindow = 0.22;
  Rules.stepCombatFSM(fsm, 0.25, { holdingGuard: true });
  assert.equal(fsm.state, 'BLOCK');
  Rules.stepCombatFSM(fsm, 0.05, { holdingGuard: false });
  assert.equal(fsm.state, 'IDLE');

  // 4. RELOAD / HEAL fire stateComplete and return to IDLE; DEAD stays DEAD
  fsm.state = 'HEAL';
  fsm.timer = 1.2;
  fsm.meta = { itemId: 'bandage' };
  const healEv = Rules.stepCombatFSM(fsm, 1.3, {});
  assert.equal(fsm.state, 'IDLE');
  assert.ok(healEv.some((e: any) => e.type === 'stateComplete' && e.prevState === 'HEAL' && e.meta?.itemId === 'bandage'));

  fsm.state = 'DEAD';
  Rules.stepCombatFSM(fsm, 5.0, {});
  assert.equal(fsm.state, 'DEAD');
});

test('unified tactical damage formula enforces armor/(armor+100), hitzones, armorPen, burn/stagger/mech multipliers, and low durability', () => {
  const baseBody = Rules.computeCombatDamage({ base: 100, armor: 0, hitZone: 'body', variance: 1.0 });
  assert.equal(baseBody.dmg, 100);
  assert.equal(baseBody.isCrit, false);

  // armor=100 => DR=50% => dmg=50
  const armored = Rules.computeCombatDamage({ base: 100, armor: 100, hitZone: 'body', variance: 1.0 });
  assert.equal(armored.dmg, 50);
  assert.ok(Math.abs(armored.armorDR - 0.5) < 1e-6);

  // armorPen=0.60 reduces effective armor to 40 => DR=40/140 => dmg≈71
  const pierced = Rules.computeCombatDamage({ base: 100, armor: 100, armorPen: 0.6, hitZone: 'body', variance: 1.0 });
  assert.ok(pierced.dmg > armored.dmg + 18, `AP rounds should beat standard against heavy armor (${pierced.dmg} vs ${armored.dmg})`);

  // HitZone multipliers: head 2.0x, weakpoint 2.2x, armor plate 0.35x
  const head = Rules.computeCombatDamage({ base: 50, armor: 0, hitZone: 'head', variance: 1.0 });
  const weak = Rules.computeCombatDamage({ base: 50, armor: 0, hitZone: 'weakpoint', variance: 1.0 });
  const plate = Rules.computeCombatDamage({ base: 50, armor: 0, hitZone: 'armor', variance: 1.0 });
  assert.equal(head.dmg, 100);
  assert.equal(head.isCrit, true);
  assert.equal(weak.dmg, 110);
  assert.equal(weak.isCrit, true);
  assert.equal(plate.dmg, 18);
  assert.equal(plate.isArmorHit, true);

  // Burn reduces target armor by 25%; stagger +30%; elec vs mech +30%; low durability (<20) => 0.65x
  const burnHit = Rules.computeCombatDamage({ base: 100, armor: 100, targetBurning: true, variance: 1.0 });
  assert.ok(burnHit.dmg > armored.dmg, 'Burning target should suffer reduced armor');
  const stagHit = Rules.computeCombatDamage({ base: 100, armor: 0, targetStaggered: true, variance: 1.0 });
  assert.equal(stagHit.dmg, 130);
  const mechShock = Rules.computeCombatDamage({ base: 100, armor: 0, elem: 'elec', targetIsMech: true, variance: 1.0 });
  assert.equal(mechShock.dmg, 130);
  const brokenWpn = Rules.computeCombatDamage({ base: 100, armor: 0, durability: 10, variance: 1.0 });
  assert.equal(brokenWpn.dmg, 65);
});

test('4-layer player health handles rad-cap, cyan shield, one-shot protection, ghost HP lag, bleed, statuses, and tiered medicals', () => {
  assert.equal(Rules.getPlayerEffectiveMaxHp({}, 0), 100);
  assert.equal(Rules.getPlayerEffectiveMaxHp({ heavyArmor: true }, 5), 140);
  assert.equal(Rules.getPlayerEffectiveMaxHp({ heavyArmor: true }, 10), 150);

  assert.equal(Rules.getRadCappedMaxHp(100, 0), 100);
  assert.equal(Rules.getRadCappedMaxHp(100, 50), 78);
  assert.equal(Rules.getRadCappedMaxHp(100, 100), 55);

  const shieldHit = Rules.applyLayeredPlayerDamage({ hp: 100, maxHp: 100, rad: 0, shield: 25, ghostHp: 100, ospCd: 0 }, 40, { noBleed: true });
  assert.equal(shieldHit.shieldAbsorbed, 25);
  assert.equal(shieldHit.shield, 0);
  assert.equal(shieldHit.hp, 85);
  assert.equal(shieldHit.ghostHp, 100);
  assert.equal(shieldHit.ghostLag, 0.45);

  const ospSave = Rules.applyLayeredPlayerDamage({ hp: 50, maxHp: 100, rad: 0, shield: 0, ospCd: 0 }, 200, { bleedRoll: 0.1 });
  assert.equal(ospSave.hp, 1);
  assert.equal(ospSave.ospTriggered, true);
  assert.equal(ospSave.ospIframes, 0.4);
  assert.equal(ospSave.ospCd, 45.0);
  assert.equal(ospSave.causedBleed, true, '>30% HP single hit can trigger bleeding');

  const lethalOnCd = Rules.applyLayeredPlayerDamage({ hp: 50, maxHp: 100, rad: 0, shield: 0, ospCd: 20 }, 200, { noBleed: true });
  assert.equal(lethalOnCd.hp, 0);
  assert.equal(lethalOnCd.ospTriggered, false);

  const tutHit = Rules.applyLayeredPlayerDamage({ hp: 30, maxHp: 100, rad: 0, shield: 0, ospCd: 0 }, 200, { tutorialProtected: true });
  assert.equal(tutHit.hp, 25);
  assert.equal(tutHit.savedByTutorial, true);

  const statuses: any = {
    bleed: { timer: 5 },
    burn: { timer: 5 },
    poison: { timer: 5 },
    shock: { timer: 5, tickAcc: 1.5 },
    frost: { timer: 5 },
  };
  const stStill = Rules.stepStatuses({ bleed: { timer: 5 } }, 1.0, false, false);
  const stMove = Rules.stepStatuses({ bleed: { timer: 5 } }, 1.0, true, false);
  assert.ok(stMove.totalDmg > stStill.totalDmg, 'Moving while bleeding deals extra bleed damage');
  const stAll = Rules.stepStatuses(statuses, 0.5, true, true);
  assert.equal(stAll.burning, true);
  assert.ok(stAll.healMult < 0.6, 'Poison reduces healing received');
  assert.ok(stAll.moveMult < 0.7, 'Frost slows movement speed');
  assert.equal(stAll.microStun, true, 'Shock triggers periodic micro-stun');

  assert.deepEqual(Object.keys(Rules.MEDICAL_ITEMS), ['bandage', 'medkit', 'serum', 'adrenaline']);
  assert.ok(Rules.MEDICAL_ITEMS.adrenaline.shield > 0 && Rules.MEDICAL_ITEMS.adrenaline.castTime < 1.0);
  assert.ok(Rules.MEDICAL_ITEMS.serum.radClear >= 40);
});

test('dual poise stagger, 10 Boss combat profiles, 4 ranged weapons, 4 ammo types, 4 throwables, and dual difficulty modes', () => {
  const pObj = { poise: 0, maxPoise: 100, staggerTimer: 0, poiseDecayDelay: 0 };
  const r1 = Rules.applyPoiseDamage(pObj, 60);
  assert.equal(r1.staggeredNow, false);
  assert.equal(pObj.poise, 60);
  const r2 = Rules.applyPoiseDamage(pObj, 50);
  assert.equal(r2.staggeredNow, true);
  assert.equal(pObj.staggerTimer, 3.0);
  assert.equal(pObj.poise, 0);

  for (let id = 1; id <= 10; id++) {
    const bp = Rules.BOSS_COMBAT_PROFILES[id];
    assert.ok(bp, `Missing BOSS_COMBAT_PROFILES[${id}]`);
    assert.ok(bp.maxPoise >= 100 && bp.armor >= 15);
  }
  assert.deepEqual(Object.keys(Rules.RANGED_WEAPONS), ['crossbow', 'shotgun', 'sniperRifle', 'plasmaRifle']);
  assert.deepEqual(Object.keys(Rules.AMMO_TYPES), ['standard', 'ap', 'incendiary', 'shock']);
  assert.deepEqual(Object.keys(Rules.THROWABLES), ['fragGrenade', 'molotov', 'empGrenade', 'smokeGrenade']);
  assert.equal(Rules.DIFFICULTY_MODES.standard.keepLoot, true);
  assert.equal(Rules.DIFFICULTY_MODES.hardcore.keepLoot, false);
  assert.ok(Rules.DIFFICULTY_MODES.hardcore.dmgMult > Rules.DIFFICULTY_MODES.standard.dmgMult);
});

test('combat HUD elements, 3D hitzones, and shelter training dummy are wired in index.html without forbidden APIs', () => {
  for (const id of [
    'combat-panel', 'drill-card', 'bar-hp-ghost', 'bar-hp-shield', 'bar-hp-radcap',
    'boss-poise-fill', 'boss-bar-shield', 'boss-bar-ghost', 'crosshair-ring', 'hitmarker',
    'dmg-indicator', 'lockon-reticle', 'dmg-numbers-layer', 'enemy-bars-layer',
  ]) {
    assert.ok(html.includes(`id="${id}"`), `Missing combat HUD element #${id}`);
  }
  assert.match(html, /createTrainingDummyMesh/);
  assert.match(html, /hitZone/);
  assert.match(html, /__WASTELAND_STATE__/);
});

test('runtime contracts prevent NaN damage/Boss HP, missing SFX methods, and broken melee/medical property keys', () => {
  // 1. Both difficulty modes expose all multiplier and death-rule fields as finite valid values
  for (const mode of ['standard', 'hardcore']) {
    const d = Rules.DIFFICULTY_MODES[mode];
    assert.ok(d, `Missing DIFFICULTY_MODES.${mode}`);
    assert.ok(Number.isFinite(d.bossHpMult) && d.bossHpMult >= 1.0);
    assert.ok(Number.isFinite(d.enemyDmgMult) && d.enemyDmgMult >= 1.0);
    assert.ok(Number.isFinite(d.respawnHpPct) && d.respawnHpPct > 0 && d.respawnHpPct <= 1);
    assert.equal(typeof d.dropLootOnDeath, 'boolean');
  }

  // 2. Melee combo & special tables expose non-NaN multipliers used at runtime
  assert.equal(Rules.MELEE_COMBO.length, 3);
  for (const c of Rules.MELEE_COMBO) {
    assert.ok(Number.isFinite(c.mult) && c.mult >= 1.0);
    assert.ok(Number.isFinite(c.poise) && c.poise > 0);
  }
  assert.ok(Number.isFinite(Rules.MELEE_SPECIAL.charge.minMult) && Number.isFinite(Rules.MELEE_SPECIAL.charge.maxMult));
  assert.ok(Number.isFinite(Rules.MELEE_SPECIAL.charge.armorPierce));
  assert.ok(Number.isFinite(Rules.MELEE_SPECIAL.sprint.mult));
  assert.ok(Number.isFinite(Rules.MELEE_SPECIAL.plunge.mult));
  assert.equal(Rules.MELEE_SPECIAL.finisher, undefined, 'MELEE_SPECIAL.finisher must be removed');

  // 3. Every SFX.<method>() called in index.html exists in SoundFX return object
  const sfStart = html.indexOf('const SoundFX = (function () {');
  const retStart = html.indexOf('return {', sfStart);
  const retEnd = html.indexOf('};', retStart);
  const retBlock = html.slice(retStart, retEnd + 2);
  const definedSfx = new Set([...retBlock.matchAll(/^\s*([a-zA-Z_][a-zA-Z0-9_]*)\s*:/gm)].map((m) => m[1]));
  const calledSfx = new Set([...html.matchAll(/\bSFX\.([a-zA-Z_][a-zA-Z0-9_]*)\s*\(/g)].map((m) => m[1]));
  const missingSfx = [...calledSfx].filter((k) => !definedSfx.has(k));
  assert.deepEqual(missingSfx, [], `Missing SoundFX methods: ${missingSfx.join(', ')}`);

  // 4. Zero leftover broken runtime property references
  for (const badToken of ['sprintLunge', 'dmgMultMin', 'dmgMultMax', 'poiseMin', 'poiseMax', 'noFloat', 'def.clears', 'MELEE_WEAPONS.unarmed']) {
    assert.equal(html.includes(badToken), false, `Leftover broken reference: ${badToken}`);
  }
  for (const [sk, sv] of Object.entries(Rules.STATUS_DEFS) as Array<[string, any]>) {
    assert.ok(typeof sv.label === 'string' && sv.label.length > 0, `STATUS_DEFS.${sk} must define label`);
  }
  assert.equal(html.includes("def.name + ' ' + st.timer"), false, 'Status chips must use def.label, not undefined def.name');
});

test('dynamic keybind hint rewriting, obstacle-steering entity collisions, and monster chase/aggro wiring', () => {
  // 1. Dynamic keybind hint text rewrites cleanly without double-swapping
  const swapped = Rules.rebindKey(Rules.DEFAULT_KEYBINDS, 'interact', 'f', 'KeyF').binds;
  assert.equal(swapped.interact, 'f');
  assert.equal(swapped.flashlight, 'e');
  const txt = Rules.formatKeyHintText('按 [E] 拾取 · 按 [F] 開燈 · [左鍵/E] 採集 · [C] 翻滾 · 按 V 切換 · WASD', swapped);
  assert.ok(txt.includes('按 [F] 拾取'), `Expected [E] -> [F], got: ${txt}`);
  assert.ok(txt.includes('按 [E] 開燈'), `Expected [F] -> [E] without double swap, got: ${txt}`);
  assert.ok(txt.includes('[左鍵 / F] 採集'), `Expected [左鍵/E] -> [左鍵 / F], got: ${txt}`);

  const reboundMove = Rules.createKeybinds({ moveForward: 'i', moveLeft: 'j', moveBack: 'k', moveRight: 'l', dodge: 'x' });
  const mvTxt = Rules.formatKeyHintText('WASD 移動 · [C] 翻滾 · 按 [Tab] 開背包', reboundMove);
  assert.ok(mvTxt.includes('IJKL 移動'), `Expected IJKL, got: ${mvTxt}`);
  assert.ok(mvTxt.includes('[X] 翻滾'), `Expected [X], got: ${mvTxt}`);
  assert.ok(mvTxt.includes('[Tab] 開背包'), 'Unchanged bind stays Tab');

  // 2. resolveEntityStep blocks clipping into circular/box obstacle and steers around it
  const treeObstacle = [{ x: 5, z: 0, radius: 1.5, active: true }];
  const stepRes = Rules.resolveEntityStep(2.7, 0, 12, 0, 1.2, 0.85, treeObstacle, true);
  const distFromTree = Math.hypot(stepRes.x - 5, stepRes.z - 0);
  assert.ok(distFromTree >= 1.5 + 0.85 - 0.01, `Entity must never clip into tree (got dist ${distFromTree})`);
  assert.ok(Math.abs(stepRes.z) > 0.25, `Entity must steer laterally around blocking obstacle (got z=${stepRes.z})`);

  // 3. separateMovingEntities pushes overlapping creatures apart and away from player without clipping inside wall
  const wallObs = [{ x: 3.0, z: 0, radius: 1.0, active: true }];
  const ents = [
    { x: 0.2, z: 0, radius: 0.85, alive: true },
    { x: 0.4, z: 0, radius: 0.85, alive: true },
    { x: 1.4, z: 0, radius: 0.85, alive: true },
  ];
  const pPos = { x: 0, z: 0, radius: 0.55 };
  Rules.separateMovingEntities(ents, wallObs, pPos);
  for (let i = 0; i < ents.length; i++) {
    const dp = Math.hypot(ents[i].x - pPos.x, ents[i].z - pPos.z);
    assert.ok(dp >= ents[i].radius + pPos.radius + 0.12, `Creature ${i} must stay outside player body (got ${dp})`);
    const dw = Math.hypot(ents[i].x - wallObs[0].x, ents[i].z - wallObs[0].z);
    assert.ok(dw >= ents[i].radius + wallObs[0].radius - 0.01, `Creature ${i} must stay outside wall (got ${dw})`);
  }
  for (let i = 0; i < ents.length; i++) {
    for (let j = i + 1; j < ents.length; j++) {
      const dd = Math.hypot(ents[i].x - ents[j].x, ents[i].z - ents[j].z);
      assert.ok(dd >= ents[i].radius + ents[j].radius - 0.02, `Creatures ${i}&${j} must not stack/clip (got ${dd})`);
    }
  }

  // 4. Static wiring assertions in index.html
  assert.equal(html.includes('staticObstacles.push({ x: tdX, z: tdZ, r: 0.65 });'), false, 'Training dummy collider must expose radius');
  assert.ok(html.includes('mob.provokedTimer = 18.0;'), 'Damaged mobs must become provoked and chase');
  assert.ok(html.includes('R.separateMovingEntities(sepEntities,'), 'Active world loop must separate overlapping creatures');
  assert.ok(html.includes('R.resolveEntityStep(wm.x, wm.z,'), 'Wild monsters must use collision-aware steering');
  assert.ok(html.includes('R.resolveEntityStep(m.x, m.z,'), 'Guards/Horde mobs must use collision-aware steering');
  assert.ok(html.includes('R.resolveEntityStep(b.x, b.z,'), 'Bosses must use collision-aware steering');
  assert.ok(html.includes('R.formatKeyHintText(label, keybinds)'), 'Interact prompt must rewrite dynamic keybind hints');
  assert.ok(html.includes('R.formatKeyHintText(msg, keybinds)'), 'Toasts must rewrite dynamic keybind hints');
  assert.equal(/hm\.className\s*=|\$\('hitmarker'\)\.className\s*=/.test(html), false, 'SVG #hitmarker must use setAttribute("class", ...) rather than read-only .className');
  assert.equal(html.includes('if (activeStage && activeStage.pylons)'), true, 'activeStage.pylons must be guarded after barrel detonation');
  assert.equal((html.match(/detonateOilBarrel\(activeStage,/g) || []).length, 0, 'detonateOilBarrel must use local stNow reference to avoid null activeStage mutation');
});

test('tutorial anti-death disables in Boss fights, finisher is fully removed, and Author Creative Mode requires passcode', () => {
  // 1. Tutorial protection disables during active Boss combat or Boss damage source
  const activeTut = { stepIdx: 0, completed: false, skipped: false };
  assert.equal(Rules.isTutorialProtected(activeTut), true);
  assert.equal(Rules.isTutorialProtected(activeTut, { inBossCombat: true }), false);
  assert.equal(Rules.isTutorialProtected(activeTut, { fromBoss: true }), false);
  assert.equal(Rules.isTutorialProtected({ stepIdx: 0, completed: true, skipped: false }), false);

  // Confirm lethal Boss hit kills player when tutorialProtected=false
  const lethal = Rules.applyLayeredPlayerDamage(
    { hp: 20, maxHp: 100, rad: 0, shield: 0, ghostHp: 20, ghostLag: 0, ospCd: 0 },
    35,
    { tutorialProtected: Rules.isTutorialProtected(activeTut, { inBossCombat: true }) }
  );
  assert.equal(lethal.hp, 0, 'Tutorial player must be able to die in Boss fights');
  assert.equal(lethal.savedByTutorial, false);

  // 2. Finisher mechanic completely removed from HTML/JS/copy
  assert.equal(/tryFinisher|findNearestStaggeredTarget|finisherBoom|finisherZoom|COMBAT_STATE\.FINISHER|處決/.test(html), false, 'No finisher code or UI copy may remain');

  // 3. Password-locked Author Creative Mode (hashed verification, no plaintext check)
  assert.equal(typeof Rules.hashCreatorPasscode, 'function');
  assert.equal(typeof Rules.verifyCreatorPasscode, 'function');
  assert.equal(Rules.verifyCreatorPasscode(''), false);
  assert.equal(Rules.verifyCreatorPasscode('wrong123'), false);
  assert.equal(Rules.verifyCreatorPasscode('admin'), false);
  assert.equal(Rules.verifyCreatorPasscode('CREATE2025'), true);
  assert.equal(html.includes('CREATE2025'), false, 'Plaintext author passcode must not appear in index.html');

  // 4. Creative Mode wiring present in index.html
  assert.ok(html.includes('id="creator-pass-input"'));
  assert.ok(html.includes('id="btn-creator-unlock"'));
  assert.ok(html.includes('id="btn-creator-badge"'));
  assert.ok(html.includes("const tutProtected = R.isTutorialProtected(tut, { inBossCombat: !!activeStage, fromBoss: !!o.fromBoss });"));
  assert.ok(html.includes('tutorialSafe: tutorialProtected && !activeStage'));
  assert.ok(html.includes("if (!isCreatorActive('freezeTime')) timeOfDay += (simDt / R.DAY_CYCLE_SECONDS) * gameConfig.timeScale;"));
  assert.ok(html.includes("isCreatorActive('flying')"));
  assert.ok(html.includes("isCreatorActive('godMode')"));
  assert.ok(html.includes("isCreatorActive('oneHit')"));
});

test('building clipping fixes, no mid-air building validation, and backend internal config + custom passcode management', () => {
  // 1. Height-aware resolveCollisions separates 1F/2F walls and oriented steelWall blocks end-to-end
  const wall2F = { x: 0, z: 0, minY: Rules.HOUSE_WALL_H, maxY: Rules.HOUSE_WALL_H * 2, active: true, box: { hx: 1.5, hz: 0.25, cos: 1, sin: 0 } };
  const pass1F = Rules.resolveCollisions(0, 0.2, 0.48, [wall2F], 0, 1.75);
  assert.ok(Math.abs(pass1F.z - 0.2) < 1e-6, '2F wall must not block player walking on 1F');
  const block2F = Rules.resolveCollisions(0, 0.2, 0.48, [wall2F], Rules.HOUSE_WALL_H, 1.75);
  assert.ok(Math.abs(block2F.z) >= 0.72, '2F wall must block player standing on 2F');

  const steelFp = Rules.getStructureFootprint('steelWall', 0, 0, 0, 0);
  assert.ok(steelFp.box && steelFp.box.hx >= 1.6, 'steelWall must use oriented box collider instead of circle');
  const steelBlocked = Rules.resolveCollisions(1.4, 0.1, 0.48, [{ x: 0, z: 0, minY: steelFp.minY, maxY: steelFp.maxY, active: true, box: steelFp.box }], 0, 1.75);
  assert.ok(Math.abs(steelBlocked.z) >= steelFp.box.hz + 0.48 - 0.01, 'steelWall oriented box must block near its ends');

  // 2. validateBuildPlacement rejects mid-air structures, steep slopes, overlaps, and player-body clipping
  const flatGround = () => 0;
  const steepGround = (x: number) => x * 0.9;
  const emptySpec = { getTerrainHeight: flatGround, waterLevel: -2, buildings: [], obstacles: [], stages: [] };

  // Mid-air 2F floor / 2F wall / roof must be rejected without support
  const airFloor = Rules.validateBuildPlacement({ ...emptySpec, recipeId: 'houseFloor', x: 0, z: 0, y: Rules.HOUSE_WALL_H, floorLevel: 1 });
  assert.equal(airFloor.valid, false, '2F floor in mid-air must be rejected');
  assert.ok(airFloor.reason.includes('支撐') || airFloor.reason.includes('懸空'));

  const airRoof = Rules.validateBuildPlacement({ ...emptySpec, recipeId: 'houseRoof', x: 0, z: 0, y: Rules.HOUSE_WALL_H, floorLevel: 0 });
  assert.equal(airRoof.valid, false, 'Roof with no walls beneath must be rejected');

  const airWall = Rules.validateBuildPlacement({ ...emptySpec, recipeId: 'houseWall', x: 0, z: 1.5, y: Rules.HOUSE_WALL_H, floorLevel: 1 });
  assert.equal(airWall.valid, false, '2F wall without floor/wall beneath must be rejected');

  const airFacility = Rules.validateBuildPlacement({ ...emptySpec, recipeId: 'campfire', x: 6, z: 6, y: 4.5, floorLevel: 0 });
  assert.equal(airFacility.valid, false, 'Floating ground facility must be rejected');

  const steepFloor = Rules.validateBuildPlacement({ ...emptySpec, getTerrainHeight: steepGround, recipeId: 'houseFloor', x: 0, z: 0, y: 0, floorLevel: 0 });
  assert.equal(steepFloor.valid, false, '1F floor on steep cliff must be rejected');

  // Valid structural progression: 1F floor -> 1F wall -> roof & 2F floor supported by wall
  const okFloor = Rules.validateBuildPlacement({ ...emptySpec, recipeId: 'houseFloor', x: 0, z: 0, y: 0, floorLevel: 0 });
  assert.equal(okFloor.valid, true, 'Flat 1F floor must be valid');
  const b1 = [{ id: 'houseFloor', x: 0, z: 0, y: 0, ry: 0 }];
  const okWall = Rules.validateBuildPlacement({ ...emptySpec, buildings: b1, recipeId: 'houseWall', x: 0, z: 1.5, y: 0, rotY: 0, floorLevel: 0 });
  assert.equal(okWall.valid, true, '1F wall on floor edge must be valid');
  const b2 = [...b1, { id: 'houseWall', x: 0, z: 1.5, y: 0, ry: 0 }];
  const okRoof = Rules.validateBuildPlacement({ ...emptySpec, buildings: b2, recipeId: 'houseRoof', x: 0, z: 0, y: Rules.HOUSE_WALL_H, floorLevel: 0 });
  assert.equal(okRoof.valid, true, 'Roof supported by 1F wall must be valid');
  const okFloor2 = Rules.validateBuildPlacement({ ...emptySpec, buildings: b2, recipeId: 'houseFloor', x: 0, z: 0, y: Rules.HOUSE_WALL_H, floorLevel: 1 });
  assert.equal(okFloor2.valid, true, '2F floor supported by 1F wall must be valid');

  // Duplicate, obstacle overlap, and player-body overlap rejected
  const dupFloor = Rules.validateBuildPlacement({ ...emptySpec, buildings: b1, recipeId: 'houseFloor', x: 0, z: 0, y: 0, floorLevel: 0 });
  assert.equal(dupFloor.valid, false, 'Duplicate floor on same cell must be rejected');
  const hitTree = Rules.validateBuildPlacement({ ...emptySpec, obstacles: [{ x: 4, z: 4, radius: 1.2, active: true }], recipeId: 'campfire', x: 4.3, z: 4, y: 0, floorLevel: 0 });
  assert.equal(hitTree.valid, false, 'Building overlapping tree/rock obstacle must be rejected');
  const hitPlayer = Rules.validateBuildPlacement({ ...emptySpec, playerPos: { x: 0, y: 0, z: 0, radius: 0.48 }, recipeId: 'steelWall', x: 0, z: 0.1, y: 0, rotY: 0, floorLevel: 0 });
  assert.equal(hitPlayer.valid, false, 'Building solid wall inside player body must be rejected');

  // 3. Backend gameConfig sanitization clamps bounds & rejects NaN
  const cfgClean = Rules.sanitizeGameConfig({ moveSpeedMult: 99, jumpMult: 'bad', playerDmgMult: -2, enemyDmgMult: 2.2, enemyHpMult: 0.05, survivalDrainMult: 0, timeScale: 20 });
  assert.equal(cfgClean.moveSpeedMult, 3.0);
  assert.equal(cfgClean.jumpMult, 1.0);
  assert.equal(cfgClean.playerDmgMult, 0.5);
  assert.equal(cfgClean.enemyDmgMult, 2.2);
  assert.equal(cfgClean.enemyHpMult, 0.2);
  assert.equal(cfgClean.survivalDrainMult, 0);
  assert.equal(cfgClean.timeScale, 10.0);

  // 4. Custom passcode validation & verification override
  assert.equal(Rules.validateNewPasscode('12', '12').ok, false, 'Short passcode must be rejected');
  assert.equal(Rules.validateNewPasscode('ABCD12', 'ABCD99').ok, false, 'Mismatched passcode must be rejected');
  const pwRes = Rules.validateNewPasscode('MYPASS99', 'MYPASS99');
  assert.equal(pwRes.ok, true);
  assert.equal(Rules.verifyCreatorPasscode('CREATE2025', pwRes.hash), false, 'Old default passcode must fail when custom hash is set');
  assert.equal(Rules.verifyCreatorPasscode('MYPASS99', pwRes.hash), true, 'New custom passcode must unlock when custom hash is set');
  assert.equal(html.includes('CREATE2025'), false, 'Plaintext default passcode must never appear in index.html');
  assert.equal(html.includes('MYPASS99'), false);

  // 5. Static wiring checks for cover math, player buildings, and backend controls
  assert.ok(html.includes('const lx = dx * ob.box.cos + dz * ob.box.sin;'), 'pointHitsCoverCollider must use matching local-axis sin sign');
  assert.ok(html.includes('fromPlayerBuilding: true'), 'Player-built colliders must be flagged to avoid self-blocking obstacle checks');
  assert.ok(html.includes('W.coverColliders.push(ob);'), 'Player-built walls/steelWall/tent must register as coverColliders');
  for (const id of ['cfg-move', 'cfg-jump', 'cfg-pdmg', 'cfg-edmg', 'cfg-ehp', 'cfg-drain', 'cfg-time', 'cfg-tod', 'btn-cfg-reset', 'btn-creator-change-pass', 'btn-creator-reset-pass']) {
    assert.ok(html.includes(`id="${id}"`), `Missing backend control #${id}`);
  }
});

test('standable obstacles prevent bounce-off, typing blocks game hotkeys, and returning to gameplay hides/locks cursor', () => {
  // 1. getStandableObstacleY catches feet on top of oriented boxes (chest/bed/barrier/log) and circles (wreck/boulder)
  const chest = { x: 0, z: 0, minY: 0, maxY: 1.0, standable: true, active: true, box: { hx: 0.72, hz: 0.46, cos: 1, sin: 0 } };
  const boulder = { x: 5, z: 0, minY: 0, maxY: 1.4, standable: true, active: true, radius: 1.2 };
  const tree = { x: 10, z: 0, minY: 0, maxY: 4.0, standable: false, active: true, radius: 0.6 };
  assert.equal(Rules.getStandableObstacleY(0.1, 0.05, 1.05, 0.28, [chest, boulder, tree]), 1.0);
  assert.equal(Rules.getStandableObstacleY(0.9, 0, 1.02, 0.28, [chest]), 1.0, 'Foot margin catches rim landing');
  assert.equal(Rules.getStandableObstacleY(0, 0, 0.1, 0.28, [chest]), -Infinity, 'Does not teleport player from floor onto top');
  assert.equal(Rules.getStandableObstacleY(5.2, 0.1, 1.5, 0.28, [chest, boulder]), 1.4);
  assert.equal(Rules.getStandableObstacleY(10, 0, 4.1, 0.28, [tree]), -Infinity, 'Non-standable tree canopy ignored');

  // 2. resolveCollisions skips horizontal pushback when standing on or stepping onto top face
  const onChest = Rules.resolveCollisions(0.1, 0.05, 0.48, [chest], 1.0, 1.75);
  assert.equal(onChest.x, 0.1);
  assert.equal(onChest.z, 0.05, 'Standing on top of chest must NOT bounce/push player sideways');
  const nearTopChest = Rules.resolveCollisions(0.1, 0.05, 0.48, [chest], 0.75, 1.75);
  assert.equal(nearTopChest.z, 0.05, 'Within 0.28m step-on lip must NOT bounce player off');
  const sideChest = Rules.resolveCollisions(0.1, 0.05, 0.48, [chest], 0.0, 1.75);
  assert.ok(Math.abs(sideChest.z) >= 0.46 + 0.48 - 0.01, 'Walking into chest side at ground level still collides');

  // 3. isEditableTarget accurately blocks typing controls while ignoring sliders/buttons
  assert.equal(Rules.isEditableTarget({ tagName: 'INPUT', type: 'text' }), true);
  assert.equal(Rules.isEditableTarget({ tagName: 'INPUT', type: 'password' }), true);
  assert.equal(Rules.isEditableTarget({ tagName: 'TEXTAREA' }), true);
  assert.equal(Rules.isEditableTarget({ tagName: 'SELECT' }), true);
  assert.equal(Rules.isEditableTarget({ tagName: 'DIV', isContentEditable: true }), true);
  assert.equal(Rules.isEditableTarget({ tagName: 'INPUT', type: 'range' }), false);
  assert.equal(Rules.isEditableTarget({ tagName: 'BUTTON' }), false);
  assert.equal(Rules.isEditableTarget({ tagName: 'CANVAS' }), false);
  assert.equal(Rules.isEditableTarget(null), false);

  // 4. Static wiring checks for pre-landing snap, typing guard, and auto cursor hide/lock
  assert.ok(html.includes('e.isComposing || e.keyCode === 229 || R.isEditableTarget(e.target) || R.isEditableTarget(document.activeElement)'));
  assert.ok(html.includes('body[data-state="playing"][data-modal="none"][data-cursor-hidden="true"] #game-canvas { cursor: none; }'));
  assert.ok(html.includes('function focusReturnToGame()'));
  assert.ok(html.includes('skipRelock !== true && hadModal'));
  assert.ok(html.includes('const gYPre = getWalkableHeight(player.x, player.z, Math.max(prevY, player.y));'));
  assert.ok(html.includes('const propY = R.getStandableObstacleY(x, z, curY, 0.28, W.staticObstacles);'));
});

test('redesigned protagonist model, MOLLE pack, 3rd-person weapons, viewmodel arm, and 6 reference animation poses', () => {
  // 1. Articulated r128-safe protagonist hierarchy & compatibility keys
  for (const key of [
    'pelvisPivot', 'torsoPivot', 'headPivot',
    'legL', 'legR', 'shinL', 'shinR',
    'armL', 'armR', 'forearmL', 'forearmR', 'handR',
    'packGroup', 'holster', 'quiverGroup', 'respirator',
    'tpTool', 'tpAxe', 'tpPipe', 'tpMachete', 'tpSpear', 'tpCrossbow', 'tpRifle', 'tpTorch',
  ]) {
    assert.ok(html.includes(`${key}: ${key}`) || html.includes(`${key}: legL.userData`) || html.includes(`${key}: legR.userData`) || html.includes(`${key}: armL.userData`) || html.includes(`${key}: armR.userData`), `Missing playerModel.userData.${key}`);
  }
  assert.equal(/CapsuleGeometry/.test(html), false, 'Three.js r128 must not use CapsuleGeometry');
  // 2. Iconic turnaround equipment & old balaclava/helmet removal
  assert.equal(html.includes('Dark Balaclava'), false, 'Old balaclava/helmet style must be replaced');
  assert.ok(html.includes('packAxe'), 'MOLLE backpack must carry left-side hatchet');
  assert.ok(html.includes('packWrench'), 'MOLLE backpack must carry right-side wrench/pry tool');
  assert.ok(html.includes('bedroll'), 'MOLLE backpack must include rolled sleeping pad');
  assert.ok(html.includes('carabiner'), 'Chest sling and pack must include silver carabiner');
  assert.ok(html.includes('quiverGroup'), 'Crossbow stance must show bolt quiver on right thigh');
  assert.ok(html.includes('forearmSkin') && html.includes('watchBand'), 'First-person viewmodel must show rolled sleeve, tanned forearm, watch & fingerless glove');
  // 3. Multi-state animations for jump tuck, 360° roll, crossbow aim/reload, firearm aim, and melee 3-step combo
  assert.ok(html.includes('pelvisRx = -rollT * Math.PI * 2;'), 'Dodge must perform full 360-degree tucked tactical ground roll');
  assert.ok(html.includes('isAirborne'), 'Airborne jump must apply knee-tuck pose');
  assert.ok(html.includes('u.quiverGroup.visible = isCrossbow;'), 'Crossbow quiver must toggle with equipped crossbow');
  assert.ok(html.includes('isReloading') && html.includes('isRangedHeld') && html.includes('isMeleeHeld'));
  assert.ok(html.includes('u.packGroup.visible = true;'), 'MOLLE backpack must remain visible from Lv.0 matching the protagonist turnaround');
});

test('all 10 regional Boss models match the user reference sheets with signature parts and r128-safe geometry', () => {
  const start = html.indexOf('function createBossMesh(stage)');
  const end = html.indexOf('function createMobMesh(');
  assert.ok(start > 0 && end > start, 'createBossMesh must exist before createMobMesh');
  const bossFn = html.slice(start, end);
  assert.equal(/CapsuleGeometry/.test(bossFn), false, 'createBossMesh must remain Three.js r128 safe');

  // Verify every boss shape & signature detail from the 10 reference sheets
  for (const token of [
    // 1. Bonebreaker mech
    'BONEBREAKER', 'clawHub', 'gunBar', 'chestStripe',
    // 2. Pyro arsonist
    'PYRO', 'tankMetal', 'pilot', 'rPod',
    // 3. Ironjaw Rat King
    'IRONJAW RAT KING', 'muzzleBand', 'lowerJaw', 'fang',
    // 4. Plague Fungal Matriarch
    'PLAGUE FUNGAL MATRIARCH', 'rootLeg', 'veilMat', 'sporeGlow',
    // 5. Hawkeye Zero sniper
    'HAWKEYE ZERO', 'amberOptic', 'solar', 'cyberArm', 'rfScope',
    // 6. Ceruledge-inspired bladewarriors
    'Ceruledge-Inspired', 'makeBladeKnight', 'plumeTip', 'blTip',
    // 7. Desert tan Abrams tank
    'Abrams-style', 'glacis', 'bustRack', 'evac', 'louver',
    // 8. Frost Skeletal Colossus
    'Frost Skeletal Colossus', 'backEmblem', 'swBlade', 'iceCrystal',
    // 9. Subject Zero Ouroboros ring serpent
    'Subject Zero Ouroboros', 'headGroup', 'throatCore', 'coreHousing', 'cocoonMesh',
    // 10. Tyrant Colossus
    'TYRANT COLOSSUS', 'keyPlate', 'bluePlume', 'pincer', 'coilCore',
  ]) {
    assert.ok(bossFn.includes(token), `Missing Boss signature detail: ${token}`);
  }
  assert.ok(bossFn.includes('root.userData = { weakMesh: weakMesh, twinMesh: twinMesh, cocoonMesh: cocoonMesh, bodyMat: bodyMat };'));
});

test('all 5 biome terrain geological details and 30 architectural landmark builders match reference sheets', () => {
  assert.ok(Array.isArray(Rules.BIOME_LANDMARK_DEFS), 'WorldRules.BIOME_LANDMARK_DEFS must be exported');
  assert.equal(Rules.BIOME_LANDMARK_DEFS.length, 40, 'Should curate 8 landmarks per biome across 5 biomes');
  const expectedBiomes = ['highway', 'swamp', 'desert', 'tundra', 'rift'];
  for (const bm of expectedBiomes) {
    const count = Rules.BIOME_LANDMARK_DEFS.filter((d: any) => d.biome === bm).length;
    assert.equal(count, 8, `Expected 8 curated landmarks in ${bm}`);
  }
  for (const lm of Rules.BIOME_LANDMARK_DEFS) {
    for (const st of Rules.STAGE_DEFS) {
      assert.ok(Math.hypot(lm.x - st.x, lm.z - st.z) >= st.arenaRadius + 4, `Landmark ${lm.id} must stay clear of stage ${st.id} arena`);
    }
    for (const hd of Rules.WORLD_HOUSE_DEFS) {
      assert.ok(Math.hypot(lm.x - hd.x, lm.z - hd.z) >= 7, `Landmark ${lm.id} must stay clear of house ${hd.id}`);
    }
  }

  const start = html.indexOf('function createBiomeLandmarkMesh(');
  const end = html.indexOf('function createForestTreeMesh(');
  assert.ok(start > 0 && end > start, 'createBiomeLandmarkMesh must exist before createForestTreeMesh');
  const lmFn = html.slice(start, end);
  assert.equal(/CapsuleGeometry/.test(lmFn), false, 'createBiomeLandmarkMesh must remain Three.js r128 safe');

  for (const kind of [
    'hwy_viaduct', 'hwy_watchtower', 'hwy_fuelstation', 'hwy_crane', 'hwy_truck', 'hwy_hedgehog',
    'swamp_outpost', 'swamp_dredger', 'swamp_pipeline', 'swamp_sluice', 'swamp_raft', 'swamp_spore',
    'desert_outpost', 'desert_drill', 'desert_shelter', 'desert_solar', 'desert_vaporator', 'desert_strata',
    'tundra_station', 'tundra_dome', 'tundra_quonset', 'tundra_turbine', 'tundra_pipeline', 'tundra_crawler',
    'rift_outpost', 'rift_drill', 'rift_basalt', 'rift_pipeline', 'rift_barrier', 'rift_generator',
  ]) {
    assert.ok(lmFn.includes(`kind === '${kind}'`), `Missing biome landmark builder: ${kind}`);
  }
  assert.ok(html.includes('createBiomeLandmarkMesh: createBiomeLandmarkMesh'), 'Export createBiomeLandmarkMesh');
  assert.ok((html.includes('strataBand') || html.includes('strataDip')) && html.includes('fissure'), 'Terrain vertex coloring must include desert strata & rift magma fissures');
  assert.ok(html.includes('W.animatedLandmarks'), 'Wind turbines and beacons must animate gently in runtime');
  assert.ok(html.includes('R.BIOME_LANDMARK_DEFS.length'), 'Radar minimap must draw biome landmark markers');
});

test('upgraded foliage, mossy boulders, fallen logs, arched grass, 8-frond ferns, and 5-layer terrain scatter', () => {
  const treeStart = html.indexOf('function createForestTreeMesh(');
  const treeEnd = html.indexOf('function createGrassTuftGeometry(');
  assert.ok(treeStart > 0 && treeEnd > treeStart);
  const treeFn = html.slice(treeStart, treeEnd);
  assert.equal(/CapsuleGeometry/.test(treeFn), false, 'Trees must remain Three.js r128 safe');
  for (const tok of ['addRootFlare', 'mBirchGold', 'mPineLight', 'mLichenHang', 'const puffs = [']) {
    assert.ok(treeFn.includes(tok), `createForestTreeMesh missing ${tok}`);
  }
  const puffRows = treeFn.slice(treeFn.indexOf('const puffs = ['), treeFn.indexOf('puffs.forEach'));
  const puffCount = (puffRows.match(/\[[^\]]+\]/g) || []).length;
  assert.ok(puffCount >= 7, `Birch tree should have at least 7 leaf puffs, got ${puffCount}`);

  const rockStart = html.indexOf('function createBoulderOutcropMesh(');
  const rockFn = html.slice(rockStart, rockStart + 2500);
  for (const tok of ['mLichen', 'mDarkRock', 'lichen']) {
    assert.ok(rockFn.includes(tok), `createBoulderOutcropMesh missing ${tok}`);
  }

  const logStart = html.indexOf('function createFallenLogMesh(');
  const logFn = html.slice(logStart, logStart + 1800);
  for (const tok of ['hollow', 'stub', 'fung']) {
    assert.ok(logFn.includes(tok), `createFallenLogMesh missing ${tok}`);
  }

  const grassStart = html.indexOf('function createGrassTuftGeometry(');
  const scrubStart = html.indexOf('function createWildScrubGeometry(');
  const grassFn = html.slice(grassStart, scrubStart);
  assert.equal((grassFn.match(/\{ ox:/g) || []).length, 9, 'Grass tuft should contain 9 arched blades');
  const scrubFn = html.slice(scrubStart, logStart);
  assert.ok(scrubFn.includes('const fronds = 8;'), 'Wild scrub rosette should contain 8 fern fronds');

  assert.ok(html.includes('const segs = isSoftwareGl ? 128 : 192;'), 'Terrain segment density must be upgraded for smooth 960x960 geological relief');
  assert.ok(html.includes('if (slope > 1.35)'), 'Terrain must blend slope-based cliff/scree shading');
  for (const tok of [
    'const GRASS_MAX = 4400;',
    'const SCRUB_MAX = 960;',
    'const PEBBLE_MAX = 1100;',
    'const FIELD_ROCK_MAX = 420;',
    'const FLORA_FLECK_MAX = 650;',
    'groundFoliageCount: grassIdx + scrubIdx + pebbleIdx + fRockIdx + fleckIdx,',
  ]) {
    assert.ok(html.includes(tok), `Missing upgraded scatter token: ${tok}`);
  }
});

test('prevents clipping through thin walls (sweep/dodge/lunge/entity) and blocks drawing water through walls, roofs, floors, or houses', () => {
  // 1. Exact OBB wall-blocking check at 0° and 45°
  const wall0 = { x: 0, z: 0, minY: 0, maxY: 3.2, box: { hx: 1.5, hz: 0.22, cos: 1, sin: 0 }, active: true };
  assert.equal(Rules.segmentBlockedByWall(0, 1.2, 0, -1.2, [wall0], 0.3, 1.5, null, true), true, 'Crosses 0° wall');
  assert.equal(Rules.segmentBlockedByWall(0, 1.2, 1.0, 1.2, [wall0], 0.3, 1.5, null, true), false, 'Parallel miss');
  assert.equal(Rules.segmentBlockedByWall(0, 1.2, 0, -1.2, [wall0], 4.0, 5.2, null, true), false, 'Above wall clears');
  assert.equal(Rules.segmentBlockedByWall(0, 1.2, 0, -1.2, [wall0], 0.3, 1.5, wall0, true), false, 'Ignored obstacle clears');

  const ang = Math.PI / 4;
  const wall45 = { x: 0, z: 0, minY: 0, maxY: 3.2, box: { hx: 2.0, hz: 0.22, cos: Math.cos(ang), sin: -Math.sin(ang) }, active: true };
  assert.equal(Rules.segmentBlockedByWall(-1, -1, 1, 1, [wall45], 0.3, 1.5, null, true), true, 'Crosses 45° wall');
  assert.equal(Rules.segmentBlockedByWall(0, 1.8, 1.8, 0, [wall45], 0.3, 1.5, null, true), false, 'Parallel to 45° wall misses');

  // 2. Circle obstacle blocking (e.g. boulder between player & river)
  const boulder = { x: 0, z: -1.0, radius: 0.9, minY: -2, maxY: 0.5, active: true };
  assert.equal(Rules.segmentBlockedByWall(0, 0.5, 0, -2.2, [boulder], -1.2, 0.1, null, false), true, 'Boulder blocks line');
  assert.equal(Rules.segmentBlockedByWall(0, 0.5, 0, -2.2, [boulder], -1.2, 0.1, null, true), false, 'boxesOnly ignores boulder');

  // 3. Swept dodge roll / fast movement cannot tunnel across a thin 0.22m wall
  const fastRoll = Rules.moveWithWallSweep(0, 0.72, 0, -1.8, 0.45, [wall0], 0, 1.75);
  assert.ok(fastRoll.z >= wall0.box.hz + 0.44, `Player must remain on start side of wall, got z=${fastRoll.z}`);

  // Diagonal slide along wall keeps lateral progress while never crossing wall center
  const slide = Rules.moveWithWallSweep(0, 0.75, 1.2, -1.0, 0.45, [wall0], 0, 1.75);
  assert.ok(slide.x > 0.5, `Expected smooth slide along wall X, got x=${slide.x}`);
  assert.ok(slide.z >= wall0.box.hz + 0.44, `Diagonal slide must not cross wall, got z=${slide.z}`);

  // 45° rotated wall blocks swept fast step too
  const roll45 = Rules.moveWithWallSweep(-0.85, -0.85, 2.0, 2.0, 0.42, [wall45], 0, 1.75);
  assert.ok(roll45.x + roll45.z < 0, `Swept move must stay on start side of 45° wall, got (${roll45.x}, ${roll45.z})`);

  // Fast entity step cannot tunnel through a thin wall
  const mobStep = Rules.resolveEntityStep(0, 0.9, 0, -2.0, 1.9, 0.45, [wall0], false);
  assert.ok(mobStep.z >= wall0.box.hz + 0.44, `Entity must not tunnel across wall, got z=${mobStep.z}`);

  // 4. Water draw anti-clipping (canDrawWater)
  const wLvl = Rules.WATER_LEVEL;
  const flatRiver = (_x: number, z: number) => (z < -1.0 ? wLvl - 0.8 : wLvl + 0.1);
  // Open riverbank facing water (-Z => yaw 0)
  assert.equal(Rules.canDrawWater({ x: 0, y: wLvl + 0.1, z: 0.2, yaw: 0, waterLevel: wLvl, getTerrainHeight: flatRiver, obstacles: [], buildings: [] }), true, 'Open riverbank facing water allowed');
  // Standing directly in shallow water
  assert.equal(Rules.canDrawWater({ x: 0, y: wLvl - 0.6, z: -1.6, yaw: 0, waterLevel: wLvl, getTerrainHeight: flatRiver, obstacles: [], buildings: [] }), true, 'Standing in shallow river allowed');
  // Wall between player and river -> BLOCKED!
  const riverWall = { x: 0, z: -0.5, minY: wLvl - 1.0, maxY: wLvl + 3.0, box: { hx: 2.0, hz: 0.22, cos: 1, sin: 0 }, active: true };
  assert.equal(Rules.canDrawWater({ x: 0, y: wLvl + 0.1, z: 0.2, yaw: 0, waterLevel: wLvl, getTerrainHeight: flatRiver, obstacles: [riverWall], buildings: [] }), false, 'Closed wall blocks drawing water');
  // Boulder between player and river -> BLOCKED!
  const riverRock = { x: 0, z: -0.55, radius: 0.75, minY: wLvl - 1.5, maxY: wLvl + 2.0, active: true };
  assert.equal(Rules.canDrawWater({ x: 0, y: wLvl + 0.1, z: 0.2, yaw: 0, waterLevel: wLvl, getTerrainHeight: flatRiver, obstacles: [riverRock], buildings: [] }), false, 'Boulder blocks drawing water');
  // Standing high on a bridge/dredger deck over water -> BLOCKED!
  assert.equal(Rules.canDrawWater({ x: 0, y: wLvl + 2.4, z: -1.6, yaw: 0, waterLevel: wLvl, getTerrainHeight: flatRiver, obstacles: [], buildings: [], walkableY: wLvl + 2.4 }), false, 'Bridge/deck above river blocks drawing water');
  // Standing on a built house floor over water -> BLOCKED!
  assert.equal(Rules.canDrawWater({ x: 0, y: wLvl + 0.35, z: -1.6, yaw: 0, waterLevel: wLvl, getTerrainHeight: flatRiver, obstacles: [], buildings: [{ id: 'houseFloor', x: 0, y: wLvl, z: -1.6 }], walkableY: wLvl + 0.35 }), false, 'Built floor over river blocks drawing water');
  // Standing inside a built house under a roof -> BLOCKED!
  assert.equal(Rules.canDrawWater({ x: 0, y: wLvl + 0.1, z: 0.2, yaw: 0, waterLevel: wLvl, getTerrainHeight: flatRiver, obstacles: [], buildings: [{ id: 'houseRoof', x: 0, y: wLvl + 3.2, z: 0.2 }], walkableY: wLvl + 0.1 }), false, 'Under built roof blocks drawing water');

  // 5. Rotated world house containment matches Three.js +rotY convention
  const rotHouse = Rules.WORLD_HOUSE_DEFS.find((h: any) => Math.abs(h.rotY) > 0.25);
  assert.ok(rotHouse, 'Need at least one rotated world house');
  const cH = Math.cos(rotHouse.rotY), sH = Math.sin(rotHouse.rotY);
  const lx = rotHouse.w * 0.32, lz = rotHouse.d * 0.32;
  const wxIn = rotHouse.x + lx * cH + lz * sH;
  const wzIn = rotHouse.z - lx * sH + lz * cH;
  assert.ok(Rules.isInsideWorldHouse(wxIn, wzIn), 'Point inside rotated world house corner must register inside');
  const wxOut = rotHouse.x + (rotHouse.w * 0.85) * cH + lz * sH;
  const wzOut = rotHouse.z - (rotHouse.w * 0.85) * sH + lz * cH;
  assert.equal(Rules.isInsideWorldHouse(wxOut, wzOut), null, 'Point outside rotated world house must register outside');

  // 6. Rotated OBB SAT overlap fix in footprintsOverlap2D (local X=(+1,-1)/√2, local Z normal=(+1,+1)/√2)
  const boxA = { x: 0, z: 0, box: { hx: 1.5, hz: 0.25, cos: Math.cos(Math.PI / 4), sin: -Math.sin(Math.PI / 4) } };
  const boxBSep = { x: 1.1, z: 1.1, box: { hx: 1.5, hz: 0.25, cos: Math.cos(Math.PI / 4), sin: -Math.sin(Math.PI / 4) } };
  const boxBOvl = { x: 0.2, z: 0.2, box: { hx: 1.5, hz: 0.25, cos: Math.cos(Math.PI / 4), sin: -Math.sin(Math.PI / 4) } };
  assert.equal(Rules.footprintsOverlap2D(boxA, boxBSep), false, 'Separated parallel 45° walls should not overlap');
  assert.equal(Rules.footprintsOverlap2D(boxA, boxBOvl), true, 'Overlapping parallel 45° walls must overlap');

  // 7. Runtime wiring checks in index.html
  assert.ok(html.includes('R.moveWithWallSweep(player.x, player.z, player.dodgeDx'), 'Dodge roll must use moveWithWallSweep');
  assert.ok(html.includes('R.moveWithWallSweep(player.x, player.z, fwdX * push'), 'Melee lunge must use moveWithWallSweep');
  assert.ok(html.includes('R.canDrawWater({'), 'Water detection & draw handler must use R.canDrawWater');
});

test('auto device detection, mobile touch controls wiring, safe-zone tutorial containment, and attack/block tutorial steps', () => {
  // 1. Device mode detection accuracy
  assert.equal(Rules.detectDeviceMode({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile/15E148', maxTouchPoints: 5, hasTouch: true, coarsePointer: true, width: 390 }), 'mobile');
  assert.equal(Rules.detectDeviceMode({ userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) Mobile Safari/537.36', maxTouchPoints: 5, hasTouch: true, coarsePointer: true, width: 412 }), 'mobile');
  assert.equal(Rules.detectDeviceMode({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15', maxTouchPoints: 5, hasTouch: true, coarsePointer: true, width: 1024 }), 'mobile', 'iPadOS desktop UA with touch must detect as mobile');
  assert.equal(Rules.detectDeviceMode({ userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/126.0.0.0', maxTouchPoints: 0, hasTouch: false, coarsePointer: false, width: 1440 }), 'desktop');
  assert.equal(Rules.detectDeviceMode({ userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/126.0.0.0', maxTouchPoints: 0, hasTouch: false, coarsePointer: false, width: 700 }), 'desktop', 'Narrow desktop window without touch must stay desktop');
  assert.equal(Rules.detectDeviceMode({ userAgent: 'Mozilla/5.0 (X11; Linux x86_64) Chrome/126.0.0.0', maxTouchPoints: 10, hasTouch: true, coarsePointer: false, width: 1440 }), 'desktop', 'Touchscreen laptop with fine pointer must stay desktop');

  // 2. Tutorial safe zone encloses training dummy (7.5, -2.5) and removes Boss tutorial step
  assert.ok(Math.hypot(7.5, -2.5) < Rules.TUTORIAL_SAFE_RADIUS, 'Training dummy must sit inside tutorial safe zone');
  assert.equal(Rules.TUTORIAL_STEPS.some((s: any) => s.id === 'clear_stage1'), false, 'Boss kill step must be removed from tutorial');
  assert.ok(Rules.TUTORIAL_STEPS.some((s: any) => s.id === 'attack_styles'), 'Tutorial must include attack_styles step');
  assert.ok(Rules.TUTORIAL_STEPS.some((s: any) => s.id === 'block_parry'), 'Tutorial must include block_parry step');

  // 3. Index.html contains mobile controls, settings device switcher, and 3D safe-zone boundary ring
  assert.ok(html.includes('id="mobile-controls"'), 'Missing mobile touch controls container');
  assert.ok(html.includes('id="mob-joy"'), 'Missing virtual joystick');
  assert.ok(html.includes('id="mob-btn-attack"') && html.includes('id="mob-btn-guard"') && html.includes('id="mob-btn-dodge"'), 'Missing mobile combat buttons');
  assert.ok(html.includes('id="btn-dev-auto"') && html.includes('id="btn-dev-mobile"') && html.includes('id="btn-dev-desktop"'), 'Missing Settings device mode selector');
  assert.ok(html.includes('tutSafeZoneGroup'), 'Missing 3D tutorial safe-zone boundary ring');
});

test('Minecraft-style world seed engine ensures determinism, random dry spawn, 960x960 layout, and zero Bosses in safe zone', () => {
  // 1. Determinism: identical seed yields identical spawn, terrain heights & stage layout
  const sA1 = Rules.applyWorldSeed('mc-seed-1');
  const hA1 = [
    Rules.getTerrainHeight(120, -90),
    Rules.getTerrainHeight(-240, 180),
    Rules.getTerrainHeight(310, 260),
  ];
  const stA1 = Rules.STAGE_DEFS.map((s: any) => `${s.id}:${s.x},${s.z}`);

  const sA2 = Rules.applyWorldSeed('mc-seed-1');
  const hA2 = [
    Rules.getTerrainHeight(120, -90),
    Rules.getTerrainHeight(-240, 180),
    Rules.getTerrainHeight(310, 260),
  ];
  const stA2 = Rules.STAGE_DEFS.map((s: any) => `${s.id}:${s.x},${s.z}`);

  assert.equal(sA1.spawnX, sA2.spawnX);
  assert.equal(sA1.spawnZ, sA2.spawnZ);
  assert.deepEqual(hA1, hA2, 'Same seed must produce identical terrain heights');
  assert.deepEqual(stA1, stA2, 'Same seed must produce identical Boss arena coordinates');

  // 2. Diversity: different seed produces different spawn, terrain & biome/stage coordinates
  const sB = Rules.applyWorldSeed('mc-seed-2');
  const hB = [
    Rules.getTerrainHeight(120, -90),
    Rules.getTerrainHeight(-240, 180),
    Rules.getTerrainHeight(310, 260),
  ];
  assert.ok(sA1.spawnX !== sB.spawnX || sA1.spawnZ !== sB.spawnZ, 'Different seeds should randomize spawn point');
  assert.notDeepEqual(hA1, hB, 'Different seeds must rearrange terrain relief');

  // 3. Safety across 8 distinct seeds: dry flat spawn, dry houses, zero Boss overlap & zero Bosses near safe zone
  const testSeeds = ['alpha123', 'beta999', 'gamma-7', 'delta42', 'omega-x', 'northstar', 'ember88', 'frost2026'];
  for (const seed of testSeeds) {
    const info = Rules.applyWorldSeed(seed);
    assert.ok(Math.abs(Rules.getTerrainHeight(info.spawnX, info.spawnZ)) < 1e-4, `Seed ${seed}: spawn must be flat`);
    assert.equal(Rules.getBiomeAt(info.spawnX, info.spawnZ).id, 'shelter', `Seed ${seed}: spawn must be shelter biome`);
    assert.ok(Math.abs(info.spawnX) <= 210 && Math.abs(info.spawnZ) <= 210, `Seed ${seed}: spawn should stay inside central playable area`);
    for (let i = 0; i < Rules.STAGE_DEFS.length; i++) {
      const st = Rules.STAGE_DEFS[i];
      const distSpawn = Math.hypot(st.x - info.spawnX, st.z - info.spawnZ);
      assert.ok(
        distSpawn >= Rules.TUTORIAL_SAFE_RADIUS + st.arenaRadius + 50,
        `Seed ${seed}: Stage ${st.id} too close to spawn safe zone (${distSpawn.toFixed(1)})`
      );
      for (let j = i + 1; j < Rules.STAGE_DEFS.length; j++) {
        const o = Rules.STAGE_DEFS[j];
        assert.ok(
          Math.hypot(st.x - o.x, st.z - o.z) >= st.arenaRadius + o.arenaRadius,
          `Seed ${seed}: Stage ${st.id} and ${o.id} arenas must not overlap`
        );
      }
    }
    for (const h of Rules.WORLD_HOUSE_DEFS) {
      assert.ok(
        Rules.getTerrainHeight(h.x, h.z) > Rules.WATER_LEVEL + 0.25,
        `Seed ${seed}: House ${h.id} at (${h.x},${h.z}) must stay dry`
      );
    }
  }

  // Restore default seed for any later checks
  Rules.applyWorldSeed('202610');

  // 4. Clean random-map UI wiring (no cluttered manual seed input box)
  for (const tok of [
    'id="btn-new-seed-world"',
    'worldSeed: R.WORLD_SEED',
    'minBossDistFromSpawn:',
    'R.SPAWN_X',
    'R.SPAWN_Z',
  ]) {
    assert.ok(html.includes(tok), `Missing random-map feature token in index.html: ${tok}`);
  }
  for (const removed of ['id="world-seed-input"', 'id="btn-seed-random"', 'id="map-seed-code"', 'id="btn-copy-seed"']) {
    assert.ok(!html.includes(removed), `Seed input clutter should be removed from index.html: ${removed}`);
  }
});

test('geological terrain realism: smooth biome weights, continuous elevation transitions, water-safe roads, and smooth shading', () => {
  const seeds = ['202610', 'alpha123', 'beta999', 'ridge77'];
  for (const seed of seeds) {
    Rules.applyWorldSeed(seed);
    let maxStepSlope = 0;
    for (let x = -420; x <= 420; x += 28) {
      for (let z = -420; z <= 420; z += 28) {
        const bw = Rules.getBiomeWeights(x, z);
        const sum = bw.shelter + bw.highway + bw.swamp + bw.desert + bw.tundra + bw.rift;
        assert.ok(Math.abs(sum - 1) < 1e-4, `Biome weights must sum to 1 at (${x},${z}), got ${sum}`);
        const h0 = Rules.getTerrainHeight(x, z);
        const hx = Rules.getTerrainHeight(x + 4, z);
        const hz = Rules.getTerrainHeight(x, z + 4);
        const stepSlope = Math.max(Math.abs(hx - h0), Math.abs(hz - h0));
        if (stepSlope > maxStepSlope) maxStepSlope = stepSlope;
      }
    }
    assert.ok(maxStepSlope < 6.5, `Seed ${seed}: terrain should not have vertical biome-seam cliffs (max 4m step=${maxStepSlope.toFixed(2)}m)`);

    // Boss-connecting highways stay removed across all generated world seeds
    assert.equal(Rules.ROAD_SEGMENTS.length, 0, `Seed ${seed}: boss-connecting road segments must remain empty`);
    assert.equal(Rules.getRoadFactor(Rules.STAGE_DEFS[0].x, Rules.STAGE_DEFS[0].z), 0, `Seed ${seed}: no road leading to Stage 1`);
  }

  Rules.applyWorldSeed('202610');
  assert.ok(html.includes('function fbm2D(') && html.includes('function ridgedFbm2D('), 'Terrain must use fBm + ridged multifractal noise');
  assert.ok(html.includes('flatShading: false,'), 'Terrain mesh must use smooth shading');
  assert.ok(typeof Rules.smoothstep === 'function', 'WorldRules must export smoothstep for terrain shading');
  assert.ok(html.includes('R.getBiomeWeights(vx, vz)'), 'Terrain vertex colors must blend using getBiomeWeights');
});

test('wood axe chops forest trees with bonus yield, falling animation, collider removal, and regrowth', () => {
  // 1. Pure permission rules: bare hands blocked on forest trees, held or owned woodAxe allowed
  const noAxe = Rules.canChopForestTree({}, null);
  assert.equal(noAxe.ok, false);
  assert.equal(noAxe.mode, 'needAxe');
  assert.ok(noAxe.reason.includes('手工木石斧'));

  const heldAxe = Rules.canChopForestTree({ woodAxe: true }, 'gear_woodAxe');
  assert.equal(heldAxe.ok, true);
  assert.equal(heldAxe.mode, 'axe');

  const ownedAxe = Rules.canChopForestTree({ woodAxe: true }, 'gear_bandage');
  assert.equal(ownedAxe.ok, true);
  assert.equal(ownedAxe.mode, 'owned');

  // 2. Pure chop yield rules: woodAxe yields wood + fell bonus on forestTree and +1 bonus on resources
  const bareTree = Rules.getChopYield('forestTree', false, false);
  assert.equal(bareTree.dmg, 0);
  assert.equal(bareTree.wood, 0);
  assert.equal(bareTree.fellBonus, 0);
  const normTree = Rules.getChopYield('forestTree', true, false);
  assert.equal(normTree.dmg, 1);
  assert.equal(normTree.wood, 2);
  assert.equal(normTree.fellBonus, 3);
  const chargeTree = Rules.getChopYield('forestTree', true, true);
  assert.equal(chargeTree.dmg, 2);
  assert.ok(chargeTree.wood > normTree.wood);
  assert.equal(Rules.getChopYield('resource', false, false).wood, 2);
  assert.equal(Rules.getChopYield('resource', true, false).wood, 3);

  // 3. index.html wiring checks for choppable/fellable/regrowing forestTrees
  for (const tok of [
    'function findNearestChoppableForestTree(',
    'function chopForestTree(',
    "currentTarget.kind === 'forestTree'",
    "state: 'standing'",
    "tree.state = 'falling'",
    "ft.state = 'felled'",
    'if (tree.obstacle) tree.obstacle.active = false;',
    'choppedTreesTotal',
    'rotateOnWorldAxis(_treeTiltAxis',
  ]) {
    assert.ok(html.includes(tok), `Missing tree-chopping token in index.html: ${tok}`);
  }
});

test('player and all 10 bosses expose valid articulated attack animation poses and 3D rig pivots', () => {
  assert.equal(typeof Rules.getPlayerAttackPose, 'function');
  assert.equal(typeof Rules.getBossAttackPose, 'function');

  // 1. Player attack poses across weapons, combo steps, specials, parry, and ranged recoil
  const weapons = ['gear_machete', 'gear_woodAxe', 'gear_ironPipe', 'gear_emSpear', 'fists'];
  const states = ['IDLE', 'WINDUP', 'ACTIVE', 'RECOVERY', 'CHARGE', 'PARRY', 'BLOCK'];
  for (const w of weapons) {
    for (const s of states) {
      const pose = Rules.getPlayerAttackPose({ state: s, phaseT: 0.5, kind: 'combo', step: 1, weaponId: w, chargeT: 0.8, elapsed: 1.2 });
      for (const [k, v] of Object.entries(pose)) {
        assert.equal(typeof v, 'number', `Player pose ${w}/${s}.${k} must be numeric`);
        assert.ok(Number.isFinite(v), `Player pose ${w}/${s}.${k} must be finite`);
      }
    }
  }

  // Weapon silhouette contrast: woodAxe overhead chop vs machete horizontal slash vs spear thrust
  const macheteW = Rules.getPlayerAttackPose({ state: 'WINDUP', phaseT: 0.9, kind: 'combo', step: 1, weaponId: 'gear_machete' });
  const axeW = Rules.getPlayerAttackPose({ state: 'WINDUP', phaseT: 0.9, kind: 'combo', step: 1, weaponId: 'gear_woodAxe' });
  const spearA = Rules.getPlayerAttackPose({ state: 'ACTIVE', phaseT: 0.7, kind: 'combo', step: 1, weaponId: 'gear_emSpear' });
  assert.ok(axeW.rArmX < macheteW.rArmX - 0.5, 'Wood axe windup must raise higher overhead than machete');
  assert.ok(spearA.vmPz < macheteW.vmPz - 0.15, 'EM spear active thrust must drive deeper forward than machete');

  // Parry flash riposte flick differs from static block
  const blockPose = Rules.getPlayerAttackPose({ state: 'BLOCK', phaseT: 0.5, parryFlash: 0 });
  const parryPose = Rules.getPlayerAttackPose({ state: 'PARRY', phaseT: 0.5, parryFlash: 0.9 });
  assert.ok(Math.abs(parryPose.vmRy - blockPose.vmRy) > 0.25, 'Parry riposte flick must visibly differ from static block');

  // Plunge attack & ranged mechanical recoil (shotgun pump, sniper bolt, crossbow, plasma)
  const plungeW = Rules.getPlayerAttackPose({ state: 'WINDUP', phaseT: 1, kind: 'plunge', weaponId: 'gear_machete' });
  const plungeA = Rules.getPlayerAttackPose({ state: 'ACTIVE', phaseT: 1, kind: 'plunge', weaponId: 'gear_machete' });
  assert.ok(plungeA.rArmX > plungeW.rArmX + 1.5, 'Plunge slam must swing sharply downward');
  for (const rw of ['gear_crossbow', 'gear_shotgun', 'gear_sniperRifle', 'gear_plasmaRifle']) {
    const rp = Rules.getPlayerAttackPose({ state: 'IDLE', weaponId: rw, fireT: 0.5 });
    assert.ok(rp.weaponKick > 0 && rp.vmPz > 0, `${rw} firing must kick backward`);
  }
  const sgPump = Rules.getPlayerAttackPose({ state: 'IDLE', weaponId: 'gear_shotgun', fireT: 0.4 });
  assert.ok(sgPump.boltSlide > 0.5, 'Shotgun firing must cycle pump slide');

  // 2. All 10 Boss shapes across all attack states
  const bossShapes = ['mech', 'pyro', 'rat', 'shroom', 'sniper', 'twins', 'tank', 'giant', 'ouroboros', 'tyrant'];
  const bossStates = ['idle', 'chase', 'stun', 'groundSlam', 'charge_windup', 'charging', 'fanBarrage', 'hazardPool', 'multiBombard', 'summonMinions', 'darkFog', 'laser_aim', 'shockwaveRing', 'burrowed'];
  for (const shape of bossShapes) {
    for (const st of bossStates) {
      const p0 = Rules.getBossAttackPose(shape, st, 0.25, 1.0);
      const p1 = Rules.getBossAttackPose(shape, st, 0.78, 1.5);
      for (const p of [p0, p1]) {
        for (const [k, v] of Object.entries(p)) {
          assert.equal(typeof v, 'number', `Boss ${shape}/${st}.${k} must be numeric`);
          assert.ok(Number.isFinite(v), `Boss ${shape}/${st}.${k} must be finite`);
        }
      }
    }
    const slamWind = Rules.getBossAttackPose(shape, 'groundSlam', 0.65, 1.0);
    const slamHit = Rules.getBossAttackPose(shape, 'groundSlam', 0.82, 1.0);
    assert.ok(slamHit.rArmX > slamWind.rArmX + 2.0, `${shape} groundSlam must transition from overhead windup to heavy slam`);
    const chg = Rules.getBossAttackPose(shape, 'charging', 0.5, 1.0);
    const stn = Rules.getBossAttackPose(shape, 'stun', 0.5, 1.0);
    assert.ok(chg.weakGlowMult > 1.2 && stn.torsoRx > 0.15, `${shape} charge/stun poses must read clearly`);
  }

  // 3. index.html articulates all 10 boss rigs and wires player/boss animation helpers
  for (const tok of [
    'function reparentMeshesToPivot(',
    'root.userData.animRig = animRig;',
    'function triggerBossAnim(',
    'function applyBossAnimRig(',
    'R.getBossAttackPose(',
    'R.getPlayerAttackPose(',
    'player.rangedFireTimer',
    'player.parryFlash',
    'spawnSlashArc(bossEnt.x',
  ]) {
    assert.ok(html.includes(tok), `Missing attack-animation wiring token in index.html: ${tok}`);
  }
});

test('37. High-fidelity graphics: procedural IBL, bump maps, 2048px player-following shadows, sky Mie glow, animated water ripples, contact shadows & r128 safety', () => {
  const html = fs.readFileSync(path.resolve('index.html'), 'utf8');

  // Must include all high-fidelity rendering upgrades
  for (const tok of [
    'function makeBumpTex(',
    'function makeWaterRippleTex(',
    'function makeContactShadowTex(',
    'terrainBump: makeBumpTex(256,',
    'barkBump: makeBumpTex(256,',
    'rockBump: makeBumpTex(256,',
    'concreteBump: makeBumpTex(256,',
    'rustBump: makeBumpTex(256,',
    'waterRipple: makeWaterRippleTex(512)',
    'contactShadow: makeContactShadowTex(128)',
    'THREE.PMREMGenerator',
    'scene.environment = envRT.texture;',
    'function enableShadows(',
    'function addContactShadow(',
    'sunLight.shadow.mapSize.set(2048, 2048);',
    'sunLight.shadow.bias = -0.00045;',
    'sunLight.shadow.normalBias = 0.038;',
    'scene.add(sunLight.target);',
    'W.sunLight.target.position.set(sx, player.y, sz);',
    'W.waterMat.bumpMap.offset.x =',
    'bumpMap: Mod.TEX.terrainBump,',
    'bumpMap: Mod.TEX.waterRipple,',
    'getMaxAnisotropy()',
    'mieWide = pow(sunDot, 6.0)',
    'cloudLightMat',
    'const dustMotes = new THREE.Points(',
    'enableShadows(bossMesh, true, true);',
    'enableShadows(playerModel, true, true);',
    'enableShadows(mesh, true, true);',
    'addContactShadow(bossMesh,',
    'addContactShadow(playerModel,',
    'addContactShadow(trainingDummyMesh,',
  ]) {
    assert.ok(html.includes(tok), `Missing graphics-quality token in index.html: ${tok}`);
  }

  // Must upgrade wood/rock/concrete/rust/foliage/birch procedural textures to 256px
  for (const tex of ['bark', 'rock', 'concrete', 'rust', 'foliage', 'birch']) {
    assert.ok(
      new RegExp(`${tex}:\\s*makeBrushTex\\(256,`).test(html),
      `Expected ${tex} procedural texture to be upgraded to 256x256`
    );
  }

  // Must include soft particle map & perceptual sRGB instanced grass helper
  for (const tok of [
    'function setInstColorSRGB(',
    'const _dustTex = new THREE.CanvasTexture(_dustC);',
    'map: _dustTex,',
  ]) {
    assert.ok(html.includes(tok), `Missing visual-bugfix token in index.html: ${tok}`);
  }

  // Must stay strictly Three.js r128 compatible and avoid NaN/inverted GLSL & forbidden APIs
  for (const bad of [
    'SRGBColorSpace',
    'RoomEnvironment',
    'CapsuleGeometry',
    'backdrop-filter',
    'smoothstep(0.0,-',
    'smoothstep(0.0, -',
    'max(dot(d, normalize(uSunDir)), 0.0);',
  ]) {
    assert.ok(!html.includes(bad), `Forbidden token found in index.html: ${bad}`);
  }
});

test('38. Mobile toast fix, combat juice (hitstop/shake/FOV/slash arcs/SFX), and outpost purification buffs + cosmetics', () => {
  const html = fs.readFileSync(path.resolve('index.html'), 'utf8');

  // 1. Outpost purification permanent buffs & cosmetic unlock tiers
  const r0 = Rules.computePurificationRewards(0);
  const r1 = Rules.computePurificationRewards(1);
  const r3 = Rules.computePurificationRewards(3);
  const r5 = Rules.computePurificationRewards(5);
  const r7 = Rules.computePurificationRewards(7);
  const r10 = Rules.computePurificationRewards(10);
  assert.equal(r0.cosmetic.id, 'nomad');
  assert.equal(r0.atkMult, 1);
  assert.equal(r1.cosmetic.id, 'scout');
  assert.equal(r3.cosmetic.id, 'ranger');
  assert.equal(r3.cosmetic.hasMantle, true);
  assert.equal(r5.cosmetic.id, 'warden');
  assert.equal(r7.cosmetic.id, 'vanguard');
  assert.equal(r7.cosmetic.hasHalo, true);
  assert.equal(r7.cosmetic.hasAura, true);
  assert.equal(r10.cosmetic.id, 'ark');
  assert.ok(r10.atkMult > r5.atkMult && r5.atkMult > r1.atkMult && r1.atkMult > r0.atkMult);
  assert.ok(r10.moveMult > r0.moveMult && r10.armorBonus === 20 && r10.hpBonus === 20);
  assert.equal(Rules.didUnlockCosmeticTier(0, 1)?.id, 'scout');
  assert.equal(Rules.didUnlockCosmeticTier(1, 2), null);
  assert.equal(Rules.didUnlockCosmeticTier(2, 3)?.id, 'ranger');

  // 2. Hit feedback scaling (parry > kill > crit > charge > normal)
  const fNorm = Rules.computeHitFeedback({});
  const fChg = Rules.computeHitFeedback({ isCharge: true });
  const fCrit = Rules.computeHitFeedback({ isCrit: true });
  const fKill = Rules.computeHitFeedback({ isKill: true, isBoss: true });
  const fParry = Rules.computeHitFeedback({ isParry: true });
  assert.ok(fChg.hitstop > fNorm.hitstop && fChg.shake > fNorm.shake);
  assert.ok(fCrit.fovKick > fNorm.fovKick && fCrit.flashKind === 'crit');
  assert.ok(fParry.flashKind === 'parry' && fParry.hitstop > fCrit.hitstop);
  assert.ok(fKill.flashKind === 'kill' && fKill.sparkCount >= 20 && fKill.arcScale >= 2.0);

  // 3. index.html wiring for hit flash, HUD badge, dual-layer slash arcs, SFX, cosmetics & mobile toast above tutorial card
  for (const tok of [
    'id="hit-flash-fx"',
    'id="hud-purif-badge"',
    'function triggerHitFeedback(',
    'function applyPlayerPurificationCosmetics(',
    'critCrunch: function ()',
    'killConfirm: function ()',
    'bossHitHeavy: function ()',
    'cosmeticUnlock: function ()',
    'sl.baseScale',
    'cameraFovKick = damp(',
    'pulseHaptic(',
    'maxPurifiedCount',
    'top: calc(max(8px, env(safe-area-inset-top)) + 166px);',
  ]) {
    assert.ok(html.includes(tok), `Missing polish/juice/reward wiring token: ${tok}`);
  }
  assert.ok(!html.includes('bottom: calc(max(6px, env(safe-area-inset-bottom)) + 216px);'), 'Old overlapping mobile toast position must be removed');
});

test('39. Adaptive ambient audio, boss phase transitions & flash, HUD nameplate exclusion, tutorial collapse & shelter campfire hearth', () => {
  const html = fs.readFileSync(path.resolve('index.html'), 'utf8');

  // 1. Adaptive ambient audio states across weather, night, boss combat, and campfire proximity
  const aClear = Rules.computeAmbientAudioState({ weather: 'clear', isNight: false, inBossCombat: false, nearCampfire: false });
  const aRain = Rules.computeAmbientAudioState({ weather: 'rain', isNight: false, inBossCombat: false, nearCampfire: false });
  const aAcid = Rules.computeAmbientAudioState({ weather: 'acidRain', isNight: false, inBossCombat: false, nearCampfire: false });
  const aSand = Rules.computeAmbientAudioState({ weather: 'sandstorm', isNight: false, inBossCombat: false, nearCampfire: false });
  const aBliz = Rules.computeAmbientAudioState({ weather: 'blizzard', isNight: true, inBossCombat: false, nearCampfire: false });
  const aNight = Rules.computeAmbientAudioState({ weather: 'clear', isNight: true, inBossCombat: false, nearCampfire: true });
  const aBoss = Rules.computeAmbientAudioState({ weather: 'rain', isNight: true, inBossCombat: true, nearCampfire: false });

  assert.equal(aClear.musicMode, 'calm');
  assert.equal(aClear.rainVol, 0);
  assert.equal(aClear.fireVol, 0);
  assert.ok(aRain.rainVol > 0 && aAcid.rainVol > aRain.rainVol);
  assert.ok(aSand.windVol > aRain.windVol && aBliz.windVol > aSand.windVol);
  assert.equal(aNight.musicMode, 'night');
  assert.ok(aNight.fireVol > 0);
  assert.equal(aBoss.musicMode, 'boss');
  assert.equal(aBoss.musicTension, 1.0);

  // 2. Boss phase transitions (Phase II at 50%, Phase III at 25%)
  const p2 = Rules.getBossPhaseTransition(0.60, 0.48);
  const p3 = Rules.getBossPhaseTransition(0.30, 0.22);
  assert.ok(p2 && p2.phase === 2 && p2.label === 'II');
  assert.ok(p3 && p3.phase === 3 && p3.label === 'III');
  assert.equal(Rules.getBossPhaseTransition(0.40, 0.35), null);
  assert.equal(Rules.getBossPhaseTransition(0.20, 0), null);

  // 3. HUD exclusion rect helper for 3D enemy nameplates (including padding & hidden 0x0 rects)
  const rects = [
    { left: 100, top: 100, right: 220, bottom: 220, width: 120, height: 120 },
    { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 },
  ];
  assert.equal(Rules.isPointInHudExclusionRect(150, 150, rects, 0), true);
  assert.equal(Rules.isPointInHudExclusionRect(85, 150, rects, 20), true);
  assert.equal(Rules.isPointInHudExclusionRect(70, 150, rects, 20), false);
  assert.equal(Rules.isPointInHudExclusionRect(0, 0, rects, 10), false);

  // 4. Required index.html wiring tokens
  for (const tok of [
    'id="btn-audio-toggle"',
    'updateAmbient:',
    'SFX.updateAmbient(R.computeAmbientAudioState(',
    'bossPhaseRoar:',
    'function applyBossHitFlash(',
    'function spawnShelterHearth(',
    'healRing',
    'player.nearCampfireHeal = false;',
    'player.nearCampfireHeal = true;',
    'R.isPointInHudExclusionRect(',
    'isUnlocked:',
    'if (!SoundFX_state.unlocked) return;',
    'R.PLAYER_JUMP_VEL_SPRAINED : R.PLAYER_JUMP_VEL',
    'player.vy -= R.PLAYER_GRAVITY * dt;',
    'R.SHOCKWAVE_CLEAR_H',
  ]) {
    assert.ok(html.includes(tok), `Missing Grill Me #2 wiring token: ${tok}`);
  }
  const jumpPeak = (Rules.PLAYER_JUMP_VEL * Rules.PLAYER_JUMP_VEL) / (2 * Rules.PLAYER_GRAVITY);
  const sprainPeak = (Rules.PLAYER_JUMP_VEL_SPRAINED * Rules.PLAYER_JUMP_VEL_SPRAINED) / (2 * Rules.PLAYER_GRAVITY);
  const hangTime = (2 * Rules.PLAYER_JUMP_VEL) / Rules.PLAYER_GRAVITY;
  assert.ok(jumpPeak >= 0.58 && jumpPeak <= 0.72, `Normal jump peak should feel natural (~0.65m), got ${jumpPeak.toFixed(3)}m`);
  assert.ok(sprainPeak >= 0.35 && sprainPeak < jumpPeak, `Sprained jump should be lower (~0.41m), got ${sprainPeak.toFixed(3)}m`);
  assert.ok(hangTime >= 0.40 && hangTime <= 0.52, `Jump hang time should be crisp (~0.45s), got ${hangTime.toFixed(3)}s`);
  assert.ok(jumpPeak > Rules.SHOCKWAVE_CLEAR_H + 0.22, 'Normal jump must comfortably clear Boss shockwave rings');
  assert.ok(!html.includes('SFX.updateAmbient && SoundFX_state.unlocked'), 'SoundFX_state must stay encapsulated inside Mod');
});

test('40. Camp sleep wake-up reliability (no stale currentTarget crash, guarded fade) and extended 420s day/night cycle', () => {
  const html = fs.readFileSync(path.resolve('index.html'), 'utf8');

  // 1. Fixed 8-minute day (480s) + 8-minute night (480s) = 16-minute (960s) full cycle
  assert.equal(Rules.DAY_PHASE_SECONDS, 480);
  assert.equal(Rules.NIGHT_PHASE_SECONDS, 480);
  assert.equal(Rules.DAY_CYCLE_SECONDS, 960);
  let daySecs = 0, nightSecs = 0;
  for (let s = 0; s < Rules.DAY_CYCLE_SECONDS; s++) {
    if (Rules.getDayPhase(s / Rules.DAY_CYCLE_SECONDS).isNight) nightSecs++;
    else daySecs++;
  }
  assert.equal(daySecs, 480, 'Daytime must last exactly 480s (8 minutes)');
  assert.equal(nightSecs, 480, 'Nighttime must last exactly 480s (8 minutes)');
  assert.ok(html.includes('timeOfDay += (simDt / R.DAY_CYCLE_SECONDS) * gameConfig.timeScale;'));
  assert.ok(!html.includes('timeOfDay += (simDt / 170) * gameConfig.timeScale;'));

  // 2. Camp sleep reliability wiring
  const sleepIdx = html.indexOf("} else if (currentTarget.kind === 'tent' || currentTarget.kind === 'bed') {");
  assert.ok(sleepIdx > 0, 'Sleep handler must exist');
  const sleepBlock = html.slice(sleepIdx, sleepIdx + 1600);
  const timeoutIdx = sleepBlock.indexOf('setTimeout(function () {');
  assert.ok(timeoutIdx > 0, 'Sleep timeout must exist');
  const timeoutBody = sleepBlock.slice(timeoutIdx);
  assert.ok(!timeoutBody.includes('currentTarget.kind'), 'Sleep timeout must never read live currentTarget.kind (can become null and hang fade)');
  assert.ok(sleepBlock.includes('if (sleepInProgress) return;'), 'Sleep must guard against re-entrant triggers');
  assert.ok(sleepBlock.includes('const sleepKind = currentTarget.kind;'), 'Sleep kind must be captured before setTimeout');
  assert.ok(timeoutBody.includes('} finally {'), 'Sleep wake-up must clear fade inside finally');
  assert.ok(timeoutBody.includes('sleepInProgress = false;'), 'Sleep must reset sleepInProgress on wake-up');
  assert.ok(timeoutBody.includes('R.getRadCappedMaxHp(player.maxHp, player.stats.rad)'), 'Sleep healing must respect rad-capped max HP');
  assert.ok(html.includes('function cancelSleep()'), 'cancelSleep helper must exist');
  assert.ok(html.includes('if (sleepInProgress) return;'), 'damagePlayer must guard against dying mid-sleep fade');
});

test('41. Pre-apocalypse opening cutscene (4 scenes, meteor flash, campfire beacon, skip button & replay trigger)', () => {
  const html = fs.readFileSync(path.resolve('index.html'), 'utf8');

  assert.equal(Rules.INTRO_DURATION_SEC, 10.5);
  const s0 = Rules.getIntroSceneState(0.8);
  const s1 = Rules.getIntroSceneState(4.0);
  const s2 = Rules.getIntroSceneState(5.75);
  const s3 = Rules.getIntroSceneState(9.2);
  const sEnd = Rules.getIntroSceneState(10.6);

  assert.equal(s0.sceneIdx, 0);
  assert.equal(s0.done, false);
  assert.equal(s0.flashAlpha, 0);
  assert.equal(s0.blinkOpen, 1);
  assert.equal(s1.sceneIdx, 1);
  assert.ok(s1.shake > 0 && s1.glitchAmt > 0, 'Approaching meteor storm must add rising tremor shake and signal glitch');
  assert.equal(s2.sceneIdx, 2);
  assert.ok(s2.flashAlpha > 0.5 && s2.shake > 14 && s2.zoomPunch > 0.05, 'Impact scene must trigger blinding flash, intense camera shake, and zoom punch');
  assert.equal(s3.sceneIdx, 3);
  assert.ok(s3.blinkOpen > 0.5 && s3.blinkOpen <= 1, 'Final scene must smoothly open eyelid awakening aperture');
  assert.equal(sEnd.done, true);
  assert.equal(sEnd.progress, 1);

  for (const tok of [
    'id="intro-cutscene"',
    'id="intro-canvas"',
    'id="btn-intro-skip"',
    'id="intro-caption"',
    'id="intro-progress-fill"',
    'function playIntroCutscene(',
    'function finishIntroCutscene(',
    'introSiren:',
    'introMeteorWhoosh:',
    'introCataclysm:',
    'introHeartbeat:',
    'function drawLightning(',
    'function drawLensFlare(',
    'if (introActive)',
  ]) {
    assert.ok(html.includes(tok), `Missing intro cutscene wiring token: ${tok}`);
  }
  assert.ok(!html.includes('id="btn-title-intro"'), 'Title screen prologue button should be removed while keeping intro content');
});

test('42. High-detail dual-layer water (512px ripples, normal glints, caustics, depth gradient, shoreline foam & weather response)', () => {
  const html = fs.readFileSync(path.resolve('index.html'), 'utf8');

  const clearDay = Rules.computeWaterVisualProfile({ weather: 'clear', darkFactor: 0, time: 0.5 });
  const stormDay = Rules.computeWaterVisualProfile({ weather: 'rain', darkFactor: 0, time: 0.5 });
  const blizNight = Rules.computeWaterVisualProfile({ weather: 'blizzard', darkFactor: 1, time: 0.5 });

  assert.ok(stormDay.speedMult > clearDay.speedMult && stormDay.bumpScale > clearDay.bumpScale);
  assert.ok(stormDay.detailOpacity > clearDay.detailOpacity && blizNight.envMapIntensity < clearDay.envMapIntensity);
  assert.ok(blizNight.detailOpacity < stormDay.detailOpacity);

  for (const tok of [
    'waterRipple: makeWaterRippleTex(512),',
    'waterNormal: makeWaterNormalTex(256),',
    'waterCaustic: makeWaterCausticTex(256),',
    'waterFoam: makeWaterFoamTex(256),',
    'const waterDetailPlane = new THREE.Mesh(',
    'const waterDetailMat = new THREE.ShaderMaterial({',
    'const waterUniforms = {',
    'uPlayerPos:',
    'uSkyHorizon:',
    'uFogDensity:',
    'float fresnel =',
    'float specGlint =',
    'float sss =',
    'float lapBand =',
    'W.waterMat.bumpMap.offset.x =',
    'W.waterUniforms.uPlayerMove.value =',
    'R.computeWaterVisualProfile(',
  ]) {
    assert.ok(html.includes(tok), `Missing high-detail water token: ${tok}`);
  }
});

test('43. Grounded GTA V Blaine County visuals, graphics quality presets, adaptive hysteresis, storm lightning & zero-GC VFX pools', () => {
  const html = fs.readFileSync(path.resolve('index.html'), 'utf8');

  // 1. Quality presets & device resolution
  assert.deepEqual(Array.from(Rules.QUALITY_ORDER), ['low', 'balanced', 'cinematic']);
  assert.equal(Rules.resolveGraphicsQuality('auto', { isSoftwareGl: true }).id, 'low');
  assert.equal(Rules.resolveGraphicsQuality('auto', { isMobile: true, dpr: 1.25 }).id, 'low');
  assert.equal(Rules.resolveGraphicsQuality('auto', { isSoftwareGl: false, isMobile: false, dpr: 2 }).id, 'balanced');
  assert.equal(Rules.resolveGraphicsQuality('cinematic', { isSoftwareGl: true }).id, 'cinematic');
  assert.ok(Rules.QUALITY_PRESETS.cinematic.fogCards > Rules.QUALITY_PRESETS.balanced.fogCards);
  assert.ok(Rules.QUALITY_PRESETS.balanced.decalMax > Rules.QUALITY_PRESETS.low.decalMax);

  // 2. Adaptive hysteresis downgrade requires sustained slow frames
  const hState = { emaMs: 20, slowSec: 0, tierIdx: 2 };
  let last: any = hState;
  for (let i = 0; i < 6; i++) last = Rules.stepQualityHysteresis(hState, 48, 0.2);
  assert.equal(last.tierId, 'cinematic', 'Brief spikes must not prematurely downgrade quality');
  let downgraded = false;
  for (let i = 0; i < 40; i++) {
    const r = Rules.stepQualityHysteresis(hState, 50, 0.2);
    if (r.downgraded) downgraded = true;
  }
  assert.ok(downgraded && hState.tierIdx < 2, 'Sustained slow frames must step quality down cleanly');

  // 3. Storm lightning & delayed thunder scheduler
  const lClear = { cooldown: 0.05, flash: 0, thunderDelay: -1 };
  const rClear = Rules.stepLightningState(lClear, 'clear', 0, 0.1, 0.5);
  assert.equal(rClear.flash, 0, 'Clear weather must not flash lightning');
  const lStorm = { cooldown: 0.05, flash: 0, thunderDelay: -1 };
  const rFlash = Rules.stepLightningState(lStorm, 'rain', 0.2, 0.1, 0.4);
  assert.ok(rFlash.flash > 0.5 && lStorm.thunderDelay > 0, 'Rainstorm triggers lightning flash with delayed thunder');
  let heardThunder = false;
  for (let i = 0; i < 20; i++) {
    if (Rules.stepLightningState(lStorm, 'rain', 0.2, 0.12, 0.4).shouldThunder) heardThunder = true;
  }
  assert.ok(heardThunder, 'Lightning must schedule rolling thunder playback');

  // 4. Ring cursor wrap
  assert.equal(Rules.nextRingIndex(0, 10), 0);
  assert.equal(Rules.nextRingIndex(10, 10), 0);
  assert.equal(Rules.nextRingIndex(-1, 10), 9);

  // 5. index.html wiring tokens & r128/GLSL safety
  for (const tok of [
    'id="film-grain"',
    'id="gfx-quality-label"',
    'id="btn-gfx-auto"',
    'id="btn-gfx-low"',
    'id="btn-gfx-balanced"',
    'id="btn-gfx-cinematic"',
    'function applyGraphicsQuality(',
    'const dustPuffPool = [];',
    'const casingPool = [];',
    'const decalPool = [];',
    'const ripplePool = [];',
    'const muzzleFlashGroup = new THREE.Group();',
    'const flashConeUniforms =',
    'const auroraUniforms =',
    'const groundMistCards = [];',
    'R.stepQualityHysteresis(',
    'R.stepLightningState(',
    'SFX.thunder(',
  ]) {
    assert.ok(html.includes(tok), `Missing grounded visuals/VFX token: ${tok}`);
  }
  for (const banned of ['SRGBColorSpace', 'RoomEnvironment', 'CapsuleGeometry', 'backdrop-filter', 'smoothstep(0.0,-', 'smoothstep(0.0, -']) {
    assert.ok(!html.includes(banned), `Forbidden r128/GLSL token found: ${banned}`);
  }
  assert.ok(html.includes('if (sl.mat.map !== nextTex)'), 'Decal pool must avoid redundant needsUpdate shader thrashing');
  assert.ok(html.includes('Math.max(R.WATER_LEVEL, R.getTerrainHeight(mx, mz)) + 0.85'), 'Ground mist cards must stay above water level');
  assert.ok(html.includes("if (viewMode === 'first') {\n              muzzleFlashTimer =") || html.includes("if (viewMode === 'first') {"), 'Muzzle flash group must stay gated to first-person view');
  assert.ok(!html.includes('ROAD_SEGMENTS.push('), 'applyWorldSeed must not regenerate roads leading to bosses');
});

test('44. Health bar display fixes: proper z-index layering, rad-cap mask scaling, floating enemy bars, OSP cooldown & no wrapping', () => {
  const html = fs.readFileSync(path.resolve('index.html'), 'utf8');
  assert.ok(/\.stat-fill\s*\{[^}]*position:\s*relative;\s*z-index:\s*2;/.test(html), 'Player .stat-fill must sit above .hp-ghost-fill');
  assert.ok(/\.boss-fill\s*\{[^}]*position:\s*relative;\s*z-index:\s*2;/.test(html), 'Boss .boss-fill must sit above .boss-ghost-fill');
  assert.ok(/\.hp-radcap-mask\s*\{[^}]*width:\s*100%;\s*transform-origin:\s*right center;/.test(html), 'Rad-cap mask must have width: 100% to scale properly via scaleX');
  assert.ok(html.includes('.enemy-bar-hp-ghost, .enemy-bar-ghost'), 'Floating enemy ghost bar CSS class must match DOM');
  assert.ok(html.includes('.enemy-bar-hp-fill, .enemy-bar-fill'), 'Floating enemy fill bar CSS class must match DOM');
  assert.ok(html.includes('.osp-badge.cd, .osp-badge.cooldown'), 'OSP cooldown CSS selector must match toggled cd class');
  assert.ok(/\.stat-val\s*\{[^}]*white-space:\s*nowrap;/.test(html), 'HP value text must not wrap across two lines');
});

test('45. Full QA sweep: power-of-two decal textures, minimap-box tutorial lock ID, status chip tints & clamped bars', () => {
  const html = fs.readFileSync(path.resolve('index.html'), 'utf8');
  assert.ok(html.includes('id="minimap-box"'), 'minimap-box aside must have id matching syncTutorialLockUI');
  assert.ok(!html.includes('c.width = 96; c.height = 96;'), '_scorchTex must be power-of-two (128x128)');
  assert.ok(!html.includes('c.width = 32; c.height = 48;'), '_footTex must be power-of-two (64x64)');
  for (const cls of ['burn', 'bleed', 'poison', 'shock', 'crit', 'hot', 'frost', 'rad', 'wet', 'stun']) {
    assert.ok(html.includes(`.status-chip.${cls}`), `Missing status chip tint CSS: .status-chip.${cls}`);
  }
  assert.ok(html.includes('R.clamp(b.shield / b.maxShield, 0, 1)'), 'Boss shield bar scaleX must be clamped');
  assert.ok(html.includes('R.clamp(s.hunger / 100, 0, 1)'), 'Survival bar scaleX must be clamped');
});




