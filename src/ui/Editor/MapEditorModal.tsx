import React, { useEffect, useState } from 'react';
import {
  Copy,
  Download,
  Image as ImageIcon,
  Layers,
  Map as MapIcon,
  Play,
  Plus,
  Save,
  Shuffle,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { DEFAULT_LEVELS } from '../../data/defaultLevels';
import {
  BUILT_IN_TEXTURE_ITEMS,
  getBuiltInTexturePreviewUrl,
  invalidateCustomTextureCache,
} from '../../render/ProceduralTextures';
import { useGameStore } from '../../store/useGameStore';
import type { BulletElement, LevelData, TileCategory, TileDefinition } from '../../types/game';
import { CodeLocatorBadge } from '../CodeLocatorBadge';

const DEFAULT_DAMAGEABLE_ELEMENTS: Record<BulletElement, boolean> = {
  none: true,
  fire: true,
  poison: true,
  ice: true,
};

const DAMAGE_ELEMENTS: readonly { key: BulletElement; label: string }[] = [
  { key: 'none', label: '物理砲彈' },
  { key: 'fire', label: '火焰元素' },
  { key: 'poison', label: '劇毒元素' },
  { key: 'ice', label: '寒冰元素' },
];

interface MapEditorModalProps {
  onClose: () => void;
  onPlaytest: (level: LevelData) => void;
  onPreviewUpdate: (level: LevelData) => void;
  onCaptureThumbnail: () => string;
}

type EditorTab = 'map' | 'tiles' | 'textures';

function cloneLevel(src: LevelData): LevelData {
  return {
    ...src,
    grid: src.grid.map((r) => [...r]),
    playerSpawns: src.playerSpawns.map((p) => [...p] as [number, number]),
    enemySpawns: src.enemySpawns.map((p) => [...p] as [number, number]),
    basePos: [...src.basePos] as [number, number],
    enemyQueue: src.enemyQueue.map((q) => ({ ...q })),
  };
}

export const MapEditorModal: React.FC<MapEditorModalProps> = ({
  onClose,
  onPlaytest,
  onPreviewUpdate,
  onCaptureThumbnail,
}) => {
  const {
    editingLevel,
    setEditingLevel,
    getAllLevels,
    getAllTiles,
    getTileMap,
    customTextures,
    addCustomTexture,
    removeCustomTexture,
    upsertTile,
    deleteCustomTile,
    upsertLevel,
    deleteCustomLevel,
    scrap,
    addScrap,
    showCodeLocators,
    setShowCodeLocators,
  } = useGameStore();

  const [tab, setTab] = useState<EditorTab>('map');
  const [draft, setDraft] = useState<LevelData>(() => {
    if (editingLevel) return cloneLevel(editingLevel);
    const base = cloneLevel(DEFAULT_LEVELS[0]);
    base.id = `custom-${Date.now()}`;
    base.name = '自訂戰場 #1';
    base.isCustom = true;
    return base;
  });

  const [brushTileId, setBrushTileId] = useState<string>('brick');
  const [mirrorX, setMirrorX] = useState<boolean>(false);
  const [isPainting, setIsPainting] = useState<boolean>(false);
  const [jsonIO, setJsonIO] = useState<string>('');
  const [showIO, setShowIO] = useState<boolean>(false);
  const [notice, setNotice] = useState<string>('');
  const [showRandomLayout, setShowRandomLayout] = useState<boolean>(false);
  const [randomMirrorX, setRandomMirrorX] = useState<boolean>(true);
  const [randomWeights, setRandomWeights] = useState<Record<string, number>>({
    empty: 50,
    brick: 25,
    steel: 8,
    bush: 10,
    water: 4,
    ice: 3,
  });

  // Tile Workshop state
  const allLevels = getAllLevels();
  const allTiles = getAllTiles();
  const tileMap = getTileMap();
  const [selectedTileId, setSelectedTileId] = useState<string>('brick');
  const [tileDraft, setTileDraft] = useState<TileDefinition>(() => ({
    ...tileMap['brick'],
    damageableByElements: {
      ...DEFAULT_DAMAGEABLE_ELEMENTS,
      ...tileMap['brick'].damageableByElements,
    },
    visual: { ...tileMap['brick'].visual },
  }));

  useEffect(() => {
    onPreviewUpdate(draft);
  }, [draft, onPreviewUpdate]);

  useEffect(() => {
    const t = tileMap[selectedTileId];
    if (t) {
      setTileDraft({
        ...t,
        damageableByElements: {
          ...DEFAULT_DAMAGEABLE_ELEMENTS,
          ...t.damageableByElements,
        },
        visual: { ...t.visual },
      });
    }
  }, [selectedTileId]);

  const flashNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(''), 2400);
  };

  const renderCodeBadge = (codeRef: string, positionClass = '-top-2.5 left-2') => (
    <CodeLocatorBadge
      codeRef={codeRef}
      positionClass={positionClass}
      onCopied={(ref) => flashNotice(`已複製：${ref}`)}
    />
  );

  const paintCell = (r: number, c: number, tileId: string) => {
    setDraft((prev) => {
      const nextGrid = prev.grid.map((row) => [...row]);
      nextGrid[r][c] = tileId;
      if (mirrorX) {
        const mc = prev.width - 1 - c;
        nextGrid[r][mc] = tileId;
      }
      const next = { ...prev, grid: nextGrid };
      if (tileId === 'base') {
        next.basePos = [r, c];
      }
      return next;
    });
  };

  const handleSaveAll = () => {
    setShowCodeLocators(showCodeLocators);
    upsertTile(tileDraft);
    if (tileDraft.visual.diffuseTextureId) {
      invalidateCustomTextureCache(tileDraft.visual.diffuseTextureId);
    }
    onPreviewUpdate(draft);
    setTimeout(() => {
      const thumb = onCaptureThumbnail();
      const saved: LevelData = { ...draft, thumbnail: thumb, isCustom: true };
      upsertLevel(saved);
      setEditingLevel(saved);
      flashNotice('已儲存所有設定（地圖、圖塊規則、顯示設定）並更新 3D 縮圖！');
    }, 60);
  };

  const handleExportJson = () => {
    const payload = {
      level: draft,
      customTiles: useGameStore.getState().customTiles,
    };
    setJsonIO(JSON.stringify(payload, null, 2));
    setShowIO(true);
  };

  const handleImportJson = () => {
    try {
      const parsed = JSON.parse(jsonIO);
      if (parsed.customTiles && Array.isArray(parsed.customTiles)) {
        for (const t of parsed.customTiles) upsertTile(t);
      }
      const lvl = parsed.level ?? parsed;
      if (lvl && Array.isArray(lvl.grid)) {
        setDraft({ ...lvl, id: lvl.id || `custom-${Date.now()}`, isCustom: true });
        setShowIO(false);
        flashNotice('成功匯入地圖與圖塊規則！');
      } else {
        flashNotice('JSON 格式不正確');
      }
    } catch {
      flashNotice('JSON 解析失敗');
    }
  };

  const handleTextureUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      const asset = {
        id: `tex-${Date.now()}`,
        name: file.name.replace(/\.[^/.]+$/, ''),
        dataUrl,
        createdAt: Date.now(),
      };
      addCustomTexture(asset);
      flashNotice(`已匯入貼圖：${asset.name}`);
    };
    reader.readAsDataURL(file);
  };

  const handleSaveTile = () => {
    upsertTile(tileDraft);
    if (tileDraft.visual.diffuseTextureId) {
      invalidateCustomTextureCache(tileDraft.visual.diffuseTextureId);
    }
    onPreviewUpdate(draft);
    flashNotice(`已更新圖塊「${tileDraft.name}」`);
  };

  const handleCloneNewTile = () => {
    const id = `tile_${Date.now().toString(36)}`;
    const cloned: TileDefinition = {
      ...tileDraft,
      id,
      name: `${tileDraft.name} (自訂)`,
      damageableByElements: {
        ...DEFAULT_DAMAGEABLE_ELEMENTS,
        ...tileDraft.damageableByElements,
      },
      visual: { ...tileDraft.visual },
    };
    upsertTile(cloned);
    setSelectedTileId(id);
    setBrushTileId(id);
    flashNotice(`已建立新圖塊「${cloned.name}」`);
  };

  const updateWaveCount = (type: 'scout' | 'standard' | 'rapid' | 'heavy', count: number) => {
    setDraft((prev) => {
      const existing = prev.enemyQueue.filter((q) => q.type !== type);
      if (count > 0) {
        existing.push({ type, count, isBonusCarrier: type === 'heavy' || type === 'scout' });
      }
      return { ...prev, enemyQueue: existing };
    });
  };

  const getWaveCount = (type: 'scout' | 'standard' | 'rapid' | 'heavy') =>
    draft.enemyQueue.find((q) => q.type === type)?.count ?? 0;

  const randomizableTiles = allTiles.filter((t) => t.id !== 'base' && !t.isBase);
  const totalRandomWeight = randomizableTiles.reduce(
    (sum, t) => sum + Math.max(0, randomWeights[t.id] ?? 0),
    0
  );

  const handleApplyRandomLayout = () => {
    const entries = randomizableTiles
      .map((t) => ({ id: t.id, weight: Math.max(0, randomWeights[t.id] ?? 0) }))
      .filter((e) => e.weight > 0);
    if (entries.length === 0) {
      flashNotice('請至少設定一種圖塊比例大於 0');
      return;
    }
    const total = entries.reduce((sum, e) => sum + e.weight, 0);
    const pickTile = () => {
      let roll = Math.random() * total;
      for (const e of entries) {
        roll -= e.weight;
        if (roll <= 0) return e.id;
      }
      return entries[entries.length - 1].id;
    };

    const isProtected = (r: number, c: number) => {
      if (draft.basePos[0] === r && draft.basePos[1] === c) return true;
      if (draft.playerSpawns.some((p) => p[0] === r && p[1] === c)) return true;
      if (draft.enemySpawns.some((s) => s[0] === r && s[1] === c)) return true;
      return false;
    };

    const nextGrid = draft.grid.map((row) => [...row]);
    const maxCol = randomMirrorX ? Math.ceil(draft.width / 2) : draft.width;
    for (let r = 0; r < draft.height; r++) {
      for (let c = 0; c < maxCol; c++) {
        const picked = pickTile();
        if (!isProtected(r, c)) {
          nextGrid[r][c] = picked;
        }
        if (randomMirrorX) {
          const mc = draft.width - 1 - c;
          if (!isProtected(r, mc)) {
            nextGrid[r][mc] = picked;
          }
        }
      }
    }

    setDraft((prev) => {
      const H = prev.height;
      const W = prev.width;
      const [br, bc] = prev.basePos;
      const dirs = [
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
      ] as const;

      const isPassable = (r: number, c: number) => {
        if (r === br && c === bc) return true;
        const def = tileMap[nextGrid[r]?.[c]] ?? tileMap['empty'];
        return !def.blocksMovement;
      };

      // 1. Check if at least one enemy spawn already has an unobstructed path to base
      const hasOpenPath = () => {
        const visited = Array.from({ length: H }, () => Array<boolean>(W).fill(false));
        const queue: [number, number][] = [];
        for (const [sr, sc] of prev.enemySpawns) {
          if (sr >= 0 && sr < H && sc >= 0 && sc < W) {
            visited[sr][sc] = true;
            queue.push([sr, sc]);
          }
        }
        while (queue.length > 0) {
          const [r, c] = queue.shift()!;
          if (r === br && c === bc) return true;
          for (const [dr, dc] of dirs) {
            const nr = r + dr;
            const nc = c + dc;
            if (nr < 0 || nr >= H || nc < 0 || nc >= W || visited[nr][nc]) continue;
            if (!isPassable(nr, nc)) continue;
            visited[nr][nc] = true;
            queue.push([nr, nc]);
          }
        }
        return false;
      };

      // 2. If blocked, carve a natural randomized path from a random enemy spawn to base
      if (!hasOpenPath() && prev.enemySpawns.length > 0) {
        const passableEntries = entries.filter((e) => {
          const def = tileMap[e.id];
          return def && !def.blocksMovement;
        });
        const passableTotal = passableEntries.reduce((sum, e) => sum + e.weight, 0);
        const pickPassableTile = () => {
          if (passableEntries.length === 0) return 'empty';
          let roll = Math.random() * passableTotal;
          for (const e of passableEntries) {
            roll -= e.weight;
            if (roll <= 0) return e.id;
          }
          return passableEntries[passableEntries.length - 1].id;
        };

        const spawn =
          prev.enemySpawns[Math.floor(Math.random() * prev.enemySpawns.length)];
        const [sr, sc] = spawn;
        const dist = Array.from({ length: H }, () => Array<number>(W).fill(Infinity));
        const parent: ([number, number] | null)[][] = Array.from({ length: H }, () =>
          Array<[number, number] | null>(W).fill(null)
        );
        const pq: { r: number; c: number; cost: number }[] = [{ r: sr, c: sc, cost: 0 }];
        dist[sr][sc] = 0;

        while (pq.length > 0) {
          pq.sort((a, b) => a.cost - b.cost);
          const cur = pq.shift()!;
          if (cur.cost > dist[cur.r][cur.c]) continue;
          if (cur.r === br && cur.c === bc) break;

          for (const [dr, dc] of dirs) {
            const nr = cur.r + dr;
            const nc = cur.c + dc;
            if (nr < 0 || nr >= H || nc < 0 || nc >= W) continue;
            const def = tileMap[nextGrid[nr][nc]] ?? tileMap['empty'];
            let stepCost = 1 + Math.random();
            if (!(nr === br && nc === bc) && def.blocksMovement) {
              stepCost =
                def.hp > 0 && def.piercableByTier === 0
                  ? 6 + Math.random() * 2
                  : 30 + Math.random() * 5;
            }
            const nextCost = cur.cost + stepCost;
            if (nextCost < dist[nr][nc]) {
              dist[nr][nc] = nextCost;
              parent[nr][nc] = [cur.r, cur.c];
              pq.push({ r: nr, c: nc, cost: nextCost });
            }
          }
        }

        let trace: [number, number] | null = [br, bc];
        while (trace !== null) {
          const [tr, tc]: [number, number] = trace;
          if (!isProtected(tr, tc) && !isPassable(tr, tc)) {
            nextGrid[tr][tc] = pickPassableTile();
          }
          trace = parent[tr][tc];
        }
      }

      return { ...prev, grid: nextGrid };
    });
    setShowRandomLayout(false);
    flashNotice('已生成隨機戰場佈局（已確保敵軍可通行至基地）！');
  };

  const getTilePreviewUrl = (tile: TileDefinition): string | undefined => {
    if (tile.visual.diffuseTextureId) {
      const custom = customTextures.find((tex) => tex.id === tile.visual.diffuseTextureId);
      if (custom) return custom.dataUrl;
    }
    return getBuiltInTexturePreviewUrl(tile.id);
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onMouseUp={() => setIsPainting(false)}
    >
      <div className="flex h-[90vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-stone-700 bg-stone-900 shadow-2xl">
        {/* Header */}
        <div className="relative z-20 flex items-center justify-between border-b border-stone-800 px-5 py-3">
          <div className="flex items-center gap-4">
            <h2 className="text-lg font-bold text-amber-400">戰場工坊 — 自訂地圖 / 圖塊 / 素材</h2>
            <div className={`relative flex rounded-lg bg-stone-950 p-1 ${showCodeLocators ? 'ring-1 ring-sky-500/40' : ''}`}>
              {renderCodeBadge('src/ui/Editor/MapEditorModal.tsx > Header Tabs (setTab)', '-bottom-3 left-0')}
              <button
                onClick={() => setTab('map')}
                className={`flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-bold transition ${
                  tab === 'map' ? 'bg-amber-500 text-stone-950' : 'text-stone-400 hover:text-white'
                }`}
              >
                <MapIcon className="h-3.5 w-3.5" />
                地圖繪製
              </button>
              <button
                onClick={() => setTab('tiles')}
                className={`flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-bold transition ${
                  tab === 'tiles' ? 'bg-amber-500 text-stone-950' : 'text-stone-400 hover:text-white'
                }`}
              >
                <Layers className="h-3.5 w-3.5" />
                圖塊與規則
              </button>
              <button
                onClick={() => setTab('textures')}
                className={`flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-bold transition ${
                  tab === 'textures' ? 'bg-amber-500 text-stone-950' : 'text-stone-400 hover:text-white'
                }`}
              >
                <ImageIcon className="h-3.5 w-3.5" />
                自訂貼圖庫
              </button>
            </div>
          </div>

          <div className="relative flex items-center gap-2">
            {renderCodeBadge('src/ui/Editor/MapEditorModal.tsx > Header Actions (handleExportJson, handleSaveAll, onPlaytest)', '-bottom-3 right-0')}
            {notice && (
              <span className="rounded bg-emerald-500/20 px-2.5 py-1 text-xs font-medium text-emerald-300">
                {notice}
              </span>
            )}
            <label
              className={`flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                showCodeLocators
                  ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                  : 'border-stone-700 bg-stone-950 text-stone-300 hover:border-stone-500'
              }`}
              title="顯示各介面模組對應的程式碼位置，點擊標籤可複製"
            >
              <input
                type="checkbox"
                checked={showCodeLocators}
                onChange={(e) => setShowCodeLocators(e.target.checked)}
                className="accent-sky-400"
              />
              顯示程式碼位置
            </label>
            <button
              onClick={() => {
                addScrap(10000);
                flashNotice(`已增加 10,000 廢料（目前：${scrap + 10000}）`);
              }}
              className="rounded-lg border border-orange-500/40 bg-orange-950/70 px-3 py-1.5 text-xs font-bold text-orange-300 hover:bg-orange-900/80"
              title="測試用：立即獲得 10,000 廢料"
            >
              +10000 廢料 (測試)
            </button>
            <button
              onClick={handleExportJson}
              className="flex items-center gap-1 rounded-lg bg-stone-800 px-3 py-1.5 text-xs font-medium text-stone-200 hover:bg-stone-700"
            >
              <Download className="h-3.5 w-3.5" />
              匯入/匯出
            </button>
            <button
              onClick={handleSaveAll}
              className="flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-500"
              title="儲存目前地圖、敵軍波次、圖塊規則與所有工坊設定"
            >
              <Save className="h-3.5 w-3.5" />
              儲存全部設定
            </button>
            <button
              onClick={() => {
                setEditingLevel(draft);
                onPlaytest(draft);
              }}
              className="flex items-center gap-1 rounded-lg bg-amber-500 px-3.5 py-1.5 text-xs font-bold text-stone-950 hover:bg-amber-400"
            >
              <Play className="h-3.5 w-3.5" />
              即時試玩
            </button>
            <button
              onClick={onClose}
              className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-800 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-auto p-5">
          {tab === 'map' && (
            <div className="grid gap-6 lg:grid-cols-[260px_1fr_260px]">
              {/* Left Palette */}
              <div className="space-y-4">
                <div className={`relative space-y-2 ${showCodeLocators ? 'rounded-lg ring-1 ring-sky-500/40' : ''}`}>
                  {renderCodeBadge('src/ui/Editor/MapEditorModal.tsx > 關卡名稱 (draft.name)', '-top-3 left-0')}
                  <div>
                    <label className="text-xs font-bold text-stone-400">載入既有關卡</label>
                    <select
                      value={allLevels.some((l) => l.id === draft.id) ? draft.id : ''}
                      onChange={(e) => {
                        const picked = allLevels.find((l) => l.id === e.target.value);
                        if (!picked) return;
                        const cloned = cloneLevel(picked);
                        if (!picked.isCustom) {
                          cloned.id = `custom-${Date.now()}`;
                          cloned.name = `${picked.name} (自訂)`;
                          cloned.isCustom = true;
                        }
                        setDraft(cloned);
                        setEditingLevel(cloned);
                        flashNotice(`已載入關卡「${picked.name}」`);
                      }}
                      className="mt-1 w-full rounded-lg border border-stone-700 bg-stone-950 px-2.5 py-1.5 text-xs text-stone-200"
                    >
                      <option value="">-- 選擇既有關卡 --</option>
                      {allLevels.map((lvl) => (
                        <option key={lvl.id} value={lvl.id}>
                          {lvl.isCustom ? `[自訂] ${lvl.name}` : `[內建] ${lvl.name}`}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-bold text-stone-400">關卡名稱</label>
                    <div className="mt-1 flex items-center gap-1.5">
                      <input
                        value={draft.name}
                        onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                        className="w-full min-w-0 rounded-lg border border-stone-700 bg-stone-950 px-3 py-1.5 text-sm text-white"
                      />
                      <button
                        type="button"
                        disabled={!allLevels.some((l) => l.id === draft.id && l.isCustom)}
                        onClick={() => {
                          const deletedName = draft.name;
                          deleteCustomLevel(draft.id);
                          const reset = cloneLevel(DEFAULT_LEVELS[0]);
                          reset.id = `custom-${Date.now()}`;
                          reset.name = '自訂戰場 #1';
                          reset.isCustom = true;
                          setDraft(reset);
                          setEditingLevel(null);
                          flashNotice(`已刪除自訂地圖「${deletedName}」`);
                        }}
                        title={
                          allLevels.some((l) => l.id === draft.id && l.isCustom)
                            ? '刪除此自訂地圖'
                            : '僅可刪除已儲存的自訂地圖'
                        }
                        className="flex shrink-0 items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-950/70 px-2.5 py-1.5 text-xs font-bold text-rose-200 transition hover:bg-rose-900 disabled:cursor-not-allowed disabled:border-stone-800 disabled:bg-stone-900 disabled:text-stone-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        刪除
                      </button>
                    </div>
                  </div>
                </div>

                <div className={`relative ${showCodeLocators ? 'rounded-lg ring-1 ring-sky-500/40' : ''}`}>
                  {renderCodeBadge('src/ui/Editor/MapEditorModal.tsx > 圖塊畫筆 (brushTileId, mirrorX)', '-top-3 left-0')}
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-stone-400">圖塊畫筆 (右鍵擦除)</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setRandomMirrorX(mirrorX);
                          setShowRandomLayout(true);
                        }}
                        className="flex items-center gap-1 rounded border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[11px] font-bold text-amber-300 hover:bg-amber-500/25 transition"
                        title="依自訂比例隨機生成地圖佈局"
                      >
                        <Shuffle className="h-3 w-3" />
                        隨機佈局
                      </button>
                      <label className="flex items-center gap-1 text-xs text-stone-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={mirrorX}
                          onChange={(e) => setMirrorX(e.target.checked)}
                          className="accent-amber-500"
                        />
                        對稱
                      </label>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {allTiles.map((t) => {
                      const previewUrl = getTilePreviewUrl(t);
                      return (
                        <button
                          key={t.id}
                          onClick={() => setBrushTileId(t.id)}
                          className={`flex items-center gap-2 rounded-lg border px-2 py-1.5 text-left text-xs transition ${
                            brushTileId === t.id
                              ? 'border-amber-400 bg-amber-500/15 text-white'
                              : 'border-stone-800 bg-stone-950 text-stone-300 hover:border-stone-600'
                          }`}
                        >
                          {previewUrl ? (
                            <img
                              src={previewUrl}
                              alt={t.name}
                              className="h-6 w-6 shrink-0 rounded border border-white/20 object-cover"
                            />
                          ) : (
                            <span
                              className="h-6 w-6 shrink-0 rounded border border-white/20"
                              style={{ backgroundColor: t.visual.colorTint }}
                            />
                          )}
                          <span className="truncate">{t.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Center 13x13 Grid */}
              <div
                className={`relative flex flex-col items-center justify-center ${
                  showCodeLocators ? 'rounded-xl ring-1 ring-sky-500/40' : ''
                }`}
              >
                {renderCodeBadge('src/ui/Editor/MapEditorModal.tsx > 地圖繪製網格 (paintCell, draft.grid)')}
                <div
                  className="grid gap-0.5 rounded-xl border border-stone-700 bg-stone-950 p-2 shadow-inner"
                  style={{
                    gridTemplateColumns: `repeat(${draft.width}, minmax(0, 1fr))`,
                  }}
                >
                  {draft.grid.map((row, r) =>
                    row.map((cellId, c) => {
                      const def = tileMap[cellId] ?? tileMap['empty'];
                      const previewUrl = getTilePreviewUrl(def);
                      const isP1 = draft.playerSpawns[0]?.[0] === r && draft.playerSpawns[0]?.[1] === c;
                      const isP2 = draft.playerSpawns[1]?.[0] === r && draft.playerSpawns[1]?.[1] === c;
                      const isEnemy = draft.enemySpawns.some((s) => s[0] === r && s[1] === c);
                      return (
                        <div
                          key={`${r}-${c}`}
                          onMouseDown={(e) => {
                            e.preventDefault();
                            setIsPainting(true);
                            paintCell(r, c, e.button === 2 ? 'empty' : brushTileId);
                          }}
                          onMouseEnter={(e) => {
                            if (isPainting) {
                              paintCell(r, c, e.buttons === 2 ? 'empty' : brushTileId);
                            }
                          }}
                          onContextMenu={(e) => e.preventDefault()}
                          className="relative flex h-8 w-8 cursor-crosshair items-center justify-center rounded-[3px] border border-black/25 bg-cover bg-center text-[9px] font-bold transition-transform hover:scale-105"
                          style={{
                            backgroundColor: def.visual.colorTint,
                            backgroundImage: previewUrl ? `url(${previewUrl})` : undefined,
                          }}
                          title={`(${r},${c}) ${def.name}`}
                        >
                          {def.isBase && <span className="text-stone-950">HQ</span>}
                          {isP1 && <span className="rounded bg-yellow-400 px-1 text-stone-950">P1</span>}
                          {isP2 && <span className="rounded bg-cyan-400 px-1 text-stone-950">P2</span>}
                          {isEnemy && <span className="rounded bg-rose-600 px-1 text-white">敵</span>}
                        </div>
                      );
                    })
                  )}
                </div>
                <p className="mt-2 text-xs text-stone-400">
                  左鍵拖曳繪製、右鍵擦除；系統會同步更新背景 3D 戰場預覽
                </p>
              </div>

              {/* Right Wave Settings */}
              <div
                className={`relative space-y-3 rounded-xl border bg-stone-950/70 p-4 ${
                  showCodeLocators ? 'border-sky-500/50 ring-1 ring-sky-500/30' : 'border-stone-800'
                }`}
              >
                {renderCodeBadge('src/ui/Editor/MapEditorModal.tsx > 敵軍波次配置 (updateWaveCount, draft.enemyQueue, draft.rewardScrap)')}
                <h3 className="text-sm font-bold text-white">敵軍波次配置</h3>
                {(
                  [
                    ['scout', '輕型偵察車 (快)'],
                    ['standard', '標準突擊車'],
                    ['rapid', '速射型坦克 (2HP)'],
                    ['heavy', '重裝甲戰車 (4HP)'],
                  ] as const
                ).map(([type, label]) => {
                  const count = getWaveCount(type);
                  return (
                    <div key={type} className="space-y-1 text-xs">
                      <div className="text-stone-300">{label}</div>
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          min={0}
                          max={20}
                          value={count}
                          onChange={(e) => updateWaveCount(type, Math.max(0, Number(e.target.value)))}
                          className="w-16 shrink-0 rounded border border-stone-700 bg-stone-900 px-2 py-1 text-right text-white"
                        />
                        <input
                          type="range"
                          min={0}
                          max={20}
                          step={1}
                          value={Math.min(20, Math.max(0, count))}
                          onChange={(e) => updateWaveCount(type, Math.max(0, Number(e.target.value)))}
                          className="h-1.5 w-full cursor-pointer accent-amber-500"
                        />
                      </div>
                    </div>
                  );
                })}

                <div className="border-t border-stone-800 pt-3">
                  <div className="space-y-1 text-xs">
                    <div className="text-stone-300">過關獎勵廢料</div>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min={0}
                        step={10}
                        value={draft.rewardScrap}
                        onChange={(e) =>
                          setDraft({ ...draft, rewardScrap: Math.max(0, Number(e.target.value)) })
                        }
                        className="w-20 shrink-0 rounded border border-stone-700 bg-stone-900 px-2 py-1 text-right text-orange-300"
                      />
                      <input
                        type="range"
                        min={0}
                        max={1000}
                        step={10}
                        value={Math.min(1000, Math.max(0, draft.rewardScrap))}
                        onChange={(e) =>
                          setDraft({ ...draft, rewardScrap: Math.max(0, Number(e.target.value)) })
                        }
                        className="h-1.5 w-full cursor-pointer accent-orange-400"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {tab === 'tiles' && (
            <div className="grid gap-6 md:grid-cols-[240px_1fr]">
              <div className={`relative space-y-1.5 ${showCodeLocators ? 'rounded-xl ring-1 ring-sky-500/40' : ''}`}>
                {renderCodeBadge('src/ui/Editor/MapEditorModal.tsx > 圖塊列表 (allTiles, selectedTileId)', '-top-3 left-0')}
                <div className="mb-2 text-xs font-bold text-stone-400">選擇要編輯的圖塊</div>
                {allTiles.map((t) => (
                  <button
                    key={t.id}
                    onClick={() => setSelectedTileId(t.id)}
                    className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-xs ${
                      selectedTileId === t.id
                        ? 'border-amber-400 bg-amber-500/15 text-white'
                        : 'border-stone-800 bg-stone-950 text-stone-300'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <span
                        className="h-3.5 w-3.5 rounded-sm"
                        style={{ backgroundColor: t.visual.colorTint }}
                      />
                      {t.name}
                    </span>
                    <span className="text-[10px] text-stone-500">{t.category}</span>
                  </button>
                ))}
              </div>

              <div
                className={`relative space-y-4 rounded-xl border bg-stone-950/70 p-5 ${
                  showCodeLocators ? 'border-sky-500/50 ring-1 ring-sky-500/30' : 'border-stone-800'
                }`}
              >
                {renderCodeBadge('src/ui/Editor/MapEditorModal.tsx > 圖塊操作與屬性 (handleCloneNewTile, deleteCustomTile, handleSaveTile, tileDraft)')}
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-white">圖塊屬性與物理規則 ({tileDraft.id})</h3>
                  <div className="flex gap-2">
                    <button
                      onClick={handleCloneNewTile}
                      className="flex items-center gap-1 rounded-lg bg-stone-800 px-3 py-1.5 text-xs font-medium text-stone-200 hover:bg-stone-700"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      複製為新圖塊
                    </button>
                    {tileDraft.id.startsWith('tile_') && (
                      <button
                        onClick={() => {
                          deleteCustomTile(tileDraft.id);
                          setSelectedTileId('brick');
                        }}
                        className="flex items-center gap-1 rounded-lg bg-rose-900/70 px-3 py-1.5 text-xs text-rose-100 hover:bg-rose-800"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        刪除
                      </button>
                    )}
                    <button
                      onClick={handleSaveTile}
                      className="flex items-center gap-1 rounded-lg bg-amber-500 px-3.5 py-1.5 text-xs font-bold text-stone-950 hover:bg-amber-400"
                    >
                      <Save className="h-3.5 w-3.5" />
                      套用圖塊設定
                    </button>
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <div>
                    <label className="text-xs text-stone-400">名稱</label>
                    <input
                      value={tileDraft.name}
                      onChange={(e) => setTileDraft({ ...tileDraft, name: e.target.value })}
                      className="mt-1 w-full rounded border border-stone-700 bg-stone-900 px-2.5 py-1.5 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-stone-400">類型</label>
                    <select
                      value={tileDraft.category}
                      onChange={(e) =>
                        setTileDraft({ ...tileDraft, category: e.target.value as TileCategory })
                      }
                      className="mt-1 w-full rounded border border-stone-700 bg-stone-900 px-2.5 py-1.5 text-xs text-white"
                    >
                      <option value="wall">牆體 (wall)</option>
                      <option value="ground">地面 (ground)</option>
                      <option value="cover">遮蔽物 (cover)</option>
                      <option value="hazard">地形障礙 (hazard)</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-xs text-stone-400">耐久度 HP (-1 無敵)</label>
                    <div className="mt-1 flex items-center gap-2">
                      <input
                        type="number"
                        value={tileDraft.hp}
                        onChange={(e) => setTileDraft({ ...tileDraft, hp: Number(e.target.value) })}
                        className="w-20 shrink-0 rounded border border-stone-700 bg-stone-900 px-2.5 py-1.5 text-xs text-white"
                      />
                      <input
                        type="range"
                        min={-1}
                        max={20}
                        step={1}
                        value={Math.min(20, Math.max(-1, tileDraft.hp))}
                        onChange={(e) => setTileDraft({ ...tileDraft, hp: Number(e.target.value) })}
                        className="h-1.5 w-full cursor-pointer accent-amber-500"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="text-xs text-stone-400">需幾星砲彈才能破壞 (0~3, 99無敵)</label>
                    <div className="mt-1 flex items-center gap-2">
                      <input
                        type="number"
                        value={tileDraft.piercableByTier}
                        onChange={(e) =>
                          setTileDraft({ ...tileDraft, piercableByTier: Number(e.target.value) })
                        }
                        className="w-20 shrink-0 rounded border border-stone-700 bg-stone-900 px-2.5 py-1.5 text-xs text-white"
                      />
                      <input
                        type="range"
                        min={0}
                        max={3}
                        step={1}
                        value={Math.min(3, Math.max(0, tileDraft.piercableByTier))}
                        onChange={(e) =>
                          setTileDraft({ ...tileDraft, piercableByTier: Number(e.target.value) })
                        }
                        className="h-1.5 w-full cursor-pointer accent-amber-500"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="text-xs text-stone-400">移動速度倍率</label>
                    <div className="mt-1 flex items-center gap-2">
                      <input
                        type="number"
                        step={0.1}
                        value={tileDraft.speedMultiplier}
                        onChange={(e) =>
                          setTileDraft({ ...tileDraft, speedMultiplier: Number(e.target.value) })
                        }
                        className="w-20 shrink-0 rounded border border-stone-700 bg-stone-900 px-2.5 py-1.5 text-xs text-white"
                      />
                      <input
                        type="range"
                        min={0.1}
                        max={2.5}
                        step={0.05}
                        value={Math.min(2.5, Math.max(0.1, tileDraft.speedMultiplier))}
                        onChange={(e) =>
                          setTileDraft({ ...tileDraft, speedMultiplier: Number(e.target.value) })
                        }
                        className="h-1.5 w-full cursor-pointer accent-amber-500"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="text-xs text-stone-400">地面摩擦力 (0.08 冰面 ~ 1.0)</label>
                    <div className="mt-1 flex items-center gap-2">
                      <input
                        type="number"
                        step={0.05}
                        min={0.02}
                        max={1}
                        value={tileDraft.friction}
                        onChange={(e) =>
                          setTileDraft({ ...tileDraft, friction: Number(e.target.value) })
                        }
                        className="w-20 shrink-0 rounded border border-stone-700 bg-stone-900 px-2.5 py-1.5 text-xs text-white"
                      />
                      <input
                        type="range"
                        min={0.02}
                        max={1}
                        step={0.02}
                        value={Math.min(1, Math.max(0.02, tileDraft.friction))}
                        onChange={(e) =>
                          setTileDraft({ ...tileDraft, friction: Number(e.target.value) })
                        }
                        className="h-1.5 w-full cursor-pointer accent-amber-500"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="text-xs text-stone-400">3D 高度 (公尺)</label>
                    <div className="mt-1 flex items-center gap-2">
                      <input
                        type="number"
                        step={0.1}
                        value={tileDraft.visual.height}
                        onChange={(e) =>
                          setTileDraft({
                            ...tileDraft,
                            visual: { ...tileDraft.visual, height: Number(e.target.value) },
                          })
                        }
                        className="w-20 shrink-0 rounded border border-stone-700 bg-stone-900 px-2.5 py-1.5 text-xs text-white"
                      />
                      <input
                        type="range"
                        min={0}
                        max={3}
                        step={0.05}
                        value={Math.min(3, Math.max(0, tileDraft.visual.height))}
                        onChange={(e) =>
                          setTileDraft({
                            ...tileDraft,
                            visual: { ...tileDraft.visual, height: Number(e.target.value) },
                          })
                        }
                        className="h-1.5 w-full cursor-pointer accent-amber-500"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="text-xs text-stone-400">基礎色調</label>
                    <input
                      type="color"
                      value={tileDraft.visual.colorTint}
                      onChange={(e) =>
                        setTileDraft({
                          ...tileDraft,
                          visual: { ...tileDraft.visual, colorTint: e.target.value },
                        })
                      }
                      className="mt-1 h-8 w-full cursor-pointer rounded border border-stone-700 bg-stone-900"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-stone-400">自訂貼圖</label>
                    <select
                      value={tileDraft.visual.diffuseTextureId ?? ''}
                      onChange={(e) =>
                        setTileDraft({
                          ...tileDraft,
                          visual: {
                            ...tileDraft.visual,
                            diffuseTextureId: e.target.value || undefined,
                          },
                        })
                      }
                      className="mt-1 w-full rounded border border-stone-700 bg-stone-900 px-2.5 py-1.5 text-xs text-white"
                    >
                      <option value="">使用內建程序化材質</option>
                      {customTextures.map((tex) => (
                        <option key={tex.id} value={tex.id}>
                          {tex.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div
                  className={`relative flex flex-col gap-3 pt-2 text-xs text-stone-300 ${
                    showCodeLocators ? 'rounded-lg ring-1 ring-sky-500/40' : ''
                  }`}
                >
                  {renderCodeBadge('src/ui/Editor/MapEditorModal.tsx > 圖塊物理與元素開關 (blocksMovement, blocksBullets, stealthCover, damageableByElements)', '-top-3 left-0')}
                  <div className="flex flex-wrap gap-5">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={tileDraft.blocksMovement}
                        onChange={(e) =>
                          setTileDraft({ ...tileDraft, blocksMovement: e.target.checked })
                        }
                        className="accent-amber-500"
                      />
                      阻擋坦克通行
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={tileDraft.blocksBullets}
                        onChange={(e) =>
                          setTileDraft({ ...tileDraft, blocksBullets: e.target.checked })
                        }
                        className="accent-amber-500"
                      />
                      阻擋砲彈
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={tileDraft.stealthCover}
                        onChange={(e) =>
                          setTileDraft({ ...tileDraft, stealthCover: e.target.checked })
                        }
                        className="accent-amber-500"
                      />
                      半透明草叢遮蔽
                    </label>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 border-t border-stone-800/80 pt-2.5">
                    <span className="text-stone-400">可造成傷害元素：</span>
                    {DAMAGE_ELEMENTS.map(({ key, label }) => {
                      const checked = tileDraft.damageableByElements?.[key] ?? true;
                      return (
                        <label key={key} className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) =>
                              setTileDraft({
                                ...tileDraft,
                                damageableByElements: {
                                  ...DEFAULT_DAMAGEABLE_ELEMENTS,
                                  ...tileDraft.damageableByElements,
                                  [key]: e.target.checked,
                                },
                              })
                            }
                            className="accent-amber-500"
                          />
                          {label}
                        </label>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}

          {tab === 'textures' && (
            <div className="space-y-4">
              <div
                className={`relative flex items-center justify-between ${
                  showCodeLocators ? 'rounded-lg ring-1 ring-sky-500/40' : ''
                }`}
              >
                {renderCodeBadge('src/ui/Editor/MapEditorModal.tsx > 貼圖上傳 (handleTextureUpload, addCustomTexture)', '-top-3 left-0')}
                <p className="text-xs text-stone-400">
                  上傳任意 PNG / WebP / JPG 圖片，儲存於瀏覽器 IndexedDB，並可在「圖塊與規則」中即時套用至 3D 磚牆、地面或草叢。
                </p>
                <label className="flex cursor-pointer items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-xs font-bold text-stone-950 hover:bg-amber-400">
                  <Plus className="h-4 w-4" />
                  上傳新貼圖
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleTextureUpload}
                    className="hidden"
                  />
                </label>
              </div>

              <div className={`relative space-y-5 ${showCodeLocators ? 'rounded-xl ring-1 ring-sky-500/40' : ''}`}>
                {renderCodeBadge('src/ui/Editor/MapEditorModal.tsx > 自訂貼圖庫列表 (customTextures, removeCustomTexture)')}
                <div>
                  <div className="mb-2 text-xs font-bold text-stone-400">
                    自訂上傳貼圖 ({customTextures.length})
                  </div>
                  {customTextures.length === 0 ? (
                    <div className="flex h-36 flex-col items-center justify-center rounded-xl border border-dashed border-stone-700 text-stone-500">
                      <Upload className="mb-2 h-7 w-7" />
                      <span className="text-sm">尚未上傳自訂貼圖</span>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 md:grid-cols-6">
                      {customTextures.map((tex) => (
                        <div
                          key={tex.id}
                          className="group relative overflow-hidden rounded-xl border border-stone-700 bg-stone-950 p-2"
                        >
                          <img
                            src={tex.dataUrl}
                            alt={tex.name}
                            className="aspect-square w-full rounded-lg object-cover"
                          />
                          <div className="mt-1.5 truncate text-xs font-medium text-stone-200">
                            {tex.name}
                          </div>
                          <button
                            onClick={() => removeCustomTexture(tex.id)}
                            className="absolute right-3 top-3 hidden rounded bg-rose-600 p-1 text-white group-hover:block"
                            title="刪除貼圖"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <div className="mb-2 text-xs font-bold text-stone-400">
                    內建圖塊貼圖 ({BUILT_IN_TEXTURE_ITEMS.length})
                  </div>
                  <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 md:grid-cols-6">
                    {BUILT_IN_TEXTURE_ITEMS.map((item) => {
                      const previewUrl = getBuiltInTexturePreviewUrl(item.id);
                      return (
                        <div
                          key={item.id}
                          className="overflow-hidden rounded-xl border border-stone-800 bg-stone-950/80 p-2"
                        >
                          {previewUrl ? (
                            <img
                              src={previewUrl}
                              alt={item.name}
                              className="aspect-square w-full rounded-lg object-cover"
                            />
                          ) : (
                            <div className="aspect-square w-full rounded-lg bg-stone-900" />
                          )}
                          <div className="mt-1.5 flex items-center justify-between gap-1">
                            <span className="truncate text-xs font-medium text-stone-200">
                              {item.name}
                            </span>
                            <span className="shrink-0 rounded bg-stone-800 px-1.5 py-0.5 text-[10px] text-stone-400">
                              內建
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Random Layout Modal */}
      {showRandomLayout && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <div className="relative w-full max-w-lg rounded-2xl border border-stone-700 bg-stone-900 p-5 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-stone-800">
              <div>
                <h3 className="font-bold text-amber-400">隨機戰場佈局 — 各類圖塊分佈比例</h3>
                <p className="mt-0.5 text-[11px] text-stone-400">
                  會自動保留基地 (HQ) 與玩家 / 敵軍出生點，其餘格子依比例權重隨機生成。
                </p>
              </div>
              <button
                onClick={() => setShowRandomLayout(false)}
                className="text-stone-400 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 max-h-[55vh] space-y-2.5 overflow-y-auto pr-1">
              {randomizableTiles.map((t) => {
                const weight = Math.max(0, randomWeights[t.id] ?? 0);
                const pct =
                  totalRandomWeight > 0 ? Math.round((weight / totalRandomWeight) * 100) : 0;
                const previewUrl = getTilePreviewUrl(t);
                return (
                  <div
                    key={t.id}
                    className="flex items-center gap-3 rounded-lg border border-stone-800 bg-stone-950/70 px-3 py-2 text-xs"
                  >
                    {previewUrl ? (
                      <img
                        src={previewUrl}
                        alt={t.name}
                        className="h-6 w-6 shrink-0 rounded border border-white/20 object-cover"
                      />
                    ) : (
                      <span
                        className="h-6 w-6 shrink-0 rounded border border-white/20"
                        style={{ backgroundColor: t.visual.colorTint }}
                      />
                    )}
                    <div className="w-24 shrink-0 truncate font-medium text-stone-200">
                      {t.name}
                    </div>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={weight}
                      onChange={(e) =>
                        setRandomWeights((prev) => ({
                          ...prev,
                          [t.id]: Math.max(0, Number(e.target.value)),
                        }))
                      }
                      className="w-16 shrink-0 rounded border border-stone-700 bg-stone-900 px-2 py-1 text-right text-white"
                    />
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={1}
                      value={Math.min(100, weight)}
                      onChange={(e) =>
                        setRandomWeights((prev) => ({
                          ...prev,
                          [t.id]: Math.max(0, Number(e.target.value)),
                        }))
                      }
                      className="h-1.5 w-full cursor-pointer accent-amber-500"
                    />
                    <span className="w-10 shrink-0 text-right font-mono text-[11px] text-stone-400">
                      {pct}%
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-stone-800 pt-3">
              <label className="flex cursor-pointer items-center gap-1.5 text-xs text-stone-300">
                <input
                  type="checkbox"
                  checked={randomMirrorX}
                  onChange={(e) => setRandomMirrorX(e.target.checked)}
                  className="accent-amber-500"
                />
                左右對稱生成
              </label>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setRandomWeights({
                      empty: 50,
                      brick: 25,
                      steel: 8,
                      bush: 10,
                      water: 4,
                      ice: 3,
                    })
                  }
                  className="rounded-lg bg-stone-800 px-3 py-1.5 text-xs text-stone-300 hover:bg-stone-700"
                >
                  預設比例
                </button>
                <button
                  type="button"
                  onClick={handleApplyRandomLayout}
                  className="flex items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-1.5 text-xs font-bold text-stone-950 hover:bg-amber-400"
                >
                  <Shuffle className="h-3.5 w-3.5" />
                  生成隨機佈局
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* JSON Import/Export Modal */}
      {showIO && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <div className="relative w-full max-w-xl rounded-2xl border border-stone-700 bg-stone-900 p-5">
            {renderCodeBadge('src/ui/Editor/MapEditorModal.tsx > JSON 匯入/匯出彈窗 (handleExportJson, handleImportJson)')}
            <div className="flex items-center justify-between pb-3">
              <h3 className="font-bold text-white">地圖與自訂圖塊 JSON 匯入/匯出</h3>
              <button onClick={() => setShowIO(false)} className="text-stone-400 hover:text-white">
                <X className="h-5 w-5" />
              </button>
            </div>
            <textarea
              value={jsonIO}
              onChange={(e) => setJsonIO(e.target.value)}
              rows={12}
              placeholder="貼上分享的地圖 JSON..."
              className="w-full rounded-lg border border-stone-700 bg-stone-950 p-3 font-mono text-xs text-stone-200"
            />
            <div className="mt-3 flex justify-end gap-2">
              <button
                onClick={() => navigator.clipboard.writeText(jsonIO)}
                className="rounded-lg bg-stone-800 px-3 py-1.5 text-xs text-stone-200 hover:bg-stone-700"
              >
                複製到剪貼簿
              </button>
              <button
                onClick={handleImportJson}
                className="rounded-lg bg-amber-500 px-4 py-1.5 text-xs font-bold text-stone-950 hover:bg-amber-400"
              >
                匯入並套用
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
