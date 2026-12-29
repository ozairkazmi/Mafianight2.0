import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export interface InteriorAssetKit {
  templates: Map<string, THREE.Object3D>;
  materials: Map<string, THREE.MeshStandardMaterial>;
  placeProp: (
    parent: THREE.Object3D,
    prefix: string,
    x: number,
    y: number,
    z: number,
    rotY?: number,
    scale?: number,
    castShadow?: boolean
  ) => THREE.Object3D | null;
  upgradeMaterial: (
    target: THREE.MeshStandardMaterial,
    sourceName: string,
    repeatX: number,
    repeatY: number,
    tintHex?: number,
    roughness?: number,
    normalOnly?: boolean,
    envIntensity?: number
  ) => void;
  dispose: () => void;
}

THREE.Cache.enabled = true;

let cachedPromise: Promise<InteriorAssetKit | null> | null = null;

function buildKitFromGltf(
  root: THREE.Object3D,
  maxAnisotropy: number
): InteriorAssetKit {
  const templates = new Map<string, THREE.Object3D>();
  const materials = new Map<string, THREE.MeshStandardMaterial>();
  const geometries = new Set<THREE.BufferGeometry>();
  const matsToDispose = new Set<THREE.Material>();
  const texturesToDispose = new Set<THREE.Texture>();

  root.traverse((obj) => {
    if (obj.name && obj !== root) {
      // Store first clean instance of each named node / prefix
      if (!templates.has(obj.name)) {
        templates.set(obj.name, obj);
      }
    }

    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    if (mesh.geometry) geometries.add(mesh.geometry);

    const matList = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of matList) {
      if (!m) continue;
      matsToDispose.add(m);
      const std = m as THREE.MeshStandardMaterial;
      if (std.isMeshStandardMaterial) {
        std.envMapIntensity = std.metalness >= 0.45 ? 1.15 : 0.72;
        if (std.map) std.map.anisotropy = maxAnisotropy;
        if (std.normalMap) std.normalMap.anisotropy = maxAnisotropy;
        if (std.roughnessMap) std.roughnessMap.anisotropy = maxAnisotropy;
        if (std.name && !materials.has(std.name)) {
          materials.set(std.name, std);
        }
        // Subtle warm emissive boost on indoor bulbs, linen shades & appliance displays
        if (std.name === 'ML_Bulb') {
          std.emissive.setHex(0xffd78a);
          std.emissiveIntensity = 1.75;
        } else if (std.name === 'ML_Linen' || std.name === 'Shade_Glow') {
          std.emissive.setHex(0xffbe6b);
          std.emissiveIntensity = 0.6;
        } else if (std.name === 'KT_Display' || std.name === 'KT_LED') {
          std.emissive.setHex(0x62dcff);
          std.emissiveIntensity = 0.85;
        }
      }
    }
  });

  // Precompute local bounding box Y-min for every template at zero transform
  const yOffsetCache = new Map<string, number>();
  const tmpBox = new THREE.Box3();
  const findTemplate = (prefix: string): [string, THREE.Object3D] | null => {
    if (templates.has(prefix)) return [prefix, templates.get(prefix)!];
    for (const [key, node] of templates.entries()) {
      if (key.startsWith(prefix)) return [key, node];
    }
    return null;
  };

  const placeProp = (
    parent: THREE.Object3D,
    prefix: string,
    x: number,
    y: number,
    z: number,
    rotY = 0,
    scale = 1.32,
    castShadow = true
  ): THREE.Object3D | null => {
    const match = findTemplate(prefix);
    if (!match) return null;
    const [tplName, tplNode] = match;

    const clone = tplNode.clone(true);
    clone.position.set(0, 0, 0);
    clone.rotation.set(0, 0, 0);
    clone.scale.set(1, 1, 1);

    let minY = yOffsetCache.get(tplName);
    if (minY === undefined) {
      clone.updateMatrixWorld(true);
      tmpBox.setFromObject(clone);
      minY = Number.isFinite(tmpBox.min.y) ? tmpBox.min.y : 0;
      yOffsetCache.set(tplName, minY);
    }

    const holder = new THREE.Group();
    holder.position.set(x, y - minY * scale, z);
    holder.rotation.y = rotY;
    holder.scale.setScalar(scale);

    clone.traverse((child) => {
      const m = child as THREE.Mesh;
      if (m.isMesh) {
        m.castShadow = castShadow;
        m.receiveShadow = true;
      }
    });

    holder.add(clone);
    parent.add(holder);
    return holder;
  };

  const cloneTiled = (srcTex: THREE.Texture | null, rx: number, ry: number): THREE.Texture | null => {
    if (!srcTex) return null;
    const t = srcTex.clone();
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rx, ry);
    t.anisotropy = maxAnisotropy;
    t.needsUpdate = true;
    texturesToDispose.add(t);
    return t;
  };

  const upgradeMaterial = (
    target: THREE.MeshStandardMaterial,
    sourceName: string,
    repeatX: number,
    repeatY: number,
    tintHex?: number,
    roughness?: number,
    normalOnly = false,
    envIntensity?: number
  ) => {
    const src = materials.get(sourceName);
    if (!src) return;
    if (!normalOnly) {
      const nextMap = cloneTiled(src.map, repeatX, repeatY);
      if (nextMap) target.map = nextMap;
    }
    const nextNorm = cloneTiled(src.normalMap, repeatX, repeatY);
    if (nextNorm) {
      target.normalMap = nextNorm;
      target.normalScale.set(normalOnly ? 0.42 : 0.68, normalOnly ? 0.42 : 0.68);
      target.bumpMap = null;
    }
    if (tintHex !== undefined) {
      target.color.setHex(tintHex);
    } else if (!normalOnly) {
      target.color.copy(src.color);
    }
    if (roughness !== undefined) {
      target.roughness = roughness;
    } else if (!normalOnly) {
      target.roughness = src.roughness;
    }
    target.envMapIntensity = envIntensity ?? (target.metalness >= 0.45 ? 1.1 : 0.62);
    target.needsUpdate = true;
  };

  return {
    templates,
    materials,
    placeProp,
    upgradeMaterial,
    dispose: () => {
      for (const g of geometries) g.dispose();
      for (const m of matsToDispose) m.dispose();
      for (const t of texturesToDispose) t.dispose();
    },
  };
}

export function loadInteriorAssetKit(renderer: THREE.WebGLRenderer): Promise<InteriorAssetKit | null> {
  if (cachedPromise) return cachedPromise;

  const loader = new GLTFLoader();
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy() || 4);

  cachedPromise = new Promise((resolve) => {
    loader.load(
      '/assets/house_interior.glb',
      (gltf) => {
        try {
          const kit = buildKitFromGltf(gltf.scene, maxAniso);
          resolve(kit);
        } catch (err) {
          console.warn('Failed to parse house_interior.glb:', err);
          resolve(null);
        }
      },
      undefined,
      (err) => {
        console.warn('Could not load /assets/house_interior.glb, falling back to procedural interior:', err);
        resolve(null);
      }
    );
  });

  return cachedPromise;
}
