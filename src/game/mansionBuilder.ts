import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  CORRIDOR_ZONES,
  COUNCIL_SEATS,
  DOOR_SPECS,
  INTERACTABLES,
  ROOM_ZONES,
  WALL_SEGMENTS,
} from '../../shared/mansionLayout';
import type { DoorState } from '../../shared/types';
import type { InteriorAssetKit } from './interiorAssetKit';
import type { ProceduralTextureBank } from './textures';

export interface DoorVisual {
  id: string;
  specAxis: 'x' | 'z';
  leafWidth: number;
  leafLeft: THREE.Group;
  leafRight: THREE.Group;
  openProgress: number;
  targetOpen: boolean;
  locked: boolean;
  statusLamp?: THREE.Mesh;
}

export interface MansionBuildResult {
  group: THREE.Group;
  doors: Map<string, DoorVisual>;
  interactableMarkers: Map<string, THREE.Mesh>;
  applyAssetKit: (kit: InteriorAssetKit) => void;
  animate: (time: number, dt: number, playerX: number, playerZ: number) => void;
  updateDoors: (states: DoorState[]) => void;
  highlightInteractable: (id: string | null, missionInteractableIds: Set<string>) => void;
  dispose: () => void;
}

interface RoomLightAnchor {
  x: number;
  y: number;
  z: number;
  color: number;
  intensity: number;
  distance: number;
}

export function buildLuxuryMansion(
  textures: ProceduralTextureBank,
  isSoftwareGl: boolean
): MansionBuildResult {
  const group = new THREE.Group();
  const furnitureGroup = new THREE.Group();
  group.add(furnitureGroup);
  const disposables: Array<{ dispose: () => void }> = [];

  const tGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const tMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };

  // ==================== 1. SHARED PBR MATERIALS ====================
  const noirMarbleMat = tMat(
    new THREE.MeshStandardMaterial({
      map: textures.noirMarble,
      bumpMap: textures.marbleBump,
      bumpScale: 0.015,
      roughness: 0.46,
      metalness: 0.05,
    })
  );
  const calacattaMat = tMat(
    new THREE.MeshStandardMaterial({
      map: textures.calacattaMarble,
      color: 0xa49a8d,
      bumpMap: textures.marbleBump,
      bumpScale: 0.012,
      roughness: 0.52,
      metalness: 0.04,
    })
  );
  const walnutParquetMat = tMat(
    new THREE.MeshStandardMaterial({
      map: textures.walnutParquet,
      bumpMap: textures.woodBump,
      bumpScale: 0.02,
      roughness: 0.48,
      metalness: 0.04,
    })
  );
  const damaskWallMat = tMat(
    new THREE.MeshStandardMaterial({
      map: textures.damaskWall,
      bumpMap: textures.wallBump,
      bumpScale: 0.025,
      roughness: 0.68,
      metalness: 0.06,
    })
  );
  const darkWoodDadoMat = tMat(
    new THREE.MeshStandardMaterial({
      color: 0x321e13,
      bumpMap: textures.woodBump,
      bumpScale: 0.018,
      roughness: 0.44,
      metalness: 0.08,
    })
  );
  const creamPlasterMat = tMat(
    new THREE.MeshStandardMaterial({ color: 0xc8bfa8, roughness: 0.72, metalness: 0.04 })
  );
  const ceilingCofferMat = tMat(
    new THREE.MeshStandardMaterial({ map: textures.ceilingCoffer, roughness: 0.66, metalness: 0.08 })
  );
  const secretBrickMat = tMat(
    new THREE.MeshStandardMaterial({ map: textures.secretBrick, roughness: 0.88, metalness: 0.04 })
  );
  const conservatoryStoneMat = tMat(
    new THREE.MeshStandardMaterial({
      map: textures.conservatoryStone,
      bumpMap: textures.stoneBump,
      bumpScale: 0.022,
      roughness: 0.56,
      metalness: 0.08,
    })
  );
  const kitchenTileMat = tMat(
    new THREE.MeshStandardMaterial({ map: textures.kitchenTile, roughness: 0.24, metalness: 0.1 })
  );
  const vaultSteelMat = tMat(
    new THREE.MeshStandardMaterial({ map: textures.vaultSteel, roughness: 0.36, metalness: 0.45 })
  );
  const goldMat = tMat(
    new THREE.MeshStandardMaterial({ color: 0xdca952, roughness: 0.22, metalness: 0.88 })
  );
  const darkBrassMat = tMat(
    new THREE.MeshStandardMaterial({ color: 0x8a672e, roughness: 0.34, metalness: 0.82 })
  );
  const darkCabMat = tMat(
    new THREE.MeshStandardMaterial({ color: 0x20232b, roughness: 0.48, metalness: 0.28 })
  );
  const walnutTableMat = tMat(
    new THREE.MeshStandardMaterial({ color: 0x5d351b, roughness: 0.28, metalness: 0.12 })
  );
  const crimsonMat = tMat(new THREE.MeshStandardMaterial({ color: 0x6e1420, roughness: 0.84 }));
  const leatherDarkMat = tMat(new THREE.MeshStandardMaterial({ color: 0x2b201c, roughness: 0.48 }));
  const charcoalSofaMat = tMat(new THREE.MeshStandardMaterial({ color: 0x32363e, roughness: 0.82 }));
  const steelMat = tMat(new THREE.MeshStandardMaterial({ color: 0x8c96a6, roughness: 0.28, metalness: 0.8 }));
  const counterMat = tMat(new THREE.MeshStandardMaterial({ color: 0xe6e0d4, roughness: 0.26, metalness: 0.08 }));
  const ironFrameMat = tMat(new THREE.MeshStandardMaterial({ color: 0x171a20, roughness: 0.38, metalness: 0.78 }));
  const foliageMat = tMat(new THREE.MeshStandardMaterial({ color: 0x2d6235, roughness: 0.78 }));
  const foliageDarkMat = tMat(new THREE.MeshStandardMaterial({ color: 0x1c4122, roughness: 0.84 }));

  const nightGlassMat = tMat(
    new THREE.MeshStandardMaterial({
      map: textures.nightWindow,
      emissive: 0x183058,
      emissiveMap: textures.nightWindow,
      emissiveIntensity: 0.85,
      roughness: 0.1,
      metalness: 0.25,
    })
  );
  const skylightGlassMat = tMat(
    new THREE.MeshStandardMaterial({
      color: 0x1c3154,
      emissive: 0x162b4d,
      emissiveIntensity: 0.9,
      roughness: 0.15,
      metalness: 0.15,
    })
  );
  const glassDoorMat = tMat(
    new THREE.MeshStandardMaterial({
      color: 0xffd89c,
      emissive: 0x4d3110,
      emissiveIntensity: 0.35,
      transparent: true,
      opacity: 0.48,
      roughness: 0.1,
      metalness: 0.2,
    })
  );
  const glassCyanMat = tMat(
    new THREE.MeshStandardMaterial({
      color: 0x4ccbff,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.95,
      transparent: true,
      opacity: 0.76,
      roughness: 0.12,
      metalness: 0.2,
    })
  );
  const lampGlowWarm = tMat(new THREE.MeshBasicMaterial({ color: 0xffe4ab }));
  const lampGlowCyan = tMat(new THREE.MeshBasicMaterial({ color: 0x62dcff }));

  // ==================== 2. STATIC GEOMETRY MERGE BUCKETS (ZERO LAG!) ====================
  // Batching static boxes by material keeps the entire enclosed mansion shell under ~15 draw calls.
  const mergeBuckets = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const _boxProto = new THREE.BoxGeometry(1, 1, 1);
  const _m4 = new THREE.Matrix4();
  const _pos = new THREE.Vector3();
  const _quat = new THREE.Quaternion();
  const _scl = new THREE.Vector3();

  const pushStaticBox = (
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number
  ) => {
    const g = _boxProto.clone();
    _pos.set(x, y, z);
    _quat.identity();
    _scl.set(w, h, d);
    _m4.compose(_pos, _quat, _scl);
    g.applyMatrix4(_m4);
    let arr = mergeBuckets.get(mat);
    if (!arr) {
      arr = [];
      mergeBuckets.set(mat, arr);
    }
    arr.push(g);
  };

  const unitBox = tGeo(new THREE.BoxGeometry(1, 1, 1));
  const unitCyl = tGeo(new THREE.CylinderGeometry(1, 1, 1, 16));

  const addBox = (
    parent: THREE.Object3D,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    castShadow = false,
    receiveShadow = true
  ) => {
    const m = new THREE.Mesh(unitBox, mat);
    m.scale.set(w, h, d);
    m.position.set(x, y, z);
    m.castShadow = castShadow && !isSoftwareGl;
    m.receiveShadow = receiveShadow;
    parent.add(m);
    return m;
  };

  const addCyl = (
    parent: THREE.Object3D,
    x: number,
    y: number,
    z: number,
    rt: number,
    h: number,
    mat: THREE.Material,
    castShadow = false
  ) => {
    const m = new THREE.Mesh(unitCyl, mat);
    m.scale.set(rt, h, rt);
    m.position.set(x, y, z);
    m.castShadow = castShadow && !isSoftwareGl;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  // ==================== 3. FLOORS, COFFERED CEILINGS & ROOF SKYLIGHTS ====================
  const floorStyleMat: Record<string, THREE.Material> = {
    marble: noirMarbleMat,
    walnut: walnutParquetMat,
    carpet_burgundy: walnutParquetMat,
    carpet_emerald: walnutParquetMat,
    terrazzo: calacattaMat,
    kitchen_tile: kitchenTileMat,
    slate: vaultSteelMat,
    stone: vaultSteelMat,
    deck_steel: vaultSteelMat,
    garden: conservatoryStoneMat,
  };

  for (const r of ROOM_ZONES) {
    if (r.id === 'secret_passage') continue;
    const w = r.maxX - r.minX;
    const d = r.maxZ - r.minZ;
    const cx = (r.minX + r.maxX) * 0.5;
    const cz = (r.minZ + r.maxZ) * 0.5;

    // Ground floor slab (top flush at y = 0)
    const fMat = r.id === 'entrance' ? calacattaMat : floorStyleMat[r.floorStyle] ?? noirMarbleMat;
    pushStaticBox(fMat, cx, -0.06, cz, w, 0.12, d);

    // Enclosed real architectural ceiling for every room!
    if (r.id === 'garden') {
      // Conservatory: iron-ribbed night glass skylight roof (completely enclosed!)
      pushStaticBox(skylightGlassMat, cx, r.ceilingY + 0.08, cz, w, 0.16, d);
      for (let gx = r.minX + 4; gx < r.maxX; gx += 6) {
        pushStaticBox(ironFrameMat, gx, r.ceilingY - 0.06, cz, 0.18, 0.18, d);
      }
      for (let gz = r.minZ + 3; gz < r.maxZ; gz += 3.2) {
        pushStaticBox(ironFrameMat, cx, r.ceilingY - 0.06, gz, w, 0.16, 0.18);
      }
    } else if (r.id === 'grand_hall') {
      // Central Hall: coffered perimeter ceiling + backlit frosted atrium skylight oculus
      pushStaticBox(ceilingCofferMat, cx, r.ceilingY + 0.08, cz, w, 0.16, d);
      pushStaticBox(darkWoodDadoMat, cx, r.ceilingY - 0.1, cz, 6.6, 0.18, 6.6);
      pushStaticBox(skylightGlassMat, cx, r.ceilingY - 0.02, cz, 5.8, 0.06, 5.8);
      pushStaticBox(goldMat, cx, r.ceilingY - 0.19, cz - 3.3, 6.6, 0.06, 0.12);
      pushStaticBox(goldMat, cx, r.ceilingY - 0.19, cz + 3.3, 6.6, 0.06, 0.12);
    } else {
      pushStaticBox(ceilingCofferMat, cx, r.ceilingY + 0.08, cz, w, 0.16, d);
      // Coffered wood ceiling beams every ~4.5m
      const beamCount = Math.max(1, Math.floor(d / 4.5));
      for (let b = 1; b <= beamCount; b++) {
        const bz = r.minZ + (b * d) / (beamCount + 1);
        pushStaticBox(darkWoodDadoMat, cx, r.ceilingY - 0.09, bz, w - 0.2, 0.18, 0.22);
      }
    }
  }

  for (const c of CORRIDOR_ZONES) {
    const w = c.maxX - c.minX;
    const d = c.maxZ - c.minZ;
    const cx = (c.minX + c.maxX) * 0.5;
    const cz = (c.minZ + c.maxZ) * 0.5;
    pushStaticBox(c.secret ? secretBrickMat : noirMarbleMat, cx, -0.06, cz, w, 0.12, d);
    pushStaticBox(c.secret ? secretBrickMat : ceilingCofferMat, cx, c.ceilingY + 0.08, cz, w, 0.16, d);
    if (!c.secret && c.id !== 'cor_ballroom_stairs') {
      pushStaticBox(darkBrassMat, cx - 1.05, 0.008, cz, 0.06, 0.016, d - 1.4);
      pushStaticBox(darkBrassMat, cx + 1.05, 0.008, cz, 0.06, 0.016, d - 1.4);
    }
  }

  // ==================== 4. FULL-HEIGHT ENCLOSED MANSION WALLS & DOOR CASINGS ====================
  const buildWallSection = (
    cx: number,
    cz: number,
    len: number,
    thick: number,
    yStart: number,
    yEnd: number,
    isHoriz: boolean,
    isSecret: boolean,
    isWindowWall: boolean
  ) => {
    const h = yEnd - yStart;
    if (h <= 0.05) return;
    const w = isHoriz ? len : thick;
    const d = isHoriz ? thick : len;

    if (isSecret) {
      pushStaticBox(secretBrickMat, cx, yStart + h * 0.5, cz, w, h, d);
      return;
    }

    if (isWindowWall) {
      // Lower limestone knee-wall + tall stormy night glass panels + iron pilasters
      const kneeTop = Math.min(yEnd, 1.05);
      if (kneeTop > yStart) {
        const kh = kneeTop - yStart;
        pushStaticBox(calacattaMat, cx, yStart + kh * 0.5, cz, w, kh, d);
        pushStaticBox(darkBrassMat, cx, kneeTop, cz, w + 0.05, 0.07, d + 0.05);
      }
      if (yEnd > kneeTop + 0.2) {
        const gh = yEnd - kneeTop - 0.18;
        pushStaticBox(nightGlassMat, cx, kneeTop + gh * 0.5, cz, isHoriz ? len : 0.12, gh, isHoriz ? 0.12 : len);
        // Pilasters every 4m
        const steps = Math.max(1, Math.floor(len / 4));
        for (let i = 0; i <= steps; i++) {
          const offset = -len * 0.5 + (i * len) / steps;
          const px = isHoriz ? cx + offset : cx;
          const pz = isHoriz ? cz : cz + offset;
          pushStaticBox(ironFrameMat, px, yStart + h * 0.5, pz, 0.24, h, 0.24);
        }
        pushStaticBox(ironFrameMat, cx, yEnd - 0.09, cz, w + 0.04, 0.18, d + 0.04);
      }
      return;
    }

    // Standard luxury interior wall: walnut dado (0..1.35m) + silk damask upper (1.35m..h) + moldings
    const dadoTop = 1.35;
    if (yStart < dadoTop) {
      const top = Math.min(yEnd, dadoTop);
      const dh = top - yStart;
      pushStaticBox(darkWoodDadoMat, cx, yStart + dh * 0.5, cz, w, dh, d);
      if (yStart < 0.16) {
        pushStaticBox(darkCabMat, cx, 0.08, cz, w + 0.04, 0.16, d + 0.04);
      }
      if (yEnd >= dadoTop) {
        pushStaticBox(darkBrassMat, cx, dadoTop, cz, w + 0.05, 0.06, d + 0.05);
      }
    }
    if (yEnd > dadoTop) {
      const bot = Math.max(yStart, dadoTop);
      const uh = yEnd - bot;
      pushStaticBox(damaskWallMat, cx, bot + uh * 0.5, cz, w, uh, d);
    }
    // Crown molding at wall top
    pushStaticBox(creamPlasterMat, cx, yEnd - 0.09, cz, w + 0.06, 0.18, d + 0.06);
  };

  for (const w of WALL_SEGMENTS) {
    const thick = w.thickness ?? 0.42;
    const isHoriz = Math.abs(w.z2 - w.z1) < 0.001;
    const len = isHoriz ? Math.abs(w.x2 - w.x1) : Math.abs(w.z2 - w.z1);
    const start = isHoriz ? Math.min(w.x1, w.x2) : Math.min(w.z1, w.z2);
    const fixed = isHoriz ? w.z1 : w.x1;
    const openings = [...(w.openings ?? [])].sort((a, b) => a.at - b.at);

    let cursor = 0;
    for (const op of openings) {
      const opStart = op.at - op.width * 0.5;
      const opEnd = op.at + op.width * 0.5;
      if (opStart > cursor + 0.05) {
        const segLen = opStart - cursor;
        const mid = start + cursor + segLen * 0.5;
        buildWallSection(
          isHoriz ? mid : fixed,
          isHoriz ? fixed : mid,
          segLen,
          thick,
          0,
          w.height,
          isHoriz,
          Boolean(w.secretWall),
          Boolean(w.windowWall)
        );
      }

      // Lintel header above doorway/archway (from op.height up to w.height)
      const opMid = start + op.at;
      const opCx = isHoriz ? opMid : fixed;
      const opCz = isHoriz ? fixed : opMid;
      if (w.height > op.height + 0.1) {
        buildWallSection(
          opCx,
          opCz,
          op.width,
          thick,
          op.height,
          w.height,
          isHoriz,
          Boolean(w.secretWall),
          false
        );
      }

      // Architectural doorway jambs & header casing
      if (!op.secret) {
        const jambThick = thick + 0.08;
        const j1 = start + opStart;
        const j2 = start + opEnd;
        pushStaticBox(
          darkWoodDadoMat,
          isHoriz ? j1 : fixed,
          op.height * 0.5,
          isHoriz ? fixed : j1,
          isHoriz ? 0.14 : jambThick,
          op.height,
          isHoriz ? jambThick : 0.14
        );
        pushStaticBox(
          darkWoodDadoMat,
          isHoriz ? j2 : fixed,
          op.height * 0.5,
          isHoriz ? fixed : j2,
          isHoriz ? 0.14 : jambThick,
          op.height,
          isHoriz ? jambThick : 0.14
        );
        pushStaticBox(
          goldMat,
          opCx,
          op.height + 0.05,
          opCz,
          isHoriz ? op.width + 0.24 : jambThick + 0.04,
          0.1,
          isHoriz ? jambThick + 0.04 : op.width + 0.24
        );
      }

      cursor = opEnd;
    }

    if (len > cursor + 0.05) {
      const segLen = len - cursor;
      const mid = start + cursor + segLen * 0.5;
      buildWallSection(
        isHoriz ? mid : fixed,
        isHoriz ? fixed : mid,
        segLen,
        thick,
        0,
        w.height,
        isHoriz,
        Boolean(w.secretWall),
        Boolean(w.windowWall)
      );
    }
  }

  // ==================== 5. ANIMATED DOORS ====================
  const doors = new Map<string, DoorVisual>();
  const doorLampOpenMat = tMat(new THREE.MeshBasicMaterial({ color: 0x38d9a9 }));
  const doorLampClosedMat = tMat(new THREE.MeshBasicMaterial({ color: 0xe64962 }));
  const doorSecretMat = tMat(
    new THREE.MeshStandardMaterial({ map: textures.damaskWall, roughness: 0.65, metalness: 0.08 })
  );

  for (const spec of DOOR_SPECS) {
    const dGroup = new THREE.Group();
    dGroup.position.set(spec.x, 0, spec.z);
    if (spec.axis === 'z') dGroup.rotation.y = Math.PI / 2;

    const leafW = spec.width * 0.5;
    const leafH = spec.height - 0.04;

    const buildLeaf = (dir: -1 | 1) => {
      const lg = new THREE.Group();
      const cx = dir * leafW * 0.5;
      if (spec.secret) {
        const panel = new THREE.Mesh(unitBox, doorSecretMat);
        panel.scale.set(leafW - 0.04, leafH, 0.16);
        panel.position.set(cx, leafH * 0.5, 0);
        lg.add(panel);
      } else {
        const glass = new THREE.Mesh(unitBox, glassDoorMat);
        glass.scale.set(leafW - 0.2, leafH - 0.34, 0.06);
        glass.position.set(cx, leafH * 0.52, 0);
        lg.add(glass);

        addBox(lg, cx, leafH - 0.08, 0, leafW - 0.06, 0.16, 0.14, walnutTableMat);
        addBox(lg, cx, 0.18, 0, leafW - 0.06, 0.36, 0.14, walnutTableMat);
        addBox(lg, dir * (leafW - 0.08), leafH * 0.5, 0, 0.12, leafH, 0.14, walnutTableMat);
        addBox(lg, dir * 0.08, leafH * 0.5, 0, 0.12, leafH, 0.14, walnutTableMat);
        addBox(lg, cx, leafH * 0.52, 0, leafW - 0.14, 0.06, 0.1, goldMat);
        // Brass handle
        addBox(lg, dir * 0.18, 1.05, 0.09, 0.05, 0.22, 0.05, goldMat);
        addBox(lg, dir * 0.18, 1.05, -0.09, 0.05, 0.22, 0.05, goldMat);
      }
      return lg;
    };

    const leafLeft = buildLeaf(-1);
    const leafRight = buildLeaf(1);

    const statusLamp = new THREE.Mesh(
      tGeo(new THREE.BoxGeometry(0.28, 0.06, 0.18)),
      spec.defaultOpen ? doorLampOpenMat : doorLampClosedMat
    );
    statusLamp.position.set(0, leafH + 0.12, 0);
    if (!spec.secret) dGroup.add(statusLamp);

    dGroup.add(leafLeft, leafRight);
    group.add(dGroup);

    const openOffset = leafW * 0.88;
    if (spec.defaultOpen) {
      leafLeft.position.x = -openOffset;
      leafRight.position.x = openOffset;
    }

    doors.set(spec.id, {
      id: spec.id,
      specAxis: spec.axis,
      leafWidth: leafW,
      leafLeft,
      leafRight,
      openProgress: spec.defaultOpen ? 1 : 0,
      targetOpen: spec.defaultOpen,
      locked: false,
      statusLamp: spec.secret ? undefined : statusLamp,
    });
  }

  // ==================== 6. ARCHITECTURAL DETAILS, WINDOWS & CHANDELIERS ====================
  const lightAnchors: RoomLightAnchor[] = [];
  const registerLight = (x: number, y: number, z: number, color: number, intensity: number, distance: number) => {
    lightAnchors.push({ x, y, z, color, intensity, distance });
  };

  // Helper: Multi-part hanging crystal & brass chandelier
  const rotatingChandeliers: THREE.Group[] = [];
  const addChandelier = (x: number, ceilingY: number, z: number, radius = 1.15, color = 0xffc878, intensity = 22) => {
    const cg = new THREE.Group();
    const dropY = ceilingY - 1.35;
    cg.position.set(x, dropY, z);
    // Brass suspension rod to ceiling
    addCyl(cg, 0, 0.68, 0, 0.035, 1.35, goldMat);
    addCyl(cg, 0, 1.32, 0, 0.18, 0.08, goldMat);
    const ring = new THREE.Mesh(tGeo(new THREE.TorusGeometry(radius, 0.045, 8, 22)), goldMat);
    ring.rotation.x = Math.PI / 2;
    cg.add(ring);
    const bulbCount = 8;
    for (let i = 0; i < bulbCount; i++) {
      const a = (i / bulbCount) * Math.PI * 2;
      const bulb = new THREE.Mesh(tGeo(new THREE.OctahedronGeometry(0.09, 0)), lampGlowWarm);
      bulb.position.set(Math.cos(a) * radius, 0.06, Math.sin(a) * radius);
      cg.add(bulb);
    }
    group.add(cg);
    rotatingChandeliers.push(cg);
    registerLight(x, dropY - 0.15, z, color, intensity, 19);
  };

  // Helper: Framed oil painting mounted flush on wall
  const addPainting = (x: number, y: number, z: number, w: number, h: number, rotY: number, tex: THREE.CanvasTexture) => {
    const fg = new THREE.Group();
    fg.position.set(x, y, z);
    fg.rotation.y = rotY;
    addBox(fg, 0, 0, 0, w + 0.16, h + 0.16, 0.06, goldMat);
    const art = new THREE.Mesh(
      tGeo(new THREE.PlaneGeometry(w, h)),
      tMat(new THREE.MeshBasicMaterial({ map: tex }))
    );
    art.position.z = 0.036;
    fg.add(art);
    group.add(fg);
  };

  // Helper: Tall arched night window mounted on interior perimeter walls
  const addWallWindow = (x: number, y: number, z: number, w: number, h: number, rotY: number) => {
    const wg = new THREE.Group();
    wg.position.set(x, y, z);
    wg.rotation.y = rotY;
    addBox(wg, 0, 0, 0, w + 0.22, h + 0.22, 0.1, darkWoodDadoMat);
    const pane = new THREE.Mesh(
      tGeo(new THREE.PlaneGeometry(w, h)),
      nightGlassMat
    );
    pane.position.z = 0.056;
    wg.add(pane);
    group.add(wg);
  };

  // Helper: Brass floor lamp
  const addLamp = (parent: THREE.Object3D, x: number, h: number, z: number) => {
    addCyl(parent, x, h * 0.5, z, 0.035, h, goldMat);
    addCyl(parent, x, 0.04, z, 0.16, 0.08, darkCabMat);
    const shade = new THREE.Mesh(tGeo(new THREE.CylinderGeometry(0.14, 0.24, 0.24, 12)), lampGlowWarm);
    shade.position.set(x, h + 0.06, z);
    parent.add(shade);
  };

  // Instanced Potted Palms (fallback until GLB botanical trees hydrate)
  const plantLocations: Array<[number, number, number]> = [
    [-6.6, 16.0, 1.0],
    [6.6, 16.0, 1.0],
    [-6.2, 8.2, 1.15],
    [6.2, 8.2, 1.15],
    [-6.2, -5.2, 1.15],
    [6.2, -5.2, 1.15],
    [-6.6, -11.4, 1.0],
    [6.6, -11.4, 1.0],
    [-12.6, 15.2, 0.9],
    [-12.6, 3.2, 0.9],
    [12.8, 6.8, 0.95],
    [12.5, 3.4, 0.85],
    [-8.5, 22.0, 1.2],
    [8.5, 22.0, 1.2],
    [-15.0, 24.0, 1.15],
    [15.0, 24.0, 1.15],
  ];
  const potInst = new THREE.InstancedMesh(tGeo(new THREE.CylinderGeometry(0.24, 0.22, 0.52, 12)), darkCabMat, plantLocations.length);
  const leafInst = new THREE.InstancedMesh(tGeo(new THREE.DodecahedronGeometry(0.42, 0)), foliageMat, plantLocations.length);
  const leafTopInst = new THREE.InstancedMesh(tGeo(new THREE.DodecahedronGeometry(0.28, 0)), foliageDarkMat, plantLocations.length);
  const dummy = new THREE.Object3D();
  plantLocations.forEach(([px, pz, sc], i) => {
    dummy.position.set(px, 0.26 * sc, pz);
    dummy.scale.setScalar(sc);
    dummy.rotation.set(0, i * 0.6, 0);
    dummy.updateMatrix();
    potInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(px, 0.86 * sc, pz);
    dummy.scale.set(sc * 1.08, sc, sc * 1.08);
    dummy.updateMatrix();
    leafInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(px + 0.14 * sc, 1.08 * sc, pz - 0.1 * sc);
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    leafTopInst.setMatrixAt(i, dummy.matrix);
  });
  potInst.computeBoundingSphere();
  leafInst.computeBoundingSphere();
  leafTopInst.computeBoundingSphere();
  furnitureGroup.add(potInst, leafInst, leafTopInst);

  // Instanced Wall Sconces across rooms & secret passages
  const sconceLocations: Array<[number, number, number, number]> = [
    [-4.0, 2.2, 16.72, 0],
    [4.0, 2.2, 16.72, 0],
    [-7.72, 2.5, 2.2, Math.PI / 2],
    [7.72, 2.5, 2.2, -Math.PI / 2],
    [-5.4, 2.5, -6.72, 0],
    [5.4, 2.5, -6.72, 0],
    [-25.5, 2.3, 6.0, Math.PI / 2],
    [-25.5, 2.3, -8.0, Math.PI / 2],
    [25.5, 2.3, 6.0, -Math.PI / 2],
    [25.5, 2.3, -8.0, -Math.PI / 2],
  ];
  const sconceBackInst = new THREE.InstancedMesh(tGeo(new THREE.BoxGeometry(0.18, 0.34, 0.08)), goldMat, sconceLocations.length);
  const sconceBulbInst = new THREE.InstancedMesh(tGeo(new THREE.BoxGeometry(0.12, 0.18, 0.1)), lampGlowWarm, sconceLocations.length);
  sconceLocations.forEach(([sx, sy, sz, ry], i) => {
    dummy.position.set(sx, sy, sz);
    dummy.rotation.set(0, ry, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    sconceBackInst.setMatrixAt(i, dummy.matrix);
    dummy.position.set(sx, sy + 0.04, sz);
    dummy.updateMatrix();
    sconceBulbInst.setMatrixAt(i, dummy.matrix);
  });
  sconceBackInst.computeBoundingSphere();
  sconceBulbInst.computeBoundingSphere();
  group.add(sconceBackInst, sconceBulbInst);

  // ==================== 7. OPULENT ROOM INTERIORS ====================
  // --- GRAND ENTRANCE (X:-8..8, Z:10..17) ---
  addBox(furnitureGroup, -5.2, 0.52, 15.2, 2.2, 1.04, 1.2, darkWoodDadoMat, true);
  addBox(furnitureGroup, -5.2, 1.06, 15.2, 2.3, 0.06, 1.3, goldMat);
  addLamp(furnitureGroup, -5.2, 1.4, 15.2);
  addBox(furnitureGroup, 5.2, 0.56, 13.6, 2.1, 1.12, 1.7, darkWoodDadoMat, true);
  addBox(furnitureGroup, 5.2, 1.14, 13.6, 2.22, 0.08, 1.82, walnutTableMat);
  addBox(furnitureGroup, 5.2, 0.1, 13.6, 2.16, 0.16, 1.76, goldMat);
  addLamp(furnitureGroup, 5.2, 1.42, 13.6);
  addChandelier(0, 4.5, 13.5, 0.9, 0xffd088, 18);

  // --- GRAND CENTRAL HALL (X:-8..8, Z:-7..10) ---
  const emblemGeo = tGeo(new THREE.PlaneGeometry(8.8, 8.8));
  emblemGeo.rotateX(-Math.PI / 2);
  const emblemMat = tMat(
    new THREE.MeshBasicMaterial({
      map: textures.circleEmblem,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    })
  );
  const emblem = new THREE.Mesh(emblemGeo, emblemMat);
  emblem.position.set(0, 0.025, 1.5);
  emblem.renderOrder = 3;
  group.add(emblem);
  // Four fluted marble columns framing the atrium corners
  for (const [colX, colZ] of [
    [-6.2, 8.5],
    [6.2, 8.5],
    [-6.2, -5.2],
    [6.2, -5.2],
  ]) {
    addBox(group, colX, 0.25, colZ, 0.95, 0.5, 0.95, darkCabMat, true);
    addCyl(group, colX, 2.75, colZ, 0.34, 4.6, calacattaMat, true);
    addBox(group, colX, 5.2, colZ, 0.92, 0.35, 0.92, goldMat);
  }
  addPainting(-5.5, 2.2, 9.74, 1.8, 1.2, Math.PI, textures.paintingA);
  addPainting(5.5, 2.2, 9.74, 1.8, 1.2, Math.PI, textures.paintingB);
  addChandelier(0, 5.4, 1.5, 1.45, 0xffd48e, 26);

  // --- GRAND STAIRCASE TRANSITION (Z:-10..-7) ---
  for (let i = 0; i < 6; i++) {
    const sz = -7.25 - i * 0.46;
    const sy = 0.05 + i * 0.045;
    addBox(group, 0, sy * 0.5, sz, 6.2, sy, 0.44, calacattaMat, false, true);
    addBox(group, 0, sy + 0.012, sz, 3.8, 0.02, 0.46, crimsonMat, false, true);
    addBox(group, -1.94, sy + 0.015, sz, 0.08, 0.02, 0.46, goldMat, false, false);
    addBox(group, 1.94, sy + 0.015, sz, 0.08, 0.02, 0.46, goldMat, false, false);
  }
  addLamp(group, -3.6, 1.85, -7.2);
  addLamp(group, 3.6, 1.85, -7.2);

  // --- BALLROOM / GRAND COUNCIL CHAMBER (X:-8..8, Z:-22..-10) ---
  const ballroomRug = new THREE.Mesh(
    tGeo(new THREE.PlaneGeometry(11.6, 8.6)),
    tMat(new THREE.MeshStandardMaterial({ map: textures.crimsonVelvetRug, roughness: 0.9 }))
  );
  ballroomRug.rotation.x = -Math.PI / 2;
  ballroomRug.position.set(0, 0.02, -16.0);
  ballroomRug.receiveShadow = true;
  group.add(ballroomRug);

  const tblBase = new THREE.Mesh(tGeo(new THREE.CylinderGeometry(1.9, 2.1, 0.72, 20)), darkWoodDadoMat);
  tblBase.scale.set(1.22, 1, 0.76);
  tblBase.position.set(0, 0.36, -16.0);
  tblBase.castShadow = !isSoftwareGl;
  group.add(tblBase);
  const tblTop = new THREE.Mesh(tGeo(new THREE.CylinderGeometry(2.15, 2.15, 0.1, 22)), walnutTableMat);
  tblTop.scale.set(1.22, 1, 0.76);
  tblTop.position.set(0, 0.76, -16.0);
  tblTop.castShadow = !isSoftwareGl;
  group.add(tblTop);
  const tblRim = new THREE.Mesh(tGeo(new THREE.TorusGeometry(2.16, 0.05, 8, 26)), goldMat);
  tblRim.rotation.x = Math.PI / 2;
  tblRim.scale.set(1.22, 0.76, 1);
  tblRim.position.set(0, 0.78, -16.0);
  group.add(tblRim);
  addCyl(group, 0, 0.88, -16.0, 0.32, 0.12, goldMat);
  const centerFloral = new THREE.Mesh(tGeo(new THREE.DodecahedronGeometry(0.28, 0)), foliageMat);
  centerFloral.position.set(0, 1.04, -16.0);
  group.add(centerFloral);

  for (const s of COUNCIL_SEATS) {
    const cg = new THREE.Group();
    cg.position.set(s.x, 0, s.z);
    cg.rotation.y = s.yaw;
    addBox(cg, 0, 0.44, 0, 0.56, 0.12, 0.54, s.isChairman ? crimsonMat : leatherDarkMat, true);
    addBox(cg, 0, 0.82, -0.24, 0.54, 0.68, 0.1, s.isChairman ? crimsonMat : leatherDarkMat, true);
    addBox(cg, 0, 0.22, 0, 0.14, 0.44, 0.14, goldMat);
    group.add(cg);
  }
  for (const dx of [-6.9, -2.5, 2.5, 6.9]) {
    addBox(group, dx, 2.1, -21.65, 0.78, 4.2, 0.24, crimsonMat);
    addBox(group, dx, 4.22, -21.6, 0.88, 0.12, 0.28, goldMat);
  }
  addPainting(0, 2.4, -21.74, 2.6, 1.5, 0, textures.paintingA);
  addChandelier(0, 5.2, -16.0, 1.5, 0xffc670, 24);

  // --- FIRESIDE LOUNGE (X:-24..-11, Z:5..17) ---
  const loungeRug = new THREE.Mesh(
    tGeo(new THREE.PlaneGeometry(9.6, 7.8)),
    tMat(new THREE.MeshStandardMaterial({ map: textures.persianRug, roughness: 0.9 }))
  );
  loungeRug.rotation.x = -Math.PI / 2;
  loungeRug.position.set(-17.5, 0.02, 11.2);
  loungeRug.receiveShadow = true;
  furnitureGroup.add(loungeRug);
  addBox(furnitureGroup, -17.5, 0.34, 11.2, 2.8, 0.12, 1.6, walnutTableMat, true);
  addBox(furnitureGroup, -17.5, 0.18, 11.2, 2.2, 0.28, 1.2, darkCabMat);
  addBox(furnitureGroup, -17.5, 0.45, 7.8, 4.2, 0.72, 1.1, charcoalSofaMat, true);
  addBox(furnitureGroup, -17.5, 0.45, 14.4, 4.2, 0.72, 1.1, charcoalSofaMat, true);
  addBox(furnitureGroup, -21.6, 0.45, 11.2, 1.1, 0.72, 3.4, charcoalSofaMat, true);
  // Carved marble hearth fireplace on south-west wall (kept permanently)
  addBox(group, -23.4, 1.2, 14.6, 0.65, 2.4, 2.6, calacattaMat, true);
  const fireEmberMat = tMat(new THREE.MeshBasicMaterial({ color: 0xff7b28 }));
  const fireEmber = new THREE.Mesh(tGeo(new THREE.BoxGeometry(0.24, 0.55, 1.1)), fireEmberMat);
  fireEmber.position.set(-23.02, 0.45, 14.6);
  group.add(fireEmber);
  addWallWindow(-23.74, 2.3, 8.2, 1.8, 2.1, Math.PI / 2);
  addLamp(furnitureGroup, -22.2, 1.75, 15.6);
  addChandelier(-17.5, 4.1, 11.2, 0.85, 0xffb868, 18);

  // --- LIBRARY (X:-24..-11, Z:-7..5) ---
  const libRug = new THREE.Mesh(
    tGeo(new THREE.PlaneGeometry(9.6, 7.8)),
    tMat(new THREE.MeshStandardMaterial({ map: textures.emeraldRug, roughness: 0.9 }))
  );
  libRug.rotation.x = -Math.PI / 2;
  libRug.position.set(-17.5, 0.02, -1.0);
  libRug.receiveShadow = true;
  furnitureGroup.add(libRug);
  const shelfMat = tMat(new THREE.MeshStandardMaterial({ map: textures.bookshelf, roughness: 0.7 }));
  for (const bz of [-4.6, 2.6]) {
    addBox(furnitureGroup, -23.3, 1.65, bz, 0.75, 3.3, 3.6, shelfMat, true);
  }
  addBox(furnitureGroup, -17.5, 0.42, -1.0, 3.0, 0.84, 2.1, walnutTableMat, true);
  addBox(furnitureGroup, -17.5, 0.88, -1.0, 3.1, 0.06, 2.2, goldMat);
  addLamp(furnitureGroup, -18.2, 1.25, -1.0);
  addWallWindow(-23.74, 2.3, -1.0, 1.8, 2.1, Math.PI / 2);
  addChandelier(-17.5, 4.1, -1.0, 0.85, 0xffd284, 18);

  // --- PRIVATE STUDY (X:-24..-11, Z:-22..-7) ---
  const studyRug = new THREE.Mesh(
    tGeo(new THREE.PlaneGeometry(9.6, 8.8)),
    tMat(new THREE.MeshStandardMaterial({ map: textures.persianRug, roughness: 0.9 }))
  );
  studyRug.rotation.x = -Math.PI / 2;
  studyRug.position.set(-17.5, 0.02, -14.8);
  studyRug.receiveShadow = true;
  furnitureGroup.add(studyRug);
  addBox(furnitureGroup, -17.5, 0.44, -14.8, 3.9, 0.88, 1.6, walnutTableMat, true);
  addBox(furnitureGroup, -17.5, 0.9, -14.8, 4.0, 0.06, 1.7, goldMat);
  addBox(furnitureGroup, -17.5, 0.56, -16.2, 0.86, 1.12, 0.82, crimsonMat, true);
  // Wall Safe (mission target, kept permanently)
  addBox(group, -22.6, 0.9, -19.2, 1.2, 1.8, 1.1, darkCabMat, true);
  addBox(group, -21.95, 0.9, -19.2, 0.1, 1.4, 0.9, steelMat);
  addPainting(-17.5, 2.2, -21.74, 2.2, 1.35, 0, textures.paintingC);
  addLamp(furnitureGroup, -19.0, 1.35, -14.8);
  addChandelier(-17.5, 4.1, -14.8, 0.85, 0xffc872, 18);

  // --- DINING ROOM (X:11..24, Z:5..17) ---
  const dinRug = new THREE.Mesh(
    tGeo(new THREE.PlaneGeometry(9.6, 7.8)),
    tMat(new THREE.MeshStandardMaterial({ map: textures.slateSalonRug, roughness: 0.88 }))
  );
  dinRug.rotation.x = -Math.PI / 2;
  dinRug.position.set(17.5, 0.02, 11.0);
  dinRug.receiveShadow = true;
  furnitureGroup.add(dinRug);
  addBox(furnitureGroup, 17.5, 0.42, 11.0, 4.6, 0.84, 2.3, walnutTableMat, true);
  addBox(furnitureGroup, 17.5, 0.86, 11.0, 4.74, 0.06, 2.42, goldMat);
  addCyl(furnitureGroup, 17.5, 1.06, 11.0, 0.24, 0.28, goldMat);
  const dinFloral = new THREE.Mesh(tGeo(new THREE.DodecahedronGeometry(0.24, 0)), foliageMat);
  dinFloral.position.set(17.5, 1.24, 11.0);
  furnitureGroup.add(dinFloral);
  for (const dx of [-1.6, -0.55, 0.55, 1.6]) {
    addBox(furnitureGroup, 17.5 + dx, 0.38, 9.3, 0.54, 0.76, 0.52, leatherDarkMat, true);
    addBox(furnitureGroup, 17.5 + dx, 0.38, 12.7, 0.54, 0.76, 0.52, leatherDarkMat, true);
  }
  addBox(furnitureGroup, 22.0, 0.52, 14.4, 2.6, 1.04, 0.9, darkWoodDadoMat, true);
  addWallWindow(23.74, 2.3, 11.0, 1.8, 2.1, -Math.PI / 2);
  addChandelier(17.5, 4.1, 11.0, 1.0, 0xffcc78, 18);

  // --- KITCHEN (X:11..24, Z:-7..5) ---
  addBox(furnitureGroup, 17.5, 0.48, -1.0, 4.0, 0.96, 1.55, darkCabMat, true);
  addBox(furnitureGroup, 17.5, 0.99, -1.0, 4.2, 0.09, 1.75, counterMat);
  addBox(furnitureGroup, 13.8, 0.48, -6.2, 4.2, 0.96, 1.05, darkCabMat, true);
  addBox(furnitureGroup, 13.8, 0.99, -6.2, 4.3, 0.08, 1.12, counterMat);
  addBox(furnitureGroup, 21.2, 0.48, -6.2, 3.8, 0.96, 1.05, steelMat, true);
  addBox(furnitureGroup, 21.2, 0.99, -6.2, 3.9, 0.08, 1.12, darkCabMat);
  addBox(furnitureGroup, 23.0, 1.15, 2.8, 1.1, 2.3, 1.6, steelMat, true);
  registerLight(17.5, 3.6, -1.0, 0xfff0d4, 18, 17);

  // --- LABORATORY (X:11..24, Z:-22..-7) ---
  const cryoXs = [14.5, 16.5, 18.5, 20.5];
  const cryoCores: THREE.Mesh[] = [];
  for (const cx of cryoXs) {
    addCyl(group, cx, 0.28, -20.1, 0.72, 0.56, darkCabMat, true);
    addCyl(group, cx, 2.32, -20.1, 0.72, 0.36, darkCabMat);
    const tube = new THREE.Mesh(tGeo(new THREE.CylinderGeometry(0.54, 0.54, 1.72, 14)), glassCyanMat);
    tube.position.set(cx, 1.38, -20.1);
    group.add(tube);
    cryoCores.push(tube);
    addCyl(group, cx, 0.58, -20.1, 0.62, 0.04, lampGlowCyan);
  }
  addBox(group, 21.8, 0.62, -11.5, 1.4, 1.24, 3.0, darkCabMat, true);
  const opsMonitor = new THREE.Mesh(
    tGeo(new THREE.PlaneGeometry(2.5, 1.2)),
    tMat(new THREE.MeshBasicMaterial({ map: textures.opsScreen }))
  );
  opsMonitor.rotation.y = -Math.PI / 2;
  opsMonitor.position.set(21.05, 1.62, -11.5);
  group.add(opsMonitor);
  registerLight(17.5, 3.5, -15.5, 0x4ccbff, 18, 18);

  // --- SECURITY ROOM (X:0..11, Z:-29..-22) ---
  addBox(group, 5.5, 0.5, -26.8, 4.1, 1.0, 1.6, darkCabMat, true);
  addBox(group, 5.5, 1.03, -26.8, 4.2, 0.08, 1.7, steelMat);
  const secScreen = new THREE.Mesh(
    tGeo(new THREE.PlaneGeometry(4.8, 1.9)),
    tMat(new THREE.MeshBasicMaterial({ map: textures.opsScreen }))
  );
  secScreen.position.set(5.5, 2.0, -28.65);
  group.add(secScreen);
  addBox(group, 9.2, 0.85, -27.2, 1.4, 1.7, 1.2, darkCabMat, true);
  registerLight(5.5, 3.4, -25.5, 0x62b8ff, 16, 15);

  // --- ARCHIVE VAULT (X:-11..0, Z:-29..-22) ---
  addCyl(group, -5.5, 1.1, -26.8, 1.05, 2.2, darkCabMat, true);
  const vaultCore = new THREE.Mesh(tGeo(new THREE.CylinderGeometry(0.62, 0.62, 1.75, 14)), glassCyanMat);
  vaultCore.position.set(-5.5, 1.15, -26.8);
  group.add(vaultCore);
  addCyl(group, -5.5, 2.26, -26.8, 1.12, 0.14, goldMat);
  addBox(group, -8.6, 0.65, -27.2, 1.3, 1.3, 0.9, darkCabMat, true);
  addBox(group, -2.4, 0.65, -27.2, 1.3, 1.3, 0.9, darkCabMat, true);
  registerLight(-5.5, 3.4, -25.5, 0x3ef0c7, 16, 15);

  // --- ENCLOSED WINTER CONSERVATORY (X:-24..24, Z:17..26.5) ---
  const fountainGroup = new THREE.Group();
  fountainGroup.position.set(0, 0, 22.0);
  const octBasin = new THREE.Mesh(tGeo(new THREE.CylinderGeometry(2.2, 2.38, 0.54, 8)), calacattaMat);
  octBasin.position.y = 0.27;
  octBasin.castShadow = !isSoftwareGl;
  octBasin.receiveShadow = true;
  fountainGroup.add(octBasin);
  const octWater = new THREE.Mesh(
    tGeo(new THREE.CylinderGeometry(1.9, 1.9, 0.44, 8)),
    tMat(new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 0.72, roughness: 0.1 }))
  );
  octWater.position.y = 0.34;
  fountainGroup.add(octWater);
  const spire = new THREE.Mesh(tGeo(new THREE.CylinderGeometry(0.24, 0.4, 1.3, 8)), calacattaMat);
  spire.position.y = 0.78;
  fountainGroup.add(spire);
  const fountainSpray = new THREE.Mesh(
    tGeo(new THREE.ConeGeometry(0.5, 1.05, 8)),
    tMat(new THREE.MeshBasicMaterial({ color: 0xa5e8ff, transparent: true, opacity: 0.76 }))
  );
  fountainSpray.position.y = 1.65;
  fountainGroup.add(fountainSpray);
  group.add(fountainGroup);

  // Conservatory wrought-iron benches flanking fountain
  for (const bx of [-5.8, 5.8]) {
    addBox(group, bx, 0.42, 22.0, 1.8, 0.12, 0.68, darkWoodDadoMat, true);
    addBox(group, bx, 0.2, 22.0, 1.6, 0.38, 0.54, ironFrameMat);
  }
  registerLight(0, 4.0, 22.0, 0x76c4ff, 20, 22);

  // Merge all static architectural boxes into single draw calls per material!
  for (const [mat, geos] of mergeBuckets.entries()) {
    if (geos.length === 0) continue;
    const merged = mergeGeometries(geos, false);
    for (const g of geos) g.dispose();
    if (merged) {
      tGeo(merged);
      const mesh = new THREE.Mesh(merged, mat);
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      group.add(mesh);
    }
  }

  // ==================== 8. INTERACTABLE GLOW RINGS ====================
  const interactableMarkers = new Map<string, THREE.Mesh>();
  const ringGeo = tGeo(new THREE.RingGeometry(0.64, 0.86, 24));
  ringGeo.rotateX(-Math.PI / 2);
  for (const it of INTERACTABLES) {
    const mat = tMat(
      new THREE.MeshBasicMaterial({
        color: 0xf0be62,
        transparent: true,
        opacity: 0.24,
        side: THREE.DoubleSide,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
      })
    );
    const ring = new THREE.Mesh(ringGeo, mat);
    ring.position.set(it.x, 0.03, it.z);
    ring.renderOrder = 10;
    group.add(ring);
    interactableMarkers.set(it.id, ring);
  }

  // ==================== 9. AAA INTERIOR LIGHTING RIG (4 POOLED DYNAMIC LIGHTS) ====================
  const hemi = new THREE.HemisphereLight(0x809bc7, 0x2e1f14, 0.28);
  group.add(hemi);

  const keyLight = new THREE.DirectionalLight(0xffd79e, 0.24);
  keyLight.position.set(12, 24, 16);
  keyLight.castShadow = !isSoftwareGl;
  if (keyLight.castShadow) {
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 4;
    keyLight.shadow.camera.far = 70;
    const sc = 28;
    keyLight.shadow.camera.left = -sc;
    keyLight.shadow.camera.right = sc;
    keyLight.shadow.camera.top = sc;
    keyLight.shadow.camera.bottom = -sc;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
  }
  group.add(keyLight);

  // 4 pooled PointLights that smoothly track the 4 closest interior room chandeliers/fixtures!
  const pooledLights = Array.from({ length: 4 }, () => {
    const pl = new THREE.PointLight(0xffcf7a, 12, 18, 1.85);
    group.add(pl);
    return pl;
  });

  // ==================== 10. ANIMATION & STATE SYNC ====================
  let activeHighlightId: string | null = null;
  let activeMissionIds = new Set<string>();
  const _targetColor = new THREE.Color();

  const animate = (time: number, dt: number, playerX: number, playerZ: number) => {
    const lerpRate = Math.min(1, dt * 8.0);
    for (const d of doors.values()) {
      const target = d.targetOpen ? 1 : 0;
      if (Math.abs(d.openProgress - target) > 0.002) {
        d.openProgress += (target - d.openProgress) * lerpRate;
        const off = d.openProgress * d.leafWidth * 0.88;
        d.leafLeft.position.x = -off;
        d.leafRight.position.x = off;
      }
    }

    fountainSpray.scale.y = 0.9 + Math.sin(time * 4.8) * 0.1;
    fountainSpray.rotation.y = time * 1.1;

    const cryoPulse = 0.78 + Math.sin(time * 2.2) * 0.18;
    for (const c of cryoCores) {
      (c.material as THREE.MeshStandardMaterial).emissiveIntensity = cryoPulse;
    }
    (vaultCore.material as THREE.MeshStandardMaterial).emissiveIntensity = cryoPulse;

    for (const ch of rotatingChandeliers) {
      ch.rotation.y = time * 0.06;
    }

    fireEmber.scale.y = 0.85 + Math.sin(time * 9.0) * 0.15;

    // Assign the 4 pooled PointLights to the 4 closest room lighting anchors (zero shader bloat!)
    const sorted = [...lightAnchors].sort((a, b) => {
      const da = (a.x - playerX) * (a.x - playerX) + (a.z - playerZ) * (a.z - playerZ);
      const db = (b.x - playerX) * (b.x - playerX) + (b.z - playerZ) * (b.z - playerZ);
      return da - db;
    });
    const lightDamp = 1 - Math.exp(-8 * dt);
    for (let i = 0; i < pooledLights.length; i++) {
      const pl = pooledLights[i];
      const anchor = sorted[i];
      if (!anchor) continue;
      pl.position.x = THREE.MathUtils.lerp(pl.position.x, anchor.x, lightDamp);
      pl.position.y = THREE.MathUtils.lerp(pl.position.y, anchor.y, lightDamp);
      pl.position.z = THREE.MathUtils.lerp(pl.position.z, anchor.z, lightDamp);
      _targetColor.setHex(anchor.color);
      pl.color.lerp(_targetColor, lightDamp);
      pl.intensity = THREE.MathUtils.lerp(pl.intensity, anchor.intensity * 0.58, lightDamp);
      pl.distance = THREE.MathUtils.lerp(pl.distance, anchor.distance * 0.85, lightDamp);
    }

    for (const [id, mesh] of interactableMarkers) {
      const mat = mesh.material as THREE.MeshBasicMaterial;
      const isFocused = id === activeHighlightId;
      const isMission = activeMissionIds.has(id);
      if (isFocused) {
        mat.color.setHex(0xfff0aa);
        mat.opacity = 0.78 + Math.sin(time * 5) * 0.16;
        mesh.scale.setScalar(1.08 + Math.sin(time * 4) * 0.05);
      } else if (isMission) {
        mat.color.setHex(0xf0be62);
        mat.opacity = 0.62 + Math.sin(time * 3.2) * 0.15;
        mesh.scale.setScalar(1.0 + Math.sin(time * 3.2) * 0.04);
      } else {
        mat.color.setHex(0xc9a255);
        mat.opacity = 0.18;
        mesh.scale.setScalar(0.92);
      }
    }
  };

  const updateDoors = (states: DoorState[]) => {
    for (const st of states) {
      const dv = doors.get(st.id);
      if (!dv) continue;
      dv.targetOpen = st.isOpen;
      dv.locked = st.locked;
      if (dv.statusLamp) {
        dv.statusLamp.material = st.isOpen ? doorLampOpenMat : doorLampClosedMat;
      }
    }
  };

  const highlightInteractable = (id: string | null, missionInteractableIds: Set<string>) => {
    activeHighlightId = id;
    activeMissionIds = missionInteractableIds;
  };

  let appliedAssetKit = false;
  const applyAssetKit = (kit: InteriorAssetKit) => {
    if (appliedAssetKit) return;
    appliedAssetKit = true;

    // 1. Upgrade shared architectural surface materials with real GLB PBR diffuse + normal maps
    kit.upgradeMaterial(walnutParquetMat, 'Floor_Oak', 8, 8, 0x8b5b36, 0.48, false, 0.55);
    kit.upgradeMaterial(calacattaMat, 'BS_Marble', 6, 6, 0xa89d90, 0.52, false, 0.5);
    kit.upgradeMaterial(noirMarbleMat, 'BS_Marble', 6, 6, 0xffffff, 0.46, true, 0.55);
    kit.upgradeMaterial(damaskWallMat, 'Render_Cream', 8, 3, 0xffffff, 0.72, true, 0.45);
    kit.upgradeMaterial(kitchenTileMat, 'Tile_White', 10, 10, 0xd8d2c8, 0.4, false, 0.55);
    kit.upgradeMaterial(conservatoryStoneMat, 'Floor_Slate', 10, 10, 0x798782, 0.58, false, 0.5);
    kit.upgradeMaterial(vaultSteelMat, 'Floor_Slate', 6, 6, 0x4c5664, 0.42, false, 0.78);
    kit.upgradeMaterial(walnutTableMat, 'ML_Walnut', 3, 3, 0x6a3c1f, 0.36, false, 0.65);
    kit.upgradeMaterial(darkWoodDadoMat, 'SF_Walnut', 4, 2, 0x3f2617, 0.46, false, 0.55);
    kit.upgradeMaterial(creamPlasterMat, 'Render_Cream', 6, 2, 0xd8cfbe, 0.74, false, 0.45);

    // 2. Replace fallback box furniture with hyper-realistic sculpted GLB assets
    furnitureGroup.visible = false;
    const hyperGroup = new THREE.Group();
    const shadows = !isSoftwareGl;
    const p = (
      prefix: string,
      x: number,
      y: number,
      z: number,
      rotY = 0,
      scale = 1.32
    ) => kit.placeProp(hyperGroup, prefix, x, y, z, rotY, scale, shadows);

    // --- GRAND ENTRANCE ---
    p('Hall_Runner_1', 0, 0.015, 13.4, 0, 1.65);
    p('Writing_Desk_4', 5.1, 0, 13.6, -Math.PI / 2, 1.45);
    p('Desk_Chair_5', 6.05, 0, 13.6, -Math.PI / 2, 1.25);
    p('Lamp_23', 5.1, 0.76 * 1.45, 13.1, 0, 1.2);
    p('Study_Sofa_8', -5.2, 0, 15.8, Math.PI, 1.28);
    p('Side_Table_22', -3.6, 0, 16.0, 0, 1.25);
    p('Lamp_23', -3.6, 0.55 * 1.25, 16.0, 0, 1.2);
    p('Fig_Plant_10', -6.8, 0, 15.9, 0.4, 1.3);
    p('Fig_Plant_10', 6.8, 0, 15.9, -0.4, 1.3);
    p('Picture_12', -4.6, 1.45, 16.72, Math.PI, 1.45);
    p('Picture_12', 4.6, 1.45, 16.72, Math.PI, 1.45);

    // --- CENTRAL HALL ---
    p('Fig_Plant_10', -6.9, 0, 9.0, 0.5, 1.35);
    p('Fig_Plant_10', 6.9, 0, 9.0, -0.5, 1.35);
    p('Fig_Plant_10', -6.9, 0, -5.8, 0.2, 1.35);
    p('Fig_Plant_10', 6.9, 0, -5.8, -0.2, 1.35);
    p('Side_Table_22', -7.2, 0, 2.25, Math.PI / 2, 1.25);
    p('Lamp_23', -7.2, 0.55 * 1.25, 2.25, 0, 1.2);
    p('Picture_3', -7.72, 1.45, 2.25, Math.PI / 2, 1.45);
    p('Side_Table_22', 7.2, 0, 2.25, -Math.PI / 2, 1.25);
    p('Lamp_23', 7.2, 0.55 * 1.25, 2.25, 0, 1.2);
    p('Picture_3', 7.72, 1.45, 2.25, -Math.PI / 2, 1.45);

    // --- BALLROOM / COUNCIL CHAMBER ---
    p('Curtains_14', -6.0, 0, -21.65, 0, 1.45);
    p('Curtains_14', -2.0, 0, -21.65, 0, 1.45);
    p('Curtains_14', 2.0, 0, -21.65, 0, 1.45);
    p('Curtains_14', 6.0, 0, -21.65, 0, 1.45);
    p('Radiator_13', -4.0, 0, -21.68, 0, 1.35);
    p('Radiator_13', 4.0, 0, -21.68, 0, 1.35);
    p('Floor_Lamp_11', -6.6, 0, -19.8, Math.PI * 0.25, 1.35);
    p('Floor_Lamp_11', 6.6, 0, -19.8, -Math.PI * 0.25, 1.35);
    p('Fig_Plant_10', -6.8, 0, -20.9, 0.3, 1.35);
    p('Fig_Plant_10', 6.8, 0, -20.9, -0.3, 1.35);

    // --- FIRESIDE LOUNGE ---
    p('Living_Rug_19', -17.5, 0.015, 11.2, 0, 2.9);
    p('Coffee_Table_18', -17.5, 0, 11.2, 0, 1.45);
    p('Sofa_17', -17.5, 0, 8.6, 0, 1.35);
    p('Sofa_17', -17.5, 0, 13.8, Math.PI, 1.35);
    p('Lounge_Chair_20', -20.4, 0, 11.2, Math.PI / 2, 1.3);
    p('Lounge_Chair_20', -14.6, 0, 11.2, -Math.PI / 2, 1.3);
    p('TV_Console_15', -13.6, 0, 16.32, Math.PI, 1.35);
    p('TV_16', -13.6, 0.52 * 1.35, 16.3, Math.PI, 1.35);
    p('Bookshelf_21', -13.6, 0, 5.52, 0, 1.35);
    p('Floor_Lamp_11', -22.2, 0, 15.8, Math.PI * 0.75, 1.35);
    p('Side_Table_22', -20.4, 0, 8.6, 0, 1.25);
    p('Lamp_23', -20.4, 0.55 * 1.25, 8.6, 0, 1.2);
    p('Curtains_25', -23.68, 0, 8.2, Math.PI / 2, 1.45);
    p('Radiator_27', -23.68, 0, 6.2, Math.PI / 2, 1.3);
    p('Picture_26', -13.6, 1.45, 16.72, Math.PI, 1.4);
    p('Rubber_Plant_24', -12.4, 0, 15.8, 0.6, 1.35);
    p('Rubber_Plant_24', -22.8, 0, 16.0, -0.4, 1.35);

    // --- LIBRARY ---
    p('Study_Rug_9', -17.5, 0.015, -1.0, 0, 2.85);
    p('Dining_Table_40', -17.5, 0, -1.0, 0, 1.4);
    p('Lamp_23', -18.2, 0.76 * 1.4, -1.0, 0, 1.25);
    p('Desk_Chair_5', -18.0, 0, 0.15, Math.PI, 1.25);
    p('Desk_Chair_5', -17.0, 0, -2.15, 0, 1.25);
    p('Bookcase_6', -23.35, 0, 2.2, Math.PI / 2, 1.4);
    p('Bookcase_7', -23.35, 0, 3.6, Math.PI / 2, 1.4);
    p('Bookcase_6', -23.35, 0, -4.0, Math.PI / 2, 1.4);
    p('Bookcase_7', -23.35, 0, -5.4, Math.PI / 2, 1.4);
    p('Bookshelf_21', -11.6, 0, 2.8, -Math.PI / 2, 1.38);
    p('Bookshelf_21', -11.6, 0, -4.8, -Math.PI / 2, 1.38);
    p('Lounge_Chair_20', -13.4, 0, 3.2, -Math.PI * 0.75, 1.3);
    p('Side_Table_22', -12.3, 0, 3.9, 0, 1.2);
    p('Lamp_23', -12.3, 0.55 * 1.2, 3.9, 0, 1.15);
    p('Floor_Lamp_11', -22.2, 0, -5.8, Math.PI * 0.25, 1.35);
    p('Fig_Plant_10', -12.6, 0, -5.7, 0.3, 1.35);
    p('Curtains_14', -23.68, 0, -1.0, Math.PI / 2, 1.42);
    p('Picture_3', -14.0, 1.45, -6.72, 0, 1.4);
    p('Radiator_13', -20.6, 0, -6.68, 0, 1.3);

    // --- PRIVATE STUDY ---
    p('Study_Rug_9', -17.5, 0.015, -14.8, 0, 2.9);
    p('Writing_Desk_4', -17.5, 0, -14.8, 0, 1.65);
    p('Desk_Chair_5', -17.5, 0, -15.95, 0, 1.35);
    p('Lamp_23', -16.85, 0.76 * 1.65, -14.8, 0, 1.15);
    p('Study_Sofa_8', -12.3, 0, -10.5, -Math.PI / 2, 1.32);
    p('Coffee_Table_18', -14.0, 0, -10.5, Math.PI / 2, 1.25);
    p('Bookcase_6', -14.2, 0, -21.35, 0, 1.4);
    p('Bookcase_7', -12.6, 0, -21.35, 0, 1.4);
    p('Curtains_14', -20.4, 0, -21.68, 0, 1.4);
    p('Radiator_13', -20.4, 0, -21.65, 0, 1.3);
    p('Picture_12', -17.5, 1.5, -21.72, 0, 1.55);
    p('Floor_Lamp_11', -22.2, 0, -9.2, Math.PI * 0.25, 1.35);
    p('Fig_Plant_10', -12.5, 0, -19.8, -0.5, 1.35);

    // --- DINING ROOM ---
    p('Living_Rug_19', 17.5, 0.015, 11.0, 0, 2.95);
    p('Dining_Table_40', 16.3, 0, 11.0, 0, 1.2);
    p('Dining_Table_40', 18.7, 0, 11.0, 0, 1.2);
    p('Dining_Chair_41', 16.0, 0, 10.05, 0, 1.25);
    p('Dining_Chair_43', 17.5, 0, 10.05, 0, 1.25);
    p('Dining_Chair_45', 19.0, 0, 10.05, 0, 1.25);
    p('Dining_Chair_42', 16.0, 0, 11.95, Math.PI, 1.25);
    p('Dining_Chair_44', 17.5, 0, 11.95, Math.PI, 1.25);
    p('Dining_Chair_46', 19.0, 0, 11.95, Math.PI, 1.25);
    p('TV_Console_15', 22.0, 0, 14.4, Math.PI, 1.32);
    p('Lamp_23', 22.0, 0.52 * 1.32, 14.4, 0, 1.2);
    p('Curtains_25', 23.68, 0, 11.0, -Math.PI / 2, 1.42);
    p('Radiator_49', 23.68, 0, 7.6, -Math.PI / 2, 1.3);
    p('Picture_48', 14.2, 1.45, 16.72, Math.PI, 1.5);
    p('Snake_Plant_47', 12.4, 0, 15.6, 0.3, 1.55);
    p('Snake_Plant_47', 22.6, 0, 6.4, -0.4, 1.55);

    // --- KITCHEN ---
    p('Kitchen_Island_36', 17.5, 0, -1.0, 0, 1.42);
    p('Kettle_34', 16.7, 0.92 * 1.42, -1.05, 0.5, 1.32);
    p('Toaster_35', 18.2, 0.92 * 1.42, -1.05, -0.3, 1.32);
    p('Counter_Stool_37', 16.6, 0, -0.05, Math.PI, 1.25);
    p('Counter_Stool_38', 17.5, 0, -0.05, Math.PI, 1.25);
    p('Counter_Stool_39', 18.4, 0, -0.05, Math.PI, 1.25);
    p('Kitchen_Units_32', 11.6, 0, -6.78, 0, 1.35);
    p('Sink_33', 13.2, 0.92 * 1.35, -6.36, 0, 1.35);
    p('Kitchen_Units_28', 19.8, 0, -6.78, 0, 1.35);
    p('Range_Cooker_30', 23.15, 0, -4.1, -Math.PI / 2, 1.35);
    p('Cooker_Hood_31', 23.22, 1.82, -4.1, -Math.PI / 2, 1.35);
    p('Fridge_Freezer_29', 23.15, 0, 2.6, -Math.PI / 2, 1.38);
    p('Radiator_2', 12.8, 0, 4.68, 0, 1.3);

    // --- SECURITY ROOM & CONSERVATORY ---
    p('Desk_Chair_5', 5.5, 0, -25.4, Math.PI, 1.25);
    p('Bookshelf_21', 1.5, 0, -28.4, 0, 1.35);
    p('Snake_Plant_47', 9.8, 0, -23.4, 0.2, 1.45);

    p('Lounge_Chair_20', -7.8, 0, 22.0, Math.PI / 2, 1.32);
    p('Side_Table_22', -7.8, 0, 20.4, 0, 1.25);
    p('Lamp_23', -7.8, 0.55 * 1.25, 20.4, 0, 1.2);
    p('Lounge_Chair_20', 7.8, 0, 22.0, -Math.PI / 2, 1.32);
    p('Side_Table_22', 7.8, 0, 20.4, 0, 1.25);
    p('Lamp_23', 7.8, 0.55 * 1.25, 20.4, 0, 1.2);
    p('Fig_Plant_10', -4.2, 0, 19.6, 0.4, 1.4);
    p('Fig_Plant_10', 4.2, 0, 19.6, -0.4, 1.4);
    p('Fig_Plant_10', -9.2, 0, 24.4, 0.7, 1.45);
    p('Fig_Plant_10', 9.2, 0, 24.4, -0.7, 1.45);
    p('Rubber_Plant_24', -15.0, 0, 24.5, 0.3, 1.5);
    p('Rubber_Plant_24', 15.0, 0, 24.5, -0.3, 1.5);
    p('Snake_Plant_47', -21.5, 0, 19.2, 0.5, 1.55);
    p('Snake_Plant_47', 21.5, 0, 19.2, -0.5, 1.55);

    group.add(hyperGroup);
  };

  return {
    group,
    doors,
    interactableMarkers,
    applyAssetKit,
    animate,
    updateDoors,
    highlightInteractable,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
