import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  CAMPAIGN_DOORS,
  CAMPAIGN_INTERACTABLES,
  CAMPAIGN_WALL_COLLIDERS,
  DESTRUCTIBLE_SPECS,
  ELEVATOR_SHAFTS,
  FLOOR_BASE_Y,
  FLOOR_HEIGHT,
  type FloorIndex,
  type LightingPreset,
  STAIR_ZONES,
} from '../../shared/campaignMansion';
import type { DoorState } from '../../shared/types';
import type { InteriorAssetKit } from './interiorAssetKit';
import type { ProceduralTextureBank } from './textures';

export interface MultiFloorDoorVisual {
  id: string;
  axis: 'x' | 'z';
  leafWidth: number;
  leafLeft: THREE.Group;
  leafRight: THREE.Group;
  openProgress: number;
  targetOpen: boolean;
}

export interface MarkerSpec {
  id: string;
  x: number;
  y: number;
  z: number;
}

export interface MultiFloorBuildResult {
  group: THREE.Group;
  doors: Map<string, MultiFloorDoorVisual>;
  interactableMarkers: Map<string, THREE.Mesh>;
  destructibleMeshes: Map<string, THREE.Group>;
  setLightingState: (preset: LightingPreset, powerRestored: boolean) => void;
  setElevatorFloor: (id: 'elevator_west' | 'elevator_east', floor: FloorIndex) => void;
  setDestructibleBroken: (id: string, broken: boolean) => void;
  setInteractableMarkers: (specs: MarkerSpec[]) => void;
  highlightInteractable: (id: string | null, missionInteractableIds: Set<string>) => void;
  updateDoors: (states: DoorState[]) => void;
  applyAssetKit: (kit: InteriorAssetKit) => void;
  animate: (time: number, dt: number, px: number, py: number, pz: number) => void;
  dispose: () => void;
}

interface FloorLightAnchor {
  floor: FloorIndex;
  x: number;
  y: number;
  z: number;
  color: number;
  intensity: number;
  distance: number;
  emergency?: boolean;
}

/**
 * Generates an axis-aligned box geometry with true world-space UV scaling
 * so marble veins, parquet planks, damask fabric, brick, and steel never stretch
 * across rooms of vastly different dimensions.
 */
function createWorldUvBox(w: number, h: number, d: number, tileMeters: number): THREE.BoxGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv as THREE.BufferAttribute;
  const inv = 1 / Math.max(0.25, tileMeters);
  // Three.js BoxGeometry face order: +X, -X, +Y, -Y, +Z, -Z (4 verts per face)
  const faceScales: Array<[number, number]> = [
    [d * inv, h * inv], // +X
    [d * inv, h * inv], // -X
    [w * inv, d * inv], // +Y
    [w * inv, d * inv], // -Y
    [w * inv, h * inv], // +Z
    [w * inv, h * inv], // -Z
  ];
  for (let f = 0; f < 6; f++) {
    const [su, sv] = faceScales[f];
    const base = f * 4;
    for (let v = 0; v < 4; v++) {
      uv.setXY(base + v, uv.getX(base + v) * su, uv.getY(base + v) * sv);
    }
  }
  uv.needsUpdate = true;
  return g;
}

export function buildMultiFloorMansion(
  textures: ProceduralTextureBank,
  isSoftwareGl: boolean
): MultiFloorBuildResult {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const tGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const tMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };
  const tTex = (src: THREE.CanvasTexture): THREE.CanvasTexture => {
    const clone = src.clone();
    clone.wrapS = THREE.RepeatWrapping;
    clone.wrapT = THREE.RepeatWrapping;
    clone.repeat.set(1, 1);
    clone.colorSpace = src.colorSpace;
    clone.anisotropy = src.anisotropy;
    clone.needsUpdate = true;
    disposables.push(clone);
    return clone;
  };

  // ==================== 1. SHARED BALANCED PBR LUXURY MATERIALS ====================
  const noirMarbleTex = tTex(textures.noirMarble);
  const calacattaTex = tTex(textures.calacattaMarble);
  const marbleNormTex = tTex(textures.marbleNormal);
  const parquetTex = tTex(textures.walnutParquet);
  const woodNormTex = tTex(textures.woodNormal);
  const damaskTex = tTex(textures.damaskWall);
  const wallNormTex = tTex(textures.wallNormal);
  const cofferTex = tTex(textures.ceilingCoffer);
  const bathOnyxTex = tTex(textures.bathOnyx);
  const poolMosaicTex = tTex(textures.poolMosaic);
  const cinemaCarpetTex = tTex(textures.cinemaCarpet);
  const garageFloorTex = tTex(textures.garageEpoxy);
  const vaultSteelTex = tTex(textures.vaultSteel);
  const stoneTex = tTex(textures.conservatoryStone);
  const stoneNormTex = tTex(textures.stoneNormal);
  const kitchenTileTex = tTex(textures.kitchenTile);
  const secretBrickTex = tTex(textures.secretBrick);

  const noirMarbleMat = tMat(new THREE.MeshStandardMaterial({
    map: noirMarbleTex,
    normalMap: marbleNormTex,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughness: 0.46,
    metalness: 0.05,
    envMapIntensity: 0.62,
  }));
  const calacattaMat = tMat(new THREE.MeshStandardMaterial({
    map: calacattaTex,
    color: 0xa69b8e,
    normalMap: marbleNormTex,
    normalScale: new THREE.Vector2(0.42, 0.42),
    roughness: 0.52,
    metalness: 0.04,
    envMapIntensity: 0.54,
  }));
  const walnutParquetMat = tMat(new THREE.MeshStandardMaterial({
    map: parquetTex,
    normalMap: woodNormTex,
    normalScale: new THREE.Vector2(0.62, 0.62),
    roughness: 0.46,
    metalness: 0.04,
    envMapIntensity: 0.56,
  }));
  const damaskWallMat = tMat(new THREE.MeshStandardMaterial({
    map: damaskTex,
    normalMap: wallNormTex,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: 0.72,
    metalness: 0.05,
    envMapIntensity: 0.42,
  }));
  const darkWoodMat = tMat(new THREE.MeshStandardMaterial({
    color: 0x351e12,
    normalMap: woodNormTex,
    normalScale: new THREE.Vector2(0.48, 0.48),
    roughness: 0.44,
    metalness: 0.08,
    envMapIntensity: 0.55,
  }));
  const ceilingCofferMat = tMat(new THREE.MeshStandardMaterial({
    map: cofferTex,
    roughness: 0.68,
    metalness: 0.08,
    envMapIntensity: 0.4,
  }));
  const bathOnyxMat = tMat(new THREE.MeshStandardMaterial({
    map: bathOnyxTex,
    normalMap: marbleNormTex,
    normalScale: new THREE.Vector2(0.35, 0.35),
    roughness: 0.34,
    metalness: 0.08,
    envMapIntensity: 0.6,
  }));
  const poolMosaicMat = tMat(new THREE.MeshStandardMaterial({
    map: poolMosaicTex,
    roughness: 0.32,
    metalness: 0.12,
    envMapIntensity: 0.65,
  }));
  const cinemaCarpetMat = tMat(new THREE.MeshStandardMaterial({
    map: cinemaCarpetTex,
    roughness: 0.88,
    metalness: 0.02,
    envMapIntensity: 0.35,
  }));
  const garageFloorMat = tMat(new THREE.MeshStandardMaterial({
    map: garageFloorTex,
    roughness: 0.5,
    metalness: 0.14,
    envMapIntensity: 0.58,
  }));
  const vaultSteelMat = tMat(new THREE.MeshStandardMaterial({
    map: vaultSteelTex,
    roughness: 0.42,
    metalness: 0.48,
    envMapIntensity: 0.82,
  }));
  const conservatoryStoneMat = tMat(new THREE.MeshStandardMaterial({
    map: stoneTex,
    normalMap: stoneNormTex,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughness: 0.58,
    metalness: 0.04,
    envMapIntensity: 0.46,
  }));
  const kitchenTileMat = tMat(new THREE.MeshStandardMaterial({
    map: kitchenTileTex,
    color: 0xd9d2c8,
    roughness: 0.38,
    metalness: 0.06,
    envMapIntensity: 0.56,
  }));
  const secretBrickMat = tMat(new THREE.MeshStandardMaterial({
    map: secretBrickTex,
    normalMap: stoneNormTex,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughness: 0.86,
    metalness: 0.02,
    envMapIntensity: 0.35,
  }));
  const bookshelfMat = tMat(new THREE.MeshStandardMaterial({
    map: textures.bookshelf,
    roughness: 0.6,
    envMapIntensity: 0.45,
  }));
  const crimsonVelvetMat = tMat(new THREE.MeshStandardMaterial({
    color: 0x6b1422,
    roughness: 0.84,
    metalness: 0.03,
    envMapIntensity: 0.38,
  }));
  const creamPlasterMat = tMat(new THREE.MeshStandardMaterial({
    color: 0xc8beac,
    roughness: 0.74,
    envMapIntensity: 0.42,
  }));
  const goldMat = tMat(new THREE.MeshStandardMaterial({
    color: 0xd9a84f,
    roughness: 0.24,
    metalness: 0.88,
    envMapIntensity: 1.15,
  }));
  const steelMat = tMat(new THREE.MeshStandardMaterial({
    color: 0x9aa4b2,
    roughness: 0.26,
    metalness: 0.85,
    envMapIntensity: 1.12,
  }));
  const carPaintRedMat = tMat(new THREE.MeshStandardMaterial({ color: 0x7d1620, roughness: 0.16, metalness: 0.72, envMapIntensity: 1.15 }));
  const carPaintObsidianMat = tMat(new THREE.MeshStandardMaterial({ color: 0x151820, roughness: 0.15, metalness: 0.78, envMapIntensity: 1.2 }));
  const carPaintSilverMat = tMat(new THREE.MeshStandardMaterial({ color: 0xadb8c6, roughness: 0.18, metalness: 0.84, envMapIntensity: 1.18 }));
  const tireMat = tMat(new THREE.MeshStandardMaterial({ color: 0x121215, roughness: 0.88, envMapIntensity: 0.35 }));
  const foliageDeepMat = tMat(new THREE.MeshStandardMaterial({ color: 0x1f4726, roughness: 0.78, envMapIntensity: 0.38 }));
  const foliageMidMat = tMat(new THREE.MeshStandardMaterial({ color: 0x2d5e32, roughness: 0.74, envMapIntensity: 0.38 }));
  const foliageTipMat = tMat(new THREE.MeshStandardMaterial({ color: 0x3f7041, roughness: 0.72, envMapIntensity: 0.38 }));

  const skylightGlassMat = tMat(new THREE.MeshStandardMaterial({
    color: 0x162844,
    emissive: 0x0f1f3a,
    emissiveIntensity: 0.42,
    roughness: 0.22,
    metalness: 0.18,
    envMapIntensity: 0.65,
  }));
  const cryoGlassMat = tMat(new THREE.MeshStandardMaterial({
    color: 0x4ccbff,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.85,
    transparent: true,
    opacity: 0.72,
    roughness: 0.12,
    metalness: 0.2,
  }));
  const clearGlassMat = tMat(new THREE.MeshStandardMaterial({
    color: 0xd7f0ff,
    emissive: 0x1c3d59,
    emissiveIntensity: 0.18,
    transparent: true,
    opacity: 0.42,
    roughness: 0.08,
    metalness: 0.25,
  }));
  const cinemaScreenMat = tMat(new THREE.MeshStandardMaterial({
    map: textures.cinemaScreen,
    emissiveMap: textures.cinemaScreen,
    emissive: 0xffffff,
    emissiveIntensity: 0.72,
    roughness: 0.34,
  }));
  const lampGlowWarm = tMat(new THREE.MeshStandardMaterial({ color: 0xffe4aa, emissive: 0xffc66e, emissiveIntensity: 1.35 }));
  const lampGlowCyan = tMat(new THREE.MeshStandardMaterial({ color: 0x7ae6ff, emissive: 0x22d3ee, emissiveIntensity: 1.15 }));
  const lampGlowRed = tMat(new THREE.MeshStandardMaterial({ color: 0xff6b7a, emissive: 0xff2244, emissiveIntensity: 0.25 }));

  const contactShadowMat = tMat(new THREE.MeshBasicMaterial({
    map: textures.contactShadow,
    transparent: true,
    opacity: 0.56,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  }));
  const shadowDiscGeo = tGeo(new THREE.PlaneGeometry(1, 1));
  const addContactShadow = (parent: THREE.Object3D, x: number, y: number, z: number, sx: number, sz = sx, opacityScale = 1) => {
    const m = opacityScale === 1
      ? new THREE.Mesh(shadowDiscGeo, contactShadowMat)
      : new THREE.Mesh(shadowDiscGeo, tMat(contactShadowMat.clone()));
    if (opacityScale !== 1) (m.material as THREE.MeshBasicMaterial).opacity = 0.56 * opacityScale;
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, y + 0.012, z);
    m.scale.set(sx, sz, 1);
    m.renderOrder = 1;
    parent.add(m);
  };

  // ==================== 2. WORLD-UV STATIC GEOMETRY MERGE BUCKETS ====================
  const mergeBuckets = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const _m4 = new THREE.Matrix4();
  const _pos = new THREE.Vector3();
  const _quat = new THREE.Quaternion();
  const _scl = new THREE.Vector3(1, 1, 1);

  const pushBox = (
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    tileMeters = 4.0,
    targetBucket = mergeBuckets
  ) => {
    const g = createWorldUvBox(w, h, d, tileMeters);
    _pos.set(x, y, z);
    _quat.identity();
    _m4.compose(_pos, _quat, _scl);
    g.applyMatrix4(_m4);
    let arr = targetBucket.get(mat);
    if (!arr) {
      arr = [];
      targetBucket.set(mat, arr);
    }
    arr.push(g);
  };

  const fallbackMergeBuckets = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const pushFurnBox = (mat: THREE.Material, x: number, y: number, z: number, w: number, h: number, d: number, tileMeters = 2.0) =>
    pushBox(mat, x, y, z, w, h, d, tileMeters, fallbackMergeBuckets);

  // ==================== 3. FLOOR & CEILING SLABS (3 ENCLOSED LEVELS) ====================
  // ---- F1 GROUND FLOOR (y = 0) ----
  pushBox(noirMarbleMat, 0, -0.1, 2, 16, 0.2, 28, 3.6);
  pushBox(walnutParquetMat, 0, -0.1, -16, 16, 0.2, 14, 3.2);
  pushBox(walnutParquetMat, -16, -0.1, 11.5, 16, 0.2, 13, 3.2);
  pushBox(cinemaCarpetMat, -29, -0.1, 10, 10, 0.2, 16, 3.0);
  pushBox(walnutParquetMat, -16, -0.1, -1.5, 16, 0.2, 13, 3.2);
  pushBox(walnutParquetMat, -16, -0.1, -15.5, 16, 0.2, 15, 3.2);
  pushBox(secretBrickMat, -29, -0.1, -10.5, 10, 0.2, 25, 2.8);
  pushBox(calacattaMat, 16, -0.1, 11.5, 16, 0.2, 13, 3.4);
  pushBox(kitchenTileMat, 16, -0.1, -1.5, 16, 0.2, 13, 2.4);
  pushBox(bathOnyxMat, 16, -0.1, -15.5, 16, 0.2, 15, 3.4);
  pushBox(calacattaMat, 29, -0.1, -2.5, 10, 0.2, 41, 3.4);
  pushBox(vaultSteelMat, 0, -0.1, -27, 16, 0.2, 8, 3.0);
  pushBox(conservatoryStoneMat, 0, -0.1, 24.5, 48, 0.2, 13, 3.6);
  // F1 Perimeter ceiling slabs (leaving Grand Atrium void open from x=-5..5, z=-7..9.6!)
  pushBox(ceilingCofferMat, -21, 4.65, -2, 26, 0.25, 58, 4.6);
  pushBox(ceilingCofferMat, 21, 4.65, -2, 26, 0.25, 58, 4.6);
  pushBox(ceilingCofferMat, 0, 4.65, 14, 16, 0.25, 9, 4.6);
  pushBox(ceilingCofferMat, 0, 4.65, -19, 16, 0.25, 24, 4.6);
  pushBox(skylightGlassMat, 0, 5.25, 24.5, 48, 0.16, 13, 6.0);
  // Conservatory skylight ironwork ribs
  for (let rx = -20; rx <= 20; rx += 5) {
    pushBox(darkWoodMat, rx, 5.1, 24.5, 0.22, 0.22, 13, 2.0);
  }
  for (const rz of [20.5, 24.5, 28.5]) {
    pushBox(darkWoodMat, 0, 5.1, rz, 48, 0.18, 0.22, 2.0);
  }

  // ---- F2 UPPER PENTHOUSE FLOOR (y = +4.8) ----
  pushBox(noirMarbleMat, -7.5, FLOOR_HEIGHT - 0.08, 3, 5, 0.18, 26, 3.4);
  pushBox(noirMarbleMat, 7.5, FLOOR_HEIGHT - 0.08, 3, 5, 0.18, 26, 3.4);
  pushBox(noirMarbleMat, 0, FLOOR_HEIGHT - 0.08, 12.8, 10, 0.18, 6.4, 3.4);
  pushBox(noirMarbleMat, 0, FLOOR_HEIGHT - 0.08, -11.5, 20, 0.18, 9, 3.4);
  pushBox(walnutParquetMat, -19, FLOOR_HEIGHT - 0.08, 1, 18, 0.18, 30, 3.2);
  pushBox(bathOnyxMat, -19, FLOOR_HEIGHT - 0.08, -20, 18, 0.18, 12, 3.2);
  pushBox(walnutParquetMat, 19, FLOOR_HEIGHT - 0.08, 0, 18, 0.18, 32, 3.2);
  pushBox(vaultSteelMat, 9, FLOOR_HEIGHT - 0.08, -21, 38, 0.18, 10, 3.0);
  // F2 Roof enclosing entire penthouse
  pushBox(ceilingCofferMat, 0, FLOOR_HEIGHT + 4.45, -5, 56, 0.25, 42, 4.6);

  // ---- B1 BASEMENT & GARAGE (y = -4.8) ----
  pushBox(garageFloorMat, 16, -FLOOR_HEIGHT - 0.1, -5, 28, 0.2, 46, 5.0);
  pushBox(vaultSteelMat, -14, -FLOOR_HEIGHT - 0.1, 2, 32, 0.2, 32, 3.0);
  pushBox(vaultSteelMat, -7, -FLOOR_HEIGHT - 0.1, -21, 18, 0.2, 14, 3.0);
  pushBox(secretBrickMat, -23, -FLOOR_HEIGHT - 0.1, -21, 14, 0.2, 14, 2.8);
  pushBox(vaultSteelMat, 0, -0.32, -5, 60, 0.22, 46, 4.0);

  // ==================== 4. ENCLOSED WALLS + MOLDED BASEBOARDS & CROWN TRIM ====================
  for (const w of CAMPAIGN_WALL_COLLIDERS) {
    if (w.doorId) continue;
    const cx = (w.minX + w.maxX) * 0.5;
    const cz = (w.minZ + w.maxZ) * 0.5;
    const sx = Math.max(0.15, w.maxX - w.minX);
    const sz = Math.max(0.15, w.maxZ - w.minZ);
    const h = w.maxY - w.minY;
    const mat =
      w.floor === -1
        ? vaultSteelMat
        : w.id.includes('rail')
          ? goldMat
          : w.id.includes('bath')
            ? bathOnyxMat
            : damaskWallMat;

    if (w.id.includes('rail')) {
      pushBox(darkWoodMat, cx, w.minY + 0.52, cz, sx, 0.14, sz, 2.0);
      pushBox(goldMat, cx, w.minY + 1.02, cz, sx, 0.08, sz, 1.5);
      const span = Math.max(sx, sz);
      const count = Math.max(3, Math.floor(span / 0.72));
      for (let i = 0; i <= count; i++) {
        const u = -0.5 + i / count;
        pushBox(goldMat, cx + (sx > sz ? u * (sx - 0.3) : 0), w.minY + 0.52, cz + (sz >= sx ? u * (sz - 0.3) : 0), 0.085, 0.96, 0.085, 1.0);
      }
    } else {
      pushBox(mat, cx, w.minY + h * 0.5, cz, sx, h, sz, 3.8);
      if (w.floor >= 0) {
        // Dark walnut wainscot dado + brass inlay rail + ceiling crown molding
        pushBox(darkWoodMat, cx, w.minY + 0.42, cz, sx + 0.04, 0.84, sz + 0.04, 2.6);
        pushBox(goldMat, cx, w.minY + 0.86, cz, sx + 0.055, 0.05, sz + 0.055, 2.0);
        pushBox(darkWoodMat, cx, w.maxY - 0.12, cz, sx + 0.06, 0.2, sz + 0.06, 3.0);
      }
    }
  }

  // Grand Atrium & Ballroom sculpted marble columns with dark plinths & brass capitals
  const addColumn = (x: number, baseY: number, z: number, height: number, radius = 0.38) => {
    pushBox(noirMarbleMat, x, baseY + 0.22, z, radius * 2.4, 0.44, radius * 2.4, 1.8);
    pushBox(goldMat, x, baseY + 0.46, z, radius * 2.2, 0.07, radius * 2.2, 1.2);
    const shaft = new THREE.Mesh(tGeo(new THREE.CylinderGeometry(radius * 0.88, radius * 0.96, height - 0.82, 18)), calacattaMat);
    shaft.position.set(x, baseY + 0.48 + (height - 0.82) * 0.5, z);
    shaft.castShadow = !isSoftwareGl;
    shaft.receiveShadow = true;
    group.add(shaft);
    pushBox(goldMat, x, baseY + height - 0.34, z, radius * 2.25, 0.1, radius * 2.25, 1.2);
    pushBox(calacattaMat, x, baseY + height - 0.16, z, radius * 2.5, 0.24, radius * 2.5, 1.8);
    addContactShadow(group, x, baseY, z, radius * 4.2, radius * 4.2, 0.7);
  };
  for (const [cx, cz] of [
    [-4.8, 9.6], [4.8, 9.6], [-4.8, -7.2], [4.8, -7.2],
    [-4.8, 17.2], [4.8, 17.2],
    [-7.2, -9.8], [7.2, -9.8],
    [-12, 20.0], [12, 20.0], [-12, 29.0], [12, 29.0],
  ]) {
    addColumn(cx, 0, cz, cz > -8 && cz < 10 ? 9.1 : 4.65);
  }
  // F2 Mezzanine columns supporting penthouse roof
  for (const [cx, cz] of [[-4.8, 9.6], [4.8, 9.6], [-4.8, -7.0], [4.8, -7.0]]) {
    addColumn(cx, FLOOR_HEIGHT, cz, 4.35, 0.3);
  }

  // ==================== 5. WALKABLE GRAND STAIRCASES (F1 <-> F2 & B1 <-> F1) ====================
  for (const s of STAIR_ZONES) {
    const steps = 16;
    const width = s.maxX - s.minX;
    const totalLen = Math.abs(s.endCoord - s.startCoord);
    const stepDepth = totalLen / steps;
    const totalRise = s.endY - s.startY;
    const stepRise = totalRise / steps;
    const cx = (s.minX + s.maxX) * 0.5;
    const stairMat = s.fromFloor === -1 ? vaultSteelMat : calacattaMat;
    const runnerMat = s.fromFloor === -1 ? goldMat : crimsonVelvetMat;

    for (let i = 0; i < steps; i++) {
      const frac = (i + 0.5) / steps;
      const cz = s.startCoord + (s.endCoord - s.startCoord) * frac;
      const stepY = s.startY + totalRise * frac;
      pushBox(stairMat, cx, stepY - stepRise * 0.5, cz, width, stepRise + 0.14, stepDepth + 0.06, 2.2);
      pushBox(runnerMat, cx, stepY + 0.02, cz, width * 0.56, 0.04, stepDepth + 0.04, 1.4);
    }
    const railUnit = tGeo(new THREE.BoxGeometry(0.08, 0.08, 1));
    const slopeLen = Math.hypot(totalLen, totalRise);
    for (const side of [-1, 1]) {
      const bx = cx + side * (width * 0.46);
      const startPt = new THREE.Vector3(bx, s.startY + 0.96, s.startCoord);
      const endPt = new THREE.Vector3(bx, s.endY + 0.96, s.endCoord);
      const rail = new THREE.Mesh(railUnit, goldMat);
      rail.position.copy(startPt).lerp(endPt, 0.5);
      rail.scale.set(1, 1, slopeLen);
      rail.lookAt(endPt);
      group.add(rail);

      for (let p = 0; p <= 4; p++) {
        const f = p / 4;
        const pz = s.startCoord + (s.endCoord - s.startCoord) * f;
        const py = s.startY + totalRise * f;
        pushBox(goldMat, bx, py + 0.48, pz, 0.065, 0.96, 0.065, 1.0);
      }
    }
  }

  // ==================== 6. ARCHITECTURAL INLAYS, RUGS, PAINTINGS & SCONCES ====================
  // Inlaid Gold Compass Rose Medallion on Central Grand Hall marble floor
  const medallionMat = tMat(new THREE.MeshStandardMaterial({
    map: textures.circleEmblem,
    transparent: true,
    roughness: 0.34,
    metalness: 0.65,
    envMapIntensity: 0.95,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  }));
  const medallion = new THREE.Mesh(tGeo(new THREE.PlaneGeometry(7.2, 7.2)), medallionMat);
  medallion.rotation.x = -Math.PI / 2;
  medallion.position.set(0, 0.015, 2.2);
  medallion.receiveShadow = true;
  group.add(medallion);

  // Woven Area Rugs (polygonOffset avoids z-fighting)
  const addRug = (tex: THREE.CanvasTexture, x: number, y: number, z: number, w: number, d: number) => {
    const rMat = tMat(new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.9,
      metalness: 0.02,
      envMapIntensity: 0.35,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }));
    const r = new THREE.Mesh(tGeo(new THREE.PlaneGeometry(w, d)), rMat);
    r.rotation.x = -Math.PI / 2;
    r.position.set(x, y + 0.016, z);
    r.receiveShadow = true;
    group.add(r);
  };
  addRug(textures.crimsonVelvetRug, 0, 0, -16.0, 9.2, 6.2); // Ballroom
  addRug(textures.crimsonVelvetRug, 0, 0, 14.0, 3.8, 7.4); // Grand Entrance runner
  addRug(textures.persianRug, -16.0, 0, 11.5, 8.2, 6.0); // Living Salon
  addRug(textures.emeraldRug, -16.0, 0, -1.5, 7.8, 5.6); // Library
  addRug(textures.slateSalonRug, -16.5, 0, -15.5, 7.6, 5.8); // Private Office
  addRug(textures.persianRug, 16.0, 0, 11.5, 8.4, 6.2); // Banquet Dining Hall
  addRug(textures.persianRug, -19.5, FLOOR_HEIGHT, 2.5, 8.0, 6.8); // F2 Master Suite
  addRug(textures.slateSalonRug, 19.0, FLOOR_HEIGHT, 0.0, 7.2, 6.0); // F2 VIP Bedrooms

  // Framed Oil Paintings on key feature walls
  const addPainting = (tex: THREE.CanvasTexture, x: number, y: number, z: number, ry: number, w = 2.6, h = 1.85) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = ry;
    const frame = new THREE.Mesh(tGeo(new THREE.BoxGeometry(w + 0.2, h + 0.2, 0.09)), goldMat);
    const canvas = new THREE.Mesh(tGeo(new THREE.PlaneGeometry(w, h)), tMat(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.56, envMapIntensity: 0.4 })));
    canvas.position.z = 0.05;
    g.add(frame, canvas);
    group.add(g);
  };
  addPainting(textures.paintingA, -4.6, 2.45, -22.68, 0, 2.8, 1.9);
  addPainting(textures.paintingB, 4.6, 2.45, -22.68, 0, 2.8, 1.9);
  addPainting(textures.paintingC, -7.68, 2.4, 2.2, Math.PI / 2, 2.4, 1.75);
  addPainting(textures.paintingA, 7.68, 2.4, 2.2, -Math.PI / 2, 2.4, 1.75);
  addPainting(textures.paintingB, -16.5, 2.35, -22.68, 0, 2.9, 1.95);
  addPainting(textures.paintingC, -27.68, FLOOR_HEIGHT + 2.3, 2.5, Math.PI / 2, 2.8, 1.9);
  addPainting(textures.paintingA, 27.68, FLOOR_HEIGHT + 2.3, 0.0, -Math.PI / 2, 2.8, 1.9);

  // Instanced Brass Wall Sconces (single draw call for backplates + single draw call for warm shades!)
  const sconceSpots: Array<[number, number, number, number]> = [
    [-7.68, 2.55, 14.2, Math.PI / 2], [7.68, 2.55, 14.2, -Math.PI / 2],
    [-7.68, 2.55, 6.2, Math.PI / 2], [7.68, 2.55, 6.2, -Math.PI / 2],
    [-7.68, 2.55, -5.2, Math.PI / 2], [7.68, 2.55, -5.2, -Math.PI / 2],
    [-7.68, 2.55, -12.5, Math.PI / 2], [7.68, 2.55, -12.5, -Math.PI / 2],
    [-7.68, 2.55, -19.5, Math.PI / 2], [7.68, 2.55, -19.5, -Math.PI / 2],
    [-16.0, 2.45, 17.68, Math.PI], [16.0, 2.45, 17.68, Math.PI],
    [-16.0, 2.45, 30.68, Math.PI], [0, 2.45, 30.68, Math.PI], [16.0, 2.45, 30.68, Math.PI],
    [-9.68, FLOOR_HEIGHT + 2.45, 8.0, Math.PI / 2], [9.68, FLOOR_HEIGHT + 2.45, 8.0, -Math.PI / 2],
    [-9.68, FLOOR_HEIGHT + 2.45, -2.5, Math.PI / 2], [9.68, FLOOR_HEIGHT + 2.45, -2.5, -Math.PI / 2],
    [-27.68, FLOOR_HEIGHT + 2.35, -3.5, Math.PI / 2], [27.68, FLOOR_HEIGHT + 2.35, -5.5, -Math.PI / 2],
  ];
  const sconcePlates = new THREE.InstancedMesh(tGeo(new THREE.BoxGeometry(0.18, 0.34, 0.08)), goldMat, sconceSpots.length);
  const sconceBulbs = new THREE.InstancedMesh(tGeo(new THREE.CylinderGeometry(0.065, 0.05, 0.22, 10)), lampGlowWarm, sconceSpots.length);
  const _dummy = new THREE.Object3D();
  sconceSpots.forEach(([x, y, z, ry], i) => {
    _dummy.position.set(x, y, z);
    _dummy.rotation.set(0, ry, 0);
    _dummy.updateMatrix();
    sconcePlates.setMatrixAt(i, _dummy.matrix);
    _dummy.translateZ(0.09);
    _dummy.translateY(0.06);
    _dummy.updateMatrix();
    sconceBulbs.setMatrixAt(i, _dummy.matrix);
  });
  sconcePlates.instanceMatrix.needsUpdate = true;
  sconceBulbs.instanceMatrix.needsUpdate = true;
  group.add(sconcePlates, sconceBulbs);

  // ==================== 7. ROOM-SPECIFIC AAA DETAILS, REALISTIC WATER & FURNITURE ====================
  const propsGroup = new THREE.Group();
  const fallbackFurnGroup = new THREE.Group();
  group.add(propsGroup, fallbackFurnGroup);
  const unitBox = tGeo(new THREE.BoxGeometry(1, 1, 1));
  const unitCyl = tGeo(new THREE.CylinderGeometry(1, 1, 1, 18));
  const addMesh = (
    parent: THREE.Object3D,
    g: THREE.BufferGeometry,
    m: THREE.Material,
    x: number,
    y: number,
    z: number,
    sx = 1,
    sy = 1,
    sz = 1,
    ry = 0
  ) => {
    const mesh = new THREE.Mesh(g, m);
    mesh.position.set(x, y, z);
    mesh.scale.set(sx, sy, sz);
    mesh.rotation.y = ry;
    mesh.castShadow = !isSoftwareGl;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  // --- A. INDOOR HEATED SWIMMING POOL (Fresnel + Dual-Octave Caustic Water Shader) ---
  const poolBasinFloor = addMesh(propsGroup, unitBox, poolMosaicMat, 29, -0.35, -3, 6.2, 0.1, 24);
  poolBasinFloor.castShadow = false;
  const waterUniforms = {
    uTime: { value: 0 },
    uFogColor: { value: new THREE.Color(0x100e0d) },
    uFogDensity: { value: 0.014 },
  };
  const createRealisticWaterMat = (shallowHex: number, deepHex: number, opacity: number) =>
    tMat(
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: waterUniforms.uTime,
          uShallow: { value: new THREE.Color(shallowHex) },
          uDeep: { value: new THREE.Color(deepHex) },
          uOpacity: { value: opacity },
        },
        transparent: true,
        vertexShader: `
          uniform float uTime;
          varying vec2 vUv;
          varying vec3 vWorldPos;
          void main() {
            vUv = uv;
            vec3 p = position;
            float w1 = sin(p.x * 2.4 + uTime * 1.9) * 0.022;
            float w2 = cos(p.y * 2.1 - uTime * 1.55) * 0.018;
            p.z += w1 + w2;
            vec4 wp = modelMatrix * vec4(p, 1.0);
            vWorldPos = wp.xyz;
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform vec3 uShallow;
          uniform vec3 uDeep;
          uniform float uOpacity;
          varying vec2 vUv;
          varying vec3 vWorldPos;
          void main() {
            vec2 uv = vUv;
            // Dual-octave animated ripple normal perturbation
            float nx = cos(uv.x * 26.0 + uTime * 1.8) * 0.16 + sin(uv.y * 38.0 - uTime * 2.2) * 0.12;
            float ny = sin(uv.y * 30.0 - uTime * 1.6) * 0.16 + cos(uv.x * 22.0 + uTime * 2.4) * 0.12;
            vec3 N = normalize(vec3(nx, 1.0, ny));
            vec3 V = normalize(cameraPosition - vWorldPos);
            vec3 L = normalize(vec3(0.45, 0.85, 0.35));
            vec3 H = normalize(L + V);

            float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.2);
            float spec = pow(max(dot(N, H), 0.0), 72.0) * 0.72;
            float caust1 = sin(uv.x * 28.0 + uTime * 2.1) * cos(uv.y * 42.0 - uTime * 1.7);
            float caust2 = cos((uv.x + uv.y) * 24.0 - uTime * 1.4);
            float caustic = smoothstep(0.32, 0.92, (caust1 + caust2) * 0.35 + 0.5);

            float edge = min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y));
            float depthMix = smoothstep(0.0, 0.25, edge);
            vec3 waterCol = mix(uShallow, uDeep, depthMix * 0.75);
            waterCol += vec3(0.18, 0.52, 0.55) * caustic * 0.28;
            vec3 envRefl = vec3(0.22, 0.30, 0.38) * fresnel * 0.65;
            vec3 finalCol = waterCol + envRefl + vec3(0.92, 0.86, 0.74) * spec;
            gl_FragColor = vec4(finalCol, mix(uOpacity * 0.86, 0.92, fresnel));
          }
        `,
      })
    );

  const poolWaterMat = createRealisticWaterMat(0x1e6f7d, 0x072b3b, 0.86);
  const poolWater = new THREE.Mesh(tGeo(new THREE.PlaneGeometry(6.0, 23.6, 18, 36)), poolWaterMat);
  poolWater.rotation.x = -Math.PI / 2;
  poolWater.position.set(29, -0.02, -3);
  propsGroup.add(poolWater);
  pushBox(calacattaMat, 25.8, 0.08, -3, 0.5, 0.18, 24.2, 2.0);
  pushBox(calacattaMat, 32.2, 0.08, -3, 0.5, 0.18, 24.2, 2.0);
  for (const lz of [-10, -2, 6]) {
    pushBox(darkWoodMat, 25.0, 0.28, lz, 0.85, 0.14, 1.9, 1.6);
    pushBox(creamPlasterMat, 25.0, 0.39, lz, 0.78, 0.1, 1.8, 1.6);
    addContactShadow(propsGroup, 25.0, 0, lz, 1.4, 2.5, 0.8);
  }

  // --- B. PRIVATE CINEMA ROOM ---
  addMesh(propsGroup, unitBox, cinemaScreenMat, -33.6, 2.3, 10, 0.18, 3.4, 7.6);
  const projConeMat = tMat(new THREE.MeshBasicMaterial({ color: 0x9ecbff, transparent: true, opacity: 0.055, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  const projCone = new THREE.Mesh(tGeo(new THREE.ConeGeometry(2.5, 8.2, 20, 1, true)), projConeMat);
  projCone.rotation.z = -Math.PI / 2;
  projCone.position.set(-29.2, 2.75, 10);
  propsGroup.add(projCone);
  for (const [rx, ry] of [[-29.0, 0.2], [-27.0, 0.45]]) {
    pushBox(crimsonVelvetMat, rx, ry * 0.5, 10, 1.6, ry, 8.6, 2.0);
    for (const sz of [7.2, 9.0, 10.8, 12.6]) {
      pushBox(crimsonVelvetMat, rx, ry + 0.42, sz, 0.85, 0.72, 0.9, 1.0);
      pushBox(crimsonVelvetMat, rx + 0.35, ry + 0.85, sz, 0.18, 0.82, 0.88, 1.0);
    }
  }

  // --- C. GRAND CHANDELIERS & SOFT VOLUMETRIC SHAFTS ---
  const rotatingChandeliers: THREE.Group[] = [];
  const chandelierSpots: Array<[number, number, number, number]> = [
    [0, 8.3, 1.5, 2.15],
    [0, 4.95, -16.0, 1.55],
    [16, 4.28, 11.5, 1.15],
    [-19, FLOOR_HEIGHT + 4.05, 2.0, 1.2],
  ];
  const shaftMat = tMat(new THREE.MeshBasicMaterial({ color: 0xffdf99, transparent: true, opacity: 0.02, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  for (const [cx, cy, cz, scale] of chandelierSpots) {
    const cg = new THREE.Group();
    cg.position.set(cx, cy, cz);
    const rod = new THREE.Mesh(tGeo(new THREE.CylinderGeometry(0.03, 0.03, 1.1, 8)), goldMat);
    rod.position.y = 0.55;
    cg.add(rod);
    const ring = new THREE.Mesh(tGeo(new THREE.TorusGeometry(0.95 * scale, 0.05 * scale, 8, 28)), goldMat);
    ring.rotation.x = Math.PI / 2;
    cg.add(ring);
    const ring2 = new THREE.Mesh(tGeo(new THREE.TorusGeometry(0.52 * scale, 0.035 * scale, 8, 22)), goldMat);
    ring2.rotation.x = Math.PI / 2;
    ring2.position.y = -0.32 * scale;
    cg.add(ring2);
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      const bulb = new THREE.Mesh(tGeo(new THREE.SphereGeometry(0.06 * scale, 8, 8)), lampGlowWarm);
      bulb.position.set(Math.cos(ang) * 0.95 * scale, 0.08, Math.sin(ang) * 0.95 * scale);
      cg.add(bulb);
    }
    const cone = new THREE.Mesh(tGeo(new THREE.ConeGeometry(2.6 * scale, 4.4, 18, 1, true)), shaftMat);
    cone.position.y = -2.3;
    cg.add(cone);
    propsGroup.add(cg);
    rotatingChandeliers.push(cg);
  }

  // Grand Ballroom Council Table & Chairs (always shown across all modes for Council meetings)
  pushBox(darkWoodMat, 0, 0.78, -16.0, 5.2, 0.12, 2.2, 2.0);
  pushBox(darkWoodMat, -1.9, 0.39, -16.0, 0.25, 0.76, 1.5, 1.0);
  pushBox(darkWoodMat, 1.9, 0.39, -16.0, 0.25, 0.76, 1.5, 1.0);
  pushBox(goldMat, 0, 0.87, -16.0, 0.32, 0.12, 0.32, 1.0);
  addContactShadow(propsGroup, 0, 0, -16.0, 6.2, 3.2, 0.95);
  for (const sx of [-1.8, 0, 1.8]) {
    for (const sz of [-14.4, -17.6]) {
      pushBox(crimsonVelvetMat, sx, 0.45, sz, 0.65, 0.9, 0.65, 1.0);
      addContactShadow(propsGroup, sx, 0, sz, 1.05, 1.05, 0.6);
    }
  }

  // --- D. F2 MASTER PENTHOUSE SUITE & LUXURY SPA BATHROOM ---
  pushBox(darkWoodMat, -19.5, FLOOR_HEIGHT + 0.35, 2.5, 2.9, 0.55, 2.8, 2.0);
  pushBox(creamPlasterMat, -19.5, FLOOR_HEIGHT + 0.68, 2.5, 2.7, 0.28, 2.6, 2.0);
  pushBox(crimsonVelvetMat, -19.5, FLOOR_HEIGHT + 0.82, 3.1, 2.72, 0.1, 1.1, 2.0);
  for (const px of [-20.85, -18.15]) {
    for (const pz of [1.2, 3.8]) {
      pushBox(darkWoodMat, px, FLOOR_HEIGHT + 1.5, pz, 0.12, 2.8, 0.12, 1.0);
    }
  }
  pushBox(darkWoodMat, -19.5, FLOOR_HEIGHT + 2.9, 2.5, 2.9, 0.12, 2.8, 2.0);
  addContactShadow(propsGroup, -19.5, FLOOR_HEIGHT, 2.5, 3.9, 3.8, 0.9);

  // Luxury Spa Bath soaking tub + onyx vanity + real water surface
  addMesh(propsGroup, unitCyl, calacattaMat, -22.5, FLOOR_HEIGHT + 0.45, -20.5, 1.15, 0.75, 2.1);
  const spaWaterMat = createRealisticWaterMat(0x288496, 0x0b394c, 0.84);
  const spaWater = new THREE.Mesh(tGeo(new THREE.CircleGeometry(0.95, 24)), spaWaterMat);
  spaWater.rotation.x = -Math.PI / 2;
  spaWater.scale.set(1, 1.78, 1);
  spaWater.position.set(-22.5, FLOOR_HEIGHT + 0.78, -20.5);
  propsGroup.add(spaWater);
  addContactShadow(propsGroup, -22.5, FLOOR_HEIGHT, -20.5, 2.9, 4.8, 0.8);
  pushBox(bathOnyxMat, -19.0, FLOOR_HEIGHT + 0.85, -25.1, 3.6, 0.9, 0.8, 2.0);
  addMesh(propsGroup, unitBox, lampGlowWarm, -19.0, FLOOR_HEIGHT + 2.1, -25.4, 2.8, 1.25, 0.08);

  // --- E. B1 BASEMENT PARKING GARAGE (3 Sculpted Luxury Cars + Contact Shadows) ---
  const buildLuxuryCar = (x: number, y: number, z: number, yaw: number, bodyMat: THREE.Material) => {
    const car = new THREE.Group();
    car.position.set(x, y, z);
    car.rotation.y = yaw;
    const chassis = new THREE.Mesh(tGeo(new THREE.BoxGeometry(2.05, 0.52, 4.55)), bodyMat);
    chassis.position.y = 0.52;
    chassis.castShadow = !isSoftwareGl;
    const hood = new THREE.Mesh(tGeo(new THREE.BoxGeometry(1.94, 0.2, 1.55)), bodyMat);
    hood.position.set(0, 0.82, 1.35);
    const cabin = new THREE.Mesh(tGeo(new THREE.BoxGeometry(1.78, 0.48, 2.05)), clearGlassMat);
    cabin.position.set(0, 1.02, -0.15);
    const roof = new THREE.Mesh(tGeo(new THREE.BoxGeometry(1.72, 0.08, 1.65)), bodyMat);
    roof.position.set(0, 1.28, -0.2);
    const headL = new THREE.Mesh(tGeo(new THREE.BoxGeometry(0.42, 0.14, 0.08)), lampGlowWarm);
    headL.position.set(-0.68, 0.58, 2.28);
    const headR = headL.clone();
    headR.position.x = 0.68;
    const tailBar = new THREE.Mesh(tGeo(new THREE.BoxGeometry(1.7, 0.1, 0.08)), lampGlowRed);
    tailBar.position.set(0, 0.64, -2.28);
    car.add(chassis, hood, cabin, roof, headL, headR, tailBar);

    for (const wx of [-0.96, 0.96]) {
      for (const wz of [-1.42, 1.42]) {
        const tire = new THREE.Mesh(tGeo(new THREE.CylinderGeometry(0.36, 0.36, 0.26, 16)), tireMat);
        tire.rotation.z = Math.PI / 2;
        tire.position.set(wx, 0.36, wz);
        const rim = new THREE.Mesh(tGeo(new THREE.CylinderGeometry(0.22, 0.22, 0.28, 12)), steelMat);
        rim.rotation.z = Math.PI / 2;
        rim.position.set(wx, 0.36, wz);
        car.add(tire, rim);
      }
    }
    propsGroup.add(car);
    addContactShadow(car, 0, 0, 0, 2.85, 5.4, 1.15);
  };
  buildLuxuryCar(16.0, -FLOOR_HEIGHT, -4.0, 0.18, carPaintObsidianMat);
  buildLuxuryCar(22.5, -FLOOR_HEIGHT, 6.5, -Math.PI * 0.45, carPaintRedMat);
  buildLuxuryCar(16.0, -FLOOR_HEIGHT, -16.0, -0.15, carPaintSilverMat);

  // --- F. B1 UNDERGROUND LAB (Cryo Containment Tubes + Consoles) ---
  const cryoCores: THREE.Mesh[] = [];
  for (const [lx, lz] of [[-14.0, 5.5], [-14.0, -2.0], [-21.5, 2.0]]) {
    addMesh(propsGroup, unitCyl, vaultSteelMat, lx, -FLOOR_HEIGHT + 0.25, lz, 0.72, 0.45, 0.72);
    addMesh(propsGroup, unitCyl, vaultSteelMat, lx, -FLOOR_HEIGHT + 2.8, lz, 0.72, 0.4, 0.72);
    const core = addMesh(propsGroup, unitCyl, cryoGlassMat, lx, -FLOOR_HEIGHT + 1.5, lz, 0.52, 2.15, 0.52);
    addContactShadow(propsGroup, lx, -FLOOR_HEIGHT, lz, 2.1, 2.1, 0.85);
    cryoCores.push(core);
  }

  // --- G. WINTER CONSERVATORY FOUNTAIN & MULTI-TIER ORGANIC TOPIARIES ---
  addMesh(propsGroup, unitCyl, calacattaMat, 0, 0.4, 24.5, 2.2, 0.7, 2.2);
  addMesh(propsGroup, unitCyl, calacattaMat, 0, 0.95, 24.5, 0.42, 0.85, 0.42);
  addContactShadow(propsGroup, 0, 0, 24.5, 5.6, 5.6, 0.9);
  const fountainWaterMat = createRealisticWaterMat(0x288fa3, 0x093547, 0.85);
  const fountainWater = new THREE.Mesh(tGeo(new THREE.CircleGeometry(1.92, 28)), fountainWaterMat);
  fountainWater.rotation.x = -Math.PI / 2;
  fountainWater.position.set(0, 0.78, 24.5);
  propsGroup.add(fountainWater);

  const topiarySphere = tGeo(new THREE.IcosahedronGeometry(0.62, 1));
  const foliageMats = [foliageDeepMat, foliageMidMat, foliageTipMat];
  for (const [idx, [px, pz]] of (
    [[-11, 22], [11, 22], [-18, 26], [18, 26], [-6.2, 16.0], [6.2, 16.0]] as Array<[number, number]>
  ).entries()) {
    addMesh(propsGroup, unitCyl, darkWoodMat, px, 0.35, pz, 0.42, 0.65, 0.42);
    addContactShadow(propsGroup, px, 0, pz, 1.45, 1.45, 0.72);
    addMesh(propsGroup, topiarySphere, foliageMats[idx % 3], px, 1.15, pz, 1.0, 1.08, 1.0, idx * 0.7);
    addMesh(propsGroup, topiarySphere, foliageMats[(idx + 1) % 3], px + 0.14, 1.68, pz - 0.08, 0.62, 0.74, 0.62, idx * 1.1);
    addMesh(propsGroup, topiarySphere, foliageTipMat, px - 0.06, 2.08, pz + 0.05, 0.34, 0.42, 0.34, idx * 0.4);
  }

  // Fallback procedural room furniture (hidden once house_interior.glb loads!)
  for (const bz of [-5, -1, 3]) {
    pushFurnBox(bookshelfMat, -23.4, 1.8, bz, 0.65, 3.6, 2.8, 2.0);
  }
  pushFurnBox(darkWoodMat, -16.5, 0.75, -15.5, 2.8, 0.12, 1.3, 1.6);
  pushFurnBox(vaultSteelMat, -23.2, 1.1, -15.5, 0.8, 2.0, 1.2, 1.6);
  pushFurnBox(calacattaMat, 16.0, 0.92, -1.5, 3.8, 0.92, 1.4, 2.0);
  pushBox(vaultSteelMat, 0, 0.85, -28.0, 4.4, 0.88, 1.1, 2.0);
  addMesh(propsGroup, unitBox, tMat(new THREE.MeshStandardMaterial({ map: textures.opsScreen, emissiveMap: textures.opsScreen, emissive: 0xffffff, emissiveIntensity: 0.65, roughness: 0.32 })), 0, 1.65, -28.2, 3.6, 0.9, 0.08);

  // Merge all static architectural boxes into low draw calls
  for (const [mat, geos] of mergeBuckets.entries()) {
    if (geos.length === 0) continue;
    const merged = mergeGeometries(geos, false);
    for (const g of geos) g.dispose();
    if (!merged) continue;
    const mesh = new THREE.Mesh(tGeo(merged), mat);
    mesh.castShadow = !isSoftwareGl;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  for (const [mat, geos] of fallbackMergeBuckets.entries()) {
    if (geos.length === 0) continue;
    const merged = mergeGeometries(geos, false);
    for (const g of geos) g.dispose();
    if (!merged) continue;
    const mesh = new THREE.Mesh(tGeo(merged), mat);
    mesh.castShadow = !isSoftwareGl;
    mesh.receiveShadow = true;
    fallbackFurnGroup.add(mesh);
  }

  // ==================== 8. OPERATING PRIVATE ELEVATORS (B1 / F1 / F2) ====================
  const elevatorCabs = new Map<'elevator_west' | 'elevator_east', { cab: THREE.Group; targetY: number }>();
  for (const shaft of ELEVATOR_SHAFTS) {
    const cab = new THREE.Group();
    cab.position.set(shaft.x, 0, shaft.z);
    const floorPlate = new THREE.Mesh(tGeo(new THREE.BoxGeometry(shaft.width, 0.16, shaft.depth)), goldMat);
    floorPlate.position.y = 0.05;
    const backWall = new THREE.Mesh(tGeo(new THREE.BoxGeometry(shaft.width, 3.1, 0.12)), darkWoodMat);
    backWall.position.set(0, 1.55, -shaft.depth * 0.48);
    const roof = new THREE.Mesh(tGeo(new THREE.BoxGeometry(shaft.width, 0.16, shaft.depth)), goldMat);
    roof.position.y = 3.1;
    const ceilingGlow = new THREE.Mesh(tGeo(new THREE.BoxGeometry(1.4, 0.06, 1.4)), lampGlowWarm);
    ceilingGlow.position.y = 2.98;
    const frameGlass = new THREE.Mesh(tGeo(new THREE.BoxGeometry(0.12, 3.0, shaft.depth)), clearGlassMat);
    frameGlass.position.set(shaft.x < 0 ? -shaft.width * 0.48 : shaft.width * 0.48, 1.55, 0);
    cab.add(floorPlate, backWall, roof, ceilingGlow, frameGlass);
    group.add(cab);
    elevatorCabs.set(shaft.id, { cab, targetY: 0 });
  }

  // ==================== 9. FRAMED ANIMATED DOORS & INTERACTABLE MARKERS ====================
  const doors = new Map<string, MultiFloorDoorVisual>();
  for (const d of CAMPAIGN_DOORS) {
    const pivot = new THREE.Group();
    pivot.position.set(d.x, d.y, d.z);
    if (d.axis === 'z') pivot.rotation.y = Math.PI / 2;

    // Molded architectural door frame (jambs + header)
    const frameMat = d.floor === -1 ? steelMat : darkWoodMat;
    const jambL = new THREE.Mesh(tGeo(new THREE.BoxGeometry(0.16, d.height + 0.16, 0.34)), frameMat);
    jambL.position.set(-d.width * 0.52, (d.height + 0.16) * 0.5, 0);
    const jambR = jambL.clone();
    jambR.position.x = d.width * 0.52;
    const header = new THREE.Mesh(tGeo(new THREE.BoxGeometry(d.width * 1.08 + 0.18, 0.22, 0.38)), frameMat);
    header.position.set(0, d.height + 0.12, 0);
    pivot.add(jambL, jambR, header);

    const leafW = d.width * 0.48;
    const leafLeft = new THREE.Group();
    const leafRight = new THREE.Group();
    const doorMat = d.secret ? bookshelfMat : d.floor === -1 ? vaultSteelMat : darkWoodMat;

    const meshL = new THREE.Mesh(tGeo(new THREE.BoxGeometry(leafW, d.height, 0.12)), doorMat);
    meshL.position.set(-leafW * 0.5, d.height * 0.5, 0);
    const meshR = new THREE.Mesh(tGeo(new THREE.BoxGeometry(leafW, d.height, 0.12)), doorMat);
    meshR.position.set(leafW * 0.5, d.height * 0.5, 0);
    const handleL = new THREE.Mesh(tGeo(new THREE.BoxGeometry(0.05, 0.28, 0.18)), goldMat);
    handleL.position.set(-0.14, 1.05, 0);
    const handleR = handleL.clone();
    handleR.position.x = 0.14;
    leafLeft.add(meshL, handleL);
    leafRight.add(meshR, handleR);
    pivot.add(leafLeft, leafRight);
    group.add(pivot);

    const openInit = d.defaultOpen ? 1 : 0;
    leafLeft.position.x = -openInit * leafW * 0.88;
    leafRight.position.x = openInit * leafW * 0.88;
    doors.set(d.id, { id: d.id, axis: d.axis, leafWidth: leafW, leafLeft, leafRight, openProgress: openInit, targetOpen: d.defaultOpen });
  }

  const markersGroup = new THREE.Group();
  group.add(markersGroup);
  const markerRingGeo = tGeo(new THREE.RingGeometry(0.45, 0.62, 24));
  const interactableMarkers = new Map<string, THREE.Mesh>();

  const setInteractableMarkers = (specs: MarkerSpec[]) => {
    for (const mesh of interactableMarkers.values()) {
      markersGroup.remove(mesh);
      (mesh.material as THREE.Material).dispose();
    }
    interactableMarkers.clear();
    for (const item of specs) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xf0be62,
        transparent: true,
        opacity: 0.26,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(markerRingGeo, mat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(item.x, item.y + 0.04, item.z);
      markersGroup.add(ring);
      interactableMarkers.set(item.id, ring);
    }
  };
  setInteractableMarkers(CAMPAIGN_INTERACTABLES);

  // ==================== 10. DESTRUCTIBLE GLASS PROPS ====================
  const urnProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.19, 0.0),
    new THREE.Vector2(0.16, 0.09),
    new THREE.Vector2(0.28, 0.32),
    new THREE.Vector2(0.31, 0.56),
    new THREE.Vector2(0.21, 0.78),
    new THREE.Vector2(0.13, 0.90),
    new THREE.Vector2(0.21, 0.98),
    new THREE.Vector2(0.17, 1.0),
  ];
  const urnLatheGeo = tGeo(new THREE.LatheGeometry(urnProfile, 18));
  const urnGlowMat = tMat(new THREE.MeshBasicMaterial({ color: 0xffd584, transparent: true, opacity: 0.7 }));
  const destructibleMeshes = new Map<string, THREE.Group>();
  for (const prop of DESTRUCTIBLE_SPECS) {
    const g = new THREE.Group();
    g.position.set(prop.x, prop.y, prop.z);
    if (prop.kind === 'crystal_urn') {
      const plinthBase = new THREE.Mesh(tGeo(new THREE.BoxGeometry(prop.w * 1.12, 0.14, prop.d * 1.12)), darkWoodMat);
      plinthBase.position.y = 0.07;
      const plinthCol = new THREE.Mesh(tGeo(new THREE.BoxGeometry(prop.w * 0.9, 0.24, prop.d * 0.9)), calacattaMat);
      plinthCol.position.y = 0.26;
      const collar = new THREE.Mesh(tGeo(new THREE.CylinderGeometry(prop.w * 0.52, prop.w * 0.55, 0.05, 16)), goldMat);
      collar.position.y = 0.405;
      const urnH = Math.max(0.75, prop.h - 0.43);
      const body = new THREE.Mesh(urnLatheGeo, clearGlassMat);
      body.position.y = 0.43;
      body.scale.set(prop.w * 1.38, urnH, prop.d * 1.38);
      const rim = new THREE.Mesh(tGeo(new THREE.TorusGeometry(prop.w * 0.25, 0.022, 8, 20)), goldMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = 0.43 + urnH * 0.97;
      const core = new THREE.Mesh(tGeo(new THREE.SphereGeometry(0.08, 10, 10)), urnGlowMat);
      core.position.y = 0.43 + urnH * 0.52;
      g.add(plinthBase, plinthCol, collar, body, rim, core);
    } else {
      const ped = new THREE.Mesh(tGeo(new THREE.BoxGeometry(prop.w, 0.22, prop.d)), darkWoodMat);
      ped.position.y = 0.11;
      const glassMat = prop.kind === 'lab_cryo_glass' ? cryoGlassMat : clearGlassMat;
      const body = new THREE.Mesh(
        tGeo(new THREE.BoxGeometry(prop.w * 0.92, prop.h - 0.22, prop.d * 0.92)),
        glassMat
      );
      body.position.y = 0.22 + (prop.h - 0.22) * 0.5;
      const trim = new THREE.Mesh(tGeo(new THREE.BoxGeometry(prop.w, 0.06, prop.d)), goldMat);
      trim.position.y = prop.h;
      g.add(ped, body, trim);
    }
    group.add(g);
    destructibleMeshes.set(prop.id, g);
  }

  // ==================== 11. VOLUMETRIC DUST MOTES & BALANCED SHADOWED LIGHTING ====================
  const moteCount = isSoftwareGl ? 60 : 180;
  const motePos = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    motePos[i * 3] = (Math.random() - 0.5) * 44;
    motePos[i * 3 + 1] = -3.8 + Math.random() * 12.2;
    motePos[i * 3 + 2] = (Math.random() - 0.5) * 48;
  }
  const moteGeo = tGeo(new THREE.BufferGeometry());
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const moteMat = tMat(new THREE.PointsMaterial({ map: textures.dustMote, size: 0.2, transparent: true, opacity: 0.32, depthWrite: false, blending: THREE.AdditiveBlending }));
  const dustMotes = new THREE.Points(moteGeo, moteMat);
  group.add(dustMotes);

  const hemiLight = new THREE.HemisphereLight(0xd8bc90, 0x0d1018, 0.22);
  const keyLight = new THREE.DirectionalLight(0xffd496, 0.26);
  keyLight.position.set(16, 26, 14);
  if (!isSoftwareGl) {
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 72;
    keyLight.shadow.camera.left = -30;
    keyLight.shadow.camera.right = 30;
    keyLight.shadow.camera.top = 30;
    keyLight.shadow.camera.bottom = -30;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.025;
  }
  group.add(hemiLight, keyLight);

  const lightAnchors: FloorLightAnchor[] = [
    { floor: 0, x: 0, y: 7.4, z: 2.0, color: 0xffd07e, intensity: 17, distance: 23 },
    { floor: 0, x: 0, y: 4.2, z: -15.5, color: 0xffc46a, intensity: 12, distance: 18 },
    { floor: 0, x: -16, y: 4.0, z: 10.5, color: 0xffb058, intensity: 9.5, distance: 15 },
    { floor: 0, x: -29, y: 3.8, z: 10.0, color: 0x5299f0, intensity: 7.5, distance: 14 },
    { floor: 0, x: -16, y: 4.0, z: -14.0, color: 0xffbe66, intensity: 8.5, distance: 15 },
    { floor: 0, x: 16, y: 4.0, z: 11.0, color: 0xffca78, intensity: 9.5, distance: 15 },
    { floor: 0, x: 29, y: 4.2, z: -2.0, color: 0x32d6bd, intensity: 11, distance: 18 },
    { floor: 0, x: 0, y: 4.6, z: 24.5, color: 0x8cc6f2, intensity: 14, distance: 22 },
    { floor: 0, x: 0, y: 3.8, z: -27.0, color: 0x45b0eb, intensity: 7.5, distance: 14 },
    // F2 Penthouse Lights
    { floor: 1, x: 0, y: FLOOR_HEIGHT + 3.8, z: 2.0, color: 0xffcb78, intensity: 10, distance: 17 },
    { floor: 1, x: -19, y: FLOOR_HEIGHT + 3.8, z: 2.0, color: 0xffb060, intensity: 9, distance: 16 },
    { floor: 1, x: -19, y: FLOOR_HEIGHT + 3.8, z: -20.0, color: 0x72d4e2, intensity: 8, distance: 15 },
    { floor: 1, x: 19, y: FLOOR_HEIGHT + 3.8, z: 0.0, color: 0xffbe74, intensity: 9, distance: 16 },
    { floor: 1, x: 0, y: FLOOR_HEIGHT + 3.6, z: -21.0, color: 0xf05268, intensity: 7, distance: 15, emergency: true },
    // B1 Underground Lights
    { floor: -1, x: 16, y: -FLOOR_HEIGHT + 3.8, z: -4.0, color: 0xd9c296, intensity: 9, distance: 18 },
    { floor: -1, x: -14, y: -FLOOR_HEIGHT + 3.8, z: 2.0, color: 0x32b4eb, intensity: 10, distance: 18 },
    { floor: -1, x: -8, y: -FLOOR_HEIGHT + 3.6, z: -21.0, color: 0x4594e6, intensity: 7, distance: 15 },
  ];

  // Zero-GC pre-allocated index & score arrays for light sorting
  const anchorOrder = lightAnchors.map((_, i) => i);
  const anchorDist = new Float32Array(lightAnchors.length);

  const pooledLights = Array.from({ length: 6 }, () => {
    const pl = new THREE.PointLight(0xffcb72, 9, 17, 1.95);
    group.add(pl);
    return pl;
  });

  // ==================== 12. REAL GLB ASSET KIT (F1 + F2 + B1, PRESERVING MOODY ROUGHNESS) ====================
  let appliedAssetKit = false;
  const applyAssetKit = (kit: InteriorAssetKit) => {
    if (appliedAssetKit) return;
    appliedAssetKit = true;

    // Upgrade PBR textures & normal maps while keeping calibrated moody matte/satin roughness!
    kit.upgradeMaterial(walnutParquetMat, 'Floor_Oak', 1, 1, 0x8b5b36, 0.48, false, 0.52);
    kit.upgradeMaterial(calacattaMat, 'BS_Marble', 1, 1, 0xa69b8e, 0.52, false, 0.5);
    kit.upgradeMaterial(noirMarbleMat, 'BS_Marble', 1, 1, 0xffffff, 0.46, true, 0.56);
    kit.upgradeMaterial(damaskWallMat, 'Render_Cream', 1, 1, 0xffffff, 0.72, true, 0.42);
    kit.upgradeMaterial(kitchenTileMat, 'Tile_White', 1, 1, 0xd8d2c8, 0.4, false, 0.52);
    kit.upgradeMaterial(conservatoryStoneMat, 'Floor_Slate', 1, 1, 0x798782, 0.58, false, 0.48);
    kit.upgradeMaterial(vaultSteelMat, 'Floor_Slate', 1, 1, 0x4c5664, 0.42, false, 0.8);
    kit.upgradeMaterial(darkWoodMat, 'SF_Walnut', 1, 1, 0x3b2315, 0.46, false, 0.52);
    kit.upgradeMaterial(creamPlasterMat, 'Render_Cream', 1, 1, 0xc8beac, 0.74, false, 0.42);

    fallbackFurnGroup.visible = false;
    const hyperGroup = new THREE.Group();
    const shadows = !isSoftwareGl;
    const p = (prefix: string, x: number, y: number, z: number, rotY = 0, scale = 1.32) =>
      kit.placeProp(hyperGroup, prefix, x, y, z, rotY, scale, shadows);

    // --- F1 GRAND ENTRANCE ---
    p('Writing_Desk_4', 3.6, 0, 14.0, -Math.PI / 2, 1.4);
    p('Desk_Chair_5', 4.6, 0, 14.0, -Math.PI / 2, 1.25);
    p('Lamp_23', 3.6, 0.76 * 1.4, 13.5, 0, 1.15);
    p('Study_Sofa_8', -4.8, 0, 16.0, Math.PI, 1.25);
    p('Side_Table_22', -3.2, 0, 16.0, 0, 1.2);
    p('Lamp_23', -3.2, 0.55 * 1.2, 16.0, 0, 1.15);
    p('Fig_Plant_10', -6.6, 0, 16.4, 0.4, 1.32);
    p('Fig_Plant_10', 6.6, 0, 16.4, -0.4, 1.32);

    // --- F1 CENTRAL GRAND HALL ---
    p('Fig_Plant_10', -6.8, 0, 7.2, 0.5, 1.35);
    p('Fig_Plant_10', 6.8, 0, 7.2, -0.5, 1.35);
    p('Side_Table_22', -7.1, 0, 2.2, Math.PI / 2, 1.25);
    p('Lamp_23', -7.1, 0.55 * 1.25, 2.2, 0, 1.2);
    p('Side_Table_22', 7.1, 0, 2.2, -Math.PI / 2, 1.25);
    p('Lamp_23', 7.1, 0.55 * 1.25, 2.2, 0, 1.2);

    // --- F1 BALLROOM ---
    p('Curtains_14', -6.2, 0, -22.55, 0, 1.45);
    p('Curtains_14', 6.2, 0, -22.55, 0, 1.45);
    p('Floor_Lamp_11', -6.6, 0, -19.8, Math.PI * 0.25, 1.35);
    p('Floor_Lamp_11', 6.6, 0, -19.8, -Math.PI * 0.25, 1.35);

    // --- F1 LIVING SALON ---
    p('Coffee_Table_18', -16.0, 0, 11.5, 0, 1.45);
    p('Sofa_17', -16.0, 0, 8.8, 0, 1.35);
    p('Sofa_17', -16.0, 0, 14.2, Math.PI, 1.35);
    p('Lounge_Chair_20', -19.2, 0, 11.5, Math.PI / 2, 1.3);
    p('Lounge_Chair_20', -12.8, 0, 11.5, -Math.PI / 2, 1.3);
    p('TV_Console_15', -13.2, 0, 17.2, Math.PI, 1.32);
    p('TV_16', -13.2, 0.52 * 1.32, 17.18, Math.PI, 1.32);
    p('Floor_Lamp_11', -22.2, 0, 16.0, Math.PI * 0.75, 1.35);
    p('Rubber_Plant_24', -22.6, 0, 7.2, -0.4, 1.38);

    // --- F1 GRAND LIBRARY ---
    p('Dining_Table_40', -16.0, 0, -1.5, 0, 1.4);
    p('Desk_Chair_5', -16.6, 0, -0.3, Math.PI, 1.25);
    p('Desk_Chair_5', -15.4, 0, -2.7, 0, 1.25);
    p('Lamp_23', -16.8, 0.76 * 1.4, -1.5, 0, 1.22);
    p('Bookcase_6', -23.3, 0, 1.8, Math.PI / 2, 1.42);
    p('Bookcase_7', -23.3, 0, 3.2, Math.PI / 2, 1.42);
    p('Bookcase_6', -23.3, 0, -5.0, Math.PI / 2, 1.42);
    p('Bookcase_7', -23.3, 0, -6.4, Math.PI / 2, 1.42);
    p('Bookshelf_21', -9.2, 0, -5.8, -Math.PI / 2, 1.35);
    p('Lounge_Chair_20', -11.4, 0, 2.2, -Math.PI * 0.75, 1.3);

    // --- F1 PRIVATE OFFICE ---
    p('Writing_Desk_4', -16.5, 0, -15.5, 0, 1.65);
    p('Desk_Chair_5', -16.5, 0, -16.7, 0, 1.35);
    p('Lamp_23', -15.8, 0.76 * 1.65, -15.5, 0, 1.15);
    p('Study_Sofa_8', -11.0, 0, -11.5, -Math.PI / 2, 1.3);
    p('Coffee_Table_18', -12.6, 0, -11.5, Math.PI / 2, 1.22);
    p('Bookcase_6', -13.2, 0, -22.2, 0, 1.4);
    p('Floor_Lamp_11', -21.8, 0, -10.5, Math.PI * 0.25, 1.35);

    // --- F1 BANQUET DINING HALL ---
    p('Dining_Table_40', 14.8, 0, 11.5, 0, 1.22);
    p('Dining_Table_40', 17.2, 0, 11.5, 0, 1.22);
    p('Dining_Chair_41', 14.5, 0, 10.5, 0, 1.25);
    p('Dining_Chair_43', 16.0, 0, 10.5, 0, 1.25);
    p('Dining_Chair_45', 17.5, 0, 10.5, 0, 1.25);
    p('Dining_Chair_42', 14.5, 0, 12.5, Math.PI, 1.25);
    p('Dining_Chair_44', 16.0, 0, 12.5, Math.PI, 1.25);
    p('Dining_Chair_46', 17.5, 0, 12.5, Math.PI, 1.25);
    p('TV_Console_15', 22.0, 0, 15.2, Math.PI, 1.3);
    p('Snake_Plant_47', 11.2, 0, 16.2, 0.3, 1.5);

    // --- F1 DESIGNER KITCHEN ---
    p('Kitchen_Island_36', 16.0, 0, -1.5, 0, 1.42);
    p('Kettle_34', 15.2, 0.92 * 1.42, -1.5, 0.5, 1.3);
    p('Toaster_35', 16.7, 0.92 * 1.42, -1.5, -0.3, 1.3);
    p('Counter_Stool_37', 15.1, 0, -0.45, Math.PI, 1.25);
    p('Counter_Stool_38', 16.0, 0, -0.45, Math.PI, 1.25);
    p('Counter_Stool_39', 16.9, 0, -0.45, Math.PI, 1.25);
    p('Kitchen_Units_32', 11.6, 0, -7.2, 0, 1.35);
    p('Sink_33', 13.2, 0.92 * 1.35, -6.78, 0, 1.35);
    p('Range_Cooker_30', 22.9, 0, -4.2, -Math.PI / 2, 1.35);
    p('Cooker_Hood_31', 22.98, 1.82, -4.2, -Math.PI / 2, 1.35);
    p('Fridge_Freezer_29', 22.9, 0, 2.2, -Math.PI / 2, 1.38);

    // --- F1 WINTER CONSERVATORY ---
    p('Lounge_Chair_20', -7.8, 0, 24.5, Math.PI / 2, 1.32);
    p('Side_Table_22', -7.8, 0, 22.8, 0, 1.22);
    p('Lamp_23', -7.8, 0.55 * 1.22, 22.8, 0, 1.18);
    p('Lounge_Chair_20', 7.8, 0, 24.5, -Math.PI / 2, 1.32);
    p('Side_Table_22', 7.8, 0, 22.8, 0, 1.22);
    p('Lamp_23', 7.8, 0.55 * 1.22, 22.8, 0, 1.18);
    p('Rubber_Plant_24', -14.5, 0, 28.0, 0.3, 1.5);
    p('Rubber_Plant_24', 14.5, 0, 28.0, -0.3, 1.5);

    // --- F2 MASTER PENTHOUSE SUITE ---
    p('Sofa_17', -19.5, FLOOR_HEIGHT, -4.2, 0, 1.35);
    p('Coffee_Table_18', -19.5, FLOOR_HEIGHT, -2.1, 0, 1.35);
    p('Writing_Desk_4', -13.0, FLOOR_HEIGHT, -9.2, 0, 1.45);
    p('Desk_Chair_5', -13.0, FLOOR_HEIGHT, -10.3, 0, 1.25);
    p('Floor_Lamp_11', -25.8, FLOOR_HEIGHT, 6.2, Math.PI * 0.25, 1.35);
    p('Fig_Plant_10', -25.8, FLOOR_HEIGHT, -9.5, 0.4, 1.35);
    p('Curtains_14', -27.55, FLOOR_HEIGHT, 2.5, Math.PI / 2, 1.45);

    // --- F2 VIP GUEST BEDROOMS ---
    p('Sofa_17', 19.0, FLOOR_HEIGHT, 6.5, Math.PI, 1.32);
    p('Lounge_Chair_20', 14.8, FLOOR_HEIGHT, 0.0, Math.PI / 2, 1.3);
    p('Coffee_Table_18', 19.0, FLOOR_HEIGHT, 3.8, 0, 1.3);
    p('Side_Table_22', 23.2, FLOOR_HEIGHT, 0.0, 0, 1.25);
    p('Lamp_23', 23.2, FLOOR_HEIGHT + 0.55 * 1.25, 0.0, 0, 1.2);
    p('Snake_Plant_47', 25.8, FLOOR_HEIGHT, -11.5, -0.4, 1.5);

    // --- B1 UNDERGROUND LAB & ARCHIVE ---
    p('Desk_Chair_5', -14.0, -FLOOR_HEIGHT, 0.6, Math.PI, 1.25);
    p('Bookshelf_21', -1.8, -FLOOR_HEIGHT, -26.8, 0, 1.32);

    group.add(hyperGroup);
  };

  let currentPreset: LightingPreset = 'gala_gold';
  let currentPowerRestored = false;
  let activeHighlightId: string | null = null;
  let activeMissionIds = new Set<string>();
  const _targetColor = new THREE.Color();

  const setLightingState = (preset: LightingPreset, powerRestored: boolean) => {
    currentPreset = preset;
    currentPowerRestored = powerRestored;
  };

  const setElevatorFloor = (id: 'elevator_west' | 'elevator_east', floor: FloorIndex) => {
    const entry = elevatorCabs.get(id);
    if (entry) entry.targetY = FLOOR_BASE_Y[floor];
  };

  const setDestructibleBroken = (id: string, broken: boolean) => {
    const mesh = destructibleMeshes.get(id);
    if (mesh) mesh.visible = !broken;
  };

  const updateDoors = (states: DoorState[]) => {
    for (const st of states) {
      const dv = doors.get(st.id);
      if (dv) dv.targetOpen = st.isOpen;
    }
  };

  const highlightInteractable = (id: string | null, missionInteractableIds: Set<string>) => {
    activeHighlightId = id;
    activeMissionIds = missionInteractableIds;
  };

  const animate = (time: number, dt: number, px: number, py: number, pz: number) => {
    waterUniforms.uTime.value = time;
    dustMotes.rotation.y = time * 0.014;

    for (const ch of rotatingChandeliers) {
      ch.rotation.y = time * 0.045;
    }
    const cryoPulse = 0.72 + Math.sin(time * 2.4) * 0.2;
    for (const c of cryoCores) {
      (c.material as THREE.MeshStandardMaterial).emissiveIntensity = cryoPulse;
    }

    for (const entry of elevatorCabs.values()) {
      entry.cab.position.y = THREE.MathUtils.damp(entry.cab.position.y, entry.targetY, 10, dt);
    }

    const lerpRate = Math.min(1, dt * 8);
    for (const d of doors.values()) {
      const target = d.targetOpen ? 1 : 0;
      if (Math.abs(d.openProgress - target) > 0.002) {
        d.openProgress += (target - d.openProgress) * lerpRate;
        const off = d.openProgress * d.leafWidth * 0.88;
        d.leafLeft.position.x = -off;
        d.leafRight.position.x = off;
      }
    }

    const effectiveBlackout = currentPreset === 'blackout' && !currentPowerRestored;
    const isRedAlert = currentPreset === 'red_alert';
    const isStorm = currentPreset === 'climax_storm';
    const stormFlash = isStorm && Math.sin(time * 1.7) * Math.sin(time * 13.3) > 0.9 ? 1.8 : 0;
    const redPulse = 0.55 + Math.sin(time * 5.2) * 0.45;
    const flicker = effectiveBlackout ? (Math.sin(time * 27.0) > 0.86 ? 0.55 : 0.14) : 1.0;

    hemiLight.intensity = THREE.MathUtils.damp(
      hemiLight.intensity,
      effectiveBlackout ? 0.05 : isRedAlert ? 0.16 : currentPreset === 'lab_blue' ? 0.18 : 0.22 + stormFlash * 0.14,
      6,
      dt
    );
    keyLight.intensity = THREE.MathUtils.damp(
      keyLight.intensity,
      effectiveBlackout ? 0.03 : 0.26 + stormFlash * 0.3,
      6,
      dt
    );

    const playerFloor: FloorIndex = py < -2.2 ? -1 : py > 2.4 ? 1 : 0;
    // Zero-GC in-place insertion sort of anchorOrder by distance to player
    for (let i = 0; i < lightAnchors.length; i++) {
      const a = lightAnchors[i];
      const floorPen = a.floor === playerFloor ? 0 : 900;
      anchorDist[i] = floorPen + (a.x - px) * (a.x - px) + (a.z - pz) * (a.z - pz);
      anchorOrder[i] = i;
    }
    for (let i = 1; i < anchorOrder.length; i++) {
      const idx = anchorOrder[i];
      const dist = anchorDist[idx];
      let j = i - 1;
      while (j >= 0 && anchorDist[anchorOrder[j]] > dist) {
        anchorOrder[j + 1] = anchorOrder[j];
        j--;
      }
      anchorOrder[j + 1] = idx;
    }

    const damp = 1 - Math.exp(-8 * dt);
    for (let i = 0; i < pooledLights.length; i++) {
      const pl = pooledLights[i];
      const anchor = lightAnchors[anchorOrder[i]];
      if (!anchor) continue;
      pl.position.x = THREE.MathUtils.lerp(pl.position.x, anchor.x, damp);
      pl.position.y = THREE.MathUtils.lerp(pl.position.y, anchor.y, damp);
      pl.position.z = THREE.MathUtils.lerp(pl.position.z, anchor.z, damp);

      let targetHex = anchor.color;
      let targetInt = anchor.intensity;
      if (effectiveBlackout) {
        targetHex = i % 2 === 0 ? 0xe6323e : 0x334d7a;
        targetInt = anchor.intensity * flicker * 0.28;
      } else if (isRedAlert && i % 2 === 0) {
        targetHex = 0xff2842;
        targetInt = anchor.intensity * (0.55 + redPulse * 0.55);
      } else if (isStorm && stormFlash > 0.5) {
        targetHex = 0xcfe0ff;
        targetInt = anchor.intensity * 1.3;
      }

      _targetColor.setHex(targetHex);
      pl.color.lerp(_targetColor, damp);
      pl.intensity = THREE.MathUtils.lerp(pl.intensity, targetInt, damp);
      pl.distance = THREE.MathUtils.lerp(pl.distance, anchor.distance, damp);
    }

    for (const [id, mesh] of interactableMarkers) {
      const mat = mesh.material as THREE.MeshBasicMaterial;
      const isFocused = id === activeHighlightId;
      const isMission = activeMissionIds.has(id);
      if (isFocused) {
        mat.color.setHex(0xfff0aa);
        mat.opacity = 0.85 + Math.sin(time * 5) * 0.14;
        mesh.scale.setScalar(1.12 + Math.sin(time * 4) * 0.06);
      } else if (isMission) {
        mat.color.setHex(0xf0be62);
        mat.opacity = 0.72 + Math.sin(time * 3.4) * 0.16;
        mesh.scale.setScalar(1.04 + Math.sin(time * 3.4) * 0.05);
      } else {
        mat.color.setHex(0xc9a255);
        mat.opacity = 0.22;
        mesh.scale.setScalar(0.92);
      }
    }
  };

  return {
    group,
    doors,
    interactableMarkers,
    destructibleMeshes,
    setLightingState,
    setElevatorFloor,
    setDestructibleBroken,
    setInteractableMarkers,
    highlightInteractable,
    updateDoors,
    applyAssetKit,
    animate,
    dispose: () => {
      for (const d of disposables) d.dispose();
      for (const mesh of interactableMarkers.values()) {
        (mesh.material as THREE.Material).dispose();
      }
    },
  };
}
