import type { CampaignRoomId, FloorIndex, LightingPreset } from './campaignMansion';

export type DialogueEmotion = 'calm' | 'smirk' | 'angry' | 'shocked' | 'determined';

export interface DialogueChoice {
  id: string;
  label: string;
  nextLineIndex?: number;
  effect?: 'ally_circle' | 'ally_resistance' | 'ally_independent' | 'trust_plus' | 'ambush_ready';
  replyLine: {
    speakerId: string;
    speakerName: string;
    emotion: DialogueEmotion;
    text: string;
  };
}

export interface DialogueLine {
  speakerId: string;
  speakerName: string;
  emotion: DialogueEmotion;
  text: string;
  choices?: DialogueChoice[];
}

export type EnemyArchetype = 'brawler' | 'marksman' | 'juggernaut' | 'boss_warden' | 'boss_mastermind' | 'ally';

export interface MissionEnemySpawn {
  id: string;
  characterId: string;
  name: string;
  archetype: EnemyArchetype;
  floor: FloorIndex;
  x: number;
  z: number;
  yaw: number;
  hp: number;
  weapon: 'unarmed' | 'pistol' | 'smg' | 'blade';
}

export interface CampaignStepSpec {
  id: string;
  title: string;
  instruction: string;
  roomId: CampaignRoomId;
  floor: FloorIndex;
  kind: 'interact' | 'reach' | 'combat' | 'dialogue' | 'destructible';
  interactableId?: string;
  targetX?: number;
  targetZ?: number;
  radius?: number;
  dialogue?: DialogueLine[];
  spawns?: MissionEnemySpawn[];
  lightingOverride?: LightingPreset;
}

export interface CampaignMissionSpec {
  number: number;
  id: string;
  title: string;
  subtitle: string;
  summary: string;
  atmosphere: LightingPreset;
  spawnFloor: FloorIndex;
  spawnX: number;
  spawnZ: number;
  spawnYaw: number;
  cinematic: {
    title: string;
    subtitle: string;
    from: [number, number, number];
    to: [number, number, number];
    lookAt: [number, number, number];
    duration: number;
  };
  steps: CampaignStepSpec[];
}

export const TOP_10_MISSIONS: CampaignMissionSpec[] = [
  // ==================== MISSION 01: THE ARRIVAL ====================
  {
    number: 1,
    id: 'm01_arrival',
    title: '01. The Arrival',
    subtitle: 'Midnight Gala at Blackwood Manor',
    summary: 'Step inside the candlelit Grand Entrance, meet Isabella Reed & Victor Black, and inspect the Gala Ballroom.',
    atmosphere: 'gala_gold',
    spawnFloor: 0,
    spawnX: 0,
    spawnZ: 15.2,
    spawnYaw: Math.PI,
    cinematic: {
      title: 'MISSION 01 · THE ARRIVAL',
      subtitle: 'Golden chandeliers illuminate Blackwood Manor. Everyone is hiding a second face.',
      from: [0, 2.8, 16.5],
      to: [0, 2.6, 5.5],
      lookAt: [0, 1.8, -14.0],
      duration: 2.6,
    },
    steps: [
      {
        id: 'm01_s1',
        title: 'Check In at the Reception Desk',
        instruction: 'Speak with Isabella Reed at the Gala Guest Roster in the Grand Entrance.',
        roomId: 'entrance',
        floor: 0,
        kind: 'dialogue',
        interactableId: 'node_arrival_concierge',
        dialogue: [
          {
            speakerId: 'isabella',
            speakerName: 'Isabella Reed',
            emotion: 'calm',
            text: 'Welcome inside Blackwood Manor. Storm shutters are sealed—no one enters or leaves tonight.',
          },
          {
            speakerId: 'isabella',
            speakerName: 'Isabella Reed',
            emotion: 'smirk',
            text: 'Victor Black is waiting beside the Grand Ballroom table. Keep your sidearm close; tensions are sharp.',
            choices: [
              {
                id: 'c_diplomatic',
                label: 'I am here to keep order tonight.',
                effect: 'trust_plus',
                replyLine: {
                  speakerId: 'isabella',
                  speakerName: 'Isabella Reed',
                  emotion: 'determined',
                  text: 'Good. Head north through the Central Hall. Watch Adrian Cole closely.',
                },
              },
              {
                id: 'c_guarded',
                label: 'Trust no one behind velvet curtains.',
                effect: 'ambush_ready',
                replyLine: {
                  speakerId: 'isabella',
                  speakerName: 'Isabella Reed',
                  emotion: 'calm',
                  text: 'Spoken like a veteran. Victor awaits in the Grand Ballroom.',
                },
              },
            ],
          },
        ],
      },
      {
        id: 'm01_s2',
        title: 'Meet Victor Black in the Ballroom',
        instruction: 'Walk north into the Grand Ballroom and join the Ballroom Grand Table.',
        roomId: 'council_room',
        floor: 0,
        kind: 'dialogue',
        interactableId: 'node_ballroom_toast',
        dialogue: [
          {
            speakerId: 'victor',
            speakerName: 'Victor Black',
            emotion: 'determined',
            text: 'Raise a glass, my friend. Beneath this chandelier sits three rival empires—and one traitor.',
          },
          {
            speakerId: 'victor',
            speakerName: 'Victor Black',
            emotion: 'angry',
            text: 'Someone tipped off the Resistance courier network. Before midnight, the truth spills across this marble.',
          },
        ],
      },
    ],
  },

  // ==================== MISSION 02: THE PARTY ====================
  {
    number: 2,
    id: 'm02_party',
    title: '02. The Party',
    subtitle: 'Glass Shatters Beneath Gold Chandeliers',
    summary: 'Masked enforcers crash the champagne toast. Survive the Ballroom ambush using martial arts, parry, and tactical gunplay.',
    atmosphere: 'gala_gold',
    spawnFloor: 0,
    spawnX: 0,
    spawnZ: -12.8,
    spawnYaw: Math.PI,
    cinematic: {
      title: 'MISSION 02 · THE PARTY',
      subtitle: 'Champagne flutes drop as armed operatives surround the Grand Ballroom.',
      from: [-4.8, 2.5, -10.5],
      to: [4.8, 2.5, -17.5],
      lookAt: [0, 1.3, -15.0],
      duration: 2.5,
    },
    steps: [
      {
        id: 'm02_s1',
        title: 'Repel the Ballroom Ambush',
        instruction: 'Defeat the masked assailants in the Ballroom (Block/Parry [B], Strike [Click/G], Shoot [Right-Click + Click]).',
        roomId: 'council_room',
        floor: 0,
        kind: 'combat',
        lightingOverride: 'red_alert',
        spawns: [
          { id: 'm02_e1', characterId: 'marcus', name: 'Syndicate Brawler', archetype: 'brawler', floor: 0, x: -4.2, z: -18.5, yaw: 0.4, hp: 75, weapon: 'blade' },
          { id: 'm02_e2', characterId: 'ryan', name: 'Gala Enforcer', archetype: 'brawler', floor: 0, x: 4.2, z: -18.5, yaw: -0.4, hp: 75, weapon: 'unarmed' },
          { id: 'm02_e3', characterId: 'ethan', name: 'Balcony Marksman', archetype: 'marksman', floor: 0, x: 0, z: -20.8, yaw: 0, hp: 85, weapon: 'pistol' },
        ],
      },
      {
        id: 'm02_s2',
        title: 'Secure the Fireside Lounge',
        instruction: 'Push west into the Luxury Living Room and clear the remaining ambushers.',
        roomId: 'private_lounge',
        floor: 0,
        kind: 'combat',
        spawns: [
          { id: 'm02_e4', characterId: 'daniel', name: 'Lounge Flanker', archetype: 'brawler', floor: 0, x: -16.0, z: 10.5, yaw: 1.5, hp: 80, weapon: 'blade' },
          { id: 'm02_e5', characterId: 'sophia', name: 'West Wing Gunner', archetype: 'marksman', floor: 0, x: -19.5, z: 14.0, yaw: 1.2, hp: 85, weapon: 'pistol' },
        ],
      },
    ],
  },

  // ==================== MISSION 03: THE BETRAYAL ====================
  {
    number: 3,
    id: 'm03_betrayal',
    title: '03. The Betrayal',
    subtitle: 'Blood on the Executive Ledger',
    summary: 'Trace encrypted transfers in the Private Office and confront the mole inside the organisation.',
    atmosphere: 'warm_suite',
    spawnFloor: 0,
    spawnX: -6.0,
    spawnZ: -15.5,
    spawnYaw: Math.PI / 2,
    cinematic: {
      title: 'MISSION 03 · THE BETRAYAL',
      subtitle: 'Private ledgers never lie—someone at this table sold out the Circle.',
      from: [-12.0, 2.3, -10.5],
      to: [-18.5, 2.1, -17.5],
      lookAt: [-16.5, 1.1, -15.5],
      duration: 2.4,
    },
    steps: [
      {
        id: 'm03_s1',
        title: 'Crack the Executive Safe',
        instruction: 'Inspect the Executive Cipher Safe inside the Private Office.',
        roomId: 'chairmans_office',
        floor: 0,
        kind: 'dialogue',
        interactableId: 'node_office_ledger',
        dialogue: [
          {
            speakerId: 'adrian',
            speakerName: 'Adrian Cole',
            emotion: 'shocked',
            text: 'Stay back from that ledger! If Victor reads those wire transfers, neither of us walks out.',
          },
          {
            speakerId: 'adrian',
            speakerName: 'Adrian Cole',
            emotion: 'angry',
            text: 'The Resistance promised immunity if I opened the West Vault. Guards—silence the witness!',
          },
        ],
      },
      {
        id: 'm03_s2',
        title: 'Neutralize the Betrayer’s Escort',
        instruction: 'Defeat Adrian’s heavy guard and gunmen guarding the Private Office.',
        roomId: 'chairmans_office',
        floor: 0,
        kind: 'combat',
        spawns: [
          { id: 'm03_e1', characterId: 'adrian', name: 'Adrian Cole (Traitor)', archetype: 'marksman', floor: 0, x: -18.5, z: -18.5, yaw: 0.4, hp: 110, weapon: 'pistol' },
          { id: 'm03_e2', characterId: 'marcus', name: 'Study Bodyguard', archetype: 'juggernaut', floor: 0, x: -14.0, z: -12.0, yaw: 2.4, hp: 135, weapon: 'blade' },
        ],
      },
    ],
  },

  // ==================== MISSION 04: THE SECRET ROOM ====================
  {
    number: 4,
    id: 'm04_secret_room',
    title: '04. The Secret Room',
    subtitle: 'Behind Mahogany & Dust',
    summary: 'Trigger the rotating Library bookcase, ascend to the Upper Hidden Vault, and claim the Syndicate Cipher.',
    atmosphere: 'warm_suite',
    spawnFloor: 0,
    spawnX: -12.0,
    spawnZ: -1.5,
    spawnYaw: Math.PI / 2,
    cinematic: {
      title: 'MISSION 04 · THE SECRET ROOM',
      subtitle: 'Old mansions hide older vaults behind their quietest bookshelves.',
      from: [-14.0, 2.3, 2.5],
      to: [-21.5, 2.0, -3.0],
      lookAt: [-22.2, 1.4, -3.0],
      duration: 2.4,
    },
    steps: [
      {
        id: 'm04_s1',
        title: 'Open the Hidden Bookcase',
        instruction: 'Activate the Rotating Mahogany Bookcase on the west wall of the Grand Library.',
        roomId: 'library',
        floor: 0,
        kind: 'interact',
        interactableId: 'node_library_secret',
      },
      {
        id: 'm04_s2',
        title: 'Ascend to the Hidden Upper Vault (F2)',
        instruction: 'Climb the Grand Staircase or ride an Elevator to Floor 2 and search the Hidden Upper Vault.',
        roomId: 'secret_attic_vault',
        floor: 1,
        kind: 'dialogue',
        interactableId: 'node_secret_docs',
        dialogue: [
          {
            speakerId: 'helena',
            speakerName: 'Helena Cross',
            emotion: 'determined',
            text: 'You found the inner sanctum. These microfilms prove both factions planned a purge tonight.',
          },
        ],
      },
      {
        id: 'm04_s3',
        title: 'Clear the Vault Ambusher',
        instruction: 'Defeat the stealth operative waiting inside the Hidden Upper Vault.',
        roomId: 'secret_attic_vault',
        floor: 1,
        kind: 'combat',
        spawns: [
          { id: 'm04_e1', characterId: 'victoria', name: 'Vault Assassin', archetype: 'brawler', floor: 1, x: 5.5, z: -21.0, yaw: -1.4, hp: 105, weapon: 'blade' },
          { id: 'm04_e2', characterId: 'ryan', name: 'Mezzanine Rifleman', archetype: 'marksman', floor: 1, x: -5.5, z: -21.0, yaw: 1.4, hp: 95, weapon: 'smg' },
        ],
      },
    ],
  },

  // ==================== MISSION 05: THE BLACKOUT ====================
  {
    number: 5,
    id: 'm05_blackout',
    title: '05. The Blackout',
    subtitle: 'Power Cut · Tactical Darkness',
    summary: 'The entire mansion plunges into darkness. Sweep shadowy corridors with your tactical flashlight and reboot the Security Breaker.',
    atmosphere: 'blackout',
    spawnFloor: 1,
    spawnX: 0,
    spawnZ: 12.2,
    spawnYaw: Math.PI,
    cinematic: {
      title: 'MISSION 05 · THE BLACKOUT',
      subtitle: 'Main breakers trip across all three floors. Trust your beam and footstep echoes.',
      from: [3.6, 6.9, 10.6],
      to: [-3.6, 6.9, 9.2],
      lookAt: [0, 1.4, -2.0],
      duration: 2.5,
    },
    steps: [
      {
        id: 'm05_s1',
        title: 'Survive the Dark Corridor Stalkers',
        instruction: 'Descend to the Central Grand Hall (F1) and defeat the night-vision stalkers.',
        roomId: 'grand_hall',
        floor: 0,
        kind: 'combat',
        lightingOverride: 'blackout',
        spawns: [
          { id: 'm05_e1', characterId: 'ethan', name: 'Blackout Stalker', archetype: 'brawler', floor: 0, x: -3.5, z: -2.0, yaw: 0.3, hp: 95, weapon: 'blade' },
          { id: 'm05_e2', characterId: 'daniel', name: 'Shadow Gunman', archetype: 'marksman', floor: 0, x: 3.5, z: -5.0, yaw: -0.3, hp: 90, weapon: 'pistol' },
        ],
      },
      {
        id: 'm05_s2',
        title: 'Restore the Estate Power Breaker',
        instruction: 'Reach the Security Surveillance Hub (North of Ballroom) and throw the Main Estate Power Breaker.',
        roomId: 'financial_office',
        floor: 0,
        kind: 'interact',
        interactableId: 'node_security_breaker',
        lightingOverride: 'gala_gold',
      },
    ],
  },

  // ==================== MISSION 06: THE HUNT ====================
  {
    number: 6,
    id: 'm06_hunt',
    title: '06. The Hunt',
    subtitle: 'Across Cinema, Pool & Penthouse',
    summary: 'Pursue the fleeing Syndicate Courier through the Private Cinema, Indoor Swimming Pool, and up to the Luxury Spa Bathroom.',
    atmosphere: 'red_alert',
    spawnFloor: 0,
    spawnX: -20.0,
    spawnZ: 10.0,
    spawnYaw: Math.PI / 2,
    cinematic: {
      title: 'MISSION 06 · THE HUNT',
      subtitle: 'Emergency strobes pulse red. Cut off the courier across every wing and floor.',
      from: [-28.0, 2.5, 14.0],
      to: [-27.0, 2.2, 4.0],
      lookAt: [-29.0, 1.3, 6.0],
      duration: 2.4,
    },
    steps: [
      {
        id: 'm06_s1',
        title: 'Check the Cinema Projector Booth',
        instruction: 'Enter the Private Cinema Room (Far West F1) and inspect the Projector Control Booth.',
        roomId: 'cinema',
        floor: 0,
        kind: 'interact',
        interactableId: 'node_cinema_reel',
      },
      {
        id: 'm06_s2',
        title: 'Intercept at the Indoor Swimming Pool',
        instruction: 'Cross to the East Wing Indoor Swimming Pool, defeat the poolside guards, and inspect the Cabana Terminal.',
        roomId: 'indoor_pool',
        floor: 0,
        kind: 'combat',
        lightingOverride: 'pool_aqua',
        spawns: [
          { id: 'm06_e1', characterId: 'ryan', name: 'Poolside Guard', archetype: 'marksman', floor: 0, x: 29.0, z: 4.0, yaw: Math.PI, hp: 100, weapon: 'smg' },
          { id: 'm06_e2', characterId: 'marcus', name: 'Spa Enforcer', archetype: 'brawler', floor: 0, x: 27.5, z: -6.0, yaw: 0, hp: 110, weapon: 'blade' },
        ],
      },
      {
        id: 'm06_s3',
        title: 'Corner the Courier in the Penthouse Bath (F2)',
        instruction: 'Head up to Floor 2 Penthouse Luxury Spa Bath and retrieve the Vault Keycard.',
        roomId: 'luxury_bathroom',
        floor: 1,
        kind: 'interact',
        interactableId: 'node_bath_clue',
      },
    ],
  },

  // ==================== MISSION 07: THE UNDERGROUND ====================
  {
    number: 7,
    id: 'm07_underground',
    title: '07. The Underground',
    subtitle: 'Garage Fleet & Cold-Blue Secret Lab',
    summary: 'Descend via Elevator or North Stairwell into Basement B1. Fight through the Secret Underground Lab and defeat The Lab Warden.',
    atmosphere: 'lab_blue',
    spawnFloor: -1,
    spawnX: 17.0,
    spawnZ: 5.0,
    spawnYaw: Math.PI,
    cinematic: {
      title: 'MISSION 07 · THE UNDERGROUND',
      subtitle: 'Below the marble foundations hums a forbidden cold-blue facility.',
      from: [12.0, -2.5, 10.0],
      to: [-12.0, -2.4, 2.0],
      lookAt: [-16.0, -3.5, 1.5],
      duration: 2.6,
    },
    steps: [
      {
        id: 'm07_s1',
        title: 'Reclaim the Garage Armory Cache',
        instruction: 'Search the Armored Sedan Trunk inside the Basement Parking Garage.',
        roomId: 'underground_garage',
        floor: -1,
        kind: 'interact',
        interactableId: 'node_garage_armory',
      },
      {
        id: 'm07_s2',
        title: 'Defeat the Lab Warden (Boss)',
        instruction: 'Enter the Secret Underground Lab and defeat Marcus Hale & his cryo security squad.',
        roomId: 'underground_lab',
        floor: -1,
        kind: 'combat',
        lightingOverride: 'lab_blue',
        spawns: [
          { id: 'm07_boss', characterId: 'marcus', name: 'Marcus Hale · Lab Warden', archetype: 'boss_warden', floor: -1, x: -15.0, z: 2.0, yaw: -Math.PI / 2, hp: 320, weapon: 'smg' },
          { id: 'm07_e2', characterId: 'ethan', name: 'Cryo Specialist', archetype: 'marksman', floor: -1, x: -11.0, z: -6.0, yaw: 0, hp: 100, weapon: 'pistol' },
          { id: 'm07_e3', characterId: 'daniel', name: 'Containment Guard', archetype: 'brawler', floor: -1, x: -11.0, z: 9.0, yaw: Math.PI, hp: 110, weapon: 'blade' },
        ],
      },
      {
        id: 'm07_s3',
        title: 'Purge the Bio-Cipher Mainframe',
        instruction: 'Interact with the Cryo Mainframe Console to erase Blackwood’s leverage.',
        roomId: 'underground_lab',
        floor: -1,
        kind: 'interact',
        interactableId: 'node_lab_core',
      },
    ],
  },

  // ==================== MISSION 08: THE WAR ====================
  {
    number: 8,
    id: 'm08_war',
    title: '08. The War',
    subtitle: 'Two Factions Collide Across the Atrium',
    summary: 'Open warfare erupts between The Circle and The Resistance. Fight alongside your allies inside the Central Hall and Dining Wing.',
    atmosphere: 'red_alert',
    spawnFloor: 0,
    spawnX: 0,
    spawnZ: 12.0,
    spawnYaw: Math.PI,
    cinematic: {
      title: 'MISSION 08 · THE WAR',
      subtitle: 'No more whispers. Rival strike teams breach the Central Grand Hall.',
      from: [-6.0, 4.2, 8.0],
      to: [6.0, 4.2, -4.0],
      lookAt: [0, 1.4, 2.0],
      duration: 2.5,
    },
    steps: [
      {
        id: 'm08_s1',
        title: 'Hold the Central Atrium With Allies',
        instruction: 'Fight alongside Isabella & Helena against the heavy assault wave in the Central Grand Hall.',
        roomId: 'grand_hall',
        floor: 0,
        kind: 'combat',
        lightingOverride: 'red_alert',
        spawns: [
          { id: 'm08_ally1', characterId: 'isabella', name: 'Isabella Reed (Ally)', archetype: 'ally', floor: 0, x: -3.2, z: 8.0, yaw: Math.PI, hp: 220, weapon: 'pistol' },
          { id: 'm08_ally2', characterId: 'helena', name: 'Helena Cross (Ally)', archetype: 'ally', floor: 0, x: 3.2, z: 8.0, yaw: Math.PI, hp: 220, weapon: 'smg' },
          { id: 'm08_e1', characterId: 'ryan', name: 'Shock Bruiser', archetype: 'juggernaut', floor: 0, x: -3.8, z: -3.5, yaw: 0, hp: 165, weapon: 'blade' },
          { id: 'm08_e2', characterId: 'ethan', name: 'Tactical Marksman', archetype: 'marksman', floor: 0, x: 3.8, z: -4.5, yaw: 0, hp: 115, weapon: 'smg' },
          { id: 'm08_e3', characterId: 'daniel', name: 'Vanguard Striker', archetype: 'brawler', floor: 0, x: 0, z: -6.5, yaw: 0, hp: 120, weapon: 'blade' },
        ],
      },
      {
        id: 'm08_s2',
        title: 'Break the Dining Wing Siege',
        instruction: 'Push into the Banquet Dining Hall and defeat the remaining faction lieutenants.',
        roomId: 'dining_hall',
        floor: 0,
        kind: 'combat',
        spawns: [
          { id: 'm08_e4', characterId: 'victoria', name: 'Syndicate Lieutenant', archetype: 'marksman', floor: 0, x: 18.0, z: 12.0, yaw: -1.5, hp: 140, weapon: 'smg' },
          { id: 'm08_e5', characterId: 'marcus', name: 'Armored Enforcer', archetype: 'juggernaut', floor: 0, x: 16.0, z: 8.0, yaw: -1.2, hp: 170, weapon: 'blade' },
        ],
      },
    ],
  },

  // ==================== MISSION 09: THE FINAL ALLIANCE ====================
  {
    number: 9,
    id: 'm09_alliance',
    title: '09. The Final Alliance',
    subtitle: 'True Identities Revealed in the Penthouse',
    summary: 'Ascend to the Master Penthouse Suite on Floor 2, uncover the truth behind Blackwood’s founders, and choose who stands with you.',
    atmosphere: 'warm_suite',
    spawnFloor: 1,
    spawnX: -7.2,
    spawnZ: 4.0,
    spawnYaw: Math.PI / 2,
    cinematic: {
      title: 'MISSION 09 · THE FINAL ALLIANCE',
      subtitle: 'Masks come off above the grand atrium. Your choice shapes the final night.',
      from: [-12.0, 6.9, 9.0],
      to: [-21.0, 6.7, -1.0],
      lookAt: [-19.0, 5.8, 2.0],
      duration: 2.6,
    },
    steps: [
      {
        id: 'm09_s1',
        title: 'Confront the Leaders at the War Table',
        instruction: 'Approach the Penthouse War Table in the Master Penthouse Suite (F2) to make your final alliance decision.',
        roomId: 'master_suite',
        floor: 1,
        kind: 'dialogue',
        interactableId: 'node_master_alliance',
        dialogue: [
          {
            speakerId: 'sophia',
            speakerName: 'Sophia Bennett',
            emotion: 'shocked',
            text: 'Listen closely: Victor was never protecting the family—he built the Lab beneath our feet. Meanwhile, the Resistance stole the outer key.',
          },
          {
            speakerId: 'helena',
            speakerName: 'Helena Cross',
            emotion: 'determined',
            text: 'Every card is on the table now. Who do you pledge the final hour to?',
            choices: [
              {
                id: 'ally_resistance',
                label: 'Stand with The Resistance — dismantle The Circle',
                effect: 'ally_resistance',
                replyLine: {
                  speakerId: 'helena',
                  speakerName: 'Helena Cross',
                  emotion: 'determined',
                  text: 'Then we strike together. Meet us down in the Grand Ballroom & Conservatory for the final reckoning.',
                },
              },
              {
                id: 'ally_circle',
                label: 'Reform The Circle — purge the traitors',
                effect: 'ally_circle',
                replyLine: {
                  speakerId: 'sophia',
                  speakerName: 'Sophia Bennett',
                  emotion: 'determined',
                  text: 'The dynasty survives through discipline. My loyalists will back your push downstairs.',
                },
              },
              {
                id: 'ally_independent',
                label: 'Claim Independence — answer to nobody',
                effect: 'ally_independent',
                replyLine: {
                  speakerId: 'isabella',
                  speakerName: 'Isabella Reed',
                  emotion: 'smirk',
                  text: 'A lone wolf inside a gilded cage. If you survive tonight, Blackwood Manor is yours alone.',
                },
              },
            ],
          },
        ],
      },
    ],
  },

  // ==================== MISSION 10: THE LAST NIGHT ====================
  {
    number: 10,
    id: 'm10_last_night',
    title: '10. The Last Night',
    subtitle: 'Final Showdown Beneath the Conservatory Storm',
    summary: 'Face the Syndicate Mastermind in a dramatic multi-phase boss battle across the Grand Ballroom & Winter Conservatory.',
    atmosphere: 'climax_storm',
    spawnFloor: 0,
    spawnX: 0,
    spawnZ: 8.5,
    spawnYaw: 0,
    cinematic: {
      title: 'MISSION 10 · THE LAST NIGHT',
      subtitle: 'Lightning splits the Conservatory skylight. One final battle decides Blackwood Manor.',
      from: [-5.5, 3.0, 22.0],
      to: [5.5, 3.0, 19.0],
      lookAt: [0, 1.5, 24.5],
      duration: 2.8,
    },
    steps: [
      {
        id: 'm10_s1',
        title: 'Break the Inner Guard in the Ballroom',
        instruction: 'Fight your way through the Grand Ballroom vanguard.',
        roomId: 'council_room',
        floor: 0,
        kind: 'combat',
        lightingOverride: 'climax_storm',
        spawns: [
          { id: 'm10_e1', characterId: 'ethan', name: 'Inner Sanctum Gunner', archetype: 'marksman', floor: 0, x: -4.0, z: -16.0, yaw: 0.2, hp: 130, weapon: 'smg' },
          { id: 'm10_e2', characterId: 'daniel', name: 'Elite Duelist', archetype: 'brawler', floor: 0, x: 4.0, z: -16.0, yaw: -0.2, hp: 145, weapon: 'blade' },
        ],
      },
      {
        id: 'm10_s2',
        title: 'Defeat the Syndicate Mastermind',
        instruction: 'Confront and defeat Victor Black inside the Glass Winter Conservatory!',
        roomId: 'garden',
        floor: 0,
        kind: 'combat',
        lightingOverride: 'climax_storm',
        spawns: [
          { id: 'm10_boss', characterId: 'victor', name: 'Victor Black · Syndicate Mastermind', archetype: 'boss_mastermind', floor: 0, x: 0, z: 24.5, yaw: Math.PI, hp: 460, weapon: 'smg' },
          { id: 'm10_g1', characterId: 'victoria', name: 'Mastermind Bodyguard', archetype: 'juggernaut', floor: 0, x: -5.5, z: 23.0, yaw: 2.6, hp: 160, weapon: 'blade' },
        ],
      },
      {
        id: 'm10_s3',
        title: 'Seal the Fate of Blackwood Manor',
        instruction: 'Approach the Conservatory Finale Fountain to trigger the closing sequence.',
        roomId: 'garden',
        floor: 0,
        kind: 'dialogue',
        interactableId: 'node_final_altar',
        dialogue: [
          {
            speakerId: 'isabella',
            speakerName: 'Isabella Reed',
            emotion: 'calm',
            text: 'Dawn is breaking above the glass skylight. Every corridor of Blackwood Manor is finally silent.',
          },
          {
            speakerId: 'isabella',
            speakerName: 'Isabella Reed',
            emotion: 'determined',
            text: 'Your name will echo through every ledger in the city. The Last Night is yours.',
          },
        ],
      },
    ],
  },
];
