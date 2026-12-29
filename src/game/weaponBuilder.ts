import * as THREE from 'three';
import type { WeaponId } from '../../shared/types';

export interface WeaponViewModel {
  root: THREE.Group;
  muzzlePoint: THREE.Object3D;
  muzzleFlash: THREE.Mesh;
  setWeapon: (weapon: WeaponId) => void;
  triggerFlash: (weapon: WeaponId) => void;
  update: (dt: number) => void;
  dispose: () => void;
}

export function buildWeaponViewModel(gunMetalBump?: THREE.Texture): WeaponViewModel {
  const disposables: Array<{ dispose: () => void }> = [];
  const geo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const mat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };

  const root = new THREE.Group();

  const matteSteel = mat(
    new THREE.MeshStandardMaterial({
      color: 0x1c2026,
      roughness: 0.34,
      metalness: 0.86,
      bumpMap: gunMetalBump ?? null,
      bumpScale: 0.008,
    })
  );
  const darkPolymer = mat(
    new THREE.MeshStandardMaterial({
      color: 0x111317,
      roughness: 0.62,
      metalness: 0.22,
    })
  );
  const chromeSteel = mat(
    new THREE.MeshStandardMaterial({
      color: 0xcfd6df,
      roughness: 0.14,
      metalness: 0.96,
    })
  );
  const brassMat = mat(
    new THREE.MeshStandardMaterial({
      color: 0xd4aa55,
      roughness: 0.26,
      metalness: 0.9,
    })
  );
  const walnutMat = mat(
    new THREE.MeshStandardMaterial({
      color: 0x4b2615,
      roughness: 0.44,
      metalness: 0.08,
    })
  );
  const tritiumMat = mat(
    new THREE.MeshStandardMaterial({
      color: 0x48f5a8,
      emissive: 0x2de090,
      emissiveIntensity: 1.5,
      roughness: 0.2,
    })
  );

  // ================= 1. SILENCED 9MM PISTOL =================
  const pistolGroup = new THREE.Group();
  // Grip angled ergonomically inside hand
  const pGrip = new THREE.Mesh(geo(new THREE.BoxGeometry(0.032, 0.115, 0.044)), walnutMat);
  pGrip.position.set(0, -0.055, -0.015);
  pGrip.rotation.x = 0.24;
  pistolGroup.add(pGrip);

  const pFrame = new THREE.Mesh(geo(new THREE.BoxGeometry(0.03, 0.032, 0.17)), darkPolymer);
  pFrame.position.set(0, 0.006, 0.048);
  pistolGroup.add(pFrame);

  const pSlide = new THREE.Mesh(geo(new THREE.BoxGeometry(0.032, 0.03, 0.175)), matteSteel);
  pSlide.position.set(0, 0.03, 0.05);
  pistolGroup.add(pSlide);

  // Ejection port accent
  const pPort = new THREE.Mesh(geo(new THREE.BoxGeometry(0.033, 0.012, 0.035)), chromeSteel);
  pPort.position.set(0, 0.034, 0.035);
  pistolGroup.add(pPort);

  // Trigger & guard
  const pGuard = new THREE.Mesh(geo(new THREE.TorusGeometry(0.017, 0.0035, 6, 12)), darkPolymer);
  pGuard.rotation.y = Math.PI / 2;
  pGuard.position.set(0, -0.02, 0.032);
  pistolGroup.add(pGuard);

  const pTrigger = new THREE.Mesh(geo(new THREE.BoxGeometry(0.006, 0.018, 0.008)), brassMat);
  pTrigger.position.set(0, -0.018, 0.028);
  pTrigger.rotation.x = -0.3;
  pistolGroup.add(pTrigger);

  // Iron sights with tritium dots
  const pRearSight = new THREE.Mesh(geo(new THREE.BoxGeometry(0.02, 0.008, 0.012)), tritiumMat);
  pRearSight.position.set(0, 0.048, -0.028);
  const pFrontSight = new THREE.Mesh(geo(new THREE.BoxGeometry(0.006, 0.009, 0.01)), tritiumMat);
  pFrontSight.position.set(0, 0.048, 0.125);
  pistolGroup.add(pRearSight, pFrontSight);

  // Fluted Suppressor
  const pSupp = new THREE.Mesh(geo(new THREE.CylinderGeometry(0.017, 0.017, 0.145, 14)), matteSteel);
  pSupp.rotation.x = Math.PI / 2;
  pSupp.position.set(0, 0.028, 0.205);
  pistolGroup.add(pSupp);

  const pSuppRing = new THREE.Mesh(geo(new THREE.CylinderGeometry(0.0185, 0.0185, 0.014, 14)), brassMat);
  pSuppRing.rotation.x = Math.PI / 2;
  pSuppRing.position.set(0, 0.028, 0.142);
  pistolGroup.add(pSuppRing);

  // ================= 2. CHICAGO TOMMY M1928 SMG =================
  const smgGroup = new THREE.Group();
  const sReceiver = new THREE.Mesh(geo(new THREE.BoxGeometry(0.048, 0.068, 0.29)), matteSteel);
  sReceiver.position.set(0, 0.026, 0.06);
  smgGroup.add(sReceiver);

  const sBolt = new THREE.Mesh(geo(new THREE.CylinderGeometry(0.008, 0.008, 0.026, 8)), brassMat);
  sBolt.position.set(0, 0.068, 0.04);
  smgGroup.add(sBolt);

  // Rear walnut buttstock
  const sStock = new THREE.Mesh(geo(new THREE.BoxGeometry(0.038, 0.088, 0.21)), walnutMat);
  sStock.position.set(0, -0.015, -0.175);
  sStock.rotation.x = 0.14;
  smgGroup.add(sStock);

  // Pistol grip + vertical Tommy foregrip
  const sRearGrip = new THREE.Mesh(geo(new THREE.BoxGeometry(0.034, 0.115, 0.042)), walnutMat);
  sRearGrip.position.set(0, -0.048, -0.012);
  sRearGrip.rotation.x = 0.22;
  smgGroup.add(sRearGrip);

  const sForeGrip = new THREE.Mesh(geo(new THREE.CylinderGeometry(0.017, 0.021, 0.11, 10)), walnutMat);
  sForeGrip.position.set(0, -0.048, 0.24);
  sForeGrip.rotation.x = -0.12;
  smgGroup.add(sForeGrip);

  // Finned barrel + Cutts compensator
  const sBarrel = new THREE.Mesh(geo(new THREE.CylinderGeometry(0.013, 0.015, 0.24, 12)), matteSteel);
  sBarrel.rotation.x = Math.PI / 2;
  sBarrel.position.set(0, 0.032, 0.31);
  smgGroup.add(sBarrel);

  for (let f = 0; f < 5; f++) {
    const fin = new THREE.Mesh(geo(new THREE.CylinderGeometry(0.018, 0.018, 0.008, 12)), matteSteel);
    fin.rotation.x = Math.PI / 2;
    fin.position.set(0, 0.032, 0.23 + f * 0.022);
    smgGroup.add(fin);
  }

  const sComp = new THREE.Mesh(geo(new THREE.CylinderGeometry(0.017, 0.015, 0.055, 12)), chromeSteel);
  sComp.rotation.x = Math.PI / 2;
  sComp.position.set(0, 0.032, 0.435);
  smgGroup.add(sComp);

  // Iconic 50-Round Drum Magazine
  const sDrum = new THREE.Mesh(geo(new THREE.CylinderGeometry(0.082, 0.082, 0.046, 20)), matteSteel);
  sDrum.rotation.x = Math.PI / 2;
  sDrum.position.set(0, -0.055, 0.115);
  smgGroup.add(sDrum);

  const sDrumHub = new THREE.Mesh(geo(new THREE.CylinderGeometry(0.022, 0.022, 0.052, 12)), brassMat);
  sDrumHub.rotation.x = Math.PI / 2;
  sDrumHub.position.set(0, -0.055, 0.115);
  smgGroup.add(sDrumHub);

  // ================= 3. STILETTO SWITCHBLADE =================
  const bladeGroup = new THREE.Group();
  const bHandle = new THREE.Mesh(geo(new THREE.BoxGeometry(0.024, 0.028, 0.125)), walnutMat);
  bHandle.position.set(0, 0, -0.01);
  bladeGroup.add(bHandle);

  const bGuard = new THREE.Mesh(geo(new THREE.BoxGeometry(0.058, 0.016, 0.014)), brassMat);
  bGuard.position.set(0, 0, 0.058);
  bladeGroup.add(bGuard);

  const bBlade = new THREE.Mesh(geo(new THREE.ConeGeometry(0.014, 0.175, 4)), chromeSteel);
  bBlade.rotation.x = Math.PI / 2;
  bBlade.scale.set(0.32, 1, 1.15);
  bBlade.position.set(0, 0.002, 0.15);
  bladeGroup.add(bBlade);

  // ================= MUZZLE FLASH & LIGHT =================
  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.position.set(0, 0.03, 0.28);
  root.add(muzzlePoint);

  const flashMat = mat(
    new THREE.MeshBasicMaterial({
      color: 0xffd27a,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  const muzzleFlash = new THREE.Mesh(geo(new THREE.OctahedronGeometry(0.065, 0)), flashMat);
  muzzleFlash.scale.set(1, 1, 2.4);
  muzzleFlash.visible = false;
  muzzlePoint.add(muzzleFlash);

  root.add(pistolGroup, smgGroup, bladeGroup);

  let currentWeapon: WeaponId = 'unarmed';
  let flashTimer = 0;

  const setWeapon = (weapon: WeaponId) => {
    currentWeapon = weapon;
    pistolGroup.visible = weapon === 'pistol';
    smgGroup.visible = weapon === 'smg';
    bladeGroup.visible = weapon === 'blade';
    if (weapon === 'pistol') {
      muzzlePoint.position.set(0, 0.028, 0.285);
    } else if (weapon === 'smg') {
      muzzlePoint.position.set(0, 0.032, 0.465);
    } else {
      muzzlePoint.position.set(0, 0.01, 0.2);
    }
  };

  setWeapon('unarmed');

  const triggerFlash = (weapon: WeaponId) => {
    if (weapon !== 'pistol' && weapon !== 'smg') return;
    flashTimer = weapon === 'pistol' ? 0.055 : 0.075;
    muzzleFlash.visible = true;
    const scale = weapon === 'pistol' ? 0.55 : 1.15;
    muzzleFlash.scale.set(scale, scale, scale * 2.5);
    muzzleFlash.rotation.z = Math.random() * Math.PI;
    flashMat.opacity = weapon === 'pistol' ? 0.55 : 0.92;
  };

  const update = (dt: number) => {
    if (flashTimer > 0) {
      flashTimer -= dt;
      if (flashTimer <= 0) {
        flashTimer = 0;
        muzzleFlash.visible = false;
        flashMat.opacity = 0;
      } else {
        flashMat.opacity = Math.max(0, flashTimer * 12);
      }
    }
  };

  return {
    root,
    muzzlePoint,
    muzzleFlash,
    setWeapon,
    triggerFlash,
    update,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
