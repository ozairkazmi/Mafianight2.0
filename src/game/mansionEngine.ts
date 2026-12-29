import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { CHARACTERS, CHARACTER_BY_ID } from '../../shared/characters';
import {
  COUNCIL_SEATS,
  DOOR_SPECS,
  ELEVATOR_SHAFTS,
  FLOOR_BASE_Y,
  type FloorIndex,
  INTERACTABLES,
  SPAWN_POINTS,
  getCeilingAt,
  getFloorFromY,
  getMultiFloorHeightAt,
  getRoomAt,
  raycastEnvironment,
  resolveCircleAABBCollision,
} from '../../shared/mansionLayout';
import type {
  AnimationState,
  DoorState,
  Faction,
  GamePhase,
  PublicPlayerState,
  RoomId,
  ShotVisualPayload,
  WeaponId,
} from '../../shared/types';
import { WEAPON_ORDER, WEAPON_SPECS } from '../../shared/weapons';
import type { AudioEngine } from './audioEngine';
import {
  type CharacterRig,
  animateCharacterRig,
  buildCharacterRig,
  setRigIntelHighlight,
} from './characterBuilder';
import { loadInteriorAssetKit } from './interiorAssetKit';
import { type MultiFloorBuildResult, buildMultiFloorMansion } from './multiFloorBuilder';
import { type ProceduralTextureBank, createProceduralTextures } from './textures';

export type EngineCameraMode = 'title' | 'cinematic' | 'gameplay' | 'meeting';

export interface NearbyPrompt {
  kind: 'interactable' | 'door' | 'elevator';
  id: string;
  label: string;
  hint: string;
  shaftId?: 'elevator_west' | 'elevator_east';
}

export interface CombatEngineHudState {
  weapon: WeaponId;
  isAiming: boolean;
  isCrouching: boolean;
  isReloading: boolean;
  stamina: number;
}

export interface SoloTargetHitResult {
  targetId: string;
  label: string;
  headshot: boolean;
  point: [number, number, number];
}

export interface EngineCallbacks {
  onMoveEmit: (
    x: number,
    y: number,
    z: number,
    yaw: number,
    anim: AnimationState,
    isCrouching: boolean,
    isAiming: boolean
  ) => void;
  onNearbyChange: (nearby: NearbyPrompt | null) => void;
  onRoomChange: (roomId: RoomId) => void;
  onPlayerPose?: (x: number, y: number, z: number, yaw: number) => void;
  onCinematicScene: (sceneIndex: number, caption: string) => void;
  onCinematicDone: () => void;
  onWeaponSelectIntent?: (weapon: WeaponId) => void;
  onReloadIntent?: () => void;
  onFireIntent?: (
    origin: [number, number, number],
    dir: [number, number, number],
    soloHit?: SoloTargetHitResult | null
  ) => void;
  onCombatStateChange?: (state: CombatEngineHudState) => void;
}

interface ActorInstance {
  id: string;
  characterId: string;
  displayName: string;
  rig: CharacterRig;
  currentX: number;
  currentY: number;
  currentZ: number;
  currentYaw: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  targetYaw: number;
  anim: AnimationState;
  equippedWeapon: WeaponId;
  isCrouching: boolean;
  isAiming: boolean;
  seedOffset: number;
  walkPhase: number;
}

interface TracerSlot {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
}

interface SparkSlot {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

interface PracticeTargetStand {
  id: string;
  label: string;
  roomId: RoomId;
  x: number;
  y: number;
  z: number;
  yaw: number;
  root: THREE.Group;
  hinge: THREE.Group;
  downTimer: number;
}

const SOLO_RANGE_TARGETS: Array<{ id: string; label: string; roomId: RoomId; x: number; y: number; z: number; yaw: number }> = [
  { id: 'target_con_w', label: 'Conservatory West Target', roomId: 'garden', x: -11.5, y: 0, z: 25.0, yaw: 0.25 },
  { id: 'target_con_e', label: 'Conservatory East Target', roomId: 'garden', x: 11.5, y: 0, z: 25.0, yaw: -0.25 },
  { id: 'target_hall_n', label: 'Atrium Silhouette Target', roomId: 'grand_hall', x: -4.0, y: 0, z: -4.5, yaw: 0 },
  { id: 'target_lounge', label: 'Parlour Practice Target', roomId: 'private_lounge', x: -20.5, y: 0, z: 14.5, yaw: 0.6 },
  { id: 'target_dining', label: 'Banquet Range Target', roomId: 'dining_hall', x: 20.5, y: 0, z: 8.5, yaw: -0.6 },
  { id: 'target_sec', label: 'Security Wing Target', roomId: 'financial_office', x: 5.8, y: 0, z: -26.0, yaw: -0.4 },
  { id: 'target_b1_garage', label: 'B1 Garage Range Target', roomId: 'operations_room', x: 18.0, y: FLOOR_BASE_Y[-1], z: 12.0, yaw: -0.5 },
];

/** Indoor-only atmospheric camera tour showcasing the 3-floor Grand Atrium, F2 Mezzanine, Compass Rose & Ballroom */
const TITLE_TOUR_WAYPOINTS = [
  { pos: new THREE.Vector3(-4.2, 3.8, 8.8), look: new THREE.Vector3(0.0, 1.4, -4.0) },
  { pos: new THREE.Vector3(4.0, 6.2, 11.2), look: new THREE.Vector3(0.0, 2.8, -6.0) },
  { pos: new THREE.Vector3(-3.4, 2.5, -10.5), look: new THREE.Vector3(0.0, 1.2, -16.0) },
  { pos: new THREE.Vector3(3.8, 2.8, 4.5), look: new THREE.Vector3(-1.5, 2.5, -1.0) },
];

const CINEMATIC_SCENES: Array<{
  title: string;
  subtitle: string;
  from: [number, number, number];
  to: [number, number, number];
  lookAt: [number, number, number];
  duration: number;
}> = [
  {
    title: 'BLACKWOOD MANOR',
    subtitle: 'Ten invited guests. Storm-locked inside the estate.',
    from: [0, 2.2, 15.6],
    to: [0, 2.5, 8.2],
    lookAt: [0, 2.0, 1.5],
    duration: 2.8,
  },
  {
    title: 'THE COUNCIL CHAMBER',
    subtitle: 'Three rival agendas beneath one roof.',
    from: [-4.5, 2.4, -12.0],
    to: [4.5, 2.4, -12.0],
    lookAt: [0, 1.1, -16.0],
    duration: 3.0,
  },
];

export class MansionEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: ProceduralTextureBank;
  private mansion: MultiFloorBuildResult;
  private audio: AudioEngine;
  private callbacks: EngineCallbacks;
  private isSoftwareGl: boolean;

  private actors = new Map<string, ActorInstance>();
  private showcaseGroup = new THREE.Group();
  private showcaseRigs: CharacterRig[] = [];

  // Pooled combat VFX (zero GC allocation during gameplay)
  private fxGroup = new THREE.Group();
  private tracerPool: TracerSlot[] = [];
  private sparkPool: SparkSlot[] = [];
  private tracerIdx = 0;
  private sparkIdx = 0;

  // Solo Mansion Tour interactive shooting range stands (zero NPCs)
  private practiceGroup = new THREE.Group();
  private practiceTargets: PracticeTargetStand[] = [];
  private practiceTargetDisposables: Array<{ dispose: () => void }> = [];

  private selfId: string | null = null;
  private cameraMode: EngineCameraMode = 'title';
  private soloMode = false;
  private paused = false;

  // Local player movement & third-person GTA combat state
  private localX = 0;
  private localY = 0;
  private localZ = 14.8;
  private localYaw = Math.PI;
  private velX = 0;
  private velZ = 0;
  private localAnim: AnimationState = 'idle';
  private localWalkPhase = 0;

  private localWeapon: WeaponId = 'unarmed';
  private localCrouching = false;
  private localAimToggle = false;
  private rightMouseAim = false;
  private leftMouseDown = false;
  private pointerDownX = 0;
  private pointerDownY = 0;
  private pointerMovedDist = 0;
  private localAiming = false;
  private stamina = 100;
  private dodgeTimer = 0;
  private dodgeDirX = 0;
  private dodgeDirZ = -1;
  private lastFireMs = 0;
  private fireFlashUntilMs = 0;
  private meleeUntilMs = 0;
  private reloadUntilMs = 0;
  private lastReportedCombatKey = '';

  // Proper third-person over-the-shoulder camera parameters
  private camYaw = Math.PI;
  private camPitch = 0.18;
  private camDist = 3.85;
  private camDesiredDist = 3.85;
  private camSmoothedDist = 3.85;
  private camPosCurrent = new THREE.Vector3(0, 2.2, 18.2);
  private camLookCurrent = new THREE.Vector3(0, 1.45, 14.8);
  private lookSensitivity = 1.0;
  private shakeTrauma = 0;
  private recoilPitchKick = 0;

  // Reusable math helpers (zero GC inside tick loop)
  private _v1 = new THREE.Vector3();
  private _v2 = new THREE.Vector3();
  private _v3 = new THREE.Vector3();
  private _v4 = new THREE.Vector3();
  private _up = new THREE.Vector3(0, 1, 0);
  private _quat = new THREE.Quaternion();

  private heldKeys = new Set<string>();
  private mobileMove = { x: 0, y: 0, sprint: false };
  private cameraPointerId: number | null = null;
  private lastPointerX = 0;
  private lastPointerY = 0;

  private closedDoorIds = new Set<string>();
  private missionInteractableIds = new Set<string>();
  private currentRoom: RoomId = 'entrance';
  private lastNearbyId: string | null = null;
  private lastEmitTime = 0;
  private lastPoseEmitTime = 0;

  private frameId = 0;
  private disposed = false;
  private lastTime = performance.now();
  private elapsed = 0;
  private cinematicIdx = 0;
  private cinematicTimer = 0;
  private lastReportedScene = -1;

  constructor(container: HTMLElement, audio: AudioEngine, callbacks: EngineCallbacks) {
    this.container = container;
    this.audio = audio;
    this.callbacks = callbacks;

    this.isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: this.isSoftwareGl,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.82;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const w = container.clientWidth || window.innerWidth;
    const h = Math.max(1, container.clientHeight || window.innerHeight);
    this.renderer.setSize(w, h);
    container.appendChild(this.renderer.domElement);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0c0e14);
    this.scene.fog = new THREE.FogExp2(0x0c0e14, 0.012);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.3;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(56, w / h, 0.18, 90);
    this.camera.position.copy(TITLE_TOUR_WAYPOINTS[0].pos);
    this.camLookCurrent.copy(TITLE_TOUR_WAYPOINTS[0].look);
    this.camera.lookAt(this.camLookCurrent);

    this.textures = createProceduralTextures(this.renderer);
    this.mansion = buildMultiFloorMansion(this.textures, this.isSoftwareGl);
    this.mansion.setInteractableMarkers(
      INTERACTABLES.map((it) => ({ id: it.id, x: it.x, y: it.y, z: it.z }))
    );
    this.scene.add(this.mansion.group);

    this.scene.add(this.showcaseGroup);
    this.buildTitleShowcaseCharacters();

    this.scene.add(this.fxGroup);
    this.initCombatPools();

    this.practiceGroup.visible = false;
    this.scene.add(this.practiceGroup);
    this.buildPracticeTargets();

    if (!this.isSoftwareGl) {
      const composer = new EffectComposer(this.renderer);
      composer.addPass(new RenderPass(this.scene, this.camera));
      const bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.17, 0.35, 0.90);
      composer.addPass(bloom);
      composer.addPass(new OutputPass());
      this.composer = composer;
      this.bloomPass = bloom;
      this.renderer.compile(this.scene, this.camera);
    }

    // Load sculpted GLB furniture & PBR surface maps asynchronously
    loadInteriorAssetKit(this.renderer).then((kit) => {
      if (this.disposed || !kit) return;
      this.mansion.applyAssetKit(kit);
      if (!this.isSoftwareGl) {
        this.renderer.compile(this.scene, this.camera);
      }
      this.renderFrame();
    });

    this.bindEvents();
    this.lastTime = performance.now();
    this.scheduleNextFrame();
  }

  private getRigTextureBank() {
    return {
      contactShadow: this.textures.contactShadow,
      woolSuitBump: this.textures.woolSuitBump,
      skinShadeMap: this.textures.skinShadeMap,
      gunMetalBump: this.textures.gunMetalBump,
    };
  }

  private initCombatPools(): void {
    const tracerGeo = new THREE.CylinderGeometry(0.011, 0.005, 1, 6);
    for (let i = 0; i < 16; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffd984,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(tracerGeo, mat);
      mesh.visible = false;
      this.fxGroup.add(mesh);
      this.tracerPool.push({ mesh, mat, life: 0, maxLife: 0.11 });
    }

    const sparkGeo = new THREE.SphereGeometry(0.032, 6, 6);
    for (let i = 0; i < 18; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffb347,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(sparkGeo, mat);
      mesh.visible = false;
      this.fxGroup.add(mesh);
      this.sparkPool.push({ mesh, mat, vel: new THREE.Vector3(), life: 0, maxLife: 0.28 });
    }
  }

  private buildPracticeTargets(): void {
    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      this.practiceTargetDisposables.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      this.practiceTargetDisposables.push(m);
      return m;
    };

    const woodMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x3b2416, roughness: 0.65, metalness: 0.1 }));
    const brassMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xc9a255, roughness: 0.28, metalness: 0.85 }));
    const creamMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf2ebdc, roughness: 0.55 }));
    const ringMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x9c2435, roughness: 0.45 }));

    for (const spec of SOLO_RANGE_TARGETS) {
      const root = new THREE.Group();
      root.position.set(spec.x, spec.y, spec.z);
      root.rotation.y = spec.yaw;

      const base = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.32, 0.36, 0.08, 16)), woodMat);
      base.position.y = 0.04;
      const post = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.036, 0.045, 0.92, 10)), woodMat);
      post.position.y = 0.5;
      root.add(base, post);

      const hinge = new THREE.Group();
      hinge.position.y = 0.95;
      root.add(hinge);

      const frame = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.31, 0.31, 0.04, 24)), brassMat);
      frame.rotation.x = Math.PI / 2;
      frame.position.y = 0.36;

      const disc = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.28, 0.28, 0.048, 24)), creamMat);
      disc.rotation.x = Math.PI / 2;
      disc.position.y = 0.36;

      const ring = new THREE.Mesh(trackGeo(new THREE.RingGeometry(0.11, 0.21, 24)), ringMat);
      ring.position.set(0, 0.36, 0.026);
      const ringBack = ring.clone();
      ringBack.rotation.y = Math.PI;
      ringBack.position.z = -0.026;

      const bullseye = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(0.06, 16)), brassMat);
      bullseye.position.set(0, 0.36, 0.027);

      const headPlate = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.12, 0.12, 0.042, 18)), brassMat);
      headPlate.rotation.x = Math.PI / 2;
      headPlate.position.y = 0.78;
      const headInner = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(0.075, 16)), ringMat);
      headInner.position.set(0, 0.78, 0.023);

      hinge.add(frame, disc, ring, ringBack, bullseye, headPlate, headInner);
      this.practiceGroup.add(root);

      this.practiceTargets.push({
        id: spec.id,
        label: spec.label,
        roomId: spec.roomId,
        x: spec.x,
        y: spec.y,
        z: spec.z,
        yaw: spec.yaw,
        root,
        hinge,
        downTimer: 0,
      });
    }
  }

  private renderFrame(): void {
    if (this.composer && !this.isSoftwareGl) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  private buildTitleShowcaseCharacters(): void {
    const texBank = this.getRigTextureBank();
    CHARACTERS.forEach((char, idx) => {
      const seat = COUNCIL_SEATS[idx];
      if (!seat) return;
      const rig = buildCharacterRig(char, char.name, texBank, false);
      rig.nameSprite.visible = false;
      rig.root.position.set(seat.x, 0, seat.z);
      rig.root.rotation.y = seat.yaw;
      animateCharacterRig(rig, 'sitting', 0, idx * 0.7);
      this.showcaseGroup.add(rig.root);
      this.showcaseRigs.push(rig);
    });
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    document.addEventListener('visibilitychange', this.onVisibility);

    const dom = this.renderer.domElement;
    dom.addEventListener('contextmenu', this.onContextMenu);
    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
    dom.addEventListener('wheel', this.onWheel, { passive: true });
  }

  private onContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private onResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    if (this.composer) {
      this.composer.setSize(w, h);
      this.bloomPass?.resolution.set(w, h);
    }
    this.renderFrame();
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    this.heldKeys.add(e.code);

    if (this.cameraMode !== 'gameplay' || this.paused) return;

    // Weapon slots [1]-[4]
    if (e.code === 'Digit1') {
      this.selectWeapon('unarmed');
    } else if (e.code === 'Digit2') {
      this.selectWeapon('pistol');
    } else if (e.code === 'Digit3') {
      this.selectWeapon('smg');
    } else if (e.code === 'Digit4') {
      this.selectWeapon('blade');
    } else if (e.code === 'KeyF') {
      this.localAimToggle = !this.localAimToggle;
      this.updateAimState();
    } else if (e.code === 'KeyV' || e.code === 'ControlLeft' || e.code === 'ControlRight') {
      if (!e.repeat) {
        this.toggleCrouch();
      }
    } else if (e.code === 'KeyR') {
      if (!e.repeat) {
        this.requestReload();
      }
    } else if (e.code === 'KeyG') {
      if (!e.repeat) {
        this.triggerLocalAttack();
      }
    } else if (e.code === 'Space') {
      if (!e.repeat) {
        e.preventDefault();
        this.triggerDodge();
      }
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.heldKeys.delete(e.code);
  };

  private onVisibility = (): void => {
    if (document.hidden) this.onBlur();
  };

  private onBlur = (): void => {
    this.heldKeys.clear();
    this.cameraPointerId = null;
    this.rightMouseAim = false;
    this.leftMouseDown = false;
    this.localAimToggle = false;
    this.updateAimState();
    this.mobileMove = { x: 0, y: 0, sprint: false };
    this.stopMovement();
  };

  private stopMovement(): void {
    this.velX = 0;
    this.velZ = 0;
    this.localAnim = this.localCrouching ? 'crouching' : 'idle';
    const selfActor = this.selfId ? this.actors.get(this.selfId) : undefined;
    if (selfActor && selfActor.anim !== 'eliminated' && selfActor.anim !== 'sitting') {
      selfActor.anim = this.localAnim;
    }
  }

  private onPointerDown = (e: PointerEvent): void => {
    if (this.cameraMode !== 'gameplay' || this.paused) return;
    if (e.pointerType === 'mouse' && e.button !== 0 && e.button !== 2) return;
    this.audio.ensureStarted();

    if (e.button === 2) {
      this.rightMouseAim = true;
      this.updateAimState();
    }

    if (e.button === 0) {
      this.leftMouseDown = true;
      this.pointerDownX = e.clientX;
      this.pointerDownY = e.clientY;
      this.pointerMovedDist = 0;
      if (this.localAiming && this.localWeapon !== 'unarmed') {
        this.triggerLocalAttack();
      }
    }

    if (this.cameraPointerId === null) {
      this.cameraPointerId = e.pointerId;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      try {
        this.renderer.domElement.setPointerCapture?.(e.pointerId);
      } catch {
        // Safe fallback
      }
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (this.cameraMode !== 'gameplay' || this.paused) return;
    if (document.pointerLockElement === this.renderer.domElement) {
      this.camYaw -= e.movementX * 0.0028 * this.lookSensitivity;
      this.camPitch = THREE.MathUtils.clamp(
        this.camPitch + e.movementY * 0.0024 * this.lookSensitivity,
        -0.32,
        0.68
      );
      return;
    }
    if (this.cameraPointerId !== e.pointerId) return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.pointerMovedDist += Math.hypot(dx, dy);

    this.camYaw -= dx * 0.0052 * this.lookSensitivity;
    this.camPitch = THREE.MathUtils.clamp(
      this.camPitch + dy * 0.0042 * this.lookSensitivity,
      -0.32,
      0.68
    );
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (e.button === 2) {
      this.rightMouseAim = false;
      this.updateAimState();
    }
    if (e.button === 0) {
      const wasClickTap = this.leftMouseDown && this.pointerMovedDist < 6;
      this.leftMouseDown = false;
      if (wasClickTap && !this.localAiming && this.cameraMode === 'gameplay' && !this.paused && this.localWeapon !== 'unarmed') {
        this.triggerLocalAttack();
      }
    }
    if (this.cameraPointerId === e.pointerId) {
      this.cameraPointerId = null;
      try {
        if (this.renderer.domElement.hasPointerCapture?.(e.pointerId)) {
          this.renderer.domElement.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore
      }
    }
  };

  private onWheel = (e: WheelEvent): void => {
    if (this.cameraMode !== 'gameplay' || this.paused) return;
    this.camDesiredDist = THREE.MathUtils.clamp(this.camDesiredDist + e.deltaY * 0.003, 2.2, 5.4);
  };

  private updateAimState(): void {
    this.localAiming = this.rightMouseAim || this.localAimToggle;
    const selfActor = this.selfId ? this.actors.get(this.selfId) : undefined;
    if (selfActor) {
      selfActor.isAiming = this.localAiming;
    }
    this.emitCombatState();
  }

  private emitCombatState(force = false): void {
    const isReloading = performance.now() < this.reloadUntilMs;
    const key = `${this.localWeapon}:${this.localAiming}:${this.localCrouching}:${isReloading}:${Math.round(this.stamina)}`;
    if (!force && key === this.lastReportedCombatKey) return;
    this.lastReportedCombatKey = key;
    this.callbacks.onCombatStateChange?.({
      weapon: this.localWeapon,
      isAiming: this.localAiming,
      isCrouching: this.localCrouching,
      isReloading,
      stamina: this.stamina,
    });
  }

  selectWeapon(weapon: WeaponId): void {
    if (!WEAPON_ORDER.includes(weapon)) return;
    this.localWeapon = weapon;
    const selfActor = this.selfId ? this.actors.get(this.selfId) : undefined;
    if (selfActor) {
      selfActor.equippedWeapon = weapon;
    }
    this.reloadUntilMs = 0;
    this.audio.playInteract();
    this.callbacks.onWeaponSelectIntent?.(weapon);
    this.emitCombatState(true);
  }

  setEquippedWeapon(weapon: WeaponId): void {
    this.localWeapon = weapon;
    const selfActor = this.selfId ? this.actors.get(this.selfId) : undefined;
    if (selfActor) {
      selfActor.equippedWeapon = weapon;
    }
    this.emitCombatState(true);
  }

  toggleCrouch(): void {
    this.localCrouching = !this.localCrouching;
    const selfActor = this.selfId ? this.actors.get(this.selfId) : undefined;
    if (selfActor) {
      selfActor.isCrouching = this.localCrouching;
    }
    this.emitCombatState(true);
  }

  setAiming(aiming: boolean): void {
    this.localAimToggle = aiming;
    if (!aiming) this.rightMouseAim = false;
    this.updateAimState();
  }

  triggerDodge(): void {
    if (this.dodgeTimer > 0 || this.stamina < 24 || this.localAnim === 'eliminated') return;
    this.stamina = Math.max(0, this.stamina - 28);
    this.dodgeTimer = 0.34;

    const sin = Math.sin(this.camYaw);
    const cos = Math.cos(this.camYaw);
    let fwd = 0;
    let right = 0;
    if (this.heldKeys.has('KeyW') || this.heldKeys.has('ArrowUp')) fwd += 1;
    if (this.heldKeys.has('KeyS') || this.heldKeys.has('ArrowDown')) fwd -= 1;
    if (this.heldKeys.has('KeyD') || this.heldKeys.has('ArrowRight')) right += 1;
    if (this.heldKeys.has('KeyA') || this.heldKeys.has('ArrowLeft')) right -= 1;

    if (Math.hypot(fwd, right) > 0.1) {
      const n = Math.hypot(fwd, right);
      const nf = fwd / n;
      const nr = right / n;
      this.dodgeDirX = sin * nf - cos * nr;
      this.dodgeDirZ = cos * nf + sin * nr;
    } else {
      this.dodgeDirX = -Math.sin(this.localYaw);
      this.dodgeDirZ = -Math.cos(this.localYaw);
    }
    this.audio.playFootstep(true, 'marble');
    this.addCameraTrauma(0.14);
    this.emitCombatState(true);
  }

  requestReload(): void {
    const spec = WEAPON_SPECS[this.localWeapon];
    if (!spec || spec.magSize <= 0) return;
    if (performance.now() < this.reloadUntilMs) return;
    this.callbacks.onReloadIntent?.();
  }

  performReloadAnim(): void {
    const spec = WEAPON_SPECS[this.localWeapon];
    if (!spec || spec.reloadMs <= 0) return;
    this.reloadUntilMs = performance.now() + spec.reloadMs;
    this.audio.playReload();
    this.emitCombatState(true);
  }

  getAimRay(): { origin: [number, number, number]; dir: [number, number, number] } {
    const camDir = this._v3;
    this.camera.getWorldDirection(camDir).normalize();

    const originX = this.localX;
    const originY = this.localY + (this.localCrouching ? 1.02 : 1.38);
    const originZ = this.localZ;

    // Intersect camera center ray slightly ahead (24m) so over-the-shoulder aim converges smoothly onto crosshair
    const aimPointX = this.camera.position.x + camDir.x * 24;
    const aimPointY = this.camera.position.y + camDir.y * 24;
    const aimPointZ = this.camera.position.z + camDir.z * 24;

    const dx = aimPointX - originX;
    const dy = aimPointY - originY;
    const dz = aimPointZ - originZ;
    const len = Math.max(0.001, Math.hypot(dx, dy, dz));
    return {
      origin: [originX, originY, originZ],
      dir: [dx / len, dy / len, dz / len],
    };
  }

  private testSoloTargetHit(
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
    maxDist: number
  ): SoloTargetHitResult | null {
    if (!this.soloMode) return null;
    const wallDist = raycastEnvironment(ox, oy, oz, dx, dy, dz, maxDist, this.closedDoorIds);
    let bestT = wallDist;
    let bestHit: SoloTargetHitResult | null = null;

    for (const tgt of this.practiceTargets) {
      if (tgt.downTimer > 0) continue;
      if (Math.abs(tgt.y - (oy - 1.2)) > 2.8) continue;
      const toX = tgt.x - ox;
      const toZ = tgt.z - oz;
      const proj = toX * dx + (tgt.y + 1.36 - oy) * dy + toZ * dz;
      if (proj < 0.25 || proj > bestT) continue;

      const hx = ox + dx * proj;
      const hy = oy + dy * proj;
      const hz = oz + dz * proj;
      const horiz = Math.hypot(hx - tgt.x, hz - tgt.z);
      const relHy = hy - tgt.y;
      const isHead = relHy >= 1.56 && relHy <= 1.88 && horiz <= 0.22;
      const isBody = relHy >= 0.85 && relHy < 1.56 && horiz <= 0.36;
      if (isHead || isBody) {
        bestT = proj;
        tgt.downTimer = 3.8;
        bestHit = {
          targetId: tgt.id,
          label: tgt.label,
          headshot: isHead,
          point: [hx, hy, hz],
        };
      }
    }
    return bestHit;
  }

  triggerLocalAttack(): void {
    if (this.cameraMode !== 'gameplay' || this.paused) return;
    const selfActor = this.selfId ? this.actors.get(this.selfId) : undefined;
    if (!selfActor || selfActor.anim === 'eliminated') return;

    const now = performance.now();
    if (now < this.reloadUntilMs) return;
    const spec = WEAPON_SPECS[this.localWeapon];
    if (now - this.lastFireMs < spec.fireRateMs) return;
    this.lastFireMs = now;

    // Face downrange immediately on shot / swing
    this.localYaw = this.camYaw;

    const { origin, dir } = this.getAimRay();

    // Spread scaled by crouch + ADS stance
    const crouchMul = this.localCrouching ? 0.65 : 1.0;
    const adsMul = this.localAiming ? 0.42 : 1.0;
    const spread = spec.spreadRad * crouchMul * adsMul;
    const sx = dir[0] + (Math.random() - 0.5) * spread;
    const sy = dir[1] + (Math.random() - 0.5) * spread;
    const sz = dir[2] + (Math.random() - 0.5) * spread;
    const slen = Math.max(0.001, Math.hypot(sx, sy, sz));
    const finalDir: [number, number, number] = [sx / slen, sy / slen, sz / slen];

    if (spec.category === 'melee' || spec.category === 'hands') {
      this.meleeUntilMs = now + 260;
      const hit = this.testSoloTargetHit(origin[0], origin[1], origin[2], finalDir[0], finalDir[1], finalDir[2], spec.range);
      this.audio.playGunshot(this.localWeapon);
      if (hit) {
        this.audio.playHitMarker(hit.headshot);
        this.spawnImpactSparks(hit.point[0], hit.point[1], hit.point[2], hit.headshot);
      }
      this.addCameraTrauma(spec.recoilKick);
      this.callbacks.onFireIntent?.(origin, finalDir, hit);
      return;
    }

    // Firearm local visual feedback (ammo gating handled by App/Server; Solo checks via onFireIntent return)
    const soloHit = this.testSoloTargetHit(
      origin[0],
      origin[1],
      origin[2],
      finalDir[0],
      finalDir[1],
      finalDir[2],
      spec.range
    );
    this.callbacks.onFireIntent?.(origin, finalDir, soloHit);
  }

  /** Called once shot is confirmed (either Solo ammo check or WS combat:shot_fx broadcast) */
  spawnShotEffect(shot: ShotVisualPayload): void {
    const actor = this.actors.get(shot.shooterId);
    let fromX = shot.from[0];
    let fromY = shot.from[1];
    let fromZ = shot.from[2];

    if (actor) {
      actor.rig.weaponView.triggerFlash(shot.weapon);
      actor.rig.weaponView.muzzlePoint.getWorldPosition(this._v4);
      fromX = this._v4.x;
      fromY = this._v4.y;
      fromZ = this._v4.z;
    }

    if (shot.shooterId === this.selfId) {
      this.fireFlashUntilMs = performance.now() + 120;
      const spec = WEAPON_SPECS[shot.weapon];
      this.recoilPitchKick = Math.min(0.14, this.recoilPitchKick + spec.recoilKick * 0.25);
      this.addCameraTrauma(spec.recoilKick);
    }

    this.audio.playGunshot(shot.weapon);
    if (shot.shooterId === this.selfId && (shot.hitPlayerId || shot.hitTargetId)) {
      this.audio.playHitMarker(Boolean(shot.headshot));
    }

    if (shot.weapon === 'pistol' || shot.weapon === 'smg') {
      const slot = this.tracerPool[this.tracerIdx % this.tracerPool.length];
      this.tracerIdx += 1;
      const dx = shot.to[0] - fromX;
      const dy = shot.to[1] - fromY;
      const dz = shot.to[2] - fromZ;
      const len = Math.max(0.05, Math.hypot(dx, dy, dz));
      slot.mesh.position.set(
        (fromX + shot.to[0]) * 0.5,
        (fromY + shot.to[1]) * 0.5,
        (fromZ + shot.to[2]) * 0.5
      );
      slot.mesh.scale.set(1, len, 1);
      this._v1.set(dx / len, dy / len, dz / len);
      this._quat.setFromUnitVectors(this._up, this._v1);
      slot.mesh.quaternion.copy(this._quat);
      slot.mat.color.setHex(shot.headshot ? 0xff6b7a : 0xffe08a);
      slot.mat.opacity = 0.85;
      slot.life = slot.maxLife;
      slot.mesh.visible = true;

      this.spawnImpactSparks(shot.to[0], shot.to[1], shot.to[2], Boolean(shot.headshot));
    }
  }

  private spawnImpactSparks(x: number, y: number, z: number, critical: boolean): void {
    for (let i = 0; i < 4; i++) {
      const slot = this.sparkPool[this.sparkIdx % this.sparkPool.length];
      this.sparkIdx += 1;
      slot.mesh.position.set(x, y, z);
      slot.vel.set((Math.random() - 0.5) * 3.4, 0.8 + Math.random() * 2.4, (Math.random() - 0.5) * 3.4);
      slot.mat.color.setHex(critical ? 0xff5a6e : 0xffbe55);
      slot.mat.opacity = 0.95;
      slot.life = slot.maxLife;
      slot.mesh.visible = true;
    }
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    this.audio.setPaused(paused);
    if (paused) {
      this.heldKeys.clear();
      this.cameraPointerId = null;
      this.rightMouseAim = false;
      this.leftMouseDown = false;
      this.localAimToggle = false;
      this.updateAimState();
      this.mobileMove = { x: 0, y: 0, sprint: false };
      this.stopMovement();
      if (document.pointerLockElement === this.renderer.domElement) {
        document.exitPointerLock?.();
      }
    }
  }

  setLookSensitivity(value: number): void {
    this.lookSensitivity = Math.max(0.4, Math.min(2.2, value));
  }

  addCameraTrauma(amount: number): void {
    this.shakeTrauma = Math.min(1, this.shakeTrauma + amount);
  }

  setMobileInput(x: number, y: number, sprint: boolean): void {
    const safeX = Number.isFinite(x) ? x : 0;
    const safeY = Number.isFinite(y) ? y : 0;
    const len = Math.hypot(safeX, safeY);
    if (len > 1) {
      this.mobileMove = { x: safeX / len, y: safeY / len, sprint: Boolean(sprint) };
    } else {
      this.mobileMove = { x: safeX, y: safeY, sprint: Boolean(sprint) };
    }
  }

  private snapCameraToPlayer(): void {
    this.currentRoom = getRoomAt(this.localX, this.localZ, this.localY);
    this.camYaw = this.localYaw;
    this.camPitch = 0.18;
    this.camDist = this.camDesiredDist;
    this.camSmoothedDist = this.camDesiredDist;
    const pivotY = this.localY + (this.localCrouching ? 1.14 : 1.48);
    const sinY = Math.sin(this.camYaw);
    const cosY = Math.cos(this.camYaw);
    const cosP = Math.cos(this.camPitch);
    const sinP = Math.sin(this.camPitch);

    const rightX = -cosY * 0.36;
    const rightZ = sinY * 0.36;
    const dirX = -sinY * cosP;
    const dirY = sinP;
    const dirZ = -cosY * cosP;
    const hitDist = raycastEnvironment(
      this.localX + rightX,
      pivotY,
      this.localZ + rightZ,
      dirX,
      dirY,
      dirZ,
      this.camDist,
      this.closedDoorIds
    );
    const safeDist = Math.max(0.8, hitDist - 0.28);
    const cx = this.localX + rightX + dirX * safeDist;
    const cz = this.localZ + rightZ + dirZ * safeDist;
    const floorBase = FLOOR_BASE_Y[getFloorFromY(this.localY)];
    const maxCeilY = getCeilingAt(cx, cz, pivotY) - 0.28;
    const cy = THREE.MathUtils.clamp(pivotY + dirY * safeDist, floorBase + 0.45, maxCeilY);

    this.camPosCurrent.set(cx, cy, cz);
    this.camLookCurrent.set(this.localX + rightX + sinY * 2.2, pivotY + 0.02, this.localZ + rightZ + cosY * 2.2);
    this.camera.position.copy(this.camPosCurrent);
    this.camera.lookAt(this.camLookCurrent);
  }

  setCameraMode(mode: EngineCameraMode): void {
    const prevMode = this.cameraMode;
    this.cameraMode = mode;
    this.showcaseGroup.visible = mode === 'title' || mode === 'cinematic';
    if (mode !== 'gameplay') {
      this.cameraPointerId = null;
      this.rightMouseAim = false;
      this.leftMouseDown = false;
      this.localAimToggle = false;
      this.updateAimState();
      this.mobileMove = { x: 0, y: 0, sprint: false };
      this.stopMovement();
    } else if (prevMode !== 'gameplay' && this.selfId && this.actors.has(this.selfId)) {
      this.snapCameraToPlayer();
    }
    if (mode === 'cinematic') {
      this.cinematicIdx = 0;
      this.cinematicTimer = 0;
      this.lastReportedScene = -1;
    }
  }

  enterSoloWalkthrough(characterId: string, playerName: string, players?: PublicPlayerState[]): void {
    this.soloMode = true;
    this.practiceGroup.visible = true;
    for (const t of this.practiceTargets) t.downTimer = 0;
    this.selfId = 'solo_local';
    this.localWeapon = 'pistol';
    this.localCrouching = false;
    this.localAimToggle = false;
    this.rightMouseAim = false;
    this.localAiming = false;
    this.stamina = 100;
    this.clearActors();

    if (players && players.length > 0) {
      this.syncPlayersList(players);
    } else {
      const char = CHARACTER_BY_ID[characterId] ?? CHARACTERS[0];
      const sp = SPAWN_POINTS[0];
      this.spawnActor('solo_local', char.id, playerName || char.name, sp.x, 0, sp.z, sp.yaw, true, 'pistol');
    }

    const selfActor = this.actors.get('solo_local');
    if (selfActor) {
      this.localX = selfActor.currentX;
      this.localY = selfActor.currentY;
      this.localZ = selfActor.currentZ;
      this.localYaw = selfActor.currentYaw;
      selfActor.equippedWeapon = this.localWeapon;
    }

    this.closedDoorIds.clear();
    this.mansion.updateDoors(DOOR_SPECS.map((d) => ({ id: d.id, isOpen: true, locked: false })));
    this.setCameraMode('gameplay');
    this.snapCameraToPlayer();
    this.callbacks.onRoomChange(getRoomAt(this.localX, this.localZ, this.localY));
    this.callbacks.onPlayerPose?.(this.localX, this.localY, this.localZ, this.localYaw);
    this.detectNearby();
    this.emitCombatState(true);
    this.renderFrame();
  }

  syncSoloState(players: PublicPlayerState[], doors: DoorState[], missionIds: string[]): void {
    this.missionInteractableIds = new Set(missionIds);
    this.updateDoorsList(doors);
    this.syncPlayersList(players);
  }

  exitSoloWalkthrough(): void {
    this.soloMode = false;
    this.practiceGroup.visible = false;
    this.selfId = null;
    this.clearActors();
    this.setCameraMode('title');
  }

  toggleLocalDoorInSolo(doorId: string): boolean {
    const isCurrentlyClosed = this.closedDoorIds.has(doorId);
    if (isCurrentlyClosed) this.closedDoorIds.delete(doorId);
    else this.closedDoorIds.add(doorId);
    const dv = this.mansion.doors.get(doorId);
    if (dv) dv.targetOpen = isCurrentlyClosed;
    this.audio.playDoorToggle(isCurrentlyClosed);
    this.addCameraTrauma(0.14);
    this.detectNearby();
    return isCurrentlyClosed;
  }

  private clearActors(): void {
    for (const actor of this.actors.values()) {
      this.scene.remove(actor.rig.root);
      actor.rig.dispose();
    }
    this.actors.clear();
  }

  private spawnActor(
    id: string,
    characterId: string,
    displayName: string,
    x: number,
    y: number,
    z: number,
    yaw: number,
    isSelf: boolean,
    equippedWeapon: WeaponId = 'unarmed'
  ): ActorInstance {
    const profile = CHARACTER_BY_ID[characterId] ?? CHARACTERS[0];
    const rig = buildCharacterRig(profile, displayName, this.getRigTextureBank(), isSelf);
    rig.root.position.set(x, y, z);
    rig.root.rotation.y = yaw;
    this.scene.add(rig.root);
    const inst: ActorInstance = {
      id,
      characterId,
      displayName,
      rig,
      currentX: x,
      currentY: y,
      currentZ: z,
      currentYaw: yaw,
      targetX: x,
      targetY: y,
      targetZ: z,
      targetYaw: yaw,
      anim: 'idle',
      equippedWeapon,
      isCrouching: false,
      isAiming: false,
      seedOffset: Math.random() * 10,
      walkPhase: 0,
    };
    this.actors.set(id, inst);
    return inst;
  }

  private updateDoorsList(doors: DoorState[]): void {
    this.closedDoorIds.clear();
    for (const d of doors) {
      if (!d.isOpen || d.locked) this.closedDoorIds.add(d.id);
    }
    this.mansion.updateDoors(doors);
  }

  private syncPlayersList(
    players: PublicPlayerState[],
    knownPlayers: Array<{ playerId: string; faction: Faction }> = []
  ): void {
    const presentIds = new Set(players.map((p) => p.id));
    for (const [id, actor] of this.actors.entries()) {
      if (!presentIds.has(id)) {
        this.scene.remove(actor.rig.root);
        actor.rig.dispose();
        this.actors.delete(id);
      }
    }

    const knownMap = new Map(knownPlayers.map((k) => [k.playerId, k.faction]));

    for (const p of players) {
      const isSelf = p.id === this.selfId;
      let actor = this.actors.get(p.id);
      if (!actor || actor.characterId !== p.characterId) {
        if (actor) {
          this.scene.remove(actor.rig.root);
          actor.rig.dispose();
        }
        actor = this.spawnActor(
          p.id,
          p.characterId,
          p.name,
          p.transform.x,
          p.transform.y,
          p.transform.z,
          p.transform.yaw,
          isSelf,
          p.equippedWeapon ?? 'unarmed'
        );
      }
      if (isSelf) {
        if (this.localX === 0 && this.localZ === 14.8 && p.transform.z !== 14.8) {
          this.localX = p.transform.x;
          this.localY = p.transform.y;
          this.localZ = p.transform.z;
          this.localYaw = p.transform.yaw;
        }
        if (p.equippedWeapon && p.equippedWeapon !== this.localWeapon) {
          this.localWeapon = p.equippedWeapon;
          actor.equippedWeapon = p.equippedWeapon;
        }
      } else {
        actor.targetX = p.transform.x;
        actor.targetY = p.transform.y;
        actor.targetZ = p.transform.z;
        actor.targetYaw = p.transform.yaw;
        actor.anim = p.status === 'eliminated' ? 'eliminated' : p.transform.anim;
        actor.equippedWeapon = p.equippedWeapon ?? 'unarmed';
        actor.isCrouching = Boolean(p.isCrouching);
        actor.isAiming = Boolean(p.isAiming);
      }

      const knownFaction = knownMap.get(p.id) ?? null;
      setRigIntelHighlight(actor.rig, knownFaction, isSelf);
    }
  }

  syncRoomState(
    selfId: string,
    players: PublicPlayerState[],
    doors: DoorState[],
    phase: GamePhase,
    knownPlayers: Array<{ playerId: string; faction: Faction }>,
    missionInteractableIds: string[]
  ): void {
    if (this.soloMode) return;
    this.practiceGroup.visible = false;
    this.selfId = selfId;
    this.missionInteractableIds = new Set(missionInteractableIds);
    this.updateDoorsList(doors);
    this.syncPlayersList(players, knownPlayers);

    if (phase === 'cinematic_intro') this.setCameraMode('cinematic');
    else if (phase === 'meeting') this.setCameraMode('meeting');
    else if (phase === 'playing' || phase === 'capture_event') this.setCameraMode('gameplay');
    else this.setCameraMode('title');
  }

  applyRemoteMove(
    playerId: string,
    x: number,
    y: number,
    z: number,
    yaw: number,
    anim: AnimationState,
    isCrouching = false,
    isAiming = false
  ): void {
    if (playerId === this.selfId) return;
    const actor = this.actors.get(playerId);
    if (!actor) return;
    actor.targetX = x;
    actor.targetY = y;
    actor.targetZ = z;
    actor.targetYaw = yaw;
    actor.anim = anim;
    actor.isCrouching = isCrouching;
    actor.isAiming = isAiming;
  }

  updateSingleDoor(door: DoorState): void {
    if (door.isOpen && !door.locked) this.closedDoorIds.delete(door.id);
    else this.closedDoorIds.add(door.id);
    this.mansion.updateDoors([door]);
    this.audio.playDoorToggle(door.isOpen);
    this.addCameraTrauma(0.12);
  }

  applyElevatorMove(shaftId: 'elevator_west' | 'elevator_east', floor: FloorIndex): void {
    this.mansion.setElevatorFloor(shaftId, floor);
  }

  rideElevator(shaftId: 'elevator_west' | 'elevator_east', targetFloor: FloorIndex): void {
    const shaft = ELEVATOR_SHAFTS.find((s) => s.id === shaftId);
    if (!shaft) return;
    this.localX = shaft.panelX;
    this.localY = FLOOR_BASE_Y[targetFloor];
    this.localZ = shaft.panelZ;
    this.velX = 0;
    this.velZ = 0;
    const selfActor = this.selfId ? this.actors.get(this.selfId) : undefined;
    if (selfActor) {
      selfActor.currentX = this.localX;
      selfActor.currentY = this.localY;
      selfActor.currentZ = this.localZ;
    }
    this.mansion.setElevatorFloor(shaftId, targetFloor);
    this.audio.playDoorToggle(true);
    this.addCameraTrauma(0.16);
    this.snapCameraToPlayer();
    const room = getRoomAt(this.localX, this.localZ, this.localY);
    this.currentRoom = room;
    this.callbacks.onRoomChange(room);
    this.callbacks.onPlayerPose?.(this.localX, this.localY, this.localZ, this.localYaw);
    this.detectNearby();
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(() => this.tick(), 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private updateFxAndTargets(dt: number): void {
    for (const slot of this.tracerPool) {
      if (slot.life <= 0) continue;
      slot.life -= dt;
      if (slot.life <= 0) {
        slot.mesh.visible = false;
      } else {
        slot.mat.opacity = (slot.life / slot.maxLife) * 0.85;
      }
    }

    for (const slot of this.sparkPool) {
      if (slot.life <= 0) continue;
      slot.life -= dt;
      if (slot.life <= 0) {
        slot.mesh.visible = false;
      } else {
        slot.vel.y -= 9.5 * dt;
        slot.mesh.position.addScaledVector(slot.vel, dt);
        slot.mat.opacity = slot.life / slot.maxLife;
      }
    }

    if (this.practiceGroup.visible) {
      for (const t of this.practiceTargets) {
        if (t.downTimer > 0) {
          t.downTimer = Math.max(0, t.downTimer - dt);
        }
        const targetAngle = t.downTimer > 0 ? -Math.PI * 0.46 : 0;
        t.hinge.rotation.x = THREE.MathUtils.damp(t.hinge.rotation.x, targetAngle, 14, dt);
      }
    }
  }

  private tick(): void {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    if (!this.paused) {
      this.elapsed += dt;
      this.mansion.animate(this.elapsed, dt, this.localX, this.localY, this.localZ);
      this.updateFxAndTargets(dt);

      if (this.cameraMode === 'title') {
        const segCount = TITLE_TOUR_WAYPOINTS.length;
        const speed = 0.065;
        const tTotal = (this.elapsed * speed) % segCount;
        const idx = Math.floor(tTotal);
        const nextIdx = (idx + 1) % segCount;
        const u = tTotal - idx;
        const ease = u * u * (3 - 2 * u);
        const a = TITLE_TOUR_WAYPOINTS[idx];
        const b = TITLE_TOUR_WAYPOINTS[nextIdx];
        this._v1.copy(a.pos).lerp(b.pos, ease);
        this._v2.copy(a.look).lerp(b.look, ease);
        this.camera.position.lerp(this._v1, 1 - Math.exp(-3.0 * dt));
        this.camLookCurrent.lerp(this._v2, 1 - Math.exp(-3.0 * dt));
        this.camera.lookAt(this.camLookCurrent);
      } else if (this.cameraMode === 'cinematic') {
        this.updateCinematic(dt);
      } else if (this.cameraMode === 'meeting') {
        const angle = this.elapsed * 0.22;
        this._v1.set(Math.sin(angle) * 5.2, 2.55, -16.0 + Math.cos(angle) * 4.2);
        this.camera.position.lerp(this._v1, 1 - Math.exp(-4 * dt));
        this.camera.lookAt(0, 1.15, -16.0);
      } else {
        this.updateGameplay(dt, now);
      }

      // Smoothly interpolate all actors + articulated weapon poses
      this.actors.forEach((actor) => {
        if (actor.id !== this.selfId) {
          const prevX = actor.currentX;
          const prevZ = actor.currentZ;
          actor.currentX = THREE.MathUtils.damp(actor.currentX, actor.targetX, 11, dt);
          actor.currentY = THREE.MathUtils.damp(actor.currentY, actor.targetY, 11, dt);
          actor.currentZ = THREE.MathUtils.damp(actor.currentZ, actor.targetZ, 11, dt);
          const dyaw = Math.atan2(
            Math.sin(actor.targetYaw - actor.currentYaw),
            Math.cos(actor.targetYaw - actor.currentYaw)
          );
          actor.currentYaw += dyaw * Math.min(1, dt * 11);
          const moved = Math.hypot(actor.currentX - prevX, actor.currentZ - prevZ);
          actor.walkPhase += moved * 2.4;

          const distToCam = Math.hypot(
            actor.currentX - this.camera.position.x,
            actor.currentZ - this.camera.position.z
          );
          actor.rig.nameSprite.visible = actor.anim !== 'eliminated' && distToCam < 10.5;
        }
        actor.rig.root.position.set(actor.currentX, actor.currentY, actor.currentZ);
        actor.rig.root.rotation.y = actor.currentYaw;
        actor.rig.weaponView.update(dt);
        const phase = actor.id === this.selfId ? this.localWalkPhase : actor.walkPhase;
        const aimPitch = actor.id === this.selfId ? this.camPitch : 0;
        animateCharacterRig(
          actor.rig,
          actor.anim,
          this.elapsed,
          actor.seedOffset,
          phase,
          actor.equippedWeapon,
          aimPitch,
          actor.isCrouching,
          actor.isAiming
        );
      });

      if (this.showcaseGroup.visible) {
        this.showcaseRigs.forEach((r, idx) =>
          animateCharacterRig(r, 'sitting', this.elapsed, idx * 0.8)
        );
      }
    }

    this.renderFrame();
    this.scheduleNextFrame();
  }

  private updateCinematic(dt: number): void {
    const s = CINEMATIC_SCENES[this.cinematicIdx];
    if (!s) {
      this.callbacks.onCinematicDone();
      return;
    }
    if (this.lastReportedScene !== this.cinematicIdx) {
      this.lastReportedScene = this.cinematicIdx;
      this.callbacks.onCinematicScene(this.cinematicIdx, `${s.title}|${s.subtitle}`);
    }
    this.cinematicTimer += dt;
    const u = Math.min(1, this.cinematicTimer / s.duration);
    const ease = u * u * (3 - 2 * u);
    this.camera.position.set(
      THREE.MathUtils.lerp(s.from[0], s.to[0], ease),
      THREE.MathUtils.lerp(s.from[1], s.to[1], ease),
      THREE.MathUtils.lerp(s.from[2], s.to[2], ease)
    );
    this.camera.lookAt(s.lookAt[0], s.lookAt[1], s.lookAt[2]);
    if (this.cinematicTimer >= s.duration) {
      this.cinematicTimer = 0;
      this.cinematicIdx += 1;
      if (this.cinematicIdx >= CINEMATIC_SCENES.length) {
        this.callbacks.onCinematicDone();
      }
    }
  }

  private updateGameplay(dt: number, now: number): void {
    const selfActor = this.selfId ? this.actors.get(this.selfId) : undefined;
    if (!selfActor || selfActor.anim === 'eliminated') {
      this.velX = 0;
      this.velZ = 0;
      return;
    }

    // Automatic SMG fire while ADS + Left-Click held
    if (this.leftMouseDown && this.localAiming && WEAPON_SPECS[this.localWeapon].automatic) {
      this.triggerLocalAttack();
    }

    let fwd = 0;
    let right = 0;
    if (this.heldKeys.has('KeyW') || this.heldKeys.has('ArrowUp')) fwd += 1;
    if (this.heldKeys.has('KeyS') || this.heldKeys.has('ArrowDown')) fwd -= 1;
    if (this.heldKeys.has('KeyD') || this.heldKeys.has('ArrowRight')) right += 1;
    if (this.heldKeys.has('KeyA') || this.heldKeys.has('ArrowLeft')) right -= 1;

    if (Math.abs(this.mobileMove.x) > 0.04 || Math.abs(this.mobileMove.y) > 0.04) {
      right += this.mobileMove.x;
      fwd -= this.mobileMove.y;
    }

    if (this.heldKeys.has('KeyQ')) this.camYaw += 1.9 * dt * this.lookSensitivity;
    if (this.heldKeys.has('KeyC')) this.camYaw -= 1.9 * dt * this.lookSensitivity;

    const wantSprint =
      !this.localCrouching &&
      !this.localAiming &&
      this.stamina > 6 &&
      (this.heldKeys.has('ShiftLeft') || this.heldKeys.has('ShiftRight') || this.mobileMove.sprint);

    const rawLen = Math.hypot(fwd, right);
    const inputMag = Math.min(1, rawLen);
    let actualSpeed = 0;

    if (this.dodgeTimer > 0) {
      this.dodgeTimer = Math.max(0, this.dodgeTimer - dt);
      const dodgeSpeed = 8.4;
      const resolved = resolveCircleAABBCollision(
        this.localX + this.dodgeDirX * dodgeSpeed * dt,
        this.localZ + this.dodgeDirZ * dodgeSpeed * dt,
        0.42,
        this.closedDoorIds,
        this.localY
      );
      this.localX = resolved.x;
      this.localZ = resolved.z;
      this.localY = THREE.MathUtils.damp(
        this.localY,
        getMultiFloorHeightAt(this.localX, this.localZ, this.localY),
        18,
        dt
      );
      actualSpeed = dodgeSpeed;
      this.localAnim = 'dodging';
    } else if (rawLen > 0.04) {
      const nf = fwd / rawLen;
      const nr = right / rawLen;
      const baseSpeed = this.localCrouching ? 2.55 : this.localAiming ? 3.1 : wantSprint ? 7.3 : 4.55;
      const maxSpeed = baseSpeed * inputMag;
      const sin = Math.sin(this.camYaw);
      const cos = Math.cos(this.camYaw);
      const targetVX = (sin * nf - cos * nr) * maxSpeed;
      const targetVZ = (cos * nf + sin * nr) * maxSpeed;

      this.velX = THREE.MathUtils.damp(this.velX, targetVX, 16, dt);
      this.velZ = THREE.MathUtils.damp(this.velZ, targetVZ, 16, dt);

      const prevX = this.localX;
      const prevZ = this.localZ;
      const resolved = resolveCircleAABBCollision(
        this.localX + this.velX * dt,
        this.localZ + this.velZ * dt,
        0.42,
        this.closedDoorIds,
        this.localY
      );
      this.localX = resolved.x;
      this.localZ = resolved.z;
      this.localY = THREE.MathUtils.damp(
        this.localY,
        getMultiFloorHeightAt(this.localX, this.localZ, this.localY),
        18,
        dt
      );

      const distMoved = Math.hypot(this.localX - prevX, this.localZ - prevZ);
      actualSpeed = dt > 1e-5 ? distMoved / dt : 0;
      this.localWalkPhase += distMoved * 2.55;

      const targetYaw = this.localAiming ? this.camYaw : Math.atan2(targetVX, targetVZ);
      const dyaw = Math.atan2(
        Math.sin(targetYaw - this.localYaw),
        Math.cos(targetYaw - this.localYaw)
      );
      this.localYaw += dyaw * Math.min(1, dt * (this.localAiming ? 18 : 13));

      if (actualSpeed > 0.25) {
        const running = actualSpeed > 5.2;
        if (running) {
          this.stamina = Math.max(0, this.stamina - 18 * dt);
        } else {
          this.stamina = Math.min(100, this.stamina + 12 * dt);
        }
        this.localAnim = this.localCrouching ? 'crouching' : running ? 'running' : 'walking';
        const room = getRoomAt(this.localX, this.localZ, this.localY);
        const surf =
          room === 'private_lounge' || room === 'library'
            ? 'carpet'
            : room === 'council_room' || room === 'chairmans_office'
              ? 'wood'
              : 'marble';
        this.audio.playFootstep(running && !this.localCrouching, surf);
      } else {
        this.localAnim = this.localCrouching ? 'crouching' : this.localAiming ? 'aiming' : 'idle';
      }
    } else {
      this.velX = THREE.MathUtils.damp(this.velX, 0, 22, dt);
      this.velZ = THREE.MathUtils.damp(this.velZ, 0, 22, dt);
      this.stamina = Math.min(100, this.stamina + 18 * dt);
      if (this.localAiming) {
        const dyaw = Math.atan2(
          Math.sin(this.camYaw - this.localYaw),
          Math.cos(this.camYaw - this.localYaw)
        );
        this.localYaw += dyaw * Math.min(1, dt * 18);
      }
      this.localAnim = this.localCrouching ? 'crouching' : this.localAiming ? 'aiming' : 'idle';
    }

    // Combat upper-body animation overrides
    if (now < this.meleeUntilMs) {
      this.localAnim = 'melee';
    } else if (now < this.reloadUntilMs) {
      this.localAnim = 'reloading';
    } else if (now < this.fireFlashUntilMs) {
      this.localAnim = 'firing';
    }

    selfActor.currentX = this.localX;
    selfActor.currentY = this.localY;
    selfActor.currentZ = this.localZ;
    selfActor.currentYaw = this.localYaw;
    selfActor.anim = this.localAnim;
    selfActor.equippedWeapon = this.localWeapon;
    selfActor.isCrouching = this.localCrouching;
    selfActor.isAiming = this.localAiming;

    this.emitCombatState();

    const room = getRoomAt(this.localX, this.localZ, this.localY);
    if (room !== this.currentRoom) {
      this.currentRoom = room;
      this.callbacks.onRoomChange(room);
    }

    if (this.callbacks.onPlayerPose && now - this.lastPoseEmitTime > 85) {
      this.lastPoseEmitTime = now;
      this.callbacks.onPlayerPose(this.localX, this.localY, this.localZ, this.localYaw);
    }

    if (!this.soloMode && now - this.lastEmitTime > 85) {
      this.lastEmitTime = now;
      this.callbacks.onMoveEmit(
        this.localX,
        this.localY,
        this.localZ,
        this.localYaw,
        this.localAnim,
        this.localCrouching,
        this.localAiming
      );
    }

    // GTA Over-the-Shoulder Camera with ADS tight zoom & wall/ceiling pull-in
    this.recoilPitchKick = THREE.MathUtils.damp(this.recoilPitchKick, 0, 14, dt);
    const pivotY = this.localY + (this.localCrouching ? 1.14 : 1.48);
    const sinY = Math.sin(this.camYaw);
    const cosY = Math.cos(this.camYaw);
    const effPitch = THREE.MathUtils.clamp(this.camPitch - this.recoilPitchKick, -0.35, 0.72);
    const cosP = Math.cos(effPitch);
    const sinP = Math.sin(effPitch);

    const shoulderOffset = this.localAiming ? 0.54 : 0.36;
    const originX = this.localX - cosY * shoulderOffset;
    const originZ = this.localZ + sinY * shoulderOffset;

    const dirX = -sinY * cosP;
    const dirY = sinP;
    const dirZ = -cosY * cosP;

    const targetCamDist = this.localAiming ? Math.min(this.camDesiredDist, 2.15) : this.camDesiredDist;
    const hitDist = raycastEnvironment(
      originX,
      pivotY,
      originZ,
      dirX,
      dirY,
      dirZ,
      targetCamDist,
      this.closedDoorIds
    );
    const targetDist = Math.max(0.75, hitDist - 0.28);
    const distLambda = targetDist < this.camSmoothedDist ? 26 : 10;
    this.camSmoothedDist = THREE.MathUtils.damp(this.camSmoothedDist, targetDist, distLambda, dt);

    const rawCamX = originX + dirX * this.camSmoothedDist;
    const rawCamZ = originZ + dirZ * this.camSmoothedDist;
    const floorBase = FLOOR_BASE_Y[getFloorFromY(this.localY)];
    const ceilingCap = getCeilingAt(rawCamX, rawCamZ, pivotY) - 0.28;
    const rawCamY = THREE.MathUtils.clamp(pivotY + dirY * this.camSmoothedDist, floorBase + 0.45, ceilingCap);

    const bobY = actualSpeed > 0.4 && this.dodgeTimer <= 0 ? Math.sin(this.localWalkPhase * 2) * 0.016 : 0;
    this.shakeTrauma = Math.max(0, this.shakeTrauma - dt * 1.9);
    const shakeAmt = this.shakeTrauma * this.shakeTrauma * 0.085;
    const sx = (Math.random() - 0.5) * shakeAmt;
    const sy = (Math.random() - 0.5) * shakeAmt;

    this._v1.set(rawCamX + sx, rawCamY + bobY + sy, rawCamZ);
    this.camPosCurrent.lerp(this._v1, 1 - Math.exp(-20 * dt));

    const lookAheadDist = this.localAiming ? 6.0 : 2.5;
    this._v2.set(
      originX + sinY * cosP * lookAheadDist,
      pivotY - sinP * lookAheadDist * 0.45,
      originZ + cosY * cosP * lookAheadDist
    );
    this.camLookCurrent.lerp(this._v2, 1 - Math.exp(-18 * dt));

    this.camera.position.copy(this.camPosCurrent);
    this.camera.lookAt(this.camLookCurrent);

    const targetFov = this.localAiming ? 43 : actualSpeed > 5.2 ? 62 : 56;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 9, dt);
      this.camera.updateProjectionMatrix();
    }

    this.detectNearby();
  }

  private detectNearby(): void {
    let best: NearbyPrompt | null = null;
    let bestDist = Infinity;
    for (const item of INTERACTABLES) {
      if (Math.abs(this.localY - (item.y - 1.0)) > 2.2) continue;
      const d = Math.hypot(this.localX - item.x, this.localZ - item.z);
      if (d <= item.radius && d < bestDist) {
        bestDist = d;
        best = { kind: 'interactable', id: item.id, label: item.label, hint: item.hint };
      }
    }
    for (const door of DOOR_SPECS) {
      if (Math.abs(this.localY - (door.y ?? 0)) > 2.2) continue;
      const d = Math.hypot(this.localX - door.x, this.localZ - door.z);
      if (d <= 2.9 && d < bestDist) {
        bestDist = d;
        best = {
          kind: 'door',
          id: door.id,
          label: door.label,
          hint: this.closedDoorIds.has(door.id) ? 'Open Door' : 'Close Door',
        };
      }
    }
    for (const shaft of ELEVATOR_SHAFTS) {
      const d = Math.hypot(this.localX - shaft.panelX, this.localZ - shaft.panelZ);
      if (d <= 2.6 && d < bestDist) {
        bestDist = d;
        best = {
          kind: 'elevator',
          id: shaft.id,
          shaftId: shaft.id,
          label: shaft.label,
          hint: 'Select Floor (B1 / F1 / F2)',
        };
      }
    }

    this.mansion.highlightInteractable(
      best?.kind === 'interactable' ? best.id : null,
      this.missionInteractableIds
    );
    const nextKey = best ? `${best.kind}:${best.id}` : null;
    if (nextKey !== this.lastNearbyId) {
      this.lastNearbyId = nextKey;
      this.callbacks.onNearbyChange(best);
    }
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    document.removeEventListener('visibilitychange', this.onVisibility);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    this.renderer.domElement.removeEventListener('contextmenu', this.onContextMenu);
    this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDown);
    this.renderer.domElement.removeEventListener('wheel', this.onWheel);

    this.clearActors();
    for (const r of this.showcaseRigs) r.dispose();
    for (const slot of this.tracerPool) {
      slot.mesh.geometry.dispose();
      slot.mat.dispose();
    }
    for (const slot of this.sparkPool) {
      slot.mesh.geometry.dispose();
      slot.mat.dispose();
    }
    for (const d of this.practiceTargetDisposables) d.dispose();
    this.composer?.dispose();
    this.mansion.dispose();
    this.textures.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
