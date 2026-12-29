import * as THREE from 'three';
import type { CharacterProfile } from '../../shared/characters';
import type { AnimationState, Faction, WeaponId } from '../../shared/types';
import { type WeaponViewModel, buildWeaponViewModel } from './weaponBuilder';

export interface CharacterRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  torsoGroup: THREE.Group;
  headGroup: THREE.Group;
  leftArm: THREE.Group;
  leftForearm: THREE.Group;
  rightArm: THREE.Group;
  rightForearm: THREE.Group;
  leftLeg: THREE.Group;
  leftKnee: THREE.Group;
  rightLeg: THREE.Group;
  rightKnee: THREE.Group;
  weaponMount: THREE.Group;
  weaponView: WeaponViewModel;
  nameSprite: THREE.Sprite;
  intelRing: THREE.Mesh;
  leftBrow: THREE.Mesh;
  rightBrow: THREE.Mesh;
  leftLid: THREE.Mesh;
  rightLid: THREE.Mesh;
  lips: THREE.Mesh;
  dispose: () => void;
}

export type CharacterExpression = 'calm' | 'smirk' | 'angry' | 'shocked' | 'determined';

export interface CombatPoseExtras {
  comboStep?: number;
  isBlocking?: boolean;
  isWindup?: boolean;
  isStaggered?: boolean;
  isJumping?: boolean;
  flashHit?: boolean;
  expression?: CharacterExpression;
  isTalking?: boolean;
}

export interface CharacterRigTextures {
  contactShadow: THREE.Texture;
  woolSuitBump?: THREE.Texture;
  skinShadeMap?: THREE.Texture;
  gunMetalBump?: THREE.Texture;
}

function makeNameSprite(text: string, subText?: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 112;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const label = subText ? `${text} · ${subText}` : text;
  ctx.font = '600 32px "Plus Jakarta Sans", system-ui, sans-serif';
  const tw = Math.min(440, ctx.measureText(label).width + 44);
  const bx = (canvas.width - tw) / 2;

  ctx.fillStyle = 'rgba(11, 13, 18, 0.78)';
  ctx.beginPath();
  ctx.roundRect(bx, 18, tw, 64, 14);
  ctx.fill();

  ctx.strokeStyle = 'rgba(201, 162, 85, 0.65)';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.fillStyle = '#f5f0e6';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, canvas.width / 2, 51, tw - 24);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;

  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: true });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.24, 0.27, 1);
  return sprite;
}

export function buildCharacterRig(
  profile: CharacterProfile,
  displayName: string,
  texOrShadow: THREE.Texture | CharacterRigTextures,
  isSelf: boolean
): CharacterRig {
  const texSet: CharacterRigTextures =
    texOrShadow instanceof THREE.Texture ? { contactShadow: texOrShadow } : texOrShadow;

  const disposables: Array<{ dispose: () => void }> = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };

  const a = profile.appearance;
  const root = new THREE.Group();

  // Contact ground shadow
  const shadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: texSet.contactShadow,
      transparent: true,
      depthWrite: false,
      opacity: 0.5,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const shadowPlane = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(0.46, 20)), shadowMat);
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.015;
  root.add(shadowPlane);

  // Subtle intelligence ring (only illuminated when player has authorized dossier intel)
  const intelMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xc9a255,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  const intelRing = new THREE.Mesh(trackGeo(new THREE.RingGeometry(0.44, 0.51, 24)), intelMat);
  intelRing.rotation.x = -Math.PI / 2;
  intelRing.position.y = 0.022;
  root.add(intelRing);

  const bodyGroup = new THREE.Group();
  bodyGroup.scale.set(a.shoulderScale, a.heightScale, a.shoulderScale * 0.96);
  root.add(bodyGroup);

  const suitMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: a.suitColor,
      roughness: 0.66,
      metalness: 0.06,
      bumpMap: texSet.woolSuitBump ?? null,
      bumpScale: 0.012,
    })
  );
  const trouserMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: a.trouserOrSkirtColor,
      roughness: 0.72,
      metalness: 0.04,
      bumpMap: texSet.woolSuitBump ?? null,
      bumpScale: 0.01,
    })
  );
  const shirtMat = trackMat(new THREE.MeshStandardMaterial({ color: a.shirtColor, roughness: 0.48 }));
  const skinMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: a.skinColor,
      map: texSet.skinShadeMap ?? null,
      roughness: 0.52,
      metalness: 0.02,
    })
  );
  const lipMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x8f4e4a, roughness: 0.45 }));
  const hairMat = trackMat(new THREE.MeshStandardMaterial({ color: a.hairColor, roughness: 0.58, metalness: 0.05 }));
  const shoeMat = trackMat(new THREE.MeshStandardMaterial({ color: a.shoeColor, roughness: 0.22, metalness: 0.16 }));
  const beltMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x161312, roughness: 0.35, metalness: 0.15 }));
  const accentMat = trackMat(new THREE.MeshStandardMaterial({ color: a.accentColor, roughness: 0.24, metalness: 0.88 }));
  const scleraMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xf4f2ee }));
  const irisMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x26323d }));
  const pupilMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x0b0c10 }));

  const wMul = a.bodyBuild === 'broad' ? 1.09 : a.bodyBuild === 'slender' ? 0.88 : 1.0;

  // ================= TWO-JOINT ARTICULATED LEGS + CONTOURED SHOES =================
  const createLeg = (side: -1 | 1): { hip: THREE.Group; knee: THREE.Group } => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.102, 0.88, 0);

    const thigh = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.088, 0.068, 0.43, 14)), trouserMat);
    thigh.position.y = -0.21;
    thigh.castShadow = true;
    hip.add(thigh);

    const kneeJoint = new THREE.Group();
    kneeJoint.position.set(0, -0.43, 0);
    hip.add(kneeJoint);

    const kneeCap = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.064, 10, 8)), trouserMat);
    kneeJoint.add(kneeCap);

    const calf = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.065, 0.048, 0.38, 14)), trouserMat);
    calf.position.y = -0.19;
    calf.castShadow = true;
    kneeJoint.add(calf);

    // Contoured leather Oxford / heel shoe
    const shoeGroup = new THREE.Group();
    shoeGroup.position.set(0, -0.405, 0.035);
    const heel = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.082, 0.058, 0.1)), shoeMat);
    heel.position.set(0, 0, -0.045);
    const vamp = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.088, 0.048, 0.13)), shoeMat);
    vamp.position.set(0, -0.005, 0.035);
    const toeCap = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.044, 10, 8)), shoeMat);
    toeCap.scale.set(0.98, 0.55, 1.35);
    toeCap.position.set(0, -0.012, 0.095);
    shoeGroup.add(heel, vamp, toeCap);
    shoeGroup.traverse((o) => {
      if (o instanceof THREE.Mesh) o.castShadow = true;
    });
    kneeJoint.add(shoeGroup);

    return { hip, knee: kneeJoint };
  };

  const leftLegParts = createLeg(1);
  const rightLegParts = createLeg(-1);
  bodyGroup.add(leftLegParts.hip, rightLegParts.hip);

  // Pelvis / Belt / Tailored Coat Skirt
  const pelvis = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.165 * wMul, 0.172 * wMul, 0.21, 16)),
    trouserMat
  );
  pelvis.scale.set(1, 1, 0.72);
  pelvis.position.y = 0.89;
  pelvis.castShadow = true;
  bodyGroup.add(pelvis);

  if (a.isDressOrSkirt) {
    const skirt = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.168 * wMul, 0.228 * wMul, 0.5, 18)),
      trouserMat
    );
    skirt.position.y = 0.73;
    skirt.castShadow = true;
    bodyGroup.add(skirt);
  }

  // Upper Torso Group (allows subtle lean/twist on aim/melee/dodge)
  const torsoGroup = new THREE.Group();
  torsoGroup.position.y = 0.96;
  bodyGroup.add(torsoGroup);

  const waistBelt = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.166 * wMul, 0.168 * wMul, 0.04, 16)), beltMat);
  waistBelt.scale.set(1, 1, 0.72);
  waistBelt.position.y = 0.02;
  torsoGroup.add(waistBelt);

  const beltBuckle = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.042, 0.036, 0.022)), accentMat);
  beltBuckle.position.set(0, 0.02, 0.118);
  torsoGroup.add(beltBuckle);

  // Sculpted Chest + Ribcage Taper
  const chest = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.205 * wMul, 0.158 * wMul, 0.46, 18)),
    suitMat
  );
  chest.scale.set(1, 1, 0.67);
  chest.position.y = 0.27;
  chest.castShadow = true;
  torsoGroup.add(chest);

  // Tailored Jacket Lower Skirt
  const jacketHem = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.162 * wMul, 0.185 * wMul, 0.18, 16)),
    suitMat
  );
  jacketHem.scale.set(1, 1, 0.7);
  jacketHem.position.y = -0.02;
  jacketHem.castShadow = true;
  torsoGroup.add(jacketHem);

  // Anatomical Sloped Trapezius & Shoulder Yoke
  const shoulderYoke = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.21 * wMul, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.54)),
    suitMat
  );
  shoulderYoke.scale.set(1.06, 0.44, 0.68);
  shoulderYoke.position.y = 0.48;
  shoulderYoke.castShadow = true;
  torsoGroup.add(shoulderYoke);

  const collar = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.072, 0.021, 8, 18)), suitMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 0.535, 0.006);
  torsoGroup.add(collar);

  const chestV = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.11, 0.26, 0.044)), shirtMat);
  chestV.position.set(0, 0.36, 0.116);
  torsoGroup.add(chestV);

  if (a.tieOrScarfColor) {
    const tieMat = trackMat(new THREE.MeshStandardMaterial({ color: a.tieOrScarfColor, roughness: 0.38 }));
    const tieKnot = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.026, 0.045, 4)), tieMat);
    tieKnot.rotation.x = Math.PI;
    tieKnot.position.set(0, 0.46, 0.136);
    const tieBlade = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.04, 0.22, 0.018)), tieMat);
    tieBlade.position.set(0, 0.33, 0.135);
    torsoGroup.add(tieKnot, tieBlade);
  }

  for (const side of [-1, 1]) {
    const lapel = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.048, 0.26, 0.026)), suitMat);
    lapel.position.set(side * 0.062, 0.37, 0.126);
    lapel.rotation.z = side * -0.19;
    torsoGroup.add(lapel);
  }

  const pocketSq = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.044, 0.022, 0.018)), accentMat);
  pocketSq.position.set(0.095 * wMul, 0.36, 0.131);
  torsoGroup.add(pocketSq);

  for (const by of [0.16, 0.24]) {
    const btn = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.01, 0.01, 0.012, 8)), accentMat);
    btn.rotation.x = Math.PI / 2;
    btn.position.set(0, by, 0.125);
    torsoGroup.add(btn);
  }

  // ================= TWO-JOINT ARTICULATED ARMS + SCULPTED HANDS =================
  const createArm = (side: -1 | 1): { shoulder: THREE.Group; forearm: THREE.Group; handMount: THREE.Group } => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * (0.196 * wMul), 0.456, 0);

    const deltoid = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.059, 12, 10)), suitMat);
    deltoid.scale.set(0.92, 1.05, 0.92);
    deltoid.position.y = -0.014;
    deltoid.castShadow = true;
    shoulder.add(deltoid);

    const upperArm = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.058, 0.048, 0.27, 12)), suitMat);
    upperArm.position.y = -0.145;
    upperArm.castShadow = true;
    shoulder.add(upperArm);

    const forearmPivot = new THREE.Group();
    forearmPivot.position.set(0, -0.275, 0);
    shoulder.add(forearmPivot);

    const elbowCap = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.047, 10, 8)), suitMat);
    forearmPivot.add(elbowCap);

    const forearm = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.047, 0.038, 0.25, 12)), suitMat);
    forearm.position.y = -0.125;
    forearm.castShadow = true;
    forearmPivot.add(forearm);

    const cuff = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.04, 0.04, 0.032, 10)), shirtMat);
    cuff.position.y = -0.255;
    forearmPivot.add(cuff);

    // Sculpted palm + thumb + finger cluster
    const palm = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.036, 0.072, 0.056)), skinMat);
    palm.position.set(0, -0.305, 0.01);
    const thumb = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.011, 0.01, 0.042, 8)), skinMat);
    thumb.position.set(-side * 0.018, -0.295, 0.038);
    thumb.rotation.x = 0.55;
    const fingers = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.032, 0.045, 0.045)), skinMat);
    fingers.position.set(0, -0.35, 0.018);
    fingers.rotation.x = 0.22;
    forearmPivot.add(palm, thumb, fingers);

    if (side === 1 && a.watchColor) {
      const watchMat = trackMat(new THREE.MeshStandardMaterial({ color: a.watchColor, metalness: 0.9, roughness: 0.2 }));
      const watch = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.045, 0.01, 6, 14)), watchMat);
      watch.rotation.x = Math.PI / 2;
      watch.position.y = -0.25;
      forearmPivot.add(watch);
    }

    const handMount = new THREE.Group();
    handMount.position.set(0, -0.315, 0.032);
    handMount.rotation.x = Math.PI / 2;
    forearmPivot.add(handMount);

    return { shoulder, forearm: forearmPivot, handMount };
  };

  const leftArmParts = createArm(1);
  const rightArmParts = createArm(-1);
  torsoGroup.add(leftArmParts.shoulder, rightArmParts.shoulder);

  const weaponView = buildWeaponViewModel(texSet.gunMetalBump);
  rightArmParts.handMount.add(weaponView.root);

  // ================= SCULPTED HUMAN HEAD, NECK & FACIAL FEATURES =================
  const neck = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.052, 0.064, 0.14, 12)), skinMat);
  neck.position.y = 0.57;
  torsoGroup.add(neck);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.71, 0);
  torsoGroup.add(headGroup);

  // Cranium
  const cranium = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.126, 20, 18)), skinMat);
  cranium.scale.set(0.9, 1.04, 0.96);
  cranium.position.y = 0.015;
  cranium.castShadow = true;
  headGroup.add(cranium);

  // Sculpted jawline & chin
  const jaw = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.095, 0.056, 0.11, 14)), skinMat);
  jaw.scale.set(0.92, 1, 0.95);
  jaw.position.set(0, -0.058, 0.022);
  headGroup.add(jaw);

  // Ears
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.026, 8, 8)), skinMat);
    ear.scale.set(0.45, 1.15, 0.75);
    ear.position.set(side * 0.114, -0.005, -0.008);
    headGroup.add(ear);
  }

  // Sculpted Nose Bridge + Tip
  const noseBridge = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.02, 0.048, 0.026)), skinMat);
  noseBridge.position.set(0, -0.002, 0.115);
  noseBridge.rotation.x = -0.18;
  const noseTip = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.016, 8, 8)), skinMat);
  noseTip.position.set(0, -0.024, 0.126);
  headGroup.add(noseBridge, noseTip);

  // Subtle Mouth / Lips
  const lips = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.02, 10, 6)), lipMat);
  lips.scale.set(1.05, 0.28, 0.45);
  lips.position.set(0, -0.06, 0.102);
  headGroup.add(lips);

  // Layered Eyes (Sclera + Iris + Pupil + Eyelid + Brow)
  const brows: THREE.Mesh[] = [];
  const lids: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const sclera = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.017, 10, 8)), scleraMat);
    sclera.scale.set(1.15, 0.78, 0.65);
    sclera.position.set(side * 0.041, 0.02, 0.104);
    const iris = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.0105, 8, 8)), irisMat);
    iris.position.set(side * 0.041, 0.02, 0.112);
    const pupil = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.006, 6, 6)), pupilMat);
    pupil.position.set(side * 0.041, 0.02, 0.118);

    const lid = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.036, 0.012, 0.014)), skinMat);
    lid.position.set(side * 0.041, 0.031, 0.114);
    lids.push(lid);

    const brow = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.038, 0.009, 0.015)), hairMat);
    brow.position.set(side * 0.041, 0.044, 0.112);
    brow.rotation.z = side * -0.06;
    brows.push(brow);
    headGroup.add(sclera, iris, pupil, lid, brow);
  }

  if (a.glasses) {
    const frameMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xb8b2a6, metalness: 0.9, roughness: 0.2 }));
    for (const side of [-1, 1]) {
      const lens = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.029, 0.0045, 6, 16)), frameMat);
      lens.position.set(side * 0.043, 0.02, 0.123);
      headGroup.add(lens);
    }
    const bridge = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.028, 0.006, 0.006)), frameMat);
    bridge.position.set(0, 0.024, 0.125);
    headGroup.add(bridge);
  }

  // Hair Crown + Full Rear/Side Cranial Shell & Nape Taper
  const crown = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.132, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.52)),
    hairMat
  );
  crown.scale.set(0.93, 1.04, 1.0);
  crown.position.set(0, 0.036, -0.012);
  headGroup.add(crown);

  const backHairShell = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.129, 18, 14)), hairMat);
  backHairShell.scale.set(0.9, 0.96, 0.86);
  backHairShell.position.set(0, 0.022, -0.024);
  headGroup.add(backHairShell);

  const napeHair = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.115, 0.072, 0.052)), hairMat);
  napeHair.position.set(0, -0.068, -0.086);
  napeHair.rotation.x = 0.16;
  headGroup.add(napeHair);

  switch (a.hairStyle) {
    case 'shoulder_wave': {
      for (const side of [-1, 1]) {
        const wave = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.042, 0.054, 0.28, 12)), hairMat);
        wave.position.set(side * 0.098, -0.075, -0.022);
        headGroup.add(wave);
      }
      const back = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.21, 0.28, 0.088)), hairMat);
      back.position.set(0, -0.075, -0.088);
      headGroup.add(back);
      break;
    }
    case 'updo_chignon': {
      const bun = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.068, 12, 10)), hairMat);
      bun.position.set(0, 0.03, -0.142);
      headGroup.add(bun);
      const pin = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.006, 0.006, 0.17, 6)), accentMat);
      pin.rotation.z = 0.65;
      pin.position.set(0, 0.035, -0.152);
      headGroup.add(pin);
      break;
    }
    case 'natural_curls': {
      const offsets: Array<[number, number, number, number]> = [
        [-0.085, 0.085, -0.035, 0.065],
        [0.085, 0.085, -0.035, 0.065],
        [0, 0.12, -0.055, 0.072],
        [-0.112, -0.01, -0.04, 0.06],
        [0.112, -0.01, -0.04, 0.06],
        [0, 0.04, -0.116, 0.075],
      ];
      for (const [ox, oy, oz, r] of offsets) {
        const curl = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(r, 10, 8)), hairMat);
        curl.position.set(ox, oy, oz);
        headGroup.add(curl);
      }
      break;
    }
    case 'sleek_bob': {
      const bobBack = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.13, 0.14, 0.22, 16, 1, false, Math.PI * 0.25, Math.PI * 1.5)),
        hairMat
      );
      bobBack.position.set(0, -0.03, -0.012);
      headGroup.add(bobBack);
      break;
    }
    case 'longer_swept': {
      const swept = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.21, 0.18, 0.08)), hairMat);
      swept.position.set(0, -0.035, -0.095);
      headGroup.add(swept);
      break;
    }
    case 'relaxed_quiff':
    case 'side_part': {
      const crest = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.095, 14, 10)), hairMat);
      crest.scale.set(0.95, 0.48, 1.02);
      crest.position.set(a.hairStyle === 'side_part' ? 0.014 : 0, 0.112, 0.025);
      crest.rotation.x = -0.2;
      headGroup.add(crest);
      break;
    }
    default: {
      const top = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.106, 14, 10)), hairMat);
      top.scale.set(0.95, 0.42, 1.02);
      top.position.set(0, 0.105, -0.005);
      headGroup.add(top);
    }
  }

  const nameSprite = makeNameSprite(displayName, isSelf ? 'You' : undefined);
  nameSprite.position.set(0, 2.15 * a.heightScale, 0);
  if (isSelf) {
    nameSprite.visible = false;
  }
  root.add(nameSprite);

  return {
    root,
    bodyGroup,
    torsoGroup,
    headGroup,
    leftArm: leftArmParts.shoulder,
    leftForearm: leftArmParts.forearm,
    rightArm: rightArmParts.shoulder,
    rightForearm: rightArmParts.forearm,
    leftLeg: leftLegParts.hip,
    leftKnee: leftLegParts.knee,
    rightLeg: rightLegParts.hip,
    rightKnee: rightLegParts.knee,
    weaponMount: rightArmParts.handMount,
    weaponView,
    nameSprite,
    intelRing,
    leftBrow: brows[1],
    rightBrow: brows[0],
    leftLid: lids[1],
    rightLid: lids[0],
    lips,
    dispose: () => {
      weaponView.dispose();
      for (const d of disposables) d.dispose();
      (nameSprite.material as THREE.SpriteMaterial).map?.dispose();
      nameSprite.material.dispose();
    },
  };
}

export function setRigIntelHighlight(rig: CharacterRig, faction: Faction | null, isSelf: boolean): void {
  const mat = rig.intelRing.material as THREE.MeshBasicMaterial;
  if (isSelf) {
    mat.opacity = 0;
    return;
  }
  if (faction === 'resistance') {
    mat.color.setHex(0xa8394c);
    mat.opacity = 0.72;
  } else if (faction === 'independent') {
    mat.color.setHex(0xc9a255);
    mat.opacity = 0.48;
  } else if (faction === 'circle') {
    mat.color.setHex(0x2e7d63);
    mat.opacity = 0.55;
  } else {
    mat.opacity = 0;
  }
}

export function animateCharacterRig(
  rig: CharacterRig,
  anim: AnimationState,
  time: number,
  seedOffset: number,
  walkPhase = 0,
  weapon: WeaponId = 'unarmed',
  aimPitch = 0,
  isCrouching = false,
  isAiming = false,
  extras?: CombatPoseExtras
): void {
  const t = time + seedOffset;
  if (anim === 'eliminated') {
    rig.root.visible = false;
    return;
  }
  rig.root.visible = true;
  rig.weaponView.setWeapon(weapon);

  // Expressive face: subtle blink + brow emotion + speech lip motion
  const blinkCycle = (t * 0.65) % 4.2;
  const isBlinking = blinkCycle > 4.08;
  const expr = extras?.expression ?? 'calm';
  const browTilt = expr === 'angry' || expr === 'determined' ? 0.24 : expr === 'shocked' ? -0.22 : 0.06;
  const browLift = expr === 'shocked' ? 0.054 : expr === 'angry' ? 0.039 : 0.044;
  rig.leftBrow.rotation.z = -browTilt;
  rig.rightBrow.rotation.z = browTilt;
  rig.leftBrow.position.y = browLift;
  rig.rightBrow.position.y = browLift;
  const lidScaleY = isBlinking ? 2.4 : expr === 'angry' ? 1.35 : 0.85;
  rig.leftLid.scale.y = lidScaleY;
  rig.rightLid.scale.y = lidScaleY;
  const talkOpen = extras?.isTalking || anim === 'talking' ? 1.0 + Math.abs(Math.sin(t * 14)) * 1.6 : expr === 'shocked' ? 1.7 : 1.0;
  rig.lips.scale.y = talkOpen;

  // Reset torso lean smoothly
  rig.torsoGroup.rotation.x = THREE.MathUtils.lerp(rig.torsoGroup.rotation.x, 0, 0.22);
  rig.torsoGroup.rotation.y = THREE.MathUtils.lerp(rig.torsoGroup.rotation.y, 0, 0.22);

  if (extras?.isStaggered) {
    rig.bodyGroup.position.y = -0.08;
    rig.torsoGroup.rotation.x = -0.32;
    rig.torsoGroup.rotation.y = Math.sin(t * 16) * 0.25;
    rig.leftArm.rotation.x = -0.4;
    rig.rightArm.rotation.x = -0.35;
    rig.leftArm.rotation.z = 0.5;
    rig.rightArm.rotation.z = -0.5;
    rig.headGroup.rotation.x = -0.3;
    return;
  }

  if (extras?.isWindup) {
    rig.bodyGroup.position.y = -0.1;
    rig.torsoGroup.rotation.y = -0.48;
    rig.rightArm.rotation.x = -2.2;
    rig.rightArm.rotation.z = -0.35;
    rig.rightForearm.rotation.x = -0.4;
    rig.leftArm.rotation.x = -0.65;
    rig.leftArm.rotation.z = 0.35;
    return;
  }

  if (extras?.isBlocking) {
    rig.bodyGroup.position.y = -0.14;
    rig.torsoGroup.rotation.y = 0.38;
    rig.leftLeg.rotation.x = -0.28;
    rig.rightLeg.rotation.x = 0.25;
    rig.leftKnee.rotation.x = 0.35;
    rig.rightKnee.rotation.x = 0.3;
    rig.leftArm.rotation.x = -1.35;
    rig.leftArm.rotation.z = 0.45;
    rig.leftForearm.rotation.x = -1.25;
    rig.rightArm.rotation.x = -1.28;
    rig.rightArm.rotation.z = -0.35;
    rig.rightForearm.rotation.x = -1.15;
    return;
  }

  if (extras?.isJumping) {
    rig.bodyGroup.position.y = 0.05;
    rig.leftLeg.rotation.x = -0.55;
    rig.rightLeg.rotation.x = -0.25;
    rig.leftKnee.rotation.x = 0.95;
    rig.rightKnee.rotation.x = 0.72;
    rig.leftArm.rotation.x = -0.9;
    rig.rightArm.rotation.x = -0.8;
    return;
  }

  if (anim === 'sitting') {
    rig.bodyGroup.position.y = -0.34;
    rig.leftLeg.rotation.x = -Math.PI * 0.46;
    rig.rightLeg.rotation.x = -Math.PI * 0.46;
    rig.leftKnee.rotation.x = Math.PI * 0.46;
    rig.rightKnee.rotation.x = Math.PI * 0.46;
    rig.leftArm.rotation.x = -0.45;
    rig.rightArm.rotation.x = -0.45;
    rig.leftForearm.rotation.x = -0.4;
    rig.rightForearm.rotation.x = -0.4;
    rig.headGroup.rotation.y = Math.sin(t * 0.9) * 0.14;
    rig.headGroup.rotation.x = Math.sin(t * 1.4) * 0.04;
    return;
  }

  // Lower stance cleanly when crouching
  const crouchDrop = isCrouching || anim === 'crouching' ? -0.32 : 0;
  const kneeBendBase = isCrouching || anim === 'crouching' ? 0.85 : 0.05;

  if (anim === 'dodging') {
    rig.bodyGroup.position.y = -0.26;
    rig.torsoGroup.rotation.x = 0.45;
    rig.leftLeg.rotation.x = -0.7;
    rig.rightLeg.rotation.x = 0.55;
    rig.leftKnee.rotation.x = 1.05;
    rig.rightKnee.rotation.x = 0.65;
    rig.leftArm.rotation.x = -0.8;
    rig.rightArm.rotation.x = -0.55;
    return;
  }

  // Lower body stride / idle
  if (anim === 'walking' || anim === 'running' || anim === 'crouching') {
    const moving = walkPhase > 0;
    const phase = moving ? walkPhase : t * (anim === 'running' ? 10.5 : 6.4);
    const amp = anim === 'running' ? 0.66 : isCrouching ? 0.34 : 0.46;
    const swing = Math.sin(phase) * amp;
    rig.leftLeg.rotation.x = swing - (isCrouching ? 0.42 : 0);
    rig.rightLeg.rotation.x = -swing - (isCrouching ? 0.42 : 0);
    rig.leftKnee.rotation.x = kneeBendBase + Math.max(0, -Math.cos(phase)) * (anim === 'running' ? 0.72 : 0.35);
    rig.rightKnee.rotation.x = kneeBendBase + Math.max(0, Math.cos(phase)) * (anim === 'running' ? 0.72 : 0.35);
    rig.bodyGroup.position.y = crouchDrop + Math.abs(Math.cos(phase)) * (anim === 'running' ? 0.052 : 0.024);
  } else {
    rig.leftLeg.rotation.x = THREE.MathUtils.lerp(rig.leftLeg.rotation.x, isCrouching ? -0.45 : 0, 0.22);
    rig.rightLeg.rotation.x = THREE.MathUtils.lerp(rig.rightLeg.rotation.x, isCrouching ? -0.45 : 0, 0.22);
    rig.leftKnee.rotation.x = THREE.MathUtils.lerp(rig.leftKnee.rotation.x, kneeBendBase, 0.22);
    rig.rightKnee.rotation.x = THREE.MathUtils.lerp(rig.rightKnee.rotation.x, kneeBendBase, 0.22);
    rig.bodyGroup.position.y = crouchDrop + Math.sin(t * 1.6) * 0.01;
  }

  // Upper body combat / GTA weapon stance + Martial Arts 3-hit combo!
  const aimingUpper = isAiming || anim === 'aiming' || anim === 'firing';
  if (anim === 'melee') {
    const step = extras?.comboStep ?? 1;
    const slash = Math.sin(time * 26);
    if (step === 3 && weapon === 'unarmed') {
      // Martial arts spinning high roundhouse kick!
      rig.torsoGroup.rotation.y = 0.72;
      rig.torsoGroup.rotation.x = -0.22;
      rig.rightLeg.rotation.x = -1.55;
      rig.rightLeg.rotation.z = -0.45;
      rig.rightKnee.rotation.x = 0.15;
      rig.leftArm.rotation.x = -0.8;
      rig.rightArm.rotation.x = -0.6;
    } else if (step === 2) {
      // Left cross hook / reverse slash
      rig.torsoGroup.rotation.y = -0.52;
      rig.leftArm.rotation.x = -1.55 + slash * 0.45;
      rig.leftArm.rotation.z = 0.28;
      rig.leftForearm.rotation.x = -0.35;
      rig.rightArm.rotation.x = -0.75;
      rig.rightForearm.rotation.x = -0.9;
    } else {
      // Crisp jab / katana-stiletto slash
      rig.torsoGroup.rotation.y = slash * 0.38 + 0.25;
      rig.rightArm.rotation.x = -1.42 + slash * 0.65;
      rig.rightArm.rotation.z = -0.24;
      rig.rightForearm.rotation.x = -0.3;
      rig.leftArm.rotation.x = -0.55;
      rig.leftForearm.rotation.x = -0.75;
    }
    rig.headGroup.rotation.y = -slash * 0.15;
  } else if (anim === 'reloading') {
    rig.rightArm.rotation.x = -0.95;
    rig.rightArm.rotation.z = 0.25;
    rig.rightForearm.rotation.x = -0.85 + Math.sin(t * 12) * 0.18;
    rig.leftArm.rotation.x = -0.88;
    rig.leftArm.rotation.z = -0.28;
    rig.leftForearm.rotation.x = -0.92;
    rig.headGroup.rotation.x = 0.2;
  } else if (aimingUpper && (weapon === 'pistol' || weapon === 'smg')) {
    const recoilKick = anim === 'firing' ? Math.sin(time * 55) * 0.12 : 0;
    rig.torsoGroup.rotation.y = 0.14;
    rig.rightArm.rotation.x = -Math.PI * 0.48 - aimPitch * 0.8 + recoilKick;
    rig.rightArm.rotation.z = weapon === 'smg' ? -0.14 : -0.08;
    rig.rightForearm.rotation.x = weapon === 'smg' ? -0.26 : -0.1;
    // Left support arm reaches across onto handguard / pistol grip
    rig.leftArm.rotation.x = -Math.PI * 0.44 - aimPitch * 0.7;
    rig.leftArm.rotation.z = 0.34;
    rig.leftForearm.rotation.x = -0.56;
    rig.headGroup.rotation.y = -0.12;
    rig.headGroup.rotation.x = -aimPitch * 0.6;
  } else if (anim === 'walking' || anim === 'running' || anim === 'crouching') {
    const moving = walkPhase > 0;
    const phase = moving ? walkPhase : t * (anim === 'running' ? 10.5 : 6.4);
    const amp = anim === 'running' ? 0.56 : 0.34;
    const swing = Math.sin(phase) * amp;
    rig.leftArm.rotation.x = -swing * 0.75;
    rig.leftForearm.rotation.x = -0.24 - Math.max(0, swing) * 0.25;
    if (weapon === 'smg') {
      // Carry Tommy gun across chest at ready while moving
      rig.rightArm.rotation.x = -0.64 - swing * 0.18;
      rig.rightForearm.rotation.x = -0.68;
      rig.rightArm.rotation.z = -0.12;
    } else if (weapon === 'pistol' || weapon === 'blade') {
      rig.rightArm.rotation.x = swing * 0.42 - 0.18;
      rig.rightForearm.rotation.x = -0.32;
      rig.rightArm.rotation.z = -0.06;
    } else {
      rig.rightArm.rotation.x = swing * 0.75;
      rig.rightForearm.rotation.x = -0.24 - Math.max(0, -swing) * 0.25;
      rig.rightArm.rotation.z = -0.05;
    }
    rig.leftArm.rotation.z = 0.05;
    rig.headGroup.rotation.x = 0.02;
    rig.headGroup.rotation.y = Math.sin(phase * 0.5) * 0.03;
  } else if (anim === 'interacting') {
    rig.leftArm.rotation.x = -0.38;
    rig.leftForearm.rotation.x = -0.45;
    rig.rightArm.rotation.x = -0.95 + Math.sin(t * 5.2) * 0.18;
    rig.rightForearm.rotation.x = -0.4;
    rig.headGroup.rotation.x = 0.16;
  } else if (anim === 'talking') {
    rig.leftArm.rotation.x = -0.35 + Math.sin(t * 3.8) * 0.2;
    rig.leftForearm.rotation.x = -0.55;
    rig.rightArm.rotation.x = -0.45 + Math.cos(t * 4.2) * 0.25;
    rig.rightForearm.rotation.x = -0.5;
    rig.headGroup.rotation.y = Math.sin(t * 2.1) * 0.12;
  } else {
    rig.leftArm.rotation.x = Math.sin(t * 1.4) * 0.035;
    rig.leftForearm.rotation.x = -0.14;
    rig.leftArm.rotation.z = 0.05;
    if (weapon === 'smg') {
      rig.rightArm.rotation.x = -0.54;
      rig.rightForearm.rotation.x = -0.68;
      rig.rightArm.rotation.z = -0.1;
    } else if (weapon === 'pistol' || weapon === 'blade') {
      rig.rightArm.rotation.x = -0.14;
      rig.rightForearm.rotation.x = -0.35;
      rig.rightArm.rotation.z = -0.05;
    } else {
      rig.rightArm.rotation.x = -Math.sin(t * 1.4) * 0.035;
      rig.rightForearm.rotation.x = -0.14;
      rig.rightArm.rotation.z = -0.05;
    }
    rig.headGroup.rotation.y = Math.sin(t * 0.55) * 0.08;
    rig.headGroup.rotation.x = Math.sin(t * 0.9) * 0.02;
  }
}
