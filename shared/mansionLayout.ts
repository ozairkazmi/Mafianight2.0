import {
  CAMPAIGN_DOORS,
  CAMPAIGN_ROOMS,
  CAMPAIGN_ROOM_BY_ID,
  CAMPAIGN_WORLD_BOUNDS,
  ELEVATOR_SHAFTS,
  FLOOR_BASE_Y,
  FLOOR_HEIGHT,
  FLOOR_LABELS,
  STAIR_ZONES,
  type CampaignRoomId,
  type FloorIndex,
  getCampaignCeilingAt,
  getCampaignRoomAt,
  getFloorFromY,
  getMultiFloorHeightAt,
  raycastMultiFloor,
  resolveMultiFloorCollision,
} from './campaignMansion';
import type { MissionDefinition, RoomId } from './types';

export {
  CAMPAIGN_ROOMS,
  ELEVATOR_SHAFTS,
  FLOOR_BASE_Y,
  FLOOR_HEIGHT,
  FLOOR_LABELS,
  STAIR_ZONES,
  getFloorFromY,
  getMultiFloorHeightAt,
};
export type { FloorIndex };

export interface RoomZone {
  id: RoomId;
  name: string;
  subtitle: string;
  sectorCode: string;
  accentHex: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  floorY: number;
  ceilingY: number;
  ambientHex: number;
  floorStyle:
    | 'marble'
    | 'walnut'
    | 'carpet_burgundy'
    | 'carpet_emerald'
    | 'stone'
    | 'garden'
    | 'slate'
    | 'terrazzo'
    | 'kitchen_tile'
    | 'deck_steel';
  hideOnMinimap?: boolean;
}

export interface CorridorZone {
  id: string;
  label: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  ceilingY: number;
  guideHex: number;
  axis: 'x' | 'z';
  exterior?: boolean;
  secret?: boolean;
  mappedRoom: RoomId;
}

export interface AABB {
  id?: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  doorId?: string;
  height?: number;
}

export interface DoorSpec {
  id: string;
  label: string;
  x: number;
  y?: number;
  z: number;
  floor?: FloorIndex;
  width: number;
  height: number;
  axis: 'x' | 'z';
  defaultOpen: boolean;
  requiresUnlock?: 'archive';
  secret?: boolean;
}

export interface InteractableSpec {
  id: string;
  roomId: RoomId;
  floor?: FloorIndex;
  label: string;
  hint: string;
  x: number;
  y: number;
  z: number;
  radius: number;
  kind:
    | 'document'
    | 'terminal'
    | 'safe'
    | 'archive'
    | 'meeting_bell'
    | 'sabotage'
    | 'fountain'
    | 'desk'
    | 'seat_cluster'
    | 'evidence';
}

export interface SeatSpec {
  index: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  isChairman?: boolean;
}

/** Shared canonical 3-floor enclosed Blackwood Manor bounds (B1 / F1 / F2) */
export const WORLD_BOUNDS = { ...CAMPAIGN_WORLD_BOUNDS };

/**
 * 100% enclosed luxury mansion interior layout: 12 interconnected rooms + Archive Vault +
 * concealed service passages + indoor glass-roofed Winter Conservatory.
 */
export const ROOM_ZONES: RoomZone[] = [
  {
    id: 'grand_hall',
    name: 'Central Hall',
    subtitle: 'Grand Compass Atrium',
    sectorCode: 'HUB',
    accentHex: 0xf0be62,
    minX: -8,
    maxX: 8,
    minZ: -7,
    maxZ: 10,
    floorY: 0,
    ceilingY: 5.4,
    ambientHex: 0xffe4b8,
    floorStyle: 'marble',
  },
  {
    id: 'entrance',
    name: 'Grand Entrance',
    subtitle: 'Reception Foyer',
    sectorCode: 'ENT',
    accentHex: 0xf0be62,
    minX: -8,
    maxX: 8,
    minZ: 10,
    maxZ: 17,
    floorY: 0,
    ceilingY: 4.5,
    ambientHex: 0xffe0ac,
    floorStyle: 'marble',
  },
  {
    id: 'council_room',
    name: 'Ballroom',
    subtitle: 'Grand Council Chamber',
    sectorCode: 'BAL',
    accentHex: 0xf2a65a,
    minX: -8,
    maxX: 8,
    minZ: -22,
    maxZ: -10,
    floorY: 0,
    ceilingY: 5.2,
    ambientHex: 0xffd592,
    floorStyle: 'walnut',
  },
  {
    id: 'private_lounge',
    name: 'Fireside Lounge',
    subtitle: 'West Parlour',
    sectorCode: 'LNG',
    accentHex: 0xe67c6e,
    minX: -24,
    maxX: -11,
    minZ: 5,
    maxZ: 17,
    floorY: 0,
    ceilingY: 4.1,
    ambientHex: 0xffc88a,
    floorStyle: 'carpet_burgundy',
  },
  {
    id: 'library',
    name: 'Library',
    subtitle: 'Reading Wing & Stacks',
    sectorCode: 'LIB',
    accentHex: 0x45c491,
    minX: -24,
    maxX: -11,
    minZ: -7,
    maxZ: 5,
    floorY: 0,
    ceilingY: 4.1,
    ambientHex: 0xffe3a8,
    floorStyle: 'carpet_emerald',
  },
  {
    id: 'chairmans_office',
    name: 'Private Study',
    subtitle: 'Executive Study',
    sectorCode: 'STD',
    accentHex: 0xf2c96b,
    minX: -24,
    maxX: -11,
    minZ: -22,
    maxZ: -7,
    floorY: 0,
    ceilingY: 4.1,
    ambientHex: 0xffd796,
    floorStyle: 'walnut',
  },
  {
    id: 'dining_hall',
    name: 'Dining Room',
    subtitle: 'Banquet Hall',
    sectorCode: 'DIN',
    accentHex: 0xf4a872,
    minX: 11,
    maxX: 24,
    minZ: 5,
    maxZ: 17,
    floorY: 0,
    ceilingY: 4.1,
    ambientHex: 0xffe1b0,
    floorStyle: 'terrazzo',
  },
  {
    id: 'kitchen',
    name: 'Kitchen',
    subtitle: 'Estate Culinary Suite',
    sectorCode: 'KTC',
    accentHex: 0xd6d9de,
    minX: 11,
    maxX: 24,
    minZ: -7,
    maxZ: 5,
    floorY: 0,
    ceilingY: 4.1,
    ambientHex: 0xfff3de,
    floorStyle: 'kitchen_tile',
  },
  {
    id: 'operations_room',
    name: 'Laboratory',
    subtitle: 'Private Research Wing',
    sectorCode: 'LAB',
    accentHex: 0x4cd8ff,
    minX: 11,
    maxX: 24,
    minZ: -22,
    maxZ: -7,
    floorY: 0,
    ceilingY: 4.1,
    ambientHex: 0xc2e6ff,
    floorStyle: 'deck_steel',
  },
  {
    id: 'basement_archive',
    name: 'Archive Vault',
    subtitle: 'Classified Core',
    sectorCode: 'VLT',
    accentHex: 0x3ef0c7,
    minX: -11,
    maxX: 0,
    minZ: -29,
    maxZ: -22,
    floorY: 0,
    ceilingY: 4.0,
    ambientHex: 0x9ef0dc,
    floorStyle: 'stone',
  },
  {
    id: 'financial_office',
    name: 'Security Room',
    subtitle: 'Surveillance & Audit',
    sectorCode: 'SEC',
    accentHex: 0x60b6f5,
    minX: 0,
    maxX: 11,
    minZ: -29,
    maxZ: -22,
    floorY: 0,
    ceilingY: 4.0,
    ambientHex: 0xd4ebff,
    floorStyle: 'slate',
  },
  {
    id: 'secret_passage',
    name: 'Secret Passage',
    subtitle: 'Concealed Service Corridor',
    sectorCode: 'SEC-P',
    accentHex: 0xc99c52,
    minX: -27,
    maxX: -24,
    minZ: -26,
    maxZ: 14,
    floorY: 0,
    ceilingY: 3.6,
    ambientHex: 0xd2b37c,
    floorStyle: 'slate',
    hideOnMinimap: true,
  },
  {
    id: 'garden',
    name: 'Conservatory',
    subtitle: 'Enclosed Atrium Courtyard',
    sectorCode: 'CON',
    accentHex: 0x7bd3ff,
    minX: -24,
    maxX: 24,
    minZ: 17,
    maxZ: 26.5,
    floorY: 0,
    ceilingY: 4.8,
    ambientHex: 0x9ac3f8,
    floorStyle: 'garden',
  },
];

export const CORRIDOR_ZONES: CorridorZone[] = [
  { id: 'cor_ballroom_stairs', label: 'Grand Staircase', minX: -8, maxX: 8, minZ: -10, maxZ: -7, ceilingY: 5.2, guideHex: 0xd4515c, axis: 'z', mappedRoom: 'grand_hall' },
  { id: 'cor_west_gallery', label: 'West Gallery', minX: -11, maxX: -8, minZ: -22, maxZ: 17, ceilingY: 4.2, guideHex: 0xe0be76, axis: 'z', mappedRoom: 'grand_hall' },
  { id: 'cor_east_gallery', label: 'East Gallery', minX: 8, maxX: 11, minZ: -22, maxZ: 17, ceilingY: 4.2, guideHex: 0xe0be76, axis: 'z', mappedRoom: 'grand_hall' },
  { id: 'cor_secret_west', label: 'West Secret Passage', minX: -27, maxX: -24, minZ: -26, maxZ: 14, ceilingY: 3.6, guideHex: 0xc99c52, axis: 'z', secret: true, mappedRoom: 'secret_passage' },
  { id: 'cor_secret_nw', label: 'NW Secret Link', minX: -24, maxX: -11, minZ: -26, maxZ: -22, ceilingY: 3.6, guideHex: 0xc99c52, axis: 'x', secret: true, mappedRoom: 'secret_passage' },
  { id: 'cor_secret_east', label: 'East Secret Passage', minX: 24, maxX: 27, minZ: -26, maxZ: 14, ceilingY: 3.6, guideHex: 0xc99c52, axis: 'z', secret: true, mappedRoom: 'secret_passage' },
  { id: 'cor_secret_ne', label: 'NE Secret Link', minX: 11, maxX: 24, minZ: -26, maxZ: -22, ceilingY: 3.6, guideHex: 0xc99c52, axis: 'x', secret: true, mappedRoom: 'secret_passage' },
];

export const ROOM_BY_ID: Record<RoomId, RoomZone> = Object.fromEntries(
  ROOM_ZONES.map((r) => [r.id, r])
) as Record<RoomId, RoomZone>;

const CAMPAIGN_TO_CORE_ROOM: Record<CampaignRoomId, RoomId> = {
  entrance: 'entrance',
  grand_hall: 'grand_hall',
  council_room: 'council_room',
  private_lounge: 'private_lounge',
  cinema: 'private_lounge',
  library: 'library',
  chairmans_office: 'chairmans_office',
  dining_hall: 'dining_hall',
  kitchen: 'kitchen',
  guest_bath_f1: 'kitchen',
  indoor_pool: 'dining_hall',
  financial_office: 'financial_office',
  secret_passage: 'secret_passage',
  garden: 'garden',
  upper_mezzanine: 'grand_hall',
  master_suite: 'chairmans_office',
  vip_bedrooms: 'dining_hall',
  luxury_bathroom: 'chairmans_office',
  secret_attic_vault: 'basement_archive',
  underground_garage: 'operations_room',
  underground_lab: 'operations_room',
  basement_archive: 'basement_archive',
  underground_passage: 'secret_passage',
};

export function getDetailedRoomAt(x: number, y: number, z: number) {
  const id = getCampaignRoomAt(x, y, z);
  return CAMPAIGN_ROOM_BY_ID[id];
}

export function getRoomAt(x: number, z: number, y = 0): RoomId {
  const cid = getCampaignRoomAt(x, y, z);
  return CAMPAIGN_TO_CORE_ROOM[cid] ?? 'grand_hall';
}

export function getCeilingAt(x: number, z: number, y = 0): number {
  return getCampaignCeilingAt(x, y, z);
}

/** Unified 3-floor doors sourced 1:1 from canonical Blackwood Manor (B1 / F1 / F2) */
export const DOOR_SPECS: DoorSpec[] = CAMPAIGN_DOORS.map((d) => ({
  id: d.id,
  label: d.label,
  x: d.x,
  y: d.y,
  z: d.z,
  floor: d.floor,
  width: d.width,
  height: d.height,
  axis: d.axis,
  defaultOpen: d.defaultOpen,
  requiresUnlock: d.id === 'c_door_archive_b1' ? 'archive' : undefined,
  secret: d.secret,
}));

export const COUNCIL_SEATS: SeatSpec[] = (() => {
  const cx = 0;
  const cz = -16;
  const rx = 4.35;
  const rz = 2.95;
  const seats: SeatSpec[] = [];
  for (let i = 0; i < 10; i++) {
    const angle = -Math.PI / 2 + (i / 10) * Math.PI * 2;
    const x = cx + Math.cos(angle) * rx;
    const z = cz + Math.sin(angle) * rz;
    const yaw = Math.atan2(cx - x, cz - z);
    seats.push({
      index: i,
      x: Number(x.toFixed(2)),
      y: 0,
      z: Number(z.toFixed(2)),
      yaw: Number(yaw.toFixed(3)),
      isChairman: i === 0,
    });
  }
  return seats;
})();

/** Spawn positions inside Grand Entrance foyer facing North (-Z, yaw = PI) toward Central Hall */
export const SPAWN_POINTS: Array<{ x: number; z: number; yaw: number }> = [
  { x: 0.0, z: 14.8, yaw: Math.PI },
  { x: -2.2, z: 15.0, yaw: Math.PI },
  { x: 2.2, z: 15.0, yaw: Math.PI },
  { x: -3.8, z: 14.2, yaw: Math.PI },
  { x: 3.4, z: 14.6, yaw: Math.PI },
  { x: -3.4, z: 12.2, yaw: Math.PI },
  { x: -1.6, z: 12.0, yaw: Math.PI },
  { x: 0.0, z: 11.8, yaw: Math.PI },
  { x: 1.6, z: 12.0, yaw: Math.PI },
  { x: 3.2, z: 12.2, yaw: Math.PI },
];

export const INTERACTABLES: InteractableSpec[] = [
  // F1 Ground Estate
  { id: 'council_bell', roomId: 'council_room', floor: 0, label: 'Ballroom Gavel', hint: 'Call a Circle Meeting', x: 0, y: 1.0, z: -16.0, radius: 3.8, kind: 'meeting_bell' },
  { id: 'chairmans_safe', roomId: 'chairmans_office', floor: 0, label: 'Study Wall Safe', hint: 'Inspect confidential documents', x: -22.4, y: 1.2, z: -15.5, radius: 2.9, kind: 'safe' },
  { id: 'chairmans_desk', roomId: 'chairmans_office', floor: 0, label: 'Study Executive Desk', hint: 'Review executive directives', x: -16.5, y: 1.0, z: -15.5, radius: 3.1, kind: 'desk' },
  { id: 'library_archive_desk', roomId: 'library', floor: 0, label: 'Reading Table', hint: 'Examine archival records', x: -16.0, y: 1.1, z: -1.5, radius: 3.0, kind: 'document' },
  { id: 'library_secret_stack', roomId: 'library', floor: 0, label: 'Bookcase B-4', hint: 'Search hidden compartments', x: -22.2, y: 1.4, z: -3.0, radius: 2.9, kind: 'evidence' },
  { id: 'financial_terminal', roomId: 'financial_office', floor: 0, label: 'Security Monitor Desk', hint: 'Verify financial continuity', x: 0, y: 1.1, z: -27.5, radius: 3.2, kind: 'terminal' },
  { id: 'financial_cabinet', roomId: 'financial_office', floor: 0, label: 'Audit Vault Cabinet', hint: 'Inspect transaction records', x: 5.5, y: 1.2, z: -27.5, radius: 2.9, kind: 'document' },
  { id: 'lounge_dossier_table', roomId: 'private_lounge', floor: 0, label: 'Lounge Coffee Table', hint: 'Private parlour rendezvous', x: -16.0, y: 0.7, z: 11.5, radius: 3.0, kind: 'seat_cluster' },
  { id: 'dining_credenza', roomId: 'dining_hall', floor: 0, label: 'Banquet Credenza', hint: 'Inspect council invitation list', x: 16.0, y: 1.0, z: 11.5, radius: 3.2, kind: 'document' },
  { id: 'reception_logbook', roomId: 'entrance', floor: 0, label: 'Concierge Desk', hint: 'View guest arrival ledger', x: 3.4, y: 1.0, z: 14.0, radius: 2.9, kind: 'desk' },
  { id: 'kitchen_breaker', roomId: 'kitchen', floor: 0, label: 'Service Breaker & Pantry', hint: 'Inspect catering security fuse box', x: 16.0, y: 1.1, z: -1.5, radius: 3.2, kind: 'sabotage' },
  { id: 'garden_fountain', roomId: 'garden', floor: 0, label: 'Conservatory Fountain', hint: 'Quiet indoor rendezvous', x: 0, y: 1.0, z: 24.5, radius: 4.0, kind: 'fountain' },

  // B1 Underground Lab & Archive Vault (accessible via Stairs or Elevators!)
  { id: 'ops_dashboard', roomId: 'operations_room', floor: -1, label: 'Cryo Lab Terminal', hint: 'Access underground laboratory systems', x: -14.0, y: -FLOOR_HEIGHT + 1.2, z: 2.0, radius: 3.2, kind: 'terminal' },
  { id: 'ops_sabotage_relay', roomId: 'operations_room', floor: -1, label: 'Lab Relay Console', hint: 'Adjust subterranean routing controls', x: -14.0, y: -FLOOR_HEIGHT + 1.1, z: -5.5, radius: 3.0, kind: 'sabotage' },
  { id: 'archive_vault_core', roomId: 'basement_archive', floor: -1, label: 'Master Archive Core', hint: 'Access restricted Circle records', x: -6.5, y: -FLOOR_HEIGHT + 1.2, z: -21.0, radius: 3.2, kind: 'archive' },
  { id: 'archive_exposure_uplink', roomId: 'basement_archive', floor: -1, label: 'Encrypted Uplink Node', hint: 'Initiate final transmission', x: -11.5, y: -FLOOR_HEIGHT + 1.2, z: -21.0, radius: 3.0, kind: 'archive' },
  { id: 'archive_lockdown_panel', roomId: 'basement_archive', floor: -1, label: 'Security Seal Panel', hint: 'Reinforce archive protection', x: -1.5, y: -FLOOR_HEIGHT + 1.2, z: -21.0, radius: 3.0, kind: 'safe' },
];

export interface WallSegment {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  height: number;
  thickness?: number;
  openings?: Array<{ at: number; width: number; height: number; doorId?: string; secret?: boolean }>;
  exterior?: boolean;
  secretWall?: boolean;
  windowWall?: boolean;
}

const WALL_T = 0.42;

/**
 * Full-height enclosed interior mansion walls shared 1:1 between 3D mesh generation,
 * player collision, and third-person camera raycast pull-in.
 */
export const WALL_SEGMENTS: WallSegment[] = [
  // ================= CENTRAL SPINE =================
  { x1: -8, z1: 17, x2: 8, z2: 17, height: 4.5, openings: [{ at: 8, width: 4.4, height: 3.3, doorId: 'door_entrance_garden' }] },
  { x1: -8, z1: 10, x2: 8, z2: 10, height: 4.8, openings: [{ at: 8, width: 7.0, height: 3.8 }] },
  { x1: -8, z1: 10, x2: -8, z2: 17, height: 4.5, openings: [{ at: 3.5, width: 3.2, height: 3.3 }] },
  { x1: 8, z1: 10, x2: 8, z2: 17, height: 4.5, openings: [{ at: 3.5, width: 3.2, height: 3.3 }] },

  { x1: -8, z1: -7, x2: 8, z2: -7, height: 5.2, openings: [{ at: 8, width: 6.4, height: 4.0 }] },
  {
    x1: -8,
    z1: -7,
    x2: -8,
    z2: 10,
    height: 5.2,
    openings: [
      { at: 6.0, width: 3.4, height: 3.2, doorId: 'door_hall_lounge' },
      { at: 12.5, width: 3.4, height: 3.2, doorId: 'door_hall_library' },
    ],
  },
  {
    x1: 8,
    z1: -7,
    x2: 8,
    z2: 10,
    height: 5.2,
    openings: [
      { at: 6.0, width: 3.4, height: 3.2, doorId: 'door_hall_financial' },
      { at: 12.5, width: 3.4, height: 3.2, doorId: 'door_hall_dining' },
    ],
  },

  // Ballroom (Council Chamber)
  { x1: -8, z1: -10, x2: 8, z2: -10, height: 5.2, openings: [{ at: 8, width: 6.4, height: 3.6, doorId: 'door_council_main' }] },
  {
    x1: -8,
    z1: -22,
    x2: 8,
    z2: -22,
    height: 5.2,
    openings: [
      { at: 3.5, width: 3.0, height: 3.2, doorId: 'door_archive_vault' },
      { at: 12.5, width: 3.0, height: 3.2, doorId: 'door_council_security' },
    ],
  },
  { x1: -8, z1: -22, x2: -8, z2: -10, height: 5.2, openings: [{ at: 6, width: 3.2, height: 3.2, doorId: 'door_council_chairman' }] },
  { x1: 8, z1: -22, x2: 8, z2: -10, height: 5.2, openings: [{ at: 6, width: 3.2, height: 3.2, doorId: 'door_council_ops' }] },

  // ================= NORTH ROOMS (ARCHIVE VAULT & SECURITY ROOM) =================
  { x1: -11, z1: -29, x2: 11, z2: -29, height: 4.0, exterior: true },
  { x1: 0, z1: -29, x2: 0, z2: -22, height: 4.0, openings: [{ at: 3.5, width: 2.8, height: 3.1 }] },
  { x1: -11, z1: -29, x2: -11, z2: -22, height: 4.0, openings: [{ at: 4.8, width: 2.4, height: 2.9, doorId: 'door_secret_vault', secret: true }] },
  { x1: 11, z1: -29, x2: 11, z2: -22, height: 4.0, openings: [{ at: 4.8, width: 2.4, height: 2.9, doorId: 'door_secret_security', secret: true }] },

  // ================= WEST WING (LOUNGE, LIBRARY, PRIVATE STUDY) =================
  { x1: -11, z1: 5, x2: -11, z2: 17, height: 4.1, openings: [{ at: 6, width: 3.2, height: 3.2 }] },
  { x1: -11, z1: -7, x2: -11, z2: 5, height: 4.1, openings: [{ at: 6, width: 3.2, height: 3.2 }] },
  { x1: -11, z1: -22, x2: -11, z2: -7, height: 4.1, openings: [{ at: 7, width: 3.2, height: 3.2 }] },

  { x1: -24, z1: 5, x2: -24, z2: 17, height: 4.1, exterior: true, openings: [{ at: 6, width: 2.6, height: 2.9, doorId: 'door_secret_lounge', secret: true }] },
  { x1: -24, z1: -7, x2: -24, z2: 5, height: 4.1, exterior: true, openings: [{ at: 6, width: 2.6, height: 2.9, doorId: 'door_secret_library', secret: true }] },
  { x1: -24, z1: -22, x2: -24, z2: -7, height: 4.1, exterior: true, openings: [{ at: 7, width: 2.6, height: 2.9, doorId: 'door_secret_study_w', secret: true }] },

  { x1: -24, z1: 17, x2: -11, z2: 17, height: 4.1, openings: [{ at: 6.5, width: 3.0, height: 3.1, doorId: 'door_lounge_garden' }] },
  { x1: -24, z1: 5, x2: -11, z2: 5, height: 4.1, openings: [{ at: 6.5, width: 3.2, height: 3.1, doorId: 'door_library_lounge' }] },
  { x1: -24, z1: -7, x2: -11, z2: -7, height: 4.1, openings: [{ at: 6.5, width: 3.2, height: 3.1, doorId: 'door_lounge_chairman' }] },
  { x1: -24, z1: -22, x2: -11, z2: -22, height: 4.1, exterior: true, openings: [{ at: 6.5, width: 2.6, height: 2.9, doorId: 'door_secret_study_n', secret: true }] },

  // ================= EAST WING (DINING ROOM, KITCHEN, LABORATORY) =================
  { x1: 11, z1: 5, x2: 11, z2: 17, height: 4.1, openings: [{ at: 6, width: 3.2, height: 3.2 }] },
  { x1: 11, z1: -7, x2: 11, z2: 5, height: 4.1, openings: [{ at: 6, width: 3.2, height: 3.2 }] },
  { x1: 11, z1: -22, x2: 11, z2: -7, height: 4.1, openings: [{ at: 7, width: 3.2, height: 3.2 }] },

  { x1: 24, z1: 5, x2: 24, z2: 17, height: 4.1, exterior: true, openings: [{ at: 6, width: 2.6, height: 2.9, doorId: 'door_secret_dining', secret: true }] },
  { x1: 24, z1: -7, x2: 24, z2: 5, height: 4.1, exterior: true, openings: [{ at: 6, width: 2.6, height: 2.9, doorId: 'door_secret_kitchen', secret: true }] },
  { x1: 24, z1: -22, x2: 24, z2: -7, height: 4.1, exterior: true, openings: [{ at: 7, width: 2.6, height: 2.9, doorId: 'door_secret_lab_e', secret: true }] },

  { x1: 11, z1: 17, x2: 24, z2: 17, height: 4.1, openings: [{ at: 6.5, width: 3.0, height: 3.1, doorId: 'door_dining_garden' }] },
  { x1: 11, z1: 5, x2: 24, z2: 5, height: 4.1, openings: [{ at: 6.5, width: 3.2, height: 3.1, doorId: 'door_dining_financial' }] },
  { x1: 11, z1: -7, x2: 24, z2: -7, height: 4.1, openings: [{ at: 6.5, width: 3.2, height: 3.1, doorId: 'door_financial_ops' }] },
  { x1: 11, z1: -22, x2: 24, z2: -22, height: 4.1, exterior: true, openings: [{ at: 6.5, width: 2.6, height: 2.9, doorId: 'door_secret_lab_n', secret: true }] },

  // ================= SECRET PASSAGEWAY OUTER ENCLOSURE (FULL HEIGHT) =================
  { x1: -27, z1: -26, x2: -27, z2: 14, height: 3.6, exterior: true, secretWall: true },
  { x1: -27, z1: 14, x2: -24, z2: 14, height: 3.6, exterior: true, secretWall: true },
  { x1: -27, z1: -26, x2: -11, z2: -26, height: 3.6, exterior: true, secretWall: true },
  { x1: 27, z1: -26, x2: 27, z2: 14, height: 3.6, exterior: true, secretWall: true },
  { x1: 24, z1: 14, x2: 27, z2: 14, height: 3.6, exterior: true, secretWall: true },
  { x1: 11, z1: -26, x2: 27, z2: -26, height: 3.6, exterior: true, secretWall: true },

  // ================= ENCLOSED WINTER CONSERVATORY PERIMETER (FULL HEIGHT) =================
  { x1: -24, z1: 26.5, x2: 24, z2: 26.5, height: 4.6, exterior: true, windowWall: true },
  { x1: -24, z1: 17, x2: -24, z2: 26.5, height: 4.6, exterior: true, windowWall: true },
  { x1: 24, z1: 17, x2: 24, z2: 26.5, height: 4.6, exterior: true, windowWall: true },
];

export const FURNITURE_COLLIDERS: AABB[] = [
  { id: 'col_reception', minX: 4.1, maxX: 6.3, minZ: 12.6, maxZ: 14.6, height: 1.2 },
  { id: 'col_council_table', minX: -2.65, maxX: 2.65, minZ: -17.65, maxZ: -14.35, height: 0.9 },
  { id: 'col_lounge_table', minX: -19.0, maxX: -16.0, minZ: 10.3, maxZ: 12.1, height: 0.7 },
  { id: 'col_lib_table', minX: -19.1, maxX: -15.9, minZ: -2.2, maxZ: 0.2, height: 0.9 },
  { id: 'col_chairman_desk', minX: -19.6, maxX: -15.4, minZ: -15.7, maxZ: -13.9, height: 0.9 },
  { id: 'col_chairman_safe', minX: -23.4, maxX: -21.8, minZ: -20.0, maxZ: -18.4, height: 1.8 },
  { id: 'col_dining_table', minX: 15.1, maxX: 19.9, minZ: 9.7, maxZ: 12.3, height: 0.9 },
  { id: 'col_kitchen_island', minX: 15.4, maxX: 19.6, minZ: -1.9, maxZ: -0.1, height: 1.0 },
  { id: 'col_lab_cryo', minX: 13.6, maxX: 21.4, minZ: -21.1, maxZ: -19.1, height: 2.5 },
  { id: 'col_lab_console', minX: 21.0, maxX: 22.8, minZ: -13.2, maxZ: -9.8, height: 1.6 },
  { id: 'col_fin_desk', minX: 3.3, maxX: 7.7, minZ: -27.8, maxZ: -25.8, height: 1.1 },
  { id: 'col_archive_core', minX: -6.8, maxX: -4.2, minZ: -28.0, maxZ: -25.6, height: 2.3 },
  { id: 'col_fountain', minX: -2.4, maxX: 2.4, minZ: 19.6, maxZ: 24.4, height: 1.4 },
];

export function buildStaticWallColliders(): AABB[] {
  const out: AABB[] = [];
  for (const w of WALL_SEGMENTS) {
    const t = (w.thickness ?? WALL_T) * 0.5;
    const isHorizontal = Math.abs(w.z2 - w.z1) < 0.001;
    const len = isHorizontal ? Math.abs(w.x2 - w.x1) : Math.abs(w.z2 - w.z1);
    const start = isHorizontal ? Math.min(w.x1, w.x2) : Math.min(w.z1, w.z2);
    const openings = [...(w.openings ?? [])].sort((a, b) => a.at - b.at);
    let cursor = 0;
    for (const op of openings) {
      const opStart = op.at - op.width * 0.5;
      const opEnd = op.at + op.width * 0.5;
      if (opStart > cursor + 0.05) {
        if (isHorizontal) {
          out.push({ minX: start + cursor, maxX: start + opStart, minZ: w.z1 - t, maxZ: w.z1 + t, height: w.height });
        } else {
          out.push({ minX: w.x1 - t, maxX: w.x1 + t, minZ: start + cursor, maxZ: start + opStart, height: w.height });
        }
      }
      if (op.doorId) {
        if (isHorizontal) {
          out.push({ minX: start + opStart, maxX: start + opEnd, minZ: w.z1 - t * 0.7, maxZ: w.z1 + t * 0.7, doorId: op.doorId, height: op.height });
        } else {
          out.push({ minX: w.x1 - t * 0.7, maxX: w.x1 + t * 0.7, minZ: start + opStart, maxZ: start + opEnd, doorId: op.doorId, height: op.height });
        }
      }
      cursor = opEnd;
    }
    if (len > cursor + 0.05) {
      if (isHorizontal) {
        out.push({ minX: start + cursor, maxX: start + len, minZ: w.z1 - t, maxZ: w.z1 + t, height: w.height });
      } else {
        out.push({ minX: w.x1 - t, maxX: w.x1 + t, minZ: start + cursor, maxZ: start + len, height: w.height });
      }
    }
  }
  return out;
}

export const STATIC_WALL_COLLIDERS: AABB[] = buildStaticWallColliders();
export const ALL_STATIC_COLLIDERS: AABB[] = [...STATIC_WALL_COLLIDERS, ...FURNITURE_COLLIDERS];

export function resolveCircleAABBCollision(
  x: number,
  z: number,
  radius: number,
  closedDoorIds: Set<string>,
  y = 0
): { x: number; z: number } {
  return resolveMultiFloorCollision(x, y, z, radius, closedDoorIds);
}

/**
 * Analytical zero-allocation 3D raycast against all 3-floor architectural wall & closed-door AABBs
 * so the third-person camera pulls forward cleanly and bullets occlude across floors and walls.
 */
export function raycastEnvironment(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  maxDist: number,
  closedDoorIds: Set<string>
): number {
  return raycastMultiFloor(ox, oy, oz, dx, dy, dz, maxDist, closedDoorIds);
}

export const CIRCLE_MISSIONS: MissionDefinition[] = [
  {
    id: 'c_secure_docs',
    code: 'C-01',
    faction: 'circle',
    title: 'The Black Ledger',
    description: 'Crack the Study wall safe, retrieve the Cartel Black Ledger, and lock it in the Master Archive.',
    roomId: 'chairmans_office',
    interactableId: 'chairmans_safe',
    stage: 1,
    durationMs: 2200,
    shared: false,
    type: 'secure',
    steps: [
      { id: 'c01_1', label: 'Crack Study Wall Safe', detail: 'Dial the mechanical tumbler on the Private Study safe.', actionType: 'lockpick', roomId: 'chairmans_office', interactableId: 'chairmans_safe', durationMs: 2000 },
      { id: 'c01_2', label: 'Collect Signed Ledger', detail: 'Grab the courier ledger from the Study Executive Desk.', actionType: 'collect', roomId: 'chairmans_office', interactableId: 'chairmans_desk', durationMs: 1400 },
      { id: 'c01_3', label: 'Seal in Master Archive', detail: 'Lock the Black Ledger inside the Archive Vault Core.', actionType: 'deliver', roomId: 'basement_archive', interactableId: 'archive_vault_core', durationMs: 1800 },
    ],
  },
  {
    id: 'c_financial_continuity',
    code: 'C-02',
    faction: 'circle',
    title: 'Syndicate Money Trail',
    description: 'Scrub offshore bank logs, collect the encrypted cold key, and hand off the clean manifest.',
    roomId: 'financial_office',
    interactableId: 'financial_terminal',
    stage: 1,
    durationMs: 2200,
    shared: false,
    type: 'verify',
    steps: [
      { id: 'c02_1', label: 'Purge Security Logs', detail: 'Override camera telemetry at the Security Monitor Desk.', actionType: 'hack', roomId: 'financial_office', interactableId: 'financial_terminal', durationMs: 2000 },
      { id: 'c02_2', label: 'Pull Offshore Cold Key', detail: 'Retrieve the cipher drive from the Audit Vault Cabinet.', actionType: 'collect', roomId: 'financial_office', interactableId: 'financial_cabinet', durationMs: 1500 },
      { id: 'c02_3', label: 'Stow Clean Manifest', detail: 'Drop the sanitized ledger at the Grand Entrance Concierge Desk.', actionType: 'deliver', roomId: 'entrance', interactableId: 'reception_logbook', durationMs: 1600 },
    ],
  },
  {
    id: 'c_protect_archive',
    code: 'C-03',
    faction: 'circle',
    title: 'Silence the Informant',
    description: 'Seize the leaked informant dossier in the Library and burn the uplink firewall.',
    roomId: 'library',
    interactableId: 'library_archive_desk',
    stage: 1,
    durationMs: 2000,
    shared: true,
    type: 'secure',
    steps: [
      { id: 'c03_1', label: 'Seize Informant Dossier', detail: 'Collect marked witness pages from the Library Reading Table.', actionType: 'collect', roomId: 'library', interactableId: 'library_archive_desk', durationMs: 1500 },
      { id: 'c03_2', label: 'Scramble Relay Firewall', detail: 'Lock down the Encrypted Uplink Node in the Archive Vault.', actionType: 'hack', roomId: 'basement_archive', interactableId: 'archive_exposure_uplink', durationMs: 2100 },
    ],
  },
  {
    id: 'c_maintain_control',
    code: 'C-04',
    faction: 'circle',
    title: 'Cold Storage Payoff',
    description: 'Stabilize the Cryo Lab servers and secure the estate relay breaker.',
    roomId: 'operations_room',
    interactableId: 'ops_dashboard',
    stage: 1,
    durationMs: 2200,
    shared: false,
    type: 'verify',
    steps: [
      { id: 'c04_1', label: 'Decrypt Lab Containment', detail: 'Authenticate Circle clearance on the Cryo Lab Terminal.', actionType: 'hack', roomId: 'operations_room', interactableId: 'ops_dashboard', durationMs: 2000 },
      { id: 'c04_2', label: 'Lock Relay Switchgear', detail: 'Bypass auxiliary taps at the Lab Relay Console.', actionType: 'lockpick', roomId: 'operations_room', interactableId: 'ops_sabotage_relay', durationMs: 1700 },
    ],
  },
  {
    id: 'c_verify_internal',
    code: 'C-05',
    faction: 'circle',
    title: 'Capo Bribe Courier',
    description: 'Pick up unmarked bearer bonds in the Dining Room, stage them in the Lounge, and seal the Ballroom.',
    roomId: 'dining_hall',
    interactableId: 'dining_credenza',
    stage: 1,
    durationMs: 2200,
    shared: false,
    type: 'investigate',
    steps: [
      { id: 'c05_1', label: 'Pick Up Bearer Case', detail: 'Take the locked diplomatic pouch from the Banquet Credenza.', actionType: 'collect', roomId: 'dining_hall', interactableId: 'dining_credenza', durationMs: 1500 },
      { id: 'c05_2', label: 'Stage Parlour Payoff', detail: 'Leave the pouch beneath the Lounge Coffee Table.', actionType: 'deliver', roomId: 'private_lounge', interactableId: 'lounge_dossier_table', durationMs: 1700 },
    ],
  },
  {
    id: 'c_secure_council',
    code: 'C-06',
    faction: 'circle',
    title: 'Cartel Lockdown Protocol',
    description: 'Engage final vault deadbolts and seal Blackwood Manor against exposure.',
    roomId: 'basement_archive',
    interactableId: 'archive_lockdown_panel',
    stage: 2,
    durationMs: 2600,
    shared: true,
    type: 'final',
    steps: [
      { id: 'c06_1', label: 'Arm Vault Security Seal', detail: 'Engage the deadbolt sequence on the Archive Security Seal Panel.', actionType: 'lockpick', roomId: 'basement_archive', interactableId: 'archive_lockdown_panel', durationMs: 2200 },
      { id: 'c06_2', label: 'Ratify Council Mandate', detail: 'Stamp the final Circle mandate at the Ballroom Gavel.', actionType: 'deliver', roomId: 'council_room', interactableId: 'council_bell', durationMs: 1600 },
    ],
  },
];

export const RESISTANCE_MISSIONS: MissionDefinition[] = [
  {
    id: 'r_collect_evidence',
    code: 'R-01',
    faction: 'resistance',
    title: 'Operation Wiretap',
    description: 'Crack Bookcase B-4 for a covert transmitter, fetch Parlor keys, and bug the Chairman’s Desk.',
    roomId: 'library',
    interactableId: 'library_secret_stack',
    stage: 1,
    durationMs: 2200,
    shared: true,
    type: 'investigate',
    steps: [
      { id: 'r01_1', label: 'Crack Bookcase B-4 Cache', detail: 'Pick the concealed latch inside Bookcase B-4.', actionType: 'lockpick', roomId: 'library', interactableId: 'library_secret_stack', durationMs: 1900 },
      { id: 'r01_2', label: 'Collect Parlor Transmitter', detail: 'Retrieve the micro-transceiver from the Lounge Coffee Table.', actionType: 'collect', roomId: 'private_lounge', interactableId: 'lounge_dossier_table', durationMs: 1500 },
      { id: 'r01_3', label: 'Plant Desk Wiretap', detail: 'Wire the live bug underneath the Study Executive Desk.', actionType: 'sabotage', roomId: 'chairmans_office', interactableId: 'chairmans_desk', durationMs: 2100 },
    ],
  },
  {
    id: 'r_investigate_archive',
    code: 'R-02',
    faction: 'resistance',
    title: 'Shadow Syndicate Vault',
    description: 'Break into the Audit Cabinet, hijack Security monitors, and stash evidence at the Fountain.',
    roomId: 'financial_office',
    interactableId: 'financial_cabinet',
    stage: 1,
    durationMs: 2200,
    shared: true,
    type: 'investigate',
    steps: [
      { id: 'r02_1', label: 'Pick Audit Cabinet Lock', detail: 'Bypass the brass lock on the Audit Vault Cabinet.', actionType: 'lockpick', roomId: 'financial_office', interactableId: 'financial_cabinet', durationMs: 1900 },
      { id: 'r02_2', label: 'Hijack Security Feeds', detail: 'Clone Cartel surveillance keys at the Security Monitor Desk.', actionType: 'hack', roomId: 'financial_office', interactableId: 'financial_terminal', durationMs: 2000 },
      { id: 'r02_3', label: 'Drop Film at Fountain', detail: 'Hide the cloned evidence reel by the Conservatory Fountain.', actionType: 'deliver', roomId: 'garden', interactableId: 'garden_fountain', durationMs: 1500 },
    ],
  },
  {
    id: 'r_disrupt_ops',
    code: 'R-03',
    faction: 'resistance',
    title: 'Blackout & Sabotage',
    description: 'Cut the Kitchen power bus, short the Lab Relay Console, and wipe Cryo Lab logs.',
    roomId: 'operations_room',
    interactableId: 'ops_sabotage_relay',
    stage: 1,
    durationMs: 2200,
    shared: true,
    type: 'disrupt',
    steps: [
      { id: 'r03_1', label: 'Cut Catering Breaker', detail: 'Trip the main East Wing fuse inside the Kitchen Pantry.', actionType: 'sabotage', roomId: 'kitchen', interactableId: 'kitchen_breaker', durationMs: 1800 },
      { id: 'r03_2', label: 'Overload Lab Relay', detail: 'Jumper the Lab Relay Console to mask Resistance traffic.', actionType: 'sabotage', roomId: 'operations_room', interactableId: 'ops_sabotage_relay', durationMs: 1900 },
      { id: 'r03_3', label: 'Purge Biometric Logs', detail: 'Scramble access records on the Cryo Lab Terminal.', actionType: 'hack', roomId: 'operations_room', interactableId: 'ops_dashboard', durationMs: 2000 },
    ],
  },
  {
    id: 'r_establish_connections',
    code: 'R-04',
    faction: 'resistance',
    title: 'Turncoat Recruitment',
    description: 'Approach an Independent guest and extend a confidential offer to flip sides.',
    roomId: 'private_lounge',
    interactableId: 'lounge_dossier_table',
    stage: 1,
    durationMs: 0,
    shared: true,
    type: 'recruit',
    steps: [
      { id: 'r04_1', label: 'Recruit an Independent', detail: 'Open the Guests panel to privately recruit a known Independent.', actionType: 'deliver', roomId: 'private_lounge', interactableId: 'lounge_dossier_table', durationMs: 1200 },
    ],
  },
  {
    id: 'r_prepare_exposure',
    code: 'R-05',
    faction: 'resistance',
    title: 'The Vault Heist',
    description: 'Lift the Chairman’s vault cipher from the Study safe and extract the Cartel Master Archive.',
    roomId: 'basement_archive',
    interactableId: 'archive_vault_core',
    stage: 2,
    durationMs: 2400,
    shared: true,
    type: 'investigate',
    steps: [
      { id: 'r05_1', label: 'Steal Safe Cipher Key', detail: 'Crack the Study Wall Safe for the Vault master key.', actionType: 'lockpick', roomId: 'chairmans_office', interactableId: 'chairmans_safe', durationMs: 2000 },
      { id: 'r05_2', label: 'Extract Master Dossier', detail: 'Download every Cartel transaction from the Master Archive Core.', actionType: 'hack', roomId: 'basement_archive', interactableId: 'archive_vault_core', durationMs: 2400 },
    ],
  },
  {
    id: 'r_final_operation',
    code: 'R-06',
    faction: 'resistance',
    title: 'Broadcast the Betrayal',
    description: 'Grab the satellite transponder at the Conservatory Fountain and transmit the exposure package.',
    roomId: 'basement_archive',
    interactableId: 'archive_exposure_uplink',
    stage: 3,
    durationMs: 2600,
    shared: true,
    type: 'final',
    steps: [
      { id: 'r06_1', label: 'Collect Storm Transponder', detail: 'Recover the concealed uplink dish at the Conservatory Fountain.', actionType: 'collect', roomId: 'garden', interactableId: 'garden_fountain', durationMs: 1600 },
      { id: 'r06_2', label: 'Upload Exposure Package', detail: 'Broadcast the full Cartel dossier from the Encrypted Uplink Node.', actionType: 'hack', roomId: 'basement_archive', interactableId: 'archive_exposure_uplink', durationMs: 2600 },
    ],
  },
];

export const INDEPENDENT_MISSIONS: MissionDefinition[] = [
  {
    id: 'i_ghost_courier',
    code: 'F-01',
    faction: 'independent',
    title: 'Ghost Courier Contract',
    description: 'Smuggle an unmarked diamond parcel from the Conservatory dead drop to the West Parlour.',
    roomId: 'garden',
    interactableId: 'garden_fountain',
    stage: 1,
    durationMs: 2000,
    shared: false,
    type: 'contract',
    steps: [
      { id: 'i01_1', label: 'Recover Fountain Dead Drop', detail: 'Retrieve the waterproof contraband tube from the Conservatory Fountain.', actionType: 'collect', roomId: 'garden', interactableId: 'garden_fountain', durationMs: 1600 },
      { id: 'i01_2', label: 'Collect Forged Seals', detail: 'Pick up customs stamps behind the Banquet Credenza.', actionType: 'collect', roomId: 'dining_hall', interactableId: 'dining_credenza', durationMs: 1500 },
      { id: 'i01_3', label: 'Deliver Contraband Drop', detail: 'Stow the parcel beneath the Lounge Coffee Table.', actionType: 'deliver', roomId: 'private_lounge', interactableId: 'lounge_dossier_table', durationMs: 1700 },
    ],
  },
  {
    id: 'i_brokered_blackmail',
    code: 'F-02',
    faction: 'independent',
    title: 'Brokered Blackmail',
    description: 'Assemble leverage on both factions from the Library stacks and deposit a blind copy at Reception.',
    roomId: 'library',
    interactableId: 'library_archive_desk',
    stage: 1,
    durationMs: 2000,
    shared: false,
    type: 'contract',
    steps: [
      { id: 'i02_1', label: 'Copy Guest Ledger', detail: 'Lift private bank routing slips from the Library Reading Table.', actionType: 'collect', roomId: 'library', interactableId: 'library_archive_desk', durationMs: 1500 },
      { id: 'i02_2', label: 'Crack Secret File B-4', detail: 'Open the hollow volume inside Bookcase B-4.', actionType: 'lockpick', roomId: 'library', interactableId: 'library_secret_stack', durationMs: 1900 },
      { id: 'i02_3', label: 'Drop Sealed Envelope', detail: 'Slip the blackmail binder into the Concierge Desk.', actionType: 'deliver', roomId: 'entrance', interactableId: 'reception_logbook', durationMs: 1500 },
    ],
  },
  {
    id: 'i_vault_skimming',
    code: 'F-03',
    faction: 'independent',
    title: 'Skim the Syndicate',
    description: 'Loop the security cameras, crack the Chairman’s wall safe, and launder chips via the Lab console.',
    roomId: 'financial_office',
    interactableId: 'financial_terminal',
    stage: 1,
    durationMs: 2200,
    shared: false,
    type: 'contract',
    steps: [
      { id: 'i03_1', label: 'Loop Hallway Cameras', detail: 'Inject a 90-second video loop at the Security Monitor Desk.', actionType: 'hack', roomId: 'financial_office', interactableId: 'financial_terminal', durationMs: 1900 },
      { id: 'i03_2', label: 'Skim Wall Safe Cash', detail: 'Crack the Study Wall Safe for untraceable syndicate cash.', actionType: 'lockpick', roomId: 'chairmans_office', interactableId: 'chairmans_safe', durationMs: 2100 },
      { id: 'i03_3', label: 'Route Bearer Chips', detail: 'Mask the transaction through the Lab Relay Console.', actionType: 'hack', roomId: 'operations_room', interactableId: 'ops_sabotage_relay', durationMs: 1800 },
    ],
  },
  {
    id: 'i_storm_alibi',
    code: 'F-04',
    faction: 'independent',
    title: 'Storm-Night Contingency',
    description: 'Sabotage the Pantry exit alarm and forge your Council alibi before dawn.',
    roomId: 'kitchen',
    interactableId: 'kitchen_breaker',
    stage: 2,
    durationMs: 2200,
    shared: false,
    type: 'contract',
    steps: [
      { id: 'i04_1', label: 'Disable Pantry Exit Alarm', detail: 'Clip the perimeter sensor line at the Kitchen Service Breaker.', actionType: 'sabotage', roomId: 'kitchen', interactableId: 'kitchen_breaker', durationMs: 1800 },
      { id: 'i04_2', label: 'File Council Alibi', detail: 'Leave your clean departure seal beside the Ballroom Gavel.', actionType: 'deliver', roomId: 'council_room', interactableId: 'council_bell', durationMs: 1600 },
    ],
  },
];

