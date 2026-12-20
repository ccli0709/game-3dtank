import type { LevelData } from '../types/game';

const LEGEND: Record<string, string> = {
  '.': 'empty',
  B: 'brick',
  S: 'steel',
  G: 'bush',
  W: 'water',
  I: 'ice',
  E: 'base',
};

function parseGrid(rows: string[]): string[][] {
  return rows.map((row) =>
    row.split('').map((ch) => LEGEND[ch] ?? 'empty')
  );
}

export const DEFAULT_LEVELS: LevelData[] = [
  {
    id: 'level-1',
    name: '第 1 關：紅磚要塞',
    width: 13,
    height: 13,
    grid: parseGrid([
      '.B.S.....S.B.',
      '.B.B.B.B.B.B.',
      'GB.B.BSB.B.BG',
      'GB.B.B.B.B.BG',
      '.B.S.GGG.S.B.',
      '.B.S.B.B.S.B.',
      '.....B.B.....',
      'BB.GGG.GGG.BB',
      'B..B.S.S.B..B',
      'B.BB.....BB.B',
      'B...........B',
      '.....BBB.....',
      '....BBEBB....',
    ]),
    playerSpawns: [
      [12, 4],
      [12, 8],
    ],
    enemySpawns: [
      [0, 0],
      [0, 6],
      [0, 12],
    ],
    basePos: [12, 6],
    enemyQueue: [
      { type: 'standard', count: 5 },
      { type: 'scout', count: 3, isBonusCarrier: true },
      { type: 'rapid', count: 2 },
      { type: 'heavy', count: 2, isBonusCarrier: true },
    ],
    rewardScrap: 120,
  },
  {
    id: 'level-2',
    name: '第 2 關：雙河防線',
    width: 13,
    height: 13,
    grid: parseGrid([
      '...S.....S...',
      '.B.B.GGG.B.B.',
      '.B...B.B...B.',
      'WW.BBBSBBB.WW',
      'WW.G.....G.WW',
      '..BG.SSS.GB..',
      '.B.G.....G.B.',
      '.B.B.WWW.B.B.',
      '.....B.B.....',
      'BB.S.B.B.S.BB',
      '.B.........B.',
      '.....BBB.....',
      '....BBEBB....',
    ]),
    playerSpawns: [
      [12, 4],
      [12, 8],
    ],
    enemySpawns: [
      [0, 0],
      [0, 6],
      [0, 12],
    ],
    basePos: [12, 6],
    enemyQueue: [
      { type: 'scout', count: 4 },
      { type: 'standard', count: 4, isBonusCarrier: true },
      { type: 'rapid', count: 4 },
      { type: 'heavy', count: 3, isBonusCarrier: true },
    ],
    rewardScrap: 180,
  },
  {
    id: 'level-3',
    name: '第 3 關：冰原裝甲戰',
    width: 13,
    height: 13,
    grid: parseGrid([
      '.S..G...G..S.',
      '.B.IIIII.B...',
      '.B.I.S.I.B.S.',
      'GG.I...I.GGGG',
      '.B.IIIII.B...',
      '..S..B..S..B.',
      '.BB..B..BB.B.',
      '.B.IIIII.B...',
      '..G..S..G..B.',
      'BB.B...B.BB..',
      '.............',
      '.....BBB.....',
      '....BBEBB....',
    ]),
    playerSpawns: [
      [12, 4],
      [12, 8],
    ],
    enemySpawns: [
      [0, 0],
      [0, 6],
      [0, 12],
    ],
    basePos: [12, 6],
    enemyQueue: [
      { type: 'rapid', count: 5 },
      { type: 'scout', count: 4, isBonusCarrier: true },
      { type: 'heavy', count: 5, isBonusCarrier: true },
    ],
    rewardScrap: 250,
  },
];
