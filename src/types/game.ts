export type ControlMode = 'modern' | 'classic';

export type TileCategory = 'wall' | 'ground' | 'hazard' | 'cover' | 'base';

export interface TileVisualConfig {
  height: number;
  colorTint: string;
  diffuseTextureId?: string;
  roughness: number;
  metalness: number;
  emissive?: string;
  emissiveIntensity?: number;
  opacity?: number;
}

export interface TileDefinition {
  id: string;
  name: string;
  category: TileCategory;
  subGridSize: 1 | 2;
  hp: number; // -1 = indestructible unless piercableByTier <= bulletTier
  piercableByTier: number; // 0 = base shell, 3 = AP shell, 99 = unbreakable
  blocksMovement: boolean;
  blocksBullets: boolean;
  speedMultiplier: number;
  friction: number; // 0..1 (1 = instant stop, 0.08 = icy slide)
  stealthCover: boolean;
  isBase?: boolean;
  damageableByElements?: Record<BulletElement, boolean>;
  visual: TileVisualConfig;
}

export type EnemyType = 'scout' | 'standard' | 'rapid' | 'heavy';

export interface EnemyWaveItem {
  type: EnemyType;
  count: number;
  isBonusCarrier?: boolean;
}

export interface LevelData {
  id: string;
  name: string;
  width: number;
  height: number;
  /** 2D array [row][col] of TileDefinition IDs (empty string = default dirt ground) */
  grid: string[][];
  playerSpawns: [number, number][];
  enemySpawns: [number, number][];
  basePos: [number, number];
  enemyQueue: EnemyWaveItem[];
  rewardScrap: number;
  thumbnail?: string;
  isCustom?: boolean;
}

export type PowerupType =
  | 'star'
  | 'shield'
  | 'shovel'
  | 'clock'
  | 'grenade'
  | 'tank'
  | 'scrap'
  | 'radar';

export type BulletElement = 'none' | 'fire' | 'poison' | 'ice';

export interface MetaUpgrades {
  armorLevel: number;     // +1 starting lives / longer shield
  cannonLevel: number;    // faster reload & shell speed
  engineLevel: number;    // faster tank movement & turn
  radarLevel: number;     // player fog detection & scrap/powerup bonus
  baseRadarLevel: number; // Eagle Base fog detection radius (0..5)
  fireLevel: number;      // Fire shell: burn zones & burns grass/wood
  poisonLevel: number;    // Poison shell: DoT on hit enemies
  iceLevel: number;       // Ice shell: slows hit enemies
}

export interface CustomTextureAsset {
  id: string;
  name: string;
  dataUrl: string;
  createdAt: number;
}

export interface GameHudState {
  phase: 'menu' | 'playing' | 'paused' | 'victory' | 'gameover' | 'editor';
  levelId: string;
  levelName: string;
  coop: boolean;
  controlMode: ControlMode;
  p1Lives: number;
  p1Tier: number;
  p1ShieldTimer: number;
  p2Lives: number;
  p2Tier: number;
  p2ShieldTimer: number;
  enemiesRemaining: number;
  enemiesRemainingByType: Record<EnemyType, number>;
  enemiesAlive: number;
  score: number;
  sessionScrap: number;
  freezeTimer: number;
  fortifyTimer: number;
  radarBuffTimer: number;
  baseAlive: boolean;
  highQuality: boolean;
}
