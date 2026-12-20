import * as THREE from 'three';
import { GridWorld, SUB_DIV, TILE_SIZE } from '../core/physics/GridWorld';

const FOG_DECAY_TARGET = 0.8;
const FOG_DECAY_SPEED = 0.23; // 0% -> 80% in ~3.5 seconds

export class FogOfWar {
  private scene: THREE.Scene;
  private mesh: THREE.Mesh | null = null;
  private texture: THREE.DataTexture | null = null;
  private texData = new Uint8Array(0);
  private fogValues = new Float32Array(0);
  private tilesW = 13;
  private tilesH = 13;
  private originX = -13;
  private originZ = -13;
  private enabled = false;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
  }

  public init(world: GridWorld, enabled: boolean): void {
    this.disposeMesh();
    this.enabled = enabled;
    this.tilesW = world.tilesW;
    this.tilesH = world.tilesH;
    this.originX = world.originX;
    this.originZ = world.originZ;

    if (!enabled) return;

    const total = this.tilesW * this.tilesH;
    this.fogValues = new Float32Array(total);
    this.fogValues.fill(1.0); // 100% unexplored initially

    this.texData = new Uint8Array(total * 4);
    for (let i = 0; i < total; i++) {
      this.texData[i * 4 + 0] = 12;
      this.texData[i * 4 + 1] = 10;
      this.texData[i * 4 + 2] = 9;
      this.texData[i * 4 + 3] = 255;
    }

    this.texture = new THREE.DataTexture(
      this.texData,
      this.tilesW,
      this.tilesH,
      THREE.RGBAFormat
    );
    this.texture.magFilter = THREE.LinearFilter;
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.wrapS = THREE.ClampToEdgeWrapping;
    this.texture.wrapT = THREE.ClampToEdgeWrapping;
    this.texture.needsUpdate = true;

    const totalW = this.tilesW * TILE_SIZE;
    const totalH = this.tilesH * TILE_SIZE;
    const geo = new THREE.PlaneGeometry(totalW, totalH);
    geo.rotateX(-Math.PI / 2);

    const mat = new THREE.MeshBasicMaterial({
      map: this.texture,
      transparent: true,
      depthWrite: false,
    });

    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.position.set(0, 1.88, 0);
    this.mesh.renderOrder = 10;
    this.scene.add(this.mesh);
  }

  public beginFrame(dt: number): void {
    if (!this.enabled) return;
    for (let i = 0; i < this.fogValues.length; i++) {
      const v = this.fogValues[i];
      if (v < FOG_DECAY_TARGET) {
        this.fogValues[i] = Math.min(FOG_DECAY_TARGET, v + FOG_DECAY_SPEED * dt);
      }
    }
  }

  /**
   * Reveals surrounding radius (default 1 tile) and turret straight-line ray (default 3 tiles).
   */
  public revealForTank(
    world: GridWorld,
    x: number,
    z: number,
    turretYaw: number,
    surroundRadius: number,
    barrelRange: number
  ): void {
    if (!this.enabled) return;

    const centerCol = Math.floor((x - this.originX) / TILE_SIZE);
    const centerRow = Math.floor((z - this.originZ) / TILE_SIZE);

    // 1. Surrounding radius
    this.revealAroundTile(centerRow, centerCol, surroundRadius);

    // 2. Turret barrel straight-line detection (stops after revealing solid wall)
    const dx = Math.sin(turretYaw);
    const dz = Math.cos(turretYaw);
    const stepSize = TILE_SIZE * 0.35;
    const maxDist = barrelRange * TILE_SIZE;

    for (let dist = stepSize; dist <= maxDist; dist += stepSize) {
      const rx = x + dx * dist;
      const rz = z + dz * dist;
      const tc = Math.floor((rx - this.originX) / TILE_SIZE);
      const tr = Math.floor((rz - this.originZ) / TILE_SIZE);
      if (tr < 0 || tr >= this.tilesH || tc < 0 || tc >= this.tilesW) break;

      this.clearTileFog(tr, tc);

      if (this.isTileOpaque(world, tr, tc) && (tr !== centerRow || tc !== centerCol)) {
        break;
      }
    }
  }

  public revealAroundTile(centerRow: number, centerCol: number, radius: number): void {
    if (!this.enabled || radius <= 0) return;
    for (let dr = -radius; dr <= radius; dr++) {
      for (let dc = -radius; dc <= radius; dc++) {
        this.clearTileFog(centerRow + dr, centerCol + dc);
      }
    }
  }

  public commitFrame(): void {
    if (!this.enabled || !this.texture) return;
    for (let r = 0; r < this.tilesH; r++) {
      const texRow = this.tilesH - 1 - r;
      for (let c = 0; c < this.tilesW; c++) {
        const val = this.fogValues[r * this.tilesW + c];
        const texIdx = (texRow * this.tilesW + c) * 4;
        this.texData[texIdx + 3] = Math.round(val * 255);
      }
    }
    this.texture.needsUpdate = true;
  }

  public getFogAtWorld(x: number, z: number): number {
    if (!this.enabled) return 0;
    const c = Math.floor((x - this.originX) / TILE_SIZE);
    const r = Math.floor((z - this.originZ) / TILE_SIZE);
    if (r < 0 || r >= this.tilesH || c < 0 || c >= this.tilesW) return 1.0;
    return this.fogValues[r * this.tilesW + c];
  }

  private clearTileFog(r: number, c: number): void {
    if (r < 0 || r >= this.tilesH || c < 0 || c >= this.tilesW) return;
    this.fogValues[r * this.tilesW + c] = 0.0;
  }

  private isTileOpaque(world: GridWorld, tr: number, tc: number): boolean {
    const baseSr = tr * SUB_DIV;
    const baseSc = tc * SUB_DIV;
    for (let sr = baseSr; sr < baseSr + SUB_DIV; sr++) {
      for (let sc = baseSc; sc < baseSc + SUB_DIV; sc++) {
        const cell = world.subGrid[sr]?.[sc];
        if (!cell || !cell.alive) continue;
        const def = world.getDef(cell.tileId);
        if (def.blocksBullets && !def.isBase) {
          return true;
        }
      }
    }
    return false;
  }

  public disposeMesh(): void {
    if (this.mesh) {
      this.scene.remove(this.mesh);
      this.mesh.geometry.dispose();
      (this.mesh.material as THREE.Material).dispose();
      this.mesh = null;
    }
    if (this.texture) {
      this.texture.dispose();
      this.texture = null;
    }
  }
}
