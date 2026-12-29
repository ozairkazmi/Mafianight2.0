/**
 * Multi-Floor Enclosed Luxury Mansion Layout ("Blackwood Manor")
 * 100% enclosed across 3 vertical levels (B1 Basement, F1 Main Mansion, F2 Penthouse Suites).
 * Zero open world, zero outdoor maps — every room is connected via corridors,
 * walkable grand staircases, secret passages, and operating private elevators.
 */

export type FloorIndex = -1 | 0 | 1;

export type CampaignRoomId =
  | 'entrance'
  | 'grand_hall'
  | 'council_room'
  | 'private_lounge'
  | 'library'
  | 'chairmans_office'
  | 'dining_hall'
  | 'kitchen'
  | 'financial_office'
  | 'garden'
  | 'cinema'
  | 'indoor_pool'
  | 'guest_bath_f1'
  | 'secret_passage'
  | 'upper_mezzanine'
  | 'master_suite'
  | 'vip_bedrooms'
  | 'luxury_bathroom'
  | 'secret_attic_vault'
  | 'underground_garage'
  | 'underground_lab'
  | 'basement_archive'
  | 'underground_passage';

export type LightingPreset =
  | 'gala_gold'
  | 'warm_suite'
  | 'pool_aqua'
  | 'cinema_noir'
  | 'lab_blue'
  | 'blackout'
  | 'red_alert'
  | 'climax_storm';

export interface CampaignRoomZone {
  id: CampaignRoomId;
  floor: FloorIndex;
  name: string;
  subtitle: string;
  sectorCode: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  floorY: number;
  ceilingY: number;
  lightingPreset: LightingPreset;
  accentHex: number;
}

export interface FloorWallAABB {
  id: string;
  floor: FloorIndex;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  minY: number;
  maxY: number;
  doorId?: string;
}

export interface StairZone {
  id: string;
  label: string;
  fromFloor: FloorIndex;
  toFloor: FloorIndex;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  /** Which coordinate increases height along the ramp */
  axis: 'z' | 'x';
  startCoord: number;
  endCoord: number;
  startY: number;
  endY: number;
}

export interface ElevatorShaftSpec {
  id: 'elevator_west' | 'elevator_east';
  label: string;
  x: number;
  z: number;
  width: number;
  depth: number;
  panelX: number;
  panelZ: number;
}

export interface CampaignDoorSpec {
  id: string;
  floor: FloorIndex;
  label: string;
  x: number;
  y: number;
  z: number;
  width: number;
  height: number;
  axis: 'x' | 'z';
  defaultOpen: boolean;
  secret?: boolean;
}

export interface CampaignInteractableSpec {
  id: string;
  floor: FloorIndex;
  roomId: CampaignRoomId;
  label: string;
  hint: string;
  x: number;
  y: number;
  z: number;
  radius: number;
  kind: 'dialogue' | 'evidence' | 'terminal' | 'breaker' | 'safe' | 'vault' | 'elevator' | 'secret_switch';
}

export interface DestructibleSpec {
  id: string;
  floor: FloorIndex;
  roomId: CampaignRoomId;
  label: string;
  kind: 'glass_vitrine' | 'wine_rack' | 'lab_cryo_glass' | 'glass_partition' | 'crystal_urn';
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  maxHp: number;
}

export const FLOOR_HEIGHT = 4.8;

export const FLOOR_BASE_Y: Record<FloorIndex, number> = {
  '-1': -FLOOR_HEIGHT,
  '0': 0,
  '1': FLOOR_HEIGHT,
};

export const FLOOR_LABELS: Record<FloorIndex, string> = {
  '-1': 'B1 · Underground & Garage',
  '0': 'F1 · Grand Estate',
  '1': 'F2 · Penthouse Suites',
};

export const CAMPAIGN_WORLD_BOUNDS = {
  minX: -34.0,
  maxX: 34.0,
  minZ: -31.0,
  maxZ: 31.0,
};

export const ELEVATOR_SHAFTS: ElevatorShaftSpec[] = [
  {
    id: 'elevator_west',
    label: 'West Private Elevator',
    x: -9.6,
    z: 11.0,
    width: 2.6,
    depth: 2.6,
    panelX: -8.0,
    panelZ: 11.0,
  },
  {
    id: 'elevator_east',
    label: 'East Private Elevator',
    x: 9.6,
    z: 11.0,
    width: 2.6,
    depth: 2.6,
    panelX: 8.0,
    panelZ: 11.0,
  },
];

export const STAIR_ZONES: StairZone[] = [
  {
    id: 'stair_atrium_west',
    label: 'West Grand Staircase (F1 ↔ F2)',
    fromFloor: 0,
    toFloor: 1,
    minX: -7.7,
    maxX: -5.1,
    minZ: 1.4,
    maxZ: 9.4,
    axis: 'z',
    startCoord: 9.4,
    endCoord: 1.4,
    startY: 0,
    endY: FLOOR_HEIGHT,
  },
  {
    id: 'stair_atrium_east',
    label: 'East Grand Staircase (F1 ↔ F2)',
    fromFloor: 0,
    toFloor: 1,
    minX: 5.1,
    maxX: 7.7,
    minZ: 1.4,
    maxZ: 9.4,
    axis: 'z',
    startCoord: 9.4,
    endCoord: 1.4,
    startY: 0,
    endY: FLOOR_HEIGHT,
  },
  {
    id: 'stair_basement_west',
    label: 'Service Descent Stairwell (B1 ↔ F1)',
    fromFloor: -1,
    toFloor: 0,
    minX: -10.3,
    maxX: -7.9,
    minZ: -28.0,
    maxZ: -20.0,
    axis: 'z',
    startCoord: -28.0,
    endCoord: -20.0,
    startY: -FLOOR_HEIGHT,
    endY: 0,
  },
  {
    id: 'stair_garage_east',
    label: 'Garage Access Stairwell (B1 ↔ F1)',
    fromFloor: -1,
    toFloor: 0,
    minX: 7.9,
    maxX: 10.3,
    minZ: -28.0,
    maxZ: -20.0,
    axis: 'z',
    startCoord: -28.0,
    endCoord: -20.0,
    startY: -FLOOR_HEIGHT,
    endY: 0,
  },
];

export const CAMPAIGN_ROOMS: CampaignRoomZone[] = [
  // ==================== GROUND FLOOR (F1, y = 0) ====================
  {
    id: 'entrance',
    floor: 0,
    name: 'Grand Entrance',
    subtitle: 'Marble Reception Atrium',
    sectorCode: 'ENT',
    minX: -8,
    maxX: 8,
    minZ: 10,
    maxZ: 18,
    floorY: 0,
    ceilingY: 4.7,
    lightingPreset: 'gala_gold',
    accentHex: 0xf0be62,
  },
  {
    id: 'grand_hall',
    floor: 0,
    name: 'Central Grand Hall',
    subtitle: 'Twin Staircase Rotunda',
    sectorCode: 'HUB',
    minX: -8,
    maxX: 8,
    minZ: -9,
    maxZ: 10,
    floorY: 0,
    ceilingY: 9.2,
    lightingPreset: 'gala_gold',
    accentHex: 0xf0be62,
  },
  {
    id: 'council_room',
    floor: 0,
    name: 'Grand Ballroom',
    subtitle: 'Golden Gala & Council Hall',
    sectorCode: 'BAL',
    minX: -8,
    maxX: 8,
    minZ: -23,
    maxZ: -9,
    floorY: 0,
    ceilingY: 5.4,
    lightingPreset: 'gala_gold',
    accentHex: 0xf2b552,
  },
  {
    id: 'private_lounge',
    floor: 0,
    name: 'Luxury Living Room',
    subtitle: 'Fireside Velvet Salon',
    sectorCode: 'LIV',
    minX: -24,
    maxX: -8,
    minZ: 5,
    maxZ: 18,
    floorY: 0,
    ceilingY: 4.6,
    lightingPreset: 'warm_suite',
    accentHex: 0xe39e54,
  },
  {
    id: 'cinema',
    floor: 0,
    name: 'Private Cinema Room',
    subtitle: '4K Velvet Screening Theatre',
    sectorCode: 'CIN',
    minX: -34,
    maxX: -24,
    minZ: 2,
    maxZ: 18,
    floorY: 0,
    ceilingY: 4.6,
    lightingPreset: 'cinema_noir',
    accentHex: 0xe0526b,
  },
  {
    id: 'library',
    floor: 0,
    name: 'Grand Library',
    subtitle: 'Mahogany Stacks & Reading Hall',
    sectorCode: 'LIB',
    minX: -24,
    maxX: -8,
    minZ: -8,
    maxZ: 5,
    floorY: 0,
    ceilingY: 4.6,
    lightingPreset: 'warm_suite',
    accentHex: 0xd9a75a,
  },
  {
    id: 'chairmans_office',
    floor: 0,
    name: 'Private Office',
    subtitle: "Blackwood's Executive Study",
    sectorCode: 'OFC',
    minX: -24,
    maxX: -8,
    minZ: -23,
    maxZ: -8,
    floorY: 0,
    ceilingY: 4.6,
    lightingPreset: 'warm_suite',
    accentHex: 0xc9a255,
  },
  {
    id: 'secret_passage',
    floor: 0,
    name: 'Secret Passage',
    subtitle: 'Concealed Panel Corridor',
    sectorCode: 'SEC',
    minX: -34,
    maxX: -24,
    minZ: -23,
    maxZ: 2,
    floorY: 0,
    ceilingY: 4.2,
    lightingPreset: 'blackout',
    accentHex: 0x8b9eb7,
  },
  {
    id: 'dining_hall',
    floor: 0,
    name: 'Banquet Dining Hall',
    subtitle: 'Chandelier Feast Gallery',
    sectorCode: 'DIN',
    minX: 8,
    maxX: 24,
    minZ: 5,
    maxZ: 18,
    floorY: 0,
    ceilingY: 4.6,
    lightingPreset: 'gala_gold',
    accentHex: 0xf0be62,
  },
  {
    id: 'kitchen',
    floor: 0,
    name: 'Designer Kitchen',
    subtitle: 'Calacatta Culinary Studio',
    sectorCode: 'KIT',
    minX: 8,
    maxX: 24,
    minZ: -8,
    maxZ: 5,
    floorY: 0,
    ceilingY: 4.6,
    lightingPreset: 'warm_suite',
    accentHex: 0xe6e0d4,
  },
  {
    id: 'guest_bath_f1',
    floor: 0,
    name: 'Onyx Guest Bath',
    subtitle: 'East Wing Powder Suite',
    sectorCode: 'BTH',
    minX: 8,
    maxX: 24,
    minZ: -23,
    maxZ: -8,
    floorY: 0,
    ceilingY: 4.6,
    lightingPreset: 'warm_suite',
    accentHex: 0x8ad8e8,
  },
  {
    id: 'indoor_pool',
    floor: 0,
    name: 'Indoor Swimming Pool',
    subtitle: 'Heated Marble Spa Pavilion',
    sectorCode: 'POL',
    minX: 24,
    maxX: 34,
    minZ: -23,
    maxZ: 18,
    floorY: 0,
    ceilingY: 5.2,
    lightingPreset: 'pool_aqua',
    accentHex: 0x3ef0c7,
  },
  {
    id: 'financial_office',
    floor: 0,
    name: 'Security Surveillance Hub',
    subtitle: 'Estate CCTV & Breaker Center',
    sectorCode: 'CAM',
    minX: -8,
    maxX: 8,
    minZ: -31,
    maxZ: -23,
    floorY: 0,
    ceilingY: 4.4,
    lightingPreset: 'lab_blue',
    accentHex: 0x62dcff,
  },
  {
    id: 'garden',
    floor: 0,
    name: 'Winter Conservatory',
    subtitle: 'Skylight Atrium Courtyard',
    sectorCode: 'CON',
    minX: -24,
    maxX: 24,
    minZ: 18,
    maxZ: 31,
    floorY: 0,
    ceilingY: 5.2,
    lightingPreset: 'gala_gold',
    accentHex: 0x55d6b0,
  },

  // ==================== UPPER FLOOR (F2, y = +4.8) ====================
  {
    id: 'upper_mezzanine',
    floor: 1,
    name: 'Upper Mezzanine Gallery',
    subtitle: 'Overlooking Central Atrium',
    sectorCode: 'MEZ',
    minX: -10,
    maxX: 10,
    minZ: -10,
    maxZ: 16,
    floorY: FLOOR_HEIGHT,
    ceilingY: FLOOR_HEIGHT + 4.4,
    lightingPreset: 'gala_gold',
    accentHex: 0xf0be62,
  },
  {
    id: 'master_suite',
    floor: 1,
    name: 'Master Penthouse Suite',
    subtitle: "Lord Blackwood's Bedroom",
    sectorCode: 'MST',
    minX: -28,
    maxX: -10,
    minZ: -14,
    maxZ: 16,
    floorY: FLOOR_HEIGHT,
    ceilingY: FLOOR_HEIGHT + 4.4,
    lightingPreset: 'warm_suite',
    accentHex: 0xffc680,
  },
  {
    id: 'luxury_bathroom',
    floor: 1,
    name: 'Penthouse Luxury Spa Bath',
    subtitle: 'Soaking Tub & Onyx Mirrors',
    sectorCode: 'SPA',
    minX: -28,
    maxX: -10,
    minZ: -26,
    maxZ: -14,
    floorY: FLOOR_HEIGHT,
    ceilingY: FLOOR_HEIGHT + 4.4,
    lightingPreset: 'pool_aqua',
    accentHex: 0x7ae2f5,
  },
  {
    id: 'vip_bedrooms',
    floor: 1,
    name: 'VIP Guest Bedrooms',
    subtitle: 'East Penthouse Suites',
    sectorCode: 'VIP',
    minX: 10,
    maxX: 28,
    minZ: -16,
    maxZ: 16,
    floorY: FLOOR_HEIGHT,
    ceilingY: FLOOR_HEIGHT + 4.4,
    lightingPreset: 'warm_suite',
    accentHex: 0xebaa6e,
  },
  {
    id: 'secret_attic_vault',
    floor: 1,
    name: 'Hidden Upper Vault',
    subtitle: 'Secret Syndicate Room',
    sectorCode: 'VLT',
    minX: -10,
    maxX: 28,
    minZ: -26,
    maxZ: -16,
    floorY: FLOOR_HEIGHT,
    ceilingY: FLOOR_HEIGHT + 4.4,
    lightingPreset: 'red_alert',
    accentHex: 0xff6b7a,
  },

  // ==================== BASEMENT FLOOR (B1, y = -4.8) ====================
  {
    id: 'underground_garage',
    floor: -1,
    name: 'Basement Parking Garage',
    subtitle: 'Armored Fleet & Vehicle Bay',
    sectorCode: 'GAR',
    minX: 2,
    maxX: 30,
    minZ: -28,
    maxZ: 18,
    floorY: -FLOOR_HEIGHT,
    ceilingY: -0.4,
    lightingPreset: 'cinema_noir',
    accentHex: 0xe0be76,
  },
  {
    id: 'underground_lab',
    floor: -1,
    name: 'Secret Underground Lab',
    subtitle: 'Cryo & Bio-Cipher Facility',
    sectorCode: 'LAB',
    minX: -30,
    maxX: 2,
    minZ: -14,
    maxZ: 18,
    floorY: -FLOOR_HEIGHT,
    ceilingY: -0.4,
    lightingPreset: 'lab_blue',
    accentHex: 0x4ccbff,
  },
  {
    id: 'basement_archive',
    floor: -1,
    name: 'Classified Archive Vault',
    subtitle: 'Subterranean Ledger Safe',
    sectorCode: 'ARC',
    minX: -16,
    maxX: 2,
    minZ: -28,
    maxZ: -14,
    floorY: -FLOOR_HEIGHT,
    ceilingY: -0.4,
    lightingPreset: 'lab_blue',
    accentHex: 0x60b6f5,
  },
  {
    id: 'underground_passage',
    floor: -1,
    name: 'Subterranean Escape Tunnel',
    subtitle: 'Hidden Smuggler Conduit',
    sectorCode: 'TUN',
    minX: -30,
    maxX: -16,
    minZ: -28,
    maxZ: -14,
    floorY: -FLOOR_HEIGHT,
    ceilingY: -0.4,
    lightingPreset: 'blackout',
    accentHex: 0x8b9eb7,
  },
];

export const CAMPAIGN_ROOM_BY_ID: Record<CampaignRoomId, CampaignRoomZone> = Object.fromEntries(
  CAMPAIGN_ROOMS.map((r) => [r.id, r])
) as Record<CampaignRoomId, CampaignRoomZone>;

export const CAMPAIGN_DOORS: CampaignDoorSpec[] = [
  // Ground floor F1 doors (wide openings so combat flows freely)
  { id: 'c_door_ballroom', floor: 0, label: 'Ballroom Double Doors', x: 0, y: 0, z: -9.0, width: 3.4, height: 3.2, axis: 'x', defaultOpen: true },
  { id: 'c_door_lounge', floor: 0, label: 'Living Salon Arch', x: -8.0, y: 0, z: 12.0, width: 2.8, height: 3.0, axis: 'z', defaultOpen: true },
  { id: 'c_door_library', floor: 0, label: 'Library Doors', x: -8.0, y: 0, z: -1.5, width: 2.8, height: 3.0, axis: 'z', defaultOpen: true },
  { id: 'c_door_office', floor: 0, label: 'Private Office Doors', x: -8.0, y: 0, z: -15.5, width: 2.6, height: 3.0, axis: 'z', defaultOpen: true },
  { id: 'c_door_cinema', floor: 0, label: 'Cinema Acoustic Doors', x: -24.0, y: 0, z: 10.0, width: 2.6, height: 3.0, axis: 'z', defaultOpen: true },
  { id: 'c_door_secret_f1', floor: 0, label: 'Secret Bookcase Door', x: -24.0, y: 0, z: -3.0, width: 2.4, height: 2.8, axis: 'z', defaultOpen: true, secret: true },
  { id: 'c_door_dining', floor: 0, label: 'Dining Hall Doors', x: 8.0, y: 0, z: 12.0, width: 2.8, height: 3.0, axis: 'z', defaultOpen: true },
  { id: 'c_door_kitchen', floor: 0, label: 'Kitchen Swing Doors', x: 8.0, y: 0, z: -1.5, width: 2.8, height: 3.0, axis: 'z', defaultOpen: true },
  { id: 'c_door_pool', floor: 0, label: 'Pool Glass Doors', x: 24.0, y: 0, z: 9.0, width: 3.2, height: 3.0, axis: 'z', defaultOpen: true },
  { id: 'c_door_security', floor: 0, label: 'Security Center Door', x: 0, y: 0, z: -23.0, width: 2.6, height: 3.0, axis: 'x', defaultOpen: true },

  // Upper floor F2 doors
  { id: 'c_door_master', floor: 1, label: 'Master Suite Doors', x: -10.0, y: FLOOR_HEIGHT, z: 4.0, width: 2.8, height: 3.0, axis: 'z', defaultOpen: true },
  { id: 'c_door_bath_f2', floor: 1, label: 'Spa Bath Marble Doors', x: -19.0, y: FLOOR_HEIGHT, z: -14.0, width: 2.6, height: 3.0, axis: 'x', defaultOpen: true },
  { id: 'c_door_vip', floor: 1, label: 'VIP Suite Doors', x: 10.0, y: FLOOR_HEIGHT, z: 4.0, width: 2.8, height: 3.0, axis: 'z', defaultOpen: true },
  { id: 'c_door_secret_f2', floor: 1, label: 'Hidden Vault Panel', x: 0, y: FLOOR_HEIGHT, z: -16.0, width: 2.8, height: 3.0, axis: 'x', defaultOpen: true, secret: true },

  // Basement B1 doors
  { id: 'c_door_lab_garage', floor: -1, label: 'Blast Security Door', x: 2.0, y: -FLOOR_HEIGHT, z: 4.0, width: 3.4, height: 3.2, axis: 'z', defaultOpen: true },
  { id: 'c_door_archive_b1', floor: -1, label: 'Archive Vault Door', x: -7.0, y: -FLOOR_HEIGHT, z: -14.0, width: 2.8, height: 3.0, axis: 'x', defaultOpen: true },
];

export const CAMPAIGN_INTERACTABLES: CampaignInteractableSpec[] = [
  // Elevators (accessible on all 3 floors!)
  { id: 'elev_west_b1', floor: -1, roomId: 'underground_lab', label: 'West Elevator', hint: 'Choose Floor (B1 / F1 / F2)', x: -8.0, y: -FLOOR_HEIGHT, z: 11.0, radius: 2.4, kind: 'elevator' },
  { id: 'elev_west_f1', floor: 0, roomId: 'grand_hall', label: 'West Elevator', hint: 'Choose Floor (B1 / F1 / F2)', x: -8.0, y: 0, z: 11.0, radius: 2.4, kind: 'elevator' },
  { id: 'elev_west_f2', floor: 1, roomId: 'upper_mezzanine', label: 'West Elevator', hint: 'Choose Floor (B1 / F1 / F2)', x: -8.0, y: FLOOR_HEIGHT, z: 11.0, radius: 2.4, kind: 'elevator' },

  { id: 'elev_east_b1', floor: -1, roomId: 'underground_garage', label: 'East Elevator', hint: 'Choose Floor (B1 / F1 / F2)', x: 8.0, y: -FLOOR_HEIGHT, z: 11.0, radius: 2.4, kind: 'elevator' },
  { id: 'elev_east_f1', floor: 0, roomId: 'grand_hall', label: 'East Elevator', hint: 'Choose Floor (B1 / F1 / F2)', x: 8.0, y: 0, z: 11.0, radius: 2.4, kind: 'elevator' },
  { id: 'elev_east_f2', floor: 1, roomId: 'upper_mezzanine', label: 'East Elevator', hint: 'Choose Floor (B1 / F1 / F2)', x: 8.0, y: FLOOR_HEIGHT, z: 11.0, radius: 2.4, kind: 'elevator' },

  // Story mission nodes across all 3 floors
  { id: 'node_arrival_concierge', floor: 0, roomId: 'entrance', label: 'Gala Guest Roster', hint: 'Inspect Gala Guests & Greet Isabella', x: 3.4, y: 0, z: 14.0, radius: 2.6, kind: 'dialogue' },
  { id: 'node_ballroom_toast', floor: 0, roomId: 'council_room', label: 'Ballroom Grand Table', hint: 'Join Victor Black at the Gala Toast', x: 0, y: 0, z: -15.5, radius: 3.0, kind: 'dialogue' },
  { id: 'node_office_ledger', floor: 0, roomId: 'chairmans_office', label: 'Executive Cipher Safe', hint: 'Inspect Traitors Ledger', x: -16.5, y: 0, z: -15.5, radius: 2.6, kind: 'safe' },
  { id: 'node_library_secret', floor: 0, roomId: 'library', label: 'Rotating Mahogany Bookcase', hint: 'Unlock Secret Passage', x: -22.2, y: 0, z: -3.0, radius: 2.6, kind: 'secret_switch' },
  { id: 'node_secret_docs', floor: 1, roomId: 'secret_attic_vault', label: 'Secret Syndicate Files', hint: 'Recover Classified Dossier', x: 0, y: FLOOR_HEIGHT, z: -21.0, radius: 2.8, kind: 'evidence' },
  { id: 'node_security_breaker', floor: 0, roomId: 'financial_office', label: 'Main Estate Power Breaker', hint: 'Restore Mansion Emergency Grid', x: 0, y: 0, z: -27.5, radius: 2.8, kind: 'breaker' },
  { id: 'node_cinema_reel', floor: 0, roomId: 'cinema', label: 'Projector Control Booth', hint: 'Inspect Encrypted Reel', x: -29.0, y: 0, z: 4.5, radius: 2.6, kind: 'terminal' },
  { id: 'node_pool_courier', floor: 0, roomId: 'indoor_pool', label: 'Poolside Cabana Terminal', hint: 'Intercept Fleeing Courier Trail', x: 29.0, y: 0, z: 0, radius: 2.8, kind: 'terminal' },
  { id: 'node_lab_core', floor: -1, roomId: 'underground_lab', label: 'Cryo Mainframe Console', hint: 'Purge Bio-Cipher Containment', x: -14.0, y: -FLOOR_HEIGHT, z: 2.0, radius: 3.0, kind: 'terminal' },
  { id: 'node_garage_armory', floor: -1, roomId: 'underground_garage', label: 'Armored Sedan Trunk', hint: 'Recover Syndicate Armory Cache', x: 16.0, y: -FLOOR_HEIGHT, z: -4.0, radius: 2.8, kind: 'safe' },
  { id: 'node_master_alliance', floor: 1, roomId: 'master_suite', label: 'Penthouse War Table', hint: 'Decide the Final Alliance', x: -19.0, y: FLOOR_HEIGHT, z: 2.0, radius: 3.0, kind: 'dialogue' },
  { id: 'node_bath_clue', floor: 1, roomId: 'luxury_bathroom', label: 'Shattered Vanity Safe', hint: 'Retrieve Keycard', x: -19.0, y: FLOOR_HEIGHT, z: -20.0, radius: 2.6, kind: 'evidence' },
  { id: 'node_final_altar', floor: 0, roomId: 'garden', label: 'Conservatory Finale Fountain', hint: 'Seal the Final Outcome', x: 0, y: 0, z: 24.5, radius: 3.0, kind: 'vault' },
];

export const DESTRUCTIBLE_SPECS: DestructibleSpec[] = [
  { id: 'dest_hall_urn_w', floor: 0, roomId: 'grand_hall', label: 'Ming Crystal Urn', kind: 'crystal_urn', x: -4.6, y: 0, z: 7.4, w: 0.65, h: 1.35, d: 0.65, maxHp: 25 },
  { id: 'dest_hall_urn_e', floor: 0, roomId: 'grand_hall', label: 'Ming Crystal Urn', kind: 'crystal_urn', x: 4.6, y: 0, z: 7.4, w: 0.65, h: 1.35, d: 0.65, maxHp: 25 },
  { id: 'dest_ballroom_wine', floor: 0, roomId: 'council_room', label: 'Vintage Champagne Tower', kind: 'wine_rack', x: -5.8, y: 0, z: -18.5, w: 1.2, h: 1.5, d: 0.6, maxHp: 30 },
  { id: 'dest_dining_wine', floor: 0, roomId: 'dining_hall', label: 'Crystal Decanter Cabinet', kind: 'wine_rack', x: 21.8, y: 0, z: 11.0, w: 0.7, h: 1.7, d: 1.6, maxHp: 30 },
  { id: 'dest_lounge_vitrine', floor: 0, roomId: 'private_lounge', label: 'Artifact Glass Vitrine', kind: 'glass_vitrine', x: -16.0, y: 0, z: 15.6, w: 1.3, h: 1.5, d: 0.8, maxHp: 35 },
  { id: 'dest_pool_glass', floor: 0, roomId: 'indoor_pool', label: 'Tempered Pool Divider', kind: 'glass_partition', x: 25.5, y: 0, z: -5.0, w: 0.2, h: 2.1, d: 2.8, maxHp: 40 },
  { id: 'dest_cinema_case', floor: 0, roomId: 'cinema', label: 'Cinema Trophy Glass', kind: 'glass_vitrine', x: -25.4, y: 0, z: 14.5, w: 1.1, h: 1.6, d: 0.6, maxHp: 30 },
  { id: 'dest_f2_vault_glass', floor: 1, roomId: 'secret_attic_vault', label: 'Cipher Display Case', kind: 'glass_vitrine', x: -2.6, y: FLOOR_HEIGHT, z: -20.5, w: 1.2, h: 1.5, d: 0.8, maxHp: 35 },
  { id: 'dest_f2_bath_screen', floor: 1, roomId: 'luxury_bathroom', label: 'Frosted Spa Shower Glass', kind: 'glass_partition', x: -14.2, y: FLOOR_HEIGHT, z: -20.2, w: 0.18, h: 2.2, d: 2.4, maxHp: 35 },
  { id: 'dest_b1_cryo_1', floor: -1, roomId: 'underground_lab', label: 'Cryo Containment Tube A', kind: 'lab_cryo_glass', x: -18.5, y: -FLOOR_HEIGHT, z: 6.5, w: 1.1, h: 2.3, d: 1.1, maxHp: 45 },
  { id: 'dest_b1_cryo_2', floor: -1, roomId: 'underground_lab', label: 'Cryo Containment Tube B', kind: 'lab_cryo_glass', x: -18.5, y: -FLOOR_HEIGHT, z: -2.5, w: 1.1, h: 2.3, d: 1.1, maxHp: 45 },
  { id: 'dest_b1_cryo_3', floor: -1, roomId: 'underground_lab', label: 'Bio-Server Glass Rack', kind: 'glass_vitrine', x: -9.5, y: -FLOOR_HEIGHT, z: -6.5, w: 1.5, h: 2.0, d: 0.7, maxHp: 40 },
];

// Build wall colliders cleanly per floor with generous doorway gaps
function wallX(id: string, floor: FloorIndex, minX: number, maxX: number, z: number, thick = 0.45): FloorWallAABB {
  const minY = FLOOR_BASE_Y[floor];
  return { id, floor, minX, maxX, minZ: z - thick / 2, maxZ: z + thick / 2, minY, maxY: minY + 4.4 };
}

function wallZ(id: string, floor: FloorIndex, x: number, minZ: number, maxZ: number, thick = 0.45): FloorWallAABB {
  const minY = FLOOR_BASE_Y[floor];
  return { id, floor, minX: x - thick / 2, maxX: x + thick / 2, minZ, maxZ, minY, maxY: minY + 4.4 };
}

function doorBlock(d: CampaignDoorSpec): FloorWallAABB {
  const half = d.width / 2;
  const minY = FLOOR_BASE_Y[d.floor];
  return d.axis === 'x'
    ? { id: `dcol_${d.id}`, floor: d.floor, minX: d.x - half, maxX: d.x + half, minZ: d.z - 0.25, maxZ: d.z + 0.25, minY, maxY: minY + d.height, doorId: d.id }
    : { id: `dcol_${d.id}`, floor: d.floor, minX: d.x - 0.25, maxX: d.x + 0.25, minZ: d.z - half, maxZ: d.z + half, minY, maxY: minY + d.height, doorId: d.id };
}

export const CAMPAIGN_WALL_COLLIDERS: FloorWallAABB[] = [
  // ---- F1 OUTER PERIMETER ----
  wallX('f1_north', 0, -34, 34, -31.0),
  wallX('f1_south', 0, -34, 34, 31.0),
  wallZ('f1_west', 0, -34.0, -31, 31),
  wallZ('f1_east', 0, 34.0, -31, 31),

  // F1 Entrance / Conservatory / Lounge / Dining splits
  wallX('f1_con_w', 0, -24, -4.5, 18.0),
  wallX('f1_con_e', 0, 4.5, 24, 18.0),
  wallX('f1_wing_sw', 0, -34, -24, 18.0),
  wallX('f1_wing_se', 0, 24, 34, 18.0),
  wallZ('f1_con_w_side', 0, -24, 18, 31),
  wallZ('f1_con_e_side', 0, 24, 18, 31),

  // F1 Ballroom & Security
  wallX('f1_bal_w', 0, -8, -1.8, -9.0),
  wallX('f1_bal_e', 0, 1.8, 8, -9.0),
  wallX('f1_sec_w', 0, -8, -1.4, -23.0),
  wallX('f1_sec_e', 0, 1.4, 8, -23.0),
  wallX('f1_north_dead_w', 0, -34, -8, -23.0),
  wallX('f1_north_dead_e', 0, 8, 34, -23.0),

  // F1 West core line (x = -8) with doors at z=12, z=-1.5, z=-15.5, and elevator opening at z=11
  wallZ('f1_x8w_1', 0, -8.0, 13.5, 18.0),
  wallZ('f1_x8w_2', 0, -8.0, 0.0, 9.6),
  wallZ('f1_x8w_3', 0, -8.0, -14.0, -3.0),
  wallZ('f1_x8w_4', 0, -8.0, -23.0, -17.0),

  // F1 East core line (x = +8)
  wallZ('f1_x8e_1', 0, 8.0, 13.5, 18.0),
  wallZ('f1_x8e_2', 0, 8.0, 0.0, 9.6),
  wallZ('f1_x8e_3', 0, 8.0, -14.0, -3.0),
  wallZ('f1_x8e_4', 0, 8.0, -23.0, -17.0),

  // F1 West outer wing line (x = -24): Cinema & Secret Passage
  wallZ('f1_x24w_1', 0, -24.0, 11.5, 18.0),
  wallZ('f1_x24w_2', 0, -24.0, -1.5, 8.5),
  wallZ('f1_x24w_3', 0, -24.0, -23.0, -4.5),

  // F1 East outer wing line (x = +24): Indoor Pool
  wallZ('f1_x24e_1', 0, 24.0, 10.8, 18.0),
  wallZ('f1_x24e_2', 0, 24.0, -23.0, 7.2),

  // F1 Cross dividers
  wallX('f1_w_div1', 0, -24, -12, 5.0),
  wallX('f1_w_div2', 0, -24, -12, -8.0),
  wallX('f1_e_div1', 0, 12, 24, 5.0),
  wallX('f1_e_div2', 0, 12, 24, -8.0),

  // ---- F2 UPPER PENTHOUSE FLOOR (y = +4.8) ----
  wallX('f2_north', 1, -28, 28, -26.0),
  wallX('f2_south', 1, -28, 28, 16.0),
  wallZ('f2_west', 1, -28.0, -26, 16),
  wallZ('f2_east', 1, 28.0, -26, 16),

  wallZ('f2_mez_w_1', 1, -10.0, 5.5, 16.0),
  wallZ('f2_mez_w_2', 1, -10.0, -14.0, 2.5),
  wallZ('f2_mez_e_1', 1, 10.0, 5.5, 16.0),
  wallZ('f2_mez_e_2', 1, 10.0, -16.0, 2.5),

  wallX('f2_bath_sep_w', 1, -28, -20.5, -14.0),
  wallX('f2_bath_sep_e', 1, -17.5, -10, -14.0),
  wallX('f2_vault_w', 1, -10, -1.6, -16.0),
  wallX('f2_vault_e', 1, 1.6, 28, -16.0),

  // F2 Mezzanine safety balustrades around central atrium void (keeping stairs clear!)
  wallX('f2_rail_s', 1, -5.0, 5.0, 9.6, 0.35),
  wallX('f2_rail_n', 1, -5.0, 5.0, -7.0, 0.35),

  // ---- B1 BASEMENT & GARAGE (y = -4.8) ----
  wallX('b1_north', -1, -30, 30, -28.0),
  wallX('b1_south', -1, -30, 30, 18.0),
  wallZ('b1_west', -1, -30.0, -28, 18),
  wallZ('b1_east', -1, 30.0, -28, 18),

  // Lab vs Garage bulkhead at x = 2
  wallZ('b1_split_n', -1, 2.0, -28.0, 2.0),
  wallZ('b1_split_s', -1, 2.0, 6.0, 18.0),
  // Archive Vault divider at z = -14
  wallX('b1_arc_w', -1, -30, -8.5, -14.0),
  wallX('b1_arc_e', -1, -5.5, 2.0, -14.0),

  // Door colliders
  ...CAMPAIGN_DOORS.map(doorBlock),
];

export function getFloorFromY(y: number): FloorIndex {
  if (y < -2.2) return -1;
  if (y > 2.4) return 1;
  return 0;
}

/** Smoothly resolves continuous player Y on stair ramps or snaps to current floor level */
export function getMultiFloorHeightAt(x: number, z: number, currentY: number): number {
  for (const s of STAIR_ZONES) {
    if (x >= s.minX && x <= s.maxX && z >= s.minZ && z <= s.maxZ) {
      // Only latch onto stair if within vertical reach of either endpoint
      const lowY = Math.min(s.startY, s.endY) - 1.1;
      const highY = Math.max(s.startY, s.endY) + 1.1;
      if (currentY >= lowY && currentY <= highY) {
        const coord = s.axis === 'z' ? z : x;
        const t = Math.max(0, Math.min(1, (coord - s.startCoord) / (s.endCoord - s.startCoord)));
        return s.startY + (s.endY - s.startY) * t;
      }
    }
  }
  const floor = getFloorFromY(currentY);
  return FLOOR_BASE_Y[floor];
}

export function getCampaignRoomAt(x: number, y: number, z: number): CampaignRoomId {
  const floor = getFloorFromY(y);
  for (const room of CAMPAIGN_ROOMS) {
    if (room.floor !== floor) continue;
    if (x >= room.minX && x <= room.maxX && z >= room.minZ && z <= room.maxZ) {
      return room.id;
    }
  }
  if (floor === -1) return 'underground_lab';
  if (floor === 1) return 'upper_mezzanine';
  return 'grand_hall';
}

export function getCampaignCeilingAt(x: number, y: number, z: number): number {
  const rid = getCampaignRoomAt(x, y, z);
  return CAMPAIGN_ROOM_BY_ID[rid]?.ceilingY ?? (FLOOR_BASE_Y[getFloorFromY(y)] + 4.4);
}

export function resolveMultiFloorCollision(
  x: number,
  y: number,
  z: number,
  radius: number,
  closedDoorIds: Set<string>,
  ignoreBounds = false
): { x: number; z: number } {
  let px = Math.max(CAMPAIGN_WORLD_BOUNDS.minX + radius, Math.min(CAMPAIGN_WORLD_BOUNDS.maxX - radius, x));
  let pz = Math.max(CAMPAIGN_WORLD_BOUNDS.minZ + radius, Math.min(CAMPAIGN_WORLD_BOUNDS.maxZ - radius, z));
  if (ignoreBounds) {
    px = x;
    pz = z;
  }

  const playerFloor = getFloorFromY(y);
  // Check if player is actively inside a stairwell shaft so they aren't blocked by mezzanine/floor edges
  const onStair = STAIR_ZONES.some((s) => px >= s.minX && px <= s.maxX && pz >= s.minZ && pz <= s.maxZ);

  for (let pass = 0; pass < 3; pass++) {
    for (const box of CAMPAIGN_WALL_COLLIDERS) {
      if (box.doorId && !closedDoorIds.has(box.doorId)) continue;
      if (box.floor !== playerFloor && !(onStair && Math.abs(box.floor - playerFloor) <= 1)) continue;
      if (y + 1.6 < box.minY || y > box.maxY) continue;

      const closestX = Math.max(box.minX, Math.min(px, box.maxX));
      const closestZ = Math.max(box.minZ, Math.min(pz, box.maxZ));
      const dx = px - closestX;
      const dz = pz - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < radius * radius) {
        const dist = Math.sqrt(distSq);
        if (dist > 0.0001) {
          const push = radius - dist;
          px += (dx / dist) * push;
          pz += (dz / dist) * push;
        } else {
          const overlapLeft = Math.abs(px - box.minX);
          const overlapRight = Math.abs(box.maxX - px);
          const overlapTop = Math.abs(pz - box.minZ);
          const overlapBottom = Math.abs(box.maxZ - pz);
          const minOverlap = Math.min(overlapLeft, overlapRight, overlapTop, overlapBottom);
          if (minOverlap === overlapLeft) px = box.minX - radius;
          else if (minOverlap === overlapRight) px = box.maxX + radius;
          else if (minOverlap === overlapTop) pz = box.minZ - radius;
          else pz = box.maxZ + radius;
        }
      }
    }
  }

  return { x: px, z: pz };
}

export function raycastMultiFloor(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  maxDist: number,
  closedDoorIds: Set<string>
): number {
  let closest = maxDist;
  const originFloor = getFloorFromY(oy);

  for (const box of CAMPAIGN_WALL_COLLIDERS) {
    if (box.doorId && !closedDoorIds.has(box.doorId)) continue;
    if (Math.abs(box.floor - originFloor) > 1) continue;

    let tmin = 0;
    let tmax = closest;

    if (Math.abs(dx) < 1e-6) {
      if (ox < box.minX || ox > box.maxX) continue;
    } else {
      let t1 = (box.minX - ox) / dx;
      let t2 = (box.maxX - ox) / dx;
      if (t1 > t2) [t1, t2] = [t2, t1];
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) continue;
    }

    if (Math.abs(dy) < 1e-6) {
      if (oy < box.minY || oy > box.maxY) continue;
    } else {
      let t1 = (box.minY - oy) / dy;
      let t2 = (box.maxY - oy) / dy;
      if (t1 > t2) [t1, t2] = [t2, t1];
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) continue;
    }

    if (Math.abs(dz) < 1e-6) {
      if (oz < box.minZ || oz > box.maxZ) continue;
    } else {
      let t1 = (box.minZ - oz) / dz;
      let t2 = (box.maxZ - oz) / dz;
      if (t1 > t2) [t1, t2] = [t2, t1];
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) continue;
    }

    if (tmin > 0.01 && tmin < closest) {
      closest = tmin;
    }
  }
  return closest;
}
