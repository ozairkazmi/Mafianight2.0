import crypto from 'node:crypto';
import { CHARACTERS, CHARACTER_BY_ID } from '../shared/characters.ts';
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
  getFloorFromY,
  getRoomAt,
  raycastEnvironment,
  resolveCircleAABBCollision,
} from '../shared/mansionLayout.ts';
import { WEAPON_ORDER, WEAPON_SPECS } from '../shared/weapons.ts';
import type {
  AnimationState,
  CaptureEventPublicView,
  ChatChannel,
  ChatMessage,
  DoorState,
  Faction,
  FullClientSnapshot,
  GamePhase,
  IntelReason,
  MatchEventLogItem,
  MatchResult,
  MeetingState,
  MissionDefinition,
  MissionStatus,
  NegotiationTopic,
  PlayerMissionState,
  PlayerStatus,
  PlayerTransform,
  PrivateKnowledgeState,
  PublicPlayerState,
  RecruitmentOffer,
  RevealedPlayerResult,
  RoomPublicState,
  ShotVisualPayload,
  WeaponId,
} from '../shared/types.ts';

export const REQUIRED_PLAYERS = 10;
export const CIRCLE_COUNT = 6;
export const RESISTANCE_COUNT = 2;
export const INDEPENDENT_COUNT = 2;

export interface InternalPlayer {
  id: string;
  token: string;
  name: string;
  characterId: string;
  isHost: boolean;
  ready: boolean;
  connected: boolean;
  status: PlayerStatus;
  transform: PlayerTransform;
  seatIndex: number | null;
  // Public combat fields
  hp: number;
  maxHp: number;
  armor: number;
  equippedWeapon: WeaponId;
  isCrouching: boolean;
  isAiming: boolean;
  // SECRET server-only state (NEVER included in PublicPlayerState)
  ammo: Record<'pistol' | 'smg', { mag: number; reserve: number }>;
  lastShotAt: number;
  reloadingUntil: number;
  startingFaction: Faction | null;
  faction: Faction | null;
  isDefector: boolean;
  defectionCondition?: 'accepted' | 'conditional' | 'rejected';
  assignedMissionIds: string[];
  missionsCompletedCount: number;
  knownPlayers: Map<
    string,
    {
      faction: Faction;
      reason: IntelReason;
    }
  >;
  captureCooldownUntil: number;
  lastMoveAt: number;
  lastChatAt: number;
  skippedIntro: boolean;
}

export interface InternalMissionRuntime {
  def: MissionDefinition;
  status: MissionStatus;
  currentStepIndex: number;
  progress: number;
  completedById?: string;
  completedByName?: string;
}

export interface InternalCaptureEvent {
  id: string;
  capturedPlayerId: string;
  capturedPlayerName: string;
  stage: 'awaiting_captive' | 'awaiting_circle' | 'resolved';
  offeredDefection: boolean;
  revealedPartnerId?: string;
  revealedPartnerName?: string;
  circleVotes: Record<string, 'accept' | 'conditional' | 'reject'>;
  expiresAt: number;
}

export interface InternalMeeting {
  id: string;
  initiatorId: string;
  initiatorName: string;
  reason: string;
  startedAt: number;
  discussionEndsAt: number;
  votingEndsAt: number;
  stage: 'discussion' | 'voting' | 'result';
  eligibleVoterIds: string[];
  votes: Record<string, string>; // voterId -> targetId | 'skip'
  accusations: Array<{
    fromId: string;
    fromName: string;
    targetId: string;
    targetName: string;
    note: string;
  }>;
  result?: MeetingState['result'];
  resultShownUntil?: number;
}

export interface InternalRoom {
  code: string;
  name: string;
  hostId: string;
  phase: GamePhase;
  createdAt: number;
  matchStartedAt: number | null;
  matchEndsAt: number | null;
  players: Map<string, InternalPlayer>;
  doors: Map<string, DoorState>;
  archiveUnlocked: boolean;
  circleMissions: Map<string, InternalMissionRuntime>;
  resistanceMissions: Map<string, InternalMissionRuntime>;
  independentMissions: Map<string, Map<string, InternalMissionRuntime>>;
  resistanceEliminationCharges: number;
  recruitmentOffers: Map<string, RecruitmentOffer>;
  activeCapture: InternalCaptureEvent | null;
  meeting: InternalMeeting | null;
  meetingCooldownUntil: number;
  messages: ChatMessage[];
  publicEvents: MatchEventLogItem[];
  secretTimeline: MatchEventLogItem[];
  result: MatchResult | null;
  settings: {
    matchDurationMin: number;
    meetingDiscussionSec: number;
    meetingVotingSec: number;
  };
  roleRevealEndsAt: number | null;
  introEndsAt: number | null;
}

export type GameResult<T = void> =
  | { ok: true; value: T }
  | { ok: false; code: string; message: string };

function randomId(prefix = ''): string {
  return `${prefix}${crypto.randomBytes(6).toString('hex')}`;
}

export function generateSessionToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

export function safeTokenEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[crypto.randomInt(0, chars.length)];
  }
  return out;
}

export function sanitizeText(raw: string, maxLen: number): string {
  return raw.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, maxLen);
}

export function secureShuffle<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function createInitialDoors(): Map<string, DoorState> {
  const map = new Map<string, DoorState>();
  for (const d of DOOR_SPECS) {
    map.set(d.id, {
      id: d.id,
      isOpen: true,
      locked: false,
    });
  }
  return map;
}

export function getClosedDoorIds(room: InternalRoom): Set<string> {
  const set = new Set<string>();
  for (const d of room.doors.values()) {
    if (!d.isOpen || d.locked) set.add(d.id);
  }
  return set;
}

export class GameEngine {
  rooms = new Map<string, InternalRoom>();

  createRoom(rawName: string): InternalRoom {
    let code = generateRoomCode();
    while (this.rooms.has(code)) {
      code = generateRoomCode();
    }
    const name = sanitizeText(rawName || "Blackwood Gathering", 40) || "Blackwood Gathering";
    const room: InternalRoom = {
      code,
      name,
      hostId: '',
      phase: 'lobby',
      createdAt: Date.now(),
      matchStartedAt: null,
      matchEndsAt: null,
      players: new Map(),
      doors: createInitialDoors(),
      archiveUnlocked: true,
      circleMissions: new Map(),
      resistanceMissions: new Map(),
      independentMissions: new Map(),
      resistanceEliminationCharges: 1,
      recruitmentOffers: new Map(),
      activeCapture: null,
      meeting: null,
      meetingCooldownUntil: 0,
      messages: [],
      publicEvents: [],
      secretTimeline: [],
      result: null,
      settings: {
        matchDurationMin: 18,
        meetingDiscussionSec: 60,
        meetingVotingSec: 40,
      },
      roleRevealEndsAt: null,
      introEndsAt: null,
    };
    this.rooms.set(code, room);
    return room;
  }

  getRoom(code: string): InternalRoom | undefined {
    return this.rooms.get(code.toUpperCase().trim());
  }

  listLobbyRooms(): Array<{ code: string; name: string; playerCount: number; maxPlayers: number; phase: GamePhase }> {
    const out: Array<{ code: string; name: string; playerCount: number; maxPlayers: number; phase: GamePhase }> = [];
    for (const r of this.rooms.values()) {
      out.push({
        code: r.code,
        name: r.name,
        playerCount: r.players.size,
        maxPlayers: REQUIRED_PLAYERS,
        phase: r.phase,
      });
    }
    return out.slice(0, 30);
  }

  joinRoom(
    roomCode: string,
    rawName: string,
    preferredCharacterId?: string
  ): GameResult<{ room: InternalRoom; player: InternalPlayer }> {
    const room = this.getRoom(roomCode);
    if (!room) return { ok: false, code: 'ROOM_NOT_FOUND', message: 'Room code not found.' };
    if (room.phase !== 'lobby') {
      return { ok: false, code: 'MATCH_IN_PROGRESS', message: 'This gathering is already underway.' };
    }
    const cleanName = sanitizeText(rawName, 24);
    if (cleanName.length < 2) {
      return { ok: false, code: 'INVALID_NAME', message: 'Display name must be at least 2 characters.' };
    }

    const takenChars = new Set([...room.players.values()].map((p) => p.characterId));
    const charId =
      preferredCharacterId && CHARACTER_BY_ID[preferredCharacterId]
        ? preferredCharacterId
        : CHARACTERS.find((c) => !takenChars.has(c.id))?.id ??
          CHARACTERS[room.players.size % CHARACTERS.length].id;

    const spawn = SPAWN_POINTS[room.players.size % SPAWN_POINTS.length];
    const isHost = room.players.size === 0 || !room.hostId;
    const player: InternalPlayer = {
      id: randomId('p_'),
      token: generateSessionToken(),
      name: cleanName,
      characterId: charId,
      isHost,
      ready: false,
      connected: true,
      status: 'active',
      transform: { x: spawn.x, y: 0, z: spawn.z, yaw: spawn.yaw, anim: 'idle' },
      seatIndex: null,
      hp: 100,
      maxHp: 100,
      armor: 50,
      equippedWeapon: 'unarmed',
      isCrouching: false,
      isAiming: false,
      ammo: {
        pistol: { mag: WEAPON_SPECS.pistol.magSize, reserve: 36 },
        smg: { mag: WEAPON_SPECS.smg.magSize, reserve: 90 },
      },
      lastShotAt: 0,
      reloadingUntil: 0,
      startingFaction: null,
      faction: null,
      isDefector: false,
      assignedMissionIds: [],
      missionsCompletedCount: 0,
      knownPlayers: new Map(),
      captureCooldownUntil: 0,
      lastMoveAt: 0,
      lastChatAt: 0,
      skippedIntro: false,
    };

    room.players.set(player.id, player);
    if (isHost) room.hostId = player.id;

    this.addPublicEvent(room, 'match_start', `${player.name} arrived at the estate.`);
    return { ok: true, value: { room, player } };
  }

  reconnect(roomCode: string, token: string): GameResult<{ room: InternalRoom; player: InternalPlayer }> {
    const room = this.getRoom(roomCode);
    if (!room) return { ok: false, code: 'ROOM_NOT_FOUND', message: 'Room no longer exists.' };
    for (const p of room.players.values()) {
      if (safeTokenEquals(p.token, token)) {
        p.connected = true;
        if (p.status === 'disconnected') p.status = 'active';
        return { ok: true, value: { room, player: p } };
      }
    }
    return { ok: false, code: 'INVALID_SESSION', message: 'Session token expired or invalid.' };
  }

  leaveRoom(room: InternalRoom, playerId: string): void {
    const player = room.players.get(playerId);
    if (!player) return;
    if (room.phase === 'lobby') {
      room.players.delete(playerId);
      if (room.hostId === playerId) {
        const nextHost = room.players.values().next().value;
        if (nextHost) {
          nextHost.isHost = true;
          room.hostId = nextHost.id;
        } else {
          room.hostId = '';
        }
      }
      if (room.players.size === 0) {
        this.rooms.delete(room.code);
      }
    } else {
      // Preserve match state & never reveal identity on disconnect
      player.connected = false;
      if (player.status === 'active') {
        player.status = 'disconnected';
      }
    }
  }

  markDisconnected(room: InternalRoom, playerId: string): void {
    const player = room.players.get(playerId);
    if (!player) return;
    player.connected = false;
    if (room.phase !== 'lobby' && player.status === 'active') {
      player.status = 'disconnected';
    }
  }

  selectCharacter(room: InternalRoom, playerId: string, characterId: string): GameResult {
    if (room.phase !== 'lobby') return { ok: false, code: 'WRONG_PHASE', message: 'Cannot change character during a match.' };
    if (!CHARACTER_BY_ID[characterId]) return { ok: false, code: 'INVALID_CHARACTER', message: 'Unknown character.' };
    const player = room.players.get(playerId);
    if (!player) return { ok: false, code: 'NOT_FOUND', message: 'Player not found.' };
    player.characterId = characterId;
    return { ok: true, value: undefined };
  }

  setReady(room: InternalRoom, playerId: string, ready: boolean): GameResult {
    if (room.phase !== 'lobby') return { ok: false, code: 'WRONG_PHASE', message: 'Match already started.' };
    const player = room.players.get(playerId);
    if (!player) return { ok: false, code: 'NOT_FOUND', message: 'Player not found.' };
    player.ready = Boolean(ready);
    return { ok: true, value: undefined };
  }

  /**
   * Starts a match with any number of players (no 10-player limit).
   * Uses the exact 6 Circle / 2 Resistance / 2 Independents balance when 10 players are present.
   */
  startMatch(room: InternalRoom, callerId: string): GameResult {
    if (room.phase !== 'lobby') return { ok: false, code: 'ALREADY_STARTED', message: 'Match already in progress.' };
    if (room.hostId !== callerId) return { ok: false, code: 'NOT_HOST', message: 'Only the host can start the gathering.' };
    if (room.players.size < 1) {
      return { ok: false, code: 'NO_PLAYERS', message: 'At least 1 player is required to enter the estate.' };
    }
    const allPlayers = [...room.players.values()];
    const notReady = allPlayers.filter((p) => !p.ready && !p.isHost);
    if (notReady.length > 0) {
      return { ok: false, code: 'NOT_ALL_READY', message: 'All guests must mark themselves ready first.' };
    }

    // 1. Randomly shuffle players and assign faction counts
    const shuffled = secureShuffle(allPlayers);
    const total = shuffled.length;
    let circleCount = CIRCLE_COUNT;
    let resistanceCount = RESISTANCE_COUNT;
    if (total !== REQUIRED_PLAYERS) {
      if (total === 1) {
        circleCount = 1;
        resistanceCount = 0;
      } else if (total === 2) {
        circleCount = 1;
        resistanceCount = 1;
      } else {
        resistanceCount = Math.max(1, Math.round(total * 0.2));
        const indCount = Math.max(1, Math.round(total * 0.2));
        circleCount = Math.max(1, total - resistanceCount - indCount);
      }
    }
    const circlePlayers = shuffled.slice(0, circleCount);
    const resistancePlayers = shuffled.slice(circleCount, circleCount + resistanceCount);
    const independentPlayers = shuffled.slice(circleCount + resistanceCount);

    // 2. Reset doors (all unlocked for unrestricted exploration), missions, events, chats
    room.doors = createInitialDoors();
    room.archiveUnlocked = true;
    room.circleMissions = new Map(
      CIRCLE_MISSIONS.map((def) => [
        def.id,
        { def, status: def.stage === 1 ? 'available' : 'locked', currentStepIndex: 0, progress: 0 },
      ])
    );
    room.resistanceMissions = new Map(
      RESISTANCE_MISSIONS.map((def) => [
        def.id,
        { def, status: def.stage === 1 ? 'available' : 'locked', currentStepIndex: 0, progress: 0 },
      ])
    );
    room.independentMissions = new Map();
    room.resistanceEliminationCharges = 1;
    room.recruitmentOffers = new Map();
    room.activeCapture = null;
    room.meeting = null;
    room.messages = [];
    room.publicEvents = [];
    room.secretTimeline = [];
    room.result = null;

    // 3. Apply initial roles & strictly enforced knowledge matrix:
    //    - Circle: NO known players (strictly hidden)
    //    - Independent: NO known players (strictly hidden)
    //    - Resistance: KNOWS EVERYONE'S IDENTITY (Circle, Resistance, Independent)
    const stageOneCircle = CIRCLE_MISSIONS.filter((m) => m.stage === 1);
    const stageTwoCircle = CIRCLE_MISSIONS.filter((m) => m.stage > 1).map((m) => m.id);

    circlePlayers.forEach((p, idx) => {
      p.startingFaction = 'circle';
      p.faction = 'circle';
      p.isDefector = false;
      p.defectionCondition = undefined;
      p.status = 'active';
      p.missionsCompletedCount = 0;
      p.knownPlayers = new Map(); // Circle does NOT know Resistance or Independent identities
      const primary = stageOneCircle[idx % stageOneCircle.length];
      const secondary = stageOneCircle[(idx + 2) % stageOneCircle.length];
      const sharedSet = new Set([primary.id, secondary.id, ...stageTwoCircle]);
      p.assignedMissionIds = [...sharedSet];
    });

    resistancePlayers.forEach((p) => {
      p.startingFaction = 'resistance';
      p.faction = 'resistance';
      p.isDefector = false;
      p.defectionCondition = undefined;
      p.status = 'active';
      p.missionsCompletedCount = 0;
      p.knownPlayers = new Map();
      p.assignedMissionIds = RESISTANCE_MISSIONS.map((m) => m.id);
    });

    independentPlayers.forEach((p, idx) => {
      p.startingFaction = 'independent';
      p.faction = 'independent';
      p.isDefector = false;
      p.defectionCondition = undefined;
      p.status = 'active';
      p.missionsCompletedCount = 0;
      // Independents know ONLY themselves — never anyone else's loyalty
      p.knownPlayers = new Map();
      const stageOneInd = INDEPENDENT_MISSIONS.filter((m) => m.stage === 1);
      const stageTwoInd = INDEPENDENT_MISSIONS.filter((m) => m.stage > 1);
      const picked = [
        stageOneInd[idx % stageOneInd.length],
        stageOneInd[(idx + 1) % stageOneInd.length],
        ...stageTwoInd,
      ];
      const indMap = new Map<string, InternalMissionRuntime>();
      for (const def of picked) {
        indMap.set(def.id, {
          def,
          status: def.stage === 1 ? 'available' : 'locked',
          currentStepIndex: 0,
          progress: 0,
        });
      }
      room.independentMissions.set(p.id, indMap);
      p.assignedMissionIds = picked.map((m) => m.id);
    });

    // Populate Resistance dossier: Resistance knows EVERY other player's faction
    for (const resPlayer of resistancePlayers) {
      for (const other of allPlayers) {
        if (other.id === resPlayer.id || !other.faction) continue;
        const reason: IntelReason =
          other.faction === 'resistance'
            ? 'resistance_partner'
            : other.faction === 'independent'
              ? 'starting_independent'
              : 'circle_dossier';
        resPlayer.knownPlayers.set(other.id, { faction: other.faction, reason });
      }
    }

    // Reset spawn transforms, HP/armor & A1 weapon loadout cleanly inside Grand Entrance
    allPlayers.forEach((p, idx) => {
      const sp = SPAWN_POINTS[idx % SPAWN_POINTS.length];
      p.transform = { x: sp.x, y: 0, z: sp.z, yaw: sp.yaw, anim: 'idle' };
      p.seatIndex = null;
      p.hp = 100;
      p.maxHp = 100;
      p.armor = 50;
      p.equippedWeapon = 'unarmed';
      p.isCrouching = false;
      p.isAiming = false;
      p.ammo = {
        pistol: { mag: WEAPON_SPECS.pistol.magSize, reserve: 36 },
        smg: { mag: WEAPON_SPECS.smg.magSize, reserve: 90 },
      };
      p.lastShotAt = 0;
      p.reloadingUntil = 0;
      p.captureCooldownUntil = 0;
      p.skippedIntro = false;
    });

    const now = Date.now();
    room.phase = 'cinematic_intro';
    room.matchStartedAt = now;
    room.matchEndsAt = now + room.settings.matchDurationMin * 60_000;
    room.introEndsAt = now + 26_000;
    room.roleRevealEndsAt = null;
    room.meetingCooldownUntil = now + 25_000;

    this.addPublicEvent(room, 'match_start', 'Ten guests entered the Blackwood mansion. The doors are sealed.');
    this.addSecretEvent(room, 'match_start', 'Match initialized with 6 Circle, 2 Resistance, and 2 Independents.');
    return { ok: true, value: undefined };
  }

  skipIntro(room: InternalRoom, playerId: string): void {
    const p = room.players.get(playerId);
    if (!p) return;
    p.skippedIntro = true;
    if (room.phase === 'cinematic_intro') {
      const activePlayers = [...room.players.values()].filter((pl) => pl.connected);
      if (activePlayers.length > 0 && activePlayers.every((pl) => pl.skippedIntro)) {
        room.phase = 'role_reveal';
        room.roleRevealEndsAt = Date.now() + 9_000;
      }
    } else if (room.phase === 'role_reveal') {
      room.phase = 'playing';
      room.roleRevealEndsAt = null;
    }
  }

  returnToLobby(room: InternalRoom, callerId: string): GameResult {
    if (room.hostId !== callerId) {
      return { ok: false, code: 'NOT_HOST', message: 'Only the host can return the room to lobby.' };
    }
    room.phase = 'lobby';
    room.result = null;
    room.meeting = null;
    room.activeCapture = null;
    room.matchStartedAt = null;
    room.matchEndsAt = null;
    for (const p of room.players.values()) {
      p.status = p.connected ? 'active' : 'disconnected';
      p.ready = false;
      p.startingFaction = null;
      p.faction = null;
      p.isDefector = false;
      p.defectionCondition = undefined;
      p.assignedMissionIds = [];
      p.knownPlayers = new Map();
      p.missionsCompletedCount = 0;
      p.seatIndex = null;
    }
    return { ok: true, value: undefined };
  }

  updateMove(
    room: InternalRoom,
    playerId: string,
    x: number,
    y: number,
    z: number,
    yaw: number,
    anim: AnimationState,
    isCrouching?: boolean,
    isAiming?: boolean
  ): { x: number; y: number; z: number; yaw: number; anim: AnimationState; currentRoom: ReturnType<typeof getRoomAt>; isCrouching: boolean; isAiming: boolean } | null {
    const p = room.players.get(playerId);
    if (!p || p.status !== 'active') return null;
    if (room.phase !== 'playing' && room.phase !== 'role_reveal' && room.phase !== 'cinematic_intro') {
      return null;
    }
    if (!Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(yaw)) return null;

    const now = Date.now();
    const dt = Math.max(0.02, Math.min(0.5, (now - (p.lastMoveAt || now - 50)) / 1000));
    const maxDist = 11.5 * dt + 0.8;
    const dx = x - p.transform.x;
    const dz = z - p.transform.z;
    const dist = Math.hypot(dx, dz);
    let nx = x;
    let nz = z;
    if (dist > maxDist && p.lastMoveAt > 0) {
      const scale = maxDist / dist;
      nx = p.transform.x + dx * scale;
      nz = p.transform.z + dz * scale;
    }

    const safeTargetY = Number.isFinite(y)
      ? Math.max(FLOOR_BASE_Y[-1] - 0.5, Math.min(FLOOR_BASE_Y[1] + 1.0, y))
      : p.transform.y;
    const maxVert = 10.5 * dt + 1.6;
    const dyVert = safeTargetY - p.transform.y;
    const ny =
      p.lastMoveAt > 0 && Math.abs(dyVert) > maxVert
        ? p.transform.y + Math.sign(dyVert) * maxVert
        : safeTargetY;

    const resolved = resolveCircleAABBCollision(nx, nz, 0.42, getClosedDoorIds(room), ny);
    const allowedAnims: AnimationState[] = [
      'idle',
      'walking',
      'running',
      'crouching',
      'aiming',
      'firing',
      'reloading',
      'melee',
      'dodging',
      'turning',
      'interacting',
      'sitting',
      'talking',
      'reacting',
    ];
    const safeAnim: AnimationState = allowedAnims.includes(anim) ? anim : 'idle';

    p.transform = {
      x: Number(resolved.x.toFixed(3)),
      y: Number(ny.toFixed(3)),
      z: Number(resolved.z.toFixed(3)),
      yaw: Number(yaw.toFixed(3)),
      anim: safeAnim,
    };
    if (typeof isCrouching === 'boolean') p.isCrouching = isCrouching;
    if (typeof isAiming === 'boolean') p.isAiming = isAiming;
    p.lastMoveAt = now;
    return {
      ...p.transform,
      currentRoom: getRoomAt(p.transform.x, p.transform.z, p.transform.y),
      isCrouching: p.isCrouching,
      isAiming: p.isAiming,
    };
  }

  equipWeapon(room: InternalRoom, playerId: string, weapon: WeaponId): GameResult<WeaponId> {
    if (room.phase !== 'playing') {
      return { ok: false, code: 'WRONG_PHASE', message: 'Cannot switch weapons right now.' };
    }
    const p = room.players.get(playerId);
    if (!p || p.status !== 'active') {
      return { ok: false, code: 'INVALID_PLAYER', message: 'You cannot switch weapons right now.' };
    }
    if (!WEAPON_ORDER.includes(weapon)) {
      return { ok: false, code: 'INVALID_WEAPON', message: 'Unknown weapon.' };
    }
    p.equippedWeapon = weapon;
    p.reloadingUntil = 0;
    return { ok: true, value: weapon };
  }

  reloadWeapon(room: InternalRoom, playerId: string): GameResult<{ weapon: 'pistol' | 'smg'; mag: number; reserve: number }> {
    if (room.phase !== 'playing') {
      return { ok: false, code: 'WRONG_PHASE', message: 'Cannot reload outside active play.' };
    }
    const p = room.players.get(playerId);
    if (!p || p.status !== 'active') {
      return { ok: false, code: 'INVALID_PLAYER', message: 'Invalid player.' };
    }
    if (p.equippedWeapon !== 'pistol' && p.equippedWeapon !== 'smg') {
      return { ok: false, code: 'NO_MAGAZINE', message: 'Equipped item does not use ammunition.' };
    }
    const spec = WEAPON_SPECS[p.equippedWeapon];
    const pool = p.ammo[p.equippedWeapon];
    if (pool.mag >= spec.magSize || pool.reserve <= 0) {
      return { ok: false, code: 'CANNOT_RELOAD', message: pool.reserve <= 0 ? 'Out of reserve ammunition.' : 'Magazine already full.' };
    }
    const needed = spec.magSize - pool.mag;
    const loaded = Math.min(needed, pool.reserve);
    pool.mag += loaded;
    pool.reserve -= loaded;
    p.reloadingUntil = Date.now() + spec.reloadMs;
    return { ok: true, value: { weapon: p.equippedWeapon, mag: pool.mag, reserve: pool.reserve } };
  }

  fireWeapon(
    room: InternalRoom,
    playerId: string,
    origin: [number, number, number],
    dir: [number, number, number]
  ): GameResult<{
    shot: ShotVisualPayload;
    eliminated?: { playerId: string; playerName: string; reason: string };
  }> {
    if (room.phase !== 'playing') {
      return { ok: false, code: 'WRONG_PHASE', message: 'Combat is locked during meetings.' };
    }
    const shooter = room.players.get(playerId);
    if (!shooter || shooter.status !== 'active') {
      return { ok: false, code: 'INVALID_PLAYER', message: 'You cannot attack right now.' };
    }

    const now = Date.now();
    const weapon = shooter.equippedWeapon;
    const spec = WEAPON_SPECS[weapon];
    if (now < shooter.reloadingUntil) {
      return { ok: false, code: 'RELOADING', message: 'Reloading...' };
    }
    if (now - shooter.lastShotAt < Math.max(60, spec.fireRateMs - 25)) {
      return { ok: false, code: 'COOLDOWN', message: 'Fire rate limit.' };
    }

    if (weapon === 'pistol' || weapon === 'smg') {
      if (shooter.ammo[weapon].mag <= 0) {
        return { ok: false, code: 'EMPTY_MAG', message: 'Magazine empty — press R to reload.' };
      }
      shooter.ammo[weapon].mag -= 1;
    }
    shooter.lastShotAt = now;

    // Validate & clamp ray origin near shooter torso (relative to shooter elevation)
    const ox = Number.isFinite(origin[0]) ? origin[0] : shooter.transform.x;
    const oy = Number.isFinite(origin[1]) ? origin[1] : shooter.transform.y + 1.42;
    const oz = Number.isFinite(origin[2]) ? origin[2] : shooter.transform.z;
    const safeOriginDist = Math.hypot(ox - shooter.transform.x, oz - shooter.transform.z);
    const sx = safeOriginDist > 1.6 ? shooter.transform.x : ox;
    const sy = Math.max(shooter.transform.y + 0.35, Math.min(shooter.transform.y + 2.2, oy));
    const sz = safeOriginDist > 1.6 ? shooter.transform.z : oz;

    let dx = Number.isFinite(dir[0]) ? dir[0] : Math.sin(shooter.transform.yaw);
    let dy = Number.isFinite(dir[1]) ? dir[1] : 0;
    let dz = Number.isFinite(dir[2]) ? dir[2] : Math.cos(shooter.transform.yaw);
    const len = Math.hypot(dx, dy, dz) || 1;
    dx /= len;
    dy /= len;
    dz /= len;

    // Wall & closed-door occlusion raycast
    const wallDist = raycastEnvironment(sx, sy, sz, dx, dy, dz, spec.range, getClosedDoorIds(room));

    let bestHitDist = wallDist;
    let hitTarget: InternalPlayer | null = null;
    let isHeadshot = false;

    for (const target of room.players.values()) {
      if (target.id === shooter.id || target.status !== 'active') continue;
      // Floor slab occlusion prevents cross-floor hits between B1/F1/F2
      if (Math.abs(shooter.transform.y - target.transform.y) > 3.2) continue;

      const hitRadius = 0.42;
      const topY = target.isCrouching ? 1.28 : 1.82;
      const headThreshold = target.isCrouching ? 1.0 : 1.48;

      // Closest approach in XZ plane along ray
      const tx = target.transform.x - sx;
      const tz = target.transform.z - sz;
      const horizLenSq = dx * dx + dz * dz;
      const tProj = horizLenSq > 1e-6 ? (tx * dx + tz * dz) / horizLenSq : 0;
      if (tProj < 0 || tProj > bestHitDist) continue;

      const cx = sx + dx * tProj - target.transform.x;
      const cz = sz + dz * tProj - target.transform.z;
      const radialSq = cx * cx + cz * cz;
      if (radialSq > hitRadius * hitRadius) continue;

      const hitY = sy + dy * tProj;
      const relY = hitY - target.transform.y;
      if (relY < 0.05 || relY > topY) continue;

      bestHitDist = tProj;
      hitTarget = target;
      isHeadshot = relY >= headThreshold;
    }

    const endX = sx + dx * bestHitDist;
    const endY = sy + dy * bestHitDist;
    const endZ = sz + dz * bestHitDist;

    let damageDealt = 0;
    let eliminated: { playerId: string; playerName: string; reason: string } | undefined;

    if (hitTarget) {
      damageDealt = Math.round(spec.damage * (isHeadshot ? spec.headshotMultiplier : 1));
      if (hitTarget.armor > 0) {
        const absorbed = Math.min(hitTarget.armor, Math.round(damageDealt * 0.65));
        hitTarget.armor -= absorbed;
        hitTarget.hp = Math.max(0, hitTarget.hp - (damageDealt - absorbed));
      } else {
        hitTarget.hp = Math.max(0, hitTarget.hp - damageDealt);
      }

      if (hitTarget.hp <= 0) {
        hitTarget.status = 'eliminated';
        hitTarget.transform.anim = 'eliminated';
        this.addPublicEvent(
          room,
          'elimination',
          `${hitTarget.name} was taken down inside ${getRoomAt(hitTarget.transform.x, hitTarget.transform.z, hitTarget.transform.y).replace(/_/g, ' ')}.`
        );
        this.addSecretEvent(
          room,
          'combat',
          `${shooter.name} (${shooter.faction}) eliminated ${hitTarget.name} (${hitTarget.faction}) with ${spec.name}.`
        );
        eliminated = {
          playerId: hitTarget.id,
          playerName: hitTarget.name,
          reason: `Eliminated with ${spec.name}`,
        };
        this.checkVictory(room);
      }
    }

    return {
      ok: true,
      value: {
        shot: {
          shooterId: shooter.id,
          weapon,
          from: [Number(sx.toFixed(3)), Number(sy.toFixed(3)), Number(sz.toFixed(3))],
          to: [Number(endX.toFixed(3)), Number(endY.toFixed(3)), Number(endZ.toFixed(3))],
          hitPlayerId: hitTarget?.id ?? null,
          headshot: isHeadshot,
          damage: damageDealt,
        },
        eliminated,
      },
    };
  }

  toggleDoor(room: InternalRoom, playerId: string, doorId: string): GameResult<DoorState> {
    const p = room.players.get(playerId);
    if (!p || p.status !== 'active') return { ok: false, code: 'INVALID_PLAYER', message: 'You cannot interact right now.' };
    const door = room.doors.get(doorId);
    const spec = DOOR_SPECS.find((d) => d.id === doorId);
    if (!door || !spec) return { ok: false, code: 'DOOR_NOT_FOUND', message: 'Door not found.' };

    const dy = p.transform.y - (spec.y ?? 0);
    const dist = Math.hypot(p.transform.x - spec.x, dy, p.transform.z - spec.z);
    if (Math.abs(dy) > 2.4 || dist > 5.2) return { ok: false, code: 'TOO_FAR', message: 'Move closer to the door.' };

    if (door.locked) {
      return { ok: false, code: 'LOCKED', message: 'The Basement Archive Vault remains sealed until stage-1 operations advance.' };
    }

    door.isOpen = !door.isOpen;
    return { ok: true, value: { ...door } };
  }

  rideElevator(
    room: InternalRoom,
    playerId: string,
    shaftId: 'elevator_west' | 'elevator_east',
    targetFloor: FloorIndex
  ): GameResult<{
    shaftId: 'elevator_west' | 'elevator_east';
    floor: FloorIndex;
    transform: PlayerTransform;
    currentRoom: ReturnType<typeof getRoomAt>;
    isCrouching: boolean;
    isAiming: boolean;
  }> {
    if (room.phase !== 'playing') {
      return { ok: false, code: 'WRONG_PHASE', message: 'Elevators operate only during active play.' };
    }
    const p = room.players.get(playerId);
    if (!p || p.status !== 'active') {
      return { ok: false, code: 'INVALID_PLAYER', message: 'You cannot use the elevator right now.' };
    }
    const shaft = ELEVATOR_SHAFTS.find((s) => s.id === shaftId);
    if (!shaft) {
      return { ok: false, code: 'ELEVATOR_NOT_FOUND', message: 'Elevator shaft not found.' };
    }
    if (targetFloor !== -1 && targetFloor !== 0 && targetFloor !== 1) {
      return { ok: false, code: 'INVALID_FLOOR', message: 'Invalid floor selection.' };
    }
    const distPanel = Math.hypot(p.transform.x - shaft.panelX, p.transform.z - shaft.panelZ);
    const distShaft = Math.hypot(p.transform.x - shaft.x, p.transform.z - shaft.z);
    if (Math.min(distPanel, distShaft) > 4.2) {
      return { ok: false, code: 'TOO_FAR', message: `Move closer to ${shaft.label}.` };
    }
    const destY = FLOOR_BASE_Y[targetFloor];
    p.transform = {
      ...p.transform,
      x: shaft.panelX,
      y: destY,
      z: shaft.panelZ,
      anim: 'idle',
    };
    p.lastMoveAt = Date.now();
    return {
      ok: true,
      value: {
        shaftId,
        floor: targetFloor,
        transform: { ...p.transform },
        currentRoom: getRoomAt(p.transform.x, p.transform.z, p.transform.y),
        isCrouching: p.isCrouching,
        isAiming: p.isAiming,
      },
    };
  }

  completeMission(room: InternalRoom, playerId: string, missionId: string): GameResult<{ mission: PlayerMissionState; stepCompleted: boolean; archiveJustUnlocked: boolean }> {
    if (room.phase !== 'playing') return { ok: false, code: 'WRONG_PHASE', message: 'Missions can only be completed during active exploration.' };
    const p = room.players.get(playerId);
    if (!p || p.status !== 'active' || !p.faction) {
      return { ok: false, code: 'INVALID_PLAYER', message: 'Player cannot perform actions.' };
    }

    const pool =
      p.faction === 'circle'
        ? room.circleMissions
        : p.faction === 'resistance'
          ? room.resistanceMissions
          : room.independentMissions.get(p.id);
    if (!pool) return { ok: false, code: 'MISSION_NOT_FOUND', message: 'No active contracts found.' };

    const runtime = pool.get(missionId);
    if (!runtime) return { ok: false, code: 'MISSION_NOT_FOUND', message: 'Mission not authorized for your role.' };
    if ((p.faction === 'circle' || p.faction === 'independent') && !p.assignedMissionIds.includes(missionId)) {
      return { ok: false, code: 'NOT_ASSIGNED', message: 'This contract is not assigned to you.' };
    }
    if (runtime.status === 'locked') {
      return { ok: false, code: 'MISSION_LOCKED', message: 'Complete earlier stage contracts first.' };
    }
    if (runtime.status === 'completed') {
      return { ok: false, code: 'ALREADY_DONE', message: 'Contract already completed.' };
    }
    if (runtime.def.type === 'recruit') {
      return { ok: false, code: 'USE_RECRUITMENT', message: 'Extend a private recruitment offer to an Independent to progress this contract.' };
    }

    const steps = runtime.def.steps;
    const activeStep = steps[runtime.currentStepIndex] ?? steps[0];
    const targetInteractableId = activeStep ? activeStep.interactableId : runtime.def.interactableId;

    const obj = INTERACTABLES.find((i) => i.id === targetInteractableId);
    if (obj) {
      const dist = Math.hypot(p.transform.x - obj.x, p.transform.z - obj.z);
      const dy = Math.abs(p.transform.y - (obj.y - 1.0));
      const sameFloor = obj.floor === undefined || getFloorFromY(p.transform.y) === obj.floor;
      if (!sameFloor || dy > 2.4 || dist > obj.radius + 2.4) {
        return { ok: false, code: 'TOO_FAR', message: `Move closer to ${obj.label}.` };
      }
    }

    runtime.currentStepIndex = Math.min(steps.length, runtime.currentStepIndex + 1);
    const finishedMission = runtime.currentStepIndex >= steps.length;
    runtime.progress = steps.length > 0 ? Math.round((runtime.currentStepIndex / steps.length) * 100) : 100;

    if (finishedMission) {
      runtime.status = 'completed';
      runtime.progress = 100;
      runtime.completedById = p.id;
      runtime.completedByName = p.name;
      p.missionsCompletedCount += 1;
      this.addSecretEvent(room, 'mission', `${p.name} (${p.faction}) completed "${runtime.def.title}".`);
    } else {
      runtime.status = 'in_progress';
      this.addSecretEvent(
        room,
        'mission',
        `${p.name} (${p.faction}) completed step ${runtime.currentStepIndex}/${steps.length} of "${runtime.def.title}".`
      );
    }

    if (finishedMission && runtime.def.id === 'r_disrupt_ops') {
      const cOps = room.circleMissions.get('c_maintain_control');
      if (cOps && cOps.status !== 'completed') {
        cOps.status = 'disrupted';
        cOps.progress = Math.max(0, cOps.progress - 50);
      }
    }

    // Unlock stage 2/3 missions for Circle, Resistance, and Independents
    let archiveJustUnlocked = false;
    const circleStage1Done = [...room.circleMissions.values()].filter((m) => m.def.stage === 1 && m.status === 'completed').length;
    const resStage1Done = [...room.resistanceMissions.values()].filter((m) => m.def.stage === 1 && m.status === 'completed').length;

    if (circleStage1Done >= 2) {
      const cFinal = room.circleMissions.get('c_secure_council');
      if (cFinal && cFinal.status === 'locked') cFinal.status = 'available';
    }
    if (resStage1Done >= 2) {
      const rStage2 = room.resistanceMissions.get('r_prepare_exposure');
      if (rStage2 && rStage2.status === 'locked') rStage2.status = 'available';
    }
    if (room.resistanceMissions.get('r_prepare_exposure')?.status === 'completed') {
      const rStage3 = room.resistanceMissions.get('r_final_operation');
      if (rStage3 && rStage3.status === 'locked') rStage3.status = 'available';
    }
    if (p.faction === 'independent') {
      const indStage1Done = [...pool.values()].filter((m) => m.def.stage === 1 && m.status === 'completed').length;
      if (indStage1Done >= 1) {
        const iStage2 = pool.get('i_storm_alibi');
        if (iStage2 && iStage2.status === 'locked') iStage2.status = 'available';
      }
    }

    if (!room.archiveUnlocked && (circleStage1Done >= 2 || resStage1Done >= 2)) {
      room.archiveUnlocked = true;
      const vaultDoor = room.doors.get('c_door_archive_b1');
      if (vaultDoor) {
        vaultDoor.locked = false;
      }
      archiveJustUnlocked = true;
      this.addPublicEvent(room, 'mission', 'The Restricted Basement Archive seal has unlocked.');
    }

    this.checkVictory(room);

    return {
      ok: true,
      value: {
        mission: this.toMissionView(runtime),
        stepCompleted: !finishedMission,
        archiveJustUnlocked,
      },
    };
  }

  sendChat(
    room: InternalRoom,
    senderId: string,
    channel: ChatChannel,
    rawText: string,
    recipientId?: string,
    topic?: NegotiationTopic
  ): GameResult<{ message: ChatMessage; recipientIds: string[] }> {
    const sender = room.players.get(senderId);
    if (!sender) return { ok: false, code: 'NOT_FOUND', message: 'Player not found.' };
    if (sender.status === 'eliminated') {
      return { ok: false, code: 'ELIMINATED', message: 'Eliminated guests cannot send messages.' };
    }
    const now = Date.now();
    if (now - sender.lastChatAt < 350) {
      return { ok: false, code: 'RATE_LIMIT', message: 'Please slow down between messages.' };
    }
    const text = sanitizeText(rawText, 360);
    if (!text) return { ok: false, code: 'EMPTY_MESSAGE', message: 'Message cannot be empty.' };

    sender.lastChatAt = now;
    const msg: ChatMessage = {
      id: randomId('m_'),
      channel,
      senderId: sender.id,
      senderName: sender.name,
      text,
      timestamp: now,
      ...(topic ? { topic } : {}),
    };

    let recipientIds: string[] = [];

    if (channel === 'public' || channel === 'meeting') {
      recipientIds = [...room.players.keys()];
    } else if (channel === 'resistance') {
      if (sender.faction !== 'resistance') {
        return { ok: false, code: 'UNAUTHORIZED_CHANNEL', message: 'Access denied to Resistance communications.' };
      }
      recipientIds = [...room.players.values()]
        .filter((p) => p.faction === 'resistance')
        .map((p) => p.id);
    } else if (channel === 'private') {
      if (!recipientId || !room.players.has(recipientId) || recipientId === senderId) {
        return { ok: false, code: 'INVALID_RECIPIENT', message: 'Select a valid player for private negotiation.' };
      }
      msg.recipientId = recipientId;
      recipientIds = [senderId, recipientId];
    } else {
      return { ok: false, code: 'INVALID_CHANNEL', message: 'Invalid channel.' };
    }

    room.messages.push(msg);
    if (room.messages.length > 300) room.messages.shift();
    return { ok: true, value: { message: msg, recipientIds } };
  }

  /** Resistance attempts to recruit a starting Independent privately */
  inviteRecruitment(
    room: InternalRoom,
    fromPlayerId: string,
    targetPlayerId: string,
    rawMessage: string
  ): GameResult<RecruitmentOffer> {
    if (room.phase !== 'playing') return { ok: false, code: 'WRONG_PHASE', message: 'Recruitments happen during active exploration.' };
    const sender = room.players.get(fromPlayerId);
    const target = room.players.get(targetPlayerId);
    if (!sender || !target) return { ok: false, code: 'NOT_FOUND', message: 'Player not found.' };
    if (sender.status !== 'active' || target.status !== 'active') {
      return { ok: false, code: 'INVALID_STATUS', message: 'Both players must be active.' };
    }
    if (sender.faction !== 'resistance') {
      return { ok: false, code: 'UNAUTHORIZED', message: 'Only Resistance members can extend recruitment offers.' };
    }
    if (target.faction !== 'independent') {
      return { ok: false, code: 'NOT_INDEPENDENT', message: 'Only unrecruited Independents may be recruited.' };
    }
    // Check for duplicate pending offer
    for (const o of room.recruitmentOffers.values()) {
      if (o.toPlayerId === targetPlayerId && o.status === 'pending') {
        return { ok: false, code: 'ALREADY_PENDING', message: 'A recruitment invitation is already awaiting response.' };
      }
    }

    const offer: RecruitmentOffer = {
      id: randomId('rec_'),
      fromPlayerId: sender.id,
      fromPlayerName: sender.name,
      toPlayerId: target.id,
      toPlayerName: target.name,
      message: sanitizeText(rawMessage || 'Join us to expose The Circle before it is too late.', 240),
      status: 'pending',
      createdAt: Date.now(),
    };
    room.recruitmentOffers.set(offer.id, offer);
    this.addSecretEvent(room, 'recruitment', `${sender.name} sent a private recruitment offer to ${target.name}.`);
    return { ok: true, value: offer };
  }

  respondRecruitment(
    room: InternalRoom,
    playerId: string,
    offerId: string,
    accept: boolean
  ): GameResult<{ offer: RecruitmentOffer; joinedResistance: boolean }> {
    const offer = room.recruitmentOffers.get(offerId);
    if (!offer || offer.status !== 'pending') {
      return { ok: false, code: 'OFFER_NOT_FOUND', message: 'Invitation is no longer active.' };
    }
    if (offer.toPlayerId !== playerId) {
      return { ok: false, code: 'UNAUTHORIZED', message: 'This invitation does not belong to you.' };
    }
    const target = room.players.get(playerId);
    if (!target || target.status !== 'active' || target.faction !== 'independent') {
      offer.status = 'cancelled';
      return { ok: false, code: 'INVALID_STATUS', message: 'Recruitment is no longer valid.' };
    }

    if (accept) {
      offer.status = 'accepted';
      target.faction = 'resistance';
      target.assignedMissionIds = RESISTANCE_MISSIONS.map((m) => m.id);
      // Grant recruited member Resistance omniscience over every active player's current faction
      for (const p of room.players.values()) {
        if (p.id === target.id || !p.faction) continue;
        const reason: IntelReason =
          p.faction === 'resistance'
            ? 'resistance_partner'
            : p.faction === 'independent'
              ? 'starting_independent'
              : 'circle_dossier';
        target.knownPlayers.set(p.id, { faction: p.faction, reason });
        if (p.faction === 'resistance') {
          p.knownPlayers.set(target.id, { faction: 'resistance', reason: 'recruited' });
        }
      }
      // Mark R-04 Turncoat Recruitment complete
      const rRecruit = room.resistanceMissions.get('r_establish_connections');
      if (rRecruit && rRecruit.status !== 'completed') {
        rRecruit.status = 'completed';
        rRecruit.currentStepIndex = rRecruit.def.steps.length;
        rRecruit.progress = 100;
        rRecruit.completedById = offer.fromPlayerId;
        rRecruit.completedByName = offer.fromPlayerName;
      }
      this.addSecretEvent(room, 'recruitment', `${target.name} accepted recruitment and joined the Resistance.`);
      return { ok: true, value: { offer, joinedResistance: true } };
    } else {
      offer.status = 'refused';
      this.addSecretEvent(room, 'recruitment', `${target.name} privately refused Resistance recruitment.`);
      return { ok: true, value: { offer, joinedResistance: false } };
    }
  }

  /**
   * Strategic abstract option: Resistance may eliminate an Independent who explicitly refused recruitment.
   * Limited to 1 server-enforced charge per match. Non-graphic exit.
   */
  eliminateRefusingIndependent(
    room: InternalRoom,
    callerId: string,
    targetPlayerId: string
  ): GameResult<{ targetName: string }> {
    if (room.phase !== 'playing') return { ok: false, code: 'WRONG_PHASE', message: 'Cannot act outside active play.' };
    const caller = room.players.get(callerId);
    const target = room.players.get(targetPlayerId);
    if (!caller || !target) return { ok: false, code: 'NOT_FOUND', message: 'Player not found.' };
    if (caller.faction !== 'resistance' || caller.status !== 'active') {
      return { ok: false, code: 'UNAUTHORIZED', message: 'Unauthorized action.' };
    }
    if (room.resistanceEliminationCharges <= 0) {
      return { ok: false, code: 'NO_CHARGES', message: 'No confidential removal charges remain.' };
    }
    const refused = [...room.recruitmentOffers.values()].some(
      (o) => o.toPlayerId === targetPlayerId && o.status === 'refused'
    );
    if (!refused || target.faction !== 'independent' || target.status !== 'active') {
      return { ok: false, code: 'INVALID_TARGET', message: 'Only an active Independent who refused recruitment may be targeted.' };
    }

    room.resistanceEliminationCharges -= 1;
    target.status = 'eliminated';
    target.transform.anim = 'eliminated';
    this.addPublicEvent(room, 'elimination', `${target.name} was quietly escorted from the Blackwood estate.`);
    this.addSecretEvent(room, 'elimination', `Resistance spent elimination charge on refusing Independent ${target.name}.`);
    this.checkVictory(room);
    return { ok: true, value: { targetName: target.name } };
  }

  /**
   * Capture & Betrayal (Part 8): Circle member initiates capture on suspected Resistance player.
   * If target is actually Resistance -> opens high-stakes loyalty vs defection choice.
   * If not Resistance -> sends discreet inconclusive notice privately without leaking role.
   */
  initiateCapture(
    room: InternalRoom,
    callerId: string,
    targetPlayerId: string
  ): GameResult<{ triggered: boolean; event?: InternalCaptureEvent }> {
    if (room.phase !== 'playing') return { ok: false, code: 'WRONG_PHASE', message: 'Capture events occur during exploration.' };
    const caller = room.players.get(callerId);
    const target = room.players.get(targetPlayerId);
    if (!caller || !target || caller.id === target.id) {
      return { ok: false, code: 'INVALID_TARGET', message: 'Select another active guest.' };
    }
    if (caller.status !== 'active' || target.status !== 'active') {
      return { ok: false, code: 'INVALID_STATUS', message: 'Target must be active.' };
    }
    if (caller.faction !== 'circle') {
      return { ok: false, code: 'UNAUTHORIZED', message: 'Only Circle members can issue a detention order.' };
    }
    const now = Date.now();
    if (caller.captureCooldownUntil > now) {
      const wait = Math.ceil((caller.captureCooldownUntil - now) / 1000);
      return { ok: false, code: 'COOLDOWN', message: `Detention authority recharging (${wait}s).` };
    }

    caller.captureCooldownUntil = now + 90_000;

    if (target.faction !== 'resistance') {
      // Do NOT leak target's actual faction
      return { ok: true, value: { triggered: false } };
    }

    target.status = 'captured';
    const otherRes = [...room.players.values()].find(
      (p) => p.id !== target.id && p.faction === 'resistance' && p.status === 'active'
    );

    const capture: InternalCaptureEvent = {
      id: randomId('cap_'),
      capturedPlayerId: target.id,
      capturedPlayerName: target.name,
      stage: 'awaiting_captive',
      offeredDefection: false,
      revealedPartnerId: otherRes?.id,
      revealedPartnerName: otherRes?.name,
      circleVotes: {},
      expiresAt: now + 45_000,
    };
    room.activeCapture = capture;
    room.phase = 'capture_event';
    this.addPublicEvent(room, 'capture', `${target.name} has been detained for an urgent Circle inquiry.`);
    this.addSecretEvent(room, 'capture', `${caller.name} captured Resistance member ${target.name}.`);
    return { ok: true, value: { triggered: true, event: capture } };
  }

  respondCapture(
    room: InternalRoom,
    playerId: string,
    eventId: string,
    choice: 'loyal' | 'defect'
  ): GameResult<InternalCaptureEvent> {
    const cap = room.activeCapture;
    if (!cap || cap.id !== eventId || cap.stage !== 'awaiting_captive') {
      return { ok: false, code: 'INVALID_EVENT', message: 'No active capture choice awaiting your response.' };
    }
    if (cap.capturedPlayerId !== playerId) {
      return { ok: false, code: 'UNAUTHORIZED', message: 'Only the detained guest may make this decision.' };
    }

    cap.offeredDefection = choice === 'defect';
    cap.stage = 'awaiting_circle';
    cap.expiresAt = Date.now() + 45_000;

    if (cap.offeredDefection && cap.revealedPartnerId) {
      // Strictly reveal second Resistance identity ONLY to authorized Circle decision-makers
      for (const p of room.players.values()) {
        if (p.faction === 'circle' && p.status === 'active') {
          p.knownPlayers.set(cap.revealedPartnerId, {
            faction: 'resistance',
            reason: 'defector_intel',
          });
        }
      }
      this.addSecretEvent(
        room,
        'defection',
        `${cap.capturedPlayerName} offered to defect and privately exposed ${cap.revealedPartnerName ?? 'their partner'} to The Circle.`
      );
    } else {
      this.addSecretEvent(room, 'capture', `${cap.capturedPlayerName} refused to betray the Resistance.`);
    }

    return { ok: true, value: cap };
  }

  voteCaptureDecision(
    room: InternalRoom,
    voterId: string,
    eventId: string,
    decision: 'accept' | 'conditional' | 'reject'
  ): GameResult<{ resolved: boolean; outcome?: 'accept' | 'conditional' | 'reject' }> {
    const cap = room.activeCapture;
    if (!cap || cap.id !== eventId || cap.stage !== 'awaiting_circle') {
      return { ok: false, code: 'INVALID_EVENT', message: 'Capture decision is not open for Circle voting.' };
    }
    const voter = room.players.get(voterId);
    if (!voter || voter.faction !== 'circle' || voter.status !== 'active') {
      return { ok: false, code: 'UNAUTHORIZED', message: 'Only active Circle members may decide the detainee’s fate.' };
    }
    cap.circleVotes[voterId] = decision;

    const eligibleCircle = [...room.players.values()].filter((p) => p.faction === 'circle' && p.status === 'active');
    if (Object.keys(cap.circleVotes).length >= eligibleCircle.length) {
      return { ok: true, value: { resolved: true, outcome: this.finalizeCapture(room) } };
    }
    return { ok: true, value: { resolved: false } };
  }

  finalizeCapture(room: InternalRoom): 'accept' | 'conditional' | 'reject' {
    const cap = room.activeCapture;
    if (!cap) return 'reject';
    const captive = room.players.get(cap.capturedPlayerId);

    const counts = { accept: 0, conditional: 0, reject: 0 };
    for (const v of Object.values(cap.circleVotes)) counts[v] += 1;

    let outcome: 'accept' | 'conditional' | 'reject' = 'reject';
    if (cap.offeredDefection) {
      if (counts.accept >= counts.conditional && counts.accept >= counts.reject && counts.accept > 0) {
        outcome = 'accept';
      } else if (counts.conditional >= counts.reject && counts.conditional > 0) {
        outcome = 'conditional';
      } else {
        outcome = 'reject';
      }
    } else {
      outcome = 'reject';
    }

    if (captive) {
      if (cap.offeredDefection && (outcome === 'accept' || outcome === 'conditional')) {
        captive.faction = 'circle';
        captive.isDefector = true;
        captive.defectionCondition = outcome === 'accept' ? 'accepted' : 'conditional';
        captive.status = 'active';
        captive.assignedMissionIds = ['c_secure_council'];
        this.addPublicEvent(room, 'defection', `${captive.name} was released back into the gathering after the inquiry.`);
        this.addSecretEvent(room, 'defection', `The Circle chose "${outcome}" on ${captive.name}'s defection offer.`);
      } else {
        captive.status = 'eliminated';
        captive.transform.anim = 'eliminated';
        captive.defectionCondition = 'rejected';
        this.addPublicEvent(room, 'elimination', `${captive.name} was escorted out of the Blackwood mansion.`);
        this.addSecretEvent(room, 'elimination', `${captive.name} was removed following the Circle inquiry.`);
      }
    }

    cap.stage = 'resolved';
    room.activeCapture = null;
    if (room.phase === 'capture_event') {
      room.phase = 'playing';
    }
    this.checkVictory(room);
    return outcome;
  }

  /** Initiate a Council Room Meeting (Part 9) */
  callMeeting(room: InternalRoom, callerId: string, rawReason: string): GameResult<InternalMeeting> {
    if (room.phase !== 'playing') {
      return { ok: false, code: 'WRONG_PHASE', message: 'A meeting cannot be called right now.' };
    }
    const caller = room.players.get(callerId);
    if (!caller || caller.status !== 'active') {
      return { ok: false, code: 'INVALID_PLAYER', message: 'Only active guests may call a meeting.' };
    }
    const now = Date.now();
    if (now < room.meetingCooldownUntil) {
      const wait = Math.ceil((room.meetingCooldownUntil - now) / 1000);
      return { ok: false, code: 'COOLDOWN', message: `Next council meeting available in ${wait}s.` };
    }

    const eligible = [...room.players.values()].filter((p) => p.status === 'active').map((p) => p.id);
    const meeting: InternalMeeting = {
      id: randomId('mtg_'),
      initiatorId: caller.id,
      initiatorName: caller.name,
      reason: sanitizeText(rawReason || 'Suspicious conduct reported inside the mansion.', 160),
      startedAt: now,
      discussionEndsAt: now + room.settings.meetingDiscussionSec * 1000,
      votingEndsAt: now + (room.settings.meetingDiscussionSec + room.settings.meetingVotingSec) * 1000,
      stage: 'discussion',
      eligibleVoterIds: eligible,
      votes: {},
      accusations: [],
    };
    room.meeting = meeting;
    room.phase = 'meeting';
    room.meetingCooldownUntil = now + 95_000;
    this.addPublicEvent(room, 'meeting', `${caller.name} convened a Council Meeting: "${meeting.reason}"`);
    return { ok: true, value: meeting };
  }

  addAccusation(
    room: InternalRoom,
    fromId: string,
    targetId: string,
    rawNote: string
  ): GameResult {
    const m = room.meeting;
    if (!m || room.phase !== 'meeting' || m.stage === 'result') {
      return { ok: false, code: 'NO_MEETING', message: 'No active meeting.' };
    }
    const from = room.players.get(fromId);
    const target = room.players.get(targetId);
    if (!from || !target || from.status !== 'active' || target.status !== 'active') {
      return { ok: false, code: 'INVALID_PLAYER', message: 'Invalid accusation target.' };
    }
    m.accusations.push({
      fromId: from.id,
      fromName: from.name,
      targetId: target.id,
      targetName: target.name,
      note: sanitizeText(rawNote || 'Raised suspicion before the council.', 140),
    });
    return { ok: true, value: undefined };
  }

  castVote(room: InternalRoom, voterId: string, targetPlayerId: string | 'skip'): GameResult<{ allVoted: boolean }> {
    const m = room.meeting;
    if (!m || room.phase !== 'meeting') {
      return { ok: false, code: 'NO_MEETING', message: 'No active meeting.' };
    }
    if (m.stage !== 'voting') {
      return { ok: false, code: 'NOT_VOTING_STAGE', message: 'Voting has not opened yet.' };
    }
    const voter = room.players.get(voterId);
    if (!voter || voter.status !== 'active' || !m.eligibleVoterIds.includes(voterId)) {
      return { ok: false, code: 'INELIGIBLE_VOTER', message: 'You are not eligible to vote.' };
    }
    if (m.votes[voterId]) {
      return { ok: false, code: 'DUPLICATE_VOTE', message: 'You have already cast your vote.' };
    }
    if (targetPlayerId !== 'skip') {
      const target = room.players.get(targetPlayerId);
      if (!target || target.status !== 'active') {
        return { ok: false, code: 'INVALID_TARGET', message: 'That guest cannot be voted on.' };
      }
    }

    m.votes[voterId] = targetPlayerId;
    const allVoted = Object.keys(m.votes).length >= m.eligibleVoterIds.length;
    if (allVoted) {
      this.finalizeMeetingVotes(room);
    }
    return { ok: true, value: { allVoted } };
  }

  finalizeMeetingVotes(room: InternalRoom): MeetingState['result'] | undefined {
    const m = room.meeting;
    if (!m || m.stage === 'result') return m?.result;

    const tallyMap = new Map<string, number>();
    for (const choice of Object.values(m.votes)) {
      tallyMap.set(choice, (tallyMap.get(choice) ?? 0) + 1);
    }

    const tallies = [...tallyMap.entries()]
      .map(([targetId, count]) => ({
        targetId: targetId === 'skip' ? null : targetId,
        targetName: targetId === 'skip' ? 'Abstain / Skip' : room.players.get(targetId)?.name ?? 'Unknown',
        count,
      }))
      .sort((a, b) => b.count - a.count);

    const skipCount = tallyMap.get('skip') ?? 0;

    let eliminatedId: string | null = null;
    let eliminatedName: string | null = null;
    let isTie = false;

    if (tallies.length >= 2 && tallies[0].count === tallies[1].count) {
      isTie = true;
    } else if (
      tallies.length >= 1 &&
      tallies[0].targetId !== null &&
      tallies[0].count > skipCount &&
      tallies[0].count > 0
    ) {
      eliminatedId = tallies[0].targetId;
    }

    if (eliminatedId) {
      const victim = room.players.get(eliminatedId);
      if (victim) {
        victim.status = 'eliminated';
        victim.transform.anim = 'eliminated';
        eliminatedName = victim.name;
        this.addPublicEvent(room, 'elimination', `By council vote, ${victim.name} was escorted out of the mansion. Their loyalty remains unknown.`);
        this.addSecretEvent(room, 'elimination', `${victim.name} (${victim.faction}) eliminated by council vote.`);
      }
    } else {
      this.addPublicEvent(
        room,
        'meeting',
        isTie ? 'The council vote ended in a tie. No guest was removed.' : 'No majority was reached. No guest was removed.'
      );
    }

    m.stage = 'result';
    m.result = {
      eliminatedPlayerId: eliminatedId,
      eliminatedPlayerName: eliminatedName,
      isTie,
      tallies,
    };
    m.resultShownUntil = Date.now() + 6500;
    return m.result;
  }

  /** Voluntary confession / negotiated disclosure (Part 4.3) */
  confessFaction(room: InternalRoom, playerId: string, recipientId?: string): GameResult {
    const p = room.players.get(playerId);
    if (!p || !p.faction || p.status !== 'active') {
      return { ok: false, code: 'INVALID_PLAYER', message: 'Cannot confess right now.' };
    }
    if (recipientId) {
      const r = room.players.get(recipientId);
      if (!r) return { ok: false, code: 'NOT_FOUND', message: 'Recipient not found.' };
      r.knownPlayers.set(p.id, { faction: p.faction, reason: 'confession' });
    } else {
      for (const other of room.players.values()) {
        if (other.id !== p.id) {
          other.knownPlayers.set(p.id, { faction: p.faction, reason: 'confession' });
        }
      }
      this.addPublicEvent(
        room,
        'match_start',
        `${p.name} openly disclosed their affiliation as ${p.faction.toUpperCase()}.`
      );
    }
    return { ok: true, value: undefined };
  }

  toggleSeat(room: InternalRoom, playerId: string, seatIndex: number | null): GameResult {
    const p = room.players.get(playerId);
    if (!p || p.status !== 'active') return { ok: false, code: 'INVALID_PLAYER', message: 'Cannot sit.' };
    if (seatIndex === null) {
      p.seatIndex = null;
      return { ok: true, value: undefined };
    }
    if (seatIndex < 0 || seatIndex >= 10) return { ok: false, code: 'INVALID_SEAT', message: 'Invalid seat.' };
    for (const other of room.players.values()) {
      if (other.id !== playerId && other.seatIndex === seatIndex) {
        return { ok: false, code: 'SEAT_TAKEN', message: 'Seat is occupied.' };
      }
    }
    p.seatIndex = seatIndex;
    return { ok: true, value: undefined };
  }

  /** Periodic tick (1 Hz) driving phase timers, meeting transitions, capture timeouts, and win checks */
  tick(room: InternalRoom): { stateChanged: boolean; eliminated?: { playerId: string; playerName: string; reason: string } } {
    const now = Date.now();
    let stateChanged = false;
    let eliminated: { playerId: string; playerName: string; reason: string } | undefined;

    if (room.phase === 'cinematic_intro' && room.introEndsAt && now >= room.introEndsAt) {
      room.phase = 'role_reveal';
      room.roleRevealEndsAt = now + 9000;
      stateChanged = true;
    } else if (room.phase === 'role_reveal' && room.roleRevealEndsAt && now >= room.roleRevealEndsAt) {
      room.phase = 'playing';
      room.roleRevealEndsAt = null;
      stateChanged = true;
    }

    if (room.phase === 'meeting' && room.meeting) {
      if (room.meeting.stage === 'discussion' && now >= room.meeting.discussionEndsAt) {
        room.meeting.stage = 'voting';
        stateChanged = true;
      } else if (room.meeting.stage === 'voting' && now >= room.meeting.votingEndsAt) {
        const res = this.finalizeMeetingVotes(room);
        if (res?.eliminatedPlayerId && res.eliminatedPlayerName) {
          eliminated = {
            playerId: res.eliminatedPlayerId,
            playerName: res.eliminatedPlayerName,
            reason: 'Removed by Council Vote',
          };
        }
        stateChanged = true;
      } else if (room.meeting.stage === 'result' && room.meeting.resultShownUntil && now >= room.meeting.resultShownUntil) {
        room.meeting = null;
        room.phase = 'playing';
        this.checkVictory(room);
        stateChanged = true;
      }
    }

    if (room.phase === 'capture_event' && room.activeCapture && now >= room.activeCapture.expiresAt) {
      if (room.activeCapture.stage === 'awaiting_captive') {
        room.activeCapture.offeredDefection = false;
        room.activeCapture.stage = 'awaiting_circle';
        room.activeCapture.expiresAt = now + 20_000;
        stateChanged = true;
      } else if (room.activeCapture.stage === 'awaiting_circle') {
        const capName = room.activeCapture.capturedPlayerName;
        const capId = room.activeCapture.capturedPlayerId;
        const outcome = this.finalizeCapture(room);
        if (outcome === 'reject') {
          eliminated = { playerId: capId, playerName: capName, reason: 'Removed after Circle Inquiry' };
        }
        stateChanged = true;
      }
    }

    // Match timer expiry resolves in favor of faction ahead
    if (
      (room.phase === 'playing' || room.phase === 'meeting') &&
      room.matchEndsAt &&
      now >= room.matchEndsAt
    ) {
      const cProg = this.getFactionProgress(room, 'circle');
      const rProg = this.getFactionProgress(room, 'resistance');
      if (rProg > cProg && rProg >= 75) {
        this.endMatch(room, 'resistance', 'Time expired as the Resistance exposure breached Circle defenses.');
      } else {
        this.endMatch(room, 'circle', 'The gathering ended before the Resistance could expose The Circle.');
      }
      stateChanged = true;
    }

    return { stateChanged, eliminated };
  }

  checkVictory(room: InternalRoom): boolean {
    if (room.phase === 'ended' || room.phase === 'lobby') return false;

    const all = [...room.players.values()];
    if (all.length < 2) return false;
    const activeResistance = all.filter((p) => p.faction === 'resistance' && p.status === 'active');

    // Resistance victory via final exposure / final operation
    const rFinal = room.resistanceMissions.get('r_final_operation');
    if (rFinal && rFinal.status === 'completed') {
      this.endMatch(room, 'resistance', 'The Resistance transmitted the complete dossier and exposed The Circle.');
      return true;
    }

    // Circle victory when Resistance is completely neutralized
    if (activeResistance.length === 0) {
      this.endMatch(room, 'circle', 'All Resistance operatives inside the mansion have been neutralized.');
      return true;
    }

    // Circle victory via completing all required Circle objectives (including vault seal)
    const cFinal = room.circleMissions.get('c_secure_council');
    const cAllCount = [...room.circleMissions.values()].filter((m) => m.status === 'completed').length;
    if (cFinal && cFinal.status === 'completed' && cAllCount >= 5) {
      this.endMatch(room, 'circle', 'The Circle secured its archives, finances, and council control.');
      return true;
    }

    return false;
  }

  endMatch(room: InternalRoom, winningFaction: 'circle' | 'resistance' | 'draw', winReason: string): void {
    room.phase = 'ended';
    const independentWinners: string[] = [];
    const players: RevealedPlayerResult[] = [...room.players.values()].map((p) => {
      const survived = p.status === 'active';
      const finalFaction = p.faction ?? 'independent';
      let won = false;
      let personalOutcome = 'Eliminated';

      if (finalFaction === 'independent') {
        if (survived) {
          won = true;
          independentWinners.push(p.name);
          personalOutcome = 'Individual Victory — Survived unaligned';
        } else {
          personalOutcome = 'Eliminated before gathering ended';
        }
      } else if (finalFaction === 'circle') {
        won = winningFaction === 'circle';
        personalOutcome = p.isDefector
          ? won
            ? `Defector Victory (${p.defectionCondition ?? 'accepted'} by The Circle)`
            : `Defector Defeat (${p.defectionCondition ?? 'accepted'} by The Circle)`
          : won
            ? 'Circle Victory — Organisation preserved'
            : 'Circle Defeat — Organisation exposed';
      } else {
        won = winningFaction === 'resistance';
        const recruited = p.startingFaction === 'independent';
        personalOutcome = won
          ? recruited
            ? 'Resistance Victory (Recruited)'
            : 'Resistance Victory — Circle exposed'
          : recruited
            ? 'Resistance Defeat (Recruited)'
            : 'Resistance Defeat — Operation stopped';
      }

      return {
        id: p.id,
        name: p.name,
        characterId: p.characterId,
        startingFaction: p.startingFaction ?? 'independent',
        finalFaction,
        isDefector: p.isDefector,
        defectionCondition: p.defectionCondition,
        status: p.status,
        won,
        personalOutcome,
        missionsCompleted: p.missionsCompletedCount,
      };
    });

    this.addPublicEvent(room, 'match_end', winReason);
    room.result = {
      winningFaction,
      winReason,
      independentWinners,
      players,
      timeline: [...room.publicEvents, ...room.secretTimeline].sort((a, b) => a.timestamp - b.timestamp),
      endedAt: Date.now(),
    };
  }

  getFactionProgress(room: InternalRoom, faction: 'circle' | 'resistance'): number {
    const map = faction === 'circle' ? room.circleMissions : room.resistanceMissions;
    const total = map.size;
    if (total === 0) return 0;
    const done = [...map.values()].filter((m) => m.status === 'completed').length;
    return Math.round((done / total) * 100);
  }

  private toMissionView(m: InternalMissionRuntime): PlayerMissionState {
    const step = m.def.steps[m.currentStepIndex] ?? m.def.steps[m.def.steps.length - 1];
    return {
      ...m.def,
      roomId: step ? step.roomId : m.def.roomId,
      interactableId: step ? step.interactableId : m.def.interactableId,
      durationMs: step ? step.durationMs : m.def.durationMs,
      status: m.status,
      currentStepIndex: m.currentStepIndex,
      progress: m.progress,
      completedBy: m.completedByName,
    };
  }

  /** STRICTLY PUBLIC STATE: zero secret faction or mission data leaks */
  buildRoomPublicState(room: InternalRoom): RoomPublicState {
    const players: PublicPlayerState[] = [...room.players.values()].map((p) => ({
      id: p.id,
      name: p.name,
      characterId: p.characterId,
      isHost: p.isHost,
      ready: p.ready,
      connected: p.connected,
      status: p.status,
      currentRoom: getRoomAt(p.transform.x, p.transform.z),
      transform: { ...p.transform },
      seatIndex: p.seatIndex,
      hp: p.hp,
      maxHp: p.maxHp,
      armor: p.armor,
      equippedWeapon: p.equippedWeapon,
      isCrouching: p.isCrouching,
      isAiming: p.isAiming,
    }));

    const meeting: MeetingState | null = room.meeting
      ? {
          id: room.meeting.id,
          initiatorId: room.meeting.initiatorId,
          initiatorName: room.meeting.initiatorName,
          reason: room.meeting.reason,
          startedAt: room.meeting.startedAt,
          discussionEndsAt: room.meeting.discussionEndsAt,
          votingEndsAt: room.meeting.votingEndsAt,
          stage: room.meeting.stage,
          eligibleVoterIds: [...room.meeting.eligibleVoterIds],
          votedPlayerIds: Object.keys(room.meeting.votes),
          accusations: [...room.meeting.accusations],
          result: room.meeting.result,
        }
      : null;

    const activeCapture: CaptureEventPublicView | null = room.activeCapture
      ? {
          id: room.activeCapture.id,
          capturedPlayerId: room.activeCapture.capturedPlayerId,
          capturedPlayerName: room.activeCapture.capturedPlayerName,
          expiresAt: room.activeCapture.expiresAt,
          stage: room.activeCapture.stage,
        }
      : null;

    const matchTimerRemainingSec = room.matchEndsAt
      ? Math.max(0, Math.ceil((room.matchEndsAt - Date.now()) / 1000))
      : room.settings.matchDurationMin * 60;

    return {
      code: room.code,
      name: room.name,
      hostId: room.hostId,
      phase: room.phase,
      requiredPlayers: REQUIRED_PLAYERS,
      players,
      doors: [...room.doors.values()].map((d) => ({ ...d })),
      archiveUnlocked: room.archiveUnlocked,
      matchTimerRemainingSec,
      meeting,
      activeCapture,
      result: room.result,
      publicEvents: room.publicEvents.slice(-24),
      settings: { ...room.settings },
    };
  }

  /** STRICTLY PRIVATE STATE: built uniquely for a single authorized recipient */
  buildPrivateKnowledge(room: InternalRoom, player: InternalPlayer): PrivateKnowledgeState | null {
    if (!player.faction || room.phase === 'lobby') return null;

    const missions: PlayerMissionState[] = [];
    if (player.faction === 'circle') {
      for (const m of room.circleMissions.values()) {
        if (player.assignedMissionIds.includes(m.def.id)) {
          missions.push(this.toMissionView(m));
        }
      }
    } else if (player.faction === 'resistance') {
      for (const m of room.resistanceMissions.values()) {
        missions.push(this.toMissionView(m));
      }
    } else if (player.faction === 'independent') {
      const indPool = room.independentMissions.get(player.id);
      if (indPool) {
        for (const m of indPool.values()) {
          missions.push(this.toMissionView(m));
        }
      }
    }

    const incomingRecruitment =
      player.faction === 'independent'
        ? [...room.recruitmentOffers.values()].find(
            (o) => o.toPlayerId === player.id && o.status === 'pending'
          )
        : undefined;

    const sentRecruitments =
      player.faction === 'resistance'
        ? [...room.recruitmentOffers.values()].filter(
            (o) => room.players.get(o.fromPlayerId)?.faction === 'resistance'
          )
        : [];

    const capturePrompt =
      room.activeCapture && room.activeCapture.capturedPlayerId === player.id && room.activeCapture.stage === 'awaiting_captive'
        ? {
            id: room.activeCapture.id,
            capturedPlayerId: room.activeCapture.capturedPlayerId,
            capturedPlayerName: room.activeCapture.capturedPlayerName,
            expiresAt: room.activeCapture.expiresAt,
            stage: room.activeCapture.stage,
          }
        : undefined;

    const circleCaptureDecision =
      room.activeCapture &&
      room.activeCapture.stage === 'awaiting_circle' &&
      player.faction === 'circle'
        ? {
            eventId: room.activeCapture.id,
            capturedPlayerId: room.activeCapture.capturedPlayerId,
            capturedPlayerName: room.activeCapture.capturedPlayerName,
            offeredDefection: room.activeCapture.offeredDefection,
            revealedPartnerId: room.activeCapture.offeredDefection ? room.activeCapture.revealedPartnerId : undefined,
            revealedPartnerName: room.activeCapture.offeredDefection ? room.activeCapture.revealedPartnerName : undefined,
            votes: { ...room.activeCapture.circleVotes },
            expiresAt: room.activeCapture.expiresAt,
          }
        : undefined;

    const doneCount = missions.filter((m) => m.status === 'completed').length;
    const factionProgress =
      player.faction === 'independent'
        ? missions.length > 0
          ? Math.round((doneCount / missions.length) * 100)
          : 0
        : this.getFactionProgress(room, player.faction);

    return {
      faction: player.faction,
      startingFaction: player.startingFaction ?? player.faction,
      isDefector: player.isDefector,
      defectionCondition: player.defectionCondition,
      knownPlayers: [...player.knownPlayers.entries()].map(([playerId, info]) => ({
        playerId,
        faction: info.faction,
        reason: info.reason,
      })),
      missions,
      resistanceEliminationCharges: player.faction === 'resistance' ? room.resistanceEliminationCharges : 0,
      ammo: {
        pistol: { ...player.ammo.pistol },
        smg: { ...player.ammo.smg },
      },
      incomingRecruitment,
      sentRecruitments,
      capturePrompt,
      circleCaptureDecision,
      factionProgress,
    };
  }

  getAuthorizedMessages(room: InternalRoom, player: InternalPlayer): ChatMessage[] {
    return room.messages.filter((m) => {
      if (m.channel === 'public' || m.channel === 'meeting') return true;
      if (m.channel === 'resistance') return player.faction === 'resistance';
      if (m.channel === 'private') return m.senderId === player.id || m.recipientId === player.id;
      return false;
    });
  }

  buildSnapshot(room: InternalRoom, player: InternalPlayer): FullClientSnapshot {
    return {
      selfId: player.id,
      room: this.buildRoomPublicState(room),
      privateState: this.buildPrivateKnowledge(room, player),
      messages: this.getAuthorizedMessages(room, player),
    };
  }

  private addPublicEvent(room: InternalRoom, type: MatchEventLogItem['type'], text: string): void {
    room.publicEvents.push({ id: randomId('ev_'), timestamp: Date.now(), type, text });
    if (room.publicEvents.length > 60) room.publicEvents.shift();
  }

  private addSecretEvent(room: InternalRoom, type: MatchEventLogItem['type'], text: string): void {
    room.secretTimeline.push({ id: randomId('sev_'), timestamp: Date.now(), type, text });
    if (room.secretTimeline.length > 100) room.secretTimeline.shift();
  }
}
