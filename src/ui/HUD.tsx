import React, { useState } from 'react';
import {
  Pause,
  Play,
  Shield,
  Snowflake,
  Sparkles,
  Volume2,
  VolumeX,
  Wrench,
  Gamepad2,
  LogOut,
  Radar,
} from 'lucide-react';
import { audioSynth } from '../core/engine/AudioSynth';
import { useGameStore } from '../store/useGameStore';

interface HUDProps {
  onExitToMenu: () => void;
  onBackToEditor?: () => void;
  isPlaytest?: boolean;
}

export const HUD: React.FC<HUDProps> = ({
  onExitToMenu,
  onBackToEditor,
  isPlaytest,
}) => {
  const { hud, setHud, setControlMode, toggleQuality } = useGameStore();
  const [muted, setMuted] = useState(audioSynth.muted);

  const toggleMute = () => {
    audioSynth.muted = !audioSynth.muted;
    setMuted(audioSynth.muted);
  };

  const togglePause = () => {
    setHud({ phase: hud.phase === 'paused' ? 'playing' : 'paused' });
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-4">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="pointer-events-auto flex items-center gap-4 rounded-xl border border-stone-700/80 bg-stone-900/85 px-4 py-2 backdrop-blur-md shadow-lg">
          <div>
            <div className="text-xs text-stone-400">戰場關卡</div>
            <div className="font-bold text-amber-400">{hud.levelName}</div>
          </div>
          <div className="h-7 w-px bg-stone-700" />
          <div>
            <div className="text-xs text-stone-400">分數</div>
            <div className="font-mono font-bold text-white">{hud.score.toLocaleString()}</div>
          </div>
          <div className="h-7 w-px bg-stone-700" />
          <div>
            <div className="text-xs text-stone-400">本局廢料</div>
            <div className="font-mono font-bold text-orange-400">+{hud.sessionScrap}</div>
          </div>
          <div className="h-7 w-px bg-stone-700" />
          <div>
            <div className="text-xs text-stone-400">剩餘敵軍</div>
            <div className="font-mono font-bold text-rose-400">{hud.enemiesRemaining}</div>
          </div>
        </div>

        {/* Active Tactical Timers */}
        <div className="flex items-center gap-2">
          {hud.freezeTimer > 0 && (
            <div className="flex items-center gap-1.5 rounded-lg bg-purple-600/90 px-3 py-1.5 text-xs font-bold text-white shadow">
              <Snowflake className="h-4 w-4 animate-spin" />
              敵軍凍結 {hud.freezeTimer.toFixed(1)}s
            </div>
          )}
          {hud.fortifyTimer > 0 && (
            <div className="flex items-center gap-1.5 rounded-lg bg-stone-600/90 px-3 py-1.5 text-xs font-bold text-amber-300 shadow">
              <Shield className="h-4 w-4" />
              鋼牆護城 {hud.fortifyTimer.toFixed(1)}s
            </div>
          )}
          {hud.radarBuffTimer > 0 && (
            <div className="flex items-center gap-1.5 rounded-lg bg-teal-600/90 px-3 py-1.5 text-xs font-bold text-white shadow">
              <Radar className="h-4 w-4 animate-pulse" />
              雷達偵察 {hud.radarBuffTimer.toFixed(1)}s
            </div>
          )}
        </div>

        {/* Quick Controls */}
        <div className="pointer-events-auto flex items-center gap-2 rounded-xl border border-stone-700/80 bg-stone-900/85 p-1.5 backdrop-blur-md shadow-lg">
          <button
            onClick={() =>
              setControlMode(hud.controlMode === 'modern' ? 'classic' : 'modern')
            }
            className="flex items-center gap-1.5 rounded-lg bg-stone-800 px-3 py-1.5 text-xs font-medium text-stone-200 hover:bg-stone-700 transition"
            title="切換操作模式"
          >
            <Gamepad2 className="h-3.5 w-3.5 text-amber-400" />
            {hud.controlMode === 'modern' ? '現代雙搖桿' : '經典 4 向'}
          </button>

          <button
            onClick={toggleQuality}
            className="flex items-center gap-1 rounded-lg bg-stone-800 px-2.5 py-1.5 text-xs font-medium text-stone-200 hover:bg-stone-700 transition"
          >
            <Sparkles className="h-3.5 w-3.5 text-sky-400" />
            {hud.highQuality ? '高畫質' : '流暢'}
          </button>

          <button
            onClick={toggleMute}
            className="rounded-lg bg-stone-800 p-1.5 text-stone-200 hover:bg-stone-700 transition"
            title={muted ? '開啟音效' : '靜音'}
          >
            {muted ? <VolumeX className="h-4 w-4 text-rose-400" /> : <Volume2 className="h-4 w-4" />}
          </button>

          <button
            onClick={togglePause}
            className="rounded-lg bg-stone-800 p-1.5 text-stone-200 hover:bg-stone-700 transition"
            title="暫停"
          >
            {hud.phase === 'paused' ? <Play className="h-4 w-4 text-emerald-400" /> : <Pause className="h-4 w-4" />}
          </button>

          {isPlaytest && onBackToEditor ? (
            <button
              onClick={onBackToEditor}
              className="flex items-center gap-1 rounded-lg bg-amber-600 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-amber-500 transition"
            >
              <Wrench className="h-3.5 w-3.5" />
              返回編輯器
            </button>
          ) : (
            <button
              onClick={onExitToMenu}
              className="flex items-center gap-1 rounded-lg bg-rose-900/80 px-2.5 py-1.5 text-xs font-medium text-rose-100 hover:bg-rose-800 transition"
            >
              <LogOut className="h-3.5 w-3.5" />
              撤退
            </button>
          )}
        </div>
      </div>

      {/* Bottom Player Status */}
      <div className="flex items-end justify-between">
        <div className="rounded-xl border border-amber-500/40 bg-stone-900/85 px-4 py-2.5 backdrop-blur-md">
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-yellow-400" />
            <span className="text-xs font-bold text-yellow-300">P1 黃金戰車</span>
            {hud.p1ShieldTimer > 0 && (
              <span className="rounded bg-sky-500/30 px-1.5 py-0.5 text-[10px] text-sky-300">
                護盾 {hud.p1ShieldTimer.toFixed(1)}s
              </span>
            )}
          </div>
          <div className="mt-1 flex items-center gap-3 text-xs text-stone-300">
            <span>生命: <strong className="text-white">{hud.p1Lives}</strong></span>
            <span>
              火力: <strong className="text-amber-400">Lv.{hud.p1Tier}</strong>
              {hud.p1Tier >= 3 && ' (穿甲破鋼)'}
            </span>
          </div>
          <div className="mt-1 text-[10px] text-stone-400">
            {hud.controlMode === 'modern'
              ? 'WASD 移動 / 滑鼠瞄準 / 左鍵開火'
              : 'WASD 4向移動 / 空白鍵開火'}
          </div>
        </div>

        {hud.coop && (
          <div className="rounded-xl border border-cyan-500/40 bg-stone-900/85 px-4 py-2.5 backdrop-blur-md">
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-cyan-400" />
              <span className="text-xs font-bold text-cyan-300">P2 蒼藍戰車</span>
              {hud.p2ShieldTimer > 0 && (
                <span className="rounded bg-sky-500/30 px-1.5 py-0.5 text-[10px] text-sky-300">
                  護盾 {hud.p2ShieldTimer.toFixed(1)}s
                </span>
              )}
            </div>
            <div className="mt-1 flex items-center gap-3 text-xs text-stone-300">
              <span>生命: <strong className="text-white">{hud.p2Lives}</strong></span>
              <span>火力: <strong className="text-cyan-400">Lv.{hud.p2Tier}</strong></span>
            </div>
            <div className="mt-1 text-[10px] text-stone-400">
              方向鍵移動 / Enter 開火
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
