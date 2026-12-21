import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Gamepad2,
  Map as MapIcon,
  Play,
  RotateCcw,
  Trophy,
  Users,
  Wrench,
} from 'lucide-react';
import { TankGameEngine } from './core/engine/TankGameEngine';
import { useGameStore } from './store/useGameStore';
import type { LevelData } from './types/game';
import { CodeLocatorBadge } from './ui/CodeLocatorBadge';
import { MapEditorModal } from './ui/Editor/MapEditorModal';
import { GarageModal } from './ui/GarageModal';
import { HUD } from './ui/HUD';
import { Level25DPreview } from './ui/Level25DPreview';

export function App() {
  const canvasHostRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<TankGameEngine | null>(null);

  const {
    initialized,
    initStore,
    hud,
    setHud,
    setControlMode,
    scrap,
    highScore,
    meta,
    customTextures,
    getAllLevels,
    getTileMap,
    setEditingLevel,
  } = useGameStore();

  const [selectedLevelId, setSelectedLevelId] = useState<string>('level-1');
  const [showGarage, setShowGarage] = useState(false);
  const [showEditor, setShowEditor] = useState(false);
  const [isPlaytest, setIsPlaytest] = useState(false);

  useEffect(() => {
    void initStore();
  }, [initStore]);

  // Mount Three.js engine once
  useEffect(() => {
    if (!canvasHostRef.current) return;
    const engine = new TankGameEngine(canvasHostRef.current);
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Sync quality toggle
  useEffect(() => {
    engineRef.current?.setHighQuality(hud.highQuality);
  }, [hud.highQuality]);

  // Preview selected level on menu
  useEffect(() => {
    if (!initialized || hud.phase !== 'menu' || showEditor) return;
    const levels = getAllLevels();
    const lvl = levels.find((l) => l.id === selectedLevelId) ?? levels[0];
    if (lvl && engineRef.current) {
      engineRef.current.loadPreviewLevel(lvl, getTileMap(), customTextures);
    }
  }, [initialized, hud.phase, showEditor, selectedLevelId, getAllLevels, getTileMap, customTextures]);

  const startLevel = useCallback(
    (level: LevelData, coop: boolean, playtestMode = false) => {
      if (!engineRef.current) return;
      setIsPlaytest(playtestMode);
      setShowEditor(false);
      setHud({
        phase: 'playing',
        levelId: level.id,
        levelName: level.name,
        coop,
      });
      engineRef.current.startGame(level, getTileMap(), customTextures, {
        coop,
        meta,
        isPlaytest: playtestMode,
      });
    },
    [customTextures, getTileMap, meta, setHud]
  );

  const handlePreviewUpdate = useCallback(
    (level: LevelData) => {
      engineRef.current?.loadPreviewLevel(level, getTileMap(), customTextures);
    },
    [customTextures, getTileMap]
  );

  const handleCaptureThumbnail = useCallback(() => {
    return engineRef.current?.captureThumbnail() ?? '';
  }, []);

  const allLevels = getAllLevels();
  const activeLevel = allLevels.find((l) => l.id === selectedLevelId) ?? allLevels[0];

  const handleNextLevel = () => {
    const idx = allLevels.findIndex((l) => l.id === hud.levelId);
    const next = allLevels[(idx + 1) % allLevels.length];
    setSelectedLevelId(next.id);
    startLevel(next, hud.coop, false);
  };

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-stone-950">
      {/* Live 3D WebGL Canvas */}
      <div ref={canvasHostRef} className="absolute inset-0" />

      {/* Main Menu */}
      {hud.phase === 'menu' && !showEditor && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-gradient-to-t from-black/85 via-black/45 to-black/75 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-4xl rounded-2xl border border-stone-700/80 bg-stone-900/90 p-6 shadow-2xl backdrop-blur-md">
            {/* Title Row */}
            <div className="relative flex flex-wrap items-center justify-between gap-4 border-b border-stone-800 pb-4">
              <CodeLocatorBadge codeRef="src/App.tsx > 主選單標題與資源列 (highScore, scrap)" />
              <div>
                <h1 className="text-3xl font-black tracking-tight text-amber-400 drop-shadow">
                  2.5D 坦克大戰 <span className="text-stone-300 font-semibold text-lg">IRON EAGLE</span>
                </h1>
                <p className="mt-1 text-xs text-stone-400">
                  子體素紅磚破壞 • 雙操作模式 • 雙軌升級 • 自訂地圖與貼圖工坊
                </p>
              </div>
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-1.5 rounded-lg border border-stone-700 bg-stone-950 px-3 py-1.5 text-xs">
                  <Trophy className="h-4 w-4 text-yellow-400" />
                  <span className="text-stone-400">最高分</span>
                  <strong className="font-mono text-white">{highScore.toLocaleString()}</strong>
                </div>
                <div className="rounded-lg border border-orange-500/30 bg-orange-950/60 px-3 py-1.5 text-xs font-bold text-orange-300">
                  廢料: {scrap}
                </div>
              </div>
            </div>

            {/* Level Selector */}
            <div className="relative mt-5">
              <CodeLocatorBadge codeRef="src/App.tsx > 關卡選擇與操作模式 (allLevels, setControlMode)" />
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-stone-400">
                  選擇戰場關卡 ({allLevels.length})
                </span>
                <div className="flex items-center gap-2 text-xs">
                  <Gamepad2 className="h-4 w-4 text-amber-400" />
                  <span className="text-stone-400">操作模式：</span>
                  <button
                    onClick={() => setControlMode('modern')}
                    className={`rounded px-2.5 py-1 font-medium transition ${
                      hud.controlMode === 'modern'
                        ? 'bg-amber-500 text-stone-950 font-bold'
                        : 'bg-stone-800 text-stone-300'
                    }`}
                  >
                    現代雙搖桿 (WASD+滑鼠)
                  </button>
                  <button
                    onClick={() => setControlMode('classic')}
                    className={`rounded px-2.5 py-1 font-medium transition ${
                      hud.controlMode === 'classic'
                        ? 'bg-amber-500 text-stone-950 font-bold'
                        : 'bg-stone-800 text-stone-300'
                    }`}
                  >
                    經典 4 向鎖格
                  </button>
                </div>
              </div>

              <div className="grid max-h-64 grid-cols-2 gap-3 overflow-y-auto pr-1 sm:grid-cols-3">
                {allLevels.map((lvl, idx) => {
                  const selected = lvl.id === activeLevel.id;
                  const cleanName = lvl.name.replace(/^第\s*\d+\s*關[：:]\s*/, '');
                  const displayTitle = `第${idx + 1}關：${cleanName}`;
                  const tileMap = getTileMap();
                  return (
                    <div
                      key={lvl.id}
                      onClick={() => setSelectedLevelId(lvl.id)}
                      className={`group relative cursor-pointer overflow-hidden rounded-xl border p-3 transition ${
                        selected
                          ? 'border-amber-400 bg-amber-500/15 shadow-lg'
                          : 'border-stone-800 bg-stone-950/75 hover:border-stone-600'
                      }`}
                    >
                      <Level25DPreview
                        level={lvl}
                        tileMap={tileMap}
                        customTextures={customTextures}
                        className="mb-2 h-24 w-full rounded-lg border border-stone-800 object-cover"
                      />
                      <div className="flex items-center justify-between gap-1">
                        <span className="truncate text-sm font-bold text-white" title={displayTitle}>
                          {displayTitle}
                        </span>
                        {lvl.isCustom && (
                          <span className="shrink-0 rounded bg-sky-500/20 px-1.5 py-0.5 text-[10px] text-sky-300">
                            自訂
                          </span>
                        )}
                      </div>
                      <div className="mt-1 flex items-center justify-between text-[11px] text-stone-400">
                        <span>敵軍 {lvl.enemyQueue.reduce((s, q) => s + q.count, 0)} 輛</span>
                        <span className="text-orange-300">+{lvl.rewardScrap} 廢料</span>
                      </div>

                      {lvl.isCustom && (
                        <div className="absolute right-2 top-2 hidden gap-1 group-hover:flex">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditingLevel(lvl);
                              setShowEditor(true);
                            }}
                            className="rounded bg-stone-800/90 p-1 text-amber-300 hover:bg-stone-700"
                            title="編輯地圖"
                          >
                            <Wrench className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Action Buttons */}
            <div className="relative mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-stone-800 pt-4">
              <CodeLocatorBadge codeRef="src/App.tsx > 出擊與功能按鈕 (startLevel, showGarage, showEditor)" />
              <div className="flex flex-wrap gap-2.5">
                <button
                  onClick={() => startLevel(activeLevel, false)}
                  className="flex items-center gap-2 rounded-xl bg-amber-500 px-6 py-3 text-sm font-black text-stone-950 shadow-lg hover:bg-amber-400 transition"
                >
                  <Play className="h-4 w-4 fill-current" />
                  單人出擊
                </button>
                <button
                  onClick={() => startLevel(activeLevel, true)}
                  className="flex items-center gap-2 rounded-xl bg-cyan-500 px-5 py-3 text-sm font-black text-stone-950 shadow-lg hover:bg-cyan-400 transition"
                >
                  <Users className="h-4 w-4" />
                  本機雙人合作
                </button>
              </div>

              <div className="flex gap-2.5">
                <button
                  onClick={() => setShowGarage(true)}
                  className="flex items-center gap-2 rounded-xl border border-stone-700 bg-stone-800 px-4 py-3 text-sm font-bold text-stone-100 hover:bg-stone-700 transition"
                >
                  <Wrench className="h-4 w-4 text-amber-400" />
                  改裝車庫
                </button>
                <button
                  onClick={() => {
                    setEditingLevel(null);
                    setShowEditor(true);
                  }}
                  className="flex items-center gap-2 rounded-xl border border-stone-700 bg-stone-800 px-4 py-3 text-sm font-bold text-stone-100 hover:bg-stone-700 transition"
                >
                  <MapIcon className="h-4 w-4 text-emerald-400" />
                  戰場工坊 (編輯器)
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* In-Game HUD */}
      {(hud.phase === 'playing' || hud.phase === 'paused') && (
        <HUD
          isPlaytest={isPlaytest}
          onExitToMenu={() => setHud({ phase: 'menu' })}
          onBackToEditor={() => {
            setHud({ phase: 'menu' });
            setShowEditor(true);
          }}
        />
      )}

      {/* Pause Overlay */}
      {hud.phase === 'paused' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <div className="relative rounded-2xl border border-stone-700 bg-stone-900 p-6 text-center shadow-2xl">
            <CodeLocatorBadge codeRef="src/App.tsx > 暫停彈窗 (hud.phase === 'paused')" />
            <h2 className="text-2xl font-black text-white">遊戲暫停</h2>
            <div className="mt-5 flex justify-center gap-3">
              <button
                onClick={() => setHud({ phase: 'playing' })}
                className="rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-bold text-stone-950 hover:bg-amber-400"
              >
                繼續戰鬥
              </button>
              <button
                onClick={() => setHud({ phase: 'menu' })}
                className="rounded-xl bg-stone-800 px-5 py-2.5 text-sm font-bold text-stone-200 hover:bg-stone-700"
              >
                返回主選單
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Victory / Game Over Modal */}
      {(hud.phase === 'victory' || hud.phase === 'gameover') && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="relative w-full max-w-md rounded-2xl border border-stone-700 bg-stone-900 p-6 text-center shadow-2xl">
            <CodeLocatorBadge codeRef="src/App.tsx > 勝敗結算彈窗 (hud.phase === 'victory' | 'gameover')" />
            <h2
              className={`text-3xl font-black ${
                hud.phase === 'victory' ? 'text-amber-400' : 'text-rose-500'
              }`}
            >
              {hud.phase === 'victory' ? '戰役勝利！' : '基地淪陷 / 全軍覆沒'}
            </h2>
            <div className="mt-4 space-y-2 rounded-xl bg-stone-950 p-4 text-sm">
              <div className="flex justify-between">
                <span className="text-stone-400">總得分</span>
                <strong className="font-mono text-white">{hud.score.toLocaleString()}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-stone-400">獲得廢料</span>
                <strong className="font-mono text-orange-400">
                  {isPlaytest ? '試玩模式不計入' : `+${hud.sessionScrap}`}
                </strong>
              </div>
            </div>

            <div className="mt-5 flex flex-wrap justify-center gap-2.5">
              {isPlaytest ? (
                <button
                  onClick={() => {
                    setHud({ phase: 'menu' });
                    setShowEditor(true);
                  }}
                  className="rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-bold text-stone-950 hover:bg-amber-400"
                >
                  返回編輯器
                </button>
              ) : (
                <>
                  {hud.phase === 'victory' && (
                    <button
                      onClick={handleNextLevel}
                      className="rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-bold text-stone-950 hover:bg-amber-400"
                    >
                      下一關
                    </button>
                  )}
                  <button
                    onClick={() => startLevel(activeLevel, hud.coop, false)}
                    className="flex items-center gap-1.5 rounded-xl bg-stone-800 px-4 py-2.5 text-sm font-bold text-stone-200 hover:bg-stone-700"
                  >
                    <RotateCcw className="h-4 w-4" />
                    重玩本關
                  </button>
                  <button
                    onClick={() => {
                      setHud({ phase: 'menu' });
                      setShowGarage(true);
                    }}
                    className="rounded-xl bg-stone-800 px-4 py-2.5 text-sm font-bold text-amber-300 hover:bg-stone-700"
                  >
                    改裝車庫
                  </button>
                  <button
                    onClick={() => setHud({ phase: 'menu' })}
                    className="rounded-xl bg-stone-800 px-4 py-2.5 text-sm font-bold text-stone-300 hover:bg-stone-700"
                  >
                    主選單
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {showGarage && <GarageModal onClose={() => setShowGarage(false)} />}

      {showEditor && (
        <MapEditorModal
          onClose={() => setShowEditor(false)}
          onPlaytest={(lvl) => startLevel(lvl, false, true)}
          onPreviewUpdate={handlePreviewUpdate}
          onCaptureThumbnail={handleCaptureThumbnail}
        />
      )}
    </div>
  );
}

export default App;
