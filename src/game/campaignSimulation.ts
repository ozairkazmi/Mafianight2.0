import {
  CAMPAIGN_ROOM_BY_ID,
  type CampaignRoomId,
  DESTRUCTIBLE_SPECS,
  FLOOR_BASE_Y,
  type FloorIndex,
  type LightingPreset,
  getCampaignRoomAt,
  raycastMultiFloor,
} from '../../shared/campaignMansion';
import {
  type DialogueChoice,
  type DialogueLine,
  type EnemyArchetype,
  TOP_10_MISSIONS,
} from '../../shared/campaignMissions';
import type { WeaponId } from '../../shared/types';
import { WEAPON_SPECS } from '../../shared/weapons';

export interface CampaignUnitState {
  id: string;
  characterId: string;
  name: string;
  archetype: EnemyArchetype;
  floor: FloorIndex;
  x: number;
  y: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  weapon: WeaponId;
  alive: boolean;
  isAlly: boolean;
  state: 'idle' | 'chase' | 'strafe' | 'windup' | 'attack' | 'staggered';
  stateTimer: number;
  attackCooldown: number;
  windupDuration: number;
  strafeSign: 1 | -1;
  bossPhase: 1 | 2;
  /** Emissive flash when struck or during telegraph */
  flashTimer: number;
}

export interface CampaignElevatorState {
  id: 'elevator_west' | 'elevator_east';
  currentFloor: FloorIndex;
  targetFloor: FloorIndex;
  currentY: number;
  moving: boolean;
  doorOpen: number;
}

export interface CampaignDestructibleState {
  id: string;
  hp: number;
  maxHp: number;
  broken: boolean;
}

export interface CampaignSaveData {
  highestMissionIndex: number;
  completedMissionIds: string[];
  chosenAlliance: 'circle' | 'resistance' | 'independent' | null;
  totalDefeated: number;
}

export interface CampaignState {
  missionIndex: number;
  stepIndex: number;
  completedMissionIds: string[];
  highestMissionIndex: number;
  chosenAlliance: 'circle' | 'resistance' | 'independent' | null;
  playerHp: number;
  playerMaxHp: number;
  playerArmor: number;
  playerFloor: FloorIndex;
  playerX: number;
  playerY: number;
  playerZ: number;
  playerYaw: number;
  ammo: Record<'pistol' | 'smg', { mag: number; reserve: number }>;

  // Advanced Martial Arts & Parry Combat
  meleeComboStep: 0 | 1 | 2 | 3;
  meleeComboWindow: number;
  isBlocking: boolean;
  parryWindowTimer: number;
  parryCounterReadyTimer: number;
  hitstopTimer: number;

  // Dynamic Lighting & Flashlight
  lightingPreset: LightingPreset;
  flashlightOn: boolean;
  blackoutPowerRestored: boolean;

  // World interactive states
  units: CampaignUnitState[];
  elevators: Record<'elevator_west' | 'elevator_east', CampaignElevatorState>;
  destructibles: Record<string, CampaignDestructibleState>;

  // Narrative dialogue modal state
  activeDialogue: {
    stepId: string;
    lines: DialogueLine[];
    lineIndex: number;
    choiceReply: DialogueLine | null;
  } | null;

  totalDefeated: number;
  parriesLanded: number;
  objectsShattered: number;
  campaignComplete: boolean;
  playerDead: boolean;
}

export const CAMPAIGN_SAVE_KEY = 'blackwood_manor_campaign_v1';

export function loadCampaignSave(): CampaignSaveData {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { highestMissionIndex: 0, completedMissionIds: [], chosenAlliance: null, totalDefeated: 0 };
  }
  try {
    const raw = window.localStorage.getItem(CAMPAIGN_SAVE_KEY);
    if (!raw) return { highestMissionIndex: 0, completedMissionIds: [], chosenAlliance: null, totalDefeated: 0 };
    const parsed = JSON.parse(raw) as Partial<CampaignSaveData>;
    return {
      highestMissionIndex: Math.max(0, Math.min(TOP_10_MISSIONS.length - 1, Number(parsed.highestMissionIndex ?? 0))),
      completedMissionIds: Array.isArray(parsed.completedMissionIds) ? parsed.completedMissionIds : [],
      chosenAlliance: parsed.chosenAlliance ?? null,
      totalDefeated: Number(parsed.totalDefeated ?? 0),
    };
  } catch {
    return { highestMissionIndex: 0, completedMissionIds: [], chosenAlliance: null, totalDefeated: 0 };
  }
}

export function persistCampaignSave(state: CampaignState): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const payload: CampaignSaveData = {
      highestMissionIndex: state.highestMissionIndex,
      completedMissionIds: state.completedMissionIds,
      chosenAlliance: state.chosenAlliance,
      totalDefeated: state.totalDefeated,
    };
    window.localStorage.setItem(CAMPAIGN_SAVE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore quota errors
  }
}

export function createCampaignState(missionIndex = 0, existingSave?: CampaignSaveData): CampaignState {
  const safeIdx = Math.max(0, Math.min(TOP_10_MISSIONS.length - 1, missionIndex));
  const mission = TOP_10_MISSIONS[safeIdx];
  const save = existingSave ?? {
    highestMissionIndex: safeIdx,
    completedMissionIds: [],
    chosenAlliance: null,
    totalDefeated: 0,
  };

  const destructibles: Record<string, CampaignDestructibleState> = {};
  for (const d of DESTRUCTIBLE_SPECS) {
    destructibles[d.id] = { id: d.id, hp: d.maxHp, maxHp: d.maxHp, broken: false };
  }

  const state: CampaignState = {
    missionIndex: safeIdx,
    stepIndex: 0,
    completedMissionIds: [...save.completedMissionIds],
    highestMissionIndex: Math.max(save.highestMissionIndex, safeIdx),
    chosenAlliance: save.chosenAlliance,
    playerHp: 120,
    playerMaxHp: 120,
    playerArmor: 60,
    playerFloor: mission.spawnFloor,
    playerX: mission.spawnX,
    playerY: FLOOR_BASE_Y[mission.spawnFloor],
    playerZ: mission.spawnZ,
    playerYaw: mission.spawnYaw,
    ammo: {
      pistol: { mag: 12, reserve: 72 },
      smg: { mag: 30, reserve: 180 },
    },
    meleeComboStep: 0,
    meleeComboWindow: 0,
    isBlocking: false,
    parryWindowTimer: 0,
    parryCounterReadyTimer: 0,
    hitstopTimer: 0,
    lightingPreset: mission.atmosphere,
    flashlightOn: mission.atmosphere === 'blackout',
    blackoutPowerRestored: false,
    units: [],
    elevators: {
      elevator_west: {
        id: 'elevator_west',
        currentFloor: mission.spawnFloor,
        targetFloor: mission.spawnFloor,
        currentY: FLOOR_BASE_Y[mission.spawnFloor],
        moving: false,
        doorOpen: 1,
      },
      elevator_east: {
        id: 'elevator_east',
        currentFloor: mission.spawnFloor,
        targetFloor: mission.spawnFloor,
        currentY: FLOOR_BASE_Y[mission.spawnFloor],
        moving: false,
        doorOpen: 1,
      },
    },
    destructibles,
    activeDialogue: null,
    totalDefeated: save.totalDefeated,
    parriesLanded: 0,
    objectsShattered: 0,
    campaignComplete: false,
    playerDead: false,
  };

  setupCurrentStep(state);
  return state;
}

export function getCurrentMission(state: CampaignState) {
  return TOP_10_MISSIONS[state.missionIndex] ?? TOP_10_MISSIONS[0];
}

export function getCurrentStep(state: CampaignState) {
  const m = getCurrentMission(state);
  return m.steps[state.stepIndex] ?? m.steps[m.steps.length - 1];
}

export function setupCurrentStep(state: CampaignState): void {
  const mission = getCurrentMission(state);
  const step = mission.steps[state.stepIndex];
  if (!step) return;

  if (step.lightingOverride) {
    state.lightingPreset = step.lightingOverride;
  } else {
    state.lightingPreset = mission.atmosphere;
  }
  if (state.lightingPreset === 'blackout') {
    state.flashlightOn = true;
  }

  state.units = [];
  if (step.spawns && step.spawns.length > 0) {
    for (const sp of step.spawns) {
      state.units.push({
        id: sp.id,
        characterId: sp.characterId,
        name: sp.name,
        archetype: sp.archetype,
        floor: sp.floor,
        x: sp.x,
        y: FLOOR_BASE_Y[sp.floor],
        z: sp.z,
        yaw: sp.yaw,
        hp: sp.hp,
        maxHp: sp.hp,
        weapon: sp.weapon,
        alive: true,
        isAlly: sp.archetype === 'ally',
        state: 'chase',
        stateTimer: 0.4,
        attackCooldown: 0.6 + Math.random() * 0.6,
        windupDuration: sp.archetype === 'juggernaut' || sp.archetype.startsWith('boss_') ? 0.65 : 0.45,
        strafeSign: Math.random() < 0.5 ? 1 : -1,
        bossPhase: 1,
        flashTimer: 0,
      });
    }
    // If Mission 10 finale & player chose Resistance or Circle in Mission 09, spawn an ally!
    if (mission.id === 'm10_last_night' && step.id === 'm10_s2' && state.chosenAlliance && state.chosenAlliance !== 'independent') {
      const allyChar = state.chosenAlliance === 'resistance' ? 'helena' : 'sophia';
      const allyName = state.chosenAlliance === 'resistance' ? 'Helena Cross (Resistance Ally)' : 'Sophia Bennett (Circle Ally)';
      state.units.push({
        id: 'm10_alliance_ally',
        characterId: allyChar,
        name: allyName,
        archetype: 'ally',
        floor: 0,
        x: -2.4,
        y: 0,
        z: 18.8,
        yaw: 0,
        hp: 260,
        maxHp: 260,
        weapon: 'smg',
        alive: true,
        isAlly: true,
        state: 'chase',
        stateTimer: 0.3,
        attackCooldown: 0.4,
        windupDuration: 0.35,
        strafeSign: 1,
        bossPhase: 1,
        flashTimer: 0,
      });
    }
  }
}

export function advanceCampaignStep(state: CampaignState): {
  stepCompleted: boolean;
  missionCompleted: boolean;
  campaignEnded: boolean;
  nextMissionNumber?: number;
} {
  const mission = getCurrentMission(state);
  if (state.stepIndex + 1 < mission.steps.length) {
    state.stepIndex += 1;
    setupCurrentStep(state);
    return { stepCompleted: true, missionCompleted: false, campaignEnded: false };
  }

  // Mission Complete!
  if (!state.completedMissionIds.includes(mission.id)) {
    state.completedMissionIds.push(mission.id);
  }
  state.playerHp = Math.min(state.playerMaxHp, state.playerHp + 45);
  state.playerArmor = Math.min(80, state.playerArmor + 30);
  state.ammo.pistol.reserve = Math.min(96, state.ammo.pistol.reserve + 24);
  state.ammo.smg.reserve = Math.min(240, state.ammo.smg.reserve + 60);

  if (state.missionIndex + 1 < TOP_10_MISSIONS.length) {
    state.missionIndex += 1;
    state.highestMissionIndex = Math.max(state.highestMissionIndex, state.missionIndex);
    state.stepIndex = 0;
    const nextMission = getCurrentMission(state);
    state.playerFloor = nextMission.spawnFloor;
    state.playerX = nextMission.spawnX;
    state.playerY = FLOOR_BASE_Y[nextMission.spawnFloor];
    state.playerZ = nextMission.spawnZ;
    state.playerYaw = nextMission.spawnYaw;
    setupCurrentStep(state);
    persistCampaignSave(state);
    return {
      stepCompleted: true,
      missionCompleted: true,
      campaignEnded: false,
      nextMissionNumber: nextMission.number,
    };
  }

  state.campaignComplete = true;
  persistCampaignSave(state);
  return { stepCompleted: true, missionCompleted: true, campaignEnded: true };
}

export function triggerCampaignInteract(
  state: CampaignState,
  interactableId: string
): {
  openedDialogue: boolean;
  openedElevator?: 'elevator_west' | 'elevator_east';
  completedStep: boolean;
  missionCompleted: boolean;
  campaignEnded: boolean;
} {
  if (interactableId.startsWith('elev_west')) {
    return { openedDialogue: false, openedElevator: 'elevator_west', completedStep: false, missionCompleted: false, campaignEnded: false };
  }
  if (interactableId.startsWith('elev_east')) {
    return { openedDialogue: false, openedElevator: 'elevator_east', completedStep: false, missionCompleted: false, campaignEnded: false };
  }

  const step = getCurrentStep(state);
  if (!step || step.interactableId !== interactableId) {
    return { openedDialogue: false, completedStep: false, missionCompleted: false, campaignEnded: false };
  }

  if (step.kind === 'dialogue' && step.dialogue && step.dialogue.length > 0) {
    state.activeDialogue = {
      stepId: step.id,
      lines: step.dialogue,
      lineIndex: 0,
      choiceReply: null,
    };
    return { openedDialogue: true, completedStep: false, missionCompleted: false, campaignEnded: false };
  }

  if (interactableId === 'node_security_breaker') {
    state.blackoutPowerRestored = true;
    state.lightingPreset = 'gala_gold';
    state.flashlightOn = false;
  }

  const adv = advanceCampaignStep(state);
  return {
    openedDialogue: false,
    completedStep: adv.stepCompleted,
    missionCompleted: adv.missionCompleted,
    campaignEnded: adv.campaignEnded,
  };
}

export function advanceCampaignDialogue(
  state: CampaignState,
  choice?: DialogueChoice
): { closed: boolean; stepAdvanced: boolean; missionCompleted: boolean; campaignEnded: boolean } {
  const dlg = state.activeDialogue;
  if (!dlg) return { closed: true, stepAdvanced: false, missionCompleted: false, campaignEnded: false };

  if (choice) {
    if (choice.effect === 'ally_circle') state.chosenAlliance = 'circle';
    else if (choice.effect === 'ally_resistance') state.chosenAlliance = 'resistance';
    else if (choice.effect === 'ally_independent') state.chosenAlliance = 'independent';
    dlg.choiceReply = choice.replyLine;
    return { closed: false, stepAdvanced: false, missionCompleted: false, campaignEnded: false };
  }

  if (dlg.choiceReply) {
    state.activeDialogue = null;
    const adv = advanceCampaignStep(state);
    return {
      closed: true,
      stepAdvanced: adv.stepCompleted,
      missionCompleted: adv.missionCompleted,
      campaignEnded: adv.campaignEnded,
    };
  }

  if (dlg.lineIndex + 1 < dlg.lines.length) {
    dlg.lineIndex += 1;
    return { closed: false, stepAdvanced: false, missionCompleted: false, campaignEnded: false };
  }

  state.activeDialogue = null;
  const adv = advanceCampaignStep(state);
  return {
    closed: true,
    stepAdvanced: adv.stepCompleted,
    missionCompleted: adv.missionCompleted,
    campaignEnded: adv.campaignEnded,
  };
}

export function startElevatorRide(
  state: CampaignState,
  shaftId: 'elevator_west' | 'elevator_east',
  targetFloor: FloorIndex
): void {
  const elev = state.elevators[shaftId];
  if (!elev) return;
  elev.targetFloor = targetFloor;
  elev.moving = elev.currentFloor !== targetFloor;
  state.playerFloor = targetFloor;
  state.playerY = FLOOR_BASE_Y[targetFloor];
  elev.currentFloor = targetFloor;
  elev.currentY = FLOOR_BASE_Y[targetFloor];
  elev.moving = false;
  elev.doorOpen = 1;
}

export function setBlockingState(state: CampaignState, blocking: boolean): void {
  if (blocking && !state.isBlocking) {
    state.parryWindowTimer = 0.28; // 280ms crisp parry window!
  }
  state.isBlocking = blocking;
}

export interface CampaignAttackOutcome {
  hitEnemyId: string | null;
  hitEnemyName: string | null;
  headshot: boolean;
  damage: number;
  defeated: boolean;
  parryCounter: boolean;
  comboStep: number;
  brokenPropIds: string[];
  stepCompleted: boolean;
  missionCompleted: boolean;
  campaignEnded: boolean;
}

export function performCampaignPlayerAttack(
  state: CampaignState,
  weapon: WeaponId,
  origin: [number, number, number],
  dir: [number, number, number],
  closedDoorIds: Set<string>
): CampaignAttackOutcome {
  const spec = WEAPON_SPECS[weapon];
  const isMelee = spec.category === 'melee' || spec.category === 'hands';

  let comboStep = 1;
  let parryCounter = false;
  if (isMelee) {
    if (state.parryCounterReadyTimer > 0) {
      parryCounter = true;
      state.parryCounterReadyTimer = 0;
    }
    comboStep = state.meleeComboWindow > 0 ? ((state.meleeComboStep % 3) + 1) : 1;
    state.meleeComboStep = comboStep as 1 | 2 | 3;
    state.meleeComboWindow = 0.95;
  }

  // Test ray against destructibles first
  const brokenPropIds: string[] = [];
  const wallDist = raycastMultiFloor(origin[0], origin[1], origin[2], dir[0], dir[1], dir[2], spec.range, closedDoorIds);
  let bestEnemyT = wallDist;
  let bestEnemy: CampaignUnitState | null = null;
  let bestHeadshot = false;

  for (const propSpec of DESTRUCTIBLE_SPECS) {
    const pState = state.destructibles[propSpec.id];
    if (!pState || pState.broken) continue;
    if (Math.abs(propSpec.floor - state.playerFloor) > 0) continue;

    const cx = propSpec.x - origin[0];
    const cy = propSpec.y + propSpec.h * 0.5 - origin[1];
    const cz = propSpec.z - origin[2];
    const proj = cx * dir[0] + cy * dir[1] + cz * dir[2];
    if (proj < 0.1 || proj > Math.min(spec.range, wallDist)) continue;
    const hx = origin[0] + dir[0] * proj;
    const hz = origin[2] + dir[2] * proj;
    if (Math.abs(hx - propSpec.x) <= propSpec.w * 0.75 + 0.25 && Math.abs(hz - propSpec.z) <= propSpec.d * 0.75 + 0.25) {
      pState.hp -= spec.damage * 1.4;
      if (pState.hp <= 0) {
        pState.broken = true;
        state.objectsShattered += 1;
        brokenPropIds.push(propSpec.id);
      }
    }
  }

  // Test against hostile units
  for (const unit of state.units) {
    if (!unit.alive || unit.isAlly) continue;
    if (Math.abs(unit.y - state.playerY) > 2.6) continue;

    const toX = unit.x - origin[0];
    const toZ = unit.z - origin[2];
    const proj = toX * dir[0] + (unit.y + 1.2 - origin[1]) * dir[1] + toZ * dir[2];
    if (proj < 0.15 || proj > bestEnemyT) continue;

    const hx = origin[0] + dir[0] * proj;
    const hy = origin[1] + dir[1] * proj;
    const hz = origin[2] + dir[2] * proj;
    const distXZ = Math.hypot(hx - unit.x, hz - unit.z);
    const hitRadius = isMelee ? 0.95 : 0.48;
    const inHeight = hy >= unit.y - 0.1 && hy <= unit.y + 2.0;

    if (distXZ <= hitRadius && inHeight) {
      bestEnemyT = proj;
      bestEnemy = unit;
      bestHeadshot = !isMelee && hy >= unit.y + 1.42;
    }
  }

  let damage = 0;
  let defeated = false;
  if (bestEnemy) {
    const comboMult = isMelee ? (comboStep === 3 ? 1.55 : comboStep === 2 ? 1.25 : 1.0) : 1.0;
    const parryMult = parryCounter ? 2.1 : 1.0;
    const hsMult = bestHeadshot ? spec.headshotMultiplier : 1.0;
    damage = Math.round(spec.damage * comboMult * parryMult * hsMult);
    bestEnemy.hp = Math.max(0, bestEnemy.hp - damage);
    bestEnemy.flashTimer = 0.18;

    // Knockback & stagger on heavy melee / parry
    if (isMelee && (comboStep === 3 || parryCounter)) {
      bestEnemy.state = 'staggered';
      bestEnemy.stateTimer = parryCounter ? 1.2 : 0.65;
      bestEnemy.x += dir[0] * 0.75;
      bestEnemy.z += dir[2] * 0.75;
      state.hitstopTimer = 0.045;
    } else if (bestHeadshot) {
      state.hitstopTimer = 0.03;
    }

    // Boss Phase 2 transition at 50% HP
    if (bestEnemy.archetype.startsWith('boss_') && bestEnemy.bossPhase === 1 && bestEnemy.hp <= bestEnemy.maxHp * 0.5) {
      bestEnemy.bossPhase = 2;
      bestEnemy.state = 'staggered';
      bestEnemy.stateTimer = 0.8;
    }

    if (bestEnemy.hp <= 0) {
      bestEnemy.alive = false;
      defeated = true;
      state.totalDefeated += 1;
      state.hitstopTimer = 0.055;
    }
  }

  // Check if combat step is now cleared
  let stepCompleted = false;
  let missionCompleted = false;
  let campaignEnded = false;
  const step = getCurrentStep(state);
  if (step?.kind === 'combat') {
    const remainingHostiles = state.units.filter((u) => u.alive && !u.isAlly).length;
    if (remainingHostiles === 0) {
      const adv = advanceCampaignStep(state);
      stepCompleted = adv.stepCompleted;
      missionCompleted = adv.missionCompleted;
      campaignEnded = adv.campaignEnded;
    }
  }

  return {
    hitEnemyId: bestEnemy?.id ?? null,
    hitEnemyName: bestEnemy?.name ?? null,
    headshot: bestHeadshot,
    damage,
    defeated,
    parryCounter,
    comboStep,
    brokenPropIds,
    stepCompleted,
    missionCompleted,
    campaignEnded,
  };
}

export interface EnemyShotVisual {
  shooterId: string;
  weapon: WeaponId;
  from: [number, number, number];
  to: [number, number, number];
  hitPlayer: boolean;
  parried: boolean;
}

export interface CampaignTickEvents {
  enemyShots: EnemyShotVisual[];
  playerHitDamage: number;
  parriedAttack: boolean;
  stepCompleted: boolean;
  missionCompleted: boolean;
  campaignEnded: boolean;
}

export function stepCampaignSimulation(
  state: CampaignState,
  dt: number,
  closedDoorIds: Set<string>
): CampaignTickEvents {
  const events: CampaignTickEvents = {
    enemyShots: [],
    playerHitDamage: 0,
    parriedAttack: false,
    stepCompleted: false,
    missionCompleted: false,
    campaignEnded: false,
  };

  if (state.hitstopTimer > 0) {
    state.hitstopTimer = Math.max(0, state.hitstopTimer - dt);
    return events;
  }

  if (state.meleeComboWindow > 0) state.meleeComboWindow = Math.max(0, state.meleeComboWindow - dt);
  if (state.parryWindowTimer > 0) state.parryWindowTimer = Math.max(0, state.parryWindowTimer - dt);
  if (state.parryCounterReadyTimer > 0) state.parryCounterReadyTimer = Math.max(0, state.parryCounterReadyTimer - dt);

  if (state.activeDialogue || state.playerDead || state.campaignComplete) {
    return events;
  }

  // Attack token pool: max 2 simultaneous enemy attacks so combat feels fair & readable
  const activeAttackers = state.units.filter((u) => u.alive && !u.isAlly && (u.state === 'windup' || u.state === 'attack')).length;
  let availableTokens = Math.max(0, 2 - activeAttackers);

  for (const unit of state.units) {
    if (!unit.alive) continue;
    if (unit.flashTimer > 0) unit.flashTimer = Math.max(0, unit.flashTimer - dt);
    if (unit.attackCooldown > 0) unit.attackCooldown = Math.max(0, unit.attackCooldown - dt);

    if (unit.state === 'staggered') {
      unit.stateTimer -= dt;
      if (unit.stateTimer <= 0) unit.state = 'chase';
      continue;
    }

    // Target acquisition: allies target nearest hostile; enemies target player or nearest ally
    let targetX = state.playerX;
    let targetY = state.playerY;
    let targetZ = state.playerZ;
    let targetUnit: CampaignUnitState | null = null;

    if (unit.isAlly) {
      let bestD = Infinity;
      for (const other of state.units) {
        if (!other.alive || other.isAlly) continue;
        const d = Math.hypot(other.x - unit.x, other.z - unit.z);
        if (d < bestD) {
          bestD = d;
          targetUnit = other;
          targetX = other.x;
          targetY = other.y;
          targetZ = other.z;
        }
      }
      if (!targetUnit) continue;
    } else {
      // Check if an ally is closer than the player
      const distPlayer = Math.hypot(state.playerX - unit.x, state.playerZ - unit.z);
      for (const ally of state.units) {
        if (!ally.alive || !ally.isAlly) continue;
        const distAlly = Math.hypot(ally.x - unit.x, ally.z - unit.z);
        if (distAlly < distPlayer * 0.72) {
          targetUnit = ally;
          targetX = ally.x;
          targetY = ally.y;
          targetZ = ally.z;
        }
      }
    }

    const dx = targetX - unit.x;
    const dz = targetZ - unit.z;
    const dist = Math.max(0.01, Math.hypot(dx, dz));
    const nx = dx / dist;
    const nz = dz / dist;
    unit.yaw = Math.atan2(nx, nz);

    const isRanged = unit.archetype === 'marksman' || unit.archetype === 'boss_warden' || unit.archetype === 'boss_mastermind' || unit.isAlly;
    const preferredDist = unit.archetype === 'brawler' || unit.archetype === 'juggernaut' ? 1.55 : 8.5;

    if (unit.state === 'windup') {
      unit.stateTimer -= dt;
      if (unit.stateTimer <= 0) {
        unit.state = 'attack';
        // Resolve attack!
        if (unit.isAlly && targetUnit) {
          targetUnit.hp = Math.max(0, targetUnit.hp - 16);
          targetUnit.flashTimer = 0.14;
          events.enemyShots.push({
            shooterId: unit.id,
            weapon: unit.weapon,
            from: [unit.x, unit.y + 1.38, unit.z],
            to: [targetUnit.x, targetUnit.y + 1.3, targetUnit.z],
            hitPlayer: false,
            parried: false,
          });
          if (targetUnit.hp <= 0) {
            targetUnit.alive = false;
            state.totalDefeated += 1;
          }
        } else if (targetUnit) {
          targetUnit.hp = Math.max(0, targetUnit.hp - 12);
          targetUnit.flashTimer = 0.12;
          if (targetUnit.hp <= 0) targetUnit.alive = false;
        } else if (!unit.isAlly) {
          const hitRange = isRanged ? 18 : 2.3;
          const wallBlocked = raycastMultiFloor(unit.x, unit.y + 1.35, unit.z, nx, 0, nz, dist, closedDoorIds) < dist - 0.35;
          if (dist <= hitRange && !wallBlocked) {
            if (state.parryWindowTimer > 0 && !isRanged) {
              // Timed parry success!
              events.parriedAttack = true;
              state.parriesLanded += 1;
              state.parryCounterReadyTimer = 1.6;
              state.hitstopTimer = 0.045;
              unit.state = 'staggered';
              unit.stateTimer = 1.4;
              unit.flashTimer = 0.25;
              unit.attackCooldown = 1.8;
              events.enemyShots.push({
                shooterId: unit.id,
                weapon: unit.weapon,
                from: [unit.x, unit.y + 1.35, unit.z],
                to: [state.playerX, state.playerY + 1.25, state.playerZ],
                hitPlayer: false,
                parried: true,
              });
              continue;
            }
            const rawDmg = unit.archetype.startsWith('boss_') ? (unit.bossPhase === 2 ? 18 : 13) : unit.archetype === 'juggernaut' ? 14 : 9;
            const dmg = state.isBlocking ? Math.max(2, Math.round(rawDmg * 0.25)) : rawDmg;
            if (state.playerArmor > 0) {
              const absorbed = Math.min(state.playerArmor, Math.ceil(dmg * 0.6));
              state.playerArmor -= absorbed;
              state.playerHp = Math.max(0, state.playerHp - (dmg - absorbed));
            } else {
              state.playerHp = Math.max(0, state.playerHp - dmg);
            }
            events.playerHitDamage += dmg;
            if (state.playerHp <= 0) state.playerDead = true;
            if (isRanged) {
              events.enemyShots.push({
                shooterId: unit.id,
                weapon: unit.weapon,
                from: [unit.x, unit.y + 1.35, unit.z],
                to: [state.playerX, state.playerY + 1.25, state.playerZ],
                hitPlayer: true,
                parried: false,
              });
            }
          }
        }
        unit.attackCooldown = unit.archetype.startsWith('boss_') ? (unit.bossPhase === 2 ? 0.75 : 1.15) : 1.45;
        unit.state = 'strafe';
        unit.stateTimer = 0.55;
      }
      continue;
    }

    // Move unit toward optimal combat spacing
    const moveSpeed = unit.archetype === 'brawler' ? 3.5 : unit.archetype === 'juggernaut' ? 2.4 : unit.archetype.startsWith('boss_') ? 3.2 : 2.9;
    if (dist > preferredDist + 0.5) {
      unit.x += nx * moveSpeed * dt;
      unit.z += nz * moveSpeed * dt;
      unit.state = 'chase';
    } else {
      // Tactical strafing around target
      unit.x += -nz * unit.strafeSign * moveSpeed * 0.55 * dt;
      unit.z += nx * unit.strafeSign * moveSpeed * 0.55 * dt;
      if (dist < preferredDist - 2.0 && isRanged) {
        unit.x -= nx * moveSpeed * 0.5 * dt;
        unit.z -= nz * moveSpeed * 0.5 * dt;
      }
      unit.state = 'strafe';
    }

    if (unit.attackCooldown <= 0 && dist <= (isRanged ? 16 : 2.2)) {
      if (unit.isAlly || availableTokens > 0) {
        if (!unit.isAlly) availableTokens -= 1;
        unit.state = 'windup';
        unit.stateTimer = unit.isAlly ? 0.25 : unit.windupDuration;
      }
    }
  }

  // Check if combat step completed via ally takedowns
  const step = getCurrentStep(state);
  if (step?.kind === 'combat') {
    const remainingHostiles = state.units.filter((u) => u.alive && !u.isAlly).length;
    if (remainingHostiles === 0) {
      const adv = advanceCampaignStep(state);
      events.stepCompleted = adv.stepCompleted;
      events.missionCompleted = adv.missionCompleted;
      events.campaignEnded = adv.campaignEnded;
    }
  }

  return events;
}

export function getCampaignWingName(x: number, y: number, z: number): { roomId: CampaignRoomId; name: string; subtitle: string; lightingPreset: LightingPreset } {
  const roomId = getCampaignRoomAt(x, y, z);
  const zone = CAMPAIGN_ROOM_BY_ID[roomId];
  return {
    roomId,
    name: zone.name,
    subtitle: zone.subtitle,
    lightingPreset: zone.lightingPreset,
  };
}
