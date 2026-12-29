import { CHARACTERS } from '../../shared/characters';
import {
  CIRCLE_MISSIONS,
  DOOR_SPECS,
  ELEVATOR_SHAFTS,
  FLOOR_BASE_Y,
  type FloorIndex,
  INDEPENDENT_MISSIONS,
  INTERACTABLES,
  RESISTANCE_MISSIONS,
  SPAWN_POINTS,
  getRoomAt,
  raycastEnvironment,
} from '../../shared/mansionLayout';
import type {
  AnimationState,
  ChatMessage,
  DoorState,
  Faction,
  GamePhase,
  MatchEventLogItem,
  MatchResult,
  MeetingState,
  MissionDefinition,
  PlayerMissionState,
  PrivateKnowledgeState,
  PublicPlayerState,
  RoomId,
  RoomPublicState,
  ShotVisualPayload,
  WeaponId,
} from '../../shared/types';
import { WEAPON_SPECS } from '../../shared/weapons';

export interface TourStopSpec {
  roomId: RoomId;
  title: string;
  guideNote: string;
}

export const SOLO_TOUR_STOPS: TourStopSpec[] = [
  { roomId: 'entrance', title: 'Grand Entrance', guideNote: 'Check the arrival ledger at the Concierge Desk.' },
  { roomId: 'grand_hall', title: 'Central Hall', guideNote: 'Double-height marble atrium with twin stairs to F2 Suites and elevators to B1.' },
  { roomId: 'garden', title: 'Winter Conservatory', guideNote: 'Glass-roofed indoor courtyard with Fountain & Range Targets.' },
  { roomId: 'private_lounge', title: 'Fireside Lounge', guideNote: 'West parlour with concealed wall passage behind the panel.' },
  { roomId: 'library', title: 'Library', guideNote: 'Reading stacks & Bookcase B-4 hidden cipher compartment.' },
  { roomId: 'chairmans_office', title: 'Private Study', guideNote: 'Executive desk & mechanical wall safe.' },
  { roomId: 'council_room', title: 'Ballroom & Council', guideNote: 'Ten-seat mahogany Council table and Ballroom Gavel.' },
  { roomId: 'basement_archive', title: 'Archive Vault (B1)', guideNote: 'Below F1 via north stairs or elevators — Master Archive Core.' },
  { roomId: 'financial_office', title: 'Security Room', guideNote: 'CCTV surveillance bank and Audit Vault Cabinet.' },
  { roomId: 'operations_room', title: 'Laboratory (B1)', guideNote: 'Underground research wing reached via elevators or descent stairs.' },
  { roomId: 'kitchen', title: 'Kitchen', guideNote: 'Culinary suite, service breaker fuse box, and secret pantry passage.' },
  { roomId: 'dining_hall', title: 'Dining Room', guideNote: 'Long banquet table, silver credenza, and Range Target.' },
];

export interface SoloMatchState {
  selfId: string;
  phase: GamePhase;
  players: PublicPlayerState[];
  doors: DoorState[];
  closedDoorIds: Set<string>;
  selfFaction: Faction;
  missions: PlayerMissionState[];
  ammo: Record<'pistol' | 'smg', { mag: number; reserve: number }>;
  visitedRooms: RoomId[];
  targetsHit: number;
  headshots: number;
  resistanceEliminationCharges: number;
  matchTimerSec: number;
  meeting: MeetingState | null;
  meetingVotes: Record<string, string>;
  result: MatchResult | null;
  messages: ChatMessage[];
  events: MatchEventLogItem[];
  rngSeed: number;
}

function getMissionPoolForFaction(faction: Faction): MissionDefinition[] {
  if (faction === 'resistance') {
    // Solo tour has zero NPCs, so exclude peer-recruitment mission
    return RESISTANCE_MISSIONS.filter((m) => m.type !== 'recruit');
  }
  if (faction === 'independent') {
    return INDEPENDENT_MISSIONS;
  }
  return CIRCLE_MISSIONS;
}

function toSoloMissionState(m: MissionDefinition): PlayerMissionState {
  const step0 = m.steps[0];
  return {
    ...m,
    roomId: step0?.roomId ?? m.roomId,
    interactableId: step0?.interactableId ?? m.interactableId,
    durationMs: step0?.durationMs ?? m.durationMs,
    status: 'available',
    currentStepIndex: 0,
    progress: 0,
  };
}

export function createSoloMatch(
  playerName: string,
  characterId: string,
  seed = 4242,
  faction: Faction = 'circle'
): SoloMatchState {
  const selfId = 'solo_local';
  const chosenChar = CHARACTERS.find((c) => c.id === characterId) ?? CHARACTERS[0];
  const sp0 = SPAWN_POINTS[0];
  const startRoom = getRoomAt(sp0.x, sp0.z);

  const pool = getMissionPoolForFaction(faction);
  const stage1Missions = pool.filter((m) => m.stage === 1).map(toSoloMissionState);

  const selfPlayer: PublicPlayerState = {
    id: selfId,
    name: playerName.trim() || chosenChar.name,
    characterId: chosenChar.id,
    isHost: true,
    ready: true,
    connected: true,
    status: 'active',
    currentRoom: startRoom,
    transform: { x: sp0.x, y: 0, z: sp0.z, yaw: sp0.yaw, anim: 'idle' },
    seatIndex: null,
    hp: 100,
    maxHp: 100,
    armor: 50,
    equippedWeapon: 'pistol',
    isCrouching: false,
    isAiming: false,
  };

  return {
    selfId,
    phase: 'playing',
    // Strictly zero NPCs: only the player inside the mansion
    players: [selfPlayer],
    doors: DOOR_SPECS.map((d) => ({ id: d.id, isOpen: true, locked: false })),
    closedDoorIds: new Set(),
    selfFaction: faction,
    missions: stage1Missions,
    ammo: {
      pistol: { mag: WEAPON_SPECS.pistol.magSize, reserve: WEAPON_SPECS.pistol.reserveMax },
      smg: { mag: WEAPON_SPECS.smg.magSize, reserve: WEAPON_SPECS.smg.reserveMax },
    },
    visitedRooms: [startRoom],
    targetsHit: 0,
    headshots: 0,
    resistanceEliminationCharges: 0,
    matchTimerSec: 600,
    meeting: null,
    meetingVotes: {},
    result: null,
    messages: [
      {
        id: 'sys_solo_tour',
        channel: 'public',
        senderId: 'system',
        senderName: 'Estate Concierge',
        text: 'Welcome to the Solo Mansion Tour. Zero NPCs inside — explore all 12 wings, test A1 weapons on range targets, and execute multi-stage Mafia contracts.',
        timestamp: Date.now(),
        system: true,
      },
    ],
    events: [
      {
        id: 'ev_tour_start',
        timestamp: Date.now(),
        type: 'match_start',
        text: 'Solo Mansion Tour started inside Blackwood Manor (zero NPCs).',
      },
    ],
    rngSeed: seed,
  };
}

export function switchSoloFaction(state: SoloMatchState, faction: Faction): void {
  state.selfFaction = faction;
  const pool = getMissionPoolForFaction(faction);
  state.missions = pool.filter((m) => m.stage === 1).map(toSoloMissionState);
  state.events.push({
    id: `ev_faction_${Date.now()}`,
    timestamp: Date.now(),
    type: 'mission',
    text: `Switched Solo Contract Deck to ${faction.toUpperCase()}.`,
  });
}

export function buildSoloRoomSnapshot(state: SoloMatchState): RoomPublicState {
  return {
    code: 'TOUR-01',
    name: 'Blackwood Manor (Solo Tour)',
    hostId: state.selfId,
    phase: state.phase,
    requiredPlayers: 1,
    players: state.players,
    doors: state.doors,
    archiveUnlocked: true,
    matchTimerRemainingSec: Math.max(0, Math.ceil(state.matchTimerSec)),
    meeting: state.meeting,
    activeCapture: null,
    result: state.result,
    publicEvents: state.events.slice(-16),
    settings: {
      matchDurationMin: 10,
      meetingDiscussionSec: 20,
      meetingVotingSec: 25,
    },
  };
}

export function buildSoloPrivateSnapshot(state: SoloMatchState): PrivateKnowledgeState {
  const totalSteps = state.missions.reduce((acc, m) => acc + Math.max(1, m.steps.length), 0);
  const doneSteps = state.missions.reduce(
    (acc, m) => acc + (m.status === 'completed' ? Math.max(1, m.steps.length) : m.currentStepIndex),
    0
  );
  return {
    faction: state.selfFaction,
    startingFaction: state.selfFaction,
    isDefector: false,
    knownPlayers: [],
    missions: state.missions,
    resistanceEliminationCharges: state.resistanceEliminationCharges,
    ammo: state.ammo,
    sentRecruitments: [],
    factionProgress: Math.round((doneSteps / Math.max(1, totalSteps)) * 100),
  };
}

export function updatePlayerInSoloMatch(
  state: SoloMatchState,
  x: number,
  y: number,
  z: number,
  yaw: number,
  anim: AnimationState,
  isCrouching = false,
  isAiming = false
): RoomId | null {
  const p = state.players.find((pl) => pl.id === state.selfId);
  if (!p) return null;
  p.transform = { x, y, z, yaw, anim };
  p.isCrouching = isCrouching;
  p.isAiming = isAiming;
  const roomId = getRoomAt(x, z, y);
  p.currentRoom = roomId;

  if (!state.visitedRooms.includes(roomId)) {
    state.visitedRooms.push(roomId);
    const stop = SOLO_TOUR_STOPS.find((s) => s.roomId === roomId);
    if (stop) {
      state.events.push({
        id: `ev_tour_${roomId}_${Date.now()}`,
        timestamp: Date.now(),
        type: 'mission',
        text: `Wing Discovered: ${stop.title} — ${stop.guideNote}`,
      });
      return roomId;
    }
  }
  return null;
}

export function rideSoloElevator(
  state: SoloMatchState,
  shaftId: 'elevator_west' | 'elevator_east',
  targetFloor: FloorIndex
): { x: number; y: number; z: number; roomId: RoomId } | null {
  const shaft = ELEVATOR_SHAFTS.find((s) => s.id === shaftId);
  const p = state.players.find((pl) => pl.id === state.selfId);
  if (!shaft || !p) return null;
  const y = FLOOR_BASE_Y[targetFloor];
  const x = shaft.panelX;
  const z = shaft.panelZ;
  p.transform = { ...p.transform, x, y, z, anim: 'idle' };
  const roomId = getRoomAt(x, z, y);
  p.currentRoom = roomId;
  if (!state.visitedRooms.includes(roomId)) {
    state.visitedRooms.push(roomId);
  }
  return { x, y, z, roomId };
}

export function equipSoloWeapon(state: SoloMatchState, weapon: WeaponId): void {
  const p = state.players[0];
  if (p) {
    p.equippedWeapon = weapon;
  }
}

export function reloadSoloWeapon(state: SoloMatchState): boolean {
  const p = state.players[0];
  if (!p) return false;
  const w = p.equippedWeapon;
  if (w !== 'pistol' && w !== 'smg') return false;
  const spec = WEAPON_SPECS[w];
  const slot = state.ammo[w];
  if (slot.mag >= spec.magSize) return false;
  // Replenish range reserve automatically if empty during Solo Mansion Tour
  if (slot.reserve <= 0) {
    slot.reserve = spec.reserveMax;
  }
  const needed = spec.magSize - slot.mag;
  const take = Math.min(needed, slot.reserve);
  slot.mag += take;
  slot.reserve -= take;
  return take > 0;
}

export function fireSoloShot(
  state: SoloMatchState,
  origin: [number, number, number],
  dir: [number, number, number],
  soloHit?: { targetId: string; label: string; headshot: boolean; point: [number, number, number] } | null
): { allowed: boolean; outOfAmmo?: boolean; shot?: ShotVisualPayload } {
  const p = state.players[0];
  if (!p) return { allowed: false };
  const weapon = p.equippedWeapon;
  const spec = WEAPON_SPECS[weapon];

  if (weapon === 'pistol' || weapon === 'smg') {
    const slot = state.ammo[weapon];
    if (slot.mag <= 0) {
      return { allowed: false, outOfAmmo: true };
    }
    slot.mag -= 1;
  }

  const len = Math.max(0.001, Math.hypot(dir[0], dir[1], dir[2]));
  const dx = dir[0] / len;
  const dy = dir[1] / len;
  const dz = dir[2] / len;

  const wallDist = raycastEnvironment(
    origin[0],
    origin[1],
    origin[2],
    dx,
    dy,
    dz,
    spec.range,
    state.closedDoorIds
  );

  let endPoint: [number, number, number] = [
    origin[0] + dx * wallDist,
    origin[1] + dy * wallDist,
    origin[2] + dz * wallDist,
  ];

  if (soloHit) {
    endPoint = soloHit.point;
    state.targetsHit += 1;
    if (soloHit.headshot) state.headshots += 1;
  }

  return {
    allowed: true,
    shot: {
      shooterId: state.selfId,
      weapon,
      from: origin,
      to: endPoint,
      hitTargetId: soloHit?.targetId ?? null,
      headshot: soloHit?.headshot ?? false,
      damage: soloHit ? Math.round(spec.damage * (soloHit.headshot ? spec.headshotMultiplier : 1)) : 0,
    },
  };
}

export function toggleSoloDoor(state: SoloMatchState, doorId: string): DoorState | null {
  const door = state.doors.find((d) => d.id === doorId);
  if (!door) return null;
  door.isOpen = !door.isOpen;
  if (door.isOpen) state.closedDoorIds.delete(door.id);
  else state.closedDoorIds.add(door.id);
  return door;
}

export function completeSoloObjective(
  state: SoloMatchState,
  interactableId: string
): { completedTitle?: string; stepCompleted?: string; matchEnded: boolean } {
  if (state.phase !== 'playing') return { matchEnded: false };
  const mission = state.missions.find((m) => {
    if (m.status !== 'available') return false;
    const step = m.steps[m.currentStepIndex];
    return (step ? step.interactableId : m.interactableId) === interactableId;
  });
  if (!mission) return { matchEnded: false };

  const activeStep = mission.steps[mission.currentStepIndex];
  const nextIdx = mission.currentStepIndex + 1;

  if (mission.steps.length > 0 && nextIdx < mission.steps.length) {
    mission.currentStepIndex = nextIdx;
    const upcoming = mission.steps[nextIdx];
    mission.roomId = upcoming.roomId;
    mission.interactableId = upcoming.interactableId;
    mission.durationMs = upcoming.durationMs;
    mission.progress = Math.round((nextIdx / mission.steps.length) * 100);
    state.events.push({
      id: `ev_${Date.now()}_${mission.id}_s${nextIdx}`,
      timestamp: Date.now(),
      type: 'mission',
      text: `${mission.title}: ${activeStep?.label ?? 'Step'} complete — Next: ${upcoming.label}.`,
    });
    return { stepCompleted: activeStep?.label ?? mission.title, matchEnded: false };
  }

  mission.status = 'completed';
  mission.progress = 100;
  mission.completedBy = state.players[0]?.name ?? 'You';

  state.events.push({
    id: `ev_${Date.now()}_${mission.id}`,
    timestamp: Date.now(),
    type: 'mission',
    text: `${mission.title} completed in ${getRoomLabel(mission.roomId)}.`,
  });

  // Unlock next stage contracts (stage 2 then stage 3) if all current stage contracts are done
  const allDone = state.missions.every((m) => m.status === 'completed');
  if (allDone) {
    const pool = getMissionPoolForFaction(state.selfFaction);
    const maxAssignedStage = Math.max(1, ...state.missions.map((m) => m.stage));
    const nextStageMissions = pool.filter((m) => m.stage === maxAssignedStage + 1);
    if (nextStageMissions.length > 0) {
      for (const nm of nextStageMissions) {
        if (!state.missions.some((m) => m.id === nm.id)) {
          state.missions.push(toSoloMissionState(nm));
        }
      }
      return { completedTitle: mission.title, matchEnded: false };
    }

    finishSoloMatch(
      state,
      state.selfFaction === 'resistance' ? 'resistance' : 'circle',
      `All ${state.selfFaction.toUpperCase()} contracts and estate tour objectives were completed.`
    );
    return { completedTitle: mission.title, matchEnded: true };
  }

  return { completedTitle: mission.title, matchEnded: false };
}

function getRoomLabel(roomId: RoomId): string {
  const found = INTERACTABLES.find((i) => i.roomId === roomId);
  if (!found) return roomId.replace(/_/g, ' ');
  return roomId.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

export function stepSoloMatch(state: SoloMatchState, dt: number): { phaseChanged: boolean } {
  if (state.phase !== 'playing') return { phaseChanged: false };

  state.matchTimerSec = Math.max(0, state.matchTimerSec - dt);
  if (state.matchTimerSec <= 0) {
    finishSoloMatch(state, 'circle', 'Solo Mansion Tour session concluded.');
    return { phaseChanged: true };
  }
  return { phaseChanged: false };
}

export function callSoloMeeting(state: SoloMatchState, reason: string): void {
  if (state.phase !== 'playing') return;
  const selfPlayer = state.players.find((p) => p.id === state.selfId);
  const eligible = state.players.filter((p) => p.status === 'active').map((p) => p.id);
  const now = Date.now();
  state.phase = 'meeting';
  state.meetingVotes = {};
  state.meeting = {
    id: `meet_${now}`,
    initiatorId: state.selfId,
    initiatorName: selfPlayer?.name ?? 'Guest',
    reason: reason.trim() || 'Council Voting Chamber inspection.',
    startedAt: now,
    discussionEndsAt: now + 5000,
    votingEndsAt: now + 45000,
    stage: 'voting',
    eligibleVoterIds: eligible,
    votedPlayerIds: [],
    accusations: [],
  };
  state.events.push({
    id: `ev_meet_${now}`,
    timestamp: now,
    type: 'meeting',
    text: `${selfPlayer?.name ?? 'Guest'} convened the Council Chamber inside the Ballroom.`,
  });
}

export function castSoloVote(
  state: SoloMatchState,
  targetPlayerId: string | 'skip'
): { matchEnded: boolean } {
  if (state.phase !== 'meeting' || !state.meeting) return { matchEnded: false };

  const targetP = targetPlayerId === 'skip' ? null : state.players.find((pl) => pl.id === targetPlayerId);
  const tallies = [
    {
      targetId: targetPlayerId === 'skip' ? null : targetPlayerId,
      targetName: targetP ? targetP.name : 'Skip Vote',
      count: 1,
    },
  ];

  state.meeting.stage = 'result';
  state.meeting.votedPlayerIds = [...state.meeting.eligibleVoterIds];
  state.meeting.result = {
    eliminatedPlayerId: null,
    eliminatedPlayerName: null,
    isTie: false,
    tallies,
  };

  return { matchEnded: false };
}

export function resumeFromSoloMeeting(state: SoloMatchState): void {
  if (state.phase === 'meeting') {
    state.meeting = null;
    state.phase = 'playing';
  }
}

function finishSoloMatch(
  state: SoloMatchState,
  winningFaction: 'circle' | 'resistance',
  winReason: string
): void {
  state.phase = 'ended';
  state.meeting = null;
  const p = state.players[0];
  const missionsDone = state.missions.filter((m) => m.status === 'completed').length;
  const players = p
    ? [
        {
          id: p.id,
          name: p.name,
          characterId: p.characterId,
          startingFaction: state.selfFaction,
          finalFaction: state.selfFaction,
          isDefector: false,
          status: p.status,
          won: true,
          personalOutcome: `Tour & Contracts Complete (${state.visitedRooms.length}/12 Wings · ${state.targetsHit} Targets)`,
          missionsCompleted: missionsDone,
        },
      ]
    : [];

  state.result = {
    winningFaction,
    winReason,
    independentWinners: state.selfFaction === 'independent' && p ? [p.name] : [],
    players,
    timeline: state.events,
    endedAt: Date.now(),
  };
}
