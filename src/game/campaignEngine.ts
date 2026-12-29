import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import {
  CAMPAIGN_DOORS,
  CAMPAIGN_INTERACTABLES,
  DESTRUCTIBLE_SPECS,
  ELEVATOR_SHAFTS,
  FLOOR_BASE_Y,
  FLOOR_LABELS,
  type FloorIndex,
  type LightingPreset,
  getCampaignCeilingAt,
  getFloorFromY,
  getMultiFloorHeightAt,
  raycastMultiFloor,
  resolveMultiFloorCollision,
} from '../../shared/campaignMansion';
import { type DialogueChoice, type DialogueLine, TOP_10_MISSIONS } from '../../shared/campaignMissions';
import { CHARACTERS, CHARACTER_BY_ID } from '../../shared/characters';
import type { AnimationState, DoorState, WeaponId } from '../../shared/types';
import { WEAPON_ORDER, WEAPON_SPECS } from '../../shared/weapons';
import type { AudioEngine } from './audioEngine';
import {
  type CampaignState,
  type CampaignUnitState,
  advanceCampaignDialogue,
  createCampaignState,
  getCampaignWingName,
  getCurrentMission,
  getCurrentStep,
  loadCampaignSave,
  performCampaignPlayerAttack,
  persistCampaignSave,
  setBlockingState,
  startElevatorRide,
  stepCampaignSimulation,
  triggerCampaignInteract,
} from './campaignSimulation';
import {
  type CharacterExpression,
  type CharacterRig,
  animateCharacterRig,
  buildCharacterRig,
} from './characterBuilder';
import { loadInteriorAssetKit } from './interiorAssetKit';
import { type MultiFloorBuildResult, buildMultiFloorMansion } from './multiFloorBuilder';
import { type ProceduralTextureBank, createProceduralTextures } from './textures';

export interface CampaignCallout {
  id: number;
  text: string;
  tone: 'gold' | 'cyan' | 'crimson' | 'emerald';
}

export interface CampaignNearbyPrompt {
  id: string;
  label: string;
  hint: string;
  kind: 'interactable' | 'elevator';
  shaftId?: 'elevator_west' | 'elevator_east';
}

export interface CampaignBossSnapshot {
  id: string;
  name: string;
  hp: number;
  maxHp: number;
  phase: 1 | 2;
}

export interface CampaignHudSnapshot {
  missionIndex: number;
  totalMissions: number;
  missionNumber: number;
  missionId: string;
  missionTitle: string;
  missionSubtitle: string;
  missionAtmosphere: LightingPreset;
  stepIndex: number;
  totalSteps: number;
  stepTitle: string;
  stepInstruction: string;
  stepKind: string;
  remainingHostiles: number;
  objectiveDistance: number | null;
  objectiveDirectionDeg: number | null;
  objectiveFloor: FloorIndex;
  completedMissionIds: string[];
  highestMissionIndex: number;
  chosenAlliance: 'circle' | 'resistance' | 'independent' | null;

  floor: FloorIndex;
  floorCode: 'B1' | 'F1' | 'F2';
  floorLabel: string;
  roomName: string;
  roomSubtitle: string;
  lightingPreset: LightingPreset;

  playerHp: number;
  playerMaxHp: number;
  playerArmor: number;
  stamina: number;
  weapon: WeaponId;
  ammoMag: number;
  ammoReserve: number;
  isReloading: boolean;
  isAiming: boolean;
  isCrouching: boolean;
  isBlocking: boolean;
  comboStep: number;
  parryCounterReady: boolean;
  flashlightOn: boolean;

  cinematicActive: boolean;
  cinematicTitle: string;
  cinematicSubtitle: string;

  nearbyPrompt: CampaignNearbyPrompt | null;
  activeBoss: CampaignBossSnapshot | null;
  activeDialogue: {
    line: DialogueLine;
    lineIndex: number;
    totalLines: number;
    showingReply: boolean;
  } | null;

  totalDefeated: number;
  parriesLanded: number;
  objectsShattered: number;
  hitMarkerKind: 'none' | 'normal' | 'headshot' | 'parry';
  damageFlash: number;
  playerDead: boolean;
  campaignComplete: boolean;
  latestCallout: CampaignCallout | null;
}

export interface CampaignEngineCallbacks {
  onSnapshot: (snap: CampaignHudSnapshot) => void;
  onBanner?: (title: string, subtitle: string) => void;
}

interface TracerSlot {
  mesh: THREE.Mesh;
  timer: number;
}

interface SparkSlot {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  timer: number;
}

interface ShardSlot {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  timer: number;
}

interface UnitRigEntry {
  rig: CharacterRig;
  hpBg: THREE.Mesh;
  hpFill: THREE.Mesh;
  auraRing: THREE.Mesh;
  seedOffset: number;
  walkPhase: number;
  lastX: number;
  lastZ: number;
}

const FOG_COLORS: Record<LightingPreset, { hex: number; density: number }> = {
  gala_gold: { hex: 0x100e0d, density: 0.014 },
  warm_suite: { hex: 0x120e0b, density: 0.015 },
  pool_aqua: { hex: 0x07151b, density: 0.014 },
  cinema_noir: { hex: 0x070912, density: 0.018 },
  lab_blue: { hex: 0x06101c, density: 0.016 },
  blackout: { hex: 0x03050a, density: 0.032 },
  red_alert: { hex: 0x18070a, density: 0.018 },
  climax_storm: { hex: 0x080b13, density: 0.018 },
};

export class CampaignEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: ProceduralTextureBank;
  private mansion: MultiFloorBuildResult;
  private audio: AudioEngine;
  private callbacks: CampaignEngineCallbacks;
  private isSoftwareGl: boolean;

  private state: CampaignState;
  private doorStates: DoorState[];
  private closedDoorIds = new Set<string>();

  private playerRig: CharacterRig;
  private unitRigs = new Map<string, UnitRigEntry>();
  private npcRigs = new Map<string, CharacterRig>();
  private unitsGroup = new THREE.Group();

  // Tactical player flashlight (auto-on in Blackout)
  private flashlight: THREE.SpotLight;
  private flashlightTarget = new THREE.Object3D();

  // Pulsing objective beacon ring on floor
  private beaconGroup = new THREE.Group();
  private beaconRing: THREE.Mesh;
  private beaconBeam: THREE.Mesh;

  // Zero-GC VFX Pools
  private fxGroup = new THREE.Group();
  private tracerPool: TracerSlot[] = [];
  private sparkPool: SparkSlot[] = [];
  private shardPool: ShardSlot[] = [];
  private tracerIdx = 0;
  private sparkIdx = 0;
  private shardIdx = 0;

  // Movement & input state
  private velX = 0;
  private velZ = 0;
  private jumpY = 0;
  private jumpVel = 0;
  private localWalkPhase = 0;
  private localAnim: AnimationState = 'idle';
  private localWeapon: WeaponId = 'pistol';
  private stamina = 100;
  private isCrouching = false;
  private isAimingToggle = false;
  private rightMouseDown = false;
  private leftMouseDown = false;
  private reloadUntilMs = 0;
  private lastFireMs = 0;
  private fireFlashUntilMs = 0;
  private meleeUntilMs = 0;
  private paused = false;

  // Camera state
  private camYaw = Math.PI;
  private camPitch = 0.16;
  private camSmoothedDist = 3.7;
  private camPosCurrent = new THREE.Vector3(0, 2.2, 18.2);
  private camLookCurrent = new THREE.Vector3(0, 1.45, 15.2);
  private lookSensitivity = 1.0;
  private shakeTrauma = 0;
  private recoilPitchKick = 0;

  // Mission intro cinematic glide
  private cinematicActive = false;
  private cinematicTimer = 0;

  // Hit feedback
  private hitMarkerTimer = 0;
  private hitMarkerKind: 'none' | 'normal' | 'headshot' | 'parry' = 'none';
  private damageFlash = 0;
  private calloutSeq = 0;
  private latestCallout: CampaignCallout | null = null;
  private calloutTimer = 0;

  // Input tracking
  private heldKeys = new Set<string>();
  private mobileMove = { x: 0, y: 0, sprint: false };
  private cameraPointerId: number | null = null;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private pointerDownX = 0;
  private pointerDownY = 0;
  private pointerMovedDist = 0;

  // Scratch vectors
  private _v1 = new THREE.Vector3();
  private _v2 = new THREE.Vector3();
  private _v3 = new THREE.Vector3();
  private _fogColor = new THREE.Color();
  private _up = new THREE.Vector3(0, 1, 0);
  private _quat = new THREE.Quaternion();

  private frameId = 0;
  private disposed = false;
  private elapsed = 0;
  private lastTime = performance.now();
  private lastSnapshotTime = 0;
  private lastNearby: CampaignNearbyPrompt | null = null;
  private lastDoorAudioAt = 0;
  private wasDead = false;
  private wasComplete = false;

  constructor(
    container: HTMLElement,
    audio: AudioEngine,
    callbacks: CampaignEngineCallbacks,
    initialMissionIndex?: number
  ) {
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
    this.renderer.toneMappingExposure = 0.78;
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
    this.scene.fog = new THREE.FogExp2(0x100e0d, 0.014);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.28;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(58, w / h, 0.18, 95);

    this.textures = createProceduralTextures(this.renderer);
    this.mansion = buildMultiFloorMansion(this.textures, this.isSoftwareGl);
    this.scene.add(this.mansion.group);

    // Initialize state from localStorage save or explicit mission index
    const save = loadCampaignSave();
    const startIdx =
      typeof initialMissionIndex === 'number' && !Number.isNaN(initialMissionIndex)
        ? Math.max(0, Math.min(TOP_10_MISSIONS.length - 1, initialMissionIndex))
        : save.highestMissionIndex;
    this.state = createCampaignState(startIdx, save);
    this.camYaw = this.state.playerYaw + Math.PI;

    // Doors
    this.doorStates = CAMPAIGN_DOORS.map((d) => ({ id: d.id, isOpen: d.defaultOpen, locked: false }));
    this.syncClosedDoorSet();
    this.mansion.updateDoors(this.doorStates);

    // Player protagonist rig (Victor Black / operative silhouette)
    const protagonistProfile = CHARACTER_BY_ID.victor_black ?? CHARACTERS[0];
    this.playerRig = buildCharacterRig(
      protagonistProfile,
      'You',
      {
        contactShadow: this.textures.contactShadow,
        woolSuitBump: this.textures.woolSuitBump,
        skinShadeMap: this.textures.skinShadeMap,
        gunMetalBump: this.textures.gunMetalBump,
      },
      true
    );
    this.playerRig.nameSprite.visible = false;
    this.scene.add(this.playerRig.root);

    // Standing quest contact NPCs (shown during dialogue steps)
    this.scene.add(this.unitsGroup);

    // Tactical Flashlight SpotLight (soft warm forward cone without close-range blowout)
    this.flashlight = new THREE.SpotLight(0xffe2ae, 0, 17, Math.PI / 5.6, 0.85, 2.0);
    this.flashlight.castShadow = false;
    this.scene.add(this.flashlight);
    this.scene.add(this.flashlightTarget);
    this.flashlight.target = this.flashlightTarget;

    // Pulsing objective beacon
    this.beaconRing = new THREE.Mesh(
      new THREE.RingGeometry(0.65, 0.86, 32),
      new THREE.MeshBasicMaterial({
        color: 0xf4c56a,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.beaconRing.rotation.x = -Math.PI / 2;
    this.beaconBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.62, 3.2, 16, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xf0be62,
        transparent: true,
        opacity: 0.075,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    this.beaconBeam.position.y = 1.6;
    this.beaconGroup.add(this.beaconRing, this.beaconBeam);
    this.beaconGroup.visible = false;
    this.scene.add(this.beaconGroup);

    // VFX pools
    this.scene.add(this.fxGroup);
    this.initVfxPools();

    // Bloom on GPU only (subtle specular halo without haze)
    if (!this.isSoftwareGl) {
      const composer = new EffectComposer(this.renderer);
      composer.addPass(new RenderPass(this.scene, this.camera));
      const bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.17, 0.35, 0.90);
      composer.addPass(bloom);
      composer.addPass(new OutputPass());
      this.composer = composer;
      this.bloomPass = bloom;
    }

    // Load sculpted GLB furniture & PBR surface maps asynchronously across all 3 floors
    loadInteriorAssetKit(this.renderer).then((kit) => {
      if (this.disposed || !kit) return;
      this.mansion.applyAssetKit(kit);
      if (!this.isSoftwareGl) {
        this.renderer.compile(this.scene, this.camera);
      }
      this.renderFrame();
    });

    this.applyMissionVisuals(true);
    this.bindEvents();
    this.emitSnapshot(true);

    this.lastTime = performance.now();
    this.loop();
  }

  private initVfxPools(): void {
    const tracerGeo = new THREE.BoxGeometry(0.032, 0.032, 1);
    for (let i = 0; i < 18; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffd27a,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(tracerGeo, mat);
      mesh.visible = false;
      this.fxGroup.add(mesh);
      this.tracerPool.push({ mesh, timer: 0 });
    }

    const sparkGeo = new THREE.BoxGeometry(0.055, 0.055, 0.055);
    for (let i = 0; i < 32; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xffcf70, transparent: true, opacity: 0 });
      const mesh = new THREE.Mesh(sparkGeo, mat);
      mesh.visible = false;
      this.fxGroup.add(mesh);
      this.sparkPool.push({ mesh, vx: 0, vy: 0, vz: 0, timer: 0 });
    }

    const shardGeo = new THREE.TetrahedronGeometry(0.09, 0);
    for (let i = 0; i < 24; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: 0xcff2ff,
        emissive: 0x3b82a6,
        emissiveIntensity: 0.4,
        transparent: true,
        opacity: 0.85,
        roughness: 0.1,
        metalness: 0.25,
      });
      const mesh = new THREE.Mesh(shardGeo, mat);
      mesh.visible = false;
      this.fxGroup.add(mesh);
      this.shardPool.push({ mesh, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, timer: 0 });
    }
  }

  private spawnTracer(from: [number, number, number], to: [number, number, number], hex = 0xffd888): void {
    const slot = this.tracerPool[this.tracerIdx];
    this.tracerIdx = (this.tracerIdx + 1) % this.tracerPool.length;
    const p1 = this._v1.set(from[0], from[1], from[2]);
    const p2 = this._v2.set(to[0], to[1], to[2]);
    const len = Math.max(0.25, p1.distanceTo(p2));
    slot.mesh.position.copy(p1).lerp(p2, 0.5);
    slot.mesh.scale.set(1, 1, len);
    slot.mesh.lookAt(p2);
    const mat = slot.mesh.material as THREE.MeshBasicMaterial;
    mat.color.setHex(hex);
    mat.opacity = 0.92;
    slot.mesh.visible = true;
    slot.timer = 0.09;
  }

  private spawnSparks(x: number, y: number, z: number, hex = 0xffcf70, count = 6): void {
    for (let i = 0; i < count; i++) {
      const slot = this.sparkPool[this.sparkIdx];
      this.sparkIdx = (this.sparkIdx + 1) % this.sparkPool.length;
      slot.mesh.position.set(x, y, z);
      slot.vx = (Math.random() - 0.5) * 5.2;
      slot.vy = 1.2 + Math.random() * 3.8;
      slot.vz = (Math.random() - 0.5) * 5.2;
      slot.timer = 0.28 + Math.random() * 0.2;
      const mat = slot.mesh.material as THREE.MeshBasicMaterial;
      mat.color.setHex(hex);
      mat.opacity = 1;
      slot.mesh.visible = true;
    }
  }

  private spawnGlassShatter(x: number, y: number, z: number): void {
    this.audio.playGlassShatter();
    for (let i = 0; i < 12; i++) {
      const slot = this.shardPool[this.shardIdx];
      this.shardIdx = (this.shardIdx + 1) % this.shardPool.length;
      slot.mesh.position.set(x + (Math.random() - 0.5) * 0.6, y + Math.random() * 0.8, z + (Math.random() - 0.5) * 0.6);
      slot.vx = (Math.random() - 0.5) * 4.5;
      slot.vy = 1.6 + Math.random() * 3.5;
      slot.vz = (Math.random() - 0.5) * 4.5;
      slot.rx = (Math.random() - 0.5) * 12;
      slot.ry = (Math.random() - 0.5) * 12;
      slot.timer = 0.95 + Math.random() * 0.4;
      slot.mesh.visible = true;
      (slot.mesh.material as THREE.MeshStandardMaterial).opacity = 0.9;
    }
  }

  private pushCallout(text: string, tone: CampaignCallout['tone']): void {
    this.calloutSeq += 1;
    this.latestCallout = { id: this.calloutSeq, text, tone };
    this.calloutTimer = 1.6;
  }

  private syncClosedDoorSet(): void {
    this.closedDoorIds.clear();
    for (const ds of this.doorStates) {
      if (!ds.isOpen) this.closedDoorIds.add(ds.id);
    }
  }

  private applyMissionVisuals(playCinematic: boolean): void {
    const mission = getCurrentMission(this.state);
    this.mansion.setLightingState(this.state.lightingPreset, this.state.blackoutPowerRestored);
    this.mansion.setElevatorFloor('elevator_west', this.state.elevators.elevator_west.currentFloor);
    this.mansion.setElevatorFloor('elevator_east', this.state.elevators.elevator_east.currentFloor);

    // Destructibles reset sync
    for (const d of DESTRUCTIBLE_SPECS) {
      const ds = this.state.destructibles[d.id];
      this.mansion.setDestructibleBroken(d.id, Boolean(ds?.broken));
    }

    this.syncUnitRigs();
    this.syncDialogueNpcRigs();

    if (playCinematic) {
      this.cinematicActive = true;
      this.cinematicTimer = 0;
      this.callbacks.onBanner?.(mission.cinematic.title, mission.cinematic.subtitle);
    }
    this.camYaw = this.state.playerYaw + Math.PI;
    this.camPitch = 0.16;
    this.jumpY = 0;
    this.jumpVel = 0;
    this.wasDead = false;
    this.wasComplete = false;
    this.snapCameraBehindPlayer();
  }

  private snapCameraBehindPlayer(): void {
    const shoulderOffset = 0.42;
    const desiredDist = 3.85;
    const lookHeight = this.isCrouching ? 1.15 : 1.5;
    const pivotX = this.state.playerX + Math.cos(this.camYaw) * shoulderOffset;
    const pivotY = this.state.playerY + this.jumpY + lookHeight;
    const pivotZ = this.state.playerZ - Math.sin(this.camYaw) * shoulderOffset;
    const backX = Math.sin(this.camYaw) * Math.cos(this.camPitch);
    const backY = Math.sin(this.camPitch);
    const backZ = Math.cos(this.camYaw) * Math.cos(this.camPitch);
    const hitWall = raycastMultiFloor(pivotX, pivotY, pivotZ, backX, backY, backZ, desiredDist, this.closedDoorIds);
    const safeDist = Math.max(0.75, hitWall - 0.28);
    this.camSmoothedDist = safeDist;
    const cx = pivotX + backX * safeDist;
    const cy = Math.min(getCampaignCeilingAt(cx, pivotY + backY * safeDist, pivotZ + backZ * safeDist) - 0.25, pivotY + backY * safeDist);
    const cz = pivotZ + backZ * safeDist;
    this.camPosCurrent.set(cx, cy, cz);
    this.camLookCurrent.set(
      pivotX - Math.sin(this.camYaw) * 2.4,
      pivotY - Math.sin(this.camPitch) * 1.4,
      pivotZ - Math.cos(this.camYaw) * 2.4
    );
    this.playerRig.root.position.set(this.state.playerX, this.state.playerY + this.jumpY, this.state.playerZ);
    this.playerRig.root.rotation.y = this.state.playerYaw;
    this.camera.position.copy(this.camPosCurrent);
    this.camera.lookAt(this.camLookCurrent);
  }

  private syncUnitRigs(): void {
    const liveIds = new Set<string>();
    for (const u of this.state.units) {
      if (!u.alive) continue;
      liveIds.add(u.id);
      if (!this.unitRigs.has(u.id)) {
        const profile = CHARACTER_BY_ID[u.characterId] ?? CHARACTERS[1];
        const rig = buildCharacterRig(
          profile,
          u.name,
          {
            contactShadow: this.textures.contactShadow,
            woolSuitBump: this.textures.woolSuitBump,
            skinShadeMap: this.textures.skinShadeMap,
            gunMetalBump: this.textures.gunMetalBump,
          },
          false
        );

        const hpBg = new THREE.Mesh(
          new THREE.PlaneGeometry(0.86, 0.09),
          new THREE.MeshBasicMaterial({ color: 0x0b0c12, transparent: true, opacity: 0.78, side: THREE.DoubleSide })
        );
        hpBg.position.set(0, 2.26, 0);
        const hpFill = new THREE.Mesh(
          new THREE.PlaneGeometry(0.82, 0.056),
          new THREE.MeshBasicMaterial({
            color: u.isAlly ? 0x38bdf8 : u.archetype.startsWith('boss_') ? 0xf59e0b : 0xef4444,
            side: THREE.DoubleSide,
          })
        );
        hpFill.position.set(0, 2.26, 0.004);

        const auraRing = new THREE.Mesh(
          new THREE.RingGeometry(0.55, 0.7, 24),
          new THREE.MeshBasicMaterial({
            color: u.isAlly ? 0x38bdf8 : u.archetype.startsWith('boss_') ? 0xf59e0b : 0xef4444,
            transparent: true,
            opacity: u.archetype.startsWith('boss_') || u.isAlly ? 0.55 : 0.25,
            side: THREE.DoubleSide,
            depthWrite: false,
          })
        );
        auraRing.rotation.x = -Math.PI / 2;
        auraRing.position.y = 0.03;

        rig.root.add(hpBg, hpFill, auraRing);
        rig.nameSprite.position.set(0, 2.52, 0);
        this.unitsGroup.add(rig.root);

        this.unitRigs.set(u.id, {
          rig,
          hpBg,
          hpFill,
          auraRing,
          seedOffset: Math.random() * 12,
          walkPhase: 0,
          lastX: u.x,
          lastZ: u.z,
        });
      }
    }

    for (const [id, entry] of this.unitRigs) {
      if (!liveIds.has(id)) {
        this.unitsGroup.remove(entry.rig.root);
        entry.hpBg.geometry.dispose();
        (entry.hpBg.material as THREE.Material).dispose();
        entry.hpFill.geometry.dispose();
        (entry.hpFill.material as THREE.Material).dispose();
        entry.auraRing.geometry.dispose();
        (entry.auraRing.material as THREE.Material).dispose();
        entry.rig.dispose();
        this.unitRigs.delete(id);
      }
    }
  }

  private syncDialogueNpcRigs(): void {
    // Clear old NPC stand-ins
    for (const rig of this.npcRigs.values()) {
      this.unitsGroup.remove(rig.root);
      rig.dispose();
    }
    this.npcRigs.clear();

    const step = getCurrentStep(this.state);
    if (!step || !step.interactableId || step.kind !== 'dialogue' || !step.dialogue?.length) return;
    const node = CAMPAIGN_INTERACTABLES.find((n) => n.id === step.interactableId);
    if (!node) return;

    const speakerId = step.dialogue[0].speakerId;
    const speakerName = step.dialogue[0].speakerName;
    const profile = CHARACTER_BY_ID[speakerId] ?? CHARACTERS[2];
    const rig = buildCharacterRig(
      profile,
      speakerName,
      {
        contactShadow: this.textures.contactShadow,
        woolSuitBump: this.textures.woolSuitBump,
        skinShadeMap: this.textures.skinShadeMap,
        gunMetalBump: this.textures.gunMetalBump,
      },
      false
    );
    rig.root.position.set(node.x, node.y, node.z);
    rig.root.lookAt(this.state.playerX, node.y, this.state.playerZ);
    rig.nameSprite.position.set(0, 2.24, 0);
    this.unitsGroup.add(rig.root);
    this.npcRigs.set(speakerId, rig);
  }

  // ==================== PUBLIC CONTROLS API ====================
  public loadMission(missionIndex: number): void {
    const save = loadCampaignSave();
    this.state = createCampaignState(missionIndex, save);
    this.applyMissionVisuals(true);
    this.emitSnapshot(true);
  }

  public retryMission(): void {
    const save = loadCampaignSave();
    this.state = createCampaignState(this.state.missionIndex, save);
    this.applyMissionVisuals(false);
    this.emitSnapshot(true);
  }

  public skipCinematic(): void {
    if (!this.cinematicActive) return;
    this.cinematicActive = false;
    this.snapCameraBehindPlayer();
    this.emitSnapshot(true);
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    this.audio.setPaused(paused);
    if (paused) {
      this.leftMouseDown = false;
      this.rightMouseDown = false;
      this.heldKeys.clear();
      setBlockingState(this.state, false);
    }
  }

  public setLookSensitivity(val: number): void {
    this.lookSensitivity = Math.max(0.3, Math.min(2.5, val));
  }

  public setMobileMove(x: number, y: number, sprint: boolean): void {
    this.mobileMove.x = Math.max(-1, Math.min(1, x));
    this.mobileMove.y = Math.max(-1, Math.min(1, y));
    this.mobileMove.sprint = sprint;
  }

  public selectWeapon(weapon: WeaponId): void {
    this.localWeapon = weapon;
    this.reloadUntilMs = 0;
    this.emitSnapshot(true);
  }

  public toggleFlashlight(): void {
    this.state.flashlightOn = !this.state.flashlightOn;
    this.audio.playInteract();
    this.emitSnapshot(true);
  }

  public setBlocking(blocking: boolean): void {
    setBlockingState(this.state, blocking);
    this.emitSnapshot(true);
  }

  public setAiming(aiming: boolean): void {
    this.isAimingToggle = aiming;
    this.emitSnapshot(true);
  }

  public toggleCrouch(): void {
    this.isCrouching = !this.isCrouching;
    this.emitSnapshot(true);
  }

  public triggerJump(): void {
    if (this.jumpY <= 0.01 && !this.state.activeDialogue && !this.cinematicActive) {
      this.jumpVel = 5.4;
    }
  }

  public reload(): void {
    if (this.localWeapon !== 'pistol' && this.localWeapon !== 'smg') return;
    const spec = WEAPON_SPECS[this.localWeapon];
    const slot = this.state.ammo[this.localWeapon];
    if (slot.mag >= spec.magSize || slot.reserve <= 0 || performance.now() < this.reloadUntilMs) return;
    this.reloadUntilMs = performance.now() + spec.reloadMs;
    this.audio.playReload();
    this.emitSnapshot(true);
  }

  public interact(): void {
    this.audio.ensureStarted();
    if (this.cinematicActive) {
      this.skipCinematic();
      return;
    }
    if (this.state.activeDialogue) {
      this.chooseDialogue();
      return;
    }
    if (!this.lastNearby) return;
    const res = triggerCampaignInteract(this.state, this.lastNearby.id);
    if (res.openedDialogue) {
      this.audio.playInteract();
      this.emitSnapshot(true);
      return;
    }
    if (res.openedElevator) {
      // Handled via HUD elevator modal when nearbyPrompt.kind === 'elevator'
      this.audio.playElevatorDing();
      this.emitSnapshot(true);
      return;
    }
    if (res.missionCompleted) {
      this.audio.playMissionComplete();
      this.pushCallout('MISSION COMPLETE', 'gold');
      this.applyMissionVisuals(!res.campaignEnded);
    } else if (res.completedStep) {
      this.audio.playInteract();
      this.pushCallout('OBJECTIVE UPDATED', 'cyan');
      this.mansion.setLightingState(this.state.lightingPreset, this.state.blackoutPowerRestored);
      this.syncUnitRigs();
      this.syncDialogueNpcRigs();
    }
    this.emitSnapshot(true);
  }

  public chooseDialogue(choice?: DialogueChoice): void {
    this.audio.ensureStarted();
    if (!this.state.activeDialogue) return;
    const res = advanceCampaignDialogue(this.state, choice);
    this.audio.playInteract();
    if (res.missionCompleted) {
      this.audio.playMissionComplete();
      this.pushCallout('MISSION COMPLETE', 'gold');
      this.applyMissionVisuals(!res.campaignEnded);
    } else if (res.stepAdvanced) {
      this.pushCallout('OBJECTIVE UPDATED', 'cyan');
      this.mansion.setLightingState(this.state.lightingPreset, this.state.blackoutPowerRestored);
      this.syncUnitRigs();
      this.syncDialogueNpcRigs();
    }
    this.emitSnapshot(true);
  }

  public rideElevator(shaftId: 'elevator_west' | 'elevator_east', targetFloor: FloorIndex): void {
    const shaft = ELEVATOR_SHAFTS.find((s) => s.id === shaftId);
    if (!shaft) return;
    startElevatorRide(this.state, shaftId, targetFloor);
    this.state.playerX = shaft.panelX;
    this.state.playerZ = shaft.panelZ + 0.6;
    this.mansion.setElevatorFloor(shaftId, targetFloor);
    this.audio.playElevatorDing();
    this.pushCallout(`ARRIVED ${targetFloor === -1 ? 'B1' : targetFloor === 1 ? 'F2' : 'F1'}`, 'cyan');
    this.emitSnapshot(true);
  }

  public triggerAttack(): void {
    this.audio.ensureStarted();
    if (this.paused || this.cinematicActive || this.state.activeDialogue || this.state.playerDead || this.state.campaignComplete) {
      return;
    }
    const now = performance.now();
    if (now < this.reloadUntilMs) return;

    const spec = WEAPON_SPECS[this.localWeapon];
    if (now - this.lastFireMs < spec.fireRateMs) return;

    const isRanged = this.localWeapon === 'pistol' || this.localWeapon === 'smg';
    if (isRanged) {
      const slot = this.state.ammo[this.localWeapon as 'pistol' | 'smg'];
      if (slot.mag <= 0) {
        this.audio.playEmptyClick();
        this.reload();
        return;
      }
      slot.mag -= 1;
    }

    this.lastFireMs = now;
    if (isRanged) this.fireFlashUntilMs = now + 95;
    else this.meleeUntilMs = now + 260;

    this.audio.playGunshot(this.localWeapon);

    // Compute camera forward aim ray
    const dir = new THREE.Vector3();
    this.camera.getWorldDirection(dir);
    dir.normalize();
    const origin: [number, number, number] = [this.state.playerX, this.state.playerY + 1.42, this.state.playerZ];
    this.state.playerYaw = Math.atan2(dir.x, dir.z);

    const out = performCampaignPlayerAttack(
      this.state,
      this.localWeapon,
      origin,
      [dir.x, dir.y, dir.z],
      this.closedDoorIds
    );

    if (isRanged) {
      const wallDist = raycastMultiFloor(origin[0], origin[1], origin[2], dir.x, dir.y, dir.z, spec.range, this.closedDoorIds);
      const endPt: [number, number, number] = [
        origin[0] + dir.x * wallDist,
        origin[1] + dir.y * wallDist,
        origin[2] + dir.z * wallDist,
      ];
      this.spawnTracer(origin, endPt, this.localWeapon === 'pistol' ? 0xf5c86e : 0xffaa52);
      this.recoilPitchKick = Math.min(0.14, this.recoilPitchKick + spec.recoilKick * 0.25);
      this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.14);
    } else {
      this.shakeTrauma = Math.min(1, this.shakeTrauma + (out.comboStep === 3 ? 0.34 : 0.14));
    }

    for (const bid of out.brokenPropIds) {
      this.mansion.setDestructibleBroken(bid, true);
      const specProp = DESTRUCTIBLE_SPECS.find((d) => d.id === bid);
      if (specProp) {
        this.spawnGlassShatter(specProp.x, specProp.y + specProp.h * 0.4, specProp.z);
        this.pushCallout('SHATTERED', 'cyan');
      }
    }

    if (out.hitEnemyId) {
      this.audio.playHitMarker(out.headshot || out.parryCounter);
      this.hitMarkerTimer = 0.22;
      this.hitMarkerKind = out.parryCounter ? 'parry' : out.headshot ? 'headshot' : 'normal';
      const u = this.state.units.find((x) => x.id === out.hitEnemyId);
      if (u) this.spawnSparks(u.x, u.y + 1.35, u.z, out.parryCounter ? 0x38bdf8 : out.headshot ? 0xfbbf24 : 0xff6b6b, 8);
      if (out.parryCounter) this.pushCallout(`COUNTER ×2 · ${out.damage}`, 'cyan');
      else if (out.defeated) this.pushCallout(`DEFEATED · ${out.damage}`, 'emerald');
      else if (out.headshot) this.pushCallout(`HEADSHOT · ${out.damage}`, 'gold');
      else if (!isRanged && out.comboStep === 3) this.pushCallout(`ROUNDHOUSE · ${out.damage}`, 'gold');
      else if (!isRanged && out.comboStep === 2) this.pushCallout(`COMBO ${out.comboStep} · ${out.damage}`, 'gold');
    }

    if (out.missionCompleted) {
      this.audio.playMissionComplete();
      this.pushCallout('MISSION COMPLETE', 'gold');
      this.applyMissionVisuals(!out.campaignEnded);
    } else if (out.stepCompleted) {
      this.audio.playInteract();
      this.pushCallout('AREA CLEARED', 'emerald');
      this.mansion.setLightingState(this.state.lightingPreset, this.state.blackoutPowerRestored);
      this.syncUnitRigs();
      this.syncDialogueNpcRigs();
    } else {
      this.syncUnitRigs();
    }

    this.emitSnapshot(true);
  }

  public getDebugState() {
    return {
      missionNumber: getCurrentMission(this.state).number,
      stepIndex: this.state.stepIndex,
      floor: this.state.playerFloor,
      x: this.state.playerX,
      y: this.state.playerY,
      z: this.state.playerZ,
      hp: this.state.playerHp,
      flashlightOn: this.state.flashlightOn,
      lightingPreset: this.state.lightingPreset,
      enemiesAlive: this.state.units.filter((u) => u.alive && !u.isAlly).length,
      dialogueOpen: Boolean(this.state.activeDialogue),
      cinematicActive: this.cinematicActive,
    };
  }

  // ==================== INPUT BINDINGS ====================
  private handleKeyDown = (e: KeyboardEvent): void => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      if (document.activeElement?.tagName !== 'INPUT' && document.activeElement?.tagName !== 'TEXTAREA') {
        e.preventDefault();
      }
    }
    this.heldKeys.add(e.code);

    if (this.paused) return;
    if (e.code === 'Space' && this.cinematicActive) {
      this.skipCinematic();
      return;
    }
    if ((e.code === 'Space' || e.code === 'Enter') && this.state.activeDialogue) {
      const dlg = this.state.activeDialogue;
      const line = dlg.choiceReply ?? dlg.lines[dlg.lineIndex];
      if (!line.choices || dlg.choiceReply) {
        this.chooseDialogue();
      }
      return;
    }
    if (e.code === 'KeyE') this.interact();
    else if (e.code === 'Space') this.triggerJump();
    else if (e.code === 'KeyR') this.reload();
    else if (e.code === 'KeyT' || e.code === 'KeyL') this.toggleFlashlight();
    else if (e.code === 'KeyF') this.setAiming(!this.isAimingToggle);
    else if (e.code === 'KeyG') this.triggerAttack();
    else if (e.code === 'KeyB' || e.code === 'KeyQ') this.setBlocking(true);
    else if (e.code === 'KeyV' || e.code === 'ControlLeft') this.toggleCrouch();
    else if (e.code === 'Digit1') this.selectWeapon('unarmed');
    else if (e.code === 'Digit2') this.selectWeapon('pistol');
    else if (e.code === 'Digit3') this.selectWeapon('smg');
    else if (e.code === 'Digit4') this.selectWeapon('blade');
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.heldKeys.delete(e.code);
    if (e.code === 'KeyB' || e.code === 'KeyQ') {
      this.setBlocking(false);
    }
  };

  private handlePointerDown = (e: PointerEvent): void => {
    this.audio.ensureStarted();
    if (this.cinematicActive) {
      this.skipCinematic();
      return;
    }
    if (this.state.activeDialogue || this.paused) return;
    if (e.button === 2) {
      this.rightMouseDown = true;
      return;
    }
    this.cameraPointerId = e.pointerId;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.pointerDownX = e.clientX;
    this.pointerDownY = e.clientY;
    this.pointerMovedDist = 0;
    if (e.button === 0) this.leftMouseDown = true;
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (this.paused || this.state.activeDialogue) return;
    if (document.pointerLockElement === this.renderer.domElement) {
      this.camYaw -= e.movementX * 0.0028 * this.lookSensitivity;
      this.camPitch = THREE.MathUtils.clamp(this.camPitch + e.movementY * 0.0022 * this.lookSensitivity, -0.35, 0.72);
      return;
    }
    if (this.cameraPointerId === e.pointerId) {
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.pointerMovedDist += Math.hypot(dx, dy);
      this.camYaw -= dx * 0.0046 * this.lookSensitivity;
      this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * 0.0038 * this.lookSensitivity, -0.35, 0.72);
    }
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (e.button === 2) this.rightMouseDown = false;
    if (e.button === 0) {
      this.leftMouseDown = false;
      if (this.pointerMovedDist < 10 && !this.paused && !this.state.activeDialogue && !this.cinematicActive) {
        this.triggerAttack();
      }
    }
    if (this.cameraPointerId === e.pointerId) this.cameraPointerId = null;
  };

  private handleContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private handleResize = (): void => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer?.setSize(w, h);
    this.bloomPass?.resolution.set(w, h);
  };

  private bindEvents(): void {
    const dom = this.renderer.domElement;
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('resize', this.handleResize);
    dom.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    dom.addEventListener('contextmenu', this.handleContextMenu);
  }

  // ==================== MAIN SIMULATION & RENDER LOOP ====================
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
          this.frameId = window.setTimeout(this.loop, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = requestAnimationFrame(this.loop);
    }
  }

  private loop = (): void => {
    if (this.disposed) return;

    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;

    if (!this.paused) {
      this.elapsed += dt;
      this.updateSimulation(dt, now);
    }

    this.renderFrame();
    this.scheduleNextFrame();
  };

  private updateSimulation(dt: number, now: number): void {
    // Finish reload if timer expired
    if (this.reloadUntilMs > 0 && now >= this.reloadUntilMs) {
      this.reloadUntilMs = 0;
      if (this.localWeapon === 'pistol' || this.localWeapon === 'smg') {
        const spec = WEAPON_SPECS[this.localWeapon];
        const slot = this.state.ammo[this.localWeapon];
        const take = Math.min(spec.magSize - slot.mag, slot.reserve);
        slot.mag += take;
        slot.reserve -= take;
      }
    }

    // Auto-fire SMG when left mouse held
    if (this.leftMouseDown && WEAPON_SPECS[this.localWeapon].automatic && !this.state.activeDialogue && !this.cinematicActive) {
      this.triggerAttack();
    }

    // Timers
    if (this.hitMarkerTimer > 0) this.hitMarkerTimer = Math.max(0, this.hitMarkerTimer - dt);
    if (this.damageFlash > 0) this.damageFlash = Math.max(0, this.damageFlash - dt * 2.6);
    if (this.calloutTimer > 0) {
      this.calloutTimer = Math.max(0, this.calloutTimer - dt);
      if (this.calloutTimer === 0) this.latestCallout = null;
    }
    this.recoilPitchKick = THREE.MathUtils.damp(this.recoilPitchKick, 0, 12, dt);
    this.shakeTrauma = Math.max(0, this.shakeTrauma - dt * 2.2);

    // Cinematic intro glide
    if (this.cinematicActive) {
      const m = getCurrentMission(this.state);
      this.cinematicTimer += dt;
      const u = Math.min(1, this.cinematicTimer / Math.max(0.5, m.cinematic.duration));
      const smooth = u * u * (3 - 2 * u);
      this.camera.position.set(
        THREE.MathUtils.lerp(m.cinematic.from[0], m.cinematic.to[0], smooth),
        THREE.MathUtils.lerp(m.cinematic.from[1], m.cinematic.to[1], smooth),
        THREE.MathUtils.lerp(m.cinematic.from[2], m.cinematic.to[2], smooth)
      );
      this.camera.lookAt(m.cinematic.lookAt[0], m.cinematic.lookAt[1], m.cinematic.lookAt[2]);
      if (u >= 1) {
        this.cinematicActive = false;
        this.emitSnapshot(true);
      }
      this.mansion.animate(this.elapsed, dt, this.state.playerX, this.state.playerY, this.state.playerZ);
      return;
    }

    // Player movement
    const canMove = !this.state.activeDialogue && !this.state.playerDead && !this.state.campaignComplete;
    let inForward = 0;
    let inRight = 0;
    if (canMove) {
      if (this.heldKeys.has('KeyW') || this.heldKeys.has('ArrowUp')) inForward += 1;
      if (this.heldKeys.has('KeyS') || this.heldKeys.has('ArrowDown')) inForward -= 1;
      if (this.heldKeys.has('KeyD') || this.heldKeys.has('ArrowRight')) inRight += 1;
      if (this.heldKeys.has('KeyA') || this.heldKeys.has('ArrowLeft')) inRight -= 1;
      inForward += -this.mobileMove.y;
      inRight += this.mobileMove.x;
    }

    const inputLen = Math.hypot(inForward, inRight);
    if (inputLen > 1) {
      inForward /= inputLen;
      inRight /= inputLen;
    }

    const isAiming = this.isAimingToggle || this.rightMouseDown;
    const wantsSprint =
      (this.heldKeys.has('ShiftLeft') || this.heldKeys.has('ShiftRight') || this.mobileMove.sprint) &&
      inputLen > 0.1 &&
      !isAiming &&
      !this.isCrouching &&
      !this.state.isBlocking &&
      this.stamina > 8;

    if (wantsSprint) this.stamina = Math.max(0, this.stamina - dt * 20);
    else this.stamina = Math.min(100, this.stamina + dt * 16);

    const maxSpeed = this.state.isBlocking ? 2.1 : this.isCrouching ? 2.4 : isAiming ? 2.9 : wantsSprint ? 6.4 : 4.2;
    const sinY = Math.sin(this.camYaw);
    const cosY = Math.cos(this.camYaw);
    const wishX = (-sinY * inForward + cosY * inRight) * maxSpeed;
    const wishZ = (-cosY * inForward - sinY * inRight) * maxSpeed;

    const accel = inputLen > 0.05 ? 14 : 16;
    this.velX = THREE.MathUtils.damp(this.velX, wishX, accel, dt);
    this.velZ = THREE.MathUtils.damp(this.velZ, wishZ, accel, dt);

    const speed = Math.hypot(this.velX, this.velZ);
    if (speed > 0.05 && canMove) {
      const nextX = this.state.playerX + this.velX * dt;
      const nextZ = this.state.playerZ + this.velZ * dt;
      const resolved = resolveMultiFloorCollision(nextX, this.state.playerY, nextZ, 0.4, this.closedDoorIds);
      this.state.playerX = resolved.x;
      this.state.playerZ = resolved.z;

      const stairY = getMultiFloorHeightAt(this.state.playerX, this.state.playerZ, this.state.playerY);
      this.state.playerY = THREE.MathUtils.damp(this.state.playerY, stairY, 16, dt);
      this.state.playerFloor = getFloorFromY(this.state.playerY);

      this.localWalkPhase += dt * (wantsSprint ? 12.2 : 8.2) * Math.min(1.2, speed / 3.8);
      if (this.jumpY <= 0.02) {
        this.audio.playFootstep(wantsSprint, this.state.playerFloor === -1 ? 'marble' : 'wood');
      }

      if (!isAiming && now >= this.meleeUntilMs && now >= this.fireFlashUntilMs) {
        const targetYaw = Math.atan2(this.velX, this.velZ);
        let diff = targetYaw - this.state.playerYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.state.playerYaw += diff * Math.min(1, dt * 11);
      }
    }

    if (isAiming && canMove) {
      this.state.playerYaw = THREE.MathUtils.damp(this.state.playerYaw, this.camYaw + Math.PI, 16, dt);
    }

    // Jump arc
    if (this.jumpVel !== 0 || this.jumpY > 0) {
      this.jumpY += this.jumpVel * dt;
      this.jumpVel -= 14.5 * dt;
      if (this.jumpY <= 0) {
        this.jumpY = 0;
        this.jumpVel = 0;
      }
    }

    // Player anim state
    if (now < this.meleeUntilMs) this.localAnim = 'melee';
    else if (now < this.fireFlashUntilMs) this.localAnim = 'firing';
    else if (now < this.reloadUntilMs) this.localAnim = 'reloading';
    else if (isAiming) this.localAnim = 'aiming';
    else if (speed > 0.35) this.localAnim = wantsSprint ? 'running' : this.isCrouching ? 'crouching' : 'walking';
    else this.localAnim = this.isCrouching ? 'crouching' : 'idle';

    // Auto-open standard doors when approaching them
    let doorsDirty = false;
    for (const dSpec of CAMPAIGN_DOORS) {
      if (dSpec.floor !== this.state.playerFloor) continue;
      const dist = Math.hypot(this.state.playerX - dSpec.x, this.state.playerZ - dSpec.z);
      const st = this.doorStates.find((s) => s.id === dSpec.id);
      if (!st) continue;
      const shouldOpen = dist < 2.8 || dSpec.defaultOpen;
      if (shouldOpen !== st.isOpen) {
        st.isOpen = shouldOpen;
        doorsDirty = true;
        if (now - this.lastDoorAudioAt > 350 && !dSpec.defaultOpen) {
          this.audio.playDoorToggle(shouldOpen);
          this.lastDoorAudioAt = now;
        }
      }
    }
    if (doorsDirty) {
      this.syncClosedDoorSet();
      this.mansion.updateDoors(this.doorStates);
    }

    // Combat AI tick
    const tick = stepCampaignSimulation(this.state, dt, this.closedDoorIds);
    for (const shot of tick.enemyShots) {
      if (shot.parried) {
        this.spawnSparks(shot.to[0], shot.to[1], shot.to[2], 0x38bdf8, 12);
      } else {
        this.spawnTracer(shot.from, shot.to, 0xff5a6e);
        if (shot.hitPlayer) this.spawnSparks(shot.to[0], shot.to[1], shot.to[2], 0xff3b52, 5);
      }
    }
    if (tick.parriedAttack) {
      this.audio.playParryClang();
      this.hitMarkerTimer = 0.28;
      this.hitMarkerKind = 'parry';
      this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.35);
      this.pushCallout('PARRY! COUNTER READY', 'cyan');
      this.emitSnapshot(true);
    }
    if (tick.playerHitDamage > 0) {
      this.damageFlash = Math.min(1, this.damageFlash + 0.55);
      this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.28);
      this.emitSnapshot(true);
    }
    if (tick.missionCompleted) {
      this.audio.playMissionComplete();
      this.pushCallout('MISSION COMPLETE', 'gold');
      this.applyMissionVisuals(!tick.campaignEnded);
      this.emitSnapshot(true);
    } else if (tick.stepCompleted) {
      this.audio.playInteract();
      this.mansion.setLightingState(this.state.lightingPreset, this.state.blackoutPowerRestored);
      this.syncUnitRigs();
      this.syncDialogueNpcRigs();
      this.emitSnapshot(true);
    }

    // Check reach-type step completion
    const step = getCurrentStep(this.state);
    if (step?.kind === 'reach' && step.floor === this.state.playerFloor && typeof step.targetX === 'number' && typeof step.targetZ === 'number') {
      if (Math.hypot(this.state.playerX - step.targetX, this.state.playerZ - step.targetZ) <= (step.radius ?? 3.0)) {
        const res = triggerCampaignInteract(this.state, step.interactableId ?? '__reach__');
        if (!res.completedStep) {
          // Reach step without interactableId advances directly
          const m = getCurrentMission(this.state);
          if (this.state.stepIndex + 1 < m.steps.length) {
            this.state.stepIndex += 1;
            this.audio.playInteract();
            this.pushCallout('OBJECTIVE UPDATED', 'cyan');
            this.syncUnitRigs();
            this.syncDialogueNpcRigs();
            this.mansion.setLightingState(this.state.lightingPreset, this.state.blackoutPowerRestored);
          } else {
            if (!this.state.completedMissionIds.includes(m.id)) this.state.completedMissionIds.push(m.id);
            persistCampaignSave(this.state);
            this.state.missionIndex = Math.min(TOP_10_MISSIONS.length - 1, this.state.missionIndex + 1);
            this.state.stepIndex = 0;
            this.applyMissionVisuals(true);
          }
          this.emitSnapshot(true);
        }
      }
    }

    // Animate player rig
    this.playerRig.root.position.set(this.state.playerX, this.state.playerY + this.jumpY, this.state.playerZ);
    this.playerRig.root.rotation.y = this.state.playerYaw;
    animateCharacterRig(
      this.playerRig,
      this.localAnim,
      this.elapsed,
      0,
      this.localWalkPhase,
      this.localWeapon,
      this.camPitch,
      this.isCrouching,
      isAiming,
      {
        comboStep: this.state.meleeComboStep,
        isBlocking: this.state.isBlocking,
        isJumping: this.jumpY > 0.08,
        expression: this.state.parryCounterReadyTimer > 0 ? 'determined' : 'calm',
      }
    );

    // Animate unit rigs & HP bars
    for (const u of this.state.units) {
      if (!u.alive) continue;
      const entry = this.unitRigs.get(u.id);
      if (!entry) continue;
      entry.rig.root.position.set(u.x, u.y, u.z);
      entry.rig.root.rotation.y = u.yaw;
      const moveD = Math.hypot(u.x - entry.lastX, u.z - entry.lastZ);
      entry.lastX = u.x;
      entry.lastZ = u.z;
      if (moveD > 0.002) entry.walkPhase += moveD * 3.1;

      const uAnim: AnimationState =
        u.state === 'attack'
          ? u.weapon === 'unarmed' || u.weapon === 'blade'
            ? 'melee'
            : 'firing'
          : moveD > 0.006
            ? 'walking'
            : 'idle';

      const expr: CharacterExpression =
        u.state === 'staggered' ? 'shocked' : u.state === 'windup' ? 'angry' : u.bossPhase === 2 ? 'angry' : 'determined';

      animateCharacterRig(entry.rig, uAnim, this.elapsed, entry.seedOffset, entry.walkPhase, u.weapon, 0, false, u.state === 'windup', {
        isWindup: u.state === 'windup',
        isStaggered: u.state === 'staggered',
        expression: expr,
      });

      const pct = Math.max(0.01, u.hp / u.maxHp);
      entry.hpFill.scale.x = pct;
      entry.hpFill.position.x = -(1 - pct) * 0.41;
      entry.hpBg.lookAt(this.camera.position);
      entry.hpFill.lookAt(this.camera.position);

      const auraMat = entry.auraRing.material as THREE.MeshBasicMaterial;
      if (u.state === 'windup') {
        auraMat.color.setHex(0xffd05b);
        auraMat.opacity = 0.72 + Math.sin(this.elapsed * 20) * 0.24;
      } else if (u.state === 'staggered') {
        auraMat.color.setHex(0x38bdf8);
        auraMat.opacity = 0.78;
      } else if (u.bossPhase === 2) {
        auraMat.color.setHex(0xff2244);
        auraMat.opacity = 0.65 + Math.sin(this.elapsed * 8) * 0.25;
      } else {
        auraMat.color.setHex(u.isAlly ? 0x38bdf8 : u.archetype.startsWith('boss_') ? 0xf59e0b : 0xef4444);
        auraMat.opacity = u.isAlly || u.archetype.startsWith('boss_') ? 0.42 : 0.2;
      }
    }

    // Animate standing NPC speakers
    for (const [speakerId, rig] of this.npcRigs) {
      rig.root.lookAt(this.state.playerX, rig.root.position.y, this.state.playerZ);
      const isSpeaking =
        Boolean(this.state.activeDialogue) &&
        (this.state.activeDialogue?.choiceReply?.speakerId ?? this.state.activeDialogue?.lines[this.state.activeDialogue.lineIndex].speakerId) === speakerId;
      const expr = isSpeaking
        ? ((this.state.activeDialogue?.choiceReply?.emotion ?? this.state.activeDialogue?.lines[this.state.activeDialogue.lineIndex].emotion) as CharacterExpression)
        : 'calm';
      animateCharacterRig(rig, isSpeaking ? 'talking' : 'idle', this.elapsed, 2.2, 0, 'unarmed', 0, false, false, {
        isTalking: isSpeaking,
        expression: expr,
      });
    }

    // Update nearby interactable & elevator detection
    const missionNodeIds = new Set<string>();
    if (step?.interactableId) missionNodeIds.add(step.interactableId);
    let bestNearby: CampaignNearbyPrompt | null = null;
    let bestDist = Infinity;

    for (const node of CAMPAIGN_INTERACTABLES) {
      if (node.floor !== this.state.playerFloor) continue;
      const d = Math.hypot(this.state.playerX - node.x, this.state.playerZ - node.z);
      const isMissionNode = missionNodeIds.has(node.id);
      if (d <= node.radius + (isMissionNode ? 0.6 : 0.15)) {
        if (node.kind === 'elevator') {
          const shaftId: 'elevator_west' | 'elevator_east' = node.id.startsWith('elev_west') ? 'elevator_west' : 'elevator_east';
          if (d < bestDist) {
            bestDist = d;
            bestNearby = { id: node.id, label: node.label, hint: 'Press E · Select Floor (B1 / F1 / F2)', kind: 'elevator', shaftId };
          }
        } else if (isMissionNode && d < bestDist) {
          bestDist = d;
          bestNearby = { id: node.id, label: node.label, hint: node.hint, kind: 'interactable' };
        }
      }
    }
    this.lastNearby = bestNearby;
    this.mansion.highlightInteractable(bestNearby?.id ?? null, missionNodeIds);

    // Objective beacon positioning
    const beaconPos = this.getObjectiveWorldPosition();
    if (beaconPos && beaconPos.floor === this.state.playerFloor && !this.state.activeDialogue) {
      this.beaconGroup.visible = true;
      this.beaconGroup.position.set(beaconPos.x, FLOOR_BASE_Y[beaconPos.floor] + 0.04, beaconPos.z);
      this.beaconRing.scale.setScalar(1 + Math.sin(this.elapsed * 3.8) * 0.14);
      (this.beaconBeam.material as THREE.MeshBasicMaterial).opacity = 0.065 + Math.sin(this.elapsed * 2.8) * 0.025;
    } else {
      this.beaconGroup.visible = false;
    }

    // Update Over-the-Shoulder Camera with collision pullback & ceiling clamp
    const shoulderOffset = isAiming ? 0.56 : 0.42;
    const desiredDist = isAiming ? 2.1 : 3.85;
    const lookHeight = this.isCrouching ? 1.15 : 1.5;
    const pivot = this._v1.set(
      this.state.playerX + Math.cos(this.camYaw) * shoulderOffset,
      this.state.playerY + this.jumpY + lookHeight,
      this.state.playerZ - Math.sin(this.camYaw) * shoulderOffset
    );
    const pitchEff = THREE.MathUtils.clamp(this.camPitch - this.recoilPitchKick, -0.45, 0.78);
    const backDir = this._v2
      .set(Math.sin(this.camYaw) * Math.cos(pitchEff), Math.sin(pitchEff), Math.cos(this.camYaw) * Math.cos(pitchEff))
      .normalize();

    const hitWall = raycastMultiFloor(pivot.x, pivot.y, pivot.z, backDir.x, backDir.y, backDir.z, desiredDist, this.closedDoorIds);
    const safeDist = Math.max(0.7, hitWall - 0.28);
    this.camSmoothedDist = THREE.MathUtils.damp(this.camSmoothedDist, safeDist, 14, dt);

    const targetCamPos = this._v3.copy(pivot).addScaledVector(backDir, this.camSmoothedDist);
    const ceilY = getCampaignCeilingAt(targetCamPos.x, targetCamPos.y, targetCamPos.z) - 0.25;
    if (targetCamPos.y > ceilY) targetCamPos.y = ceilY;

    const shake = this.shakeTrauma * this.shakeTrauma * 0.09;
    this.camPosCurrent.lerp(targetCamPos, 1 - Math.exp(-16 * dt));
    this.camLookCurrent.lerp(
      this._v1.set(
        pivot.x - Math.sin(this.camYaw) * 2.4,
        pivot.y - Math.sin(pitchEff) * 1.4,
        pivot.z - Math.cos(this.camYaw) * 2.4
      ),
      1 - Math.exp(-18 * dt)
    );

    this.camera.position.set(
      this.camPosCurrent.x + (Math.random() - 0.5) * shake,
      this.camPosCurrent.y + (Math.random() - 0.5) * shake,
      this.camPosCurrent.z + (Math.random() - 0.5) * shake
    );
    this.camera.lookAt(this.camLookCurrent);

    // Tactical Flashlight beam follows camera look direction
    const effectiveBlackout = this.state.lightingPreset === 'blackout' && !this.state.blackoutPowerRestored;
    const beamIntensity = this.state.flashlightOn ? (effectiveBlackout ? 10 : 4.5) : 0;
    this.flashlight.intensity = THREE.MathUtils.damp(this.flashlight.intensity, beamIntensity, 12, dt);
    const camDir = new THREE.Vector3();
    this.camera.getWorldDirection(camDir);
    const fwdX = camDir.x;
    const fwdZ = camDir.z;
    const fwdLen = Math.hypot(fwdX, fwdZ) || 1;
    this.flashlight.position.set(
      this.state.playerX + (fwdX / fwdLen) * 0.65,
      this.state.playerY + 1.5,
      this.state.playerZ + (fwdZ / fwdLen) * 0.65
    );
    const targetYOffset = Math.max(-0.18, Math.min(0.4, camDir.y)) * 12;
    this.flashlightTarget.position.set(
      this.flashlight.position.x + (fwdX / fwdLen) * 12,
      this.flashlight.position.y + targetYOffset,
      this.flashlight.position.z + (fwdZ / fwdLen) * 12
    );

    // Dynamic fog atmosphere & environment IBL intensity matching active lighting preset
    const fogCfg = FOG_COLORS[this.state.lightingPreset] ?? FOG_COLORS.gala_gold;
    const fog = this.scene.fog as THREE.FogExp2;
    this._fogColor.setHex(fogCfg.hex);
    fog.color.lerp(this._fogColor, 1 - Math.exp(-3 * dt));
    fog.density = THREE.MathUtils.damp(fog.density, fogCfg.density, 3, dt);
    this.scene.background = fog.color;
    const targetEnvIntensity = effectiveBlackout
      ? 0.04
      : this.state.lightingPreset === 'red_alert' || this.state.lightingPreset === 'cinema_noir'
        ? 0.16
        : this.state.lightingPreset === 'lab_blue' || this.state.lightingPreset === 'climax_storm'
          ? 0.2
          : 0.28;
    this.scene.environmentIntensity = THREE.MathUtils.damp(
      this.scene.environmentIntensity ?? 0.28,
      targetEnvIntensity,
      4,
      dt
    );

    // VFX pools tick
    for (const s of this.tracerPool) {
      if (s.timer <= 0) continue;
      s.timer -= dt;
      if (s.timer <= 0) s.mesh.visible = false;
      else (s.mesh.material as THREE.MeshBasicMaterial).opacity = s.timer / 0.09;
    }
    for (const s of this.sparkPool) {
      if (s.timer <= 0) continue;
      s.timer -= dt;
      s.vy -= 11.5 * dt;
      s.mesh.position.x += s.vx * dt;
      s.mesh.position.y += s.vy * dt;
      s.mesh.position.z += s.vz * dt;
      if (s.timer <= 0) s.mesh.visible = false;
      else (s.mesh.material as THREE.MeshBasicMaterial).opacity = Math.min(1, s.timer * 3);
    }
    for (const sh of this.shardPool) {
      if (sh.timer <= 0) continue;
      sh.timer -= dt;
      sh.vy -= 12.0 * dt;
      sh.mesh.position.x += sh.vx * dt;
      sh.mesh.position.y = Math.max(FLOOR_BASE_Y[this.state.playerFloor] + 0.04, sh.mesh.position.y + sh.vy * dt);
      sh.mesh.position.z += sh.vz * dt;
      sh.mesh.rotation.x += sh.rx * dt;
      sh.mesh.rotation.y += sh.ry * dt;
      if (sh.timer <= 0) sh.mesh.visible = false;
      else (sh.mesh.material as THREE.MeshStandardMaterial).opacity = Math.min(0.9, sh.timer);
    }

    // Animate mansion architecture, pool shaders, chandeliers, doors, pooled lights
    this.mansion.animate(this.elapsed, dt, this.state.playerX, this.state.playerY, this.state.playerZ);

    // Emit throttled HUD snapshot (~10Hz or immediately on state transitions)
    const urgent = this.state.playerDead !== this.wasDead || this.state.campaignComplete !== this.wasComplete;
    this.wasDead = this.state.playerDead;
    this.wasComplete = this.state.campaignComplete;
    if (urgent || now - this.lastSnapshotTime >= 100) {
      this.emitSnapshot(false);
    }
  }

  private getObjectiveWorldPosition(): { x: number; z: number; floor: FloorIndex } | null {
    const step = getCurrentStep(this.state);
    if (!step) return null;
    if (step.interactableId) {
      const node = CAMPAIGN_INTERACTABLES.find((n) => n.id === step.interactableId);
      if (node) return { x: node.x, z: node.z, floor: node.floor };
    }
    if (typeof step.targetX === 'number' && typeof step.targetZ === 'number') {
      return { x: step.targetX, z: step.targetZ, floor: step.floor };
    }
    const firstEnemy = this.state.units.find((u) => u.alive && !u.isAlly);
    if (firstEnemy) return { x: firstEnemy.x, z: firstEnemy.z, floor: firstEnemy.floor };
    return null;
  }

  private emitSnapshot(force: boolean): void {
    const now = performance.now();
    if (!force && now - this.lastSnapshotTime < 85) return;
    this.lastSnapshotTime = now;

    const m = getCurrentMission(this.state);
    const step = getCurrentStep(this.state);
    const wing = getCampaignWingName(this.state.playerX, this.state.playerY, this.state.playerZ);
    const floorCode: 'B1' | 'F1' | 'F2' =
      this.state.playerFloor === -1 ? 'B1' : this.state.playerFloor === 1 ? 'F2' : 'F1';

    const aliveBoss = this.state.units.find((u) => u.alive && u.archetype.startsWith('boss_'));
    const dlg = this.state.activeDialogue;

    const objPos = this.getObjectiveWorldPosition();
    let objectiveDistance: number | null = null;
    let objectiveDirectionDeg: number | null = null;
    if (objPos) {
      const dx = objPos.x - this.state.playerX;
      const dz = objPos.z - this.state.playerZ;
      objectiveDistance = Math.round(Math.hypot(dx, dz));
      const worldAngle = Math.atan2(-dx, -dz);
      objectiveDirectionDeg = Math.round(((worldAngle - this.camYaw) * 180) / Math.PI);
    }

    const ammoSlot =
      this.localWeapon === 'pistol' || this.localWeapon === 'smg' ? this.state.ammo[this.localWeapon] : { mag: 0, reserve: 0 };

    this.callbacks.onSnapshot({
      missionIndex: this.state.missionIndex,
      totalMissions: TOP_10_MISSIONS.length,
      missionNumber: m.number,
      missionId: m.id,
      missionTitle: m.title,
      missionSubtitle: m.subtitle,
      missionAtmosphere: m.atmosphere,
      stepIndex: this.state.stepIndex,
      totalSteps: m.steps.length,
      stepTitle: step?.title ?? '',
      stepInstruction: step?.instruction ?? '',
      stepKind: step?.kind ?? 'interact',
      remainingHostiles: this.state.units.filter((u) => u.alive && !u.isAlly).length,
      objectiveDistance,
      objectiveDirectionDeg,
      objectiveFloor: objPos?.floor ?? this.state.playerFloor,
      completedMissionIds: [...this.state.completedMissionIds],
      highestMissionIndex: this.state.highestMissionIndex,
      chosenAlliance: this.state.chosenAlliance,

      floor: this.state.playerFloor,
      floorCode,
      floorLabel: FLOOR_LABELS[this.state.playerFloor],
      roomName: wing.name,
      roomSubtitle: wing.subtitle,
      lightingPreset: this.state.lightingPreset,

      playerHp: Math.round(this.state.playerHp),
      playerMaxHp: this.state.playerMaxHp,
      playerArmor: Math.round(this.state.playerArmor),
      stamina: Math.round(this.stamina),
      weapon: this.localWeapon,
      ammoMag: ammoSlot.mag,
      ammoReserve: ammoSlot.reserve,
      isReloading: performance.now() < this.reloadUntilMs,
      isAiming: this.isAimingToggle || this.rightMouseDown,
      isCrouching: this.isCrouching,
      isBlocking: this.state.isBlocking,
      comboStep: this.state.meleeComboStep,
      parryCounterReady: this.state.parryCounterReadyTimer > 0,
      flashlightOn: this.state.flashlightOn,

      cinematicActive: this.cinematicActive,
      cinematicTitle: m.cinematic.title,
      cinematicSubtitle: m.cinematic.subtitle,

      nearbyPrompt: this.lastNearby,
      activeBoss: aliveBoss
        ? {
            id: aliveBoss.id,
            name: aliveBoss.name,
            hp: Math.round(aliveBoss.hp),
            maxHp: aliveBoss.maxHp,
            phase: aliveBoss.bossPhase,
          }
        : null,
      activeDialogue: dlg
        ? {
            line: dlg.choiceReply ?? dlg.lines[dlg.lineIndex],
            lineIndex: dlg.lineIndex,
            totalLines: dlg.lines.length,
            showingReply: Boolean(dlg.choiceReply),
          }
        : null,

      totalDefeated: this.state.totalDefeated,
      parriesLanded: this.state.parriesLanded,
      objectsShattered: this.state.objectsShattered,
      hitMarkerKind: this.hitMarkerTimer > 0 ? this.hitMarkerKind : 'none',
      damageFlash: this.damageFlash,
      playerDead: this.state.playerDead,
      campaignComplete: this.state.campaignComplete,
      latestCallout: this.latestCallout,
    });
  }

  private renderFrame(): void {
    if (this.composer) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    const dom = this.renderer.domElement;
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('resize', this.handleResize);
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    dom.removeEventListener('contextmenu', this.handleContextMenu);

    for (const entry of this.unitRigs.values()) entry.rig.dispose();
    this.unitRigs.clear();
    for (const rig of this.npcRigs.values()) rig.dispose();
    this.npcRigs.clear();
    this.playerRig.dispose();

    this.mansion.dispose();
    this.textures.dispose();
    this.composer?.dispose();
    this.renderer.dispose();
    dom.remove();
  }
}

export { WEAPON_ORDER };
