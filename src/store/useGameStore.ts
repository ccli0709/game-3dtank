import { create } from 'zustand';
import {
  DEFAULT_META_UPGRADES,
  loadPersistedData,
  saveCustomLevels,
  saveCustomTextures,
  saveCustomTiles,
  saveHighScore,
  saveMetaUpgrades,
  saveScrapBalance,
} from '../data/assetStore';
import { DEFAULT_LEVELS } from '../data/defaultLevels';
import { DEFAULT_TILES } from '../data/defaultTiles';
import type {
  ControlMode,
  CustomTextureAsset,
  GameHudState,
  LevelData,
  MetaUpgrades,
  TileDefinition,
} from '../types/game';

interface GameStoreState {
  initialized: boolean;
  hud: GameHudState;
  meta: MetaUpgrades;
  scrap: number;
  highScore: number;
  customTextures: CustomTextureAsset[];
  customTiles: TileDefinition[];
  customLevels: LevelData[];
  editingLevel: LevelData | null;
  showCodeLocators: boolean;

  initStore: () => Promise<void>;
  setHud: (partial: Partial<GameHudState>) => void;
  setControlMode: (mode: ControlMode) => void;
  toggleQuality: () => void;
  setShowCodeLocators: (show: boolean) => void;

  // Meta Upgrades
  upgradeMeta: (key: keyof MetaUpgrades, cost: number) => boolean;
  addScrap: (amount: number) => void;
  updateHighScore: (score: number) => void;

  // Custom Assets / Tiles / Levels
  addCustomTexture: (asset: CustomTextureAsset) => void;
  removeCustomTexture: (id: string) => void;
  upsertTile: (tile: TileDefinition) => void;
  deleteCustomTile: (id: string) => void;
  upsertLevel: (level: LevelData) => void;
  deleteCustomLevel: (id: string) => void;
  setEditingLevel: (level: LevelData | null) => void;

  // Helpers
  getAllTiles: () => TileDefinition[];
  getTileMap: () => Record<string, TileDefinition>;
  getAllLevels: () => LevelData[];
}

export const useGameStore = create<GameStoreState>((set, get) => ({
  initialized: false,
  hud: {
    phase: 'menu',
    levelId: DEFAULT_LEVELS[0].id,
    levelName: DEFAULT_LEVELS[0].name,
    coop: false,
    controlMode: 'modern',
    p1Lives: 3,
    p1Tier: 0,
    p1ShieldTimer: 0,
    p2Lives: 3,
    p2Tier: 0,
    p2ShieldTimer: 0,
    enemiesRemaining: 0,
    enemiesRemainingByType: { scout: 0, standard: 0, rapid: 0, heavy: 0 },
    enemiesAlive: 0,
    score: 0,
    sessionScrap: 0,
    freezeTimer: 0,
    fortifyTimer: 0,
    radarBuffTimer: 0,
    baseAlive: true,
    highQuality: true,
  },
  meta: { ...DEFAULT_META_UPGRADES },
  scrap: 100,
  highScore: 0,
  customTextures: [],
  customTiles: [],
  customLevels: [],
  editingLevel: null,
  showCodeLocators:
    typeof window !== 'undefined' &&
    window.localStorage.getItem('game-3dtank:showCodeLocators') === 'true',

  initStore: async () => {
    if (get().initialized) return;
    const data = await loadPersistedData();
    set({
      initialized: true,
      customTextures: data.textures,
      customTiles: data.customTiles,
      customLevels: data.customLevels,
      meta: data.meta,
      scrap: data.scrap,
      highScore: data.highScore,
    });
  },

  setHud: (partial) =>
    set((state) => ({
      hud: { ...state.hud, ...partial },
    })),

  setControlMode: (controlMode) =>
    set((state) => ({
      hud: { ...state.hud, controlMode },
    })),

  toggleQuality: () =>
    set((state) => ({
      hud: { ...state.hud, highQuality: !state.hud.highQuality },
    })),

  upgradeMeta: (key, cost) => {
    const { scrap, meta } = get();
    if (scrap < cost || meta[key] >= 5) return false;
    const nextMeta = { ...meta, [key]: meta[key] + 1 };
    const nextScrap = scrap - cost;
    set({ meta: nextMeta, scrap: nextScrap });
    void saveMetaUpgrades(nextMeta);
    void saveScrapBalance(nextScrap);
    return true;
  },

  addScrap: (amount) => {
    if (amount <= 0) return;
    const nextScrap = get().scrap + amount;
    set({ scrap: nextScrap });
    void saveScrapBalance(nextScrap);
  },

  updateHighScore: (score) => {
    if (score > get().highScore) {
      set({ highScore: score });
      void saveHighScore(score);
    }
  },

  addCustomTexture: (asset) => {
    const next = [...get().customTextures, asset];
    set({ customTextures: next });
    void saveCustomTextures(next);
  },

  removeCustomTexture: (id) => {
    const next = get().customTextures.filter((t) => t.id !== id);
    set({ customTextures: next });
    void saveCustomTextures(next);
  },

  upsertTile: (tile) => {
    const existing = get().customTiles;
    const idx = existing.findIndex((t) => t.id === tile.id);
    const next =
      idx >= 0
        ? existing.map((t, i) => (i === idx ? tile : t))
        : [...existing, tile];
    set({ customTiles: next });
    void saveCustomTiles(next);
  },

  deleteCustomTile: (id) => {
    const next = get().customTiles.filter((t) => t.id !== id);
    set({ customTiles: next });
    void saveCustomTiles(next);
  },

  upsertLevel: (level) => {
    const existing = get().customLevels;
    const idx = existing.findIndex((l) => l.id === level.id);
    const tagged = { ...level, isCustom: true };
    const next =
      idx >= 0
        ? existing.map((l, i) => (i === idx ? tagged : l))
        : [...existing, tagged];
    set({ customLevels: next });
    void saveCustomLevels(next);
  },

  deleteCustomLevel: (id) => {
    const next = get().customLevels.filter((l) => l.id !== id);
    set({ customLevels: next });
    void saveCustomLevels(next);
  },

  setEditingLevel: (editingLevel) => set({ editingLevel }),

  setShowCodeLocators: (showCodeLocators) => {
    set({ showCodeLocators });
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('game-3dtank:showCodeLocators', String(showCodeLocators));
    }
  },

  getAllTiles: () => {
    const { customTiles } = get();
    const map = new Map<string, TileDefinition>();
    for (const t of DEFAULT_TILES) map.set(t.id, t);
    for (const t of customTiles) map.set(t.id, t);
    return Array.from(map.values());
  },

  getTileMap: () => {
    const tiles = get().getAllTiles();
    return Object.fromEntries(tiles.map((t) => [t.id, t]));
  },

  getAllLevels: () => [...DEFAULT_LEVELS, ...get().customLevels],
}));
