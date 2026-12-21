import * as THREE from 'three';
import { FogOfWar } from '../../render/FogOfWar';
import { MapRenderer } from '../../render/MapRenderer';
import { ParticlePool } from '../../render/ParticlePool';
import { createTankRig, type TankVisualRig } from '../../render/TankMesh';
import { useGameStore } from '../../store/useGameStore';
import type {
  BulletElement,
  ControlMode,
  CustomTextureAsset,
  EnemyType,
  LevelData,
  MetaUpgrades,
  PowerupType,
  TileDefinition,
} from '../../types/game';
import { GridWorld, SUB_SIZE, TILE_SIZE } from '../physics/GridWorld';
import { audioSynth } from './AudioSynth';

interface TankEntity {
  id: string;
  isPlayer: boolean;
  playerIndex: 1 | 2 | 0; // 0 = enemy
  enemyType?: EnemyType;
  isBonusCarrier?: boolean;
  x: number;
  z: number;
  vx: number;
  vz: number;
  hullYaw: number;
  turretYaw: number;
  radius: number;
  hp: number;
  maxHp: number;
  tier: number;
  cooldown: number;
  shieldTimer: number;
  treadAccum: number;
  aiTurnTimer: number;
  aiShootTimer: number;
  aiDir: number; // 0:N, 1:E, 2:S, 3:W
  poisonTimer: number;
  poisonTickTimer: number;
  chillTimer: number;
  rig: TankVisualRig;
}

interface BulletEntity {
  id: number;
  ownerId: string;
  isPlayer: boolean;
  playerIndex: 1 | 2 | 0;
  x: number;
  z: number;
  dx: number;
  dz: number;
  speed: number;
  tier: number;
  element: BulletElement;
  mesh: THREE.Mesh;
}

interface FireZoneEntity {
  x: number;
  z: number;
  life: number;
  tickTimer: number;
  mesh: THREE.Mesh;
}

interface PowerupEntity {
  type: PowerupType;
  x: number;
  z: number;
  life: number;
  mesh: THREE.Group;
}

interface WreckEntity {
  x: number;
  z: number;
  life: number;
  maxLife: number;
  root: THREE.Group;
  materials: THREE.MeshStandardMaterial[];
  smokeTimer: number;
}

const DIR_VECTORS = [
  { x: 0, z: -1, yaw: Math.PI },       // 0: North (-Z)
  { x: 1, z: 0, yaw: Math.PI / 2 },    // 1: East (+X)
  { x: 0, z: 1, yaw: 0 },              // 2: South (+Z)
  { x: -1, z: 0, yaw: -Math.PI / 2 },  // 3: West (-X)
];

const ENEMY_CONFIG: Record<
  EnemyType,
  { color: string; speed: number; hp: number; reload: number; bulletSpeed: number; score: number; scrap: number }
> = {
  scout: { color: '#4a8f49', speed: 6.4, hp: 1, reload: 1.4, bulletSpeed: 13, score: 100, scrap: 12 },
  standard: { color: '#b88c58', speed: 4.5, hp: 1, reload: 1.6, bulletSpeed: 12, score: 150, scrap: 15 },
  rapid: { color: '#9aa5b1', speed: 5.0, hp: 2, reload: 0.9, bulletSpeed: 16, score: 250, scrap: 22 },
  heavy: { color: '#3b5d8f', speed: 3.3, hp: 4, reload: 1.7, bulletSpeed: 13, score: 400, scrap: 35 },
};

const POWERUP_COLORS: Record<PowerupType, string> = {
  star: '#facc15',
  shield: '#38bdf8',
  shovel: '#a8a29e',
  clock: '#c084fc',
  grenade: '#ef4444',
  tank: '#4ade80',
  scrap: '#fb923c',
  radar: '#2dd4bf',
};

export class TankGameEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private sunLight: THREE.DirectionalLight;
  private mapRenderer: MapRenderer;
  private particles: ParticlePool;
  private fogOfWar: FogOfWar;

  private world: GridWorld | null = null;
  private currentLevel: LevelData | null = null;
  private tanks: TankEntity[] = [];
  private bullets: BulletEntity[] = [];
  private powerups: PowerupEntity[] = [];
  private wrecks: WreckEntity[] = [];
  private fireZones: FireZoneEntity[] = [];
  private enemySpawnList: { type: EnemyType; isBonusCarrier: boolean }[] = [];

  private nextBulletId = 1;
  private spawnTimer = 0.8;
  private freezeTimer = 0;
  private fortifyTimer = 0;
  private radarBuffTimer = 0;
  private shakeIntensity = 0;
  private elapsedTime = 0;
  private rafId = 0;
  private lastFrameTime = 0;

  // Player session stats
  private p1Lives = 3;
  private p2Lives = 3;
  private p1Tier = 0;
  private p2Tier = 0;
  private p1RespawnTimer = 0;
  private p2RespawnTimer = 0;
  private score = 0;
  private sessionScrap = 0;
  private coop = false;
  private isPlaytest = false;

  // Input state
  private keys = new Set<string>();
  private mouseNdc = new THREE.Vector2(0, 0);
  private mouseDown = false;
  private raycaster = new THREE.Raycaster();
  private groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.65);
  private aimWorldPos = new THREE.Vector3(0, 0.65, 0);

  private bulletGeo = new THREE.SphereGeometry(0.18, 10, 10);

  constructor(container: HTMLElement) {
    this.container = container;

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      preserveDrawingBuffer: true, // needed for map thumbnail capture
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.38;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#2a221a');
    this.scene.fog = new THREE.Fog('#2a221a', 44, 85);

    this.camera = new THREE.PerspectiveCamera(
      40,
      container.clientWidth / container.clientHeight,
      0.5,
      120
    );
    this.positionCamera(13, 13);

    // Lighting: bright golden-hour sunlight + sky/ground GI bounce + cool fill light
    const hemi = new THREE.HemisphereLight('#dceaff', '#7a6345', 1.18);
    this.scene.add(hemi);

    this.sunLight = new THREE.DirectionalLight('#fff6e5', 3.1);
    this.sunLight.position.set(16, 28, 14);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 4;
    this.sunLight.shadow.camera.far = 70;
    const d = 19;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0004;
    this.scene.add(this.sunLight);

    const fillLight = new THREE.DirectionalLight('#b7d2ff', 0.72);
    fillLight.position.set(-14, 18, -12);
    this.scene.add(fillLight);

    this.mapRenderer = new MapRenderer(this.scene);
    this.particles = new ParticlePool(this.scene);
    this.fogOfWar = new FogOfWar(this.scene);

    this.bindEvents();
    this.lastFrameTime = performance.now();
    this.loop(this.lastFrameTime);
  }

  private positionCamera(tilesW: number, tilesH: number): void {
    const span = Math.max(tilesW, tilesH) * TILE_SIZE;
    const dist = span * 1.08;
    this.camera.position.set(0, dist * 0.96, dist * 0.62);
    this.camera.lookAt(0, 0, 1.2);
  }

  public setHighQuality(high: boolean): void {
    this.renderer.shadowMap.enabled = high;
    this.renderer.setPixelRatio(high ? Math.min(window.devicePixelRatio, 2) : 1);
  }

  public loadPreviewLevel(
    level: LevelData,
    tileMap: Record<string, TileDefinition>,
    customTextures: CustomTextureAsset[]
  ): void {
    this.clearEntities();
    this.currentLevel = level;
    this.world = new GridWorld(level, tileMap);
    this.mapRenderer.build(this.world, tileMap, customTextures);
    this.fogOfWar.init(this.world, false);
    this.positionCamera(level.width, level.height);
  }

  public startGame(
    level: LevelData,
    tileMap: Record<string, TileDefinition>,
    customTextures: CustomTextureAsset[],
    options: { coop: boolean; meta: MetaUpgrades; isPlaytest?: boolean }
  ): void {
    this.clearEntities();
    this.currentLevel = level;
    this.coop = options.coop;
    this.isPlaytest = Boolean(options.isPlaytest);

    this.world = new GridWorld(level, tileMap);
    this.mapRenderer.build(this.world, tileMap, customTextures);
    this.fogOfWar.init(this.world, true);
    this.positionCamera(level.width, level.height);

    // Build enemy queue
    this.enemySpawnList = [];
    for (const wave of level.enemyQueue) {
      for (let i = 0; i < wave.count; i++) {
        this.enemySpawnList.push({
          type: wave.type,
          isBonusCarrier: Boolean(wave.isBonusCarrier && i === wave.count - 1),
        });
      }
    }

    const bonusLives = Math.floor(options.meta.armorLevel / 2);
    this.p1Lives = 3 + bonusLives;
    this.p2Lives = options.coop ? 3 + bonusLives : 0;
    this.p1Tier = 0;
    this.p2Tier = 0;
    this.p1RespawnTimer = 0;
    this.p2RespawnTimer = 0;
    this.score = 0;
    this.sessionScrap = 0;
    this.freezeTimer = 0;
    this.fortifyTimer = 0;
    this.radarBuffTimer = 0;
    this.spawnTimer = 0.6;

    this.spawnPlayer(1, options.meta);
    if (options.coop) {
      this.spawnPlayer(2, options.meta);
    }

    this.updateFogVisibility(0, options.meta);
    this.syncHud();
  }

  public captureThumbnail(): string {
    this.renderer.render(this.scene, this.camera);
    return this.renderer.domElement.toDataURL('image/jpeg', 0.65);
  }

  private spawnPlayer(playerIndex: 1 | 2, meta: MetaUpgrades): void {
    if (!this.world || !this.currentLevel) return;
    const spawnIdx = playerIndex - 1;
    const [r, c] = this.currentLevel.playerSpawns[spawnIdx] ?? [
      this.currentLevel.height - 1,
      playerIndex === 1 ? 4 : 8,
    ];
    const pos = this.world.tileToWorld(r, c);
    const color = playerIndex === 1 ? '#eab308' : '#06b6d4';
    const rig = createTankRig(color, true);
    rig.root.position.set(pos.x, 0, pos.z);
    this.scene.add(rig.root);

    const tier = playerIndex === 1 ? this.p1Tier : this.p2Tier;
    const tank: TankEntity = {
      id: `player-${playerIndex}`,
      isPlayer: true,
      playerIndex,
      x: pos.x,
      z: pos.z,
      vx: 0,
      vz: 0,
      hullYaw: Math.PI, // Facing North (-Z)
      turretYaw: Math.PI,
      radius: 0.78,
      hp: 1,
      maxHp: 1,
      tier,
      cooldown: 0,
      shieldTimer: 3.5 + meta.armorLevel * 0.8,
      treadAccum: 0,
      aiTurnTimer: 0,
      aiShootTimer: 0,
      aiDir: 0,
      poisonTimer: 0,
      poisonTickTimer: 0,
      chillTimer: 0,
      rig,
    };
    this.tanks.push(tank);
  }

  private spawnEnemy(): void {
    if (!this.world || !this.currentLevel || this.enemySpawnList.length === 0) return;
    const activeEnemies = this.tanks.filter((t) => !t.isPlayer).length;
    if (activeEnemies >= 4) return;

    const item = this.enemySpawnList.shift()!;
    const spawns = this.currentLevel.enemySpawns;
    const [r, c] = spawns[Math.floor(Math.random() * spawns.length)] ?? [0, 6];
    const pos = this.world.tileToWorld(r, c);

    // Avoid overlapping existing tank on spawn
    for (const t of this.tanks) {
      if (Math.hypot(t.x - pos.x, t.z - pos.z) < 1.6) {
        this.enemySpawnList.unshift(item);
        return;
      }
    }

    const cfg = ENEMY_CONFIG[item.type];
    const rig = createTankRig(cfg.color, false);
    rig.root.position.set(pos.x, 0, pos.z);
    this.scene.add(rig.root);

    const tank: TankEntity = {
      id: `enemy-${Math.random().toString(36).slice(2, 8)}`,
      isPlayer: false,
      playerIndex: 0,
      enemyType: item.type,
      isBonusCarrier: item.isBonusCarrier,
      x: pos.x,
      z: pos.z,
      vx: 0,
      vz: 0,
      hullYaw: 0, // Facing South (+Z)
      turretYaw: 0,
      radius: 0.78,
      hp: cfg.hp,
      maxHp: cfg.hp,
      tier: item.type === 'rapid' ? 1 : 0,
      cooldown: 0.8,
      shieldTimer: 0.8,
      treadAccum: 0,
      aiTurnTimer: 1.5 + Math.random() * 2,
      aiShootTimer: 0.8 + Math.random() * 1.2,
      aiDir: 2,
      poisonTimer: 0,
      poisonTickTimer: 0,
      chillTimer: 0,
      rig,
    };
    this.tanks.push(tank);
  }

  private loop = (now: number): void => {
    this.rafId = requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, (now - this.lastFrameTime) / 1000);
    this.lastFrameTime = now;
    this.elapsedTime += dt;

    const store = useGameStore.getState();
    const phase = store.hud.phase;

    if (phase === 'playing') {
      this.updateSimulation(dt, store.hud.controlMode, store.meta);
    } else {
      // Gentle idle animation for background preview
      this.particles.update(dt);
      if (this.world) {
        this.mapRenderer.update(this.elapsedTime, []);
      }
    }

    this.updateCameraShake(dt);
    this.renderer.render(this.scene, this.camera);
  };

  private updateSimulation(dt: number, controlMode: ControlMode, meta: MetaUpgrades): void {
    if (!this.world) return;

    // Timers
    if (this.freezeTimer > 0) this.freezeTimer = Math.max(0, this.freezeTimer - dt);
    if (this.radarBuffTimer > 0) this.radarBuffTimer = Math.max(0, this.radarBuffTimer - dt);
    if (this.fortifyTimer > 0) {
      this.fortifyTimer -= dt;
      if (this.fortifyTimer <= 0) {
        this.fortifyTimer = 0;
        this.world.setBaseFortified(false);
        this.mapRenderer.syncWalls(this.world);
      }
    }

    // Enemy spawning
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0 && this.enemySpawnList.length > 0) {
      this.spawnEnemy();
      this.spawnTimer = 2.6;
    }

    // Player respawns
    if (this.p1RespawnTimer > 0) {
      this.p1RespawnTimer -= dt;
      if (this.p1RespawnTimer <= 0 && this.p1Lives > 0) {
        this.spawnPlayer(1, meta);
      }
    }
    if (this.coop && this.p2RespawnTimer > 0) {
      this.p2RespawnTimer -= dt;
      if (this.p2RespawnTimer <= 0 && this.p2Lives > 0) {
        this.spawnPlayer(2, meta);
      }
    }

    // Update raycast aim for modern mode
    this.raycaster.setFromCamera(this.mouseNdc, this.camera);
    this.raycaster.ray.intersectPlane(this.groundPlane, this.aimWorldPos);

    // Update Tanks
    for (const tank of this.tanks) {
      if (tank.cooldown > 0) tank.cooldown -= dt;
      if (tank.shieldTimer > 0) {
        tank.shieldTimer = Math.max(0, tank.shieldTimer - dt);
        tank.rig.shieldMesh.visible = true;
        tank.rig.shieldMesh.rotation.y += dt * 3;
      } else {
        tank.rig.shieldMesh.visible = false;
      }

      if (tank.isBonusCarrier) {
        const pulse = Math.sin(this.elapsedTime * 12) > 0;
        tank.rig.turretMat.emissive.set(pulse ? '#ef4444' : '#000000');
        tank.rig.turretMat.emissiveIntensity = pulse ? 0.8 : 0;
      }

      if (tank.isPlayer) {
        this.updatePlayerTank(tank, dt, controlMode, meta);
      } else if (this.freezeTimer <= 0) {
        this.updateEnemyTank(tank, dt);
      }
    }

    // Update Bullets
    this.updateBullets(dt, meta);

    // Update Fire Zones
    this.updateFireZones(dt);

    // Update Powerups
    this.updatePowerups(dt, meta);

    // Update Tank Wrecks (smoke + fade out)
    this.updateWrecks(dt);

    // Update Fog of War & Visibility (>10% hides enemies)
    this.updateFogVisibility(dt, meta);

    // Update Visuals & Map
    this.particles.update(dt);
    this.mapRenderer.update(
      this.elapsedTime,
      this.tanks.map((t) => ({ x: t.x, z: t.z }))
    );

    // Check Win / Loss conditions
    this.checkMatchOutcome();
    this.syncHud();
  }

  private updatePlayerTank(
    tank: TankEntity,
    dt: number,
    controlMode: ControlMode,
    meta: MetaUpgrades
  ): void {
    if (!this.world) return;
    const isP1 = tank.playerIndex === 1;
    const surface = this.world.getSurfaceProperties(tank.x, tank.z);
    const baseSpeed = (5.4 + meta.engineLevel * 0.45) * surface.speedMultiplier;

    let ix = 0;
    let iz = 0;
    let wantFire = false;

    if (isP1) {
      if (this.keys.has('KeyW') || (!this.coop && this.keys.has('ArrowUp'))) iz -= 1;
      if (this.keys.has('KeyS') || (!this.coop && this.keys.has('ArrowDown'))) iz += 1;
      if (this.keys.has('KeyA') || (!this.coop && this.keys.has('ArrowLeft'))) ix -= 1;
      if (this.keys.has('KeyD') || (!this.coop && this.keys.has('ArrowRight'))) ix += 1;
      wantFire =
        this.keys.has('Space') ||
        this.keys.has('KeyJ') ||
        (controlMode === 'modern' && this.mouseDown);
    } else {
      if (this.keys.has('ArrowUp')) iz -= 1;
      if (this.keys.has('ArrowDown')) iz += 1;
      if (this.keys.has('ArrowLeft')) ix -= 1;
      if (this.keys.has('ArrowRight')) ix += 1;
      wantFire = this.keys.has('Enter') || this.keys.has('Numpad0');
    }

    const useModern = isP1 && controlMode === 'modern';

    if (useModern) {
      // Modern 8-way / free WASD + Mouse Turret Aim
      const len = Math.hypot(ix, iz);
      if (len > 0) {
        const tx = (ix / len) * baseSpeed;
        const tz = (iz / len) * baseSpeed;
        const accel = Math.min(1, surface.friction * 14 * dt);
        tank.vx += (tx - tank.vx) * accel;
        tank.vz += (tz - tank.vz) * accel;

        const targetYaw = Math.atan2(ix, iz);
        tank.hullYaw = this.lerpAngle(tank.hullYaw, targetYaw, 14 * dt);
      } else {
        const decel = Math.max(0, 1 - surface.friction * 12 * dt);
        tank.vx *= decel;
        tank.vz *= decel;
      }

      // Turret aims at mouse world position
      const aimDx = this.aimWorldPos.x - tank.x;
      const aimDz = this.aimWorldPos.z - tank.z;
      if (aimDx * aimDx + aimDz * aimDz > 0.04) {
        tank.turretYaw = Math.atan2(aimDx, aimDz);
      }
    } else {
      // Classic 4-dir with Half-Tile Lane Snap
      let dirIdx = -1;
      if (iz < 0) dirIdx = 0;
      else if (iz > 0) dirIdx = 2;
      else if (ix > 0) dirIdx = 1;
      else if (ix < 0) dirIdx = 3;

      if (dirIdx >= 0) {
        const dv = DIR_VECTORS[dirIdx];
        tank.hullYaw = dv.yaw;
        tank.turretYaw = dv.yaw;
        tank.vx = dv.x * baseSpeed;
        tank.vz = dv.z * baseSpeed;

        // Half-tile snap perpendicular to movement
        if (dv.x !== 0) {
          const snappedZ =
            this.world.originZ +
            (Math.round((tank.z - this.world.originZ) / SUB_SIZE - 0.5) + 0.5) * SUB_SIZE;
          tank.z += (snappedZ - tank.z) * Math.min(1, 14 * dt);
        } else {
          const snappedX =
            this.world.originX +
            (Math.round((tank.x - this.world.originX) / SUB_SIZE - 0.5) + 0.5) * SUB_SIZE;
          tank.x += (snappedX - tank.x) * Math.min(1, 14 * dt);
        }
      } else {
        const decel = Math.max(0, 1 - surface.friction * 14 * dt);
        tank.vx *= decel;
        tank.vz *= decel;
      }
    }

    this.moveTankWithCollision(tank, dt);

    if (wantFire && tank.cooldown <= 0) {
      this.tryFirePlayer(tank, meta);
    }
  }

  private updateEnemyTank(tank: TankEntity, dt: number): void {
    const cfg = ENEMY_CONFIG[tank.enemyType ?? 'standard'];
    const meta = useGameStore.getState().meta;

    // Ice chill slow
    let slowFactor = 1.0;
    if (tank.chillTimer > 0) {
      tank.chillTimer = Math.max(0, tank.chillTimer - dt);
      slowFactor = Math.max(0.28, 1 - (0.35 + meta.iceLevel * 0.08));
    }

    // Poison DoT
    if (tank.poisonTimer > 0) {
      tank.poisonTimer = Math.max(0, tank.poisonTimer - dt);
      tank.poisonTickTimer -= dt;
      if (tank.poisonTickTimer <= 0) {
        tank.poisonTickTimer = 1.1;
        this.particles.spawnDebris(tank.x, 0.7, tank.z, '#4ade80', 3);
        const idx = this.tanks.indexOf(tank);
        if (idx >= 0) {
          this.damageTank(tank, idx, 0, 'none', true);
          if (tank.hp <= 0) return;
        }
      }
    }

    // Visual status tinting
    if (tank.poisonTimer > 0) {
      tank.rig.hullMat.emissive.set('#22c55e');
      tank.rig.hullMat.emissiveIntensity = 0.45;
    } else if (tank.chillTimer > 0) {
      tank.rig.hullMat.emissive.set('#38bdf8');
      tank.rig.hullMat.emissiveIntensity = 0.45;
    } else {
      tank.rig.hullMat.emissiveIntensity = 0;
    }

    const dv = DIR_VECTORS[tank.aiDir];
    tank.vx = dv.x * cfg.speed * slowFactor;
    tank.vz = dv.z * cfg.speed * slowFactor;
    tank.hullYaw = dv.yaw;
    tank.turretYaw = dv.yaw;

    const collided = this.moveTankWithCollision(tank, dt);
    tank.aiTurnTimer -= dt;
    tank.aiShootTimer -= dt * slowFactor;

    if (collided || tank.aiTurnTimer <= 0) {
      const roll = Math.random();
      if (roll < 0.4) tank.aiDir = 2;
      else tank.aiDir = Math.floor(Math.random() * 4);
      tank.aiTurnTimer = 1.2 + Math.random() * 2.2;
    }

    if (tank.aiShootTimer <= 0 && tank.cooldown <= 0) {
      this.spawnBullet(tank, cfg.bulletSpeed, 'none');
      tank.cooldown = cfg.reload / slowFactor;
      tank.aiShootTimer = cfg.reload / slowFactor + Math.random() * 1.1;
    }
  }

  private moveTankWithCollision(tank: TankEntity, dt: number): boolean {
    if (!this.world) return false;
    const prevX = tank.x;
    const prevZ = tank.z;

    const res = this.world.resolveTankMovement(
      tank.x + tank.vx * dt,
      tank.z + tank.vz * dt,
      tank.radius
    );
    tank.x = res.x;
    tank.z = res.z;
    let hit = res.collided;

    // Tank-vs-Tank separation
    for (const other of this.tanks) {
      if (other.id === tank.id) continue;
      const dx = tank.x - other.x;
      const dz = tank.z - other.z;
      const minDist = tank.radius + other.radius;
      const distSq = dx * dx + dz * dz;
      if (distSq < minDist * minDist) {
        hit = true;
        const dist = Math.sqrt(distSq) || 0.01;
        const push = (minDist - dist) * 0.5;
        tank.x += (dx / dist) * push;
        tank.z += (dz / dist) * push;
      }
    }

    const moved = Math.hypot(tank.x - prevX, tank.z - prevZ);
    tank.treadAccum += moved;
    if (tank.treadAccum >= 0.48) {
      tank.treadAccum = 0;
      if (this.fogOfWar.getFogAtWorld(tank.x, tank.z) <= 0.2) {
        this.particles.spawnTreadPair(tank.x, tank.z, tank.hullYaw);
      }
    }

    // Sync 3D rig
    tank.rig.root.position.set(tank.x, 0, tank.z);
    tank.rig.hull.rotation.y = tank.hullYaw;
    tank.rig.turret.rotation.y = tank.turretYaw;

    return hit;
  }

  private pickRandomBulletElement(meta: MetaUpgrades): BulletElement {
    const pool: { el: BulletElement; weight: number }[] = [];
    if (meta.fireLevel > 0) pool.push({ el: 'fire', weight: meta.fireLevel });
    if (meta.poisonLevel > 0) pool.push({ el: 'poison', weight: meta.poisonLevel });
    if (meta.iceLevel > 0) pool.push({ el: 'ice', weight: meta.iceLevel });
    if (pool.length === 0) return 'none';

    const total = pool.reduce((s, p) => s + p.weight, 0);
    let r = Math.random() * total;
    for (const p of pool) {
      r -= p.weight;
      if (r <= 0) return p.el;
    }
    return pool[0].el;
  }

  private tryFirePlayer(tank: TankEntity, meta: MetaUpgrades): void {
    const activeOwned = this.bullets.filter((b) => b.ownerId === tank.id).length;
    const maxBullets = tank.tier >= 2 ? 2 : 1;
    if (activeOwned >= maxBullets) return;

    const speed = (14 + tank.tier * 2.5) * (1 + meta.cannonLevel * 0.1);
    const element = this.pickRandomBulletElement(meta);
    this.spawnBullet(tank, speed, element);
    const baseReload = tank.tier >= 1 ? 0.34 : 0.46;
    tank.cooldown = baseReload * Math.max(0.55, 1 - meta.cannonLevel * 0.08);
    audioSynth.playShoot(tank.tier);
    this.shakeIntensity = Math.max(this.shakeIntensity, 0.08);
  }

  private spawnBullet(tank: TankEntity, speed: number, element: BulletElement): void {
    const muzzleWorld = new THREE.Vector3();
    tank.rig.muzzlePoint.getWorldPosition(muzzleWorld);
    const dx = Math.sin(tank.turretYaw);
    const dz = Math.cos(tank.turretYaw);

    let color = tank.tier >= 3 ? '#38bdf8' : tank.isPlayer ? '#fde047' : '#ff7b54';
    if (element === 'fire') color = '#ff5511';
    else if (element === 'poison') color = '#4ade80';
    else if (element === 'ice') color = '#38bdf8';

    const mat = new THREE.MeshBasicMaterial({ color });
    const mesh = new THREE.Mesh(this.bulletGeo, mat);
    mesh.position.set(muzzleWorld.x, 0.68, muzzleWorld.z);
    this.scene.add(mesh);

    this.particles.spawnMuzzleFlash(muzzleWorld.x, 0.68, muzzleWorld.z);

    this.bullets.push({
      id: this.nextBulletId++,
      ownerId: tank.id,
      isPlayer: tank.isPlayer,
      playerIndex: tank.playerIndex,
      x: muzzleWorld.x,
      z: muzzleWorld.z,
      dx,
      dz,
      speed,
      tier: tank.tier,
      element,
      mesh,
    });
  }

  private updateBullets(dt: number, meta: MetaUpgrades): void {
    if (!this.world) return;
    const toRemove = new Set<number>();

    for (const b of this.bullets) {
      if (toRemove.has(b.id)) continue;

      const steps = 2;
      const stepDt = dt / steps;

      for (let s = 0; s < steps; s++) {
        b.x += b.dx * b.speed * stepDt;
        b.z += b.dz * b.speed * stepDt;

        // Fire bullets burn grass/bushes & wooden tiles along flight path
        if (b.element === 'fire') {
          const burnRes = this.world.burnFlammableAt(b.x, b.z);
          if (burnRes.burnedCover) {
            this.mapRenderer.removeCoverAt(burnRes.tr, burnRes.tc);
            this.particles.spawnExplosion(b.x, 0.6, b.z, false);
            this.spawnFireZone(b.x, b.z, meta.fireLevel);
          } else if (burnRes.burnedWall) {
            this.mapRenderer.syncWalls(this.world);
            this.particles.spawnDebris(b.x, 0.6, b.z, burnRes.color, 8);
          }
        }

        // 1. Bullet vs Bullet
        let canceled = false;
        for (const other of this.bullets) {
          if (other.id === b.id || other.isPlayer === b.isPlayer || toRemove.has(other.id)) continue;
          if (Math.hypot(b.x - other.x, b.z - other.z) < 0.42) {
            toRemove.add(b.id);
            toRemove.add(other.id);
            this.particles.spawnExplosion(b.x, 0.65, b.z, false);
            canceled = true;
            break;
          }
        }
        if (canceled) break;

        // 2. Bullet vs Map SubGrid
        const hitRes = this.world.testBulletHit(b.x, b.z, 0.22, b.tier, b.element);
        if (hitRes.hit) {
          toRemove.add(b.id);
          if (b.element === 'fire') {
            this.spawnFireZone(b.x, b.z, meta.fireLevel);
          }
          if (hitRes.hitBase) {
            this.particles.spawnExplosion(b.x, 0.8, b.z, true);
            this.shakeIntensity = 0.55;
            audioSynth.playExplosion(true);
            this.mapRenderer.syncWalls(this.world);
          } else if (hitRes.destroyedCells.length > 0) {
            for (const cell of hitRes.destroyedCells) {
              const p = this.world.subToWorld(cell.sr, cell.sc);
              this.particles.spawnDebris(p.x, 0.6, p.z, hitRes.tileColor, 9);
            }
            this.particles.spawnExplosion(b.x, 0.65, b.z, false);
            this.mapRenderer.syncWalls(this.world);
            if (b.isPlayer) audioSynth.playBrickHit();
          } else if (hitRes.ricochet) {
            this.particles.spawnExplosion(b.x, 0.65, b.z, false);
            if (b.isPlayer) audioSynth.playSteelRicochet();
          }
          break;
        }

        // 3. Bullet vs Tanks
        let hitTank = false;
        for (let i = this.tanks.length - 1; i >= 0; i--) {
          const t = this.tanks[i];
          if (t.isPlayer === b.isPlayer) continue;
          if (Math.hypot(b.x - t.x, b.z - t.z) < t.radius + 0.16) {
            toRemove.add(b.id);
            hitTank = true;
            if (b.element === 'fire') {
              this.spawnFireZone(t.x, t.z, meta.fireLevel);
            }
            this.damageTank(t, i, b.tier, b.element, false);
            break;
          }
        }
        if (hitTank) break;
      }

      b.mesh.position.set(b.x, 0.68, b.z);
    }

    if (toRemove.size > 0) {
      this.bullets = this.bullets.filter((b) => {
        if (toRemove.has(b.id)) {
          this.scene.remove(b.mesh);
          return false;
        }
        return true;
      });
    }
  }

  private spawnFireZone(x: number, z: number, fireLevel: number): void {
    if (!this.world) return;
    // Align to tile center or impact
    const dur = 2.5 + fireLevel * 0.8;
    const geo = new THREE.PlaneGeometry(1.7, 1.7);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: '#ff5511',
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, 0.05, z);
    this.scene.add(mesh);

    this.fireZones.push({ x, z, life: dur, tickTimer: 0.35, mesh });
  }

  private updateFireZones(dt: number): void {
    for (let i = this.fireZones.length - 1; i >= 0; i--) {
      const fz = this.fireZones[i];
      fz.life -= dt;
      if (fz.life <= 0) {
        this.scene.remove(fz.mesh);
        fz.mesh.geometry.dispose();
        (fz.mesh.material as THREE.Material).dispose();
        this.fireZones.splice(i, 1);
        continue;
      }

      const mat = fz.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = Math.min(0.6, (fz.life / 1.5) * 0.55) * (0.8 + Math.sin(this.elapsedTime * 18) * 0.2);

      fz.tickTimer -= dt;
      if (fz.tickTimer <= 0) {
        fz.tickTimer = 1.0;
        if (this.fogOfWar.getFogAtWorld(fz.x, fz.z) <= 0.85) {
          this.particles.spawnExplosion(fz.x, 0.25, fz.z, false);
        }
        // Damage enemy tanks standing in fire
        for (let ti = this.tanks.length - 1; ti >= 0; ti--) {
          const t = this.tanks[ti];
          if (t.isPlayer) continue;
          if (Math.hypot(t.x - fz.x, t.z - fz.z) < t.radius + 0.85) {
            this.damageTank(t, ti, 0, 'none', true);
          }
        }
      }
    }
  }

  private damageTank(
    tank: TankEntity,
    index: number,
    bulletTier: number,
    element: BulletElement,
    isDot = false
  ): void {
    if (tank.shieldTimer > 0) {
      this.particles.spawnExplosion(tank.x, 0.7, tank.z, false);
      audioSynth.playSteelRicochet();
      return;
    }

    const meta = useGameStore.getState().meta;
    const dmg = !isDot && bulletTier >= 3 ? 2 : 1;
    tank.hp -= dmg;

    if (tank.hp <= 0) {
      this.particles.spawnExplosion(tank.x, 0.7, tank.z, true);
      this.particles.spawnDebris(tank.x, 0.5, tank.z, '#333333', 12);
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.32);
      audioSynth.playExplosion(true);

      this.spawnWreck(tank);
      this.tanks.splice(index, 1);

      if (tank.isPlayer) {
        if (tank.playerIndex === 1) {
          this.p1Lives = Math.max(0, this.p1Lives - 1);
          this.p1Tier = 0;
          if (this.p1Lives > 0) this.p1RespawnTimer = 1.6;
        } else {
          this.p2Lives = Math.max(0, this.p2Lives - 1);
          this.p2Tier = 0;
          if (this.p2Lives > 0) this.p2RespawnTimer = 1.6;
        }
      } else {
        const cfg = ENEMY_CONFIG[tank.enemyType ?? 'standard'];
        const radarBonus = 1 + meta.radarLevel * 0.15;
        this.score += cfg.score;
        this.sessionScrap += Math.round(cfg.scrap * radarBonus);

        if (tank.isBonusCarrier || Math.random() < 0.15 + meta.radarLevel * 0.04) {
          this.spawnPowerup(tank.x, tank.z);
        }
      }
    } else {
      // Apply elemental status effects on surviving enemies
      if (!tank.isPlayer) {
        if (element === 'poison') {
          tank.poisonTimer = 3.5 + meta.poisonLevel * 1.0;
          tank.poisonTickTimer = 1.1;
        } else if (element === 'ice') {
          tank.chillTimer = 3.0 + meta.iceLevel * 1.0;
        }
      }

      if (!isDot) {
        this.particles.spawnExplosion(tank.x, 0.7, tank.z, false);
        audioSynth.playSteelRicochet();
      }
      const tintMap = ['#ef4444', '#f97316', '#eab308', '#3b5d8f'];
      const nextColor = tintMap[Math.min(3, tank.hp - 1)];
      tank.rig.hullMat.color.set(nextColor);
      tank.rig.turretMat.color.set(nextColor);
    }
  }

  private spawnPowerup(x: number, z: number): void {
    const types: PowerupType[] = [
      'star',
      'shield',
      'shovel',
      'clock',
      'grenade',
      'tank',
      'scrap',
      'radar',
    ];
    const type = types[Math.floor(Math.random() * types.length)];

    const group = new THREE.Group();
    const box = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.48, 0),
      new THREE.MeshStandardMaterial({
        color: POWERUP_COLORS[type],
        emissive: POWERUP_COLORS[type],
        emissiveIntensity: 0.6,
        roughness: 0.25,
        metalness: 0.6,
      })
    );
    box.castShadow = true;
    group.add(box);
    group.position.set(x, 0.8, z);
    this.scene.add(group);

    this.powerups.push({ type, x, z, life: 14, mesh: group });
  }

  private updatePowerups(dt: number, meta: MetaUpgrades): void {
    for (let i = this.powerups.length - 1; i >= 0; i--) {
      const p = this.powerups[i];
      p.life -= dt;
      p.mesh.rotation.y += dt * 2.5;
      p.mesh.position.y = 0.75 + Math.sin(this.elapsedTime * 4) * 0.15;

      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        this.powerups.splice(i, 1);
        continue;
      }

      // Check player pickup
      for (const t of this.tanks) {
        if (!t.isPlayer) continue;
        if (Math.hypot(t.x - p.x, t.z - p.z) < t.radius + 0.65) {
          this.applyPowerup(p.type, t, meta);
          this.scene.remove(p.mesh);
          this.powerups.splice(i, 1);
          break;
        }
      }
    }
  }

  private applyPowerup(type: PowerupType, tank: TankEntity, meta: MetaUpgrades): void {
    audioSynth.playPowerup();
    this.score += 200;
    const bonusDur = meta.radarLevel * 1.5;

    switch (type) {
      case 'star':
        tank.tier = Math.min(3, tank.tier + 1);
        if (tank.playerIndex === 1) this.p1Tier = tank.tier;
        else this.p2Tier = tank.tier;
        break;
      case 'shield':
        tank.shieldTimer = Math.max(tank.shieldTimer, 8 + meta.armorLevel * 1.5);
        break;
      case 'shovel':
        if (this.world) {
          this.world.setBaseFortified(true);
          this.mapRenderer.syncWalls(this.world);
          this.fortifyTimer = 14 + bonusDur;
        }
        break;
      case 'clock':
        this.freezeTimer = 6 + bonusDur;
        break;
      case 'grenade':
        for (let i = this.tanks.length - 1; i >= 0; i--) {
          const e = this.tanks[i];
          if (!e.isPlayer) {
            this.particles.spawnExplosion(e.x, 0.7, e.z, true);
            this.scene.remove(e.rig.root);
            this.tanks.splice(i, 1);
            this.score += 150;
            this.sessionScrap += 15;
          }
        }
        audioSynth.playExplosion(true);
        this.shakeIntensity = 0.45;
        break;
      case 'tank':
        if (tank.playerIndex === 1) this.p1Lives++;
        else this.p2Lives++;
        break;
      case 'scrap':
        this.sessionScrap += 35;
        break;
      case 'radar':
        this.radarBuffTimer = 12 + bonusDur;
        break;
    }
  }

  private updateFogVisibility(dt: number, meta: MetaUpgrades): void {
    if (!this.world) return;
    this.fogOfWar.beginFrame(dt);

    const surroundRadius =
      1 + Math.floor(meta.radarLevel / 2) + (this.radarBuffTimer > 0 ? 2 : 0);
    const barrelRange =
      3 + meta.radarLevel + (this.radarBuffTimer > 0 ? 4 : 0);

    for (const t of this.tanks) {
      if (t.isPlayer) {
        this.fogOfWar.revealForTank(
          this.world,
          t.x,
          t.z,
          t.turretYaw,
          surroundRadius,
          barrelRange
        );
      }
    }
    if (this.world.baseAlive && meta.baseRadarLevel > 0) {
      this.fogOfWar.revealAroundTile(
        this.world.basePos[0],
        this.world.basePos[1],
        meta.baseRadarLevel
      );
    }
    this.fogOfWar.commitFrame();

    // Fog > 20% hides enemy tanks
    for (const t of this.tanks) {
      if (!t.isPlayer) {
        t.rig.root.visible = this.fogOfWar.getFogAtWorld(t.x, t.z) <= 0.2;
      }
    }
    // Powerups & enemy bullets visible once terrain is explored (fog <= 85%)
    for (const p of this.powerups) {
      p.mesh.visible = this.fogOfWar.getFogAtWorld(p.x, p.z) <= 0.85;
    }
    for (const b of this.bullets) {
      b.mesh.visible = b.isPlayer || this.fogOfWar.getFogAtWorld(b.x, b.z) <= 0.85;
    }
    for (const w of this.wrecks) {
      w.root.visible = this.fogOfWar.getFogAtWorld(w.x, w.z) <= 0.85;
    }
  }

  private spawnWreck(tank: TankEntity): void {
    const rig = tank.rig;
    rig.shieldMesh.visible = false;

    // Knock turret & hull slightly askew to look blown out
    rig.hull.rotation.z = (Math.random() - 0.5) * 0.22;
    rig.turret.rotation.x = (Math.random() - 0.5) * 0.35;
    rig.turret.rotation.z = (Math.random() - 0.5) * 0.35;
    rig.turret.position.y -= 0.06;

    const materials: THREE.MeshStandardMaterial[] = [];
    rig.root.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj !== rig.shieldMesh) {
        const mat = obj.material;
        if (mat instanceof THREE.MeshStandardMaterial) {
          mat.color.set('#2c2623');
          mat.emissive.set('#ff4500');
          mat.emissiveIntensity = 0.7;
          mat.roughness = 0.95;
          mat.metalness = 0.15;
          mat.transparent = true;
          mat.opacity = 1.0;
          if (!materials.includes(mat)) materials.push(mat);
        }
      }
    });

    this.wrecks.push({
      x: tank.x,
      z: tank.z,
      life: 4.5,
      maxLife: 4.5,
      root: rig.root,
      materials,
      smokeTimer: 0.2,
    });
  }

  private updateWrecks(dt: number): void {
    for (let i = this.wrecks.length - 1; i >= 0; i--) {
      const w = this.wrecks[i];
      w.life -= dt;

      if (w.life <= 0) {
        this.scene.remove(w.root);
        this.wrecks.splice(i, 1);
        continue;
      }

      // Cool down ember glow over first 1.5s, fade opacity over remaining 3.0s
      const fadeProgress = Math.min(1, w.life / 3.0);
      const ember = Math.max(0, (w.life - 3.0) / 1.5) * 0.7;
      for (const mat of w.materials) {
        mat.opacity = fadeProgress;
        mat.emissiveIntensity = ember;
      }

      w.smokeTimer -= dt;
      if (w.smokeTimer <= 0 && w.life > 1.8) {
        w.smokeTimer = 0.35;
        if (this.fogOfWar.getFogAtWorld(w.x, w.z) <= 0.85) {
          this.particles.spawnDebris(w.x, 0.45, w.z, '#3a3532', 1);
        }
      }
    }
  }

  private checkMatchOutcome(): void {
    if (!this.world) return;
    const store = useGameStore.getState();

    // Loss: Base destroyed OR all players out of lives
    const playersDead = this.p1Lives <= 0 && (!this.coop || this.p2Lives <= 0);
    if (!this.world.baseAlive || playersDead) {
      if (!this.isPlaytest) {
        store.addScrap(this.sessionScrap);
        store.updateHighScore(this.score);
      }
      store.setHud({ phase: 'gameover' });
      return;
    }

    // Victory: Queue empty and no active enemies
    const enemiesAlive = this.tanks.filter((t) => !t.isPlayer).length;
    if (this.enemySpawnList.length === 0 && enemiesAlive === 0) {
      audioSynth.playVictory();
      if (!this.isPlaytest && this.currentLevel) {
        const totalScrap = this.sessionScrap + this.currentLevel.rewardScrap;
        this.sessionScrap = totalScrap;
        store.addScrap(totalScrap);
        store.updateHighScore(this.score + 500);
      }
      store.setHud({ phase: 'victory' });
    }
  }

  private syncHud(): void {
    const p1 = this.tanks.find((t) => t.playerIndex === 1);
    const p2 = this.tanks.find((t) => t.playerIndex === 2);
    const enemiesAlive = this.tanks.filter((t) => !t.isPlayer).length;
    const enemiesRemainingByType: Record<EnemyType, number> = {
      scout: 0,
      standard: 0,
      rapid: 0,
      heavy: 0,
    };
    for (const item of this.enemySpawnList) {
      enemiesRemainingByType[item.type]++;
    }
    for (const t of this.tanks) {
      if (!t.isPlayer && t.enemyType) {
        enemiesRemainingByType[t.enemyType]++;
      }
    }

    useGameStore.getState().setHud({
      p1Lives: this.p1Lives,
      p1Tier: this.p1Tier,
      p1ShieldTimer: p1 ? p1.shieldTimer : 0,
      p2Lives: this.p2Lives,
      p2Tier: this.p2Tier,
      p2ShieldTimer: p2 ? p2.shieldTimer : 0,
      enemiesRemaining: this.enemySpawnList.length + enemiesAlive,
      enemiesRemainingByType,
      enemiesAlive,
      score: this.score,
      sessionScrap: this.sessionScrap,
      freezeTimer: this.freezeTimer,
      fortifyTimer: this.fortifyTimer,
      radarBuffTimer: this.radarBuffTimer,
      baseAlive: this.world?.baseAlive ?? true,
    });
  }

  private updateCameraShake(dt: number): void {
    if (!this.currentLevel) return;
    const span = Math.max(this.currentLevel.width, this.currentLevel.height) * TILE_SIZE;
    const dist = span * 1.08;
    const baseY = dist * 0.96;
    const baseZ = dist * 0.62;

    if (this.shakeIntensity > 0.005) {
      this.camera.position.set(
        (Math.random() - 0.5) * this.shakeIntensity,
        baseY + (Math.random() - 0.5) * this.shakeIntensity,
        baseZ + (Math.random() - 0.5) * this.shakeIntensity
      );
      this.shakeIntensity *= Math.max(0, 1 - 12 * dt);
    } else {
      this.shakeIntensity = 0;
      this.camera.position.set(0, baseY, baseZ);
    }
  }

  private lerpAngle(a: number, b: number, t: number): number {
    let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (diff < -Math.PI) diff += Math.PI * 2;
    return a + diff * Math.min(1, t);
  }

  private clearEntities(): void {
    for (const t of this.tanks) this.scene.remove(t.rig.root);
    for (const b of this.bullets) this.scene.remove(b.mesh);
    for (const p of this.powerups) this.scene.remove(p.mesh);
    for (const w of this.wrecks) this.scene.remove(w.root);
    for (const fz of this.fireZones) {
      this.scene.remove(fz.mesh);
      fz.mesh.geometry.dispose();
      (fz.mesh.material as THREE.Material).dispose();
    }
    this.tanks = [];
    this.bullets = [];
    this.powerups = [];
    this.wrecks = [];
    this.fireZones = [];
    this.particles.clearTreads();
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    this.keys.add(e.code);
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private onMouseMove = (e: MouseEvent): void => {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.mouseNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.mouseNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  };

  private onMouseDown = (e: MouseEvent): void => {
    if (e.button === 0) this.mouseDown = true;
  };

  private onMouseUp = (e: MouseEvent): void => {
    if (e.button === 0) this.mouseDown = false;
  };

  private onResize = (): void => {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (w === 0 || h === 0) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    this.renderer.domElement.addEventListener('mousemove', this.onMouseMove);
    this.renderer.domElement.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('resize', this.onResize);
  }

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    this.renderer.domElement.removeEventListener('mousemove', this.onMouseMove);
    this.renderer.domElement.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('resize', this.onResize);
    this.clearEntities();
    this.fogOfWar.disposeMesh();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
