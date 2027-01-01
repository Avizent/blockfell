import * as THREE from 'three';
import { World, BlockEntity, ChestEntity, FurnaceEntity, BrewEntity, SignEntity, TreeEntity, posKey, UNLOADED } from '../world/World';
import { ChunkManager } from '../world/ChunkManager';
import * as B from '../world/BlockRegistry';
import { SEA_LEVEL, TICKS_PER_SECOND, WORLD_HEIGHT, chunkKey, GAME_VERSION, SAVE_FORMAT, localIndex } from '../world/constants';
import { Player, MoveInput, Difficulty } from '../player/Player';
import { AABB, boxCollides } from '../player/PlayerPhysics';
import { PlayerInventory, Container, ARMOR_START, OFFHAND } from '../inventory/Inventory';
import { ItemStack, Slot, makeStack, cloneStack, stacksMatch, BAG_SLOTS } from '../inventory/ItemStack';
import { type Tune, STEPS, INST_KEYS, MEL_SEMI, BASS_SEMI, DRUM_KEYS, stepTicks, emptyTune, copyTune, tuneOfStack, tuneHasNotes } from '../inventory/tunes';
import { getItem, itemForBlock, maxStackOf } from '../inventory/ItemRegistry';
import { ScreenHandler } from '../inventory/ScreenHandler';
import { canInscribe, runeLevel, runeOffers } from '../inventory/Enchantments';
import { EntityManager } from '../entities/EntityManager';
import type { ItemEntity } from '../entities/Drops';
import { type Entity, EntityHost, lightToBrightness } from '../entities/Entity';
import { Mob, MOB_SPECS } from '../entities/Mob';
import type { MobType } from '../entities/mobModels';
import { DayNightSystem } from '../systems/DayNightSystem';
import { Progress } from '../systems/Progress';
import { PotionEffects } from '../systems/PotionEffects';
import { findChapelAltar, insideChapel, churchAltarNear, churchLacks, CHAPEL_MAX_CREDITS, CHAPEL_COOLDOWN, CHAPEL_HALO_TICKS, CHAPEL_SWIFT_TICKS } from '../world/Chapel';
import { type EffectId, EFFECT_BY_ID, effectOfItem, brewResult, BREW_FUEL_CHARGES, BREW_TICKS, SPLASH_RADIUS } from '../inventory/potions';
import type { WorldRecord, WorldExtra, GameRules } from '../systems/SaveManager';
import { DEFAULT_RULES } from '../systems/SaveManager';
import { type DimId, type Arrival, OVERWORLD } from '../world/dims';
import { LAVA_SEA } from '../world/Cinderdeep';
import { BIOME_CINDERDEEP, BIOME_STARHOLLOW, BIOME_SPORE, BIOME_SWAMP, BIOME_TAIGA } from '../world/BiomeSystem';
import { newestGenVersion, isWorldType } from '../world/generators';
import { WeatherSystem, WeatherKind } from '../systems/WeatherSystem';
import { Precipitation, PrecipSource, PRECIP_NONE, PRECIP_RAIN, PRECIP_SNOW } from '../render/Precipitation';
import { BIOME_DESERT, BIOME_BADLANDS, BIOME_SNOWY, BIOME_MOUNTAINS } from '../world/BiomeSystem';
import { raycast, RayHit } from '../interaction/VoxelRaycaster';
import { breakProgressPerTick, canHarvest } from '../interaction/BlockBreaking';
import { resolvePlacement, needsSupport, supportOk, partnerOf, lookFacing, faceFacing } from '../interaction/BlockPlacement';
import { SignRenderer } from '../render/SignRenderer';
import { TreeOrnaments } from '../render/TreeOrnaments';
import { SpawnerRenderer } from '../render/SpawnerRenderer';
import { SpawnerSystem } from './Spawners';
import { Painting, placePainting } from '../entities/Painting';
import { Boat, BOAT_HEIGHT, BOAT_WIDTH, BOAT_DRAFT, waterSurfaceAt } from '../entities/Boat';
import { Bobber, rollCatch } from '../entities/Fishing';
import { WanderingTrader } from '../entities/WanderingTrader';
import { CLAUS_EVERY } from '../entities/Claus';
import { Signals, isLauncher, isSender, isSignalPart } from './Signals';
import { Machines } from './Machines';
import { Battles } from './Battles';
import { Races } from './Races';
import { Quests } from './Quests';
import { Bee, HIVE_BEES, flowerNear } from '../entities/Bee';
import { Dolphin } from '../entities/Shore';
import { xpFor, MAX_LEVEL as WILD_MAX_LEVEL } from './Battle';
import { SAPLING_KIND, growTree } from '../world/Trees';
import { DragonTrader } from '../entities/DragonTrader';
import { findRoost } from '../world/Roost';
import { Hootlet, HOOTLET_FOOD } from '../entities/Hootlet';
import { Wildling, WILD_FOOD, WILD_INFO, WILD_KINDS, type WildKind } from '../entities/Wildling';
import { isCaptureOrb } from '../entities/Elements';
import { Axolotl, Guardian, isFishItem } from '../entities/Aquatic';
import { Fireworks, chargeOf, rocketTier } from './Fireworks';
import { FISH } from '../inventory/fish';
import { DYE_COLORS } from '../world/dyes';
import { FluidSystem, waterFlow } from '../world/Fluids';
import { Chunk } from '../world/Chunk';
import { FirstPerson } from '../render/FirstPerson';
import { BlockOutline, CrackOverlay, Particles, EffectKind } from '../render/Effects';
import { ui, pushChat, pushToast, Overlay } from '../ui/uiStore';
import type { EngineServices } from '../engine/services';
import { mulberry32, hash4 } from '../core/rng';
import { VillageManager, GIFT_FOOD } from './VillageManager';
import { Villager } from '../entities/Villager';
import { Sentinel } from '../entities/Sentinel';
import { MAP_ITEMS } from '../inventory/ItemRegistry';
import { compassName } from '../render/mapImage';
import { Hound, HOUND_FOOD, HOUND_TAMING_FOOD } from '../entities/Hound';
import { ELEMENT_NAME, type Element, WILD_ELEMENT } from '../entities/Elements';
import { Dragon, DRAGON_ARMOUR, DRAGON_ASK_LEVEL, DRAGON_LEVEL_XP, DRAGON_MAX_LEVEL, type DragonArmour, DRAGON_ELEMENTS, DRAGON_FOOD, DRAGON_TAMING_FOOD, YOUNG_TICKS } from '../entities/Dragon';
import { ArmourStand, STAND_HAND, STAND_HEIGHT, STAND_WIDTH } from '../entities/ArmourStand';
import { Ashboar, ASHBOAR_FOOD } from '../entities/Ashboar';
import { FarmAnimal, Sheep, Sporecap, FARM_FOOD, FARM_TYPES } from '../entities/FarmAnimal';
import { Fox, FOX_FOOD, FOX_TAMING_FOOD } from '../entities/Fox';
import { SnowPal } from '../entities/SnowPal';
import { Sledge, SLEDGE_WIDTH, SLEDGE_HEIGHT } from '../entities/Sledge';
import { Minecart } from '../entities/Minecart';
import { Swimmer } from '../entities/Aquatic';
import { UNNAMEABLE, NAME_TAG_MAX } from '../entities/Mob';
import { PlayerBody } from '../render/PlayerBody';
import { NAMES } from '../world/names';
import type { DyeColor } from '../world/dyes';
import { StarhollowSystem } from './StarhollowSystem';
import { ROOST, ARRIVAL } from '../world/Starhollow';
import type { Trade } from '../entities/Trades';
import type { VillagePlan } from '../world/Villages';

/** 2.6: ticks to wind a crossbow (a bow draws fully in 20). */
const CROSSBOW_LOAD = 25;
/** 2.24: how many grave chests are remembered at once. */
const GRAVE_MAX = 6;
/** 2.24: how many villagers can be companions at once. */
const VILLAGER_COMPANIONS = 2;
/** 2.24: creatures that can sit in a boat's bow: calm, small, not swimmers. */
const canSeatInBoat = (m: Mob): boolean =>
  m.alive && !m.removed && !m.spec.hostile && !m.rider && !m.cartSeat && m.cartCooldown <= 0 && m.width <= 0.95 && m.height <= 1.6 && !(m instanceof Swimmer);
const ORES = new Set<number>([B.COAL_ORE, B.IRON_ORE, B.RUNE_ORE]);
const HOTBAR_KEYS = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9'];

interface Breaking {
  x: number; y: number; z: number;
  block: number;
  progress: number;
}

/**
 * A running world session: owns the world, chunk streaming, player, inventory,
 * entities, time, and all per-tick gameplay rules. Rendering-side helpers
 * (hand, outline, cracks, particles) are driven from here too.
 */
const UNLIT_EFFECT: Partial<Record<EffectKind, true>> = { smoke: true, poof: true, splash: true, drip: true, ash: true, snow: true };
/** 2.2: the Starhollow's islands are lit by the stars: a cool, soft light everywhere. */
const STAR_AMBIENT = 0.6;
/** 2.0: the Cinderdeep is never pitch dark: a dull red glow from the lava sea everywhere. */
export const DEEP_AMBIENT = 0.44;
/** A standing or wall torch. */
const isTorchBlock = (id: number): boolean => id === B.TORCH || id === B.WALL_TORCH.n || id === B.WALL_TORCH.e || id === B.WALL_TORCH.s || id === B.WALL_TORCH.w;

/** 2.36: how far a sponge drinks, and how many blocks of water it holds. */
const SPONGE_REACH = 7, SPONGE_MAX = 65;
const SIDES: [number, number, number][] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

export class Game implements EntityHost, PrecipSource {
  readonly world: World;
  readonly chunks: ChunkManager;
  readonly player = new Player();
  readonly inventory = new PlayerInventory();
  readonly cursor: { stack: Slot } = { stack: null };
  readonly entities = new EntityManager();
  readonly dayNight = new DayNightSystem();
  readonly progress = new Progress();
  readonly craft2 = new Container(4);
  readonly craftOut2 = new Container(1);
  readonly craft3 = new Container(9);
  readonly craftOut3 = new Container(1);
  /** Rune Table slots: [item, shards]. */
  readonly runeSlots = new Container(2);
  readonly particles: Particles;
  readonly outline: BlockOutline;
  readonly crack: CrackOverlay;
  readonly hand: FirstPerson;
  record: WorldRecord;
  difficulty: Difficulty;
  rules: GameRules;
  tickCount = 0;
  started = false;
  paused = false;
  /** 2.24: grave chests holding a dead player's belongings, newest last. */
  graves: { x: number; y: number; z: number; dim: DimId }[] = [];
  /** 2.24: when a villager last spoke to the player (one line at a time, not a flood). */
  private lastSpeech = -1e9;

  target: RayHit | null = null;
  targetMob: Mob | null = null;
  /** 2.24: the creature riding on the player's back, if any. */
  carried: Mob | null = null;
  private breaking: Breaking | null = null;
  private breakDelay = 0;
  private useDelay = 0;
  private eatTicks = 0;
  private bowTicks = 0;
  /** 2.21: a shield in the off hand, raised with right-click, blocks frontal mob and arrow hits */
  private blocking = false;
  /** 2.6: ticks spent winding a crossbow; ticks until a spear can thrust again. */
  private crossTicks = 0;
  /** 2.8: how long the Trident has been held back for a throw. */
  private tridentTicks = 0;
  private spearCooldown = 0;
  private lastCharge = '0';
  private jumpTap = 0;
  private forwardTap = 0;
  private stepDist = 0;
  private scheduled = new Map<string, number>();
  furnaces = new Set<string>();
  /** 2.5: brewing stands with something to do. */
  private stands = new Set<string>();
  /** 2.5: the player's potion effects. */
  readonly potions = new PotionEffects();
  readonly fluids: FluidSystem;
  readonly villages: VillageManager;
  readonly weather = new WeatherSystem();
  private precip!: Precipitation;
  private precipCache = new Map<number, number>();
  /** Where the last bolt of lightning came down (tests and debugging). */
  lastStrike: { x: number; y: number; z: number; tick: number } | null = null;
  /** The villager whose trade screen is open. */
  tradeWith: Villager | null = null;
  /** Signs: boards and text drawn from their block entities. */
  readonly signs: SignRenderer;
  readonly treeOrnaments: TreeOrnaments;
  readonly spawners: SpawnerSystem;
  readonly spawnerFigures: SpawnerRenderer;
  /** The sign whose text is being edited. */
  signPos: { x: number; y: number; z: number } | null = null;
  /** The painting under the crosshair (nearer than any block). */
  targetPainting: Painting | null = null;
  /** The boat the player is sitting in (1.6). */
  riding: Boat | Mob | null = null;
  /** The boat under the crosshair. */
  targetBoat: Boat | null = null;
  /** 2.1: the armour stand under the crosshair, and how high up it the aim lands (blocks above its feet). */
  targetStand: ArmourStand | null = null;
  private targetStandAt = 0;
  /** The fishing float while a line is out. */
  bobber: Bobber | null = null;
  /** 2.10: rockets in the sky. */
  fireworks!: Fireworks;
  private readonly fishLine: THREE.Line;
  private readonly lineV = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  /** The player was sitting in a boat when the world was saved. */
  private rideOnLoad = false;
  /** Ticks spent asleep in a bed (0 = awake). */
  sleepTicks = 0;
  private sleepBed: { x: number; y: number; z: number } | null = null;
  screen: ScreenHandler | null = null;
  openPos: { x: number; y: number; z: number } | null = null;
  openKind: Overlay = null;
  creativeTab = 'building';
  private autosaveTimer = 0;
  private hudCache = '';
  private lastSelected = -1;
  private lastSelectedId = '';
  /** 2.14: ticks spent inside Powder Snow this time (0 = not in it). */
  private powderEntered = 0;
  private fovCurrent = 1;
  private hurtTilt = 0;
  private wasNight = false;
  private debugTimer = 0;
  private lastInvVersion = -1;
  private musicTimer = 0;
  saving = false;
  /** Scripted movement (benchmark / automated tests); overrides keyboard input. */
  autopilot: MoveInput | null = null;
  private readonly frustum = new THREE.Frustum();
  private readonly projView = new THREE.Matrix4();

  /** The dimension this session plays (1.10; the world may hold others). */
  readonly dim: DimId;
  /** 2.0: how the player came in (through a Deepgate, or back to the surface after dying below). */
  private arrival: Arrival | null;
  /** 2.0: set while the player is being carried to another dimension (the next save records it). */
  private leaving: DimId | null = null;
  /** 2.2: where the player will come out there (saved as their position, so the right chunks load first). */
  private leavingAt: { x: number; y: number; z: number } | null = null;
  /** 2.0: ticks spent standing in a Deepgate; when it fills up, the gate carries you away. */
  gateTicks = 0;
  /** 2.0: no travelling again straight after arriving. */
  private gateCooldown = 0;
  /** 2.2: is the gate being stood in a Stargate (rather than a Deepgate)? */
  gateStar = false;
  /** 2.2: the Starhollow's rules (only while playing there). */
  readonly star: StarhollowSystem | null;
  /** 2.2: ticks spent gliding (Starwings wear by one every second). */
  private glideTicks = 0;

  constructor(readonly engine: EngineServices, record: WorldRecord, deltas: Map<string, Map<number, number>>, extra: WorldExtra | undefined, dim: DimId = OVERWORLD, arrival: Arrival | null = null) {
    this.record = record;
    this.dim = dim;
    this.arrival = arrival;
    this.difficulty = record.difficulty;
    this.rules = { ...DEFAULT_RULES, ...record.rules };
    this.weather.load(record.weather);
    const r = engine.renderer;
    this.world = new World(record.seed, record.structures, dim === OVERWORLD ? record.genVersion ?? 1 : record.dims?.[dim]?.genVersion ?? newestGenVersion(dim), dim, isWorldType(record.worldType) ? record.worldType : 'default');
    for (const [k, v] of deltas) this.world.deltas.set(k, v);
    if (extra) {
      for (const [k, v] of extra.blockEntities) {
        this.world.blockEntities.set(k, v);
        if (v.type === 'furnace') this.furnaces.add(k);
        if (v.type === 'brewing') this.stands.add(k);
      }
    }
    this.chunks = new ChunkManager(this.world, engine.pool, r.materials, engine.options.renderDistance);
    this.fluids = new FluidSystem(this.world, (x, y, z, id, lava) => (lava ? this.burnOut(x, y, z) : this.washOut(x, y, z, id)));
    this.fluids.onReact = (x, y, z, formed) => this.onFluidsMeet(x, y, z, formed);
    this.spawners = new SpawnerSystem(this.world, this.entities, this);
    this.villages = new VillageManager(this);
    this.villages.load(extra?.villages);
    this.star = dim === 'starhollow' ? new StarhollowSystem(this) : null;
    // water the player changed keeps flowing when its chunk is loaded again; villages get their people
    this.chunks.onChunkLoaded = (c) => { this.wakeWater(c); this.wakeSwitches(c); this.villages.onChunkLoaded(c); this.spawners.scanChunk(c); };
    this.chunks.greedy = engine.options.greedyMeshing;
    r.scene.add(this.chunks.group);
    r.scene.add(this.entities.group);
    this.body = new PlayerBody(r.scene);
    this.particles = new Particles(r.scene);
    this.fireworks = new Fireworks({ particles: this.particles, sound: (n, x, y, z, v, pt) => this.sound(n, x, y, z, v, pt) , viewer: () => ({ x: this.player.x, y: this.player.eyeY, z: this.player.z }), rocketHits: (x, y, z) => this.rocketHits(x, y, z), rocketBurst: (x, y, z, d) => this.rocketBurst(x, y, z, d) });
    this.precip = new Precipitation(r.scene);
    this.signs = new SignRenderer(r.atlas);
    r.scene.add(this.signs.group);
    this.treeOrnaments = new TreeOrnaments();
    r.scene.add(this.treeOrnaments.group);
    this.spawnerFigures = new SpawnerRenderer();
    r.scene.add(this.spawnerFigures.group);
    this.outline = new BlockOutline(r.scene);
    this.crack = new CrackOverlay(r.scene, engine.models);
    this.hand = new FirstPerson(r.overlayScene, engine.models);
    {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(17 * 3), 3));
      this.fishLine = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0x1c1c1c }));
      this.fishLine.frustumCulled = false;
      this.fishLine.visible = false;
      r.scene.add(this.fishLine);
    }
    this.entities.simulationDistance = engine.options.simulationDistance * 16;
    this.entities.mobSpawning = this.rules.doMobSpawning;

    this.machines = new Machines(this);
    this.battles = new Battles(this);
    this.races = new Races(this);
    this.quests = new Quests(this);
    r.scene.add(this.races.group);
    this.signals = new Signals(this.world, (x, y, z, live, self) => { if (isLauncher(this.world.getBlock(x, y, z))) this.signalLauncher(x, y, z, live); else this.machines.onSignal(x, y, z, live, self); });
    this.world.events.on('blockChanged', (e) => this.onBlockChanged(e.x, e.y, e.z, e.old, e.id, e.cause));

    // ---- player state
    const p = this.player;
    p.gameMode = record.gameMode;
    if (record.player) {
      const s = record.player;
      p.setPosition(s.x, s.y, s.z);
      p.yaw = s.yaw; p.pitch = s.pitch;
      p.health = s.health; p.food = s.food; p.saturation = s.saturation; p.exhaustion = s.exhaustion;
      p.air = s.air; p.xpLevel = s.xpLevel; p.xpProgress = s.xpProgress; p.xpTotal = s.xpTotal;
      if (s.runeSeed !== undefined) p.runeSeed = s.runeSeed;
      p.name = typeof s.name === 'string' ? s.name.slice(0, NAME_TAG_MAX) : '';
      this.churchCredits = Math.max(0, Math.min(CHAPEL_MAX_CREDITS, Math.floor(Number(s.churchCredits) || 0)));
      this.churchWait = Math.max(0, Math.min(CHAPEL_COOLDOWN, Math.floor(Number(s.churchWait) || 0)));
      p.flying = s.flying && s.gameMode === 'creative';
      p.gameMode = s.gameMode;
      p.dead = s.dead;
      this.potions.load(s.effects);
      p.spawnX = s.spawn.x; p.spawnY = s.spawn.y; p.spawnZ = s.spawn.z;
      p.bed = s.bed ?? null;
      this.graves = (s.graves ?? []).slice(-GRAVE_MAX).map((g) => ({ x: g.x, y: g.y, z: g.z, dim: g.dim ?? OVERWORLD }));
      this.races.load(s.races);
      this.quests.load(s.quests);
      this.inventory.load(s.inventory);
      this.inventory.selected = s.selected;
      this.rideOnLoad = s.riding === true;
      this.started = true;
    } else {
      const sp = this.world.generator.findSpawn();
      p.spawnX = sp.x; p.spawnY = sp.y; p.spawnZ = sp.z;
      p.setPosition(sp.x, sp.y + 1, sp.z);
      p.yaw = Math.PI * 0.75;
    }
    // 2.0: arriving from another dimension: wait over the gate's spot (or the way home) until the land is ready
    if (arrival?.kind === 'gate') p.setPosition(arrival.x + 0.5, 72, arrival.z + 0.5);
    else if (arrival?.kind === 'respawn') {
      const b = p.bed;
      p.setPosition((b ? b.x : p.spawnX) + 0.5, (b ? b.y : p.spawnY) + 1, (b ? b.z : p.spawnZ) + 0.5);
    }
    p.onLanded = (d) => this.onLanded(d);
    this.dayNight.time = record.time;
    this.dayNight.day = record.day;
    this.progress.load(record.stats, record.advancements);
    this.progress.onGrant = (a) => {
      pushToast({ title: 'Advancement Made!', desc: a.title, icon: a.icon, kind: 'advancement' });
      this.engine.audio.play('levelup', undefined, undefined, undefined, 0.5, 1.3);
    };
    this.inventory.onChange = () => ui.set({ invVersion: this.inventory.version });
    if (extra?.entities) this.entities.load(extra.entities, this);
    this.wasNight = this.dayNight.isNight();
  }

  // ======================================================================= EntityHost
  get models() { return this.engine.models; }
  daylightFactor(): number { return this.dayNight.light.daylight; }
  weatherRain(): number { return this.weather.rain; }
  weatherThunder(): number { return this.weather.thunder; }
  isDay(): boolean { return !this.dayNight.isNight(); }
  brightnessAt(x: number, y: number, z: number): number {
    const l = this.world.getLight(Math.floor(x), Math.floor(y), Math.floor(z));
    const b = lightToBrightness(l, this.dayNight.light.daylight);
    return this.dim === 'cinderdeep' ? Math.max(DEEP_AMBIENT, b) : this.dim === 'starhollow' ? Math.max(STAR_AMBIENT, b) : b;
  }
  sound(name: string, x?: number, y?: number, z?: number, volume = 1, pitch = 1): void {
    this.engine.audio.play(name, x, y, z, volume, pitch);
  }
  /** Particles; the unlit kinds (smoke, splashes, drips) take the light where they appear, so smoke in a dark cave isn't white. */
  effect(kind: EffectKind, x: number, y: number, z: number, count: number): void {
    this.particles.effect(kind, x, y, z, count, UNLIT_EFFECT[kind] ? this.brightnessAt(x, y, z) : 1);
  }
  /** 2.13: an Axolotl has finished off a hostile creature: a short Mending boost for the player. */
  axolotlHelped(): void {
    this.potions.add('mending', 300);
    this.progress.grant('axolotl_ally');
    pushChat('The Axolotl finished it off! Mending for 15 seconds.');
  }
  giveItem(stack: ItemStack): number {
    const left = this.inventory.add(stack);
    const got = stack.count - left;
    if (got > 0) {
      if (stack.id === 'log') this.progress.grant('wood');
      if (stack.id === 'ink_sac') this.progress.grant('ink');
    }
    return left;
  }
  addXp(n: number): void {
    const before = this.player.xpLevel;
    this.player.addXp(n);
    if (this.player.xpLevel > before && this.player.xpLevel % 5 === 0) this.sound('levelup');
  }
  onMobKilled(type: string, byPlayer: boolean, mob?: Mob): void {
    if (!byPlayer) return;
    this.progress.add('mobs_killed');
    this.quests.killed(type);
    const m = type as MobType;
    if (MOB_SPECS[m]?.hostile) {
      this.progress.grant('kill');
      if (mob) this.villages.onHostileKilled(mob.x, mob.z);   // defending a village earns standing there
    }
    if (type === 'hollowdrake') this.star?.victory();
    if (type === 'gravewight') this.progress.grant('gravewight');
    if (mob instanceof Guardian) { this.progress.grant('guardian'); this.progress.add('guardians_defeated'); }
  }
  spawnItem(stack: ItemStack, x: number, y: number, z: number, vel?: [number, number, number]): void {
    this.entities.spawnItem(stack, x, y, z, vel);
  }
  spawnXp(value: number, x: number, y: number, z: number): void {
    this.entities.spawnXp(value, x, y, z);
  }
  spawnArrow(x: number, y: number, z: number, vx: number, vy: number, vz: number, fromPlayer: boolean, damage: number, shooter: Mob | null = null, flame = false): void {
    this.entities.spawnArrow(x, y, z, vx, vy, vz, fromPlayer, damage, shooter, flame);
  }
  spawnEmber(x: number, y: number, z: number, vx: number, vy: number, vz: number, shooter: Mob): void {
    this.entities.spawnEmber(x, y, z, vx, vy, vz, shooter);
  }
  timeOfDay(): number { return this.dayNight.timeOfDay; }
  villagePlan(id: string): VillagePlan | null { return this.villages.plan(id); }
  raidActive(id: string | null): boolean { return this.villages.raidActive(id); }
  isClaimed(x: number, y: number, z: number, by: import('../entities/Entity').Entity): boolean { return this.villages.isClaimed(x, y, z, by); }
  alertSentinels(x: number, z: number): void { this.villages.alertSentinels(x, z); }
  discount(id: string | null): number { return this.villages.discount(id); }
  // ---- village life (1.8)
  villageStanding(id: string | null): number { return this.villages.rep(id); }
  meetingPoint(id: string | null): { x: number; y: number; z: number } | null { return this.villages.meetingPoint(id); }
  folkHurt(m: Mob, villageId: string | null, killed: boolean): void { this.villages.onFolkHurt(m, villageId, killed); }
  villagerDied(v: Mob, byPlayer: boolean, killer: Mob | null): void { if (v instanceof Villager) this.villages.onVillagerDied(v, byPlayer, killer); }
  addVillageFood(id: string | null, n: number): void { this.villages.addFood(id, n); }
  villagerGrewUp(v: Mob): void {
    const p = this.player;
    if (v instanceof Villager && Math.hypot(v.x - p.x, v.z - p.z) < 64) pushChat(`${v.name} of ${this.villages.name(v.villageId)} has grown up.`);
  }

  // ---- companions
  private lastAttacked: { mob: Mob; tick: number } | null = null;
  private lastHurtBy: { mob: Mob; tick: number } | null = null;

  playerAttacked(mob: Mob): void {
    if (!mob.petOfPlayer) this.lastAttacked = { mob, tick: this.tickCount };
  }

  ownerFightTarget(): Mob | null {
    const ok = (e: { mob: Mob; tick: number } | null) => !!e && this.tickCount - e.tick < 300 && e.mob.alive && !e.mob.removed && !e.mob.spec.folk && !e.mob.petOfPlayer;
    if (ok(this.lastHurtBy)) return this.lastHurtBy!.mob;
    if (ok(this.lastAttacked)) return this.lastAttacked!.mob;
    return null;
  }

  petDied(pet: Mob): void {
    const melted = pet instanceof SnowPal;
    const what = melted ? 'melted' : 'died';
    pushChat(pet.nameTag ? `${pet.nameTag} (your ${pet.spec.name}) has ${what}.` : `Your ${pet.spec.name} has ${what}.`);
    if (!melted) this.progress.add('pets_lost');
  }

  // ---- 2.2
  spawnStarBolt(x: number, y: number, z: number, vx: number, vy: number, vz: number, shooter: Mob, damage: number): void {
    this.entities.spawnStarBolt(x, y, z, vx, vy, vz, shooter, damage);
  }
  drakeShieldHit(): void { this.star?.shieldHit(); }

  // ---- 2.1
  spawnMob(type: MobType, x: number, y: number, z: number): Mob {
    return this.entities.spawnMob(type, x, y, z, this);
  }

  animalBred(type: string): void {
    this.progress.add('animals_bred');
    if (type === 'ashboar') this.progress.grant('ashboar_breed');
    if ((FARM_TYPES as string[]).includes(type)) this.progress.grant('farm_baby');
    if (type === 'penguin') this.progress.grant('penguin');
  }

  // ---- 2.3
  heldItem(): string | null {
    return this.inventory.selectedStack?.id ?? null;
  }

  spawnSnowball(x: number, y: number, z: number, vx: number, vy: number, vz: number, shooter: Mob): void {
    this.entities.spawnSnowball(x, y, z, vx, vy, vz, shooter);
  }

  // ---- 2.17: Wildlings and the Creature Ledger
  wildSeen(kind: string): void {
    const info = WILD_INFO[kind as WildKind];
    if (!info) return;
    const first = !this.progress.stats[`seen_${kind}`];
    this.progress.add(`seen_${kind}`);
    if (first) pushChat(`Creature Ledger: you have spotted a ${info.name}! ${info.hint}`);
    if (WILD_KINDS.every((k) => (this.progress.stats[`seen_${k}`] ?? 0) > 0)) this.progress.grant('ledger_seen');
  }

  orbCaught(m: Mob): void {
    const k = m.mobType;
    this.progress.add(`caught_${k}`);
    this.progress.add('wildlings_caught');
    this.progress.grant('catch');
    if ((this.progress.stats[`seen_${k}`] ?? 0) === 0) this.progress.add(`seen_${k}`);
    pushChat(`Caught! The ${m.spec.name} is your companion now. ${WILD_INFO[k as WildKind].power}. Right-click it to make it stay or follow; an apple or carrot mends it.`);
    if (WILD_KINDS.every((q) => (this.progress.stats[`caught_${q}`] ?? 0) > 0)) this.progress.grant('ledger_full');
  }

  companionBoon(effectId: string, ticks: number): void {
    if (this.player.dead || !EFFECT_BY_ID[effectId]) return;
    this.potions.add(effectId as EffectId, ticks);
  }

  orbFailed(m: Mob): void {
    pushChat(`The ${m.spec.name} wriggled free of the orb! It works better on a creature that is hurt, or one you creep up on.`);
  }

  /** Throws a Capture Orb where the player is looking. */
  private throwOrb(slot: number, orbId = 'capture_orb'): void {
    const p = this.player;
    const [ex, ey, ez] = this.eye();
    const [dx, dy, dz] = this.lookDir();
    const speed = 1.4;
    this.entities.spawnOrb(ex + dx * 0.4, ey - 0.1 + dy * 0.4, ez + dz * 0.4, dx * speed + p.vx, dy * speed + (p.onGround ? 0 : p.vy * 0.5), dz * speed + p.vz, p.sneaking, orbId);
    this.sound('throw', p.x, p.eyeY, p.z, 0.5, 1.1);
    if (!p.creative) this.consume(slot);
    this.progress.add('orbs_thrown');
    this.useDelay = 12;
  }

  hootletWarn(owl: Mob, danger: Mob): void {
    const who = owl.nameTag ?? `Your ${owl.spec.name}`;
    pushChat(`${who} ${owl.mobType === 'parrot' ? 'squawks' : 'hoots'}: danger nearby! (${danger.spec.name})`);
  }

  foxGift(fox: Mob, item: string): void {
    const name = getItem(item).name.toLowerCase();
    const who = fox.nameTag ?? `Your ${fox.spec.name}`;
    pushChat(`${who} brought you ${/^[aeiou]/.test(name) ? 'an' : 'a'} ${name}!`);
  }

  damagePlayer(amount: number, source: { x: number; y: number; z: number; kind: string; mob?: Mob }): void {
    const p = this.player;
    if (source.mob && !p.creative && !p.dead) this.lastHurtBy = { mob: source.mob, tick: this.tickCount };
    if (p.creative || p.dead || p.invulnerable > 0 || amount <= 0) return;
    this.battles.interrupt();   // 2.40
    // 2.30: while the halo is up, or with a credit to spend, the blow is turned aside (the void and starvation still count)
    if (source.kind !== 'void' && source.kind !== 'starve') {
      if (this.churchHalo > 0) return;
      if (this.churchCredits > 0) {
        this.churchCredits--;
        this.churchHalo = CHAPEL_HALO_TICKS;
        this.potions.add('swiftness', CHAPEL_SWIFT_TICKS);
        pushChat(`The blow is turned aside by the chapel. You are unhurt for a moment and swift for a minute.${this.churchCredits ? ` ${this.churchCredits} credit${this.churchCredits === 1 ? '' : 's'} left.` : ''}`);
        this.sound('villager', p.x, p.y + 1, p.z, 0.6, 1.8);
        return;
      }
    }
    if ((source.kind === 'lava' || source.kind === 'burn' || source.kind === 'ember') && this.potions.has('emberward')) return;
    let dmg = amount;
    if (source.kind !== 'fall' && source.kind !== 'drown' && source.kind !== 'starve' && source.kind !== 'burn' && source.kind !== 'freeze') {
      const armor = this.inventory.armorPoints();
      dmg *= 1 - Math.min(20, armor) / 25;
      if (armor > 0) for (let i = 0; i < 4; i++) {
        if (this.inventory.get(ARMOR_START + i) && this.inventory.damageItem(ARMOR_START + i, Math.max(1, Math.floor(amount / 4)))) this.sound('tool_break');
      }
      if (source.kind !== 'cactus' && source.kind !== 'lava') {
        const dx = p.x - source.x, dz = p.z - source.z, l = Math.hypot(dx, dz) || 1;
        p.vx += (dx / l) * 0.4; p.vz += (dz / l) * 0.4; p.vy = Math.max(p.vy, 0.36);
      }
    }
    if (source.kind !== 'starve' && source.kind !== 'void') dmg *= 1 - this.protection(source.kind) * 0.04;
    if ((source.kind === 'lava' || source.kind === 'burn' || source.kind === 'ember') && this.hasCharm()) dmg *= 0.5;
    if (source.kind === 'mob' && source.mob && !source.mob.removed) {
      let th = 0;
      for (let i = 0; i < 4; i++) th += runeLevel(this.inventory.get(ARMOR_START + i), 'thorns');
      if (th > 0 && Math.random() < Math.min(0.9, th * 0.15)) {
        source.mob.hurt(1 + Math.floor(Math.random() * 3), this, 0, 0, true);
        this.progress.grant('thorned');
      }
    }
    // 2.21: a raised shield catches a hit from in front (mob or arrow); the shield takes the wear
    if (this.blocking && (source.kind === 'mob' || source.kind === 'arrow')) {
      const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
      const tx = source.x - p.x, tz = source.z - p.z, tl = Math.hypot(tx, tz) || 1;
      if ((fx * tx + fz * tz) / tl > 0.3) {
        dmg *= 0.2;
        if (this.inventory.damageItem(OFFHAND, Math.max(1, Math.round(amount / 2)))) this.sound('tool_break');
        this.sound('hurt', p.x, p.y + 1, p.z, 0.3, 1.4);
      }
    }
    p.health = Math.max(0, p.health - dmg);
    p.invulnerable = 10;
    p.hurtTime = 10;
    this.hurtTilt = 1;
    p.addExhaustion(0.1);
    this.progress.add('damage_taken', dmg);
    this.sound('hurt', p.x, p.y + 1, p.z, 0.7, 0.9 + Math.random() * 0.2);
    if (p.health <= 0) this.die(source.kind);
  }

  // ======================================================================= lifecycle
  /** 0..1 progress of the initial terrain around the player. */
  loadingProgress(): { ready: number; total: number } {
    const p = this.player;
    return this.chunks.readiness(p.x, p.z, Math.min(3, this.chunks.renderDistance));
  }

  /** Called once the spawn area is meshed: finalise spawn height, bonus chest. */
  begin(): void {
    const p = this.player;
    if (!this.started) {
      const x = Math.floor(p.spawnX), z = Math.floor(p.spawnZ);
      const top = this.world.highestSolid(x, z);
      if (top > 0) { p.spawnY = top + 1; p.setPosition(p.spawnX, top + 1, p.spawnZ); }
      if (this.record.bonusChest && !this.record.bonusChestPlaced) this.placeBonusChest(x, z);
      if (p.creative) this.giveCreativeStarter();
      this.started = true;
      pushChat(`Welcome to ${this.record.name}!`);
    }
    // 2.0: coming in through a Deepgate, or back on the surface after dying in the Cinderdeep
    const arr = this.arrival;
    this.arrival = null;
    if (arr?.kind === 'gate') this.arriveThroughGate(arr.x, arr.z, arr.gate === 'star');
    else if (arr?.kind === 'respawn') this.respawn();
    else if (arr?.kind === 'home') this.wakeAtHome(arr.note);
    else if (this.started && !p.dead && this.insideRock()) this.freeFromRock();
    if (p.dead) ui.set({ overlay: 'death' });
    // back into the boat the player was sitting in
    if (this.rideOnLoad && !p.dead) {
      let best: Boat | Mob | null = null, bd = 3;
      for (const b of this.entities.boats()) { const d = b.distanceTo(p.x, p.y - b.seat, p.z); if (d < bd) { bd = d; best = b; } }
      for (const e of this.entities.list) if (e instanceof Mob && e.rideable) { const d = e.distanceTo(p.x, p.y - e.seat, p.z); if (d < bd) { bd = d; best = e; } }
      if (best) this.mount(best, true);
    }
    this.rideOnLoad = false;
    this.pushHud(true);
  }

  private giveCreativeStarter(): void {
    const kit = ['grass', 'cobblestone', 'planks', 'log', 'glass', 'stone_bricks', 'torch', 'lumen', 'spawn_pig'];
    kit.forEach((id, i) => { if (!this.inventory.get(i)) this.inventory.slots[i] = makeStack(id, maxStackOf(id)); });
    this.inventory.changed();
  }

  private placeBonusChest(x: number, z: number): void {
    for (const [dx, dz] of [[2, 0], [-2, 0], [0, 2], [0, -2], [2, 2]]) {
      const cx = x + dx, cz = z + dz;
      const top = this.world.highestSolid(cx, cz);
      if (top < SEA_LEVEL - 1 || top > WORLD_HEIGHT - 3) continue;
      const y = top + 1;
      const here = this.world.getBlock(cx, y, cz);
      if (!B.getBlock(here).replaceable || B.IS_WATER[here]) continue;
      this.world.setBlock(cx, y, cz, B.CHEST[2], 'system');
      const items: Slot[] = new Array(27).fill(null);
      const loot: [string, number][] = [['log', 4], ['planks', 8], ['wooden_pickaxe', 1], ['wooden_axe', 1], ['apple', 3], ['stick', 4]];
      let i = 0;
      for (const [id, n] of loot) if (n > 0) items[(i++ * 5) % 27] = makeStack(id, n);
      this.world.blockEntities.set(posKey(cx, y, cz), { type: 'chest', items });
      // a torch-lit marker so the chest is easy to find
      const tx = cx + 1;
      if (B.getBlock(this.world.getBlock(tx, y, cz)).replaceable && B.IS_OPAQUE[this.world.getBlock(tx, y - 1, cz)]) this.world.setBlock(tx, y, cz, B.TORCH, 'system');
      this.record.bonusChestPlaced = true;
      return;
    }
  }

  dispose(): void {
    this.races.dispose();
    this.quests.dispose();
    this.chunks.dispose();
    this.entities.clear();
    this.entities.group.removeFromParent();
    this.particles.dispose();
    this.precip.dispose();
    this.engine.audio.stopWeather();
    this.outline.dispose();
    this.crack.dispose();
    this.hand.dispose();
    this.signs.dispose();
    this.treeOrnaments.dispose();
    this.spawnerFigures.dispose();
    this.spawnerFigures.group.removeFromParent();
    this.fishLine.removeFromParent();
    this.fishLine.geometry.dispose();
    (this.fishLine.material as THREE.Material).dispose();
    this.world.events.clear();
    // the Cinderdeep hid the sky and raised the ambient light: put them back for the title screen
    const r = this.engine.renderer;
    r.sky.group.visible = true;
    r.uniforms.uAmbient.value = 0.045;
    r.uniforms.uAmbientTint.value.setRGB(1, 1, 1);
  }

  // ======================================================================= save
  snapshot(): { record: WorldRecord; extra: WorldExtra } {
    const p = this.player;
    this.progress.stats.walk = (this.progress.stats.walk ?? 0) + p.statWalk; p.statWalk = 0;
    this.progress.stats.sprint = (this.progress.stats.sprint ?? 0) + p.statSprint; p.statSprint = 0;
    this.progress.stats.swim = (this.progress.stats.swim ?? 0) + p.statSwim; p.statSwim = 0;
    this.progress.stats.fly = (this.progress.stats.fly ?? 0) + p.statFly; p.statFly = 0;
    this.progress.stats.jumps = (this.progress.stats.jumps ?? 0) + p.statJumps; p.statJumps = 0;
    this.progress.stats.glide = (this.progress.stats.glide ?? 0) + Math.round(p.statGlide); p.statGlide = 0;
    // items sitting in a crafting grid or on the cursor are folded into the SAVED
    // copy of the inventory (live UI state is left untouched)
    const invCopy = new PlayerInventory();
    invCopy.load(this.inventory.toJSON());
    for (const s of [...this.craft2.slots, ...this.craft3.slots, ...this.runeSlots.slots, this.cursor.stack]) if (s) invCopy.add({ ...s });
    const rec: WorldRecord = {
      ...this.record,
      gameMode: p.gameMode,
      difficulty: this.difficulty,
      rules: { ...this.rules },
      lastPlayed: Date.now(),
      version: GAME_VERSION,
      time: this.dayNight.time,
      day: this.dayNight.day,
      weather: this.weather.save(),
      stats: { ...this.progress.stats },
      advancements: [...this.progress.done],
      player: {
        x: this.leavingAt?.x ?? p.x, y: this.leavingAt?.y ?? p.y, z: this.leavingAt?.z ?? p.z, yaw: p.yaw, pitch: p.pitch,
        health: p.health, food: p.food, saturation: p.saturation, exhaustion: p.exhaustion, air: p.air,
        xpLevel: p.xpLevel, xpProgress: p.xpProgress, xpTotal: p.xpTotal, runeSeed: p.runeSeed, name: p.name, churchCredits: this.churchCredits, churchWait: this.churchWait,
        flying: p.flying, gameMode: p.gameMode, dead: p.dead,
        spawn: { x: p.spawnX, y: p.spawnY, z: p.spawnZ },
        bed: p.bed,
        graves: this.graves.map((g) => ({ ...g })),
        races: this.races.best,
        quests: this.quests.save(),
        inventory: invCopy.toJSON(), selected: this.inventory.selected,
        riding: !!this.riding,
        effects: this.potions.save(),
        dim: this.leaving ?? this.dim,
      },
      format: SAVE_FORMAT,
    };
    this.record = rec;
    const extra: WorldExtra = {
      blockEntities: [...this.world.blockEntities.entries()],
      entities: this.entities.serialize(),
      villages: this.villages.save(),
    };
    return { record: rec, extra };
  }

  private savePromise: Promise<number> | null = null;

  /**
   * Persists the session. Concurrent callers share the running save and then run
   * one more so nothing changed during the first save is missed. Chunk keys whose
   * write failed are re-queued.
   */
  /** `urgent`: upload to Dropbox now (leaving the app); `quiet`: the save made on opening the world, which changes nothing worth uploading. */
  async save(opts: { urgent?: boolean; quiet?: boolean } = {}): Promise<number> {
    // a new world that is still loading has nothing to save yet; saving it now would
    // mark it as started and skip the spawn fix-up and starting items on the next load
    if (!this.started) return 0;
    while (this.savePromise) await this.savePromise.catch(() => 0);
    const run = async () => {
      const { record, extra } = this.snapshot();
      const saves = this.engine.saves;
      const dirty = [...this.world.dirtyDeltaChunks];
      this.world.dirtyDeltaChunks.clear();
      try {
        const n = await saves.putDeltas(record.id, this.dim, this.world.deltas, dirty);
        await saves.putExtra(record.id, this.dim, extra);
        await saves.putWorld(record);
        if (!opts.quiet) this.engine.worldSaved?.(record.id, !!opts.urgent);
        return n;
      } catch (e) {
        for (const k of dirty) this.world.dirtyDeltaChunks.add(k);
        console.error('Save failed', e);
        pushChat('Saving failed - your browser storage may be full');
        throw e;
      }
    };
    this.saving = true;
    this.savePromise = run();
    try {
      return await this.savePromise;
    } finally {
      this.savePromise = null;
      this.saving = false;
    }
  }

  // ======================================================================= inventory screens
  private returnTransientItems(): void {
    for (const grid of [this.craft2, this.craft3, this.runeSlots]) {
      for (let i = 0; i < grid.size; i++) {
        const s = grid.get(i);
        if (s) { const left = this.inventory.add(s); if (left > 0) this.dropStack({ ...s, count: left }); grid.slots[i] = null; }
      }
      grid.changed();
    }
    for (const out of [this.craftOut2, this.craftOut3]) { out.slots[0] = null; out.changed(); }
    if (this.cursor.stack) {
      const left = this.inventory.add(this.cursor.stack);
      if (left > 0) this.dropStack({ ...this.cursor.stack, count: left });
      this.cursor.stack = null;
    }
  }

  private makeHandler(): ScreenHandler {
    return new ScreenHandler(this.cursor, {
      onCraft: (r) => this.onCrafted(r),
      onFurnaceTake: (s, xp) => this.onFurnaceTake(s, xp),
      onDrop: (s) => { this.dropStack(s); this.progress.add('items_dropped', s.count); },
    });
  }

  private addPlayerSlots(h: ScreenHandler): void {
    h.addGroup('main', this.inventory, 9, 27);
    h.addGroup('hotbar', this.inventory, 0, 9);
  }

  openInventory(): void {
    if (this.player.creative) {
      const h = this.makeHandler();
      h.addGroup('armor', this.inventory, ARMOR_START, 4);
      h.addGroup('offhand', this.inventory, OFFHAND, 1);
      h.addCrafting(this.craft2, this.craftOut2, 2);
      this.addPlayerSlots(h);
      this.screen = h;
      this.openKind = 'creative';
    } else {
      const h = this.makeHandler();
      h.addCrafting(this.craft2, this.craftOut2, 2);
      h.addGroup('armor', this.inventory, ARMOR_START, 4);
      h.addGroup('offhand', this.inventory, OFFHAND, 1);
      this.addPlayerSlots(h);
      this.screen = h;
      this.openKind = 'inventory';
    }
    ui.set({ overlay: this.openKind });
  }

  openBlockUI(x: number, y: number, z: number, kind: 'crafting' | 'furnace' | 'chest' | 'runes' | 'brewing' | 'tree' | 'launcher' | 'collector'): void {
    const h = this.makeHandler();
    const key = posKey(x, y, z);
    if (kind === 'runes') {
      h.addGroup('rune_item', this.runeSlots, 0, 1);
      h.addGroup('rune_shards', this.runeSlots, 1, 1);
    } else if (kind === 'crafting') {
      h.addCrafting(this.craft3, this.craftOut3, 3);
    } else if (kind === 'chest') {
      let be = this.world.blockEntities.get(key) as ChestEntity | undefined;
      if (!be || be.type !== 'chest') { be = { type: 'chest', items: new Array(27).fill(null) }; this.world.blockEntities.set(key, be); }
      if (be.loot) {
        if (be.loot === 'dungeon') this.progress.grant('dungeon');
        if (be.loot === 'shrine') this.progress.grant('shrine');
        if (be.loot === 'mine') this.progress.grant('mine');
        if (be.loot === 'treasure') { this.progress.grant('treasure'); this.progress.add('treasures_dug'); pushChat('You dug up buried treasure!'); }
        this.fillLoot(be, x, y, z);
        delete be.loot;
      }
      const c = new Container(27);
      c.slots = be.items;
      h.addGroup('chest', c, 0, 27);
      this.sound('chest_open', x + 0.5, y + 0.5, z + 0.5, 0.6);
      this.progress.grant('chest');
    } else if (kind === 'launcher') {
      const c = new Container(9);
      c.slots = this.launcherAt(x, y, z).items;
      h.addGroup('chest', c, 0, 9);
      this.sound('chest_open', x + 0.5, y + 0.5, z + 0.5, 0.4, 1.4);
    } else if (kind === 'collector') {
      const c = new Container(5);
      c.slots = this.machines.collectorAt(x, y, z).items;
      h.addGroup('chest', c, 0, 5);
      this.sound('chest_open', x + 0.5, y + 0.5, z + 0.5, 0.4, 1.2);
    } else if (kind === 'tree') {
      // 2.27: a Christmas Tree's 28 ornament slots
      let be = this.world.blockEntities.get(key) as TreeEntity | undefined;
      if (!be || be.type !== 'tree') { be = { type: 'tree', items: new Array(28).fill(null) }; this.world.blockEntities.set(key, be); }
      const c = new Container(28);
      c.slots = be.items;
      h.addGroup('tree', c, 0, 28);
      this.sound('chest_open', x + 0.5, y + 0.5, z + 0.5, 0.6);
    } else if (kind === 'brewing') {
      let be = this.world.blockEntities.get(key) as BrewEntity | undefined;
      if (!be || be.type !== 'brewing') {
        be = { type: 'brewing', items: [null, null, null, null, null], fuel: 0, brewTime: 0 };
        this.world.blockEntities.set(key, be);
      }
      this.stands.add(key);
      const c = new Container(5);
      c.slots = be.items;
      h.addGroup('brew_bottle', c, 0, 3);
      h.addGroup('brew_ingredient', c, 3, 1);
      h.addGroup('brew_fuel', c, 4, 1);
      ui.set({ brew: { progress: be.brewTime / BREW_TICKS, fuel: be.fuel / BREW_FUEL_CHARGES } });
    } else {
      let be = this.world.blockEntities.get(key) as FurnaceEntity | undefined;
      if (!be || be.type !== 'furnace') {
        be = { type: 'furnace', items: [null, null, null], burnTime: 0, burnTotal: 0, cookTime: 0, xp: 0 };
        this.world.blockEntities.set(key, be);
        this.furnaces.add(key);
      }
      const c = new Container(3);
      c.slots = be.items;
      h.addGroup('furnace_in', c, 0, 1);
      h.addGroup('furnace_fuel', c, 1, 1);
      h.addGroup('furnace_out', c, 2, 1);
      const fe = be;
      h.furnaceXp = () => { const v = fe.xp; fe.xp = 0; return v; };
    }
    this.addPlayerSlots(h);
    this.screen = h;
    this.openPos = { x, y, z };
    this.openKind = kind;
    ui.set({ overlay: kind });
  }

  // ======================================================================= village life (1.8)
  /** A gift for a villager: food goes to the village store; it all raises the player's standing. */
  giveGift(v: Villager): void {
    const held = this.inventory.selectedStack;
    if (!held || !this.villages.gift(v, held.id)) return;
    const name = getItem(held.id).name;
    if (!this.player.creative) this.consume(this.inventory.selected);
    this.hand.swing();
    this.useDelay = 4;
    this.effect('heart', v.x, v.y + v.height + 0.3, v.z, 3);
    this.sound('villager_yes', v.x, v.y + v.height * 0.82, v.z, 0.6, v.isChild ? 1.5 : 1.15);
    pushChat(`${v.name} thanks you for the ${name.toLowerCase()}.`);
  }

  /**
   * Right-clicking with an explorer map looks at it. A map from the Creative
   * catalogue (not drawn yet) is drawn first, to the nearest place of its kind.
   */
  useMap(slot: number): void {
    const held = this.inventory.get(slot);
    if (!held) return;
    if (this.dim !== OVERWORLD) { pushChat('Maps only work on the surface'); return; }
    const kind = MAP_ITEMS[held.id];
    if (!held.map && kind === 'treasure' && this.world.genVersion < 8) { pushChat('Treasure is only buried in worlds made in 2.11 or later.'); return; }
    if (!held.map) {
      const p = this.player;
      const t = this.villages.findMapTarget(kind, p.x, p.z, null);
      if (!t) { pushChat(`There ${kind === 'village' ? 'are no other villages' : `are no ${kind}s`} near here to map.`); return; }
      held.map = t;
      this.inventory.changed();
      this.sound('page', p.x, p.eyeY, p.z, 0.6, 1);
    }
    this.mapSlot = slot;
    this.engine.openOverlay('map');
  }
  /** The hotbar slot of the map being looked at (map screen). */
  mapSlot = -1;

  /** Info card for the villager (or Sentinel) under the crosshair, and the compass of a held map. */
  private updateVillageUi(): void {
    const p = this.player;
    // ---- the info card: the villager (or Sentinel) within 8 blocks under the crosshair
    let card: import('../ui/uiStore').VillagerCard | null = null;
    if (!p.dead && ui.get().overlay === null) {
      const fx = -Math.sin(p.yaw) * Math.cos(p.pitch), fy = Math.sin(p.pitch), fz = -Math.cos(p.yaw) * Math.cos(p.pitch);
      const hit = this.entities.rayHitMob(p.x, p.eyeY, p.z, fx, fy, fz, 8);
      const blocked = hit && this.target && this.target.dist < hit.t;
      const m = hit && !blocked ? hit.mob : null;
      if (m instanceof Villager || m instanceof Sentinel) {
        const vid = m.villageId;
        const rep = this.villages.rep(vid);
        const st = this.villages.standing(vid);
        const village = vid ? this.villages.name(vid) : '';
        card = m instanceof Villager
          ? { name: m.name, title: m.title, activity: m.activity, village, standing: st.name, standingKey: st.key, rep, home: !!m.home, child: m.isChild }
          : { name: 'Sentinel', title: vid ? `Guardian of ${village}` : 'Guardian', activity: m.angry > 0 ? 'Angry with you' : 'On guard', village, standing: st.name, standingKey: st.key, rep, home: true, child: false };
      } else if (m instanceof Dragon) {   // 2.36
        const el = m.elementName;
        card = {
          name: m.nameTag ?? `${el} Dragon`,
          title: m.tamed ? `Level ${m.trainLevel} ${el}${m.trainLevel < DRAGON_MAX_LEVEL ? ` (${Math.floor(m.trainXp)}/${DRAGON_LEVEL_XP[m.trainLevel]})` : ' (master)'}` : m.anger > 0 ? 'Wild and angry!' : 'Wild',
          activity: `${m.isBaby ? 'Young. ' : ''}Health ${Math.ceil(m.health)}/${m.maxHealth}${m.armour ? `, ${m.armour} armour` : ''}${m.tamed ? m.sitting ? ', sitting' : ', following' : ''}`,
          village: '', standing: '', standingKey: 'neutral', rep: 0, home: true, child: false,
        };
      } else if (m instanceof Wildling) {   // 2.40
        const el = ELEMENT_NAME[WILD_ELEMENT[m.kind]];
        card = {
          name: m.nameTag ?? m.spec.name,
          title: `Level ${m.level} ${el}${!m.caught ? ', wild' : m.level < WILD_MAX_LEVEL ? ` (${m.xp}/${xpFor(m.level)})` : ' (champion)'}`,
          activity: `Health ${Math.ceil(m.health)}/${m.maxHealth}${m.caught ? (m.sitting ? ', staying' : ', following') : m.daze > 0 ? ', worn out' : ''}`,
          village: '', standing: '', standingKey: 'neutral', rep: 0, home: true, child: false,
        };
      }
    }
    const cur = ui.get().villagerCard;
    if (JSON.stringify(cur) !== JSON.stringify(card)) ui.set({ villagerCard: card });
    // ---- a held map: which way, how far, and whether you're there
    const held = this.inventory.selectedStack;
    let mh: import('../ui/uiStore').MapHud | null = null;
    if (held && MAP_ITEMS[held.id]) {
      const t = held.map;
      if (this.dim !== OVERWORLD) mh = { label: getItem(held.id).name, text: 'Maps only work on the surface', arrow: null, found: false };
      else if (!t) mh = { label: getItem(held.id).name, text: 'Not drawn yet: right-click to draw it', arrow: null, found: false };
      else {
        const dx = t.x + 0.5 - p.x, dz = t.z + 0.5 - p.z, dist = Math.hypot(dx, dz), dy = t.y - p.y;
        const label = t.kind === 'village' ? `Village of ${t.name ?? '?'}` : t.kind === 'dungeon' ? 'Dungeon' : t.kind === 'treasure' ? 'Buried treasure' : 'Ruin';
        const reached = dist < 5 && Math.abs(dy) < 4;
        if (reached && !t.found) {
          t.found = true;
          this.inventory.changed();
          pushChat(t.kind === 'village' ? `You have reached ${t.name}.` : `You found the ${t.kind} marked on your map!`);
          this.progress.grant('map');
          this.progress.add('maps_followed');
          this.sound('levelup', p.x, p.y, p.z, 0.5, 1.4);
        }
        let text: string;
        if (t.found && dist < 24) text = t.kind === 'village' ? 'You are here' : 'Found: this is the place';
        else if (dist < 6 && dy < -3) text = `Right below you: dig down about ${Math.round(-dy)} blocks`;
        else text = `${Math.round(dist)} blocks ${compassName(dx, dz)}${t.kind === 'dungeon' && dist < 40 ? `, ${Math.max(0, Math.round(-dy))} down` : ''}`;
        // the arrow: the target's direction relative to where the player is facing
        // (CSS turns clockwise: a target to the right of the view gives +90)
        const arrow = dist < 2 ? null : Math.round((((p.yaw - Math.atan2(-dx, -dz)) * 180) / Math.PI % 360 + 720) % 360);
        mh = { label, text, arrow, found: !!t.found };
      }
    }
    // 2.11: a held Weather Glass forecasts the weather
    if (held && held.id === 'weather_glass') {
      const label = 'Weather Glass';
      const w = this.weather;
      const mins = Math.max(1, Math.round(w.left / 1200));
      let text: string;
      if (this.dim !== OVERWORLD) text = 'The glass is still in this place';
      else if (!this.rules.doWeatherCycle) text = `${w.kind === 'clear' ? 'Clear' : w.kind === 'rain' ? 'Rain' : 'Storm'}: the weather is held (Weather Cycle is off)`;
      else if (w.kind === 'clear') text = w.left < 2400 ? `Clear, but the glass is falling: rain or a storm within about ${mins} min` : `Clear and steady for about ${mins} more min`;
      else if (w.kind === 'rain') text = `Rain, clearing in about ${mins} min`;
      else text = `Thunderstorm, easing in about ${mins} min`;
      mh = { label, text, arrow: null, found: false };
    }
    // 2.8.1: a held Spore Compass points at the nearest Spore Isle
    if (held && held.id === 'spore_compass') {
      const label = 'Spore Compass';
      if (this.dim !== OVERWORLD) mh = { label, text: 'The needle only works on the surface', arrow: null, found: false };
      else {
        const isle = (this.world.generator as unknown as { nearestIsle?: (x: number, z: number) => { x: number; z: number; r: number } | null }).nearestIsle?.(p.x, p.z) ?? null;
        if (!isle) mh = { label, text: this.world.genVersion < 7 ? 'This world has no Spore Isles (only new worlds do)' : 'No Spore Isle within about 3,500 blocks', arrow: null, found: false };
        else {
          const dx = isle.x + 0.5 - p.x, dz = isle.z + 0.5 - p.z, dist = Math.hypot(dx, dz);
          const text = dist < isle.r ? 'You are on a Spore Isle' : `${Math.round(Math.max(0, dist - isle.r))} blocks ${compassName(dx, dz)}`;
          const arrow = dist < isle.r ? null : Math.round((((p.yaw - Math.atan2(-dx, -dz)) * 180) / Math.PI % 360 + 720) % 360);
          mh = { label: 'Spore Isle', text, arrow, found: dist < isle.r };
        }
      }
    }
    const rc = this.races.hud();   // 2.41
    if (rc) mh = { label: rc.label, text: rc.text, arrow: Math.round((((p.yaw - Math.atan2(-(rc.x - p.x), -(rc.z - p.z))) * 180) / Math.PI % 360 + 720) % 360), found: false };
    const curM = ui.get().mapHud;
    if (JSON.stringify(curM) !== JSON.stringify(mh)) ui.set({ mapHud: mh });
  }

  /** Right-clicking a villager with a job opens its trades. */
  /** 2.24: a calm, small creature can be carried on the player's back. */
  canPiggyback(m: Mob): boolean {
    return m.alive && !m.removed && !m.spec.hostile && !m.rider && !m.saddled && !m.cartSeat && !m.carriedBy && !(m instanceof Swimmer) && !(m instanceof Villager) && m.width <= 1.0;
  }

  /** 2.24: lift a creature onto the player's back. Only one at a time. */
  pickUp(m: Mob): void {
    if (this.carried) this.putDown();
    this.carried = m;
    m.carriedBy = this.player;
    m.vx = m.vy = m.vz = 0;
    this.sound('click', m.x, m.y, m.z, 0.5, 1.2);
    pushChat(`You lift the ${m.spec.name} onto your back. Sneak and right-click to set it down.`);
  }

  /** 2.24: set the carried creature down on the ground beside the player. */
  putDown(): void {
    const m = this.carried;
    if (!m) return;
    const p = this.player;
    m.carriedBy = null;
    this.carried = null;
    const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
    m.setPos(p.x + fx * 1.1, p.y + 0.2, p.z + fz * 1.1);
    m.vy = 0.2;
    m.cartCooldown = 0;
    this.sound('click', m.x, m.y, m.z, 0.5, 0.9);
  }

  /** 2.24: keep the carried creature on the player's back each tick, and drop it if the carrier dies or it goes. */
  private updateCarry(): void {
    const m = this.carried;
    if (!m) return;
    if (!m.alive || m.removed) { m.carriedBy = null; this.carried = null; return; }
    const p = this.player;
    if (p.dead) { m.carriedBy = null; this.carried = null; return; }
    m.setPos(p.x + Math.sin(p.yaw) * 0.3, p.y + 0.95, p.z + Math.cos(p.yaw) * 0.3);
    m.yaw = p.yaw;
    m.vx = m.vy = m.vz = 0;
    m.onGround = true;
  }

  /** 2.24: a villager says a line, at most one every 200 ticks, when the player is near. */
  villagerSays(v: Mob, line: string): void {
    if (this.tickCount - this.lastSpeech < 200) return;
    const p = this.player;
    if (Math.hypot(v.x - p.x, v.z - p.z) > 12) return;
    this.lastSpeech = this.tickCount;
    pushChat(`${v instanceof Villager ? v.name : 'A villager'}: "${line}"`);
  }

  /** 2.24: sneak and use on an empty boat: a calm creature close by takes the bow seat; sneak and use again lets it out. */
  boatSeatTap(b: Boat): void {
    if (b.passengers.length) {
      const m = b.unseat();
      if (m) pushChat(`${m.spec.name} hops out of the boat.`);
      return;
    }
    let near: Mob | null = null, bd = 4;
    for (const m of this.entities.mobsNear(b.x, b.y, b.z, 4)) {
      if (!canSeatInBoat(m)) continue;
      const d = Math.hypot(m.x - b.x, m.z - b.z);
      if (d < bd) { bd = d; near = m; }
    }
    if (!near) { pushChat('Bring a calm creature or companion close to the boat, then sneak and use the boat to seat it in the bow.'); return; }
    b.takeSeat(near);
    this.sound('click', b.x, b.y, b.z, 0.5, 1.2);
    pushChat(`${near instanceof Villager ? near.name : near.spec.name} sits in the bow. Sneak and use the boat to let it out.`);
  }

  /** 2.27: a Candy Cane turns a villager into an elf (no job, gift offers). One cane is used. */
  villagerElfTap(v: Villager): void {
    if (v.isChild) { pushChat(`${v.name} is too young to be an elf.`); return; }
    if (v.variant === 'elf') { pushChat(`${v.name} is already an elf.`); return; }
    const slot = this.inventory.selected;
    v.becomeElf();
    if (!this.player.creative) this.consume(slot);
    this.sound('villager_yes', v.x, v.y + v.height * 0.82, v.z, 0.6, 1.3);
    pushChat(`${v.name} is an elf now. Sneak and use them to trade gifts.`);
  }

  /** 2.24: sneak and use on a villager with an empty hand: it joins you, then a second tap makes it stay or follow. */
  villagerCompanionTap(v: Villager): void {
    if (v.isChild) { pushChat(`${v.name} is too young to join you.`); return; }
    if (!v.companion) {
      const n = this.entities.list.filter((e) => e instanceof Villager && e.companion && e.alive && !e.removed).length;
      if (n >= VILLAGER_COMPANIONS) { pushChat(`You already have ${VILLAGER_COMPANIONS} villager companions.`); return; }
      v.becomeCompanion();
      this.sound('villager_yes', v.x, v.y + 1.6, v.z, 0.6, 1.1);
      pushChat(`${v.name} is your companion now. They follow you and fight creatures near you. Sneak and use to make them stay or follow.`);
      return;
    }
    v.toggleSit();
    this.sound('villager', v.x, v.y + 1.6, v.z, 0.5, 1.1);
    pushChat(v.sitting ? `${v.name} stays here.` : `${v.name} follows you.`);
  }

  openTrade(v: Villager): void {
    const h = this.makeHandler();
    this.addPlayerSlots(h);
    this.screen = h;
    this.openPos = null;
    this.openKind = 'trade';
    this.tradeWith = v;
    v.tradingWith = true;
    this.sound('villager', v.x, v.y + 1.6, v.z, 0.7, 1.1);
    ui.set({ overlay: 'trade' });
  }

  /**
   * What a trade costs the player, after the village's view of them (1.8): from 30%
   * less when Honoured to 30% more when Hostile - on Amber they pay and on goods the
   * villager buys alike.
   */
  tradeCost(v: Villager, t: Trade): { cost: [string, number]; cost2?: [string, number] } {
    const f = this.villages.priceFactor(v.villageId);
    const adj = (c: [string, number]): [string, number] => (f === 1 ? c : [c[0], Math.max(1, Math.round(c[1] * f))]);
    return { cost: adj(t.cost), cost2: t.cost2 ? adj(t.cost2) : undefined };
  }

  canTrade(v: Villager, i: number): boolean {
    const t = v.trades[i];
    if (!t || t.uses >= t.maxUses) return false;
    if (this.player.creative) return true;
    const { cost, cost2 } = this.tradeCost(v, t);
    return this.inventory.countItem(cost[0]) >= cost[1] && (!cost2 || this.inventory.countItem(cost2[0]) >= cost2[1]);
  }

  /** Performs trade `i` once (or as many times as possible with `all`). Returns the number done. */
  trade(v: Villager, i: number, all = false): number {
    let done = 0;
    while (this.canTrade(v, i) && (all || done === 0) && done < 64) {
      const t = v.trades[i];
      const { cost, cost2 } = this.tradeCost(v, t);
      const stack: ItemStack = { id: t.result[0], count: t.result[1], ...(t.ench ? { ench: { ...t.ench } } : {}) };
      // a map is drawn as it is sold: to the nearest place this village hasn't mapped yet
      const mapKind = MAP_ITEMS[stack.id];
      if (mapKind) {
        if (mapKind === 'treasure' && this.world.genVersion < 8) { pushChat(`${v.name} says no treasure is buried in this old world (only worlds made in 2.11 or later).`); break; }
        const plan = v.villageId ? this.villages.plan(v.villageId) : null;
        const target = this.villages.findMapTarget(mapKind, plan?.x ?? v.x, plan?.z ?? v.z, v.villageId);
        if (!target) {
          pushChat(`${v.name} doesn't know of any ${mapKind === 'village' ? 'other villages' : mapKind + 's'} near here.`);
          break;
        }
        stack.map = { ...target, name: target.name ?? this.villages.name(v.villageId) };
        this.villages.markMapped(v.villageId, target);
      }
      if (!this.player.creative) {
        this.inventory.consumeItem(cost[0], cost[1]);
        if (cost2) this.inventory.consumeItem(cost2[0], cost2[1]);
      }
      const left = this.inventory.add(stack);
      if (left > 0) this.dropStack({ ...stack, count: left });
      t.uses++;
      done++;
      const levelled = v.gainXp(t.xp);
      this.spawnXp(3 + Math.floor(Math.random() * 4), v.x, v.y + 1, v.z);
      if (levelled) { this.effect('happy', v.x, v.y + 2, v.z, 12); this.sound('levelup', v.x, v.y + 1, v.z, 0.6, 1.3); }
    }
    if (done) {
      this.progress.grant('trade');
      if (v instanceof DragonTrader) this.progress.grant('dragon_trader');
      else if (v instanceof WanderingTrader) this.progress.grant('trader');
      this.progress.add('trades', done);
      this.villages.onTrade(v, done);
      this.sound('villager_yes', v.x, v.y + 1.6, v.z, 0.7, 1);
      this.inventory.changed();
    } else this.sound('villager_no', v.x, v.y + 1.6, v.z, 0.6, 1);
    return done;
  }

  closeScreen(): void {
    if (this.openKind === 'chest' && this.openPos) this.sound('chest_close', this.openPos.x + 0.5, this.openPos.y + 0.5, this.openPos.z + 0.5, 0.6);
    if (this.tradeWith) { this.tradeWith.tradingWith = false; this.tradeWith = null; }
    this.returnTransientItems();
    this.screen = null;
    this.openPos = null;
    this.openKind = null;
  }

  private fillLoot(be: ChestEntity, x: number, y: number, z: number): void {
    const rng = mulberry32(hash4(this.world.seed, x, y, z));
    if (be.loot === 'dungeon') { this.fillDungeonLoot(be, rng); return; }
    if (be.loot === 'shrine') { this.fillShrineLoot(be, rng); return; }
    if (be.loot === 'starfall') { this.fillStarfallLoot(be, rng); return; }
    if (be.loot === 'ruin_star') { this.fillRuinStarLoot(be, rng); return; }
    if (be.loot === 'treasure') { this.fillTreasureLoot(be, rng); return; }
    if (be.loot === 'roost') { this.fillRoostLoot(be, rng); return; }
    if (be.loot === 'mine') { this.fillMineLoot(be, rng); return; }
    if (be.loot === 'delve') { this.fillDelveLoot(be, rng); return; }
    const table: [string, number, number, number][] = be.loot === 'village' ? [
      ['bread', 1, 4, 0.7], ['wheat', 2, 8, 0.5], ['wheat_seeds', 2, 6, 0.5], ['carrot', 1, 5, 0.5], ['apple', 1, 3, 0.4],
      ['amber', 1, 3, 0.45], ['torch', 2, 6, 0.4], ['iron_ingot', 1, 2, 0.2], ['stone_hoe', 1, 1, 0.15], ['bone_meal', 2, 6, 0.3],
      ['wool', 1, 3, 0.25], ['coal', 1, 4, 0.3],
    ] : [
      ['coal', 2, 8, 0.7], ['iron_ingot', 1, 3, 0.45], ['raw_iron', 1, 4, 0.5], ['apple', 1, 3, 0.5],
      ['torch', 2, 6, 0.5], ['bone', 1, 4, 0.4], ['string', 1, 3, 0.35], ['arrow', 4, 8, 0.3],
      ['leather', 1, 3, 0.3], ['bow', 1, 1, 0.12], ['iron_pickaxe', 1, 1, 0.06], ['stone_sword', 1, 1, 0.2],
      ['cooked_porkchop', 1, 3, 0.3], ['iron_helmet', 1, 1, 0.08], ['treasure_map', 1, 1, 0.08],
    ];
    for (const [id, a, b, chance] of table) {
      if (rng() > chance) continue;
      const slot = Math.floor(rng() * 27);
      if (be.items[slot]) continue;
      be.items[slot] = makeStack(id, a + Math.floor(rng() * (b - a + 1)));
    }
  }

  /** 2.11 buried treasure: amber, gold-bright gems, runes, a good tool, now and then a spare map. */
  private fillTreasureLoot(be: ChestEntity, rng: () => number): void {
    const put = (st: ItemStack) => {
      for (let tries = 0; tries < 12; tries++) {
        const slot = Math.floor(rng() * 27);
        if (be.items[slot]) continue;
        be.items[slot] = st;
        return;
      }
    };
    put(makeStack('amber', 6 + Math.floor(rng() * 10)));
    const table: [string, number, number, number][] = [
      ['iron_ingot', 2, 6, 0.7], ['rune_shard', 2, 6, 0.6], ['coal', 4, 10, 0.5], ['arrow', 8, 16, 0.4],
      ['bread', 2, 5, 0.5], ['bone_meal', 3, 8, 0.4], ['potato', 3, 8, 0.4], ['lumen', 1, 3, 0.3], ['feather', 2, 6, 0.4],
    ];
    for (const [id, a, b, chance] of table) if (rng() <= chance) put(makeStack(id, a + Math.floor(rng() * (b - a + 1))));
    const r = rng();
    if (r < 0.3) put({ ...makeStack('iron_pickaxe'), ench: { [rng() < 0.5 ? 'swift' : 'bounty']: 1 + Math.floor(rng() * 2) } });
    else if (r < 0.55) put({ ...makeStack('iron_sword'), ench: { keen: 1 + Math.floor(rng() * 2) } });
    else if (r < 0.75) put({ ...makeStack('bow'), ench: { might: 1 + Math.floor(rng() * 2) } });
    if (rng() < 0.2) put(makeStack('treasure_map'));
    if (rng() < 0.12) put(makeStack('moth_wings'));
  }

  /** 2.36 Dragon Roost chests: treats, gold and amber, now and then armour or - one time in five - an egg. */
  private fillRoostLoot(be: ChestEntity, rng: () => number): void {
    const put = (id: string, n: number) => {
      for (let tries = 0; tries < 12; tries++) { const i = Math.floor(rng() * 27); if (!be.items[i]) { be.items[i] = makeStack(id, n); return; } }
    };
    const some = (a: number, b: number) => a + Math.floor(rng() * (b - a + 1));
    put('amber', some(4, 10)); put('dragon_treat', some(2, 4));
    for (const [id, a, b, chance] of [['gold_ingot', 2, 5, 0.8], ['training_treat', 1, 2, 0.6], ['raw_beef', 3, 6, 0.6], ['bone', 3, 8, 0.6], ['rune_shard', 2, 5, 0.4], ['diamond', 1, 2, 0.25]] as [string, number, number, number][]) if (rng() < chance) put(id, some(a, b));
    if (rng() < 0.25) put('dragon_whistle', 1);
    if (rng() < 0.2) put('dragon_armour_iron', 1);
    if (rng() < 0.2) put(`dragon_egg_${DRAGON_ELEMENTS[some(0, DRAGON_ELEMENTS.length - 1)]}`, 1);
  }

  /** 2.15 mineshaft chests: what miners left behind - rails, a cart, tools, torches, and now and then a rune-carved find. */
  private fillMineLoot(be: ChestEntity, rng: () => number): void {
    const put = (st: ItemStack) => {
      for (let tries = 0; tries < 10; tries++) {
        const slot = Math.floor(rng() * 27);
        if (be.items[slot]) continue;
        be.items[slot] = st;
        return;
      }
    };
    const table: [string, number, number, number][] = [
      ['rail', 4, 12, 0.7], ['boost_rail', 2, 5, 0.3], ['station_rail', 1, 2, 0.2], ['coal', 3, 9, 0.7], ['torch', 4, 10, 0.6],
      ['raw_iron', 2, 6, 0.5], ['iron_ingot', 1, 4, 0.4], ['bread', 1, 4, 0.4], ['string', 2, 6, 0.4], ['bone_meal', 2, 6, 0.3],
      ['rune_shard', 1, 3, 0.4], ['amber', 2, 7, 0.4], ['minecart', 1, 1, 0.3], ['stone_pickaxe', 1, 1, 0.2], ['lumen', 1, 2, 0.15],
    ];
    for (const [id, a, b, chance] of table) if (rng() <= chance) put(makeStack(id, a + Math.floor(rng() * (b - a + 1))));
    const r = rng();
    const lvl = 1 + Math.floor(rng() * 2);
    if (r < 0.12) put({ ...makeStack('iron_pickaxe'), ench: { [rng() < 0.5 ? 'swift' : 'bounty']: lvl } });
    else if (r < 0.22) put({ ...makeStack('iron_sword'), ench: { flame: Math.min(2, lvl) } });
    else if (r < 0.30) put({ ...makeStack('iron_chestplate'), ench: { thorns: lvl } });
    else if (r < 0.36) put({ ...makeStack('fishing_rod'), ench: { lure: lvl } });
    if (!be.items.some((s) => s)) put(makeStack('coal', 4));
  }

  /** Dungeon chests: food, bones and string from the creatures, iron, a little treasure. */
  private fillDungeonLoot(be: ChestEntity, rng: () => number): void {
    const table: [string, number, number, number][] = [
      ['bread', 1, 3, 0.5], ['spoiled_flesh', 2, 5, 0.5], ['bone', 2, 6, 0.6], ['string', 2, 5, 0.5],
      ['coal', 3, 8, 0.5], ['iron_ingot', 1, 4, 0.5], ['wheat', 2, 5, 0.3], ['apple', 1, 3, 0.3],
      ['arrow', 6, 12, 0.35], ['bucket', 1, 1, 0.25], ['rune_shard', 1, 3, 0.35], ['amber', 2, 6, 0.4],
      ['bow', 1, 1, 0.15], ['iron_chestplate', 1, 1, 0.08], ['iron_helmet', 1, 1, 0.08],
    ];
    let filled = 0;
    const put = (st: ItemStack) => {
      for (let tries = 0; tries < 8; tries++) {
        const slot = Math.floor(rng() * 27);
        if (be.items[slot]) continue;
        be.items[slot] = st;
        filled++;
        return;
      }
    };
    for (const [id, a, b, chance] of table) if (rng() <= chance) put(makeStack(id, a + Math.floor(rng() * (b - a + 1))));
    // the prize: an iron tool or sword already carved with a rune
    const r = rng();
    if (r < 0.14) put({ ...makeStack('iron_pickaxe'), ench: { [rng() < 0.5 ? 'swift' : 'sturdy']: 1 + Math.floor(rng() * 2) } });
    else if (r < 0.28) put({ ...makeStack('iron_sword'), ench: { [rng() < 0.5 ? 'plunder' : 'keen']: 1 + Math.floor(rng() * 2) } });
    if (filled === 0) put(makeStack('bone', 3));
  }

  private onCrafted(r: ItemStack): void {
    this.progress.add('items_crafted', r.count);
    const g = (id: string) => this.progress.grant(id);
    if (r.id === 'planks') g('planks');
    if (r.id === 'crafting_table') g('table');
    if (r.id === 'wooden_pickaxe') g('pickaxe');
    if (r.id === 'stone_pickaxe') g('stone_pick');
    if (r.id === 'iron_pickaxe') g('iron_pick');
    if (r.id === 'furnace') g('furnace');
    if (r.id === 'brewing_stand') g('brew_stand');
    if (r.id === 'cinder_charm') g('charm');
    if (r.id.endsWith('_sword') || r.id.endsWith('_spear')) g('sword');
    if (r.id.endsWith('_wool') || r.id.endsWith('_dye')) g('dye');
    if (r.color !== undefined) g('dye_armour');
    this.sound('click', undefined, undefined, undefined, 0.3, 1.4);
  }

  private onFurnaceTake(s: ItemStack, xp: number): void {
    if (s.id === 'iron_ingot') this.progress.grant('iron');
    if (xp > 0) {
      const whole = Math.floor(xp) + (Math.random() < xp % 1 ? 1 : 0);
      if (whole > 0) this.addXp(whole);
    }
  }

  // ======================================================================= helpers
  private eye(): [number, number, number] {
    return [this.player.x, this.player.eyeY, this.player.z];
  }

  lookDir(): [number, number, number] {
    const p = this.player;
    const cp = Math.cos(p.pitch);
    return [-Math.sin(p.yaw) * cp, Math.sin(p.pitch), -Math.cos(p.yaw) * cp];
  }

  dropStack(stack: ItemStack): ItemEntity {
    const [ex, ey, ez] = this.eye();
    const [dx, dy, dz] = this.lookDir();
    return this.entities.spawnItem(stack, ex + dx * 0.3, ey - 0.3, ez + dz * 0.3, [dx * 0.3 + (Math.random() - 0.5) * 0.02, dy * 0.3 + 0.1, dz * 0.3 + (Math.random() - 0.5) * 0.02], 40);
  }

  scatter(stack: ItemStack, x: number, y: number, z: number): void {
    this.entities.spawnItem(stack, x, y, z, [(Math.random() - 0.5) * 0.4, 0.2 + Math.random() * 0.2, (Math.random() - 0.5) * 0.4], 40);
  }

  private reach(): number {
    return this.player.creative ? 5 : 4.5;
  }

  private schedule(x: number, y: number, z: number, delay: number): void {
    const k = posKey(x, y, z);
    const due = this.tickCount + delay;
    const cur = this.scheduled.get(k);
    if (cur === undefined || cur > due) this.scheduled.set(k, due);
  }

  private onBlockChanged(x: number, y: number, z: number, old: number, id: number, cause = 'player'): void {
    // neighbours may need to react (falling sand, plants/torches/doors losing support, water)
    this.schedule(x, y + 1, z, 2);
    this.schedule(x, y - 1, z, 2);
    this.schedule(x + 1, y, z, 2); this.schedule(x - 1, y, z, 2);
    this.schedule(x, y, z + 1, 2); this.schedule(x, y, z - 1, 2);
    this.fluids.onBlockChanged(x, y, z, this.tickCount);
    if (id === B.SPONGE || id === B.WET_SPONGE || B.IS_WATER[id]) this.checkSponges(x, y, z, id);
    if (isSignalPart(old) || isSignalPart(id)) this.signals.update(x, y, z, isSender(old) || isSender(id));
    if (old === B.RACE_POST && id !== old) this.races.postGone(x, y, z);
    if (B.COLLECTOR_DIR.has(id)) this.machines.collectorAt(x, y, z);
    if (id === B.SAND || id === B.GRAVEL) this.schedule(x, y, z, 2);
    if (id !== B.DEEPGATE && id !== B.STARGATE) this.checkGatesAround(x, y, z);
    if (B.GATE_RING.includes(id) && cause === 'player') this.lightWaitingTorch(x, y, z);
    if (B.getBlock(old).interact === 'furnace' && B.getBlock(id).interact !== 'furnace') this.furnaces.delete(posKey(x, y, z));
    if (B.getBlock(old).interact === 'sign' || B.getBlock(id).interact === 'sign') this.signs.refresh();
    if (id === B.SPAWNER || old === B.SPAWNER) this.spawners.onBlockChanged(x, y, z, old, id, cause);
    if (id === B.BELL || old === B.BELL) this.villages.onBlockChanged(x, y, z, old, id);
  }

  // ======================================================================= signals (2.37)
  signals!: Signals;
  machines!: Machines;
  battles!: Battles;
  races!: Races;
  quests!: Quests;
  // ---- 2.43: bees and dolphins
  raining(): boolean { return this.weather.rain > 0.3; }
  inBoat(): boolean { return this.riding instanceof Boat; }
  hiveFilled(x: number, y: number, z: number): void {
    const s = B.HIVE_STAGE[this.world.getBlock(x, y, z)];
    if (s >= 0 && s < 3) this.world.setBlock(x, y, z, B.BEE_HIVE[s + 1], 'growth');
  }
  private useHive(x: number, y: number, z: number): void {
    const p = this.player, s = B.HIVE_STAGE[this.world.getBlock(x, y, z)], slot = this.inventory.selected, held = this.inventory.selectedStack?.id, take = held === 'glass_bottle' || held === 'shears';
    if (!take) { pushChat(s === 3 ? 'The hive is full! Use a Glass Bottle for honey or Shears for honeycomb. Sneak, or the bees will mind.' : `The hive is ${['empty', 'a little full', 'more than half full'][s]}. Bees fill it when there are flowers near.`); return; }
    if (s < 3) { pushChat('There is not enough honey in there yet.'); return; }
    this.world.setBlock(x, y, z, B.BEE_HIVE[0], 'player');
    if (held === 'shears') { this.scatter(makeStack('honeycomb', 3), x + 0.5, y + 0.2, z + 0.5); if (!p.creative) this.inventory.damageItem(slot, 1); this.sound('place:wool', x + 0.5, y + 0.5, z + 0.5, 0.8, 1.4); }
    else { if (!p.creative) this.consume(slot); const h = makeStack('honey'), left = this.giveItem(h); if (left) this.scatter(h, x + 0.5, y + 0.2, z + 0.5); this.sound('bucket_fill', x + 0.5, y + 0.5, z + 0.5, 0.5, 0.8); }
    this.effect('drip', x + 0.5, y, z + 0.5, 8);
    if (p.sneaking) { this.progress.grant('honey'); return; }
    let n = 0;
    for (const m of this.entities.mobsNear(x + 0.5, y + 0.5, z + 0.5, 14)) if (m instanceof Bee) { m.enrage(); n++; }
    if (n && !p.creative) pushChat('The bees are cross! Sneak next time.');
  }
  /** A hive with flowers about it draws bees, up to three. */
  private tickHive(x: number, y: number, z: number): void {
    if (!this.isDay() || this.raining()) return;
    let n = 0;
    for (const e of this.entities.list) if (e instanceof Bee && !e.removed && e.home && e.home.x === x && e.home.y === y && e.home.z === z) n++;
    if (n >= HIVE_BEES || !flowerNear(this, { x, y, z }, 120)) return;
    const spot = [[0, -1, 0], [0, 1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]].find(([a, b, c]) => !B.IS_SOLID[this.world.getBlock(x + a, y + b, z + c)]);
    if (spot) (this.entities.spawnMob('bee', x + 0.5 + spot[0], y + 0.3 + spot[1], z + 0.5 + spot[2], this) as Bee).home = { x, y, z };
  }
  private tickEggs(x: number, y: number, z: number, id: number): void {
    if (Math.random() > 0.5) return;
    const s = B.TURTLE_EGGS.indexOf(id);
    if (s < 2) { this.world.setBlock(x, y, z, B.TURTLE_EGGS[s + 1], 'growth'); this.sound('break:glass', x + 0.5, y + 0.3, z + 0.5, 0.25, 1.8); return; }
    this.world.setBlock(x, y, z, B.AIR, 'growth');
    for (let i = 0; i < 2; i++) { const t = this.entities.spawnMob('turtle', x + 0.35 + i * 0.3, y + 0.05, z + 0.5, this) as FarmAnimal; t.makeBaby(); t.persistent = true; }
    this.effect('happy', x + 0.5, y + 0.4, z + 0.5, 10);
    if (Math.hypot(this.player.x - x, this.player.z - z) < 24) this.progress.grant('turtle');
  }
  private feedDolphin(m: Dolphin): void {
    const p = this.player, t = this.world.genVersion >= 8 && this.dim === OVERWORLD ? this.villages.findMapTarget('treasure', p.x, p.z, null) : null;
    if (t && Math.hypot(t.x - p.x, t.z - p.z) < 500) { m.guide = { x: t.x, z: t.z, left: 3600 }; pushChat('The dolphin chatters and turns its nose: follow it! Something is buried that way.'); return; }
    this.entities.spawnItem(makeStack(Math.random() < 0.6 ? 'tide_shard' : 'amber'), m.x, m.y + 0.6, m.z);
    pushChat('The dolphin dives, and comes up with something for you.');
  }
  dolphinThere(): void { this.progress.grant('dolphin'); this.sound('dolphin', this.player.x, this.player.y, this.player.z, 0.8, 1.3); pushChat('The dolphin circles: the treasure is close by, on the land or under the sand.'); }
  dragonEgg(first: string, second: string | null): void {
    this.progress.grant('dragon_breed');
    const n = (e: string) => e[0].toUpperCase() + e.slice(1);
    pushChat(second ? `Your dragons have laid an egg: part ${n(first)}, part ${n(second)}! Use it on the ground to hatch it.` : `Your dragons have laid a ${n(first)} Dragon Egg! Use it on the ground to hatch it.`);
  }
  holding(id: string): boolean { return this.inventory.selectedStack?.id === id; }
  solidAt(x: number, y: number, z: number): boolean { return B.IS_SOLID[this.world.getBlock(x, y, z)] === 1; }
  /** Buttons and plates that are down: when to look at them again. */
  private pressed = new Map<string, number>();

  private throwLever(x: number, y: number, z: number): void {
    const on = this.world.getBlock(x, y, z) === B.LEVER;
    this.sound('click', x + 0.5, y + 0.3, z + 0.5, 0.6, on ? 1.1 : 0.8);
    this.world.setBlock(x, y, z, on ? B.LEVER_ON : B.LEVER, 'player');
  }

  /** A button stays down for a second; a plate for as long as something stands on it. */
  private pressSwitch(x: number, y: number, z: number, up: number, down: number): void {
    this.pressed.set(posKey(x, y, z), this.tickCount + 20);
    if (this.world.getBlock(x, y, z) !== up) return;
    this.sound('click', x + 0.5, y + 0.1, z + 0.5, 0.5, 1.2);
    this.world.setBlock(x, y, z, down, 'player');
  }

  private tickSwitches(): void {
    const step = (e: { x: number; y: number; z: number }) => {
      const x = Math.floor(e.x), y = Math.floor(e.y + 0.02), z = Math.floor(e.z), id = this.world.getBlock(x, y, z);
      if ((id === B.PRESSURE_PLATE || id === B.PRESSURE_PLATE_ON) && e.y - y < 0.2) this.pressSwitch(x, y, z, B.PRESSURE_PLATE, B.PRESSURE_PLATE_ON);
    };
    if (!this.player.dead && !this.player.flying) step(this.player);
    if (this.tickCount % 4 === 0) for (const e of this.entities.list) if (e instanceof Mob && !e.removed) step(e);
    for (const [k, t] of this.pressed) {
      if (t > this.tickCount) continue;
      this.pressed.delete(k);
      const [x, y, z] = k.split(',').map(Number), id = this.world.getBlock(x, y, z);
      if (id !== B.STONE_BUTTON_ON && id !== B.PRESSURE_PLATE_ON) continue;
      this.sound('click', x + 0.5, y + 0.1, z + 0.5, 0.4, 0.9);
      this.world.setBlock(x, y, z, id === B.STONE_BUTTON_ON ? B.STONE_BUTTON : B.PRESSURE_PLATE, 'player');
    }
  }

  /** A Launcher's nine slots (kept as a small chest, so it saves and spills like one). */
  launcherAt(x: number, y: number, z: number): ChestEntity {
    const k = posKey(x, y, z);
    let be = this.world.blockEntities.get(k) as ChestEntity | undefined;
    if (!be || be.type !== 'chest') { be = { type: 'chest', items: new Array(9).fill(null) }; this.world.blockEntities.set(k, be); }
    return be;
  }

  /** The signal at a Launcher: it goes off as it arrives, and not again until it has gone and come back. */
  private signalLauncher(x: number, y: number, z: number, live: boolean): void {
    const be = this.launcherAt(x, y, z);
    if (!!be.live === live) return;
    be.live = live;
    if (live) this.fireLauncher(x, y, z);
  }

  /**
   * One shot from a Launcher: the first thing in it that isn't a Burst Charge. Sky Rockets and Fireworks go up
   * from the top (a Sky Rocket takes the first Burst Charge with it), arrows fly from the front, anything else drops out.
   */
  fireLauncher(x: number, y: number, z: number): void {
    const be = this.launcherAt(x, y, z), items = be.items;
    const i = items.findIndex((s) => s && !chargeOf(s.id));
    const f = B.getBlock(this.world.getBlock(x, y, z)).facing;
    if (i < 0 || !f) { this.sound('click', x + 0.5, y + 0.5, z + 0.5, 0.6, 1.5); return; }
    const take = (n: number): ItemStack => { const s = items[n]!; const one = { ...s, count: 1 }; if (--s.count <= 0) items[n] = null; return one; };
    const [dx, dz] = B.FACING_VEC[f], st = items[i]!, tier = rocketTier(st.id);
    if (tier || st.id === 'firework') {
      if (B.IS_SOLID[this.world.getBlock(x, y + 1, z)]) { this.sound('click', x + 0.5, y + 0.5, z + 0.5, 0.6, 1.5); return; }   // no way out
      take(i);
      if (tier) {
        const c = items.findIndex((s) => chargeOf(s?.id));
        this.fireworks.launchSky(x + 0.5, y + 1.1, z + 0.5, 0, c >= 0 ? chargeOf(take(c).id) : null, tier);
      } else this.fireworks.launch(x + 0.5, y + 1.1, z + 0.5);
      this.sound('rocket', x + 0.5, y + 1, z + 0.5, 0.7, 1);
      this.effect('smoke', x + 0.5, y + 1.1, z + 0.5, 6);
      this.progress.grant('launcher');
    } else if (st.id === 'arrow' || st.id === 'flame_arrow') {
      take(i);
      this.entities.spawnArrow(x + 0.5 + dx * 0.7, y + 0.5, z + 0.5 + dz * 0.7, dx * 2.2, 0.12, dz * 2.2, true, 2, null, st.id === 'flame_arrow');
      this.sound('bow', x + 0.5, y + 0.5, z + 0.5, 0.8, 0.9);
    } else {
      const e = this.entities.spawnItem(take(i), x + 0.5 + dx * 0.75, y + 0.4, z + 0.5 + dz * 0.75);
      if (e) { e.vx = dx * 0.2; e.vz = dz * 0.2; e.vy = 0.1; }
      this.sound('click', x + 0.5, y + 0.5, z + 0.5, 0.6, 1);
    }
    if (this.openKind === 'launcher') this.pushHud(true);
  }

  private soaking = false;
  /** 2.36: a dry sponge put down in water, or reached by water, drinks it up; a wet one steams dry in the Cinderdeep. */
  private checkSponges(x: number, y: number, z: number, id: number): void {
    if (this.soaking) return;
    if (id === B.WET_SPONGE) {
      if (this.dim !== 'cinderdeep') return;
      this.world.setBlock(x, y, z, B.SPONGE, 'player');
      this.effect('smoke', x + 0.5, y + 1, z + 0.5, 10);
      this.sound('fizz', x + 0.5, y + 0.5, z + 0.5, 0.5, 1.2);
    } else if (id === B.SPONGE) this.soak(x, y, z);
    else for (const [dx, dy, dz] of SIDES) if (this.world.getBlock(x + dx, y + dy, z + dz) === B.SPONGE) this.soak(x + dx, y + dy, z + dz);
  }

  /** Drinks up to SPONGE_MAX water blocks joined to the sponge, nearest first, no more than SPONGE_REACH steps away. */
  private soak(x: number, y: number, z: number): void {
    const w = this.world, seen = new Set([posKey(x, y, z)]);
    let edge: [number, number, number][] = [[x, y, z]];
    const drunk: [number, number, number][] = [];
    for (let step = 0; step < SPONGE_REACH && edge.length && drunk.length < SPONGE_MAX; step++) {
      const next: [number, number, number][] = [];
      for (const [cx, cy, cz] of edge) for (const [dx, dy, dz] of SIDES) {
        const nx = cx + dx, ny = cy + dy, nz = cz + dz, k = posKey(nx, ny, nz);
        if (seen.has(k) || drunk.length >= SPONGE_MAX) continue;
        seen.add(k);
        if (!B.IS_WATER[w.getBlock(nx, ny, nz)]) continue;
        drunk.push([nx, ny, nz]); next.push([nx, ny, nz]);
      }
      edge = next;
    }
    if (!drunk.length) return;
    this.soaking = true;      // (its own changes must not set it off again)
    for (const [bx, by, bz] of drunk) w.setBlock(bx, by, bz, B.AIR, 'player');
    w.setBlock(x, y, z, B.WET_SPONGE, 'player');
    this.soaking = false;
    this.sound('bucket_fill', x + 0.5, y + 0.5, z + 0.5, 0.8, 0.8);
    this.effect('splash', x + 0.5, y + 1, z + 0.5, 14);
    this.progress.grant('sponge');
  }

  private runScheduled(): void {
    if (this.scheduled.size === 0) return;
    const due: string[] = [];
    for (const [k, t] of this.scheduled) if (t <= this.tickCount) due.push(k);
    for (const k of due) {
      this.scheduled.delete(k);
      const [x, y, z] = k.split(',').map(Number);
      const b = this.world.getBlock(x, y, z);
      if (b === UNLOADED) continue;
      if (b === B.SAND || b === B.GRAVEL) {
        const below = this.world.getBlock(x, y - 1, z);
        if (y > 0 && below !== UNLOADED && (below === B.AIR || B.IS_WATER[below] || B.getBlock(below).replaceable && !B.IS_SOLID[below])) {
          this.world.setBlock(x, y, z, B.AIR, 'physics');
          this.world.setBlock(x, y - 1, z, b, 'physics');
          this.schedule(x, y - 1, z, 1);
        }
      } else if (needsSupport(b) && !supportOk(this.world, b, x, y, z)) {
        this.breakBlockAt(x, y, z, true, false);
      } else if (B.IS_FARMLAND(b)) {
        const above = this.world.getBlock(x, y + 1, z);
        if (above !== UNLOADED && B.IS_SOLID[above]) this.world.setBlock(x, y, z, B.DIRT, 'physics');
      }
    }
  }

  // ======================================================================= water
  /** Currents push the player along (toward weaker water and drops); falling water pushes down. */
  private pushByCurrent(): void {
    const p = this.player;
    let fx = 0, fz = 0, falling = false;
    for (const dy of [0, 1]) {
      const [x, z, f] = waterFlow(this.world, Math.floor(p.x), Math.floor(p.y + dy * 0.9), Math.floor(p.z));
      fx += x; fz += z; falling ||= f;
    }
    const l = Math.hypot(fx, fz);
    if (l > 0) { p.vx += (fx / l) * 0.014; p.vz += (fz / l) * 0.014; }
    if (falling && !this.engine.input.isDown('Space')) p.vy -= 0.02;
  }

  /** A plant or torch in the way of flowing water drops as an item. */
  private washOut(x: number, y: number, z: number, id: number): void {
    const def = B.getBlock(id);
    for (const d of def.drops) {
      if (d.chance !== undefined && Math.random() > d.chance) continue;
      const n = d.min + Math.floor(Math.random() * (d.max - d.min + 1));
      if (n > 0) this.entities.spawnItem({ id: d.item, count: n }, x + 0.5, y + 0.3, z + 0.5);
    }
  }

  /** A plant or torch in the way of lava burns up. */
  private burnOut(x: number, y: number, z: number): void {
    this.sound('fizz', x + 0.5, y + 0.5, z + 0.5, 0.4, 1.3);
    this.effect('smoke', x + 0.5, y + 0.4, z + 0.5, 4);
  }

  /** Lava and water met: a hiss, a puff of steam, and maybe an advancement. */
  private onFluidsMeet(x: number, y: number, z: number, formed: number): void {
    this.sound('fizz', x + 0.5, y + 0.5, z + 0.5, 0.7, 0.8 + Math.random() * 0.3);
    this.effect('smoke', x + 0.5, y + 1.05, z + 0.5, 8);
    const p = this.player;
    if (formed === B.CINDERSTONE && !p.dead && Math.hypot(p.x - x - 0.5, p.y - y, p.z - z - 0.5) < 12) this.progress.grant('cinder');
  }

  /**
   * Lava lakes near the player glow, pop and spit the odd ember: a few random
   * cells around the player are sampled every tick (cheap, and busier near lots of lava).
   */
  private tickLavaAmbience(): void {
    const p = this.player;
    for (let n = 0; n < 6; n++) {
      const x = Math.floor(p.x + (Math.random() - 0.5) * 24), z = Math.floor(p.z + (Math.random() - 0.5) * 24);
      const y = Math.floor(p.y + (Math.random() - 0.5) * 16);
      const id = this.world.getBlock(x, y, z);
      if (!B.IS_LAVA[id] || B.FLUID_LEVEL[id] !== 0 || this.world.getBlock(x, y + 1, z) !== B.AIR) continue;
      this.effect('flame', x + Math.random(), y + 1, z + Math.random(), 1);
      if (Math.random() < 0.15) this.sound('lava_pop', x + 0.5, y + 1, z + 0.5, 0.35, 0.8 + Math.random() * 0.4);
    }
    // the Cinderdeep groans now and then, and ash drifts in the air
    if (this.dim === 'cinderdeep') {
      if (Math.random() < 1 / 600) this.sound('deep_rumble', p.x + (Math.random() - 0.5) * 30, p.y - 6, p.z + (Math.random() - 0.5) * 30, 0.8, 0.8 + Math.random() * 0.4);
      if (this.tickCount % 3 === 0) this.effect('ash', p.x + (Math.random() - 0.5) * 20, p.y + (Math.random() - 0.3) * 10, p.z + (Math.random() - 0.5) * 20, 1);
    }
  }

  /** 2.39: buttons and plates left down, and Delay Blocks caught half way, when the world was last saved. */
  private wakeSwitches(c: Chunk): void {
    const d = this.world.deltas.get(chunkKey(c.cx, c.cz));
    if (!d) return;
    for (const [i, id] of d) {
      if (c.blocks[i] !== id) continue;
      const x = c.cx * 16 + (i & 15), z = c.cz * 16 + ((i >> 4) & 15), y = i >> 8;
      if (id === B.STONE_BUTTON_ON || id === B.PRESSURE_PLATE_ON) this.pressed.set(posKey(x, y, z), this.tickCount + 20);
      else if (B.DELAY_INFO.has(id)) this.machines.recheck(x, y, z);
    }
  }

  /** Re-schedules flowing water saved in a chunk's changes when the chunk loads. */
  private wakeWater(c: Chunk): void {
    const d = this.world.deltas.get(chunkKey(c.cx, c.cz));
    if (!d) return;
    for (const [i, id] of d) {
      if (!B.IS_FLUID[id] || c.blocks[i] !== id) continue;
      const x = c.cx * 16 + (i & 15), z = c.cz * 16 + ((i >> 4) & 15), y = i >> 8;
      this.fluids.schedule(x, y, z, this.tickCount, 10);
    }
    void localIndex;
  }

  // ======================================================================= doors and beds
  toggleDoor(x: number, y: number, z: number, bySignal = false): void {
    const id = this.world.getBlock(x, y, z);
    const d = B.getBlock(id);
    if (d.shape !== 'door' || !d.facing || !d.hinge || (d.variantOf === 'iron_door' && !bySignal)) return;
    const open = !d.open;
    const lowerY = d.half === 'lower' ? y : y - 1;
    this.world.setBlock(x, lowerY, z, B.doorId('lower', d.facing, open, d.hinge, d.variantOf!), 'player');
    if (B.getBlock(this.world.getBlock(x, lowerY + 1, z)).shape === 'door') this.world.setBlock(x, lowerY + 1, z, B.doorId('upper', d.facing, open, d.hinge, d.variantOf!), 'player');
    this.sound(open ? 'door_open' : 'door_close', x + 0.5, y + 0.5, z + 0.5, 0.7, 0.9 + Math.random() * 0.2);
  }

  /** Right-clicking a bed: set the respawn point and, at night, sleep until morning. */
  trySleep(x: number, y: number, z: number): void {
    const p = this.player;
    if (this.dim === 'cinderdeep') { pushChat('It is far too hot to sleep down here'); return; }
    if (this.dim === 'starhollow') { pushChat('There is no night to sleep through up here, only the stars'); return; }
    const id = this.world.getBlock(x, y, z);
    const d = B.getBlock(id);
    if (d.shape !== 'bed' || !d.facing) return;
    const [fx, fz] = B.FACING_VEC[d.facing];
    const foot = d.half === 'foot' ? { x, y, z } : { x: x - fx, y, z: z - fz };
    if (Math.hypot(foot.x + 0.5 - p.x, foot.z + 0.5 - p.z) > 4) { pushChat('You are too far away from the bed'); return; }
    const set = !p.bed || p.bed.x !== foot.x || p.bed.y !== foot.y || p.bed.z !== foot.z;
    p.bed = foot;
    if (set) pushChat('Respawn point set');
    if (!this.dayNight.isNight() && !this.weather.stormy) { pushChat('You can only sleep at night or during a thunderstorm'); return; }
    for (const e of this.entities.list) {
      if (e instanceof Mob && e.alive && e.spec.hostile && Math.hypot(e.x - p.x, e.z - p.z) < 8 && Math.abs(e.y - p.y) < 5) {
        pushChat('You may not rest now, there are monsters nearby');
        return;
      }
    }
    this.sleepTicks = 1;
    this.sleepBed = foot;
    const head = { x: foot.x + fx, z: foot.z + fz };
    p.setPosition((foot.x + head.x) / 2 + 0.5, y + 0.5625, (foot.z + head.z) / 2 + 0.5);
    p.yaw = Math.atan2(fx, fz);
    p.pitch = 0;
    this.breaking = null;
    this.engine.input.exitLock();
    ui.set({ overlay: 'sleep', sleep: 0 });
    this.progress.grant('sleep');
  }

  private tickSleep(): void {
    this.sleepTicks++;
    ui.set({ sleep: Math.min(1, this.sleepTicks / 80) });
    const bed = this.sleepBed;
    if (bed && B.getBlock(this.world.getBlock(bed.x, bed.y, bed.z)).shape !== 'bed') { this.wake(false); return; }
    if (this.sleepTicks >= 100) this.wake(true);
  }

  /** Leaves the bed; `morning` skips the night (after a full sleep). */
  wake(morning: boolean): void {
    if (this.sleepTicks === 0) return;
    this.sleepTicks = 0;
    const p = this.player;
    const bed = this.sleepBed;
    this.sleepBed = null;
    if (morning) {
      const dn = this.dayNight;
      dn.time = dn.time - dn.timeOfDay + 24000;
      dn.day++;
      this.wasNight = false;
      this.progress.grant('night');
      pushChat(`Good morning! Day ${dn.day + 1}`);
      // sleeping through the night (or a storm) also clears the weather
      if (this.weather.kind !== 'clear') this.weather.set('clear', undefined, true);
    }
    if (bed) {
      const spot = this.freeSpotNear(bed.x, bed.y, bed.z);
      p.setPosition(spot.x, spot.y, spot.z);
    }
    if (ui.get().overlay === 'sleep') ui.set({ overlay: null, sleep: 0 });
    this.engine.closeOverlay?.();
  }

  /** A standing spot next to (or on) a block: used when leaving a bed and respawning at one. */
  private freeSpotNear(x: number, y: number, z: number): { x: number; y: number; z: number } {
    const free = (ax: number, ay: number, az: number) =>
      !B.IS_SOLID[this.world.getBlock(ax, ay, az)] && !B.IS_SOLID[this.world.getBlock(ax, ay + 1, az)] &&
      B.IS_SOLID[this.world.getBlock(ax, ay - 1, az)] && this.world.getBlock(ax, ay, az) !== UNLOADED;
    for (const [dx, dz] of [[0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [-1, -1], [1, -1], [-1, 1], [0, 2], [2, 0], [0, -2], [-2, 0]]) {
      for (const dy of [0, 1, -1]) if (free(x + dx, y + dy, z + dz)) return { x: x + dx + 0.5, y: y + dy, z: z + dz + 0.5 };
    }
    return { x: x + 0.5, y: y + 0.5625, z: z + 0.5 };
  }

  // ======================================================================= tick
  tick(): void {
    if (this.paused || !this.started) return;
    this.tickCount++;
    const input = this.engine.input;
    const p = this.player;
    const inGame = ui.get().overlay === null;

    // ---- keys
    if (inGame) {
      for (let i = 0; i < 9; i++) if (input.consumePress(HOTBAR_KEYS[i])) this.select(i);
      const w = input.takeWheel();
      if (w !== 0) this.select((this.inventory.selected + (w > 0 ? 1 : -1) + 9) % 9);
      if (input.consumePress('KeyQ')) this.dropSelected(input.isDown('ControlLeft') || input.isDown('MetaLeft'));
      if (input.consumePress('KeyF')) this.swapOffhand();
      if (input.consumePress('KeyV')) this.cycleView();
    }

    // ---- movement
    const jumpDown = inGame && input.isDown('Space');
    // taps are taken from the key-press queue so quick double taps are never missed
    for (let n = input.consumePresses('Space'); n > 0 && inGame; n--) {
      if (p.creative && this.jumpTap > 0) { p.flying = !p.flying; if (p.flying) { p.vy = 0; p.gliding = false; } this.jumpTap = 0; }
      else if (this.canStartGlide()) { p.gliding = true; p.glideMoth = this.wingsId() === 'moth_wings'; this.glideTicks = 0; this.sound('glide', p.x, p.y + 1, p.z, 0.6, 1); this.jumpTap = input.touchMode ? 10 : 7; }
      else this.jumpTap = input.touchMode ? 10 : 7; // a thumb on glass double-taps a little slower than a finger on a key
    }
    this.tickGlide();
    for (let n = input.consumePresses('KeyW'); n > 0 && inGame; n--) {
      if (this.forwardTap > 0) p.sprinting = true;
      this.forwardTap = 7;
    }
    if (this.jumpTap > 0) this.jumpTap--;
    if (this.forwardTap > 0) this.forwardTap--;
    const move: MoveInput = {
      forward: inGame && !p.dead ? (input.isDown('KeyW') ? 1 : 0) - (input.isDown('KeyS') ? 1 : 0) : 0,
      strafe: inGame && !p.dead ? (input.isDown('KeyD') ? 1 : 0) - (input.isDown('KeyA') ? 1 : 0) : 0,
      jump: jumpDown && !p.dead,
      sneak: inGame && (input.isDown('ShiftLeft') || input.isDown('ShiftRight') || input.sneakLatch),
      sprint: inGame && (input.isDown('ControlLeft') || input.isDown('ControlRight')),
    };
    // the on-screen joystick gives analog movement (and sprints when pushed past its rim)
    const stick = input.stick;
    if (stick && inGame && !p.dead) {
      move.forward = stick.forward;
      move.strafe = stick.strafe;
      if (stick.sprint) move.sprint = true;
    }
    if (this.autopilot) Object.assign(move, this.autopilot);
    if (this.eatTicks > 0 || this.bowTicks > 0 || this.crossTicks > 0) { move.forward *= 0.2; move.strafe *= 0.2; move.sprint = false; p.sprinting = false; }
    if (this.carried) { move.forward *= 0.75; move.strafe *= 0.75; move.sprint = false; p.sprinting = false; }   // a load on your back slows you
    if (this.sleepTicks > 0) { move.forward = 0; move.strafe = 0; move.jump = false; move.sneak = false; move.sprint = false; }
    // ---- in a boat: W/S row, A/D turn, Shift (the Sneak button) climbs out
    if (this.riding && (this.riding.removed || p.dead || (this.riding instanceof Mob && !this.riding.alive))) this.dismount();
    // (Shift presses are taken every tick, so one made before climbing in can't throw you straight out)
    const shiftPress = input.consumePresses('ShiftLeft') + input.consumePresses('ShiftRight') > 0;
    if (this.riding && inGame && shiftPress) {
      this.getOff();
    } else if (this.riding instanceof Dragon && this.riding.landing && (this.riding.onGround || this.riding.inWater)) this.dismount();
    if (this.riding) {
      this.riding.control.forward = inGame ? move.forward : 0;
      this.riding.control.turn = inGame ? move.strafe : 0;
      if (this.riding instanceof Minecart) this.riding.riderYaw = p.yaw;
      else if (this.riding instanceof Mob) {
        const m = this.riding;
        m.riderYaw = p.yaw;
        m.control.jump = inGame && move.jump;
        m.control.lure = this.inventory.selectedStack?.id === 'ember_lure';
      }
    } else {
      const wasInWater = p.inWater;
      if (p.inWater && !p.flying && this.sleepTicks === 0) this.pushByCurrent();
      if (this.sleepTicks === 0) p.tickMovement(this.world, move);
      else { p.prevX = p.x; p.prevY = p.y; p.prevZ = p.z; }
      if (!wasInWater && p.inWater && p.vy < -0.3) { this.sound('splash', p.x, p.y, p.z, 0.5); this.effect('splash', p.x, p.y + 0.5, p.z, 12); }
      this.footsteps();
    }

    // ---- survival rules
    if (!p.dead) this.tickSurvival();
    this.tickPotions();
    this.tickStands();
    // ---- 2.2: the Starhollow's rules (the Hollowdrake, the Storm Bells, Drifters, the void)
    if (this.star && !p.dead) this.star.tick();

    // ---- interaction
    this.tickInteraction(inGame);

    // ---- world systems
    this.dayNight.tick(this.rules.doDaylightCycle);
    this.weather.tick(this.rules.doWeatherCycle);
    this.tickWeather();
    this.tickTrader();
    this.tickClaus();
    this.tickDragons();
    this.tickDragonTrader();
    this.tickRoost();
    this.tickChapel();
    this.tickMusic();
    this.entities.mobSpawning = this.rules.doMobSpawning;
    this.entities.tick(this);
    this.updateCarry();
    if (this.riding) this.carryRider();
    this.tickFishing();
    this.villages.tick();
    if (this.tickCount % 4 === 0) this.updateVillageUi();
    if (this.tickCount % 40 === 0) this.checkBiomeFeats();
    // the trade screen closes if the villager dies or you walk away
    const tw = this.tradeWith;
    if (tw && ui.get().overlay === 'trade' && (!tw.alive || tw.removed || tw.distanceTo(p.x, p.y, p.z) > 8)) this.engine.closeOverlay();
    this.tickFurnaces();
    this.runScheduled();
    this.fluids.tick(this.tickCount);
    if (this.tickCount % 20 === 0) this.checkGraves();
    if (this.tickCount % 6 === 0) this.fireplaceFx();
    this.spawners.tick();
    this.tickLavaAmbience();
    this.tickRandom();
    if (this.sleepTicks > 0) this.tickSleep();
    this.fireworks.tick();
    this.tickSwitches();
    this.machines.tick();
    this.battles.tick();
    this.races.tick();
    this.quests.tick();
    this.particles.tick((x, y, z) => B.IS_SOLID[this.world.getBlock(x, y, z)] === 1 && this.world.getBlock(x, y, z) !== UNLOADED);
    this.hand.tick(this.inventory.selectedStack);
    this.progress.add('play_time');
    if (p.hurtTime > 0) p.hurtTime--;
    if (p.invulnerable > 0) p.invulnerable--;

    // ---- milestones
    if (this.dim === OVERWORLD && p.y < 20) this.progress.grant('deep');
    if (this.dim === OVERWORLD && p.y > 105) this.progress.grant('summit');
    this.tickGate();
    const night = this.dayNight.isNight();
    if (this.wasNight && !night && !p.dead) this.progress.grant('night');
    this.wasNight = night;

    if (++this.autosaveTimer >= 60 * TICKS_PER_SECOND) {
      this.autosaveTimer = 0;
      void this.save();
    }
    if (++this.musicTimer >= 20) { this.musicTimer = 0; this.engine.audio.updateMusic(1, night, this.dim === 'cinderdeep' ? 'deep' : this.dim === 'starhollow' ? 'star' : false); }
    this.pushHud(false);
  }

  /** Hotbar slot chosen by tapping it (touch controls). */
  selectSlot(i: number): void {
    this.select(Math.max(0, Math.min(8, i)));
    this.pushHud(true);
  }

  /** Drops one of the held item (touch controls: long press on the hotbar). */
  /** Touch: drops one of the selected item (long press on the hotbar); returns what was dropped. */
  dropOne(): { item: ItemEntity; slot: number } | null {
    const slot = this.inventory.selected;
    const item = this.dropSelected(false);
    return item ? { item, slot } : null;
  }

  /** Touch: puts back an item dropped by a long press that turned out to be a quick tap
   *  (a slow frame let the long-press timer run before the lift was seen). */
  takeBackDrop(d: { item: ItemEntity; slot: number }): boolean {
    const e = d.item;
    if (e.removed || this.player.dead) return false;
    const cur = this.inventory.get(d.slot);
    if (cur && (!stacksMatch(cur, e.stack) || cur.count + e.stack.count > maxStackOf(cur.id))) return false;
    this.inventory.slots[d.slot] = cur ? { ...cur, count: cur.count + e.stack.count } : cloneStack(e.stack);
    this.inventory.changed();
    e.removed = true;
    this.progress.add('items_dropped', -e.stack.count);
    return true;
  }

  private select(i: number): void {
    if (i === this.inventory.selected) return;
    this.inventory.selected = i;
    this.breaking = null;
    this.eatTicks = 0;
    this.bowTicks = 0; this.tridentTicks = 0;
    this.inventory.changed();
  }

  private dropSelected(all: boolean): ItemEntity | null {
    const i = this.inventory.selected;
    const s = this.inventory.get(i);
    if (!s || this.player.dead) return null;
    const out = this.inventory.take(i, all ? s.count : 1);
    if (!out) return null;
    const e = this.dropStack(out);
    this.progress.add('items_dropped', out.count);
    this.hand.swing();
    return e;
  }

  private swapOffhand(): void {
    const i = this.inventory.selected;
    const a = this.inventory.get(i), b = this.inventory.get(OFFHAND);
    this.inventory.slots[i] = b;
    this.inventory.slots[OFFHAND] = a;
    this.inventory.changed();
  }

  private footsteps(): void {
    const p = this.player;
    if (!p.onGround || p.sneaking || p.flying || p.inWater) return;
    const d = p.walkDist - p.prevWalkDist;
    this.stepDist += d;
    if (this.stepDist > 1.1) {
      this.stepDist = 0;
      const b = this.world.getBlock(Math.floor(p.x), Math.floor(p.y - 0.2), Math.floor(p.z));
      if (b !== B.AIR && b !== UNLOADED) this.sound('step:' + B.getBlock(b).sound, p.x, p.y, p.z, 0.4, 0.9 + Math.random() * 0.2);
    }
  }

  private onLanded(dist: number): void {
    const p = this.player;
    this.progress.add('fall', dist * 100);
    const bx = Math.floor(p.x), by = Math.floor(p.y - 0.05), bz = Math.floor(p.z);
    const under = this.world.getBlock(bx, by, bz);
    if (B.IS_FARMLAND(under) && dist > 1 && !p.flying) this.world.setBlock(bx, by, bz, B.DIRT, 'player');
    // 2.10: Spring Pads: bounce (sneak to land softly instead); never any fall damage
    if (under === B.SPRING_PAD && !p.flying && !p.inWater) {
      if (!p.sneaking && dist > 0.2) {
        p.vy = Math.min(1.6, 0.46 + 0.2 * Math.sqrt(dist));
        p.onGround = false;
        this.sound('spring', p.x, p.y, p.z, 0.7, 0.9 + Math.random() * 0.3);
        this.effect('poof', p.x, p.y + 0.1, p.z, 3);
        this.progress.grant('bounce');
        this.progress.add('bounces');
      }
      return;
    }
    if (p.creative || p.inWater) return;
    if (this.potions.has('featherfall')) { if (dist > 3) this.effect('poof', p.x, p.y + 0.1, p.z, 6); return; }   // 2.9.1
    let dmg = Math.ceil(dist - 3);
    if (under === B.HAY_BALE) dmg = Math.floor(dmg * 0.2);
    if (dmg > 0) {
      this.sound('fall', p.x, p.y, p.z, 0.8);
      this.damagePlayer(dmg, { x: p.x, y: p.y, z: p.z, kind: 'fall' });
    }
  }

  private tickSurvival(): void {
    const p = this.player;
    if (p.creative) { p.air = 300; p.fireTicks = 0; return; }
    this.tickFire();
    this.tickFreeze();
    // cactus spines
    if (this.tickCount % 10 === 0) {
      const b = p.box, e = 0.02;
      const probe = new AABB(b.minX - e, b.minY - e, b.minZ - e, b.maxX + e, b.maxY, b.maxZ + e);
      let touching = false;
      for (let y = Math.floor(probe.minY); y <= Math.floor(probe.maxY) && !touching; y++) {
        for (let z = Math.floor(probe.minZ); z <= Math.floor(probe.maxZ) && !touching; z++) {
          for (let x = Math.floor(probe.minX); x <= Math.floor(probe.maxX) && !touching; x++) {
            if (this.world.getBlock(x, y, z) === B.CACTUS && probe.intersects(new AABB(x + 1 / 16, y, z + 1 / 16, x + 15 / 16, y + 1, z + 15 / 16))) touching = true;
          }
        }
      }
      if (touching) this.damagePlayer(1, { x: p.x, y: p.y, z: p.z, kind: 'cactus' });
    }
    // exhaustion -> saturation -> food
    if (p.exhaustion > 4) {
      p.exhaustion -= 4;
      if (p.saturation > 0) p.saturation = Math.max(0, p.saturation - 1);
      else if (this.difficulty !== 'peaceful') p.food = Math.max(0, p.food - 1);
    }
    if (this.difficulty === 'peaceful') {
      if (this.tickCount % 20 === 0 && p.health < 20) p.health = Math.min(20, p.health + 1);
      if (this.tickCount % 20 === 0 && p.food < 20) p.food++;
    } else if (p.food >= 18 && p.health < 20 && this.rules.naturalRegeneration) {
      if (++p.regenTimer >= 80) { p.regenTimer = 0; p.health = Math.min(20, p.health + 1); p.addExhaustion(6); }
    } else if (p.food <= 0) {
      if (++p.starveTimer >= 80) {
        p.starveTimer = 0;
        const floor = this.difficulty === 'easy' ? 10 : this.difficulty === 'normal' ? 1 : 0;
        if (p.health > floor) this.damagePlayer(1, { x: p.x, y: p.y, z: p.z, kind: 'starve' });
      }
    } else { p.regenTimer = 0; p.starveTimer = 0; }
    // air / drowning
    if (p.eyeInWater && this.tickCount % 20 === 0 && this.inventory.get(ARMOR_START)?.id === 'shell_cap') this.potions.add('deep_breath', 60);   // 2.43
    if (p.eyeInWater && !this.potions.has('deep_breath')) {
      p.air--;
      if (p.air <= -20) {
        p.air = 0;
        this.damagePlayer(2, { x: p.x, y: p.y, z: p.z, kind: 'drown' });
      }
    } else if (p.air < 300) p.air = Math.min(300, p.air + 4);
    if (p.y < -30) this.damagePlayer(4, { x: p.x, y: p.y, z: p.z, kind: 'void' });
  }

  /**
   * Lava: 2 hearts every half second (armour helps a little) and it sets you alight
   * for 15 seconds. Burning costs half a heart a second (armour doesn't help) until
   * it burns out or water or rain puts it out.
   */
  private tickFire(): void {
    const p = this.player;
    if (this.riding) return;
    if (this.potions.has('emberward')) { p.fireTicks = 0; return; }
    if (p.touchingLava) {
      p.fireTicks = this.hasCharm() ? 100 : 300;
      if (this.tickCount % 10 === 0) this.damagePlayer(4, { x: p.x, y: p.y, z: p.z, kind: 'lava' });
      if (this.tickCount % 6 === 0) this.sound('lava_pop', p.x, p.y + 0.5, p.z, 0.3, 1.2);
    } else if (p.fireTicks > 0) {
      if (p.inWater || p.eyeInWater || this.rainingOn(Math.floor(p.x), Math.floor(p.eyeY), Math.floor(p.z))) {
        p.fireTicks = 0;
        this.sound('fizz', p.x, p.y + 1, p.z, 0.6, 1.1);
        this.effect('smoke', p.x, p.y + 1, p.z, 8);
        return;
      }
      if (this.hasCharm() && p.fireTicks > 100) p.fireTicks = 100;   // the charm puts fire out sooner
      p.fireTicks--;
      if (p.fireTicks % 20 === 0) this.damagePlayer(1, { x: p.x, y: p.y, z: p.z, kind: 'burn' });
    }
  }

  /** 2.14: are Leather Boots worn (and not worn out)? They let you walk on Powder Snow. */
  wearingLeatherBoots(): boolean {
    const b = this.inventory.get(ARMOR_START + 3);
    return !!b && b.id === 'leather_boots' && (b.damage ?? 0) < (getItem(b.id).durability ?? 1) - 1;
  }

  /** 2.14: any worn leather piece keeps the cold out. */
  wearingLeather(): boolean {
    for (let i = 0; i < 4; i++) {
      const s = this.inventory.get(ARMOR_START + i);
      if (s && s.id.startsWith('leather_')) return true;
    }
    return false;
  }

  /**
   * Powder Snow: standing in it freezes you, 140 ticks to frozen solid, then half a heart every two
   * seconds (armour doesn't help). Any leather armour piece keeps you warm. You thaw twice as fast as you freeze.
   */
  private tickFreeze(): void {
    const p = this.player;
    p.powderWalker = this.wearingLeatherBoots() && !this.riding;
    if (p.inWeb) this.progress.grant('web');
    const inside = (p.inPowder || p.eyeInPowder) && !this.riding;
    if (inside) {
      if (this.powderEntered === 0) this.progress.grant('powder');
      this.powderEntered++;
      if (this.powderEntered % 20 === 0) this.progress.add('powder_seconds');
    } else this.powderEntered = 0;
    // standing on it in Leather Boots
    if (!inside && p.powderWalker && p.onGround && this.tickCount % 10 === 0) {
      const w = this.world;
      if (w.getBlock(Math.floor(p.x), Math.floor(p.y + 0.05) - 1, Math.floor(p.z)) === B.POWDER_SNOW) this.progress.grant('powder_boots');
    }
    if (inside && !this.wearingLeather()) {
      if (p.freeze < 140) p.freeze++;
      if (p.freeze === 140) this.progress.grant('frozen');
      if (p.freeze >= 140 && this.tickCount % 40 === 0) this.damagePlayer(1, { x: p.x, y: p.y, z: p.z, kind: 'freeze' });
    } else if (p.freeze > 0) p.freeze = Math.max(0, p.freeze - 2);
  }

  private die(kind: string): void {
    const p = this.player;
    p.dead = true;
    p.health = 0;
    p.fireTicks = 0;
    this.breaking = null;
    this.progress.add('deaths');
    const messages: Record<string, string> = {
      fall: 'You hit the ground too hard', mob: 'You were slain by a creature', arrow: 'You were shot by a Bone Archer',
      drown: 'You drowned', starve: 'You starved to death', void: 'You fell out of the world', cactus: 'You were pricked to death',
      lightning: 'You were struck by lightning', hound: 'You were mauled by a pack of Fellhounds',
      freeze: 'You froze to death in Powder Snow', beam: 'You were zapped by a Guardian', thorns: 'You were pricked by a Guardian\'s spines', blast: 'You were blown up by a Powderbug', lava: 'You sank into the lava', burn: 'You burned to death', ember: 'You were burned by a Smoulderer\'s ember',
    };
    const score = p.xpTotal;
    if (this.screen) this.closeScreen();
    if (!this.rules.keepInventory) {
      const stacks: ItemStack[] = [];
      for (let i = 0; i < this.inventory.size; i++) {
        const s = this.inventory.get(i);
        if (s) stacks.push(s);
        this.inventory.slots[i] = null;
      }
      // 2.24: a grave chest at the death spot keeps up to 27 stacks; the rest still scatter
      const spot = stacks.length ? this.graveSpot() : null;
      let rest = stacks;
      if (spot) {
        const kept = stacks.slice(0, 27);
        rest = stacks.slice(27);
        const cx = spot.x, cy = spot.y, cz = spot.z;
        this.world.setBlock(cx, cy, cz, B.CHEST[2], 'system');
        const items: Slot[] = [...kept, ...new Array(27 - kept.length).fill(null)];
        this.world.blockEntities.set(posKey(cx, cy, cz), { type: 'chest', items });
        this.world.setBlock(cx, cy + 1, cz, B.TORCH, 'system');
        this.graves.push({ x: cx, y: cy, z: cz, dim: this.dim });
        if (this.graves.length > GRAVE_MAX) this.graves.splice(0, this.graves.length - GRAVE_MAX);
        pushChat(`Your belongings are in a grave at ${cx}, ${cy}, ${cz}. The torch marks the chest.`);
      }
      for (const s of rest) this.scatter(s, p.x, p.y + 1, p.z);
      this.inventory.changed();
      const xp = Math.min(100, p.xpLevel * 7);
      if (xp > 0) this.spawnXp(xp, p.x, p.y + 1, p.z);
      p.xpLevel = 0; p.xpProgress = 0; p.xpTotal = 0;
    }
    this.engine.input.exitLock();
    ui.set({ overlay: 'death', deathMessage: messages[kind] ?? 'You died', score });
  }

  /** 2.9: a Powderbug pops. Hurts creatures and the player; breaks only soft natural blocks. */
  powderBlast(x: number, y: number, z: number, radius: number, source: Mob): void {
    const p = this.player;
    const SOFT = new Set<number>([B.DIRT, B.GRASS, B.SAND, B.RED_SAND, B.GRAVEL, B.SNOW, B.SNOWY_GRASS, B.SPORELOAM]);
    this.sound('blast', x, y, z, 1, 0.95 + Math.random() * 0.1);
    this.effect('poof', x, y + 0.3, z, 26);
    this.effect('smoke', x, y + 0.5, z, 18);
    this.effect('flame', x, y + 0.3, z, 10);
    const R = Math.ceil(radius);
    for (let dx = -R; dx <= R; dx++) for (let dy = -R; dy <= R; dy++) for (let dz = -R; dz <= R; dz++) {
      if (dx * dx + dy * dy + dz * dz > radius * radius) continue;
      const bx = Math.floor(x) + dx, by = Math.floor(y) + dy, bz = Math.floor(z) + dz;
      const id = this.world.getBlock(bx, by, bz);
      if (!SOFT.has(id) || Math.random() > 0.85) continue;
      this.world.setBlock(bx, by, bz, B.AIR, 'growth');
    }
    const scale = this.difficulty === 'easy' ? 0.6 : this.difficulty === 'hard' ? 1.3 : 1;
    const dp = Math.hypot(p.x - x, p.y + 0.9 - y, p.z - z);
    if (!p.dead && !p.creative && dp < radius + 1.5) this.damagePlayer(Math.max(1, (1 - dp / (radius + 1.5)) * 14 * scale), { x, y, z, kind: 'blast' });
    for (const m of this.entities.mobsNear(x, y, z, radius + 1.5)) {
      if (m === source || !m.alive) continue;
      const d = Math.hypot(m.x - x, m.y - y, m.z - z);
      m.hurt(Math.max(1, (1 - d / (radius + 1.5)) * 14), this, m.x - x, m.z - z, false);
    }
  }

  respawn(): void {
    const p = this.player;
    if (this.dim !== OVERWORLD && this.engine.changeDimension) {
      // dying down there: you wake up at home on the surface
      void this.engine.changeDimension(OVERWORLD, { kind: 'respawn' });
      return;
    }
    p.dead = false;
    p.health = 20; p.food = 20; p.saturation = 5; p.exhaustion = 0; p.air = 300;
    this.potions.clear();
    p.flying = false;
    p.invulnerable = 60;
    const bed = p.bed;
    if (bed && this.world.isLoaded(bed.x, bed.z) && B.getBlock(this.world.getBlock(bed.x, bed.y, bed.z)).shape === 'bed') {
      const spot = this.freeSpotNear(bed.x, bed.y, bed.z);
      p.setPosition(spot.x, spot.y, spot.z);
    } else {
      if (bed) { pushChat('Your home bed was missing or obstructed'); p.bed = null; }
      const top = this.world.isLoaded(Math.floor(p.spawnX), Math.floor(p.spawnZ)) ? this.world.highestSolid(Math.floor(p.spawnX), Math.floor(p.spawnZ)) : -1;
      p.setPosition(p.spawnX, top > 0 ? top + 1 : p.spawnY, p.spawnZ);
    }
    ui.set({ overlay: null });
    this.pushHud(true);
    // 2.24: remind the player where the nearest grave is, in this dimension
    const here = this.graves.filter((g) => g.dim === this.dim);
    if (here.length) {
      let best = here[0];
      for (const g of here) if (Math.hypot(g.x - p.x, g.z - p.z) < Math.hypot(best.x - p.x, best.z - p.z)) best = g;
      const d = Math.round(Math.hypot(best.x + 0.5 - p.x, best.z + 0.5 - p.z));
      pushChat(`Nearest grave: ${best.x}, ${best.y}, ${best.z} (${d} blocks away).`);
    }
  }

  /** 2.24: a free cell at or near the death spot for a grave chest, with a free cell above for the torch. */
  private graveSpot(): { x: number; y: number; z: number } | null {
    const p = this.player;
    const bx = Math.floor(p.x), by = Math.floor(p.y), bz = Math.floor(p.z);
    const usable = (x: number, y: number, z: number): boolean => {
      if (y < 1 || y > WORLD_HEIGHT - 3) return false;
      const id = this.world.getBlock(x, y, z);
      if (id === UNLOADED || !B.getBlock(id).replaceable || B.IS_WATER[id] || B.IS_LAVA[id]) return false;
      const below = this.world.getBlock(x, y - 1, z);
      const above = this.world.getBlock(x, y + 1, z);
      return below !== UNLOADED && !!B.IS_SOLID[below] && above !== UNLOADED && B.getBlock(above).replaceable && !B.IS_WATER[above] && !B.IS_LAVA[above];
    };
    for (const [dx, dz] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
      for (const dy of [0, 1, -1]) if (usable(bx + dx, by + dy, bz + dz)) return { x: bx + dx, y: by + dy, z: bz + dz };
    }
    return null;
  }

  /** 2.26: lit fireplaces near the player send up smoke and sparks (a small scan around the player every 6 ticks). */
  private fireplaceFx(): void {
    const p = this.player;
    const cx = Math.floor(p.x), cy = Math.floor(p.y), cz = Math.floor(p.z);
    const R = 6;
    for (let dx = -R; dx <= R; dx++) for (let dz = -R; dz <= R; dz++) for (let dy = -2; dy <= 2; dy++) {
      const x = cx + dx, y = cy + dy, z = cz + dz;
      const id = this.world.getBlock(x, y, z);
      // 2.27: a snow globe keeps snow falling inside its glass
      if (id === B.SNOW_GLOBE) { if (Math.random() < 0.35) this.effect('snow', x + 0.5, y + 0.75, z + 0.5, 1); continue; }
      if (!B.FIREPLACE.includes(id)) continue;
      if (Math.random() < 0.5) this.effect('smoke', x + 0.5, y + 1.1, z + 0.5, 1);
      if (Math.random() < 0.2) this.effect('flame', x + 0.3 + Math.random() * 0.4, y + 0.9, z + 0.3 + Math.random() * 0.4, 1);
    }
  }

  /** 2.24: every 20 ticks, forget graves whose chest is empty or gone, and take down their torch. */
  private checkGraves(): void {
    if (!this.graves.length) return;
    this.graves = this.graves.filter((g) => {
      if (g.dim !== this.dim) return true;
      const id = this.world.getBlock(g.x, g.y, g.z);
      if (id === UNLOADED) return true;
      const be = this.world.blockEntities.get(posKey(g.x, g.y, g.z));
      const empty = !B.CHEST.includes(id) || (be?.type === 'chest' && be.items.every((s) => !s));
      if (!empty) return true;
      if (this.world.getBlock(g.x, g.y + 1, g.z) === B.TORCH) this.world.setBlock(g.x, g.y + 1, g.z, B.AIR, 'system');
      return false;
    });
  }

  // ======================================================================= 2.0: Deepgates and the Cinderdeep
  /** Is a Cinder Charm held in the off hand? */
  hasCharm(): boolean {
    return this.inventory.get(OFFHAND)?.id === 'cinder_charm';
  }

  /** Ticks of standing in a Deepgate before it carries you away (3 s; 1 s in Creative). */
  gateTime(): number {
    return this.player.creative ? 20 : 60;
  }

  /** The eight cells round a gate's centre. */
  private static readonly RING: [number, number][] = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];

  /** A complete ring of Cinderstone (or, 2.2, of Glimmerstone for a Stargate) round (x, y, z), with something solid underneath the centre. */
  gateRingComplete(x: number, y: number, z: number, ring: number[] = B.GATE_RING): boolean {
    if (!B.IS_SOLID[this.world.getBlock(x, y - 1, z)]) return false;
    for (const [dx, dz] of Game.RING) if (!ring.includes(this.world.getBlock(x + dx, y, z + dz))) return false;
    return true;
  }

  /**
   * 2.2: a Star Lens used on the open middle of a ring of eight Glimmerstone lights a
   * Stargate (on the surface, or in the Starhollow; the Cinderdeep is too far from the
   * stars). Used on the Roost's gate after a victory it calls the Hollowdrake back.
   */
  private tryLightStargate(t: RayHit, slot: number): boolean {
    if (this.star && t.block === B.STARGATE && t.x === ROOST.x && t.y === ROOST.y && t.z === ROOST.z) {
      if (!this.star.summon()) return false;
      if (!this.player.creative) this.consume(slot);
      return true;
    }
    const cands: [number, number, number][] = [[t.px, t.py, t.pz]];
    if (B.STAR_RING.includes(t.block)) for (const [dx, dz] of Game.RING) cands.push([t.x + dx, t.y, t.z + dz]);
    for (const [x, y, z] of cands) {
      const here = this.world.getBlock(x, y, z);
      if (here === UNLOADED || here === B.STARGATE || B.IS_FLUID[here] || (here !== B.AIR && !B.getBlock(here).replaceable)) continue;
      if (!this.gateRingComplete(x, y, z, B.STAR_RING)) continue;
      if (this.dim === 'cinderdeep') { pushChat('The stars are too far away down here: light a Stargate on the surface.'); return true; }
      this.world.setBlock(x, y, z, B.STARGATE, 'player');
      this.sound('star_light', x + 0.5, y + 0.8, z + 0.5, 1, 1);
      this.effect('star', x + 0.5, y + 0.9, z + 0.5, 24);
      if (!this.player.creative) this.consume(slot);
      pushChat(this.dim === OVERWORLD ? 'The Stargate is lit: stand in it to rise to the Starhollow' : 'The Stargate is lit: it leads home');
      return true;
    }
    return false;
  }

  /** A torch or a lava bucket used on the open middle of a ring lights a Deepgate there. */
  private tryLightGate(t: RayHit, slot: number): boolean {
    const cands: [number, number, number][] = [[t.px, t.py, t.pz]];
    if (isTorchBlock(t.block)) cands.unshift([t.x, t.y, t.z]);
    if (B.GATE_RING.includes(t.block)) for (const [dx, dz] of Game.RING) cands.push([t.x + dx, t.y, t.z + dz]);
    for (const [x, y, z] of cands) {
      const here = this.world.getBlock(x, y, z);
      if (here === UNLOADED || here === B.DEEPGATE || B.IS_FLUID[here] || (here !== B.AIR && !isTorchBlock(here) && !B.getBlock(here).replaceable)) continue;
      if (!this.gateRingComplete(x, y, z)) continue;
      this.world.setBlock(x, y, z, B.DEEPGATE, 'player');
      this.sound('gate_light', x + 0.5, y + 0.8, z + 0.5, 1, 1);
      this.effect('flame', x + 0.5, y + 0.9, z + 0.5, 16);
      this.effect('smoke', x + 0.5, y + 1.1, z + 0.5, 6);
      const p = this.player;
      if (!p.creative) {
        const held = this.inventory.get(slot)!;
        if (held.id === 'lava_bucket') { this.inventory.slots[slot] = makeStack('bucket'); this.inventory.changed(); }
        else this.consume(slot);
      }
      pushChat('The Deepgate is lit: stand in it to go down into the Cinderdeep');
      return true;
    }
    return false;
  }

  /** 2.0.1: the ring was finished around a torch already standing in the middle: that torch lights the gate. */
  private lightWaitingTorch(x: number, y: number, z: number): void {
    for (const [dx, dz] of Game.RING) {
      const cx = x - dx, cz = z - dz;
      if (!isTorchBlock(this.world.getBlock(cx, y, cz)) || !this.gateRingComplete(cx, y, cz)) continue;
      this.world.setBlock(cx, y, cz, B.DEEPGATE, 'player');
      this.sound('gate_light', cx + 0.5, y + 0.8, cz + 0.5, 1, 1);
      this.effect('flame', cx + 0.5, y + 0.9, cz + 0.5, 16);
      pushChat('The Deepgate is lit: stand in it to go down into the Cinderdeep');
      return;
    }
  }

  /** A Deepgate (or Stargate) goes out when its ring or the block under it is broken. */
  private checkGatesAround(x: number, y: number, z: number): void {
    const check = (gx: number, gy: number, gz: number) => {
      const id = this.world.getBlock(gx, gy, gz);
      if (id === B.DEEPGATE ? this.gateRingComplete(gx, gy, gz) : id === B.STARGATE ? this.gateRingComplete(gx, gy, gz, B.STAR_RING) : true) return;
      this.world.setBlock(gx, gy, gz, B.AIR, 'physics');
      this.sound('fizz', gx + 0.5, gy + 0.8, gz + 0.5, 0.7, 0.7);
      this.effect('smoke', gx + 0.5, gy + 0.9, gz + 0.5, 10);
    };
    for (const [dx, dz] of Game.RING) check(x + dx, y, z + dz);
    check(x, y + 1, z);
  }

  /** Standing in a Deepgate fills a glow; when it is full you are carried to the other side. */
  private tickGate(): void {
    const p = this.player;
    if (this.gateCooldown > 0) this.gateCooldown--;
    const gx = Math.floor(p.x), gz = Math.floor(p.z);
    let gy = Math.floor(p.y + 0.05);
    // in the glow, or just above it (flying in Creative, or not yet dropped into the middle)
    const isGate = (id: number) => id === B.DEEPGATE || id === B.STARGATE;
    if (!isGate(this.world.getBlock(gx, gy, gz)) && isGate(this.world.getBlock(gx, gy - 1, gz))) gy--;
    const gid = this.world.getBlock(gx, gy, gz);
    const inGate = !p.dead && !this.riding && isGate(gid) && ui.get().overlay !== 'theend';
    if (inGate) this.gateStar = gid === B.STARGATE;
    // ambient: gates nearby breathe out sparks
    if (this.tickCount % 6 === 0) {
      for (let i = 0; i < 3; i++) {
        const x = Math.floor(p.x + (Math.random() - 0.5) * 24), y = Math.floor(p.y + (Math.random() - 0.5) * 12), z = Math.floor(p.z + (Math.random() - 0.5) * 24);
        const id = this.world.getBlock(x, y, z);
        if (id === B.DEEPGATE) this.effect('flame', x + Math.random(), y + 0.85, z + Math.random(), 1);
        else if (id === B.STARGATE) this.effect('star', x + Math.random(), y + 0.85, z + Math.random(), 1);
      }
    }
    if (!inGate || this.gateCooldown > 0) { this.gateTicks = Math.max(0, this.gateTicks - 2); return; }
    this.gateTicks++;
    if (this.gateTicks % 4 === 0) this.effect(this.gateStar ? 'star' : 'flame', p.x + (Math.random() - 0.5), p.y + Math.random() * 1.8, p.z + (Math.random() - 0.5), 2);
    if (this.gateTicks % 20 === 1) this.sound('gate_hum', p.x, p.y + 1, p.z, 0.8, (this.gateStar ? 1.4 : 0.8) + this.gateTicks / this.gateTime() * 0.5);
    if (this.gateTicks >= this.gateTime() && this.engine.changeDimension) {
      this.gateTicks = 0;
      this.gateCooldown = 100;
      if (this.gateStar) { this.travelByStargate(gx, gz); return; }
      const target: DimId = this.dim === OVERWORLD ? 'cinderdeep' : OVERWORLD;
      this.sound('gate_travel', p.x, p.y + 1, p.z, 1, 1);
      void this.engine.changeDimension(target, { kind: 'gate', x: gx, z: gz });
    }
  }

  /**
   * 2.2: a Stargate's glow is full. From the surface: up to the Starhollow (the spot is
   * remembered: the way back comes out there). From the Starhollow: home - after a
   * victory, the Roost's gate shows the End screen first (once per world).
   */
  private travelByStargate(gx: number, gz: number): void {
    const p = this.player, change = this.engine.changeDimension!;
    this.sound('star_travel', p.x, p.y + 1, p.z, 1, 1);
    if (this.dim !== 'starhollow') {
      const st = this.record.star ?? (this.record.star = { dragon: 'alive', health: 200 });
      st.from = { x: gx, z: gz };
      void change.call(this.engine, 'starhollow', { kind: 'gate', x: gx, z: gz, gate: 'star' });
      return;
    }
    const st = this.record.star;
    if (gx === ROOST.x && gz === ROOST.z && st?.dragon === 'dead' && !st.seenEnd && this.engine.showTheEnd) {
      this.gateCooldown = 400;
      this.engine.showTheEnd();
      return;
    }
    if (st?.from) void change.call(this.engine, OVERWORLD, { kind: 'gate', x: st.from.x, z: st.from.z, gate: 'star' });
    else void change.call(this.engine, OVERWORLD, { kind: 'home' });
  }

  /** 2.2: are wings worn (and not worn out)? 2.10: Starwings or Moth Wings. */
  wearingWings(): boolean {
    return this.wingsId() !== null;
  }

  private blowWhistle(sit: boolean): void {
    const p = this.player;
    this.sound('hootlet', p.x, p.eyeY, p.z, 0.9, 1.7);
    let n = 0;
    for (const e of this.entities.list) {
      if (!(e instanceof Dragon) || !e.tamed || !e.alive || e.rider) continue;
      if (sit) { if (!e.sitting && e.distanceTo(p.x, p.y, p.z) < 32) { e.toggleSit(this); n++; } }
      else { e.come(this); n++; }
    }
    const s = n === 1 ? '' : 's';
    pushChat(!n ? (sit ? 'No dragons near enough to hear.' : 'You have no dragons here to call.') : sit ? `${n} dragon${s} settle${n === 1 ? 's' : ''} down to wait.` : `${n} dragon${s} come${n === 1 ? 's' : ''} to your call.`);
  }

  /** 2.36: tells the player when a dragon has gone up a level. */
  private tickDragons(): void {
    if (this.tickCount % 10) return;
    for (const e of this.entities.list) {
      if (!(e instanceof Dragon) || !e.levelled) continue;
      e.levelled = false;
      this.effect('happy', e.x, e.y + e.height + 0.5, e.z, 16);
      this.sound('levelup', e.x, e.y + 1, e.z, 0.7, 0.8);
      const extra = e.trainLevel === DRAGON_ASK_LEVEL ? ' Now it breathes when you ask: use an empty hand while flying.' : e.trainLevel === 4 ? ' Its breath now comes twice as fast.' : e.trainLevel === DRAGON_MAX_LEVEL ? ' It is a master of the skies!' : '';
      pushChat(`${e.nameTag ?? 'Your dragon'} is now level ${e.trainLevel}: stronger, tougher and faster.${extra}`);
      if (e.trainLevel === DRAGON_MAX_LEVEL) this.progress.grant('dragon_master');
    }
  }

  /** 2.10: which wings are worn and still good ('star_wings' / 'moth_wings'), or null. */
  wingsId(): 'star_wings' | 'moth_wings' | null {
    const w = this.inventory.get(ARMOR_START + 1);
    if (!w || (w.id !== 'star_wings' && w.id !== 'moth_wings')) return null;
    return (w.damage ?? 0) < (getItem(w.id).durability ?? 1) - 1 ? w.id : null;
  }

  /** 2.2: jump in mid-air while falling, wearing Starwings, to start gliding. */
  private canStartGlide(): boolean {
    const p = this.player;
    return !p.onGround && !p.flying && !p.inWater && !p.inLava && !p.gliding && !this.riding && p.vy < 0.08 && !p.dead && this.wearingWings();
  }

  /** 2.2: gliding stops on landing, in water, when flying or without wings; the wings wear a little every second. */
  private tickGlide(): void {
    const p = this.player;
    if (!p.gliding) return;
    if (p.onGround || p.inWater || p.inLava || p.flying || p.dead || this.riding || !this.wearingWings()) { p.gliding = false; return; }
    if (++this.glideTicks % 20 === 0) {
      this.progress.grant(p.glideMoth ? 'moth_wings' : 'glide');
      if (!p.creative && this.inventory.damageItem(ARMOR_START + 1, 1)) { this.sound('tool_break', p.x, p.eyeY, p.z); p.gliding = false; }
    }
    if (this.glideTicks % 30 === 1) this.sound('glide', p.x, p.y + 1, p.z, 0.25, 0.9 + Math.random() * 0.2);
  }

  /** 2.2: fallen off the Starhollow: the stars catch you and carry you home, with everything you had. */
  catchFromVoid(): void {
    this.player.vy = 0;
    void this.engine.changeDimension?.(OVERWORLD, { kind: 'home', note: 'You fell from the Starhollow, but the stars caught you and carried you home.' });
  }

  /** 2.2: arriving home (not by dying): at your bed, or the world's spawn point; nothing is lost. */
  private wakeAtHome(note?: string): void {
    const p = this.player;
    p.flying = false;
    const bed = p.bed;
    if (bed && this.world.isLoaded(bed.x, bed.z) && B.getBlock(this.world.getBlock(bed.x, bed.y, bed.z)).shape === 'bed') {
      const spot = this.freeSpotNear(bed.x, bed.y, bed.z);
      p.setPosition(spot.x, spot.y, spot.z);
    } else {
      const top = this.world.isLoaded(Math.floor(p.spawnX), Math.floor(p.spawnZ)) ? this.world.highestSolid(Math.floor(p.spawnX), Math.floor(p.spawnZ)) : -1;
      p.setPosition(p.spawnX, top > 0 ? top + 1 : p.spawnY, p.spawnZ);
    }
    p.invulnerable = 40;
    this.gateCooldown = 100;
    if (note) pushChat(note);
  }

  /** Prepares the next save to put the player in another dimension (the Engine then reloads). */
  leaveFor(dim: DimId, arrival?: Arrival): void {
    this.leaving = dim;
    // 2.2: the next landscape loads round where the player will come out (the Starhollow's
    // arrival gate, the Stargate on the surface, or home), not round where they stand now
    const p = this.player;
    if (arrival?.kind === 'gate' && dim === 'starhollow') this.leavingAt = { x: ARRIVAL.x + 0.5, y: ARRIVAL.y + 1, z: ARRIVAL.z - 0.5 };
    else if (arrival?.kind === 'gate' && arrival.gate === 'star') this.leavingAt = { x: arrival.x + 0.5, y: Math.max(p.y, 70), z: arrival.z + 0.5 };
    else if (arrival && arrival.kind !== 'gate') {
      const b = p.bed;
      this.leavingAt = b ? { x: b.x + 0.5, y: b.y + 1, z: b.z + 0.5 } : { x: p.spawnX, y: p.spawnY, z: p.spawnZ };
    }
    if (this.riding) this.dismount();
  }

  /** The nearest lit Deepgate (or Stargate) within `r` blocks of (x, z), at any height, among loaded chunks. */
  findGate(x: number, z: number, r = 16, gate: number = B.DEEPGATE): { x: number; y: number; z: number } | null {
    let best: { x: number; y: number; z: number } | null = null, bd = Infinity;
    for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) {
      const wx = x + dx, wz = z + dz;
      const c = this.world.getChunk(wx >> 4, wz >> 4);
      if (!c) continue;
      for (let y = 1; y < WORLD_HEIGHT - 1; y++) {
        if (c.blocks[localIndex(wx & 15, y, wz & 15)] !== gate) continue;
        const d = dx * dx + dz * dz;
        if (d < bd) { bd = d; best = { x: wx, y, z: wz }; }
      }
    }
    return best;
  }

  /**
   * Builds a lit Deepgate at (or near) (x, z): on the ground in the overworld (on a
   * little platform over water), on a cavern floor in the Cinderdeep - or, if there is
   * none close by, in a chamber carved out of the rock.
   */
  buildGate(x: number, z: number, star = false): { x: number; y: number; z: number } {
    const w = this.world;
    let gx = x, gz = z, gy = -1;
    if (this.dim === 'cinderdeep') {
      // a cavern floor near (x, z) with room above, as close to the middle height as can be found
      let bestScore = Infinity;
      for (let r = 0; r <= 10 && gy < 0; r++) {
        for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
          for (let y = LAVA_SEA + 3; y < 110; y++) {
            const fx = x + dx, fz = z + dz;
            const fl = w.getBlock(fx, y, fz);
            if (!B.IS_SOLID[fl] || fl === B.BEDROCK) continue;
            let ok = true;
            for (let ox = -1; ox <= 1 && ok; ox++) for (let oz = -1; oz <= 1 && ok; oz++) {
              if (!B.IS_SOLID[w.getBlock(fx + ox, y, fz + oz)]) ok = false;
              for (let oy = 1; oy <= 3 && ok; oy++) if (w.getBlock(fx + ox, y + oy, fz + oz) !== B.AIR) ok = false;
            }
            if (!ok) continue;
            const score = Math.abs(y - 64) + r * 4;
            if (score < bestScore) { bestScore = score; gx = fx; gz = fz; gy = y; }
          }
        }
      }
      if (gy < 0) {
        // nothing open nearby: carve a chamber in the rock (or over the lava sea) at height 64
        gy = 64;
        for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) {
          for (let dy = 1; dy <= 4; dy++) w.setBlock(x + dx, gy + dy, z + dz, B.AIR, 'system');
          w.setBlock(x + dx, gy, z + dz, B.ASHROCK, 'system');
          if (!B.IS_SOLID[w.getBlock(x + dx, gy - 1, z + dz)]) w.setBlock(x + dx, gy - 1, z + dz, B.ASHROCK, 'system');
        }
        gx = x; gz = z;
      }
    } else {
      // the ground, not a tree top
      let top = w.highestSolid(x, z);
      while (top > 1 && /leaves|log/.test(B.getBlock(w.getBlock(x, top, z)).key)) top--;
      gy = top;
      if (top < 1 || B.IS_FLUID[w.getBlock(x, top + 1, z)]) {
        // over water: a small cobblestone platform at the surface
        gy = Math.max(top + 1, SEA_LEVEL);
        for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) {
          w.setBlock(x + dx, gy, z + dz, B.COBBLESTONE, 'system');
          w.setBlock(x + dx, gy - 1, z + dz, B.COBBLESTONE, 'system');
        }
      }
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
        for (let dy = 1; dy <= 3; dy++) if (gy + dy < WORLD_HEIGHT) w.setBlock(x + dx, gy + dy, z + dz, B.AIR, 'system');
      }
    }
    if (!B.IS_SOLID[w.getBlock(gx, gy - 1, gz)]) w.setBlock(gx, gy - 1, gz, this.dim === 'cinderdeep' ? B.ASHROCK : B.STONE, 'system');
    for (const [dx, dz] of Game.RING) w.setBlock(gx + dx, gy, gz + dz, star ? B.GLIMMERSTONE : B.CINDERSTONE, 'system');
    w.setBlock(gx, gy, gz, star ? B.STARGATE : B.DEEPGATE, 'system');
    return { x: gx, y: gy, z: gz };
  }

  /** Coming out of a Deepgate (or Stargate): beside the gate that leads back (built if there isn't one). */
  private arriveThroughGate(x: number, z: number, star = false): void {
    if (this.dim === 'starhollow') { x = ARRIVAL.x; z = ARRIVAL.z; star = true; }
    const gate = star ? this.findGate(x, z, 16, B.STARGATE) ?? this.buildGate(x, z, true) : this.findGate(x, z) ?? this.buildGate(x, z);
    const p = this.player;
    // stand on the ring, facing away from the gate, where there is head room
    let spot: [number, number] = [gate.x + 1, gate.z];
    // (in the Starhollow, on the side facing the Roost, so the pylons are the first thing you see)
    const sides = this.dim === 'starhollow' ? [[0, -1], [1, 0], [-1, 0], [0, 1]] : [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (const [dx, dz] of sides) {
      const sx = gate.x + dx, sz = gate.z + dz;
      if (!B.IS_SOLID[this.world.getBlock(sx, gate.y + 1, sz)] && !B.IS_SOLID[this.world.getBlock(sx, gate.y + 2, sz)]) { spot = [sx, sz]; break; }
    }
    p.setPosition(spot[0] + 0.5, gate.y + 1, spot[1] + 0.5);
    p.vx = p.vy = p.vz = 0;
    p.yaw = Math.atan2(-(spot[0] - gate.x), -(spot[1] - gate.z)) + Math.PI;
    p.flying = p.flying && p.creative;
    this.gateCooldown = 100;
    this.gateTicks = 0;
    if (this.dim === 'cinderdeep') {
      this.progress.grant('deepgate');
      this.progress.add('deep_visits');
    }
    if (this.dim === 'starhollow') {
      this.progress.grant('stargate');
      this.progress.add('star_visits');
      if (this.record.star?.dragon !== 'dead') pushChat('Somewhere above the Roost, the Hollowdrake is circling. Four Storm Bells shield it.');
    }
  }

  /** Is the player standing inside solid rock (an old save, or a world changed elsewhere)? */
  private insideRock(): boolean {
    const p = this.player;
    const x = Math.floor(p.x), z = Math.floor(p.z), y = Math.floor(p.y);
    return B.IS_SOLID[this.world.getBlock(x, y, z)] === 1 || B.IS_SOLID[this.world.getBlock(x, y + 1, z)] === 1;
  }

  /** Moves the player to the nearest open spot above or below. */
  private freeFromRock(): void {
    const p = this.player;
    const x = Math.floor(p.x), z = Math.floor(p.z), y0 = Math.floor(p.y);
    for (let d = 1; d < WORLD_HEIGHT; d++) {
      for (const y of [y0 + d, y0 - d]) {
        if (y < 1 || y >= WORLD_HEIGHT - 2) continue;
        if (!B.IS_SOLID[this.world.getBlock(x, y, z)] && !B.IS_SOLID[this.world.getBlock(x, y + 1, z)] && B.IS_SOLID[this.world.getBlock(x, y - 1, z)] && !B.IS_FLUID[this.world.getBlock(x, y, z)]) {
          p.setPosition(x + 0.5, y, z + 0.5);
          return;
        }
      }
    }
  }

  /** 2.2: Starfall shrine chests: Glimmer Dust, Starblooms, Drift Silk, Rune Shards, and now and then a Star Lens or a Star Scale. */
  private fillStarfallLoot(be: ChestEntity, rng: () => number): void {
    const table: [string, number, number, number][] = [
      ['glimmer_dust', 3, 8, 0.85], ['starbloom', 1, 4, 0.6], ['drift_silk', 1, 3, 0.5], ['rune_shard', 1, 4, 0.5], ['amber', 2, 6, 0.4],
      ['fire_opal', 1, 1, 0.2], ['star_lens', 1, 1, 0.18], ['star_scale', 1, 2, 0.15], ['roast_ashboar', 2, 5, 0.3], ['arrow', 6, 14, 0.3],
    ];
    const free = () => { for (let t = 0; t < 40; t++) { const i = Math.floor(rng() * 27); if (!be.items[i]) return i; } return be.items.indexOf(null); };
    for (const [id, lo, hi, ch] of table) {
      if (rng() >= ch) continue;
      const i = free();
      if (i >= 0) be.items[i] = makeStack(id, lo + Math.floor(rng() * (hi - lo + 1)));
    }
  }

  /** Starfall ruin cache (v2): always a Star Lens and one or two Star Scales, with Glimmer Dust and Drift Silk. */
  /** 2.20: Sunken Delve chests: rune shards, glimmer dust, iron and drift silk, now and then a Star Lens. */
  private fillDelveLoot(be: ChestEntity, rng: () => number): void {
    const free = () => { for (let t = 0; t < 40; t++) { const i = Math.floor(rng() * 27); if (!be.items[i]) return i; } return be.items.indexOf(null); };
    const put = (id: string, n: number) => { const i = free(); if (i >= 0) be.items[i] = makeStack(id, n); };
    put('rune_shard', 2 + Math.floor(rng() * 3));
    put('glimmer_dust', 2 + Math.floor(rng() * 4));
    if (rng() < 0.6) put('iron_ingot', 1 + Math.floor(rng() * 3));
    if (rng() < 0.5) put('drift_silk', 1 + Math.floor(rng() * 2));
    if (rng() < 0.2) put('star_lens', 1);
  }

  private fillRuinStarLoot(be: ChestEntity, rng: () => number): void {
    const free = () => { for (let t = 0; t < 40; t++) { const i = Math.floor(rng() * 27); if (!be.items[i]) return i; } return be.items.indexOf(null); };
    const put = (id: string, n: number) => { const i = free(); if (i >= 0) be.items[i] = makeStack(id, n); };
    put('star_lens', 1);
    put('star_scale', 1 + Math.floor(rng() * 2));
    put('glimmer_dust', 4 + Math.floor(rng() * 5));
    if (rng() < 0.7) put('drift_silk', 1 + Math.floor(rng() * 3));
  }

  /** Ember Shrine chests: embers and Fire Opal, iron, rune shards, amber - and now and then a Cinder Charm. */
  private fillShrineLoot(be: ChestEntity, rng: () => number): void {
    const table: [string, number, number, number][] = [
      ['ember', 2, 6, 0.85], ['iron_ingot', 1, 4, 0.55], ['rune_shard', 1, 3, 0.45], ['amber', 2, 5, 0.45],
      ['fire_opal', 1, 1, 0.3], ['glowcap', 1, 3, 0.3], ['glimmer_dust', 2, 5, 0.4], ['bread', 1, 3, 0.3], ['arrow', 4, 10, 0.25], ['cinder_charm', 1, 1, 0.08],
    ];
    const free = () => { for (let t = 0; t < 40; t++) { const i = Math.floor(rng() * 27); if (!be.items[i]) return i; } return be.items.indexOf(null); };
    for (const [id, lo, hi, ch] of table) {
      if (rng() >= ch) continue;
      const i = free();
      if (i >= 0) be.items[i] = makeStack(id, lo + Math.floor(rng() * (hi - lo + 1)));
    }
    if (rng() < 0.18) {
      const i = free();
      if (i >= 0) be.items[i] = { id: rng() < 0.5 ? 'iron_chestplate' : 'iron_helmet', count: 1, ench: { warding: 2 } };
    }
  }

  // ======================================================================= interaction
  private tickInteraction(inGame: boolean): void {
    const p = this.player;
    const input = this.engine.input;
    if (this.breakDelay > 0) this.breakDelay--;
    if (this.useDelay > 0) this.useDelay--;
    if (this.spearCooldown > 0) this.spearCooldown--;
    if (p.dead) { this.target = null; this.targetMob = null; this.crack.hide(); return; }

    const [ex, ey, ez] = this.eye();
    const [dx, dy, dz] = this.lookDir();
    const hit = raycast(this.world, ex, ey, ez, dx, dy, dz, this.reach());
    const mobHit = this.entities.rayHitMob(ex, ey, ez, dx, dy, dz, this.attackReach(), this.riding instanceof Mob ? this.riding : null);
    this.targetMob = mobHit && (!hit || mobHit.t < hit.dist) ? mobHit.mob : null;
    this.target = this.targetMob ? null : hit;
    const paintHit = this.entities.rayHitPainting(ex, ey, ez, dx, dy, dz, this.reach());
    this.targetPainting = paintHit && (!hit || paintHit.t < hit.dist) && (!mobHit || !this.targetMob || paintHit.t < mobHit.t) ? paintHit.painting : null;
    if (this.targetPainting) { this.target = null; this.targetMob = null; }
    const boatHit = this.entities.rayHitBoat(ex, ey, ez, dx, dy, dz, this.reach(), this.riding instanceof Boat ? this.riding : null);
    this.targetBoat = boatHit && !this.targetPainting && (!hit || boatHit.t < hit.dist) && (!this.targetMob || !mobHit || boatHit.t < mobHit.t) ? boatHit.boat : null;
    if (this.targetBoat) { this.target = null; this.targetMob = null; }
    const standHit = this.entities.rayHitStand(ex, ey, ez, dx, dy, dz, this.reach());
    this.targetStand = standHit && !this.targetPainting && (!this.targetBoat || standHit.t < boatHit!.t) && (!hit || standHit.t < hit.dist)
      && (!this.targetMob || !mobHit || standHit.t < mobHit.t) ? standHit.stand : null;
    if (this.targetStand) {
      this.target = null; this.targetMob = null; this.targetBoat = null;
      this.targetStandAt = ey + dy * standHit!.t - this.targetStand.y;
    }

    const lmb = inGame && input.mouseIsDown(0);
    const lmbPress = inGame && input.consumeMouse(0);
    const rmb = inGame && input.mouseIsDown(2);
    const rmbPress = inGame && input.consumeMouse(2);
    this.blocking = rmb && !p.creative && !p.sneaking && this.inventory.get(OFFHAND)?.id === 'shield'
      && !(this.target && B.getBlock(this.target.block).interact);
    const mmbPress = inGame && input.consumeMouse(1);
    const rmbRelease = input.consumeMouseRelease(2);

    // ---- 2.36: flying a trained dragon with an empty hand: it breathes where you look
    if (rmbPress && this.riding instanceof Dragon && !this.inventory.selectedStack) {
      const d = this.riding;
      if (d.trainLevel < DRAGON_ASK_LEVEL) pushChat(`It doesn't know that yet: train it to level ${DRAGON_ASK_LEVEL} with Training Treats.`);
      else {
        const far = this.entities.rayHitMob(ex, ey, ez, dx, dy, dz, 18, d);
        d.breatheAhead(this, far?.mob ?? null, ex + dx * 10, ey + dy * 10, ez + dz * 10);
      }
      this.useDelay = 4;
      return;
    }

    // ---- paintings: hit to take down, right-click to show another picture of the same size
    const pt = this.targetPainting;
    if (pt && (lmbPress || (rmbPress && !p.sneaking))) {
      this.hand.swing();
      if (this.breaking) this.breaking = null;
      this.crack.hide();
      if (lmbPress) { this.breakPainting(pt, !p.creative); this.breakDelay = 5; }
      else { pt.cycle(); this.sound('place:wood', pt.x, pt.y, pt.z, 0.6, 1.2); this.useDelay = 4; }
      return;
    }

    // ---- boats: hit to break, right-click to climb in
    const tb = this.targetBoat;
    if (tb instanceof Minecart && tb.passenger && rmbPress && p.sneaking && !this.riding) {   // sneak + use: let the passenger out
      this.hand.swing();
      tb.eject(this, true);
      this.useDelay = 4;
      return;
    }
    if (tb && (tb.type === 'boat' || tb.type === 'sledge') && rmbPress && p.sneaking && !this.riding && !this.inventory.selectedStack) {   // sneak + use: seat a creature in the bow, or let it out
      this.hand.swing();
      this.boatSeatTap(tb);
      this.useDelay = 4;
      return;
    }
    if (tb && (lmbPress || (rmbPress && !p.sneaking))) {
      this.hand.swing();
      if (this.breaking) this.breaking = null;
      this.crack.hide();
      if (lmbPress) { this.hitBoat(tb); this.breakDelay = 5; }
      else if (!this.riding && !tb.rider) { this.mount(tb); this.useDelay = 4; }
      return;
    }

    // ---- armour stands: right-click to dress it (or take a piece back), hit twice to knock it down
    const st = this.targetStand;
    if (st && (lmbPress || (lmb && this.breakDelay === 0) || rmbPress)) {
      this.hand.swing();
      if (this.breaking) this.breaking = null;
      this.crack.hide();
      if (lmbPress || lmb) { this.hitStand(st); this.breakDelay = 6; }
      else { this.useStand(st, this.targetStandAt); this.useDelay = 4; }
      return;
    }

    // ---- attack
    if (lmbPress && this.targetMob) this.attack(this.targetMob);
    else if (lmbPress && !this.target) this.hand.swing();

    // ---- break
    if ((lmb || lmbPress) && this.target && !this.targetMob) this.continueBreaking(lmbPress);
    else { if (this.breaking) this.breaking = null; this.crack.hide(); }

    // ---- pick block
    if (mmbPress && this.target) {
      const item = itemForBlock(this.target.block);
      if (item) this.inventory.pickBlock(item, p.creative);
    } else if (mmbPress && this.targetPainting) this.inventory.pickBlock('painting', p.creative);
    else if (mmbPress && this.targetStand) this.inventory.pickBlock('armour_stand', p.creative);

    // ---- 2.3: name tags, sheep (dye, shears), farm animals (their food), Fox Cubs, Snow Pals
    // ---- piggyback: sneak + use with an empty hand lifts a calm creature onto your back; sneak + use sets it down
    if (rmbPress && p.sneaking && this.carried) { this.hand.swing(); this.putDown(); this.useDelay = 4; return; }
    // 2.27: sneak and use a Candy Cane on a villager to make it an elf that trades gifts
    if (rmbPress && p.sneaking && this.targetMob instanceof Villager && this.targetMob.alive && this.inventory.selectedStack?.id === 'candy_cane') { this.hand.swing(); this.useDelay = 4; this.villagerElfTap(this.targetMob); return; }
    if (rmbPress && p.sneaking && this.targetMob instanceof Villager && this.targetMob.alive && !this.inventory.selectedStack) { this.hand.swing(); this.useDelay = 4; this.villagerCompanionTap(this.targetMob); return; }
    if (rmbPress && p.sneaking && this.targetMob?.alive && !this.inventory.selectedStack && this.canPiggyback(this.targetMob)) { this.hand.swing(); this.pickUp(this.targetMob); this.useDelay = 4; return; }
    // 2.40: a Battle Flag is seen from further off than an arm's reach
    if (rmbPress && !this.targetMob && this.holding('battle_flag')) {
      const far = this.entities.rayHitMob(ex, ey, ez, dx, dy, dz, 7);
      if (far && (!hit || far.t < hit.dist) && this.useOnMob(far.mob, false)) { this.hand.swing(); this.useDelay = 4; return; }
    }
    if (rmbPress && this.targetMob?.alive && this.useOnMob(this.targetMob, false)) {
      this.hand.swing();
      this.useDelay = 4;
      return;
    }

    // ---- Fellhounds: tame with raw meat, heal with meat, sit / follow
    if (rmbPress && this.targetMob instanceof Hound && this.targetMob.alive && !p.sneaking) {
      const h = this.targetMob;
      const held = this.inventory.selectedStack;
      const food = held && HOUND_FOOD[held.id] !== undefined ? held.id : null;
      if (h.tamed || (food && HOUND_TAMING_FOOD.includes(food))) {
        const r = food ? h.feed(this, food) : 'no';
        if ((r === 'tamed' || r === 'failed' || r === 'healed') && !p.creative) this.consume(this.inventory.selected);
        if (r === 'tamed') {
          this.progress.grant('tame');
          this.progress.add('hounds_tamed');
          pushChat('The Fellhound is now your companion. Right-click it to make it sit or follow.');
        } else if (r === 'angry') pushChat('The Fellhound is too angry to take food.');
        else if (h.tamed && (r === 'no' || r === 'full')) h.toggleSit(this);
        this.hand.swing();
        this.useDelay = 4;
        return;
      }
    }

    // ---- Ashboars: a Glowcap brings two grown-ups together (or makes a piglet grow up sooner)
    if (rmbPress && this.targetMob instanceof Ashboar && this.targetMob.alive && this.inventory.selectedStack?.id === ASHBOAR_FOOD) {
      const r = this.targetMob.feed(this);
      if (r !== 'no') { if (!p.creative) this.consume(this.inventory.selected); this.hand.swing(); this.useDelay = 4; return; }
    }

    // ---- villagers: a gift (food or a flower: sneak, or to a child or a villager without a job),
    // a trade, or a shake of the head (no job, too young, or the village distrusts you)
    if (rmbPress && this.targetMob instanceof Villager && this.targetMob.alive) {
      const v = this.targetMob;
      const held = this.inventory.selectedStack;
      const giftable = !!held && GIFT_FOOD[held.id] !== undefined;
      if (giftable && (p.sneaking || v.isChild || (!v.job && !(v instanceof WanderingTrader)))) { this.giveGift(v); return; }
      if (!p.sneaking) {
        this.hand.swing();
        this.useDelay = 4;
        const st = this.villages.standing(v.villageId);
        const eyes = v.y + v.height * 0.82;
        if (!v.isChild && this.quests.talk(v, !!v.job && v.trades.length > 0)) return;
        if (v.isChild) { this.sound('villager', v.x, eyes, v.z, 0.6, 1.5); pushChat(`${v.name} is too young to trade.`); }
        else if (st.key === 'distrustful' || st.key === 'hostile') { this.sound('villager_no', v.x, eyes, v.z, 0.6, 1); pushChat(`${v.name} won't trade with you. (Your standing in ${this.villages.name(v.villageId)}: ${st.name})`); }
        else if ((v.job || v instanceof WanderingTrader) && v.trades.length) this.engine.openTrade(v);
        else { this.sound('villager_no', v.x, eyes, v.z, 0.6, 1); pushChat(`${v.name} has no job yet. Put a workstation near them.`); }
        return;
      }
    }

    // 2.11.1: a Name Tag used on nothing in particular names you
    if (rmbPress && !this.targetMob && this.inventory.selectedStack?.id === 'name_tag' && !(this.target && B.getBlock(this.target.block).interact)) {
      this.hand.swing();
      this.useDelay = 4;
      this.nameTagSelf = true;
      this.engine.openOverlay('nametag');
      return;
    }

    // ---- functional blocks take priority over item use (bow, food...)
    if (rmbPress && this.target && p.sneaking && B.HIVE_STAGE[this.target.block] === 3 && (this.holding('glass_bottle') || this.holding('shears'))) {   // 2.43: gently
      this.useHive(this.target.x, this.target.y, this.target.z); this.hand.swing(); this.useDelay = 4; return;
    }
    if (rmbPress && this.target && !p.sneaking && B.getBlock(this.target.block).interact) {
      const t = this.target;
      this.hand.swing();
      this.useDelay = 4;
      this.interactWith(t.x, t.y, t.z, B.getBlock(t.block).interact!);
      return;
    }

    // ---- use / place
    const held = this.inventory.selectedStack;
    const heldDef = held ? getItem(held.id) : null;
    if (heldDef?.kind === 'crossbow') this.tickCrossbow(held!, rmb, rmbPress);
    else if (this.crossTicks) { this.crossTicks = 0; this.hand.drawing = 0; }
    if (heldDef?.kind === 'bow') {
      if (rmb && this.ammoKind()) {
        this.bowTicks++;
        this.hand.drawing = this.bowTicks;
      } else if (this.bowTicks > 0 && (rmbRelease || !rmb)) {
        this.releaseBow();
      }
    } else if (this.bowTicks) { this.bowTicks = 0; this.hand.drawing = 0; }
    // 2.8: the Trident: hold right-click to draw it back, let go to throw
    if (held?.id === 'trident') {
      if (rmb) { this.tridentTicks++; this.hand.drawing = Math.min(20, this.tridentTicks); }
      else if (this.tridentTicks > 0) this.releaseTrident(held);
    } else if (this.tridentTicks) { this.tridentTicks = 0; this.hand.drawing = 0; }
    this.updateCharge(held);

    if (this.tickDrinking(held, rmb && !(this.target && B.getBlock(this.target.block).interact && !p.sneaking))) return;

    const planting = heldDef?.block !== undefined && !!this.target && this.target.face === 2 && B.IS_FARMLAND(this.target.block);
    if (heldDef?.kind === 'food' && rmb && p.food < 20 && !p.creative && !planting) {
      this.eatTicks++;
      this.hand.eating = this.eatTicks;
      if (this.eatTicks % 4 === 0) this.sound('eat', p.x, p.eyeY, p.z, 0.4, 0.8 + Math.random() * 0.4);
      if (this.eatTicks >= 32) this.finishEating();
      return;
    } else if (this.eatTicks) { this.eatTicks = 0; this.hand.eating = 0; }

    if ((rmb || rmbPress) && (rmbPress || this.useDelay === 0) && heldDef?.kind !== 'bow' && heldDef?.kind !== 'crossbow' && held?.id !== 'trident') {
      this.useDelay = 4;
      this.use(rmbPress);
    }
  }

  /**
   * 2.3: a right-click on a creature with what is in hand: a Name Tag, shears or a
   * dye on a sheep, an animal's food, a Fox Cub's fish (or a sit/follow), a Snow
   * Pal's guard/follow. Returns true if it did something. `dry`: only say whether
   * it would (a tap on a touch screen then uses the creature instead of hitting it).
   */
  private useOnMob(m: Mob, dry: boolean): boolean {
    const p = this.player;
    const slot = this.inventory.selected;
    const id = this.inventory.selectedStack?.id ?? null;
    const who = m.nameTag ?? `Your ${m.spec.name}`;
    if (id === 'party_bag' && (m instanceof Villager || m instanceof Fox || m instanceof Hound)) {
      if (!dry) this.giveBag(m, slot);
      return true;
    }
    if (id === 'name_tag') {
      if (!dry) {
        if (UNNAMEABLE.has(m.mobType)) pushChat(m.mobType === 'villager' ? 'Villagers have names already.' : `The ${m.spec.name} can't be given a name.`);
        else { this.nameTagFor = m; this.engine.openOverlay('nametag'); }
      }
      return true;
    }
    // ---- 2.35: dragons: treats, food, the Dragon Saddle, sit / follow, and off you fly
    if (m instanceof Dragon) {
      const food = id && DRAGON_FOOD[id] !== undefined ? id : null;
      if (!m.tamed) {
        if (id === 'dragon_saddle' || id === 'training_treat' || id?.startsWith('dragon_armour_')) { if (!dry) pushChat('It won\'t take that until it trusts you. Feed it Dragon Treats while it rests on the ground.'); return true; }
        if (!food || !DRAGON_TAMING_FOOD.includes(food)) return false;
      }
      if (dry) return true;
      if (id === 'dragon_saddle' && m.isBaby) { pushChat(`${who} is too small for a saddle yet.`); return true; }
      if (id === 'dragon_saddle' && !m.saddled) {
        m.saddled = true;
        if (!p.creative) this.consume(slot);
        this.sound('place:wood', m.x, m.y + 1.2, m.z, 0.5, 1.2);
        pushChat(`${who} is saddled! Use it again to climb on and fly. Sneak and use it to make it sit or follow.`);
        return true;
      }
      if (id === 'shears' && (m.saddled || m.armour) && !m.rider) {   // the saddle first, then the armour
        this.entities.spawnItem(makeStack(m.saddled ? 'dragon_saddle' : `dragon_armour_${m.armour}`), m.x, m.y + 1.2, m.z);
        pushChat(m.saddled ? 'The saddle comes off.' : 'The armour comes off.');
        if (m.saddled) m.saddled = false; else m.armour = null;
        return true;
      }
      // 2.36: armour (a better suit swaps with the old one) and training
      const suit = id?.startsWith('dragon_armour_') ? id.slice('dragon_armour_'.length) as DragonArmour : null;
      if (suit && DRAGON_ARMOUR[suit]) {
        if (m.armour === suit) { pushChat(`${who} is wearing that already.`); return true; }
        if (m.armour) this.entities.spawnItem(makeStack(`dragon_armour_${m.armour}`), m.x, m.y + 1.2, m.z);
        m.armour = suit;
        if (!p.creative) this.consume(slot);
        this.sound('place:stone', m.x, m.y + 1.2, m.z, 0.5, 1.5);
        pushChat(`${who} is armoured: it now shrugs off ${Math.round(DRAGON_ARMOUR[suit] * 100)}% of every blow.`);
        return true;
      }
      if (id === 'training_treat') {
        if (m.trainLevel >= DRAGON_MAX_LEVEL) { pushChat(`${who} has learned everything there is to learn.`); return true; }
        if (!p.creative) this.consume(slot);
        this.sound('eat', m.x, m.y + 1, m.z, 0.7, 0.8);
        this.effect('happy', m.x, m.y + m.height + 0.3, m.z, 6);
        if (!m.gainXp(10)) pushChat(`${who} is learning: ${m.trainXp} of ${DRAGON_LEVEL_XP[m.trainLevel]} for level ${m.trainLevel + 1}.`);
        return true;
      }
      const r = food ? m.feed(this, food) : 'no';
      if ((r === 'tamed' || r === 'failed' || r === 'healed') && !p.creative) this.consume(slot);
      if ((r === 'love' || r === 'grew') && !p.creative) this.consume(slot);
      if (r === 'love') pushChat(`${who} is looking for a mate. Give another of your dragons a Dragon Treat too, and they will lay an egg.`);
      else if (r === 'grew') pushChat(m.young ? `${who} is growing: about ${Math.max(1, Math.ceil(m.young / 1200))} minutes to go.` : `${who} is all grown up!`);
      else if (r === 'tamed') {
        this.progress.grant('tame');
        this.progress.grant('dragon_friend');
        pushChat('The dragon is yours! Use it to make it sit or follow. Put a Dragon Saddle on it to fly.');
      } else if (r === 'angry') pushChat('The dragon is too angry to eat.');
      else if (r === 'no' || r === 'full') {
        if (m.saddled && !p.sneaking && !m.isBaby) { if (!m.rider && !this.riding) this.mount(m); }
        else { m.toggleSit(this); pushChat(m.sitting ? `${who} sits and stays.` : `${who} follows you.`); }
      }
      return true;
    }
    // ---- 2.7: saddles and riding
    if (m.spec.rideable && !(m as { isBaby?: boolean }).isBaby) {
      if (id === 'saddle' && !m.saddled) {
        if (dry) return true;
        m.saddled = true; m.persistent = true;
        if (!p.creative) this.consume(slot);
        this.sound('place:wood', m.x, m.y + 0.8, m.z, 0.5, 1.3);
        pushChat(`${m.spec.name} saddled! Right-click it again to climb on.`);
        return true;
      }
      if (m.saddled && !m.rider && !this.riding && m.alive) {
        const feeds = m instanceof FarmAnimal && !!id && (FARM_FOOD[m.mobType] ?? []).includes(id);
        if (p.sneaking && !id) {
          if (dry) return true;
          m.saddled = false;
          this.entities.spawnItem(makeStack('saddle'), m.x, m.y + 0.8, m.z);
          pushChat(`The saddle comes off.`);
          return true;
        }
        if (!feeds) {
          if (dry) return true;
          this.mount(m);
          return true;
        }
      }
    }
    // ---- 2.9: milk
    if (id === 'bucket' && m instanceof FarmAnimal && m.mobType === 'cow') {
      if (dry) return !m.isBaby;
      if (m.isBaby) { pushChat('This calf is too young to milk.'); return true; }
      if (!p.creative) {
        const s = this.inventory.get(slot)!;
        if (s.count <= 1) this.inventory.slots[slot] = makeStack('milk_bucket');
        else { s.count--; const left = this.inventory.add(makeStack('milk_bucket')); if (left) this.dropStack(makeStack('milk_bucket')); }
        this.inventory.changed();
      }
      this.sound('bucket_fill', m.x, m.y + 0.8, m.z, 0.6, 1.3);
      pushChat('You milk the cow. Drink the Milk Bucket to clear every potion effect.');
      return true;
    }
    if (m instanceof Sporecap && id === 'shears') {
      if (dry) return true;
      const r = m.shear(this);
      if (r === 'sheared') {
        this.progress.grant('spore_shear');
        if (!p.creative && this.inventory.damageItem(slot, 1)) this.sound('tool_break', p.x, p.eyeY, p.z);
      } else if (r === 'young') pushChat('This little Sporecap has no cap to shear yet.');
      else if (r === 'bare') pushChat('This Sporecap has no cap right now. It grows back in a few minutes.');
      return true;
    }
    if (m instanceof Sheep) {
      if (id === 'shears') {
        if (dry) return true;
        const r = m.shear(this);
        if (r === 'sheared') {
          this.progress.add('sheep_sheared');
          if (!p.creative && this.inventory.damageItem(slot, 1)) this.sound('tool_break', p.x, p.eyeY, p.z);
        } else if (r === 'young') pushChat('This lamb is too young to shear.');
        else if (r === 'bare') pushChat('This sheep has no wool yet. It grows back after it eats some grass.');
        return true;
      }
      const c = id && id.endsWith('_dye') ? id.slice(0, -4) as DyeColor : null;
      if (c && (DYE_COLORS as readonly string[]).includes(c)) {
        if (dry) return true;
        if (m.dye(this, c) === 'dyed') {
          if (!p.creative) this.consume(slot);
          this.progress.grant('dye_sheep');
        }
        return true;
      }
    }
    if (m instanceof FarmAnimal && id && (FARM_FOOD[m.mobType] ?? []).includes(id)) {
      if (dry) return true;
      const r = m.feed(this);
      if (r !== 'no' && !p.creative) this.consume(slot);
      return true;   // (never eats the apple or carrot you meant for it)
    }
    if (m instanceof Fox) {
      const food = id && FOX_FOOD[id] !== undefined ? id : null;
      if (!m.tamed && !(food && FOX_TAMING_FOOD.includes(food))) return false;
      if (!food && p.sneaking) return false;
      if (dry) return true;
      const r = food ? m.feed(this, food) : 'no';
      if ((r === 'tamed' || r === 'failed' || r === 'healed') && !p.creative) this.consume(slot);
      if (r === 'tamed') {
        this.progress.grant('fox');
        this.progress.add('foxes_tamed');
        pushChat(`${NAMES.fox} is your pet now! Right-click it to make it sit or follow. A Name Tag gives it a name of its own.`);
      } else if (m.tamed && (r === 'no' || r === 'full')) {
        m.toggleSit(this);
        pushChat(m.sitting ? `${who} sits and stays.` : `${who} follows you.`);
      }
      return true;
    }
    // 2.40: a Battle Flag held out to a wild Wildling or a villager
    if (id === 'battle_flag' && ((m instanceof Wildling && !m.caught) || (m instanceof Villager && !(m instanceof WanderingTrader)))) {
      if (!dry) this.battles.start(m);
      return true;
    }
    if (m instanceof Wildling) {
      if (!m.caught) return false;
      const food = id && WILD_FOOD[id] ? id : null;
      if (!food && p.sneaking) return false;
      if (dry) return true;
      const r = food ? m.feed(this, food) : 'no';
      if (r === 'healed' && !p.creative) this.consume(slot);
      if (r === 'no' || r === 'full') {
        m.toggleSit(this);
        pushChat(m.sitting ? `${who} stays here.` : `${who} follows you.`);
      }
      return true;
    }
    if (m instanceof Hootlet) {
      const food = id && HOOTLET_FOOD.includes(id) ? id : null;
      if (!m.tamed && !food) return false;
      if (!food && p.sneaking) return false;
      if (dry) return true;
      const r = food ? m.feed(this, food) : 'no';
      if ((r === 'tamed' || r === 'failed' || r === 'healed') && !p.creative) this.consume(slot);
      if (r === 'tamed') {
        if (m.mobType === 'hootlet') { this.progress.grant('hootlet'); this.progress.add('hootlets_tamed'); }
        pushChat(`The ${m.spec.name} is your companion now! It will warn you of danger and perch on your shoulder when you stand still. Right-click it to make it stay or follow.`);
      } else if (m.tamed && (r === 'no' || r === 'full')) {
        m.toggleSit(this);
        pushChat(m.sitting ? `${who} stays here.` : `${who} flutters after you.`);
      }
      return true;
    }
    if (m instanceof Dolphin) {   // 2.43
      if (!isFishItem(id)) return false;
      if (dry) return true;
      if (m.feed(this)) { if (!p.creative) this.consume(slot); this.feedDolphin(m); }
      return true;
    }
    if (m instanceof Axolotl) {
      if (!isFishItem(id)) return false;
      if (dry) return true;
      const r = m.feed(this);
      if (r === 'fed') {
        if (!p.creative) this.consume(slot);
        this.progress.grant('axolotl');
        this.progress.add('axolotls_fed');
      } else pushChat(`${who} is full.`);
      return true;
    }
    if (m instanceof SnowPal && !p.sneaking) {
      if (dry) return true;
      m.toggleFollow(this);
      pushChat(m.following ? `${who} will follow you.` : `${who} will guard this spot.`);
      return true;
    }
    return false;
  }

  /** 2.3 (touch): should a tap on this creature use it (right-click) rather than hit it? */
  mobUseWanted(m: Mob): boolean {
    if (m instanceof Villager || m instanceof Hound) return true;
    if (m instanceof Ashboar && this.inventory.selectedStack?.id === ASHBOAR_FOOD) return true;
    return this.useOnMob(m, true);
  }

  /** The creature a Name Tag is being written for (the name-tag screen is open). */
  nameTagFor: Mob | null = null;
  /** 2.11.1: the Name Tag screen is naming the player, not a creature. */
  nameTagSelf = false;
  /** 0 first person, 1 behind you, 2 in front of you (V). */
  viewMode = 0;
  private body: PlayerBody;
  /** The view button (V, or the touch button). */
  cycleView(): void {
    this.viewMode = (this.viewMode + 1) % 3;
    pushChat(['First-person view', 'Behind-you view', 'Front view'][this.viewMode]);
  }

  /** The name-tag screen's Done: names the creature and uses up the tag. */
  applyNameTag(text: string): boolean {
    if (this.nameTagSelf) {
      this.nameTagSelf = false;
      const nm = text.replace(/\s+/g, ' ').trim().slice(0, NAME_TAG_MAX);
      const sl = this.inventory.selectedStack?.id === 'name_tag' ? this.inventory.selected : -1;
      if (!nm || (!this.player.creative && sl < 0)) return false;
      if (!this.player.creative) this.consume(sl);
      this.player.name = nm;
      this.sound('pop', this.player.x, this.player.y + 1.8, this.player.z, 0.6, 1.2);
      this.progress.grant('nametag');
      this.progress.add('names_given');
      pushChat(`You are now called ${nm}. Press V (or the view button) to see your name.`);
      if (this.viewMode === 0) this.viewMode = 2;
      return true;
    }
    const m = this.nameTagFor;
    this.nameTagFor = null;
    const p = this.player;
    const name = text.replace(/\s+/g, ' ').trim().slice(0, NAME_TAG_MAX);
    if (!m || !name || !m.alive || m.removed || m.distanceTo(p.x, p.y, p.z) > 10) return false;
    const slot = this.inventory.selectedStack?.id === 'name_tag' ? this.inventory.selected : -1;
    if (!p.creative) {
      if (slot < 0) return false;
      this.consume(slot);
    }
    const old = m.nameTag;
    m.nameTag = name;
    m.persistent = true;
    this.sound('pop', m.x, m.y + m.height, m.z, 0.6, 1.2);
    this.effect('happy', m.x, m.y + m.height, m.z, 8);
    this.progress.grant('nametag');
    this.progress.add('names_given');
    pushChat(old ? `${old} is now called ${name}.` : `This ${m.spec.name} is now called ${name}.`);
    return true;
  }

  private attack(mob: Mob): void {
    const p = this.player;
    const spear = this.inventory.selectedStack && getItem(this.inventory.selectedStack.id).tool?.type === 'spear';
    if (spear && this.spearCooldown > 0) return;
    if (mob.petOfPlayer && !(mob instanceof SnowPal && p.sneaking)) {   // your own companion shrugs off a stray swipe (sneak and hit a Snow Pal to break it up)
      this.hand.swing();
      return;
    }
    this.playerAttacked(mob);
    const held = this.inventory.selectedStack;
    const def = held ? getItem(held.id) : null;
    let dmg = def ? def.attack : 1;
    const keen = runeLevel(held, 'keen');
    if (keen) dmg += 0.5 * keen + 0.5;
    if (this.potions.has('might')) dmg += 3;
    if (spear) {
      this.spearCooldown = 12;
      if (p.sprinting) dmg += 2;                                       // a running thrust
      if (mob.distanceTo(p.x, p.y, p.z) >= 3.6) this.progress.grant('long_reach');
    }
    const crit = !p.onGround && p.vy < 0 && !p.inWater && !p.flying;
    if (crit) { dmg *= 1.5; this.effect('crit', mob.x, mob.y + mob.height * 0.7, mob.z, 10); }
    const [dx, , dz] = this.lookDir();
    mob.hurt(dmg, this, dx * (p.sprinting ? 1.6 : 1), dz * (p.sprinting ? 1.6 : 1), true);
    this.progress.add('damage_dealt', dmg);
    const flame = runeLevel(held, 'flame');
    if (flame && !mob.spec.fireproof && !mob.petOfPlayer) {
      mob.fireTicks = Math.max(mob.fireTicks, flame * 60);
      this.progress.grant('flame_edge');
    }
    p.addExhaustion(0.1);
    this.sound('hit', mob.x, mob.y + 1, mob.z, 0.6, 1);
    if (held && def?.tool && !p.creative) {
      if (this.inventory.damageItem(this.inventory.selected, def.tool.type === 'sword' || def.tool.type === 'spear' ? 1 : 2)) this.sound('tool_break', p.x, p.eyeY, p.z);
    }
    if (p.sprinting) p.sprinting = false;
    this.hand.swing();
  }

  private continueBreaking(pressed: boolean): void {
    const p = this.player;
    const t = this.target!;
    const held = this.inventory.selectedStack;
    if (this.breakDelay > 0) return;
    if (p.creative) {
      if (!pressed && this.tickCount % 5 !== 0) return;
      if (held && ['sword', 'spear'].includes(getItem(held.id).tool?.type ?? '')) return;
      this.hand.swing();
      this.breakBlockAt(t.x, t.y, t.z, false, true);
      this.breakDelay = 5;
      return;
    }
    const b = this.breaking;
    if (!b || b.x !== t.x || b.y !== t.y || b.z !== t.z || b.block !== t.block) {
      this.breaking = { x: t.x, y: t.y, z: t.z, block: t.block, progress: 0 };
      if (t.block === B.NOTE_BLOCK) this.playNote(t.x, t.y, t.z);
    }
    const br = this.breaking!;
    const inc = breakProgressPerTick(t.block, held, p.eyeInWater, p.onGround || p.flying);
    if (inc <= 0) { this.crack.hide(); return; }
    br.progress += inc;
    if (this.tickCount % 4 === 0) {
      this.hand.swing();
      this.sound('hit:' + B.getBlock(t.block).sound, t.x + 0.5, t.y + 0.5, t.z + 0.5, 0.5, 0.6);
      this.particles.hitSpark(t.x + 0.5 + t.nx * 0.51, t.y + 0.5 + t.ny * 0.51, t.z + 0.5 + t.nz * 0.51, this.models.particleColors(t.block), this.brightnessAt(t.px, t.py, t.pz));
    }
    if (br.progress >= 1) {
      this.breakBlockAt(t.x, t.y, t.z, true, true);
      this.breaking = null;
      this.breakDelay = 5;
      this.crack.hide();
    } else this.crack.show(t.x, t.y, t.z, br.progress, this.selectionOf(t.block, t.x, t.y, t.z));
  }

  /** Removes a block with drops/effects. `byPlayer` applies tool wear and stats. */
  breakBlockAt(x: number, y: number, z: number, drops: boolean, byPlayer: boolean): void {
    const id = this.world.getBlock(x, y, z);
    if (id === B.AIR || id === UNLOADED || B.IS_WATER[id]) return;
    const def = B.getBlock(id);
    const p = this.player;
    const held = this.inventory.selectedStack;
    if (def.hardness < 0 && !(byPlayer && p.creative)) return;
    const light = this.brightnessAt(x, y + 1, z);
    // containers spill their contents
    const be = this.world.blockEntities.get(posKey(x, y, z));
    if (be && be.type === 'jukebox' && be.disc) { this.scatter(be.disc, x + 0.5, y + 0.5, z + 0.5); be.disc = null; this.jukes.delete(posKey(x, y, z)); }
    if (be && (be.type === 'chest' || be.type === 'furnace' || be.type === 'brewing' || be.type === 'tree')) {
      if (be.type === 'chest' && (be as ChestEntity).loot) this.fillLoot(be as ChestEntity, x, y, z);
      for (const s of be.items) if (s) this.scatter(s, x + 0.5, y + 0.5, z + 0.5);
    }
    this.world.setBlock(x, y, z, B.AIR, byPlayer ? 'player' : 'physics');
    this.particles.blockBreak(x, y, z, this.models.particleColors(id), light);
    if (byPlayer && id === B.COBWEB) this.progress.add('cobwebs_cut');
    // two-block structures (doors, beds) go together and drop one item
    let dropDef = def;
    const partner = partnerOf(id, x, y, z);
    if (partner) {
      const pid = this.world.getBlock(partner[0], partner[1], partner[2]);
      const pd = B.getBlock(pid);
      if (pd.variantOf === def.variantOf && pd.half !== def.half) {
        this.world.setBlock(partner[0], partner[1], partner[2], B.AIR, byPlayer ? 'player' : 'physics');
        if (!def.drops.length) dropDef = pd;
      }
    }
    this.sound('break:' + def.sound, x + 0.5, y + 0.5, z + 0.5, 0.8, 0.9 + Math.random() * 0.2);
    const harvest = !byPlayer || canHarvest(def, held);
    if (drops && !(byPlayer && p.creative) && harvest) {
      const bounty = byPlayer && ORES.has(id) ? runeLevel(held, 'bounty') : 0;
      for (const d of dropDef.drops) {
        if (d.chance !== undefined && Math.random() > d.chance) continue;
        let n = d.min + Math.floor(Math.random() * (d.max - d.min + 1));
        if (bounty) n *= 1 + Math.max(0, Math.floor(Math.random() * (bounty + 2)) - 1);
        if (n > 0) this.entities.spawnItem({ id: d.item, count: n }, x + 0.5, y + 0.3, z + 0.5);
      }
      if (def.xp[1] > 0) {
        const xp = def.xp[0] + Math.floor(Math.random() * (def.xp[1] - def.xp[0] + 1));
        if (xp > 0) this.spawnXp(xp, x + 0.5, y + 0.5, z + 0.5);
      }
    }
    if (byPlayer) {
      this.progress.add('blocks_mined');
      if (id === B.WHEAT[7] || id === B.CARROTS[3] || id === B.POTATOES[3]) this.progress.grant('harvest');
      p.addExhaustion(0.005);
      if (id === B.PUMPKIN || id === B.MELON) this.progress.grant('patch');
      if (id === B.STONE && harvest) this.progress.grant('stone');
      if (id === B.SPAWNER) { this.progress.grant('spawner'); this.progress.add('spawners_broken'); }
      if (id === B.EMBER_ORE && harvest) this.progress.grant('ember');
      const tool = held ? getItem(held.id).tool : undefined;
      if (tool && !p.creative && def.hardness > 0) {
        if (this.inventory.damageItem(this.inventory.selected, tool.type === 'sword' || tool.type === 'spear' ? 2 : 1)) this.sound('tool_break', p.x, p.eyeY, p.z);
      }
    }
  }

  private use(pressed: boolean): void {
    const p = this.player;
    const t = this.target;
    // 2.10: Fish Jars
    if (t && !p.sneaking && pressed && (t.block === B.FISH_JAR_EMPTY || B.fishInJar(t.block) !== null) && this.useJar(t.x, t.y, t.z, t.block)) { this.hand.swing(); return; }
    // interact with functional blocks
    if (t && !p.sneaking && pressed) {
      const def = B.getBlock(t.block);
      if (def.interact) {
        this.hand.swing();
        this.interactWith(t.x, t.y, t.z, def.interact);
        return;
      }
    }
    for (const slotIndex of [this.inventory.selected, OFFHAND]) {
      const held = this.inventory.get(slotIndex);
      if (!held) continue;
      const def = getItem(held.id);
      if (def.kind === 'armor' && pressed && slotIndex !== OFFHAND) {
        const a = ARMOR_START + def.armor!.slot;
        if (!this.inventory.get(a)) {
          this.inventory.slots[a] = held;
          this.inventory.slots[slotIndex] = null;
          this.inventory.changed();
          this.progress.grant('armor');
          this.sound('place:wool', p.x, p.y, p.z, 0.5);
          return;
        }
      }
      if (def.kind === 'spawn' && t && pressed && t.block === B.SPAWNER) {
        // a spawn egg on a Monster Cage changes the creature it makes
        this.spawners.entity(t.x, t.y, t.z).mob = def.spawn as string;
        if (!p.creative) this.consume(slotIndex);
        this.sound('pop', t.x + 0.5, t.y + 0.5, t.z + 0.5, 0.5, 0.8);
        this.hand.swing();
        return;
      }
      if (def.kind === 'spawn' && t && pressed) {
        const m = this.entities.spawnMob(def.spawn as MobType, t.px + 0.5, t.py, t.pz + 0.5, this);
        m.persistent = true;
        if (!p.creative) this.consume(slotIndex);
        this.hand.swing();
        return;
      }
      // 2.3: throw a snowball (holding the button keeps throwing); Coal on two stacked Snow Blocks makes a Snow Pal
      if (isCaptureOrb(held.id) && slotIndex !== OFFHAND) { this.throwOrb(slotIndex, held.id); this.hand.swing(); return; }
      if (held.id === 'creature_ledger' && pressed) { this.engine.openOverlay('ledger'); return; }
      if (held.id === 'snowball' && slotIndex !== OFFHAND) { this.throwSnowball(slotIndex); this.hand.swing(); return; }
      if (held.id === 'glass_bottle' && pressed && slotIndex !== OFFHAND) {
        if (this.fillBottle(slotIndex)) { this.hand.swing(); this.useDelay = 6; return; }
        continue;
      }
      if (held.id.startsWith('splash_') && pressed && slotIndex !== OFFHAND) {
        const info = effectOfItem(held.id);
        if (info) { this.throwSplash(slotIndex, info.effect.id); this.hand.swing(); return; }
      }
      if (t && pressed && held.id === 'coal' && t.block === B.SNOW && this.buildSnowPal(t.x, t.y, t.z, slotIndex)) { this.hand.swing(); return; }
      if (t && pressed && (held.id === 'torch' || held.id === 'lava_bucket') && this.tryLightGate(t, slotIndex)) { this.hand.swing(); return; }
      if (t && pressed && held.id === 'star_lens' && this.tryLightStargate(t, slotIndex)) { this.hand.swing(); return; }
      // 2.36: the Dragon Whistle calls all your dragons (sneak: they all sit)
      if (held.id === 'dragon_whistle' && pressed) { this.blowWhistle(p.sneaking); this.hand.swing(); return; }
      // 2.35: a Dragon Egg used on the ground hatches a dragon that is already yours
      if (t && pressed && held.id.startsWith('dragon_egg_') && slotIndex !== OFFHAND) {
        const el = held.id.slice('dragon_egg_'.length) as Element;
        if (!DRAGON_ELEMENTS.includes(el)) return;
        const dr = this.entities.spawnMob('dragon', t.px + 0.5, t.py, t.pz + 0.5, this) as Dragon;
        const mix = (DRAGON_ELEMENTS as string[]).includes(held.mix ?? '') ? held.mix as Element : null;
        dr.setElement(el, mix);
        dr.tame();
        if (held.mix !== undefined) dr.young = YOUNG_TICKS;
        this.progress.grant('dragon_friend');
        if (!p.creative) this.consume(slotIndex);
        this.effect('poof', dr.x, dr.y + 0.6, dr.z, 20);
        this.sound('drake_wings', dr.x, dr.y + 1, dr.z, 0.8, 1.5);
        if (dr.young) pushChat(`A little ${dr.elementName} dragon hatches! It will be big enough to ride in about 10 minutes, or sooner if you feed it Dragon Treats.`);
        else pushChat(`${el === 'ice' || el === 'electric' ? 'An' : 'A'} ${el} dragon hatches, and it is yours! Use it to make it sit or follow. Put a Dragon Saddle on it to fly.`);
        this.hand.swing(); return;
      }
      // 2.10: Fireworks
      if (held.id === 'firework' && pressed && slotIndex !== OFFHAND) { this.launchFirework(slotIndex); this.hand.swing(); return; }
      // 2.34: Sky Rockets — glide boost when airborne, normal launch on ground
      if (rocketTier(held.id) && pressed && slotIndex !== OFFHAND) {
        if (this.player.gliding) { this.boostGlide(slotIndex); } else { this.launchSkyRocket(slotIndex); }
        this.hand.swing(); return;
      }
      // 2.4: Party Poppers and Party Bags
      if (held.id === 'party_popper' && pressed && slotIndex !== OFFHAND) { this.popParty(slotIndex); this.hand.swing(); return; }
      if (held.id === 'party_bag' && pressed && slotIndex !== OFFHAND) {
        if (p.sneaking) this.tipOutBag(slotIndex); else this.openBag(slotIndex);
        this.hand.swing();
        return;
      }
      if (def.kind === 'bucket' && pressed) {
        const pour = held.id === 'water_bucket' ? B.WATER : held.id === 'lava_bucket' ? B.LAVA : null;
        if (this.useBucket(slotIndex, pour)) { this.hand.swing(); return; }
        continue;
      }
      if (def.kind === 'boat' && pressed) {
        if (this.placeBoat(slotIndex)) { this.hand.swing(); return; }
        continue;
      }
      if (MAP_ITEMS[held.id] && pressed && slotIndex !== OFFHAND) {
        this.useMap(slotIndex);
        this.hand.swing();
        return;
      }
      if (def.kind === 'rod' && pressed && slotIndex !== OFFHAND) {
        this.useRod(slotIndex);
        this.hand.swing();
        return;
      }
      if (t && pressed && (def.tool?.type === 'hoe' || def.tool?.type === 'shovel') && this.tillOrPath(t, slotIndex, def.tool.type)) { this.hand.swing(); return; }
      if (t && pressed && held.id === 'painting') {
        const f = faceFacing(t.face);
        const pt = f ? placePainting(this, t.x, t.y, t.z, f, t.hx, t.hy, t.hz) : null;
        if (pt) {
          this.sound('place:wood', pt.x, pt.y, pt.z, 0.8, 1);
          this.progress.grant('painting');
          if (!p.creative) this.consume(slotIndex);
          this.hand.swing();
          return;
        }
        continue;
      }
      if (t && pressed && held.id === 'armour_stand' && slotIndex !== OFFHAND) {
        if (this.placeStand(t, slotIndex)) { this.hand.swing(); return; }
        continue;
      }
      if (t && pressed && held.id === 'bone_meal') {
        if (this.useBoneMeal(t.x, t.y, t.z)) { if (!p.creative) this.consume(slotIndex); this.hand.swing(); return; }
        continue;
      }
      if (def.block !== undefined && t) {
        const boxes: AABB[] = [];
        for (const e of this.entities.list) if ((e instanceof Mob && e.alive) || (e instanceof ArmourStand && !e.removed)) boxes.push(e.box);
        const place = resolvePlacement(this.world, t, def.block, p.box, p.yaw, boxes, p.pitch);
        if (!place) continue;
        const [ex, ey, ez] = this.eye();
        if (Math.hypot(place.x + 0.5 - ex, place.y + 0.5 - ey, place.z + 0.5 - ez) > this.reach() + 1) return;
        for (const b of place.all) {
          const old = this.world.getBlock(b.x, b.y, b.z);
          if (needsSupport(old) && !B.IS_SOLID[old]) this.washOut(b.x, b.y, b.z, old);
          this.world.setBlock(b.x, b.y, b.z, b.block, 'player');
        }
        this.sound('place:' + B.getBlock(place.block).sound, place.x + 0.5, place.y + 0.5, place.z + 0.5, 0.8, 0.8);
        this.progress.add('blocks_placed');
        if (place.block === B.TORCH) this.progress.grant('torch');
        if (!p.creative) this.consume(slotIndex);
        this.hand.swing();
        const pd = B.getBlock(place.block);
        if (pd.shape === 'sign' || pd.shape === 'wall_sign') {
          // a new sign: blank text, turned to face the player, and straight into the editor
          const be: SignEntity = { type: 'sign', lines: ['', '', '', ''] };
          if (pd.shape === 'sign') be.rot = ((Math.round(p.yaw / (Math.PI / 8)) % 16) + 16) % 16;
          this.world.blockEntities.set(posKey(place.x, place.y, place.z), be);
          this.signs.refresh();
          this.engine.openSignEditor(place.x, place.y, place.z);
        }
        return;
      }
    }
  }

  /** Rune Table: inscribes offer `tier` (1..3) on the item in the table. Returns true on success. */
  inscribe(tier: number): boolean {
    const p = this.player;
    const item = this.runeSlots.get(0), shards = this.runeSlots.get(1);
    if (!item || !canInscribe(item)) return false;
    const offer = runeOffers(item, p.runeSeed)[tier - 1];
    if (!offer) return false;
    if (!p.creative) {
      if (p.xpLevel < offer.minLevel || !shards || shards.count < offer.cost) return false;
      p.xpLevel -= offer.cost;
      shards.count -= offer.cost;
      if (shards.count <= 0) this.runeSlots.slots[1] = null;
    }
    this.runeSlots.slots[0] = { ...item, ench: { ...(offer.runes as Record<string, number>) } };
    this.runeSlots.changed();
    p.runeSeed = (Math.random() * 0x7fffffff) | 0;
    this.progress.grant('runes');
    this.progress.add('items_inscribed');
    this.sound('runes', p.x, p.eyeY, p.z, 0.8);
    this.pushHud(true);
    return true;
  }

  /** Total Warding on worn armour plus Soft Landing on boots for falls (reference-game "protection points"). */
  private protection(kind: string): number {
    let epf = 0;
    for (let i = 0; i < 4; i++) {
      const a = this.inventory.get(ARMOR_START + i);
      epf += runeLevel(a, 'warding');
      if (kind === 'fall' && i === 3) epf += 3 * runeLevel(a, 'soft_landing');
    }
    return Math.min(20, epf);
  }

  plunderLevel(): number {
    return runeLevel(this.inventory.selectedStack, 'plunder');
  }

  private interactWith(x: number, y: number, z: number, kind: NonNullable<B.Interaction>): void {
    if (kind === 'door') this.toggleDoor(x, y, z);
    else if (kind === 'bed') this.trySleep(x, y, z);
    else if (kind === 'gate') this.toggleGate(x, y, z);
    else if (kind === 'trapdoor') this.toggleTrapdoor(x, y, z);
    else if (kind === 'sign') this.useSign(x, y, z);
    else if (kind === 'pot') this.usePot(x, y, z);
    else if (kind === 'bell') this.villages.ring(x, y, z);
    else if (kind === 'cake') this.eatCake(x, y, z);
    else if (kind === 'tunebox') this.openTuneBox(x, y, z);
    else if (kind === 'lever') this.throwLever(x, y, z);
    else if (kind === 'button') this.pressSwitch(x, y, z, B.STONE_BUTTON, B.STONE_BUTTON_ON);
    else if (kind === 'bush') this.pickBerries(x, y, z);
    else if (kind === 'race') this.races.open(x, y, z);
    else if (kind === 'hive') this.useHive(x, y, z);
    else if (kind === 'altar') this.useAltar(x, y, z);
    else if (kind === 'delay') this.machines.setDelay(x, y, z);
    else if (kind === 'jukebox') this.useJukebox(x, y, z);
    else if (kind === 'note') this.tuneNote(x, y, z);
    else if (kind === 'storm_bell') { if (this.star) this.star.ringBell(x, y, z); else pushChat('The Storm Bell is silent here.'); }
    else this.engine.openBlockScreen(x, y, z, kind);
  }

  /** Selection box of a block at a position (fences and panes depend on their neighbours). */
  selectionOf(block: number, x: number, y: number, z: number): number[] {
    return B.selectionAt((a, b, c) => this.world.getBlock(a, b, c), block, x, y, z);
  }

  // ======================================================================= decoration
  /** Fence gates swing open away from the player (turning round if opened from the other side). */
  toggleGate(x: number, y: number, z: number): void {
    const d = B.getBlock(this.world.getBlock(x, y, z));
    if (d.shape !== 'gate' || !d.facing) return;
    let f = d.facing;
    if (!d.open) {
      const look = lookFacing(this.player.yaw);
      if (look === B.OPPOSITE[f]) f = look;
    }
    this.world.setBlock(x, y, z, B.gateId(f, !d.open), 'player');
    this.sound(d.open ? 'door_close' : 'door_open', x + 0.5, y + 0.5, z + 0.5, 0.6, 1.15 + Math.random() * 0.1);
  }

  toggleTrapdoor(x: number, y: number, z: number): void {
    const d = B.getBlock(this.world.getBlock(x, y, z));
    if (d.shape !== 'trapdoor' || !d.facing) return;
    this.world.setBlock(x, y, z, B.trapdoorId(d.facing, d.half === 'top' ? 'top' : 'bottom', !d.open), 'player');
    this.sound(d.open ? 'door_close' : 'door_open', x + 0.5, y + 0.5, z + 0.5, 0.6, 1.3 + Math.random() * 0.1);
  }

  /** Right-clicking a sign: a dye colours its text, anything else opens the editor. */
  useSign(x: number, y: number, z: number): void {
    const key = posKey(x, y, z);
    let be = this.world.blockEntities.get(key) as SignEntity | undefined;
    if (!be || be.type !== 'sign') { be = { type: 'sign', lines: ['', '', '', ''] }; this.world.blockEntities.set(key, be); }
    const held = this.inventory.selectedStack;
    const dye = held && held.id.endsWith('_dye') ? held.id.slice(0, -4) : null;
    if (dye && (DYE_COLORS as readonly string[]).includes(dye)) {
      if ((be.color ?? 'black') === dye) return;
      be.color = dye;
      if (!this.player.creative) this.consume(this.inventory.selected);
      this.signs.refresh();
      this.sound('place:wool', x + 0.5, y + 0.5, z + 0.5, 0.5, 1.4);
      return;
    }
    this.engine.openSignEditor(x, y, z);
  }

  /** Text typed into the sign editor (up to four lines). */
  setSignText(lines: string[]): void {
    const s = this.signPos;
    if (!s) return;
    const be = this.world.blockEntities.get(posKey(s.x, s.y, s.z)) as SignEntity | undefined;
    if (!be || be.type !== 'sign') return;
    be.lines = [0, 1, 2, 3].map((i) => (lines[i] ?? '').slice(0, 24));
    this.signs.refresh();
  }

  /** The sign editor closed. */
  finishSign(): void {
    const s = this.signPos;
    this.signPos = null;
    if (!s) return;
    const be = this.world.blockEntities.get(posKey(s.x, s.y, s.z)) as SignEntity | undefined;
    if (be?.type === 'sign' && be.lines.some((l) => l.trim())) this.progress.grant('sign');
    this.signs.refresh();
  }

  /** Flower pots: put a flower, cactus or dry shrub in, or take the plant back out. */
  usePot(x: number, y: number, z: number): void {
    const id = this.world.getBlock(x, y, z);
    const plant = B.potPlant(id);
    const p = this.player;
    if (plant) {
      this.world.setBlock(x, y, z, B.FLOWER_POT, 'player');
      if (!p.creative) { const left = this.giveItem(makeStack(plant)); if (left) this.scatter(makeStack(plant), x + 0.5, y + 0.6, z + 0.5); }
      this.sound('place:grass', x + 0.5, y + 0.5, z + 0.5, 0.7, 1.1);
      return;
    }
    const held = this.inventory.selectedStack;
    if (id !== B.FLOWER_POT || !held || B.POTTED[held.id] === undefined) return;
    this.world.setBlock(x, y, z, B.POTTED[held.id], 'player');
    if (!p.creative) this.consume(this.inventory.selected);
    this.sound('place:grass', x + 0.5, y + 0.5, z + 0.5, 0.7, 1);
  }

  /** Takes a painting off the wall (dropping it unless in Creative). */
  breakPainting(pt: Painting, drop: boolean): void {
    if (pt.removed) return;
    pt.removed = true;
    this.sound('break:wood', pt.x, pt.y, pt.z, 0.8, 1);
    this.particles.blockBreak(pt.x - 0.5, pt.y - 0.5, pt.z - 0.5, this.models.particleColors(B.PLANKS), this.brightnessAt(pt.x, pt.y, pt.z), 12);
    if (drop) this.entities.spawnItem(makeStack('painting'), pt.x, pt.y, pt.z);
  }

  // ======================================================================= armour stands (2.1)
  /** Stands an armour stand on the spot the player is looking at, facing them. */
  private placeStand(t: RayHit, slot: number): boolean {
    const p = this.player;
    const x = t.px, y = t.py, z = t.pz;
    const here = this.world.getBlock(x, y, z), up = this.world.getBlock(x, y + 1, z);
    if (here === UNLOADED || up === UNLOADED || B.IS_SOLID[here] || B.IS_SOLID[up] || B.IS_LAVA[here]) return false;
    if (needsSupport(here) && !B.IS_FLUID[here]) return false;      // not on top of a flower or a torch
    if (this.entities.stands().some((s) => Math.floor(s.x) === x && Math.floor(s.z) === z && Math.abs(s.y - y) < 1.5)) return false;
    const box = AABB.fromFeet(x + 0.5, y, z + 0.5, STAND_WIDTH, STAND_HEIGHT);
    if (boxCollides(this.world, box)) return false;
    // face the player, turned to the nearest eighth of a circle
    const yaw = Math.round(Math.atan2(-(p.x - (x + 0.5)), -(p.z - (z + 0.5))) / (Math.PI / 4)) * (Math.PI / 4);
    const st = new ArmourStand(yaw);
    st.setPos(x + 0.5, y, z + 0.5);
    this.entities.add(st);
    this.sound('place:wood', x + 0.5, y + 0.5, z + 0.5, 0.8, 0.9);
    if (!p.creative) this.consume(slot);
    return true;
  }

  /**
   * Right-click on a stand. Holding armour: it goes on (swapping what was there);
   * holding anything else: it goes in the stand's hand. Empty hand: take back the
   * piece you aim at (or what it holds, or whatever is left); sneaking with an
   * empty hand swaps your whole set of armour with the stand's.
   */
  useStand(st: ArmourStand, at: number): void {
    const p = this.player;
    const inv = this.inventory;
    const sel = inv.selected;
    const held = inv.get(sel);
    const loud = (pitch: number) => this.sound('place:wool', st.x, st.y + 1, st.z, 0.6, pitch);
    if (!held && p.sneaking) {
      let moved = false;
      for (let i = 0; i < 4; i++) {
        const mine = inv.get(ARMOR_START + i), theirs = st.items[i];
        if (!mine && !theirs) continue;
        inv.slots[ARMOR_START + i] = theirs;
        st.items[i] = mine;
        moved = true;
      }
      if (moved) {
        inv.changed();
        loud(1.1);
        if (st.items.slice(0, 4).some(Boolean)) this.progress.grant('stand');
        if (inv.armorPoints() > 0) this.progress.grant('armor');
      }
      return;
    }
    if (held) {
      const def = getItem(held.id);
      const slot = def.armor ? def.armor.slot : STAND_HAND;
      const old = st.items[slot];
      st.items[slot] = { ...cloneStack(held)!, count: 1 };
      held.count--;
      inv.slots[sel] = held.count > 0 ? held : null;
      if (old) {
        if (!inv.slots[sel]) inv.slots[sel] = old;
        else { const left = inv.add(old); if (left > 0) this.entities.spawnItem({ ...old, count: left }, st.x, st.y + 1, st.z); }
      }
      inv.changed();
      loud(def.armor ? 1 : 1.3);
      if (def.armor) this.progress.grant('stand');
      return;
    }
    // empty hand: the piece at the height aimed at, else what it holds, else anything
    const band = at >= 1.45 ? 0 : at >= 0.95 ? 1 : at >= 0.3 ? 2 : 3;
    const order = [band, STAND_HAND, 0, 1, 2, 3];
    const i = order.find((k) => st.items[k]);
    if (i === undefined) return;
    inv.slots[sel] = st.items[i];
    st.items[i] = null;
    inv.changed();
    loud(0.85);
  }

  /** A hit on a stand: it wobbles; a second hit soon after knocks it down. */
  hitStand(st: ArmourStand): void {
    const p = this.player;
    this.sound('hit:wood', st.x, st.y + 1, st.z, 0.6, 1.1);
    if (!st.hit(p.creative)) return;
    st.removed = true;
    this.sound('break:wood', st.x, st.y + 1, st.z, 0.8, 1);
    this.particles.blockBreak(st.x - 0.5, st.y, st.z - 0.5, this.models.particleColors(B.PLANKS), this.brightnessAt(st.x, st.y + 1, st.z), 14);
    st.dropAll(this.entities, !p.creative);
  }

  // ======================================================================= 2.3 snow day
  /** Throws a snowball where the player is looking. */
  private throwSnowball(slot: number): void {
    const p = this.player;
    const [ex, ey, ez] = this.eye();
    const [dx, dy, dz] = this.lookDir();
    const speed = 1.5;
    this.entities.spawnSnowball(ex + dx * 0.4, ey - 0.1 + dy * 0.4, ez + dz * 0.4, dx * speed + p.vx, dy * speed + (p.onGround ? 0 : p.vy * 0.5), dz * speed + p.vz, null);
    this.sound('throw', p.x, p.eyeY, p.z, 0.5, 0.9 + Math.random() * 0.25);
    if (!p.creative) this.consume(slot);
    this.progress.grant('snowball');
    this.progress.add('snowballs_thrown');
    this.useDelay = 5;
  }

  /** Coal used on a Snow Block with another under (or over) it: the two become a Snow Pal. */
  private buildSnowPal(x: number, y: number, z: number, slot: number): boolean {
    const w = this.world;
    let base: number;
    if (w.getBlock(x, y - 1, z) === B.SNOW) base = y - 1;
    else if (w.getBlock(x, y + 1, z) === B.SNOW) base = y;
    else { pushChat(`Stack two Snow Blocks, then use Coal on them to build a ${NAMES.snowpal}.`); return true; }
    w.setBlock(x, base, z, B.AIR, 'player');
    w.setBlock(x, base + 1, z, B.AIR, 'player');
    const pal = this.entities.spawnMob('snowpal', x + 0.5, base, z + 0.5, this) as SnowPal;
    pal.setHome(x + 0.5, base, z + 0.5);
    const p = this.player;
    pal.yaw = pal.prevYaw = Math.atan2(-(p.x - pal.x), -(p.z - pal.z));
    this.effect('snow', x + 0.5, base + 1, z + 0.5, 24);
    this.sound('snowpal', x + 0.5, base + 1.2, z + 0.5, 0.8, 1.1);
    if (!this.player.creative) this.consume(slot);
    this.progress.grant('snowpal');
    this.progress.add('snowpals_built');
    pushChat(`You built a ${NAMES.snowpal}! It throws snowballs at creatures of the night. Right-click it to make it follow you or guard a spot.`);
    return true;
  }

  // ======================================================================= boats
  /** Climbs into a boat. */
  mount(b: Boat | Mob, quiet = false): void {
    if (this.riding || b.rider || b.removed) return;
    const p = this.player;
    this.riding = b;
    b.rider = true;
    this.breaking = null; this.eatTicks = 0; this.bowTicks = 0; this.tridentTicks = 0;
    this.hand.eating = 0; this.hand.drawing = 0;
    p.ride(b.x, b.y + b.seat, b.z);
    p.prevX = p.x; p.prevY = p.y; p.prevZ = p.z;
    if (!quiet) {
      this.sound('place:wood', b.x, b.y + 0.4, b.z, 0.5, 1.2);
      const touch = this.engine.input.touchMode;
      if (b instanceof Mob) {
        this.progress.grant('saddle_up');
        if (b instanceof Dragon) pushChat(touch ? 'Push forward to fly where you look. Tap Jump to climb. Tap Sneak to land and get off.' : 'W flies where you look, Space climbs. Shift lands and gets you off.');
        else if (b.spec.needsLure) pushChat(touch ? 'Hold an Ember Lure and push forward: it follows where you look. Tap Sneak to get off.' : 'Hold an Ember Lure (stick, string and an Ember) and press W: it follows where you look. It stands about without one. Shift gets you off.');
        else pushChat(touch ? 'Push forward to go; it follows where you look. Tap Jump to hop. Tap Sneak to get off.' : 'W goes, S brakes, Space jumps; it follows where you look. Shift gets you off.');
      } else if (b instanceof Minecart) pushChat(touch ? 'Push forward with the joystick; pull back to brake. Boost Rails make you fly! Tap Sneak to get out.' : 'W pushes, S brakes. Boost Rails make you fly and Station Rails stop you - press W to set off again. Shift gets you out.');
      else if (b instanceof Sledge) pushChat(touch ? 'Push off with the joystick and steer left and right. Snowy hills are fastest! Tap Sneak to get off.' : 'Push off with W, steer with A and D, brake with S. Snowy hills are fastest! Press Shift to get off.');
      else pushChat(touch ? 'Row with the joystick. Tap Sneak to climb out.' : 'Row with W and S, steer with A and D. Press Shift to climb out.');
    }
  }

  /** The Sneak key or button while riding: climb off - or, high up on a dragon, come in to land first. */
  getOff(): void {
    const d = this.riding;
    if (d instanceof Dragon && !d.onGround && !d.inWater) {
      if (!d.landing) pushChat('Coming in to land. Jump to climb again.');
      d.landing = true;
      this.engine.input.sneakLatch = false;
    } else this.dismount();
  }

  /** Climbs out of the boat: onto dry land next to it if there is some, otherwise into the water. */
  dismount(): void {
    const b = this.riding;
    if (!b) return;
    this.riding = null;
    b.rider = false;
    b.control.forward = 0; b.control.turn = 0;
    if (b instanceof Mob) { b.control.jump = false; b.control.lure = false; }
    this.engine.input.sneakLatch = false;
    const spot = this.landingSpot(b);
    this.player.setPosition(spot.x, spot.y, spot.z);
  }

  private landingSpot(b: Boat | Mob): { x: number; y: number; z: number } {
    const w = this.world;
    const x = Math.floor(b.x), y = Math.floor(b.y + 0.5), z = Math.floor(b.z);
    const free = (ax: number, ay: number, az: number) => {
      const here = w.getBlock(ax, ay, az), up = w.getBlock(ax, ay + 1, az), below = w.getBlock(ax, ay - 1, az);
      return here !== UNLOADED && !B.IS_SOLID[here] && !B.IS_WATER[here] && !B.IS_SOLID[up] && B.IS_SOLID[below] === 1;
    };
    for (const r of [1, 2]) {
      for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
        for (const dy of [0, 1, -1]) if (free(x + dx, y + dy, z + dz)) return { x: x + dx + 0.5, y: y + dy, z: z + dz + 0.5 };
      }
    }
    return { x: b.x, y: b.y + (b instanceof Mob ? b.height : BOAT_HEIGHT), z: b.z };
  }

  /** Keeps the player in the seat after the boat has moved; counts the distance rowed (or sledged). */
  private carryRider(): void {
    const b = this.riding!, p = this.player;
    const ox = p.x, oz = p.z;
    p.ride(b.x, b.y + b.seat, b.z);
    const d = Math.hypot(p.x - ox, p.z - oz);
    if (b instanceof Mob) {
      if (d > 0.001) {
        this.progress.add('ride', d * 100);
        if (b instanceof Dragon && !b.onGround) this.progress.grant('dragon_flight');
        if (b.mobType === 'horse') {
          this.progress.add('horse', d * 100);
          if ((this.progress.stats.horse ?? 0) >= 30000) this.progress.grant('gallop');
        }
      }
      if (b.spec.lavaWalker && b.onLava && d > 0.1) this.progress.grant('lava_walker');
    } else if (b instanceof Minecart) {
      if (d > 0.001) this.progress.add('cart', d * 100);
      if (d > 0.01) this.progress.grant('cart');
      if (b.passenger && !b.passenger.removed) this.progress.grant('passenger');
      if (d > 0.4 && b.onBoostRail) this.progress.grant('express');
    } else if (b instanceof Sledge) {
      if (d > 0.001 && !b.afloat) this.progress.add('sledge', d * 100);
      if (d > 0.3 && b.onSnow) this.progress.grant('sledge');
    } else if (b instanceof Boat && b.afloat && d > 0.001) {
      this.progress.add('boat', d * 100);
      if (d > 0.05) this.progress.grant('boat');
    }
  }

  private hitBoat(b: Boat): void {
    const p = this.player;
    const iron = b instanceof Minecart;
    this.sound(iron ? 'hit:stone' : 'hit:wood', b.x, b.y + 0.3, b.z, 0.6, iron ? 1.3 : 1);
    if (!b.hit(p.creative)) return;
    b.removed = true;
    this.sound(iron ? 'break:stone' : 'break:wood', b.x, b.y + 0.3, b.z, 0.8, iron ? 1.3 : 1);
    this.particles.blockBreak(b.x - 0.5, b.y, b.z - 0.5, this.models.particleColors(iron ? B.IRON_ORE : B.PLANKS), this.brightnessAt(b.x, b.y + 0.6, b.z), 16);
    if (!p.creative) this.entities.spawnItem(makeStack(b.itemId), b.x, b.y + 0.4, b.z);
  }

  /** Puts a boat on the water (or on the ground) where the player is looking. */
  private placeBoat(slot: number): boolean {
    const p = this.player;
    const [ex, ey, ez] = this.eye();
    const [dx, dy, dz] = this.lookDir();
    const hit = raycast(this.world, ex, ey, ez, dx, dy, dz, this.reach(), true);
    if (!hit) return false;
    if (this.inventory.get(slot)?.id === 'minecart') return this.placeCart(slot, hit);
    const sledge = this.inventory.get(slot)?.id === 'sledge';
    const W = sledge ? SLEDGE_WIDTH : BOAT_WIDTH, H = sledge ? SLEDGE_HEIGHT : BOAT_HEIGHT;
    let y: number;
    if (B.IS_WATER[hit.block]) {
      const s = waterSurfaceAt(this.world, hit.x, hit.y, hit.z);
      if (s === null) return false;
      y = s - (sledge ? 0.12 : BOAT_DRAFT);
    } else if (hit.face === 2 && B.IS_SOLID[hit.block]) y = hit.y + 1;
    else return false;
    const others = this.entities.boats();
    const fits = (x: number, z: number) => {
      const box = AABB.fromFeet(x, y, z, W, H);
      if (boxCollides(this.world, box)) return false;
      return !others.some((o) => Math.abs(o.x - x) < (W + o.width) / 2 && Math.abs(o.z - z) < (W + o.width) / 2 && Math.abs(o.y - y) < 1);
    };
    const spots: [number, number][] = [[hit.hx, hit.hz], [hit.x + 0.5, hit.z + 0.5]];
    const at = spots.find(([x, z]) => fits(x, z));
    if (!at) return false;
    if (sledge) this.entities.spawnSledge(at[0], y, at[1], p.yaw);
    else this.entities.spawnBoat(at[0], y, at[1], p.yaw);
    this.sound('place:wood', at[0], y + 0.3, at[1], 0.8, 1);
    if (!p.creative) this.consume(slot);
    return true;
  }


  // ======================================================================= tracks and carts (2.4)
  /** Puts a Minecart on the rail the player is pointing at. */
  private placeCart(slot: number, hit: RayHit): boolean {
    const p = this.player;
    if (!B.IS_RAIL[hit.block]) { pushChat('A Minecart goes on a rail.'); return false; }
    for (const o of this.entities.boats()) if (o instanceof Minecart && Math.abs(o.x - (hit.x + 0.5)) < 0.8 && Math.abs(o.z - (hit.z + 0.5)) < 0.8 && Math.abs(o.y - hit.y) < 1.5) return false;
    const cart = new Minecart();
    cart.setPos(hit.x + 0.5, hit.y + 0.2, hit.z + 0.5);
    if (!cart.placeOn(this.world, hit.x, hit.y, hit.z, p.yaw)) return false;
    cart.setPos(cart.x, cart.y, cart.z);
    this.entities.add(cart);
    this.sound('place:stone', cart.x, cart.y, cart.z, 0.8, 1.2);
    if (!p.creative) this.consume(slot);
    return true;
  }

  // ======================================================================= parties (2.4)
  /** Confetti and a cheer at a spot. */
  private confetti(x: number, y: number, z: number, n = 36): void {
    this.effect('confetti', x, y, z, n);
    this.sound('confetti', x, y, z, 0.8, 0.95 + Math.random() * 0.1);
  }

  /** 2.10: right-click a Fish Jar. An empty jar takes a held raw fish; a full one gives its fish back. */
  private useJar(x: number, y: number, z: number, block: number): boolean {
    const held = this.inventory.selectedStack;
    const here = B.fishInJar(block);
    if (here === null) {
      const key = held && held.id.startsWith('raw_') ? held.id.slice(4) : null;
      const sp = key ? FISH.find((f) => f.key === key) : null;
      if (!sp) { pushChat('Hold a raw fish to put it in the jar.'); return true; }
      this.world.setBlock(x, y, z, B.FISH_JARS[sp.key], 'player');
      if (!this.player.creative) this.consume(this.inventory.selected);
      this.sound('jar', x + 0.5, y + 0.5, z + 0.5, 0.6, 1);
      this.effect('splash', x + 0.5, y + 0.9, z + 0.5, 4);
      this.progress.grant('fish_jar');
      return true;
    }
    this.world.setBlock(x, y, z, B.FISH_JAR_EMPTY, 'player');
    this.entities.spawnItem({ id: `raw_${here}`, count: 1 }, x + 0.5, y + 0.7, z + 0.5);
    this.sound('jar', x + 0.5, y + 0.5, z + 0.5, 0.5, 0.8);
    return true;
  }

  /** 2.10: launch a Firework (sneak to launch a volley of up to three). */
  launchFirework(slot: number): void {
    const p = this.player;
    const st = this.inventory.get(slot);
    if (!st || st.id !== 'firework') return;
    const n = p.sneaking ? Math.min(3, st.count) : 1;
    const [dx, , dz] = this.lookDir();
    const h = Math.hypot(dx, dz) || 1;
    const bx = p.x + (dx / h) * 1.6, bz = p.z + (dz / h) * 1.6;
    for (let i = 0; i < n; i++) {
      this.fireworks.launch(bx + (i - (n - 1) / 2) * 1.5 * (dz / h), p.y + 0.4, bz - (i - (n - 1) / 2) * 1.5 * (dx / h), i * 8);
    }
    this.sound('rocket', bx, p.y, bz, 0.6, 1);
    this.progress.grant('fireworks');
    this.progress.add('fireworks_launched', n);
    if (!p.creative) for (let i = 0; i < n; i++) this.consume(slot);
    this.useDelay = 10;
  }

  /** 2.34: launch a Sky Rocket. A Burst Charge in the off hand is used up and sets the star it bursts into. */
  launchSkyRocket(slot: number): void {
    const p = this.player;
    const tier = rocketTier(this.inventory.get(slot)?.id);
    if (!tier) return;
    const charge = chargeOf(this.inventory.get(OFFHAND)?.id);
    const [dx, , dz] = this.lookDir();
    const h = Math.hypot(dx, dz) || 1;
    const bx = p.x + (dx / h) * 1.6, bz = p.z + (dz / h) * 1.6;
    this.fireworks.launchSky(bx, p.y + 0.4, bz, 0, charge, tier);
    this.sound('rocket', bx, p.y, bz, 0.6, 1.1);
    this.progress.grant('fireworks');
    this.progress.add('fireworks_launched', 1);
    if (!p.creative) {
      this.consume(slot);
      if (charge) this.consume(OFFHAND);
    }
    this.useDelay = 10;
  }

  /** 2.34 Phase 4: mid-air glide boost — use a Sky Rocket while gliding for a speed burst. */
  boostGlide(slot: number): void {
    const p = this.player;
    const tier = rocketTier(this.inventory.get(slot)?.id);
    if (!tier) return;
    // a Burst Charge in the off hand is used up for an extra push
    const hasCharge = !!chargeOf(this.inventory.get(OFFHAND)?.id);

    // Look direction
    const [dx, dy, dz] = this.lookDir();
    const boost = (hasCharge ? 2.0 : 1.5) * (1 + (tier - 1) * 0.25);

    // Apply velocity boost in look direction
    p.vx += dx * boost;
    p.vy += dy * boost;
    p.vz += dz * boost;

    // Rocket trail particles behind the player
    const tx = p.x - dx * 0.8, ty = p.y + 0.4, tz = p.z - dz * 0.8;
    for (let i = 0; i < 12; i++) {
      const jx = (Math.random() - 0.5) * 0.3;
      const jy = (Math.random() - 0.5) * 0.3;
      const jz = (Math.random() - 0.5) * 0.3;
      this.particles.spawn({
        x: tx + jx, y: ty + jy, z: tz + jz,
        vx: -dx * 0.15 + jx * 0.1, vy: -dy * 0.1 - 0.02, vz: -dz * 0.15 + jz * 0.1,
        max: 18 + Math.floor(Math.random() * 10), size: 0.08,
        r: 1, g: 0.7 + Math.random() * 0.3, b: 0.2, gravity: 0.003, glow: true,
      });
    }
    // Extra smoke puffs
    for (let i = 0; i < 6; i++) {
      this.particles.spawn({
        x: tx + (Math.random() - 0.5) * 0.4, y: ty + (Math.random() - 0.5) * 0.3,
        z: tz + (Math.random() - 0.5) * 0.4,
        vx: -dx * 0.05, vy: 0.01, vz: -dz * 0.05,
        max: 24, size: 0.12, r: 0.7, g: 0.7, b: 0.7, gravity: -0.001, glow: false,
      });
    }

    this.sound('rocket', p.x, p.y, p.z, 0.7, 1.3);
    this.progress.grant('fireworks');
    this.progress.add('glide_boosts', 1);

    if (!p.creative) {
      this.consume(slot);
      if (hasCharge) this.consume(OFFHAND);
    }
    this.useDelay = 15;
  }

  /** A Party Popper: a bang, a burst of confetti, and nearby villagers cheer. */
  popParty(slot: number): void {
    const p = this.player;
    const [ex, ey, ez] = this.eye();
    const [dx, dy, dz] = this.lookDir();
    const x = ex + dx * 1.3, y = ey + dy * 1.3 - 0.1, z = ez + dz * 1.3;
    this.confetti(x, y, z, 44);
    this.sound('party_horn', x, y, z, 0.5, 1);
    this.progress.grant('party');
    if (!p.creative) this.consume(slot);
    let cheered = 0;
    for (const m of this.entities.mobsNear(p.x, p.y, p.z, 9)) {
      if (!(m instanceof Villager) || cheered >= 4) continue;
      this.effect('heart', m.x, m.y + m.height + 0.2, m.z, 2);
      if (cheered === 0) this.sound(m.isChild ? 'villager_yes' : 'villager_yes', m.x, m.y + m.height * 0.8, m.z, 0.5, m.isChild ? 1.5 : 1.2);
      cheered++;
    }
    this.useDelay = 6;
  }

  /** Right-click with a Party Bag: opens it to fill (or empty). */
  openBag(slot: number): void {
    const st = this.inventory.get(slot);
    if (!st || st.id !== 'party_bag') return;
    const bag = st.bag ?? (st.bag = []);
    while (bag.length < BAG_SLOTS) bag.push(null);
    const h = this.makeHandler();
    h.noBags = true;
    const c = new Container(BAG_SLOTS);
    c.slots = bag;
    h.addGroup('chest', c, 0, BAG_SLOTS);
    this.addPlayerSlots(h);
    this.screen = h;
    this.openPos = null;
    this.openKind = 'bag';
    this.sound('bag_open', this.player.x, this.player.eyeY, this.player.z, 0.6, 1);
    ui.set({ overlay: 'bag' });
  }

  /** Sneak + right-click: tip the bag out in front of you with a pop of confetti. */
  tipOutBag(slot: number): void {
    const st = this.inventory.get(slot);
    if (!st || st.id !== 'party_bag') return;
    const [ex, ey, ez] = this.eye();
    const [dx, , dz] = this.lookDir();
    let n = 0;
    for (const s of st.bag ?? []) {
      if (!s) continue;
      this.entities.spawnItem(cloneStack(s)!, ex + dx * 0.7, ey - 0.3, ez + dz * 0.7, [dx * 0.12 + (Math.random() - 0.5) * 0.12, 0.1 + Math.random() * 0.08, dz * 0.12 + (Math.random() - 0.5) * 0.12]);
      n++;
    }
    st.bag = new Array(BAG_SLOTS).fill(null);
    this.inventory.changed();
    this.confetti(ex + dx * 0.9, ey - 0.2, ez + dz * 0.9, n > 0 ? 30 : 12);
    if (n === 0) pushChat('The Party Bag is empty. Right-click it to fill it.');
  }

  /**
   * Gives the Party Bag in hand to a villager (who keeps it - the village store gets
   * the food, and standing goes up) or to a pet (who eats what it likes; the bag is kept).
   */
  private giveBag(m: Mob, slot: number): void {
    const p = this.player;
    const st = this.inventory.get(slot);
    if (!st || st.id !== 'party_bag') return;
    const bag = st.bag ?? [];
    const who = m.nameTag ?? (m instanceof Villager ? m.name : `Your ${m.spec.name}`);
    if (m instanceof Villager) {
      if (m.villageId) this.villages.bagGift(m, bag);
      if (!p.creative) this.consume(slot);
      this.progress.add('bags_given');
      this.effect('heart', m.x, m.y + m.height + 0.3, m.z, 5);
      this.sound('villager_yes', m.x, m.y + m.height * 0.82, m.z, 0.7, m.isChild ? 1.5 : 1.15);
      pushChat(`${who} loves the Party Bag! Thank you!`);
    } else {
      // a pet or a wild fox cub: feed it whatever in the bag it likes, one at a time, until it is full
      let ate = 0;
      for (let i = 0; i < bag.length; i++) {
        const it = bag[i];
        if (!it) continue;
        for (let k = 0; k < it.count; k++) {
          const r = m instanceof Fox ? (FOX_FOOD[it.id] !== undefined ? m.feed(this, it.id) : 'no') : (m as Hound).feed(this, it.id);
          if (r === 'tamed' || r === 'healed' || r === 'failed') {
            ate++;
            it.count--;
            if (it.count <= 0) { bag[i] = null; break; }
            if (r === 'tamed') break;
          } else break;
        }
      }
      this.inventory.changed();
      this.progress.add('bags_given');
      this.effect('heart', m.x, m.y + m.height + 0.2, m.z, 4);
      pushChat(ate > 0 ? `${who} tucks into the treats from the Party Bag!` : `${who} sniffs the Party Bag. (Put in things it likes to eat.)`);
    }
    this.confetti(m.x, m.y + m.height + 0.3, m.z, 26);
    this.progress.grant('gift');
    this.useDelay = 8;
  }

  /** Right-click on Party Cake: a slice (it fills you up by two), until it is gone. */
  private eatCake(x: number, y: number, z: number): void {
    const p = this.player;
    const stage = B.CAKE.indexOf(this.world.getBlock(x, y, z));
    if (stage < 0) return;
    if (p.food >= 20 && !p.creative) { pushChat("You're too full for cake right now."); return; }
    p.food = Math.min(20, p.food + 2);
    p.saturation = Math.min(p.food, p.saturation + 1.2);
    if (stage + 1 >= B.CAKE_SLICES) this.world.setBlock(x, y, z, B.AIR, 'player');
    else this.world.setBlock(x, y, z, B.CAKE[stage + 1], 'player');
    this.sound('eat', x + 0.5, y + 0.4, z + 0.5, 0.7, 0.9);
    this.effect('confetti', x + 0.5, y + 0.7, z + 0.5, 6);
    this.progress.add('cake_eaten');
    this.progress.grant('cake');
    this.progress.grant('eat');
  }

  // ======================================================================= fishing
  /** Right-click with a fishing rod: cast the line, or reel it in. */
  private useRod(slot: number): void {
    if (this.bobber && !this.bobber.removed) { this.reel(slot); return; }
    const p = this.player;
    const [ex, ey, ez] = this.eye();
    const [dx, dy, dz] = this.lookDir();
    const rx = Math.cos(p.yaw) * 0.25, rz = -Math.sin(p.yaw) * 0.25;   // from the right hand
    const v = 0.9;
    this.bobber = this.entities.spawnBobber(ex + dx * 0.4 + rx, ey + dy * 0.4 - 0.15, ez + dz * 0.4 + rz, dx * v, dy * v + 0.15, dz * v);
    this.sound('cast', p.x, p.eyeY, p.z, 0.5, 0.9 + Math.random() * 0.2);
    const lure = runeLevel(this.inventory.get(slot), 'lure');
    if (lure && this.bobber) this.bobber.wait = Math.max(20, Math.round(this.bobber.wait * (1 - 0.2 * lure)));
  }

  /** Reels in: a fish (or something else) if one is biting right now. */
  private reel(slot: number): void {
    const b = this.bobber!;
    const p = this.player;
    this.bobber = null;
    b.removed = true;
    this.sound('reel', p.x, p.eyeY, p.z, 0.5, 1);
    let wear = 0;
    if (b.bite > 0) {
      const col = this.world.generator.column(Math.floor(b.x), Math.floor(b.z));
      const { stack, kind } = rollCatch(Math.random(), { night: !this.isDay(), cold: col.biome === BIOME_SNOWY || col.biome === BIOME_TAIGA, spore: col.biome === BIOME_SPORE, swamp: col.biome === BIOME_SWAMP });
      if (stack.id === 'raw_ruby_carp') this.progress.grant('rare_fish');
      // the catch flies out of the water towards the player
      const dx = p.x - b.x, dy = p.eyeY - b.y, dz = p.z - b.z;
      const d = Math.hypot(dx, dy, dz);
      this.entities.spawnItem(stack, b.x, b.y + 0.3, b.z, [dx * 0.1, dy * 0.1 + Math.sqrt(d) * 0.08, dz * 0.1], 0);
      this.spawnXp(1 + Math.floor(Math.random() * 6), p.x, p.y + 0.5, p.z);
      this.progress.add('fish_caught');
      if (kind === 'fish') this.progress.grant('fish');
      this.sound('splash', b.x, b.y, b.z, 0.4, 1.3);
      wear = 1;
    } else if (b.state === 'ground') wear = 2;
    if (wear && !p.creative && this.inventory.damageItem(slot, wear)) this.sound('tool_break', p.x, p.eyeY, p.z);
  }

  /** The line snaps if the rod is put away, the player dies or walks too far off. */
  private tickFishing(): void {
    const b = this.bobber;
    if (!b) return;
    const p = this.player;
    const held = this.inventory.selectedStack;
    if (b.removed || !held || getItem(held.id).kind !== 'rod' || p.dead || b.distanceTo(p.x, p.y, p.z) > 32) {
      b.removed = true;
      this.bobber = null;
    }
  }

  /** Draws the fishing line from the rod's tip (lower right of the view) to the float, sagging a little. */
  private drawFishLine(cam: THREE.PerspectiveCamera, alpha: number): void {
    const b = this.bobber;
    const line = this.fishLine;
    if (!b || b.removed) { line.visible = false; return; }
    const [fwd, right, up, tip, end] = this.lineV;
    if (this.hand.tipOnScreen(this.engine.renderer.overlayCamera, tip)) {
      // the rod tip as drawn by the first-person hand, carried into the world a little ahead of the eye
      tip.z = 0.5;
      tip.unproject(cam);
      fwd.copy(tip).sub(cam.position).normalize();
      tip.copy(cam.position).addScaledVector(fwd, 0.9);
    } else {
      cam.getWorldDirection(fwd);
      right.set(1, 0, 0).applyQuaternion(cam.quaternion);
      up.set(0, 1, 0).applyQuaternion(cam.quaternion);
      tip.copy(cam.position).addScaledVector(fwd, 0.9).addScaledVector(right, 0.44).addScaledVector(up, -0.1);
    }
    end.set(b.prevX + (b.x - b.prevX) * alpha, b.prevY + (b.y - b.prevY) * alpha + 0.28, b.prevZ + (b.z - b.prevZ) * alpha);
    const pos = line.geometry.getAttribute('position') as THREE.BufferAttribute;
    const n = pos.count - 1;
    const sag = Math.min(1.2, tip.distanceTo(end) * 0.07) * (b.state === 'flying' ? 0.3 : 1);
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      pos.setXYZ(i, tip.x + (end.x - tip.x) * t, tip.y + (end.y - tip.y) * t - sag * 4 * t * (1 - t), tip.z + (end.z - tip.z) * t);
    }
    pos.needsUpdate = true;
    line.visible = true;
  }

  /** Buckets: scoop up a water source, or pour one out. */
  /**
   * Buckets. An empty bucket scoops up a water or lava source (a Water / Lava Bucket);
   * a full one pours its source where you point. `pour` is the fluid in the bucket.
   */
  private useBucket(slotIndex: number, pour: number | null): boolean {
    const p = this.player;
    const [ex, ey, ez] = this.eye();
    const [dx, dy, dz] = this.lookDir();
    const hit = raycast(this.world, ex, ey, ez, dx, dy, dz, this.reach(), pour === null);
    if (!hit) return false;
    if (pour === null) {
      if (B.FLUID_LEVEL[hit.block] !== 0 || !B.IS_FLUID[hit.block]) return false;
      const filled = B.IS_LAVA[hit.block] ? 'lava_bucket' : 'water_bucket';
      this.world.setBlock(hit.x, hit.y, hit.z, B.AIR, 'player');
      this.sound(filled === 'lava_bucket' ? 'lava_fill' : 'bucket_fill', hit.x + 0.5, hit.y + 0.5, hit.z + 0.5, 0.7);
      if (!p.creative) {
        const s = this.inventory.get(slotIndex)!;
        if (s.count <= 1) this.inventory.slots[slotIndex] = makeStack(filled);
        else { s.count--; const left = this.inventory.add(makeStack(filled)); if (left) this.dropStack(makeStack(filled)); }
        this.inventory.changed();
      }
      return true;
    }
    let x = hit.px, y = hit.py, z = hit.pz;
    const at = B.getBlock(hit.block);
    if (at.replaceable || B.IS_FLUID[hit.block]) { x = hit.x; y = hit.y; z = hit.z; }
    const cur = this.world.getBlock(x, y, z);
    if (cur === UNLOADED || (!B.getBlock(cur).replaceable && !needsSupport(cur)) || (B.IS_FLUID[cur] && B.FLUID_LEVEL[cur] === 0) || B.IS_SOLID[cur]) return false;
    if (needsSupport(cur) && !B.IS_SOLID[cur]) {
      if (pour === B.LAVA) this.burnOut(x, y, z); else this.washOut(x, y, z, cur);
    }
    if (pour === B.WATER && this.dim === 'cinderdeep') {
      // far too hot down here: the water hisses away as steam
      this.sound('fizz', x + 0.5, y + 0.5, z + 0.5, 0.8, 0.9);
      this.effect('smoke', x + 0.5, y + 0.4, z + 0.5, 14);
      if (!p.creative) { this.inventory.slots[slotIndex] = makeStack('bucket'); this.inventory.changed(); }
      return true;
    }
    this.world.setBlock(x, y, z, pour, 'player');
    this.sound(pour === B.LAVA ? 'lava_empty' : 'bucket_empty', x + 0.5, y + 0.5, z + 0.5, 0.7);
    if (!p.creative) { this.inventory.slots[slotIndex] = makeStack('bucket'); this.inventory.changed(); }
    return true;
  }

  private consume(slot: number): void {
    const s = this.inventory.get(slot);
    if (!s) return;
    s.count--;
    if (s.count <= 0) this.inventory.slots[slot] = null;
    this.inventory.changed();
  }

  private finishEating(): void {
    const p = this.player;
    const s = this.inventory.selectedStack;
    this.eatTicks = 0;
    this.hand.eating = 0;
    if (!s) return;
    const f = getItem(s.id).food;
    if (!f) return;
    p.food = Math.min(20, p.food + f.hunger);
    p.saturation = Math.min(p.food, p.saturation + f.saturation);
    this.sound('burp', p.x, p.eyeY, p.z, 0.4);
    if (s.id === 'spore_stew') { this.potions.add('night_eyes', 1800); this.progress.grant('spore_stew'); pushChat('The stew makes the dark glow. Night Eyes for 90 seconds.'); }
    this.progress.add('food_eaten');
    this.progress.grant('eat');
    if (!p.creative) this.consume(this.inventory.selected);
  }

  private releaseBow(): void {
    const p = this.player;
    const f = Math.min(1, this.bowTicks / 20);
    const power = (f * f + f * 2) / 3;
    this.bowTicks = 0;
    this.hand.drawing = 0;
    if (power < 0.1) return;
    const ammo = this.takeAmmo();
    if (!ammo) return;
    const [ex, ey, ez] = this.eye();
    const [dx, dy, dz] = this.lookDir();
    const v = power * 3;
    const might = runeLevel(this.inventory.selectedStack, 'might');
    this.entities.spawnArrow(ex + dx * 0.5, ey - 0.1 + dy * 0.5, ez + dz * 0.5, dx * v, dy * v, dz * v, true, 2 * (power >= 1 ? 1.25 : 1) * (might ? 1 + 0.25 * (might + 1) : 1), null, ammo === 'flame_arrow');
    this.sound('bow', p.x, p.eyeY, p.z, 0.7, 1 / (0.9 + Math.random() * 0.3) + power * 0.5);
    if (!p.creative && this.inventory.damageItem(this.inventory.selected, 1)) this.sound('tool_break');
    this.progress.add('arrows_shot');
  }

  // ======================================================================= 2.6: ammo, the crossbow, the spear
  /** Which arrow the next shot uses: a Flame Arrow if one is on the hotbar, else a plain Arrow, else a Flame Arrow in the pack; null if none. */
  ammoKind(): 'arrow' | 'flame_arrow' | null {
    const inv = this.inventory;
    if (inv.slots.slice(0, 9).some((s) => s?.id === 'flame_arrow')) return 'flame_arrow';
    if (this.player.creative || inv.countItem('arrow') > 0) return 'arrow';
    if (inv.countItem('flame_arrow') > 0) return 'flame_arrow';
    return null;
  }

  /** Uses up one arrow of the kind ammoKind() names (nothing in creative mode). */
  private takeAmmo(): 'arrow' | 'flame_arrow' | null {
    const k = this.ammoKind();
    if (!k) return null;
    if (!this.player.creative && !this.inventory.consumeItem(k, 1)) return null;
    return k;
  }

  /** How far a blow reaches: 3 blocks (5 in creative), 1.5 more with a spear in hand. */
  attackReach(): number {
    const held = this.inventory.selectedStack;
    const spear = held && getItem(held.id).tool?.type === 'spear';
    return (this.player.creative ? 5 : 3) + (spear ? 1.5 : 0);
  }

  private tickCrossbow(held: ItemStack, rmb: boolean, rmbPress: boolean): void {
    const loaded = held.id !== 'crossbow';
    if (loaded) {
      this.crossTicks = 0; this.hand.drawing = 0;
      if (rmbPress && this.useDelay === 0) this.fireCrossbow(held);
      return;
    }
    const off = this.inventory.get(OFFHAND), tier = rocketTier(off?.id);   // 2.37: a Sky Rocket in the off hand goes in first
    if (rmb && (tier || this.ammoKind())) {
      this.crossTicks++;
      this.hand.drawing = Math.round(this.crossTicks * 20 / CROSSBOW_LOAD);
      if (this.crossTicks === 1) this.sound('click', this.player.x, this.player.eyeY, this.player.z, 0.4, 0.8);
      if (this.crossTicks >= CROSSBOW_LOAD) {
        if (tier) { this.loadRocket(held, tier); return; }
        const k = this.takeAmmo();
        this.crossTicks = 0; this.hand.drawing = 0;
        if (k) {
          this.inventory.slots[this.inventory.selected] = { ...held, id: k === 'flame_arrow' ? 'crossbow_loaded_flame' : 'crossbow_loaded' };
          this.inventory.changed();
          this.sound('click', this.player.x, this.player.eyeY, this.player.z, 0.6, 1.3);
          this.useDelay = 6;
        }
      }
    } else if (this.crossTicks > 0) { this.crossTicks = 0; this.hand.drawing = 0; }
  }

  /** 2.37: winds a Sky Rocket into the crossbow, with the first Burst Charge on the hotbar (if any). */
  private loadRocket(held: ItemStack, tier: number): void {
    const inv = this.inventory;
    this.crossTicks = 0; this.hand.drawing = 0;
    const at = inv.slots.slice(0, 9).findIndex((s) => chargeOf(s?.id));
    const charge = at >= 0 ? inv.slots[at]!.id : undefined;
    if (!this.player.creative) { this.consume(OFFHAND); if (charge) this.consume(at); }
    inv.slots[inv.selected] = { ...held, id: 'crossbow_loaded_rocket', rocket: { tier, ...(charge ? { charge } : {}) } };
    inv.changed();
    this.sound('click', this.player.x, this.player.eyeY, this.player.z, 0.6, 1.3);
    this.useDelay = 6;
  }

  /** 2.37: anything a crossbow rocket goes off against (never the player, their pets or villagers). */
  rocketHits(x: number, y: number, z: number): boolean {
    const id = this.world.getBlock(Math.floor(x), Math.floor(y), Math.floor(z));
    if (id === UNLOADED || B.IS_SOLID[id]) return true;
    return this.entities.list.some((e) => e instanceof Mob && this.rocketHarms(e) && Math.abs(e.x - x) < e.width / 2 + 0.2 && Math.abs(e.z - z) < e.width / 2 + 0.2 && y > e.y - 0.2 && y < e.y + e.height + 0.2);
  }

  private rocketHarms(m: Mob): boolean { return m.alive && !m.removed && !m.petOfPlayer && !m.spec.folk; }

  rocketBurst(x: number, y: number, z: number, damage: number): void {
    const R = 4;
    for (const e of [...this.entities.list]) {
      if (!(e instanceof Mob) || !this.rocketHarms(e)) continue;
      const d = Math.hypot(e.x - x, e.y + e.height / 2 - y, e.z - z);
      if (d > R) continue;
      e.hurt(damage * (1 - (d / R) * 0.5), this, e.x - x, e.z - z, true);
    }
  }

  private fireCrossbow(held: ItemStack): void {
    const p = this.player;
    const flame = held.id === 'crossbow_loaded_flame';
    const [ex, ey, ez] = this.eye();
    const [dx, dy, dz] = this.lookDir();
    const v = 4.2;
    const might = runeLevel(held, 'might');
    const { rocket, ...bow } = held;
    if (held.id === 'crossbow_loaded_rocket') {
      this.fireworks.shoot(ex + dx * 0.8, ey - 0.1 + dy * 0.8, ez + dz * 0.8, dx, dy, dz, chargeOf(rocket?.charge), rocket?.tier ?? 1);
      this.sound('rocket', p.x, p.eyeY, p.z, 0.8, 1.2);
      this.progress.grant('rocket_shot');
      this.progress.add('fireworks_launched', 1);
    } else {
      this.entities.spawnArrow(ex + dx * 0.5, ey - 0.1 + dy * 0.5, ez + dz * 0.5, dx * v, dy * v, dz * v, true, 2.5 * (might ? 1 + 0.25 * (might + 1) : 1), null, flame);
      this.sound('bow', p.x, p.eyeY, p.z, 0.9, 0.7);
      this.progress.add('arrows_shot');
    }
    this.inventory.slots[this.inventory.selected] = { ...bow, id: 'crossbow' };
    this.inventory.changed();
    if (!p.creative && this.inventory.damageItem(this.inventory.selected, 1)) this.sound('tool_break');
    this.useDelay = 8;
    this.hand.swing();
    this.progress.grant('crossbow');
  }

  /** The charge bar under the crosshair: a bow being drawn, a crossbow being wound or loaded. */
  private updateCharge(held: ItemStack | null | undefined): void {
    let v = 0, loaded = false;
    const k = held ? getItem(held.id).kind : '';
    if (k === 'bow' && this.bowTicks > 0) v = Math.min(1, this.bowTicks / 20);
    else if (held?.id === 'trident' && this.tridentTicks > 0) v = Math.min(1, this.tridentTicks / 20);
    else if (k === 'crossbow') {
      if (held!.id !== 'crossbow') { v = 1; loaded = true; } else if (this.crossTicks > 0) v = Math.min(1, this.crossTicks / CROSSBOW_LOAD);
    }
    const key = `${Math.round(v * 20)}${loaded ? 'L' : ''}`;
    if (key === this.lastCharge) return;
    this.lastCharge = key;
    ui.set({ charge: v, chargeLoaded: loaded });
  }

  /** 2.8: lets go of a drawn Trident: a fast, heavy throw that drops where it lands. */
  private releaseTrident(held: ItemStack): void {
    const p = this.player;
    const t = this.tridentTicks;
    this.tridentTicks = 0;
    this.hand.drawing = 0;
    if (t < 8) return;
    const f = Math.min(1, t / 20);
    const [ex, ey, ez] = this.eye();
    const [dx, dy, dz] = this.lookDir();
    const v = 1.5 + f * 1.6;
    this.entities.spawnTrident(ex + dx * 0.5, ey - 0.15 + dy * 0.5, ez + dz * 0.5, dx * v, dy * v, dz * v, held, 7 + (f >= 1 ? 1.5 : 0));
    this.sound('bow', p.x, p.eyeY, p.z, 0.8, 0.55 + f * 0.2);
    if (!p.creative) { this.inventory.slots[this.inventory.selected] = null; this.inventory.changed(); }
    this.hand.swing();
    this.useDelay = 6;
  }

  /** 2.8: a thrown Trident struck a creature. */
  onTridentHit(_mob: Mob): void {
    this.progress.grant('trident_hit');
  }

  /** Feats for being somewhere: the Spore Isle. */
  private checkBiomeFeats(): void {
    const p = this.player;
    if (this.world.dim !== 'overworld' || p.dead) return;
    if (this.world.generator.column(Math.floor(p.x), Math.floor(p.z)).biome === BIOME_SPORE && p.y > SEA_LEVEL - 3) this.progress.grant('spore_isle');
  }

  /** Called when a player arrow hits a mob (for the advancement). */
  onArrowHit(flame = false, mob?: Mob): void {
    this.progress.grant('bow');
    if (flame && mob && !mob.spec.fireproof && !mob.petOfPlayer) {
      mob.fireTicks = Math.max(mob.fireTicks, 160);
      this.progress.grant('flame_hit');
    }
  }

  // ======================================================================= weather
  /** What falls from the sky in this column: nothing in deserts and badlands, snow where it is cold. */
  precipAt(x: number, z: number): number {
    const key = ((x & 0xffff) | ((z & 0xffff) << 16)) >>> 0;
    let v = this.precipCache.get(key);
    if (v !== undefined) return v;
    const col = this.world.generator.column(x, z);
    const b = col.biome;
    if (b === BIOME_DESERT || b === BIOME_BADLANDS || b === BIOME_CINDERDEEP || b === BIOME_STARHOLLOW) v = PRECIP_NONE;
    else if (b === BIOME_SNOWY || (b === BIOME_MOUNTAINS && col.height >= 90) || col.height >= 108) v = PRECIP_SNOW;
    else v = PRECIP_RAIN;
    if (this.precipCache.size > 60000) this.precipCache.clear();
    this.precipCache.set(key, v);
    return v;
  }

  /** The highest block that stops rain in a column (solid or water), -1 if none or not loaded. */
  rainTop(x: number, z: number): number {
    for (let y = WORLD_HEIGHT - 1; y >= 0; y--) {
      const b = this.world.getBlock(x, y, z);
      if (b === UNLOADED) return -1;
      if (B.IS_SOLID[b] || B.IS_WATER[b]) return y;
    }
    return -1;
  }

  isLoaded(x: number, z: number): boolean {
    return this.world.isLoaded(x, z);
  }

  /** Is rain (not snow) falling on this spot right now? */
  rainingOn(x: number, y: number, z: number): boolean {
    return this.weather.rain > 0.2 && this.precipAt(x, z) === PRECIP_RAIN && this.rainTop(x, z) < y;
  }

  /** Changes the weather now (Creative option / tests). */
  setWeather(kind: WeatherKind): void {
    this.weather.set(kind);
  }

  // ======================================================================= music (2.11)
  private jukes = new Map<string, MusicPlayer>();
  private preview: MusicPlayer | null = null;
  tunePos: { x: number; y: number; z: number } | null = null;

  private static CHROMA = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  /** "A4" for note 21 (a Note Block's 0..24, 12 = middle C). */
  static noteLabel(n: number): string {
    const s = n - 12;
    return Game.CHROMA[((s % 12) + 12) % 12] + (4 + Math.floor(s / 12));
  }
  /** Which instrument a Note Block plays, from the block under it. */
  private noteInstrument(x: number, y: number, z: number): string {
    const snd = B.getBlock(this.world.getBlock(x, y - 1, z)).sound;
    return snd === 'wood' ? 'bass' : snd === 'stone' ? 'thud' : snd === 'grass' ? 'harp' : snd === 'glass' ? 'bell' : snd === 'wool' || snd === 'snow' ? 'pipe' : snd === 'sand' ? 'drum:snare' : snd === 'gravel' ? 'drum:hat' : 'marimba';
  }

  /** Plays a Note Block (its note, and the instrument from the block below). */
  playNote(x: number, y: number, z: number): void {
    const be = this.world.blockEntities.get(posKey(x, y, z));
    const note = be && be.type === 'note' ? be.note : 12;
    const inst = this.noteInstrument(x, y, z);
    if (inst.startsWith('drum:')) this.sound(inst, x + 0.5, y + 0.5, z + 0.5, 1);
    else this.sound('note:' + inst, x + 0.5, y + 0.5, z + 0.5, 1, 2 ** ((note - 12) / 12) * (inst === 'bass' ? 0.5 : 1));
    this.effect('happy', x + 0.5, y + 1.1, z + 0.5, 1);
    this.progress.add('notes_played');
  }

  /** Right-click: the next note up, played. */
  tuneNote(x: number, y: number, z: number): void {
    const key = posKey(x, y, z);
    let be = this.world.blockEntities.get(key);
    if (!be || be.type !== 'note') { be = { type: 'note', note: 12 }; this.world.blockEntities.set(key, be); }
    else be.note = (be.note + 1) % 25;
    this.playNote(x, y, z);
    this.progress.grant('note');
    pushChat(`Note: ${Game.noteLabel(be.note)}`);
  }

  private startMusic(map: Map<string, MusicPlayer>, key: string, x: number, y: number, z: number, tune: Tune): void {
    map.set(key, { x: x + 0.5, y: y + 1.2, z: z + 0.5, tune, step: 0, acc: 9999 });
  }

  private playStep(m: MusicPlayer, vol: number): void {
    const t = m.tune, i = m.step;
    const mel = t.mel[i], bass = t.bass[i], drum = t.drum[i];
    if (mel >= 0) this.sound('note:' + INST_KEYS[t.inst], m.x, m.y, m.z, vol, 2 ** (MEL_SEMI[mel] / 12));
    if (bass >= 0) this.sound('note:bass', m.x, m.y, m.z, vol * 0.9, 2 ** (BASS_SEMI[bass] / 12));
    if (drum > 0) this.sound('drum:' + DRUM_KEYS[drum], m.x, m.y, m.z, vol * 0.8);
    if (mel >= 0 && i % 2 === 0) this.effect('happy', m.x + (Math.random() - 0.5) * 0.6, m.y + 0.2, m.z + (Math.random() - 0.5) * 0.6, 1);
  }

  private advanceMusic(m: MusicPlayer, vol: number): void {
    m.acc += 1;
    const st = stepTicks(m.tune);
    let guard = 4;
    while (m.acc >= st && guard-- > 0) {
      m.acc -= st;
      if (m.acc > st * 4) m.acc = 0;
      this.playStep(m, vol);
      m.step = (m.step + 1) % STEPS;
    }
  }

  private tickMusic(): void {
    const p = this.player;
    if (this.tickCount % 40 === 7) {
      for (const [k, be] of this.world.blockEntities) {
        if (be.type !== 'jukebox' || !be.disc || this.jukes.has(k)) continue;
        const [x, y, z] = k.split(',').map(Number);
        const tune = tuneOfStack(be.disc);
        if (tune && Math.hypot(x - p.x, z - p.z) < 28 && this.world.getBlock(x, y, z) === B.JUKEBOX) this.startMusic(this.jukes, k, x, y, z, tune);
      }
    }
    for (const [k, m] of this.jukes) {
      const be = this.world.blockEntities.get(k);
      const [x, y, z] = k.split(',').map(Number);
      if (!be || be.type !== 'jukebox' || !be.disc || this.world.getBlock(x, y, z) !== B.JUKEBOX || Math.hypot(m.x - p.x, m.z - p.z) > 40) { this.jukes.delete(k); continue; }
      this.advanceMusic(m, 0.9);
    }
    if (this.preview) this.advanceMusic(this.preview, 1);
  }

  /** Right-click a Jukebox: put a disc in (while holding one), or take the disc out. */
  useJukebox(x: number, y: number, z: number): void {
    const key = posKey(x, y, z);
    let be = this.world.blockEntities.get(key);
    if (!be || be.type !== 'jukebox') { be = { type: 'jukebox', disc: null }; this.world.blockEntities.set(key, be); }
    if (be.disc) {
      this.scatter(be.disc, x + 0.5, y + 1.1, z + 0.5);
      be.disc = null;
      this.jukes.delete(key);
      pushChat('Disc taken out');
      return;
    }
    const held = this.inventory.selectedStack;
    const tune = tuneOfStack(held);
    if (!held || !tune) { pushChat('Hold a Music Disc and right-click the Jukebox'); return; }
    be.disc = { ...cloneStack(held)!, count: 1 };
    if (!this.player.creative) this.consume(this.inventory.selected);
    this.startMusic(this.jukes, key, x, y, z, tune);
    pushChat(`Now playing: ${tune.name}`);
    this.sound('click', x + 0.5, y + 1, z + 0.5, 0.8, 0.8);
    this.progress.grant('jukebox');
    this.progress.add('discs_played');
  }

  // ---- the Tune Box
  openTuneBox(x: number, y: number, z: number): void {
    const key = posKey(x, y, z);
    let be = this.world.blockEntities.get(key);
    if (!be || be.type !== 'tunebox') { be = { type: 'tunebox', tune: emptyTune() }; this.world.blockEntities.set(key, be); }
    this.tunePos = { x, y, z };
    this.engine.openOverlay('tune');
  }
  /** The tune being edited. */
  tuneBoxTune(): Tune | null {
    const t = this.tunePos;
    if (!t) return null;
    const be = this.world.blockEntities.get(posKey(t.x, t.y, t.z));
    return be && be.type === 'tunebox' ? be.tune : null;
  }
  /** Starts or stops the preview of the Tune Box's tune. */
  previewTune(on: boolean): void {
    const t = this.tunePos, tune = this.tuneBoxTune();
    if (!on || !t || !tune) { this.preview = null; return; }
    this.preview = { x: t.x + 0.5, y: t.y + 1.2, z: t.z + 0.5, tune, step: 0, acc: 9999 };
  }
  /** The step the preview is on (-1 = not playing), for the editor's moving highlight. */
  previewStep(): number {
    return this.preview ? (this.preview.step + STEPS - 1) % STEPS : -1;
  }
  finishTune(): void {
    this.preview = null;
    this.tunePos = null;
  }
  /** Copies the tune from the disc in your hand into the Tune Box. */
  tuneFromDisc(): string {
    const held = this.inventory.selectedStack, tune = tuneOfStack(held), box = this.tuneBoxTune(), pos = this.tunePos;
    if (!tune || !box || !pos) return 'Hold a Music Disc to copy its tune';
    this.world.blockEntities.set(posKey(pos.x, pos.y, pos.z), { type: 'tunebox', tune: copyTune(tune) });
    return `Copied "${tune.name}"`;
  }
  /** Records the Tune Box's tune onto a Blank Disc from your hand. */
  recordDisc(): string {
    const held = this.inventory.selectedStack, box = this.tuneBoxTune();
    if (!box) return '';
    if (!held || held.id !== 'blank_disc') return 'Hold a Blank Disc to record on';
    if (!tuneHasNotes(box)) return 'Write some notes first';
    const disc: ItemStack = { id: 'music_disc', count: 1, tune: copyTune(box) };
    if (!this.player.creative) this.consume(this.inventory.selected);
    const left = this.giveItem(disc);
    if (left > 0) this.dropStack({ ...disc, count: left });
    this.sound('levelup', this.player.x, this.player.y, this.player.z, 0.5, 1.5);
    this.progress.grant('composer');
    this.progress.add('discs_recorded');
    return `Recorded "${box.name}" on a disc`;
  }

  /** 2.11: a Wandering Trader visits the overworld now and then, in daylight, never in a storm. */
  private traderWait = 9000 + Math.floor(Math.random() * 9000);
  /** 2.28: Claus, Father Christmas, visits the snowy lands every 30 minutes in daylight. */
  private clausWait = CLAUS_EVERY;
  /** 2.30: chapel credits (up to three), the ticks left of the blow-turning halo, and the last visit to each chapel. */
  churchCredits = 0;
  churchHalo = 0;
  /** 2.44: ticks until a church the player built will bless again. */
  churchWait = 0;
  private chapelVisits = new Map<string, number>();
  private chapelWait = 10;

  /** 2.30: the halo counts down every tick; every 10 ticks, see whether the player stands inside a chapel. */
  private tickChapel(): void {
    if (this.churchHalo > 0) this.churchHalo--;
    if (this.churchWait > 0) this.churchWait--;
    if (this.dim !== OVERWORLD || this.player.dead) return;
    if (--this.chapelWait > 0) return;
    this.chapelWait = 10;
    const p = this.player;
    const pcx = Math.floor(p.x / 16), pcz = Math.floor(p.z / 16);
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const altar = findChapelAltar(this.world, this.world.seed, pcx + dx, pcz + dz);
      if (!altar || !insideChapel(altar, p.x, p.y, p.z)) continue;
      const key = `${altar.x},${altar.y},${altar.z}`;
      const last = this.chapelVisits.get(key);
      if (last !== undefined && this.tickCount - last < CHAPEL_COOLDOWN) return;
      this.chapelVisits.set(key, this.tickCount);
      if (this.churchCredits < CHAPEL_MAX_CREDITS) {
        this.churchCredits++;
        pushChat(`The chapel blesses you. Credit ${this.churchCredits} of ${CHAPEL_MAX_CREDITS}: the next blow will be turned aside.`);
        this.sound('villager', p.x, p.y + 1, p.z, 0.5, 1.4);
      }
      return;
    }
    // 2.44: a church of the player's own
    if (this.churchWait > 0 || this.churchCredits >= CHAPEL_MAX_CREDITS) return;
    const own = churchAltarNear(this.world, p.x, p.y, p.z);
    if (!own || churchLacks(this.world, own.x, own.y, own.z)) return;
    this.churchWait = CHAPEL_COOLDOWN;
    this.churchCredits++;
    this.progress.grant('church');
    pushChat(`Your church blesses you. Credit ${this.churchCredits} of ${CHAPEL_MAX_CREDITS}: the next blow will be turned aside.`);
    this.sound('villager', p.x, p.y + 1, p.z, 0.5, 1.4);
    this.effect('happy', own.x + 0.5, own.y + 1.2, own.z + 0.5, 8);
  }
  /** 2.44: using a Church Altar says what the church still needs, or when it will bless again. */
  private useAltar(x: number, y: number, z: number): void {
    const l = churchLacks(this.world, x, y, z);
    if (this.dim !== OVERWORLD) pushChat('The altar is silent here. It only works in the ordinary world.');
    else if (l) pushChat(`This church still needs ${[l.roof ? 'a roof over the altar' : '', l.stones ? `${l.stones} more bricks, cobblestone or sandstone around it` : ''].filter(Boolean).join(' and ')}.`);
    else if (this.churchCredits >= CHAPEL_MAX_CREDITS) pushChat(`You already hold ${CHAPEL_MAX_CREDITS} blessings.`);
    else if (this.churchWait > 0) pushChat(`Your church will bless you again in ${Math.max(1, Math.ceil(this.churchWait / 1200))} minute${this.churchWait > 1200 ? 's' : ''}.`);
    else pushChat('Stand inside, near the altar and under the roof, to be blessed.');
  }

  private tickClaus(): void {
    if (this.dim !== OVERWORLD || this.player.dead) return;
    if (--this.clausWait > 0) return;
    this.clausWait = 400;       // try again soon if the moment is wrong
    if (!this.isDay() || this.weather.rain > 0.3 || this.timeOfDayNow() > 9000 || this.screen) return;
    const c = this.entities.trySpawnClaus(this);
    if (!c) return;
    this.clausWait = CLAUS_EVERY;
    pushChat('Claus has arrived in the snowy lands! Look for the red coat and the white pompom.');
    this.sound('villager', c.x, c.y + 1.6, c.z, 0.8, 1.0);
  }
  /** 2.36: the Dragon Trader's first visit is after 10 minutes, then every 25 to 45. */
  private dragonTraderWait = 12000;
  private tickDragonTrader(): void {
    if (this.dim !== OVERWORLD || this.player.dead) return;
    if (--this.dragonTraderWait > 0) return;
    this.dragonTraderWait = 400;
    if (!this.isDay() || this.weather.rain > 0.3 || this.timeOfDayNow() > 9000 || this.screen) return;
    const t = this.entities.trySpawnDragonTrader(this);
    if (!t) return;
    this.dragonTraderWait = 30000 + Math.floor(Math.random() * 24000);
    pushChat('A Dragon Trader has arrived nearby, with dragon eggs for sale! Look for the green hood with horns.');
    this.sound('drake_roar', t.x, t.y + 1.6, t.z, 0.5, 1.8);
  }

  /** 2.36: when each Roost last had its people and dragon brought (by its nest's position). */
  private roostSeen = new Map<string, { keeper: number; dragon: number }>();
  /** 2.36: every 5 seconds, see that a Roost nearby has its keeper, and now and then a wild dragon resting there. */
  private tickRoost(): void {
    if (this.dim !== OVERWORLD || this.tickCount % 100 !== 50) return;
    const p = this.player, pcx = Math.floor(p.x / 16), pcz = Math.floor(p.z / 16);
    for (let dz = -4; dz <= 4; dz++) for (let dx = -4; dx <= 4; dx++) {
      if (!this.world.isLoaded((pcx + dx) * 16, (pcz + dz) * 16)) continue;
      const n = findRoost(this.world, this.world.seed, pcx + dx, pcz + dz);
      if (!n) continue;
      const key = `${n.x},${n.y},${n.z}`;
      let seen = this.roostSeen.get(key);
      if (!seen) { seen = { keeper: -1e9, dragon: -1e9 }; this.roostSeen.set(key, seen); }
      if (Math.hypot(p.x - n.x, p.y - n.y, p.z - n.z) < 9 && !p.dead) this.progress.grant('roost');
      const near = (e: Entity, r: number) => !e.removed && Math.hypot(e.x - n.x, e.z - n.z) < r;
      // the keeper: if he is lost, another comes half a day later
      if (!this.entities.list.some((e) => e instanceof DragonTrader && e.post && near(e, 12))) {
        if (this.tickCount - seen.keeper > 12000) {
          seen.keeper = this.tickCount;
          const t = this.entities.spawnMob('dragontrader', n.x + 0.5, n.y, n.z + 3.5, this) as DragonTrader;
          t.keep(n.x, n.y, n.z);
        }
      } else seen.keeper = this.tickCount;
      if (this.rules.doMobSpawning && this.tickCount - seen.dragon > 24000 && !this.entities.list.some((e) => e instanceof Dragon && !e.tamed && near(e, 48))) {
        seen.dragon = this.tickCount;
        this.entities.spawnMob('dragon', n.x - 1.5, n.y, n.z + 4.5, this);
      }
    }
  }

  private tickTrader(): void {
    if (this.dim !== OVERWORLD || this.player.dead) return;
    if (--this.traderWait > 0) return;
    this.traderWait = 400;      // try again soon if the moment is wrong
    if (!this.isDay() || this.weather.rain > 0.3 || this.timeOfDayNow() > 9000 || this.screen) return;
    const t = this.entities.trySpawnTrader(this);
    if (!t) return;
    this.traderWait = 24000 + Math.floor(Math.random() * 24000);
    pushChat('A Wandering Trader has arrived nearby! Look for the orange hood and the big pack.');
    this.sound('villager', t.x, t.y + 1.6, t.z, 0.8, 1.0);
  }
  private timeOfDayNow(): number { return this.dayNight.timeOfDay; }

  private tickWeather(): void {
    const w = this.weather, p = this.player;
    if (w.rain < 0.05) return;
    // raindrops splash on the ground around the player
    const drops = Math.floor(w.rain * 3 + Math.random());
    for (let i = 0; i < drops; i++) {
      const x = Math.floor(p.x + (Math.random() - 0.5) * 16), z = Math.floor(p.z + (Math.random() - 0.5) * 16);
      if (this.precipAt(x, z) !== PRECIP_RAIN) continue;
      const top = this.rainTop(x, z);
      if (top < 0 || Math.abs(top - p.y) > 10) continue;
      this.effect('drip', x + 0.5, top + 1.02, z + 0.5, 1);
    }
    // lightning during thunderstorms
    if (w.stormy && Math.random() < 1 / 200) {
      const a = Math.random() * Math.PI * 2, r = 6 + Math.random() * 50;
      let x = Math.floor(p.x + Math.cos(a) * r), z = Math.floor(p.z + Math.sin(a) * r);
      if (this.world.isLoaded(x, z) && this.precipAt(x, z) !== PRECIP_NONE) {
        const rod = this.findRod(x, z);
        if (rod) { x = rod.x; z = rod.z; }
        this.strike(x, z, !!rod);
      }
    }
  }

  /** 2.11: a Lightning Rod within 16 blocks of where a bolt was about to land (the rod must be the top block of its column). */
  findRod(x: number, z: number): { x: number; z: number } | null {
    let best: { x: number; z: number } | null = null, bd = 1e9;
    for (let dx = -16; dx <= 16; dx++) for (let dz = -16; dz <= 16; dz++) {
      const wx = x + dx, wz = z + dz;
      if (!this.world.isLoaded(wx, wz)) continue;
      const d = dx * dx + dz * dz;
      if (d >= bd || d > 256) continue;
      const top = this.rainTop(wx, wz);
      if (top >= 0 && this.world.getBlock(wx, top, wz) === B.LIGHTNING_ROD) { bd = d; best = { x: wx, z: wz }; }
    }
    return best;
  }

  /** A bolt of lightning hits the highest block of column (x, z). A Lightning Rod takes the whole bolt harmlessly. */
  strike(x: number, z: number, onRod = false): void {
    const top = this.rainTop(x, z);
    if (top < 0) return;
    const y = top + 1, cx = x + 0.5, cz = z + 0.5;
    const p = this.player;
    this.precip.bolt(cx, y, cz);
    this.weather.flash = 1;
    const d = Math.hypot(cx - p.x, cz - p.z);
    this.engine.audio.thunder(Math.max(0.25, 1 - d / 160), Math.min(1.2, d / 100));
    if (onRod) {
      this.effect('star', cx, y + 0.4, cz, 14);
      this.sound('rodzap', cx, y, cz, 0.9, 1);
      this.progress.add('rod_strikes');
      if (d < 40) this.progress.grant('rod');
    } else {
      for (const m of this.entities.mobsNear(cx, y, cz, 3.5)) {
        if (m.alive && Math.hypot(m.x - cx, m.z - cz) < 3.5) m.hurt(5, this, m.x - cx, m.z - cz, false);
      }
      if (Math.hypot(p.x - cx, p.z - cz) < 3 && Math.abs(p.y - y) < 4) this.damagePlayer(5, { x: cx, y, z: cz, kind: 'lightning' });
      this.effect('smoke', cx, y + 0.3, cz, 8);
    }
    if (d < 32) this.progress.grant('storm');
    this.lastStrike = { x, y, z, tick: this.tickCount };
  }

  // ======================================================================= farming
  /** Hoe: grass or dirt -> farmland. Shovel: grass -> village path. */
  private tillOrPath(t: RayHit, slot: number, tool: 'hoe' | 'shovel'): boolean {
    if (t.face !== 2) return false;
    const above = this.world.getBlock(t.x, t.y + 1, t.z);
    if (above !== B.AIR && B.RENDER[above] !== B.RENDER_CROSS) return false;
    if (B.CROP_STAGE[above] >= 0 || B.STEM_STAGE[above] >= 0 || SAPLING_KIND.has(above) || B.BERRY_BUSH.includes(above)) return false;
    let to = -1;
    if (tool === 'hoe' && (t.block === B.GRASS || t.block === B.DIRT || t.block === B.PATH)) to = B.FARMLAND;
    if (tool === 'shovel' && t.block === B.GRASS) to = B.PATH;
    if (to < 0) return false;
    if (above !== B.AIR) this.world.setBlock(t.x, t.y + 1, t.z, B.AIR, 'player');
    this.world.setBlock(t.x, t.y, t.z, to, 'player');
    if (to === B.FARMLAND && this.waterNear(t.x, t.y, t.z)) this.world.setBlock(t.x, t.y, t.z, B.FARMLAND_MOIST, 'player');
    this.sound('step:gravel', t.x + 0.5, t.y + 1, t.z + 0.5, 0.9, 0.9);
    if (!this.player.creative && this.inventory.damageItem(slot, 1)) this.sound('tool_break');
    return true;
  }

  /** Bone meal: crops grow a few stages; on grass, tall grass and flowers sprout around. */
  useBoneMeal(x: number, y: number, z: number): boolean {
    const id = this.world.getBlock(x, y, z);
    // 2.27: a potted spruce grows into a Christmas Tree
    if (id === B.POTTED_SPRUCE) {
      this.world.setBlock(x, y, z, B.CHRISTMAS_TREE, 'player');
      this.effect('happy', x + 0.5, y + 0.8, z + 0.5, 10);
      return true;
    }
    if (SAPLING_KIND.has(id)) {
      this.effect('happy', x + 0.5, y + 0.5, z + 0.5, 8);
      if (Math.random() < 0.45) this.growSapling(x, y, z, id);
      return true;
    }
    const bush = B.BERRY_BUSH.indexOf(id);
    if (bush >= 0 && bush < 3) { this.world.setBlock(x, y, z, B.BERRY_BUSH[bush + 1], 'player'); this.effect('happy', x + 0.5, y + 0.5, z + 0.5, 8); return true; }
    const stem = B.STEM_STAGE[id];
    if (stem >= 0) {
      if (stem < 3) this.world.setBlock(x, y, z, B.stemStages(id)[Math.min(3, stem + 1 + Math.floor(Math.random() * 2))], 'player');
      else if (!this.setFruit(x, y, z, id)) return false;
      this.effect('happy', x + 0.5, y + 0.4, z + 0.5, 8);
      return true;
    }
    const stages = B.cropStages(id);
    if (stages) {
      const s = B.CROP_STAGE[id];
      if (s >= stages.length - 1) return false;
      const next = Math.min(stages.length - 1, s + (stages.length === 8 ? 2 + Math.floor(Math.random() * 4) : 1 + Math.floor(Math.random() * 2)));
      this.world.setBlock(x, y, z, stages[next], 'player');
      this.effect('happy', x + 0.5, y + 0.4, z + 0.5, 8);
      return true;
    }
    if (id === B.GRASS) {
      let n = 0;
      for (let i = 0; i < 24; i++) {
        const gx = x + Math.round((Math.random() - 0.5) * 6), gz = z + Math.round((Math.random() - 0.5) * 6);
        for (const gy of [y + 1, y, y - 1]) {
          if (this.world.getBlock(gx, gy, gz) === B.GRASS && this.world.getBlock(gx, gy + 1, gz) === B.AIR) {
            const r = Math.random();
            this.world.setBlock(gx, gy + 1, gz, r < 0.8 ? B.TALL_GRASS : r < 0.85 ? B.FLOWER_RED : r < 0.9 ? B.FLOWER_YELLOW : r < 0.95 ? B.FLOWER_BLUE : B.FLOWER_WHITE, 'player');
            this.effect('happy', gx + 0.5, gy + 1.3, gz + 0.5, 2);
            n++;
            break;
          }
        }
      }
      return n > 0;
    }
    return false;
  }

  /** Farmland is moist when water is within 4 blocks at its level or one above. */
  waterNear(x: number, y: number, z: number): boolean {
    for (let dy = 0; dy <= 1; dy++) for (let dz = -4; dz <= 4; dz++) for (let dx = -4; dx <= 4; dx++) {
      if (B.IS_WATER[this.world.getBlock(x + dx, y + dy, z + dz)]) return true;
    }
    return false;
  }

  /** Random ticks: 3 random cells per 16-high section of every chunk near the player. */
  private tickRandom(): void {
    const p = this.player;
    const pcx = Math.floor(p.x) >> 4, pcz = Math.floor(p.z) >> 4;
    const R = Math.max(2, Math.min(6, Math.floor(this.entities.simulationDistance / 16)));
    for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
      const c = this.world.getChunk(pcx + dx, pcz + dz);
      if (!c) continue;
      const blocks = c.blocks;
      for (let sec = 0; sec < WORLD_HEIGHT / 16; sec++) {
        for (let k = 0; k < 3; k++) {
          const r = (Math.random() * 4096) | 0;
          const i = r + sec * 4096;   // index = x | z<<4 | y<<8, so a section is 4096 consecutive cells
          const id = blocks[i];
          if (!B.RANDOM_TICK[id]) continue;
          this.randomTick(c.cx * 16 + (i & 15), i >> 8, c.cz * 16 + ((i >> 4) & 15), id);
        }
      }
    }
  }

  /** 2.38: a sapling becomes a tree if there is room above it (and nobody is standing in the way). */
  private growSapling(x: number, y: number, z: number, id: number): boolean {
    const p = this.player;
    if (Math.abs(p.x - x - 0.5) < 0.9 && Math.abs(p.z - z - 0.5) < 0.9 && p.y > y - 2 && p.y < y + 10) return false;
    if (!growTree(this.world, x, y, z, SAPLING_KIND.get(id)!)) return false;
    this.sound('place:grass', x + 0.5, y + 1, z + 0.5, 0.9, 0.7);
    if (Math.hypot(p.x - x, p.z - z) < 24) this.progress.grant('replant');
    return true;
  }

  /** A grown stem sets one fruit on soil beside it; no more until that one is taken. */
  private setFruit(x: number, y: number, z: number, stem: number): boolean {
    const fruit = B.PUMPKIN_STEM.includes(stem) ? B.PUMPKIN : B.MELON, w = this.world;
    const sides = ([[1, 0], [-1, 0], [0, 1], [0, -1]] as const).map(([dx, dz]) => [x + dx, z + dz] as const);
    if (sides.some(([a, c]) => w.getBlock(a, y, c) === fruit)) return false;
    const room = sides.filter(([a, c]) => { const g = w.getBlock(a, y - 1, c); return (w.getBlock(a, y, c) === B.AIR || w.getBlock(a, y, c) === B.TALL_GRASS) && (g === B.GRASS || g === B.DIRT || g === B.MUD || B.IS_FARMLAND(g)) && !(Math.abs(this.player.x - a - 0.5) < 0.8 && Math.abs(this.player.z - c - 0.5) < 0.8 && Math.abs(this.player.y - y) < 1.9); });
    if (!room.length) return false;
    const [a, c] = room[Math.floor(Math.random() * room.length)];
    w.setBlock(a, y, c, fruit, 'growth');
    return true;
  }

  private pickBerries(x: number, y: number, z: number): void {
    this.world.setBlock(x, y, z, B.BERRY_BUSH[1], 'player');
    const s = makeStack('berries', 2 + Math.floor(Math.random() * 2)), left = this.giveItem(s);
    if (left) this.scatter(s, x + 0.5, y + 0.6, z + 0.5);
    this.sound('break:grass', x + 0.5, y + 0.5, z + 0.5, 0.7, 1.3);
    this.progress.grant('berries');
  }

  randomTick(x: number, y: number, z: number, id: number): void {
    const light = () => { const l = this.world.getLight(x, y, z); return Math.max(l >> 4, l & 15) >= 9; };
    if (SAPLING_KIND.has(id)) { if (Math.random() < 0.16 && light()) this.growSapling(x, y, z, id); return; }
    const bush = B.BERRY_BUSH.indexOf(id);
    if (bush >= 0) { if (bush < 3 && Math.random() < 0.3 && light()) this.world.setBlock(x, y, z, B.BERRY_BUSH[bush + 1], 'growth'); return; }
    if (B.HIVE_STAGE[id] >= 0) { this.tickHive(x, y, z); return; }
    if (B.TURTLE_EGGS.includes(id)) { this.tickEggs(x, y, z, id); return; }
    if (B.STEM_STAGE[id] >= 0) {
      if (Math.random() < 0.35 && light()) { if (B.STEM_STAGE[id] < 3) this.world.setBlock(x, y, z, B.stemStages(id)[B.STEM_STAGE[id] + 1], 'growth'); else this.setFruit(x, y, z, id); }
      return;
    }
    if (B.CROP_STAGE[id] >= 0) {
      const below = this.world.getBlock(x, y - 1, z);
      if (!B.IS_FARMLAND(below)) return;
      const l = this.world.getLight(x, y, z);
      if (Math.max(l >> 4, l & 15) < 9) return;
      if (Math.random() < (below === B.FARMLAND_MOIST || this.rainingOn(x, y, z) ? 0.5 : 0.25)) {
        const stages = B.cropStages(id)!;
        const s = B.CROP_STAGE[id];
        if (s < stages.length - 1) this.world.setBlock(x, y, z, stages[s + 1], 'growth');
      }
      return;
    }
    if (B.IS_FARMLAND(id)) {
      const wet = this.waterNear(x, y, z) || this.rainingOn(x, y + 1, z);
      const above = this.world.getBlock(x, y + 1, z);
      if (wet && id === B.FARMLAND) this.world.setBlock(x, y, z, B.FARMLAND_MOIST, 'growth');
      else if (!wet && id === B.FARMLAND_MOIST) this.world.setBlock(x, y, z, B.FARMLAND, 'growth');
      else if (!wet && B.CROP_STAGE[above] < 0 && B.STEM_STAGE[above] < 0 && Math.random() < 0.15) this.world.setBlock(x, y, z, B.DIRT, 'growth');
    }
  }

  // ======================================================================= potions (2.5)
  private drinkTicks = 0;

  /** Once a tick: effects count down, Mending heals, Swiftness speeds you up, and the effects list on screen is kept current. */
  private tickPotions(): void {
    const p = this.player, fx = this.potions;
    p.speedMul = fx.has('swiftness') ? 1.3 : 1;
    if (!p.dead && fx.has('mending') && this.tickCount % 40 === 0 && p.health < 20) p.health = Math.min(20, p.health + 1);
    for (const id of fx.tick()) pushChat(`${EFFECT_BY_ID[id].name} has worn off.`);
    if (this.tickCount % 10 === 0) {
      const rows = fx.rows();
      if (JSON.stringify(rows) !== JSON.stringify(ui.get().effects)) ui.set({ effects: rows });
      // 2.33: the chapel blessings and the halo timer shown in the same list
      const chapel = { credits: this.churchCredits, halo: this.churchHalo };
      const cur = ui.get().chapel;
      if (cur.credits !== chapel.credits || cur.halo !== chapel.halo) ui.set({ chapel });
    }
  }

  /** Holding a drinkable potion (or water bottle) and the use button: drinks after 1.6 s. Returns true if it took the click. */
  private tickDrinking(held: ItemStack | null, rmb: boolean): boolean {
    const p = this.player;
    const info = held ? effectOfItem(held.id) : null;
    const drinkable = !!held && (held.id === 'water_bottle' || held.id === 'milk_bucket' || (!!info && !info.splash));
    if (drinkable && rmb) {
      this.drinkTicks++;
      this.hand.eating = this.drinkTicks;
      if (this.drinkTicks % 6 === 0) this.sound('splash', p.x, p.eyeY, p.z, 0.25, 1.3 + Math.random() * 0.3);
      if (this.drinkTicks >= 32) this.finishDrinking();
      return true;
    }
    if (this.drinkTicks) { this.drinkTicks = 0; this.hand.eating = 0; }
    return false;
  }

  private finishDrinking(): void {
    const p = this.player;
    const s = this.inventory.selectedStack;
    this.drinkTicks = 0;
    this.hand.eating = 0;
    if (!s) return;
    if (s.id === 'milk_bucket') {
      const had = this.potions.any;
      this.potions.clear();
      this.sound('burp', p.x, p.eyeY, p.z, 0.3, 1.1);
      pushChat(had ? 'The milk washes every potion effect away.' : 'Fresh milk.');
      if (!p.creative) { this.inventory.slots[this.inventory.selected] = makeStack('bucket'); this.inventory.changed(); }
      return;
    }
    const info = effectOfItem(s.id);
    if (info && !info.splash) {
      const e = info.effect;
      this.potions.add(e.id, e.duration);
      const secs = Math.round(this.potions.ticksLeft(e.id) / 20);
      pushChat(`${e.name}: ${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}. ${e.blurb}`);
      this.progress.grant('brew_drink');
      this.progress.add('potions_drunk');
    } else if (s.id !== 'water_bottle') return;
    this.sound('burp', p.x, p.eyeY, p.z, 0.3, 1.4);
    if (!p.creative) this.swapForBottle(this.inventory.selected);
  }

  /** One item of the stack in `slot` is used up and an empty Glass Bottle comes back. */
  private swapForBottle(slot: number): void {
    const s = this.inventory.get(slot);
    if (!s) return;
    if (s.count <= 1) this.inventory.slots[slot] = makeStack('glass_bottle');
    else {
      s.count--;
      const left = this.inventory.add(makeStack('glass_bottle'));
      if (left > 0) this.dropStack(makeStack('glass_bottle'));
    }
    this.inventory.changed();
  }

  /** A Glass Bottle used on water fills up. Returns true if it did. */
  private fillBottle(slot: number): boolean {
    const p = this.player;
    const [ex, ey, ez] = this.eye();
    const [dx, dy, dz] = this.lookDir();
    const hit = raycast(this.world, ex, ey, ez, dx, dy, dz, this.reach(), true);
    if (!hit || !B.IS_FLUID[hit.block] || B.IS_LAVA[hit.block]) return false;
    this.sound('bucket_fill', hit.x + 0.5, hit.y + 0.5, hit.z + 0.5, 0.5, 1.4);
    if (!p.creative) {
      const s = this.inventory.get(slot)!;
      if (s.count <= 1) this.inventory.slots[slot] = makeStack('water_bottle');
      else {
        s.count--;
        const left = this.inventory.add(makeStack('water_bottle'));
        if (left > 0) this.dropStack(makeStack('water_bottle'));
      }
      this.inventory.changed();
    }
    return true;
  }

  /** Throws a splash potion where the player is looking. */
  private throwSplash(slot: number, effectId: string): void {
    const p = this.player;
    const [ex, ey, ez] = this.eye();
    const [dx, dy, dz] = this.lookDir();
    const speed = 1.1;
    this.entities.spawnSplash(ex + dx * 0.4, ey - 0.1 + dy * 0.4, ez + dz * 0.4, dx * speed + p.vx, dy * speed + 0.1 + (p.onGround ? 0 : p.vy * 0.5), dz * speed + p.vz, effectId);
    this.sound('throw', p.x, p.eyeY, p.z, 0.5, 0.8);
    if (!p.creative) this.consume(slot);
    this.progress.grant('brew_splash');
    this.progress.add('potions_thrown');
    this.useDelay = 8;
  }

  /**
   * A splash potion shattered at (x, y, z) (EntityHost). Within SPLASH_RADIUS blocks the
   * player gets the effect (full length in the middle, three quarters at the edge).
   * Creatures: Mending heals them 3 hearts and Emberward puts out their fire; the other
   * effects only work on the player.
   */
  shatterPotion(x: number, y: number, z: number, effectId: string): void {
    const e = EFFECT_BY_ID[effectId];
    if (!e) return;
    this.sound('splash', x, y, z, 0.7, 1.2);
    this.effect('star', x, y, z, 24);
    const p = this.player;
    const d = Math.hypot(p.x - x, p.y + 0.9 - y, p.z - z);
    if (d < SPLASH_RADIUS && !p.dead) {
      this.potions.add(e.id, e.duration * (1 - 0.25 * (d / SPLASH_RADIUS)));
      pushChat(`${e.name}! ${e.blurb}`);
    }
    for (const m of this.entities.list) {
      if (!(m instanceof Mob) || m.removed) continue;
      if (Math.hypot(m.x - x, m.y + m.height / 2 - y, m.z - z) >= SPLASH_RADIUS) continue;
      if (e.id === 'mending') m.health = Math.min(m.spec.health, m.health + 6);
      else if (e.id === 'emberward') m.fireTicks = 0;
    }
  }

  // ======================================================================= brewing stands (2.5)
  private tickStands(): void {
    for (const key of this.stands) {
      const be = this.world.blockEntities.get(key) as BrewEntity | undefined;
      if (!be || be.type !== 'brewing') { this.stands.delete(key); continue; }
      const [x, y, z] = key.split(',').map(Number);
      const block = this.world.getBlock(x, y, z);
      if (block === UNLOADED) continue;
      if (B.getBlock(block).interact !== 'brewing') { this.stands.delete(key); continue; }
      const open = !!this.openPos && posKey(this.openPos.x, this.openPos.y, this.openPos.z) === key;
      const ing = be.items[3], coal = be.items[4];
      const works = !!ing && [0, 1, 2].some((i) => be.items[i] && brewResult(be.items[i]!.id, ing.id));
      const power = be.fuel > 0 || (!!coal && coal.id === 'coal');
      let changed = false;
      if (!works || !power) {
        if (be.brewTime) be.brewTime = 0;
      } else if (be.brewTime === 0) {
        if (be.fuel <= 0 && coal) {
          coal.count--;
          if (coal.count <= 0) be.items[4] = null;
          be.fuel = BREW_FUEL_CHARGES;
          changed = true;
        }
        be.fuel--;
        be.brewTime = 1;
        this.sound('fizz', x + 0.5, y + 0.5, z + 0.5, 0.3, 1.5);
      } else {
        be.brewTime++;
        if (this.tickCount % 10 === 0) this.effect('smoke', x + 0.5, y + 0.9, z + 0.5, 1);
        if (be.brewTime >= BREW_TICKS) {
          be.brewTime = 0;
          for (let i = 0; i < 3; i++) {
            const b = be.items[i];
            const r = b ? brewResult(b.id, ing!.id) : null;
            if (r) be.items[i] = makeStack(r);
          }
          ing!.count--;
          if (ing!.count <= 0) be.items[3] = null;
          this.sound('splash', x + 0.5, y + 0.6, z + 0.5, 0.6, 0.8);
          this.effect('star', x + 0.5, y + 1, z + 0.5, 12);
          changed = true;
        }
      }
      if (open) {
        if (changed) ui.set({ invVersion: ui.get().invVersion + 1 });
        ui.set({ brew: { progress: be.brewTime / BREW_TICKS, fuel: Math.max(0, be.fuel) / BREW_FUEL_CHARGES } });
      }
    }
  }

  // ======================================================================= furnaces
  private tickFurnaces(): void {
    for (const key of this.furnaces) {
      const be = this.world.blockEntities.get(key) as FurnaceEntity | undefined;
      if (!be || be.type !== 'furnace') { this.furnaces.delete(key); continue; }
      const [x, y, z] = key.split(',').map(Number);
      const block = this.world.getBlock(x, y, z);
      if (block === UNLOADED) continue;
      if (B.getBlock(block).interact !== 'furnace') { this.furnaces.delete(key); continue; }
      const [input, fuel, output] = be.items;
      const smelt = input ? getItem(input.id).smelt : undefined;
      const canSmelt = !!smelt && (!output || (output.id === smelt.result && output.count < maxStackOf(output.id)));
      const wasBurning = be.burnTime > 0;
      let changed = false;
      if (be.burnTime > 0) be.burnTime--;
      if (be.burnTime === 0 && canSmelt && fuel) {
        const burn = getItem(fuel.id).fuel ?? 0;
        if (burn > 0) {
          be.burnTime = be.burnTotal = burn;
          fuel.count--;
          if (fuel.count <= 0) be.items[1] = fuel.id === 'lava_bucket' ? makeStack('bucket') : null;
          changed = true;
        }
      }
      if (be.burnTime > 0 && canSmelt) {
        be.cookTime++;
        if (be.cookTime >= 200) {
          be.cookTime = 0;
          input!.count--;
          if (input!.count <= 0) be.items[0] = null;
          if (output) output.count++;
          else be.items[2] = makeStack(smelt!.result, 1);
          be.xp += smelt!.xp;
          changed = true;
        }
      } else if (be.cookTime > 0) be.cookTime = Math.max(0, be.cookTime - 2);
      const burning = be.burnTime > 0;
      if (burning !== wasBurning) {
        const def = B.getBlock(block);
        const facing = def.facing ?? 's';
        this.world.setBlock(x, y, z, B.facingVariant(burning ? 'furnace_lit' : 'furnace', facing), 'system');
      }
      if (burning && this.tickCount % 10 === 0 && Math.random() < 0.3) this.effect('smoke', x + 0.5, y + 1.1, z + 0.5, 1);
      if (changed && this.openPos && posKey(this.openPos.x, this.openPos.y, this.openPos.z) === key) ui.set({ invVersion: ui.get().invVersion + 1 });
      if (this.openPos && posKey(this.openPos.x, this.openPos.y, this.openPos.z) === key) {
        ui.set({ furnace: { burn: be.burnTotal ? be.burnTime / be.burnTotal : 0, cook: be.cookTime / 200 } });
      }
    }
  }

  // ======================================================================= frame
  frame(dt: number, alpha: number): void {
    const eng = this.engine;
    const r = eng.renderer;
    const p = this.player;
    const opts = eng.options;
    const input = eng.input;

    // ---- mouse look (per frame for responsiveness)
    const [mdx, mdy] = input.takeMouseDelta();
    if (!p.dead && ui.get().overlay === null && !this.paused) {
      const s = 0.0006 + opts.sensitivity * 0.0044;
      p.yaw -= mdx * s;
      p.pitch -= mdy * s * (opts.invertY ? -1 : 1);
      p.pitch = Math.max(-Math.PI / 2 + 0.001, Math.min(Math.PI / 2 - 0.001, p.pitch));
    }

    // ---- camera
    const a = this.paused ? 1 : alpha;
    const px = p.prevX + (p.x - p.prevX) * a;
    const py = p.prevY + (p.y - p.prevY) * a;
    const pz = p.prevZ + (p.z - p.prevZ) * a;
    const eye = p.prevEyeHeight + (p.eyeHeight - p.prevEyeHeight) * a;
    const cam = r.camera;
    const walk = p.prevWalkDist + (p.walkDist - p.prevWalkDist) * a;
    const bobAmt = opts.viewBobbing ? (p.prevBob + (p.bob - p.prevBob) * a) : 0;
    cam.position.set(px, py + eye, pz);
    cam.rotation.set(p.pitch, p.yaw, 0, 'YXZ');
    if (bobAmt > 0.001) {
      const ph = walk * Math.PI;
      cam.position.y += -Math.abs(Math.cos(ph)) * bobAmt * 0.8;
      cam.position.x += Math.cos(p.yaw) * Math.sin(ph) * bobAmt * 0.5;
      cam.position.z += -Math.sin(p.yaw) * Math.sin(ph) * bobAmt * 0.5;
      cam.rotation.z += Math.sin(ph) * bobAmt * 0.3;
      cam.rotation.x += Math.abs(Math.cos(ph - 0.2)) * bobAmt * 0.5;
    }
    // 2.11.1: third-person views, with your body and its floating name
    const third = this.viewMode !== 0 && !p.dead && this.sleepTicks === 0;
    if (third) {
      const cp = Math.cos(p.pitch), fx = -Math.sin(p.yaw) * cp, fy = Math.sin(p.pitch), fz = -Math.cos(p.yaw) * cp;
      const ex = px, ey = py + eye, ez = pz;
      const sgn = this.viewMode === 1 ? -1 : 1;
      let d = 3.6;
      for (let t = 0.3; t <= 3.6; t += 0.2) {
        const bx = Math.floor(ex + fx * t * sgn), by = Math.floor(ey + fy * t * sgn), bz = Math.floor(ez + fz * t * sgn);
        if (B.IS_SOLID[this.world.getBlock(bx, by, bz)]) { d = Math.max(0.5, t - 0.35); break; }
      }
      cam.position.set(ex + fx * d * sgn, ey + fy * d * sgn, ez + fz * d * sgn);
      if (this.viewMode === 1) cam.rotation.set(p.pitch, p.yaw, 0, 'YXZ');
      else cam.rotation.set(-p.pitch, p.yaw + Math.PI, 0, 'YXZ');
    }
    this.body.update(third, px, py, pz, p.yaw, p.pitch, walk, Math.hypot(p.vx, p.vz), p.name, this.brightnessAt(px, py + 1, pz), p.sneaking);
    this.hurtTilt = Math.max(0, this.hurtTilt - dt * 3);
    cam.rotation.z += Math.sin(this.hurtTilt * Math.PI) * 0.12 * this.hurtTilt;
    if (p.dead) { cam.rotation.z = 0.6; cam.position.y = py + 0.3; }

    let fovMul = 1;
    if (p.sprinting) fovMul *= 1.12;
    if (p.flying) fovMul *= 1.06;
    if (this.bowTicks > 0) fovMul *= 1 - Math.min(1, this.bowTicks / 20) * 0.15;
    if (p.eyeInWater) fovMul *= 0.9;
    if (p.gliding) fovMul *= 1.12;
    this.fovCurrent += (fovMul - this.fovCurrent) * Math.min(1, dt * 10);
    const fov = opts.fov * this.fovCurrent;
    if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld();

    // ---- sky & lighting
    this.weather.flash = Math.max(0, this.weather.flash - dt * 3.5);
    if (this.dim === 'starhollow') {
      // 2.2: the Starhollow's sky is always a clear night full of stars (the world's own clock runs on)
      const t = this.dayNight.time;
      this.dayNight.time = 18000;
      this.dayNight.update(0, { rain: 0, thunder: 0, flash: 0 });
      this.dayNight.time = t;
    } else this.dayNight.update(this.paused ? 0 : alpha, this.weather);
    const L = this.dayNight.light;
    const u = r.uniforms;
    u.uDaylight.value = L.daylight;
    u.uSkyColor.value.copy(L.skyTint);
    u.uSunDir.value.copy(this.dayNight.sky.sunDir);
    u.uSunStrength.value = L.sunStrength;
    u.uGamma.value = opts.brightness;
    u.uWaterFrame.value = Math.floor(performance.now() / 150) % 8;
    u.uLavaFrame.value = Math.floor(performance.now() / 260) % 8;
    const far = this.chunks.renderDistance * 16;
    const deep = this.dim === 'cinderdeep';
    // the Cinderdeep has no sky: a warm glow from the lava sea lights everything a little (the Brightness option scales it)
    u.uAmbient.value = deep ? DEEP_AMBIENT * (0.85 + 0.3 * opts.brightness) : 0.045;
    if (deep) u.uAmbientTint.value.setRGB(1, 0.8, 0.7); else u.uAmbientTint.value.setRGB(1, 1, 1);
    const starry = this.dim === 'starhollow';
    if (starry) { u.uAmbient.value = STAR_AMBIENT * (0.85 + 0.3 * opts.brightness); u.uAmbientTint.value.setRGB(0.82, 0.82, 1); }
    if (this.potions.has('night_eyes')) u.uAmbient.value = Math.max(u.uAmbient.value, 0.5);
    if (deep) { u.uDaylight.value = 0; u.uSunStrength.value = 0; }
    r.sky.group.visible = !deep;
    if (p.eyeInLava) {
      u.uFogColor.value.setRGB(0.85, 0.32, 0.06);
      u.uFogNear.value = 0;
      u.uFogFar.value = 1.6;
    } else if (p.eyeInWater) {
      u.uFogColor.value.setRGB(0.08, 0.16, 0.42).multiplyScalar(0.4 + 0.6 * L.daylight);
      u.uFogNear.value = 0;
      u.uFogFar.value = 18;
    } else if (starry) {
      // the islands fade into a deep violet haze of starlight
      u.uFogColor.value.setRGB(0.1, 0.075, 0.21);
      u.uFogNear.value = far * 0.55;
      u.uFogFar.value = far;
    } else if (deep) {
      // a smoky red haze: the far caverns fade into the glow of the lava sea
      u.uFogColor.value.setRGB(0.2, 0.06, 0.04);
      u.uFogNear.value = Math.min(24, far * 0.3);
      u.uFogFar.value = Math.min(far, 96);
    } else {
      u.uFogColor.value.copy(L.fog);
      const wet = this.weather.rain * (this.precipAt(Math.floor(p.x), Math.floor(p.z)) === PRECIP_NONE ? 0.3 : 1);
      u.uFogNear.value = far * (0.62 - 0.32 * wet);
      u.uFogFar.value = far * (1 - 0.12 * wet);
    }
    r.sky.cloudsEnabled = opts.clouds && !starry;
    r.sky.update(cam.position, this.dayNight.sky, performance.now() / 1000, far, this.weather.rainbow);
    r.sunLight.position.set(cam.position.x + 30, cam.position.y + 100, cam.position.z + 50);
    r.sunLight.target.position.copy(cam.position);
    r.sunLight.target.updateMatrixWorld();

    // ---- world streaming & culling
    this.projView.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.projView);
    this.chunks.update(px, pz, this.frustum);

    // ---- entities, effects
    this.entities.render(a, this);
    this.particles.render();
    // ---- rain and snow around the camera, and its sound
    this.precip.update(this, cam.position, this.weather.rain, L.daylight, performance.now() / 1000, dt);
    {
      const kind = this.precipAt(Math.floor(p.x), Math.floor(p.z));
      const sheltered = this.rainTop(Math.floor(p.x), Math.floor(p.z)) > p.eyeY;
      eng.audio.setWeather(kind === PRECIP_NONE || this.paused ? 0 : this.weather.rain, sheltered, kind === PRECIP_SNOW, this.paused ? 0 : this.weather.thunder);
    }
    const t = this.target;
    if (t && !p.dead && ui.get().overlay === null) this.outline.show(t.x, t.y, t.z, this.selectionOf(t.block, t.x, t.y, t.z));
    else if (this.targetPainting && !p.dead && ui.get().overlay === null) this.outline.show(0, 0, 0, this.targetPainting.bounds);
    else if (this.targetBoat && !p.dead && ui.get().overlay === null) {
      const bb = this.targetBoat.box;
      this.outline.show(0, 0, 0, [bb.minX, bb.minY, bb.minZ, bb.maxX, bb.maxY, bb.maxZ]);
    }
    else if (this.targetStand && !p.dead && ui.get().overlay === null) this.outline.show(0, 0, 0, this.targetStand.hitBounds());
    else this.outline.hide();
    this.signs.update(this.world, cam.position, (x, y, z) => this.brightnessAt(x, y, z));
    this.treeOrnaments.update(this.world, cam.position, (x, y, z) => this.brightnessAt(x, y, z));
    this.spawnerFigures.update(this.spawners, cam.position, (x, y, z) => this.brightnessAt(x, y, z), this.paused ? 0 : dt);
    const handLight = this.brightnessAt(p.x, p.eyeY, p.z);
    this.hand.root.visible = this.sleepTicks === 0 && !third;   // no hand while lying in bed
    this.races.render(a);
    this.hand.update(a, walk, bobAmt * 2.2, handLight, this.fovCurrent);
    this.drawFishLine(cam, a);

    // ---- audio listener
    const al = eng.audio.listener;
    al.x = cam.position.x; al.y = cam.position.y; al.z = cam.position.z; al.yaw = p.yaw;

    r.render(!ui.get().hideHud && !p.dead && !this.battles.active);

    // ---- debug overlay (4 Hz)
    this.debugTimer += dt;
    if (ui.get().showDebug && this.debugTimer > 0.25) {
      this.debugTimer = 0;
      eng.updateDebug(this);
    }
  }

  // ======================================================================= HUD
  /** Something put things into, or took them out of, the container on screen. */
  refreshScreen(): void { if (this.screen) this.pushHud(true); }

  pushHud(force: boolean): void {
    const p = this.player;
    const hud = {
      health: Math.ceil(p.health), food: p.food, xpLevel: p.xpLevel,
      xpProgress: Math.round(p.xpProgress * 182) / 182, armor: this.inventory.armorPoints(),
      air: p.air, selected: this.inventory.selected, creative: p.creative,
      hurtTick: p.invulnerable > 0 && p.hurtTime > 0 ? p.hurtTime : 0,
      regenTick: 0, underwater: p.eyeInWater, offhand: !!this.inventory.get(OFFHAND),
      freeze: Math.round(p.freeze / 140 * 20) / 20, inPowderEye: p.eyeInPowder,
      inLava: p.eyeInLava, burning: p.fireTicks > 0 && !p.creative && !p.dead,
      gate: this.gateTicks > 0 ? Math.round(Math.min(1, this.gateTicks / this.gateTime()) * 20) / 20 : 0,
      gateStar: this.gateStar,
      gliding: this.player.gliding,
      saturationShake: p.food <= 4 && p.food > 0,
    };
    const key = JSON.stringify(hud);
    if (force || key !== this.hudCache) {
      this.hudCache = key;
      ui.set({ hud });
    }
    const sel = this.inventory.selectedStack;
    const selId = sel?.id ?? '';
    if (this.inventory.selected !== this.lastSelected || selId !== this.lastSelectedId) {
      if (selId && (this.inventory.selected !== this.lastSelected || this.lastSelectedId !== selId)) {
        ui.set({ heldName: { text: getItem(selId).name, key: Date.now() } });
      }
      this.lastSelected = this.inventory.selected;
      this.lastSelectedId = selId;
    }
    if (this.inventory.version !== this.lastInvVersion) {
      this.lastInvVersion = this.inventory.version;
      ui.set({ invVersion: this.inventory.version });
    }
  }

  setGameMode(mode: 'survival' | 'creative'): void {
    this.player.gameMode = mode;
    if (mode === 'survival') this.player.flying = false;
    this.pushHud(true);
  }

  /** Teleports player (debug/testing). */
  teleport(x: number, y: number, z: number): void {
    if (this.riding) this.dismount();
    this.player.setPosition(x, y, z);
  }

  chunkKeyAt(): string {
    return chunkKey(Math.floor(this.player.x) >> 4, Math.floor(this.player.z) >> 4);
  }

  blockEntityAt(x: number, y: number, z: number): BlockEntity | undefined {
    return this.world.blockEntities.get(posKey(x, y, z));
  }
}

/** A tune being played from a place in the world (a Jukebox, or the Tune Box preview). */
interface MusicPlayer { x: number; y: number; z: number; tune: Tune; step: number; acc: number }
