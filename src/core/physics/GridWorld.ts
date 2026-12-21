import type { BulletElement, LevelData, TileDefinition } from '../../types/game';

export const TILE_SIZE = 2.0;
export const SUB_DIV = 2;
export const SUB_SIZE = TILE_SIZE / SUB_DIV; // 1.0

export interface SubCell {
  sr: number;
  sc: number;
  tileId: string;
  hp: number;
  alive: boolean;
}

export interface BulletHitResult {
  hit: boolean;
  destroyedCells: SubCell[];
  hitBase: boolean;
  ricochet: boolean;
  hitPos: { x: number; z: number };
  tileColor: string;
}

export class GridWorld {
  public readonly tilesW: number;
  public readonly tilesH: number;
  public readonly subW: number;
  public readonly subH: number;
  public readonly originX: number;
  public readonly originZ: number;
  public readonly basePos: [number, number];

  public subGrid: SubCell[][] = [];
  public tileMap: Record<string, TileDefinition>;
  public baseAlive = true;

  private savedBaseRing: { sr: number; sc: number; tileId: string; hp: number; alive: boolean }[] = [];

  constructor(level: LevelData, tileMap: Record<string, TileDefinition>) {
    this.tilesW = level.width;
    this.tilesH = level.height;
    this.subW = this.tilesW * SUB_DIV;
    this.subH = this.tilesH * SUB_DIV;
    this.originX = -(this.tilesW * TILE_SIZE) / 2;
    this.originZ = -(this.tilesH * TILE_SIZE) / 2;
    this.basePos = level.basePos;
    this.tileMap = tileMap;

    this.initFromLevel(level);
  }

  private initFromLevel(level: LevelData): void {
    this.subGrid = [];
    for (let sr = 0; sr < this.subH; sr++) {
      const row: SubCell[] = [];
      const tr = Math.floor(sr / SUB_DIV);
      for (let sc = 0; sc < this.subW; sc++) {
        const tc = Math.floor(sc / SUB_DIV);
        const tileId = level.grid[tr]?.[tc] ?? 'empty';
        const def = this.tileMap[tileId] ?? this.tileMap['empty'];
        const isSolidOrSpecial = tileId !== 'empty';
        row.push({
          sr,
          sc,
          tileId,
          hp: def.hp,
          alive: isSolidOrSpecial,
        });
      }
      this.subGrid.push(row);
    }
  }

  public tileToWorld(row: number, col: number): { x: number; z: number } {
    return {
      x: this.originX + (col + 0.5) * TILE_SIZE,
      z: this.originZ + (row + 0.5) * TILE_SIZE,
    };
  }

  public subToWorld(sr: number, sc: number): { x: number; z: number } {
    return {
      x: this.originX + (sc + 0.5) * SUB_SIZE,
      z: this.originZ + (sr + 0.5) * SUB_SIZE,
    };
  }

  public worldToSub(x: number, z: number): { sr: number; sc: number } {
    return {
      sc: Math.floor((x - this.originX) / SUB_SIZE),
      sr: Math.floor((z - this.originZ) / SUB_SIZE),
    };
  }

  public getDef(tileId: string): TileDefinition {
    return this.tileMap[tileId] ?? this.tileMap['empty'];
  }

  public isWithinBounds(x: number, z: number, radius: number): boolean {
    const minX = this.originX + radius;
    const maxX = -this.originX - radius;
    const minZ = this.originZ + radius;
    const maxZ = -this.originZ - radius;
    return x >= minX && x <= maxX && z >= minZ && z <= maxZ;
  }

  public clampToBounds(x: number, z: number, radius: number): { x: number; z: number } {
    const minX = this.originX + radius;
    const maxX = -this.originX - radius;
    const minZ = this.originZ + radius;
    const maxZ = -this.originZ - radius;
    return {
      x: Math.max(minX, Math.min(maxX, x)),
      z: Math.max(minZ, Math.min(maxZ, z)),
    };
  }

  /**
   * Resolves circle vs blocking sub-cells. Returns adjusted (x, z) and whether collision occurred.
   */
  public resolveTankMovement(
    x: number,
    z: number,
    radius: number
  ): { x: number; z: number; collided: boolean } {
    let nx = x;
    let nz = z;
    let collided = false;

    const clamped = this.clampToBounds(nx, nz, radius);
    if (clamped.x !== nx || clamped.z !== nz) collided = true;
    nx = clamped.x;
    nz = clamped.z;

    const minSc = Math.max(0, Math.floor((nx - radius - this.originX) / SUB_SIZE));
    const maxSc = Math.min(this.subW - 1, Math.floor((nx + radius - this.originX) / SUB_SIZE));
    const minSr = Math.max(0, Math.floor((nz - radius - this.originZ) / SUB_SIZE));
    const maxSr = Math.min(this.subH - 1, Math.floor((nz + radius - this.originZ) / SUB_SIZE));

    for (let sr = minSr; sr <= maxSr; sr++) {
      for (let sc = minSc; sc <= maxSc; sc++) {
        const cell = this.subGrid[sr][sc];
        if (!cell.alive) continue;
        const def = this.getDef(cell.tileId);
        if (!def.blocksMovement) continue;

        const cellX = this.originX + (sc + 0.5) * SUB_SIZE;
        const cellZ = this.originZ + (sr + 0.5) * SUB_SIZE;
        const half = SUB_SIZE * 0.5;

        const closestX = Math.max(cellX - half, Math.min(nx, cellX + half));
        const closestZ = Math.max(cellZ - half, Math.min(nz, cellZ + half));
        const dx = nx - closestX;
        const dz = nz - closestZ;
        const distSq = dx * dx + dz * dz;

        if (distSq < radius * radius) {
          collided = true;
          const dist = Math.sqrt(distSq);
          if (dist > 0.0001) {
            const overlap = radius - dist;
            nx += (dx / dist) * overlap;
            nz += (dz / dist) * overlap;
          } else {
            // Center inside cell fallback
            const penX = half + radius - Math.abs(nx - cellX);
            const penZ = half + radius - Math.abs(nz - cellZ);
            if (penX < penZ) {
              nx += nx >= cellX ? penX : -penX;
            } else {
              nz += nz >= cellZ ? penZ : -penZ;
            }
          }
        }
      }
    }

    return { x: nx, z: nz, collided };
  }

  /**
   * Checks bullet impact against sub-cells. Supports splash/sub-voxel destruction.
   */
  public testBulletHit(
    x: number,
    z: number,
    radius: number,
    bulletTier: number,
    element: BulletElement = 'none'
  ): BulletHitResult {
    const emptyRes: BulletHitResult = {
      hit: false,
      destroyedCells: [],
      hitBase: false,
      ricochet: false,
      hitPos: { x, z },
      tileColor: '#b84b2c',
    };

    if (!this.isWithinBounds(x, z, 0.05)) {
      return { ...emptyRes, hit: true, ricochet: true };
    }

    const minSc = Math.max(0, Math.floor((x - radius - this.originX) / SUB_SIZE));
    const maxSc = Math.min(this.subW - 1, Math.floor((x + radius - this.originX) / SUB_SIZE));
    const minSr = Math.max(0, Math.floor((z - radius - this.originZ) / SUB_SIZE));
    const maxSr = Math.min(this.subH - 1, Math.floor((z + radius - this.originZ) / SUB_SIZE));

    const hitCells: SubCell[] = [];
    for (let sr = minSr; sr <= maxSr; sr++) {
      for (let sc = minSc; sc <= maxSc; sc++) {
        const cell = this.subGrid[sr][sc];
        if (!cell.alive) continue;
        const def = this.getDef(cell.tileId);
        if (!def.blocksBullets) continue;
        hitCells.push(cell);
      }
    }

    if (hitCells.length === 0) return emptyRes;

    const destroyedCells: SubCell[] = [];
    let hitBase = false;
    let ricochet = false;
    let tileColor = '#b84b2c';

    for (const cell of hitCells) {
      const def = this.getDef(cell.tileId);
      tileColor = def.visual.colorTint;

      if (def.isBase) {
        if (this.baseAlive) {
          this.baseAlive = false;
          hitBase = true;
        }
        continue;
      }

      const canElementDamage = def.damageableByElements
        ? def.damageableByElements[element] ?? true
        : true;

      if (canElementDamage && bulletTier >= def.piercableByTier && def.hp > 0) {
        const dmg = bulletTier >= 3 ? 2 : 1;
        cell.hp -= dmg;
        if (cell.hp <= 0) {
          cell.alive = false;
          destroyedCells.push(cell);
        }
      } else {
        ricochet = true;
      }
    }

    return {
      hit: true,
      destroyedCells,
      hitBase,
      ricochet,
      hitPos: { x, z },
      tileColor,
    };
  }

  public getSurfaceProperties(x: number, z: number): {
    speedMultiplier: number;
    friction: number;
    stealthCover: boolean;
  } {
    const { sr, sc } = this.worldToSub(x, z);
    if (sr < 0 || sr >= this.subH || sc < 0 || sc >= this.subW) {
      return { speedMultiplier: 1, friction: 0.85, stealthCover: false };
    }
    const cell = this.subGrid[sr][sc];
    if (!cell.alive) {
      return { speedMultiplier: 1, friction: 0.85, stealthCover: false };
    }
    const def = this.getDef(cell.tileId);
    return {
      speedMultiplier: def.speedMultiplier,
      friction: def.friction,
      stealthCover: def.stealthCover,
    };
  }

  /**
   * Burns flammable cover (bushes/grass) or wooden custom tiles at world position (x, z).
   */
  public burnFlammableAt(
    x: number,
    z: number
  ): { burnedCover: boolean; burnedWall: boolean; tr: number; tc: number; color: string } {
    const { sr, sc } = this.worldToSub(x, z);
    if (sr < 0 || sr >= this.subH || sc < 0 || sc >= this.subW) {
      return { burnedCover: false, burnedWall: false, tr: -1, tc: -1, color: '#3e7a2c' };
    }
    const cell = this.subGrid[sr][sc];
    if (!cell.alive) {
      return { burnedCover: false, burnedWall: false, tr: -1, tc: -1, color: '#3e7a2c' };
    }
    const def = this.getDef(cell.tileId);
    if (def.damageableByElements && !def.damageableByElements.fire) {
      return { burnedCover: false, burnedWall: false, tr: -1, tc: -1, color: def.visual.colorTint };
    }
    const isFlammable =
      def.category === 'cover' ||
      /wood|grass|bush|木|草/i.test(`${def.id} ${def.name}`);
    if (!isFlammable) {
      return { burnedCover: false, burnedWall: false, tr: -1, tc: -1, color: def.visual.colorTint };
    }

    const tr = Math.floor(sr / SUB_DIV);
    const tc = Math.floor(sc / SUB_DIV);
    if (def.category === 'cover') {
      for (let r = tr * SUB_DIV; r < (tr + 1) * SUB_DIV; r++) {
        for (let c = tc * SUB_DIV; c < (tc + 1) * SUB_DIV; c++) {
          if (this.subGrid[r]?.[c]) {
            this.subGrid[r][c].alive = false;
            this.subGrid[r][c].tileId = 'empty';
          }
        }
      }
      return { burnedCover: true, burnedWall: false, tr, tc, color: def.visual.colorTint };
    }

    cell.alive = false;
    cell.tileId = 'empty';
    return { burnedCover: false, burnedWall: true, tr, tc, color: def.visual.colorTint };
  }

  /**
   * Shovel powerup: fortifies the 1-tile ring around Base with Steel, or restores it.
   */
  public setBaseFortified(fortify: boolean): void {
    const [br, bc] = this.basePos;
    const minSr = Math.max(0, (br - 1) * SUB_DIV);
    const maxSr = Math.min(this.subH - 1, (br + 1) * SUB_DIV + 1);
    const minSc = Math.max(0, (bc - 1) * SUB_DIV);
    const maxSc = Math.min(this.subW - 1, (bc + 1) * SUB_DIV + 1);

    if (fortify) {
      if (this.savedBaseRing.length === 0) {
        for (let sr = minSr; sr <= maxSr; sr++) {
          for (let sc = minSc; sc <= maxSc; sc++) {
            const tr = Math.floor(sr / SUB_DIV);
            const tc = Math.floor(sc / SUB_DIV);
            if (tr === br && tc === bc) continue;
            const cell = this.subGrid[sr][sc];
            this.savedBaseRing.push({
              sr,
              sc,
              tileId: cell.tileId,
              hp: cell.hp,
              alive: cell.alive,
            });
          }
        }
      }
      const steelDef = this.getDef('steel');
      for (const item of this.savedBaseRing) {
        const cell = this.subGrid[item.sr][item.sc];
        cell.tileId = 'steel';
        cell.hp = steelDef.hp;
        cell.alive = true;
      }
    } else if (this.savedBaseRing.length > 0) {
      const brickDef = this.getDef('brick');
      for (const item of this.savedBaseRing) {
        const cell = this.subGrid[item.sr][item.sc];
        cell.tileId = item.tileId === 'empty' ? 'brick' : item.tileId;
        cell.hp = item.tileId === 'empty' ? brickDef.hp : item.hp;
        cell.alive = true;
      }
      this.savedBaseRing = [];
    }
  }
}
