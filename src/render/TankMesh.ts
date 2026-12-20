import * as THREE from 'three';

export interface TankVisualRig {
  root: THREE.Group;
  hull: THREE.Group;
  turret: THREE.Group;
  muzzlePoint: THREE.Object3D;
  shieldMesh: THREE.Mesh;
  hullMat: THREE.MeshStandardMaterial;
  turretMat: THREE.MeshStandardMaterial;
  barrelMesh: THREE.Mesh;
}

export function createTankRig(primaryColor: string, isPlayer = false): TankVisualRig {
  const root = new THREE.Group();
  const hull = new THREE.Group();
  const turret = new THREE.Group();

  const hullMat = new THREE.MeshStandardMaterial({
    color: primaryColor,
    roughness: 0.42,
    metalness: 0.45,
  });

  const turretMat = new THREE.MeshStandardMaterial({
    color: primaryColor,
    roughness: 0.36,
    metalness: 0.52,
  });

  const treadMat = new THREE.MeshStandardMaterial({
    color: '#222428',
    roughness: 0.85,
    metalness: 0.25,
  });

  const gunMetalMat = new THREE.MeshStandardMaterial({
    color: '#3a4046',
    roughness: 0.3,
    metalness: 0.8,
  });

  // Left & Right Treads
  const treadGeo = new THREE.BoxGeometry(0.32, 0.42, 1.48);
  const leftTread = new THREE.Mesh(treadGeo, treadMat);
  leftTread.position.set(-0.56, 0.24, 0);
  leftTread.castShadow = true;
  leftTread.receiveShadow = true;

  const rightTread = new THREE.Mesh(treadGeo, treadMat);
  rightTread.position.set(0.56, 0.24, 0);
  rightTread.castShadow = true;
  rightTread.receiveShadow = true;

  hull.add(leftTread, rightTread);

  // Main Chassis
  const chassisGeo = new THREE.BoxGeometry(0.92, 0.4, 1.28);
  const chassis = new THREE.Mesh(chassisGeo, hullMat);
  chassis.position.set(0, 0.36, 0);
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  hull.add(chassis);

  // Sloped front glacis plate
  const glacisGeo = new THREE.BoxGeometry(0.86, 0.2, 0.3);
  const glacis = new THREE.Mesh(glacisGeo, hullMat);
  glacis.position.set(0, 0.42, 0.56);
  glacis.rotation.x = 0.45;
  glacis.castShadow = true;
  hull.add(glacis);

  // Rear engine deck vents
  const deckGeo = new THREE.BoxGeometry(0.7, 0.08, 0.34);
  const deck = new THREE.Mesh(deckGeo, gunMetalMat);
  deck.position.set(0, 0.57, -0.38);
  hull.add(deck);

  // Headlights for player or front indicator
  if (isPlayer) {
    const lightMat = new THREE.MeshStandardMaterial({
      color: '#fff6cc',
      emissive: '#ffdd77',
      emissiveIntensity: 0.9,
    });
    const lampGeo = new THREE.BoxGeometry(0.12, 0.1, 0.06);
    const l1 = new THREE.Mesh(lampGeo, lightMat);
    l1.position.set(-0.3, 0.46, 0.64);
    const l2 = new THREE.Mesh(lampGeo, lightMat);
    l2.position.set(0.3, 0.46, 0.64);
    hull.add(l1, l2);
  }

  // Turret Base
  turret.position.set(0, 0.66, 0.02);

  const turretBodyGeo = new THREE.BoxGeometry(0.74, 0.34, 0.78);
  const turretBody = new THREE.Mesh(turretBodyGeo, turretMat);
  turretBody.castShadow = true;
  turretBody.receiveShadow = true;
  turret.add(turretBody);

  // Commander Cupola
  const cupolaGeo = new THREE.CylinderGeometry(0.18, 0.2, 0.12, 12);
  const cupola = new THREE.Mesh(cupolaGeo, turretMat);
  cupola.position.set(-0.14, 0.2, -0.1);
  cupola.castShadow = true;
  turret.add(cupola);

  // Main Gun Barrel (points along +Z in local space)
  const barrelGeo = new THREE.CylinderGeometry(0.065, 0.085, 0.92, 10);
  barrelGeo.rotateX(Math.PI / 2);
  const barrelMesh = new THREE.Mesh(barrelGeo, gunMetalMat);
  barrelMesh.position.set(0, 0.02, 0.68);
  barrelMesh.castShadow = true;
  turret.add(barrelMesh);

  // Muzzle Brake
  const brakeGeo = new THREE.CylinderGeometry(0.095, 0.095, 0.14, 10);
  brakeGeo.rotateX(Math.PI / 2);
  const brake = new THREE.Mesh(brakeGeo, gunMetalMat);
  brake.position.set(0, 0.02, 1.12);
  turret.add(brake);

  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.position.set(0, 0.02, 1.2);
  turret.add(muzzlePoint);

  // Energy Shield Dome
  const shieldGeo = new THREE.SphereGeometry(1.05, 18, 14);
  const shieldMat = new THREE.MeshBasicMaterial({
    color: '#38bdf8',
    transparent: true,
    opacity: 0.28,
    wireframe: true,
  });
  const shieldMesh = new THREE.Mesh(shieldGeo, shieldMat);
  shieldMesh.position.y = 0.5;
  shieldMesh.visible = false;

  root.add(hull, turret, shieldMesh);

  return {
    root,
    hull,
    turret,
    muzzlePoint,
    shieldMesh,
    hullMat,
    turretMat,
    barrelMesh,
  };
}
