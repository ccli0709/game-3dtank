import { get, set } from 'idb-keyval';
import type {
  CustomTextureAsset,
  LevelData,
  MetaUpgrades,
  TileDefinition,
} from '../types/game';

const KEYS = {
  TEXTURES: 'tank3d_custom_textures',
  TILES: 'tank3d_custom_tiles',
  LEVELS: 'tank3d_custom_levels',
  META: 'tank3d_meta_upgrades',
  SCRAP: 'tank3d_scrap_balance',
  HIGH_SCORE: 'tank3d_high_score',
} as const;

export const DEFAULT_META_UPGRADES: MetaUpgrades = {
  armorLevel: 0,
  cannonLevel: 0,
  engineLevel: 0,
  radarLevel: 0,
  baseRadarLevel: 0,
  fireLevel: 0,
  poisonLevel: 0,
  iceLevel: 0,
};

export async function loadPersistedData(): Promise<{
  textures: CustomTextureAsset[];
  customTiles: TileDefinition[];
  customLevels: LevelData[];
  meta: MetaUpgrades;
  scrap: number;
  highScore: number;
}> {
  const [textures, customTiles, customLevels, meta, scrap, highScore] =
    await Promise.all([
      get<CustomTextureAsset[]>(KEYS.TEXTURES),
      get<TileDefinition[]>(KEYS.TILES),
      get<LevelData[]>(KEYS.LEVELS),
      get<MetaUpgrades>(KEYS.META),
      get<number>(KEYS.SCRAP),
      get<number>(KEYS.HIGH_SCORE),
    ]);

  return {
    textures: textures ?? [],
    customTiles: customTiles ?? [],
    customLevels: customLevels ?? [],
    meta: { ...DEFAULT_META_UPGRADES, ...(meta ?? {}) },
    scrap: scrap ?? 100, // Start with 100 scrap so player can test the garage immediately
    highScore: highScore ?? 0,
  };
}

export async function saveCustomTextures(textures: CustomTextureAsset[]): Promise<void> {
  await set(KEYS.TEXTURES, textures);
}

export async function saveCustomTiles(tiles: TileDefinition[]): Promise<void> {
  await set(KEYS.TILES, tiles);
}

export async function saveCustomLevels(levels: LevelData[]): Promise<void> {
  await set(KEYS.LEVELS, levels);
}

export async function saveMetaUpgrades(meta: MetaUpgrades): Promise<void> {
  await set(KEYS.META, meta);
}

export async function saveScrapBalance(scrap: number): Promise<void> {
  await set(KEYS.SCRAP, scrap);
}

export async function saveHighScore(score: number): Promise<void> {
  await set(KEYS.HIGH_SCORE, score);
}
