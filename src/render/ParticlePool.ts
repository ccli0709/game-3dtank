import * as THREE from 'three';

interface DebrisParticle {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  rot: THREE.Euler;
  rotVel: THREE.Vector3;
  scale: number;
  life: number;
  maxLife: number;
  color: THREE.Color;
}

interface BurstParticle {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  scale: number;
  grow: number;
  life: number;
  maxLife: number;
  color: THREE.Color;
}

interface FlashLight {
  light: THREE.PointLight;
  life: number;
  maxLife: number;
}

const MAX_DEBRIS = 220;
const MAX_BURSTS = 180;
const MAX_TREADS = 900;
const TREAD_LIFETIME = 8.5;
const MAX_LIGHTS = 8;

export class ParticlePool {
  private debrisMesh: THREE.InstancedMesh;
  private debris: DebrisParticle[] = [];

  private burstMesh: THREE.InstancedMesh;
  private bursts: BurstParticle[] = [];

  private treadMesh: THREE.InstancedMesh;
  private treadCursor = 0;
  private treadAges = new Float32Array(MAX_TREADS);
  private treadAlphaAttr: THREE.InstancedBufferAttribute;

  private lights: FlashLight[] = [];
  private dummy = new THREE.Object3D();

  constructor(scene: THREE.Scene) {
    // 1. Tumbling brick / metal debris
    const debrisGeo = new THREE.BoxGeometry(0.24, 0.16, 0.2);
    const debrisMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.85,
      metalness: 0.1,
    });
    this.debrisMesh = new THREE.InstancedMesh(debrisGeo, debrisMat, MAX_DEBRIS);
    this.debrisMesh.castShadow = true;
    this.debrisMesh.frustumCulled = false;
    scene.add(this.debrisMesh);

    for (let i = 0; i < MAX_DEBRIS; i++) {
      this.debris.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        rot: new THREE.Euler(),
        rotVel: new THREE.Vector3(),
        scale: 0,
        life: 0,
        maxLife: 1,
        color: new THREE.Color('#b84b2c'),
      });
      this.dummy.scale.set(0, 0, 0);
      this.dummy.updateMatrix();
      this.debrisMesh.setMatrixAt(i, this.dummy.matrix);
      this.debrisMesh.setColorAt(i, new THREE.Color('#b84b2c'));
    }

    // 2. Explosion / Smoke / Spark puffs
    const burstGeo = new THREE.DodecahedronGeometry(0.35, 0);
    const burstMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.9,
    });
    this.burstMesh = new THREE.InstancedMesh(burstGeo, burstMat, MAX_BURSTS);
    this.burstMesh.frustumCulled = false;
    scene.add(this.burstMesh);

    for (let i = 0; i < MAX_BURSTS; i++) {
      this.bursts.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        scale: 0,
        grow: 1,
        life: 0,
        maxLife: 0.4,
        color: new THREE.Color('#ff8822'),
      });
      this.dummy.scale.set(0, 0, 0);
      this.dummy.updateMatrix();
      this.burstMesh.setMatrixAt(i, this.dummy.matrix);
      this.burstMesh.setColorAt(i, new THREE.Color('#ff8822'));
    }

    // 3. Persistent Tank Tread Marks (Ring Buffer with smooth time fade)
    const treadGeo = new THREE.PlaneGeometry(0.3, 0.24);
    treadGeo.rotateX(-Math.PI / 2);
    this.treadAlphaAttr = new THREE.InstancedBufferAttribute(
      new Float32Array(MAX_TREADS),
      1
    );
    this.treadAlphaAttr.setUsage(THREE.DynamicDrawUsage);
    treadGeo.setAttribute('aAlpha', this.treadAlphaAttr);

    const treadMat = new THREE.MeshBasicMaterial({
      color: '#3a2918',
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    });
    treadMat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          '#include <common>\nattribute float aAlpha;\nvarying float vAlpha;'
        )
        .replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nvAlpha = aAlpha;'
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          '#include <common>\nvarying float vAlpha;'
        )
        .replace(
          '#include <color_fragment>',
          '#include <color_fragment>\ndiffuseColor.a *= vAlpha;'
        );
    };
    this.treadMesh = new THREE.InstancedMesh(treadGeo, treadMat, MAX_TREADS);
    this.treadMesh.frustumCulled = false;
    scene.add(this.treadMesh);

    for (let i = 0; i < MAX_TREADS; i++) {
      this.dummy.scale.set(0, 0, 0);
      this.dummy.updateMatrix();
      this.treadMesh.setMatrixAt(i, this.dummy.matrix);
      this.treadAlphaAttr.setX(i, 0);
    }

    // 4. Pooled PointLights for muzzle flashes & explosions
    for (let i = 0; i < MAX_LIGHTS; i++) {
      const light = new THREE.PointLight('#ffaa44', 0, 7.5, 2);
      light.position.set(0, -10, 0);
      scene.add(light);
      this.lights.push({ light, life: 0, maxLife: 0.15 });
    }
  }

  public spawnDebris(
    x: number,
    y: number,
    z: number,
    colorHex: string,
    count = 10
  ): void {
    let spawned = 0;
    for (let i = 0; i < MAX_DEBRIS && spawned < count; i++) {
      const p = this.debris[i];
      if (!p.active) {
        p.active = true;
        p.pos.set(
          x + (Math.random() - 0.5) * 0.6,
          y + Math.random() * 0.5,
          z + (Math.random() - 0.5) * 0.6
        );
        const angle = Math.random() * Math.PI * 2;
        const speed = 2.5 + Math.random() * 5.5;
        p.vel.set(
          Math.cos(angle) * speed,
          3.5 + Math.random() * 5.0,
          Math.sin(angle) * speed
        );
        p.rot.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
        p.rotVel.set(
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 14
        );
        p.scale = 0.7 + Math.random() * 0.7;
        p.maxLife = 0.65 + Math.random() * 0.45;
        p.life = p.maxLife;
        p.color.set(colorHex);
        spawned++;
      }
    }
  }

  public spawnExplosion(x: number, y: number, z: number, big = false): void {
    const count = big ? 18 : 8;
    let spawned = 0;
    for (let i = 0; i < MAX_BURSTS && spawned < count; i++) {
      const b = this.bursts[i];
      if (!b.active) {
        b.active = true;
        b.pos.set(
          x + (Math.random() - 0.5) * (big ? 0.8 : 0.35),
          y + Math.random() * 0.4,
          z + (Math.random() - 0.5) * (big ? 0.8 : 0.35)
        );
        const angle = Math.random() * Math.PI * 2;
        const spd = (big ? 3.5 : 1.8) * Math.random();
        b.vel.set(Math.cos(angle) * spd, 1.2 + Math.random() * 2.5, Math.sin(angle) * spd);
        b.scale = big ? 0.85 : 0.45;
        b.grow = big ? 2.4 : 1.4;
        b.maxLife = (big ? 0.55 : 0.32) + Math.random() * 0.2;
        b.life = b.maxLife;
        const isSmoke = spawned % 3 === 0;
        b.color.set(isSmoke ? '#4b4540' : spawned % 2 === 0 ? '#ff6a1a' : '#ffd24c');
        spawned++;
      }
    }

    this.spawnFlash(x, y + 0.6, z, big ? 12 : 6, big ? 0.28 : 0.14, '#ff8833');
  }

  public spawnMuzzleFlash(x: number, y: number, z: number): void {
    this.spawnFlash(x, y, z, 7, 0.08, '#ffbb44');
    let spawned = 0;
    for (let i = 0; i < MAX_BURSTS && spawned < 3; i++) {
      const b = this.bursts[i];
      if (!b.active) {
        b.active = true;
        b.pos.set(x, y, z);
        b.vel.set((Math.random() - 0.5) * 1.2, 0.6, (Math.random() - 0.5) * 1.2);
        b.scale = 0.38;
        b.grow = 0.8;
        b.maxLife = 0.12;
        b.life = 0.12;
        b.color.set('#ffe066');
        spawned++;
      }
    }
  }

  public spawnTreadPair(x: number, z: number, yaw: number): void {
    const cos = Math.cos(yaw);
    const sin = Math.sin(yaw);
    const offset = 0.56;

    // Left and right track offsets perpendicular to heading
    const tracks = [
      [x + cos * offset, z - sin * offset],
      [x - cos * offset, z + sin * offset],
    ];

    for (const [tx, tz] of tracks) {
      const idx = this.treadCursor;
      this.treadCursor = (this.treadCursor + 1) % MAX_TREADS;
      this.dummy.position.set(tx, 0.032, tz);
      this.dummy.rotation.set(0, yaw, 0);
      this.dummy.scale.set(1, 1, 1);
      this.dummy.updateMatrix();
      this.treadMesh.setMatrixAt(idx, this.dummy.matrix);
      this.treadAges[idx] = TREAD_LIFETIME;
      this.treadAlphaAttr.setX(idx, 1.0);
    }
    this.treadMesh.instanceMatrix.needsUpdate = true;
    this.treadAlphaAttr.needsUpdate = true;
  }

  public clearTreads(): void {
    this.dummy.scale.set(0, 0, 0);
    this.dummy.updateMatrix();
    for (let i = 0; i < MAX_TREADS; i++) {
      this.treadMesh.setMatrixAt(i, this.dummy.matrix);
      this.treadAges[i] = 0;
      this.treadAlphaAttr.setX(i, 0);
    }
    this.treadMesh.instanceMatrix.needsUpdate = true;
    this.treadAlphaAttr.needsUpdate = true;
    this.treadCursor = 0;
  }

  private spawnFlash(
    x: number,
    y: number,
    z: number,
    intensity: number,
    duration: number,
    color: string
  ): void {
    let slot = this.lights.find((l) => l.life <= 0);
    if (!slot) slot = this.lights[0];
    slot.light.position.set(x, y, z);
    slot.light.color.set(color);
    slot.light.intensity = intensity;
    slot.maxLife = duration;
    slot.life = duration;
  }

  public update(dt: number): void {
    let debrisDirty = false;
    for (let i = 0; i < MAX_DEBRIS; i++) {
      const p = this.debris[i];
      if (!p.active) continue;
      debrisDirty = true;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        this.dummy.scale.set(0, 0, 0);
        this.dummy.updateMatrix();
        this.debrisMesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      }

      p.vel.y -= 18 * dt;
      p.pos.addScaledVector(p.vel, dt);
      if (p.pos.y < 0.08) {
        p.pos.y = 0.08;
        p.vel.y *= -0.35;
        p.vel.x *= 0.65;
        p.vel.z *= 0.65;
      }
      p.rot.x += p.rotVel.x * dt;
      p.rot.y += p.rotVel.y * dt;
      p.rot.z += p.rotVel.z * dt;

      const s = p.scale * Math.min(1, p.life / (p.maxLife * 0.35));
      this.dummy.position.copy(p.pos);
      this.dummy.rotation.copy(p.rot);
      this.dummy.scale.set(s, s, s);
      this.dummy.updateMatrix();
      this.debrisMesh.setMatrixAt(i, this.dummy.matrix);
      this.debrisMesh.setColorAt(i, p.color);
    }
    if (debrisDirty) {
      this.debrisMesh.instanceMatrix.needsUpdate = true;
      if (this.debrisMesh.instanceColor) this.debrisMesh.instanceColor.needsUpdate = true;
    }

    let burstsDirty = false;
    for (let i = 0; i < MAX_BURSTS; i++) {
      const b = this.bursts[i];
      if (!b.active) continue;
      burstsDirty = true;
      b.life -= dt;
      if (b.life <= 0) {
        b.active = false;
        this.dummy.scale.set(0, 0, 0);
        this.dummy.updateMatrix();
        this.burstMesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      }

      b.pos.addScaledVector(b.vel, dt);
      const t = 1 - b.life / b.maxLife;
      const s = (b.scale + b.grow * t) * (1 - t * 0.7);
      this.dummy.position.copy(b.pos);
      this.dummy.rotation.set(t * 2, t * 3, 0);
      this.dummy.scale.set(s, s, s);
      this.dummy.updateMatrix();
      this.burstMesh.setMatrixAt(i, this.dummy.matrix);
      this.burstMesh.setColorAt(i, b.color);
    }
    if (burstsDirty) {
      this.burstMesh.instanceMatrix.needsUpdate = true;
      if (this.burstMesh.instanceColor) this.burstMesh.instanceColor.needsUpdate = true;
    }

    let treadsDirty = false;
    for (let i = 0; i < MAX_TREADS; i++) {
      if (this.treadAges[i] > 0) {
        this.treadAges[i] = Math.max(0, this.treadAges[i] - dt);
        this.treadAlphaAttr.setX(i, this.treadAges[i] / TREAD_LIFETIME);
        treadsDirty = true;
      }
    }
    if (treadsDirty) {
      this.treadAlphaAttr.needsUpdate = true;
    }

    for (const fl of this.lights) {
      if (fl.life > 0) {
        fl.life -= dt;
        if (fl.life <= 0) {
          fl.light.intensity = 0;
          fl.light.position.y = -10;
        } else {
          fl.light.intensity *= 0.85;
        }
      }
    }
  }
}
