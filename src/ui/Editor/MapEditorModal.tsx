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
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { DEFAULT_LEVELS } from '../../data/defaultLevels';
import { invalidateCustomTextureCache } from '../../render/ProceduralTextures';
import { useGameStore } from '../../store/useGameStore';
import type { LevelData, TileCategory, TileDefinition } from '../../types/game';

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
    getAllTiles,
    getTileMap,
    customTextures,
    addCustomTexture,
    removeCustomTexture,
    upsertTile,
    deleteCustomTile,
    upsertLevel,
    scrap,
    addScrap,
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

  // Tile Workshop state
  const allTiles = getAllTiles();
  const tileMap = getTileMap();
  const [selectedTileId, setSelectedTileId] = useState<string>('brick');
  const [tileDraft, setTileDraft] = useState<TileDefinition>(() => ({
    ...tileMap['brick'],
    visual: { ...tileMap['brick'].visual },
  }));

  useEffect(() => {
    onPreviewUpdate(draft);
  }, [draft, onPreviewUpdate]);

  useEffect(() => {
    const t = tileMap[selectedTileId];
    if (t) {
      setTileDraft({ ...t, visual: { ...t.visual } });
    }
  }, [selectedTileId]);

  const flashNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(''), 2400);
  };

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

  const handleSaveLevel = () => {
    onPreviewUpdate(draft);
    setTimeout(() => {
      const thumb = onCaptureThumbnail();
      const saved: LevelData = { ...draft, thumbnail: thumb, isCustom: true };
      upsertLevel(saved);
      setEditingLevel(saved);
      flashNotice('已儲存地圖並更新 3D 縮圖！');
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

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onMouseUp={() => setIsPainting(false)}
    >
      <div className="flex h-[90vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-stone-700 bg-stone-900 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-stone-800 px-5 py-3">
          <div className="flex items-center gap-4">
            <h2 className="text-lg font-bold text-amber-400">戰場工坊 — 自訂地圖 / 圖塊 / 素材</h2>
            <div className="flex rounded-lg bg-stone-950 p-1">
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

          <div className="flex items-center gap-2">
            {notice && (
              <span className="rounded bg-emerald-500/20 px-2.5 py-1 text-xs font-medium text-emerald-300">
                {notice}
              </span>
            )}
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
              onClick={handleSaveLevel}
              className="flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-500"
            >
              <Save className="h-3.5 w-3.5" />
              儲存地圖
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
                <div>
                  <label className="text-xs font-bold text-stone-400">關卡名稱</label>
                  <input
                    value={draft.name}
                    onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-stone-700 bg-stone-950 px-3 py-1.5 text-sm text-white"
                  />
                </div>

                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-bold text-stone-400">圖塊畫筆 (右鍵擦除)</span>
                    <label className="flex items-center gap-1.5 text-xs text-stone-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={mirrorX}
                        onChange={(e) => setMirrorX(e.target.checked)}
                        className="accent-amber-500"
                      />
                      左右對稱
                    </label>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {allTiles.map((t) => (
                      <button
                        key={t.id}
                        onClick={() => setBrushTileId(t.id)}
                        className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-xs transition ${
                          brushTileId === t.id
                            ? 'border-amber-400 bg-amber-500/15 text-white'
                            : 'border-stone-800 bg-stone-950 text-stone-300 hover:border-stone-600'
                        }`}
                      >
                        <span
                          className="h-3.5 w-3.5 shrink-0 rounded-sm border border-white/20"
                          style={{ backgroundColor: t.visual.colorTint }}
                        />
                        <span className="truncate">{t.name}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Center 13x13 Grid */}
              <div className="flex flex-col items-center justify-center">
                <div
                  className="grid gap-0.5 rounded-xl border border-stone-700 bg-stone-950 p-2 shadow-inner"
                  style={{
                    gridTemplateColumns: `repeat(${draft.width}, minmax(0, 1fr))`,
                  }}
                >
                  {draft.grid.map((row, r) =>
                    row.map((cellId, c) => {
                      const def = tileMap[cellId] ?? tileMap['empty'];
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
                          className="relative flex h-8 w-8 cursor-crosshair items-center justify-center rounded-[3px] border border-black/25 text-[9px] font-bold transition-transform hover:scale-105"
                          style={{ backgroundColor: def.visual.colorTint }}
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
              <div className="space-y-3 rounded-xl border border-stone-800 bg-stone-950/70 p-4">
                <h3 className="text-sm font-bold text-white">敵軍波次配置</h3>
                {(
                  [
                    ['scout', '輕型偵察車 (快)'],
                    ['standard', '標準突擊車'],
                    ['rapid', '速射型坦克 (2HP)'],
                    ['heavy', '重裝甲戰車 (4HP)'],
                  ] as const
                ).map(([type, label]) => (
                  <div key={type} className="flex items-center justify-between text-xs">
                    <span className="text-stone-300">{label}</span>
                    <input
                      type="number"
                      min={0}
                      max={20}
                      value={getWaveCount(type)}
                      onChange={(e) => updateWaveCount(type, Math.max(0, Number(e.target.value)))}
                      className="w-16 rounded border border-stone-700 bg-stone-900 px-2 py-1 text-right text-white"
                    />
                  </div>
                ))}

                <div className="border-t border-stone-800 pt-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-stone-300">過關獎勵廢料</span>
                    <input
                      type="number"
                      min={0}
                      step={10}
                      value={draft.rewardScrap}
                      onChange={(e) =>
                        setDraft({ ...draft, rewardScrap: Math.max(0, Number(e.target.value)) })
                      }
                      className="w-20 rounded border border-stone-700 bg-stone-900 px-2 py-1 text-right text-orange-300"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {tab === 'tiles' && (
            <div className="grid gap-6 md:grid-cols-[240px_1fr]">
              <div className="space-y-1.5">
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

              <div className="space-y-4 rounded-xl border border-stone-800 bg-stone-950/70 p-5">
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
                    <input
                      type="number"
                      value={tileDraft.hp}
                      onChange={(e) => setTileDraft({ ...tileDraft, hp: Number(e.target.value) })}
                      className="mt-1 w-full rounded border border-stone-700 bg-stone-900 px-2.5 py-1.5 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-stone-400">需幾星砲彈才能破壞 (0~3, 99無敵)</label>
                    <input
                      type="number"
                      value={tileDraft.piercableByTier}
                      onChange={(e) =>
                        setTileDraft({ ...tileDraft, piercableByTier: Number(e.target.value) })
                      }
                      className="mt-1 w-full rounded border border-stone-700 bg-stone-900 px-2.5 py-1.5 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-stone-400">移動速度倍率</label>
                    <input
                      type="number"
                      step={0.1}
                      value={tileDraft.speedMultiplier}
                      onChange={(e) =>
                        setTileDraft({ ...tileDraft, speedMultiplier: Number(e.target.value) })
                      }
                      className="mt-1 w-full rounded border border-stone-700 bg-stone-900 px-2.5 py-1.5 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-stone-400">地面摩擦力 (0.08 冰面 ~ 1.0)</label>
                    <input
                      type="number"
                      step={0.05}
                      min={0.02}
                      max={1}
                      value={tileDraft.friction}
                      onChange={(e) =>
                        setTileDraft({ ...tileDraft, friction: Number(e.target.value) })
                      }
                      className="mt-1 w-full rounded border border-stone-700 bg-stone-900 px-2.5 py-1.5 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-stone-400">3D 高度 (公尺)</label>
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
                      className="mt-1 w-full rounded border border-stone-700 bg-stone-900 px-2.5 py-1.5 text-xs text-white"
                    />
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

                <div className="flex flex-wrap gap-5 pt-2 text-xs text-stone-300">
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
              </div>
            </div>
          )}

          {tab === 'textures' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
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

              {customTextures.length === 0 ? (
                <div className="flex h-48 flex-col items-center justify-center rounded-xl border border-dashed border-stone-700 text-stone-500">
                  <Upload className="mb-2 h-8 w-8" />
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
          )}
        </div>
      </div>

      {/* JSON Import/Export Modal */}
      {showIO && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-xl rounded-2xl border border-stone-700 bg-stone-900 p-5">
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
