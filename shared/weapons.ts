import type { WeaponId } from './types';

export interface WeaponSpec {
  id: WeaponId;
  slot: 1 | 2 | 3 | 4;
  name: string;
  shortLabel: string;
  category: 'hands' | 'sidearm' | 'smg' | 'melee';
  damage: number;
  headshotMultiplier: number;
  fireRateMs: number;
  range: number;
  magSize: number;
  reserveMax: number;
  reloadMs: number;
  spreadRad: number;
  automatic: boolean;
  recoilKick: number;
  suppressed: boolean;
}

export const WEAPON_ORDER: WeaponId[] = ['unarmed', 'pistol', 'smg', 'blade'];

export const WEAPON_SPECS: Record<WeaponId, WeaponSpec> = {
  unarmed: {
    id: 'unarmed',
    slot: 1,
    name: 'Empty Hands',
    shortLabel: 'Hands',
    category: 'hands',
    damage: 14,
    headshotMultiplier: 1.25,
    fireRateMs: 480,
    range: 2.1,
    magSize: 0,
    reserveMax: 0,
    reloadMs: 0,
    spreadRad: 0.02,
    automatic: false,
    recoilKick: 0.06,
    suppressed: true,
  },
  pistol: {
    id: 'pistol',
    slot: 2,
    name: 'Silenced 9mm',
    shortLabel: '9mm',
    category: 'sidearm',
    damage: 28,
    headshotMultiplier: 1.75,
    fireRateMs: 260,
    range: 34,
    magSize: 12,
    reserveMax: 48,
    reloadMs: 1350,
    spreadRad: 0.008,
    automatic: false,
    recoilKick: 0.14,
    suppressed: true,
  },
  smg: {
    id: 'smg',
    slot: 3,
    name: 'Chicago Tommy SMG',
    shortLabel: 'Tommy',
    category: 'smg',
    damage: 17,
    headshotMultiplier: 1.5,
    fireRateMs: 105,
    range: 26,
    magSize: 30,
    reserveMax: 120,
    reloadMs: 1850,
    spreadRad: 0.026,
    automatic: true,
    recoilKick: 0.09,
    suppressed: false,
  },
  blade: {
    id: 'blade',
    slot: 4,
    name: 'Stiletto Switchblade',
    shortLabel: 'Stiletto',
    category: 'melee',
    damage: 45,
    headshotMultiplier: 1.35,
    fireRateMs: 440,
    range: 2.6,
    magSize: 0,
    reserveMax: 0,
    reloadMs: 0,
    spreadRad: 0.01,
    automatic: false,
    recoilKick: 0.12,
    suppressed: true,
  },
};
