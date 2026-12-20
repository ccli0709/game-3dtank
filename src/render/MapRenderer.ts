import * as THREE from 'three';
import { GridWorld, SUB_DIV, SUB_SIZE, TILE_SIZE } from '../core/physics/GridWorld';
import type { CustomTextureAsset, TileDefinition } from '../types/game';
import { getBumpTexture, loadCustomTexture } from './ProceduralTextures';

export class MapRenderer {
  private group = new THREE.Group();
  private wallMeshes = new Map<string, THREE.InstancedMesh>();
  private bushEntries: { mesh: THREE.Mesh; x: number; z: number; tr: number; tc: number }[] = [];
  private waterMeshes: THREE.Mesh[] = [];
  private eagleMesh: THREE.Mesh | null = null;
  private baseLights: THREE.PointLight[] = [];
  private dummy = new THREE.Object3D();

  constructor(scene: THREE.Scene) {
    scene.add(this.group);
  }

  public build(
    world: GridWorld,
    tileMap: Record<string, TileDefinition>,
    customTextures: CustomTextureAsset[]
  ): void {
    this.clear();

    const totalW = world.tilesW * TILE_SIZE;
    const totalH = world.tilesH * TILE_SIZE;

    // 1. Ground Floor
    const groundDef = tileMap['empty'];
    const groundTex = loadCustomTexture(
      groundDef?.visual.diffuseTextureId,
      customTextures,
      'empty'
    );
    groundTex.repeat.set(world.tilesW, world.tilesH);
    const floorGeo = new THREE.PlaneGeometry(totalW + 4, totalH + 4);
    floorGeo.rotateX(-Math.PI / 2);
    const floorMat = new THREE.MeshStandardMaterial({
      map: groundTex,
      bumpMap: groundDef?.visual.diffuseTextureId ? undefined : getBumpTexture('empty'),
      bumpScale: 0.07,
      color: groundDef?.visual.diffuseTextureId
        ? '#ffffff'
        : groundDef?.visual.colorTint ?? '#e6cfa8',
      roughness: groundDef?.visual.roughness ?? 0.9,
      metalness: groundDef?.visual.metalness ?? 0.03,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.receiveShadow = true;
    this.group.add(floor);

    // 2. Outer Perimeter Stone Border (like reference diorama)
    this.buildPerimeterWalls(totalW, totalH);

    // 3. Group sub-cells by tileId for InstancedMesh rendering
    const wallBuckets = new Map<string, { sr: number; sc: number }[]>();

    for (let sr = 0; sr < world.subH; sr++) {
      for (let sc = 0; sc < world.subW; sc++) {
        const cell = world.subGrid[sr][sc];
        if (!cell.alive || cell.tileId === 'empty') continue;
        const def = world.getDef(cell.tileId);

        if (def.isBase) continue; // Base rendered as special hero 3D model

        if (def.category === 'cover') {
          // Render cover (bushes) at tile granularity (even sr/sc) for lush clusters
          if (sr % SUB_DIV === 0 && sc % SUB_DIV === 0) {
            const tr = sr / SUB_DIV;
            const tc = sc / SUB_DIV;
            const pos = world.tileToWorld(tr, tc);
            this.spawnBushCluster(pos.x, pos.z, tr, tc, def, customTextures);
          }
          continue;
        }

        if (def.category === 'hazard') {
          if (sr % SUB_DIV === 0 && sc % SUB_DIV === 0) {
            const pos = world.tileToWorld(sr / SUB_DIV, sc / SUB_DIV);
            this.spawnWaterTile(pos.x, pos.z, def, customTextures);
          }
          continue;
        }

        if (def.category === 'ground') {
          if (sr % SUB_DIV === 0 && sc % SUB_DIV === 0) {
            const pos = world.tileToWorld(sr / SUB_DIV, sc / SUB_DIV);
            this.spawnGroundOverlay(pos.x, pos.z, def, customTextures);
          }
          continue;
        }

        // Walls (brick, steel, custom walls) -> InstancedMesh per tileId
        const list = wallBuckets.get(cell.tileId) ?? [];
        list.push({ sr, sc });
        wallBuckets.set(cell.tileId, list);
      }
    }

    // Create InstancedMesh for each wall type (max capacity = subW * subH to allow Shovel fortification)
    const maxInstances = world.subW * world.subH;
    const allWallIds = new Set<string>([
      ...wallBuckets.keys(),
      'brick',
      'steel',
    ]);

    for (const tileId of allWallIds) {
      const def = world.getDef(tileId);
      if (def.category !== 'wall') continue;

      const h = Math.max(0.2, def.visual.height);
      const geo = new THREE.BoxGeometry(SUB_SIZE * 0.96, h, SUB_SIZE * 0.96);
      const tex = loadCustomTexture(
        def.visual.diffuseTextureId,
        customTextures,
        tileId
      );
      const mat = new THREE.MeshStandardMaterial({
        map: tex,
        bumpMap: def.visual.diffuseTextureId ? undefined : getBumpTexture(tileId),
        bumpScale: 0.06,
        color: def.visual.diffuseTextureId ? '#ffffff' : def.visual.colorTint,
        roughness: def.visual.roughness,
        metalness: def.visual.metalness,
      });

      const inst = new THREE.InstancedMesh(geo, mat, maxInstances);
      inst.castShadow = true;
      inst.receiveShadow = true;
      inst.frustumCulled = false;
      this.group.add(inst);
      this.wallMeshes.set(tileId, inst);
    }

    this.syncWalls(world);

    // 4. Eagle Base Bunker
    const basePos = world.tileToWorld(world.basePos[0], world.basePos[1]);
    this.buildEagleBase(basePos.x, basePos.z, world.baseAlive);
  }

  public syncWalls(world: GridWorld): void {
    // Reset all wall instances to 0 scale, then populate active ones
    const counters = new Map<string, number>();
    for (const [id, mesh] of this.wallMeshes) {
      counters.set(id, 0);
      this.dummy.scale.set(0, 0, 0);
      this.dummy.updateMatrix();
      for (let i = 0; i < mesh.count; i++) {
        mesh.setMatrixAt(i, this.dummy.matrix);
      }
    }

    for (let sr = 0; sr < world.subH; sr++) {
      for (let sc = 0; sc < world.subW; sc++) {
        const cell = world.subGrid[sr][sc];
        if (!cell.alive) continue;
        const mesh = this.wallMeshes.get(cell.tileId);
        if (!mesh) continue;

        const def = world.getDef(cell.tileId);
        const h = Math.max(0.2, def.visual.height);
        const pos = world.subToWorld(sr, sc);
        const idx = counters.get(cell.tileId) ?? 0;

        this.dummy.position.set(pos.x, h * 0.5, pos.z);
        this.dummy.rotation.set(0, 0, 0);
        this.dummy.scale.set(1, 1, 1);
        this.dummy.updateMatrix();
        mesh.setMatrixAt(idx, this.dummy.matrix);
        counters.set(cell.tileId, idx + 1);
      }
    }

    for (const mesh of this.wallMeshes.values()) {
      mesh.instanceMatrix.needsUpdate = true;
    }

    // Update Eagle Base state
    if (this.eagleMesh && !world.baseAlive) {
      this.eagleMesh.visible = false;
      for (const l of this.baseLights) l.intensity = 0;
    }
  }

  private buildPerimeterWalls(totalW: number, totalH: number): void {
    const stoneMat = new THREE.MeshStandardMaterial({
      color: '#4a4642',
      roughness: 0.9,
      metalness: 0.1,
    });
    const thickness = 1.1;
    const height = 1.8;

    const topGeo = new THREE.BoxGeometry(totalW + thickness * 2, height, thickness);
    const sideGeo = new THREE.BoxGeometry(thickness, height, totalH);

    const top = new THREE.Mesh(topGeo, stoneMat);
    top.position.set(0, height * 0.5, -totalH * 0.5 - thickness * 0.5);
    top.castShadow = true;
    top.receiveShadow = true;

    const bottom = new THREE.Mesh(topGeo, stoneMat);
    bottom.position.set(0, height * 0.5, totalH * 0.5 + thickness * 0.5);
    bottom.castShadow = true;
    bottom.receiveShadow = true;

    const left = new THREE.Mesh(sideGeo, stoneMat);
    left.position.set(-totalW * 0.5 - thickness * 0.5, height * 0.5, 0);
    left.castShadow = true;
    left.receiveShadow = true;

    const right = new THREE.Mesh(sideGeo, stoneMat);
    right.position.set(totalW * 0.5 + thickness * 0.5, height * 0.5, 0);
    right.castShadow = true;
    right.receiveShadow = true;

    this.group.add(top, bottom, left, right);
  }

  private spawnBushCluster(
    x: number,
    z: number,
    tr: number,
    tc: number,
    def: TileDefinition,
    customTextures: CustomTextureAsset[]
  ): void {
    const tex = loadCustomTexture(
      def.visual.diffuseTextureId,
      customTextures,
      'bush'
    );
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      color: def.visual.diffuseTextureId ? '#ffffff' : def.visual.colorTint,
      roughness: def.visual.roughness,
      metalness: def.visual.metalness,
      transparent: true,
      opacity: def.visual.opacity ?? 0.92,
    });
    const geo = new THREE.BoxGeometry(TILE_SIZE * 0.94, def.visual.height, TILE_SIZE * 0.94);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, def.visual.height * 0.5, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.group.add(mesh);
    this.bushEntries.push({ mesh, x, z, tr, tc });
  }

  public removeCoverAt(tr: number, tc: number): void {
    for (let i = this.bushEntries.length - 1; i >= 0; i--) {
      const entry = this.bushEntries[i];
      if (entry.tr === tr && entry.tc === tc) {
        this.group.remove(entry.mesh);
        entry.mesh.geometry.dispose();
        (entry.mesh.material as THREE.Material).dispose();
        this.bushEntries.splice(i, 1);
      }
    }
  }

  private spawnWaterTile(
    x: number,
    z: number,
    def: TileDefinition,
    customTextures: CustomTextureAsset[]
  ): void {
    const tex = loadCustomTexture(
      def.visual.diffuseTextureId,
      customTextures,
      'water'
    );
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      color: def.visual.diffuseTextureId ? '#ffffff' : def.visual.colorTint,
      roughness: def.visual.roughness,
      metalness: def.visual.metalness,
      transparent: true,
      opacity: def.visual.opacity ?? 0.85,
    });
    const geo = new THREE.PlaneGeometry(TILE_SIZE, TILE_SIZE);
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, 0.03, z);
    mesh.receiveShadow = true;
    this.group.add(mesh);
    this.waterMeshes.push(mesh);
  }

  private spawnGroundOverlay(
    x: number,
    z: number,
    def: TileDefinition,
    customTextures: CustomTextureAsset[]
  ): void {
    const tex = loadCustomTexture(
      def.visual.diffuseTextureId,
      customTextures,
      def.id
    );
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      color: def.visual.diffuseTextureId ? '#ffffff' : def.visual.colorTint,
      roughness: def.visual.roughness,
      metalness: def.visual.metalness,
    });
    const geo = new THREE.PlaneGeometry(TILE_SIZE, TILE_SIZE);
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, 0.02, z);
    mesh.receiveShadow = true;
    this.group.add(mesh);
  }

  private buildEagleBase(x: number, z: number, alive: boolean): void {
    const g = new THREE.Group();
    g.position.set(x, 0, z);

    const stoneMat = new THREE.MeshStandardMaterial({
      color: '#575b61',
      roughness: 0.75,
      metalness: 0.25,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: '#f2c14e',
      roughness: 0.3,
      metalness: 0.8,
      emissive: '#aa7711',
      emissiveIntensity: 0.25,
    });
    const lanternMat = new THREE.MeshStandardMaterial({
      color: '#ffe28a',
      emissive: '#ffaa22',
      emissiveIntensity: 1.5,
    });

    // Pedestal
    const baseBox = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.7, 1.85), stoneMat);
    baseBox.position.y = 0.35;
    baseBox.castShadow = true;
    baseBox.receiveShadow = true;
    g.add(baseBox);

    // Eagle Statue (wings + body + head)
    const eagleGroup = new THREE.Group();
    eagleGroup.position.set(0, 1.15, 0);
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.65, 0.45), goldMat);
    const wings = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.35, 0.22), goldMat);
    wings.position.y = 0.12;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 0.35), goldMat);
    head.position.set(0, 0.42, 0.08);
    eagleGroup.add(body, wings, head);
    eagleGroup.visible = alive;
    this.eagleMesh = body;
    // Hide entire eagleGroup when destroyed
    this.eagleMesh = eagleGroup as unknown as THREE.Mesh;
    g.add(eagleGroup);

    // Two warm glowing lanterns like the reference image
    const lanternGeo = new THREE.BoxGeometry(0.24, 0.3, 0.24);
    const l1 = new THREE.Mesh(lanternGeo, lanternMat);
    l1.position.set(-0.72, 0.85, 0.72);
    const l2 = new THREE.Mesh(lanternGeo, lanternMat);
    l2.position.set(0.72, 0.85, 0.72);
    g.add(l1, l2);

    const pLight = new THREE.PointLight('#ffaa33', alive ? 3.5 : 0, 5.5, 2);
    pLight.position.set(0, 1.3, 0.8);
    g.add(pLight);
    this.baseLights = [pLight];

    this.group.add(g);
  }

  public update(
    time: number,
    tankPositions: { x: number; z: number }[]
  ): void {
    // Animate water UV offset
    for (const wm of this.waterMeshes) {
      const mat = wm.material as THREE.MeshStandardMaterial;
      if (mat.map) {
        mat.map.offset.x = Math.sin(time * 0.4) * 0.08;
        mat.map.offset.y = (time * 0.06) % 1;
      }
    }

    // Smooth bush transparency when any tank is inside
    for (const entry of this.bushEntries) {
      const mat = entry.mesh.material as THREE.MeshStandardMaterial;
      let occupied = false;
      for (const tp of tankPositions) {
        if (Math.abs(tp.x - entry.x) < 1.3 && Math.abs(tp.z - entry.z) < 1.3) {
          occupied = true;
          break;
        }
      }
      const targetOpacity = occupied ? 0.35 : 0.92;
      mat.opacity += (targetOpacity - mat.opacity) * 0.18;
    }
  }

  public clear(): void {
    while (this.group.children.length > 0) {
      const child = this.group.children[0];
      this.group.remove(child);
    }
    this.wallMeshes.clear();
    this.bushEntries = [];
    this.waterMeshes = [];
    this.eagleMesh = null;
    this.baseLights = [];
  }
}
