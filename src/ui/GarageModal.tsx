import React from 'react';
import {
  Crosshair,
  Eye,
  Flame,
  Gauge,
  Radar,
  Shield,
  Skull,
  Snowflake,
  Wrench,
  X,
} from 'lucide-react';
import { useGameStore } from '../store/useGameStore';
import type { MetaUpgrades } from '../types/game';
import { CodeLocatorBadge } from './CodeLocatorBadge';

interface GarageModalProps {
  onClose: () => void;
}

const UPGRADE_ITEMS: {
  key: keyof MetaUpgrades;
  title: string;
  desc: string;
  icon: React.ReactNode;
  baseCost: number;
}[] = [
  {
    key: 'armorLevel',
    title: '複合反應裝甲',
    desc: '每 2 級 +1 初始備用生命，並延長護盾時間 (+1.5s/級)',
    icon: <Shield className="h-6 w-6 text-sky-400" />,
    baseCost: 60,
  },
  {
    key: 'cannonLevel',
    title: '高初速滑膛砲',
    desc: '提升砲彈飛行速度 +10%/級，裝填冷卻縮短 8%/級',
    icon: <Crosshair className="h-6 w-6 text-amber-400" />,
    baseCost: 70,
  },
  {
    key: 'engineLevel',
    title: '渦輪增壓引擎',
    desc: '提升戰車全地形基礎移動速度 (+8%/級)',
    icon: <Gauge className="h-6 w-6 text-emerald-400" />,
    baseCost: 55,
  },
  {
    key: 'radarLevel',
    title: '戰術偵察雷達',
    desc: '永久擴大戰爭迷霧偵測距離（砲口直線 +1 格/級，每 2 級周圍 +1 格），並提升廢料掉落與道具時效',
    icon: <Radar className="h-6 w-6 text-purple-400" />,
    baseCost: 65,
  },
  {
    key: 'baseRadarLevel',
    title: '基地老鷹偵測雷達',
    desc: '初始 0 格，每級永久擴大老鷹指揮部周圍 1 格戰爭迷霧偵測範圍（最高 5 格）',
    icon: <Eye className="h-6 w-6 text-yellow-400" />,
    baseCost: 50,
  },
  {
    key: 'fireLevel',
    title: '火焰元素彈頭',
    desc: '解鎖隨機附著火彈：可燒毀草叢與木製地塊，並延長爆炸地面燃燒持續傷害時間',
    icon: <Flame className="h-6 w-6 text-orange-500" />,
    baseCost: 75,
  },
  {
    key: 'poisonLevel',
    title: '劇毒元素彈頭',
    desc: '解鎖隨機附著毒彈：命中敵軍後造成持續性毒素傷害（每級延長中毒時間）',
    icon: <Skull className="h-6 w-6 text-emerald-400" />,
    baseCost: 75,
  },
  {
    key: 'iceLevel',
    title: '寒冰元素彈頭',
    desc: '解鎖隨機附著冰彈：命中敵軍後大幅減緩其移動速度與射速',
    icon: <Snowflake className="h-6 w-6 text-cyan-400" />,
    baseCost: 75,
  },
];

export const GarageModal: React.FC<GarageModalProps> = ({ onClose }) => {
  const { meta, scrap, upgradeMeta } = useGameStore();

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="flex max-h-[88vh] w-full max-w-4xl flex-col rounded-2xl border border-stone-700 bg-stone-900 p-6 shadow-2xl">
        <div className="relative flex items-center justify-between border-b border-stone-800 pb-4">
          <CodeLocatorBadge codeRef="src/ui/GarageModal.tsx > 車庫標題與廢料 (scrap)" />
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-amber-500/20 p-2.5">
              <Wrench className="h-6 w-6 text-amber-400" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-white">戰車改裝車庫 (永久科技樹)</h2>
              <p className="text-xs text-stone-400">消耗戰場廢料永久強化戰車性能</p>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="rounded-lg border border-orange-500/30 bg-orange-950/50 px-3 py-1.5 text-sm font-bold text-orange-300">
              可用廢料: {scrap}
            </div>
            <button
              onClick={onClose}
              className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-800 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="relative mt-5 grid gap-3 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-4">
          <CodeLocatorBadge codeRef="src/ui/GarageModal.tsx > 永久科技樹升級 (UPGRADE_ITEMS, upgradeMeta)" />
          {UPGRADE_ITEMS.map((item) => {
            const level = meta[item.key];
            const isMax = level >= 5;
            const cost = item.baseCost * (level + 1);
            const canAfford = scrap >= cost && !isMax;

            return (
              <div
                key={item.key}
                className="flex flex-col justify-between rounded-xl border border-stone-800 bg-stone-950/70 p-4"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      {item.icon}
                      <span className="font-bold text-white">{item.title}</span>
                    </div>
                    <span className="rounded bg-stone-800 px-2 py-0.5 font-mono text-xs text-amber-400">
                      Lv.{level}/5
                    </span>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-stone-400">
                    {item.desc}
                  </p>
                </div>

                <div className="mt-4">
                  <div className="mb-2 flex gap-1">
                    {[0, 1, 2, 3, 4].map((idx) => (
                      <div
                        key={idx}
                        className={`h-1.5 flex-1 rounded-full ${
                          idx < level ? 'bg-amber-400' : 'bg-stone-800'
                        }`}
                      />
                    ))}
                  </div>
                  <button
                    disabled={!canAfford}
                    onClick={() => upgradeMeta(item.key, cost)}
                    className={`w-full rounded-lg py-2 text-xs font-bold transition ${
                      isMax
                        ? 'bg-emerald-950/50 text-emerald-400 cursor-default'
                        : canAfford
                        ? 'bg-amber-500 text-stone-950 hover:bg-amber-400'
                        : 'bg-stone-800 text-stone-500 cursor-not-allowed'
                    }`}
                  >
                    {isMax ? '已達最高階' : `升級 (${cost} 廢料)`}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
