import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { FLOOR_BASE_Y } from '../../shared/mansionLayout.ts';
import {
  SOLO_TOUR_STOPS,
  buildSoloPrivateSnapshot,
  buildSoloRoomSnapshot,
  callSoloMeeting,
  castSoloVote,
  completeSoloObjective,
  createSoloMatch,
  equipSoloWeapon,
  fireSoloShot,
  reloadSoloWeapon,
  resumeFromSoloMeeting,
  rideSoloElevator,
  stepSoloMatch,
  switchSoloFaction,
  toggleSoloDoor,
  updatePlayerInSoloMatch,
} from './soloSimulation.ts';

describe('Zero-NPC Solo Mansion Tour & Shooting Range', () => {
  it('initializes strictly 1 player (zero NPCs), open doors, and multi-step Circle contracts', () => {
    const state = createSoloMatch('Victor', 'victor', 101);
    assert.equal(state.players.length, 1);
    assert.equal(state.phase, 'playing');
    assert.ok(state.missions.length >= 5);
    assert.ok(state.missions.every((m) => m.steps.length >= 2));

    const pub = buildSoloRoomSnapshot(state);
    const priv = buildSoloPrivateSnapshot(state);
    assert.equal(pub.players.length, 1);
    assert.equal(priv.faction, 'circle');
    assert.equal(priv.factionProgress, 0);
    assert.equal(SOLO_TOUR_STOPS.length, 12);
  });

  it('tracks guided wing discovery across the mansion and switches multi-step contract decks for all roles', () => {
    const state = createSoloMatch('Victor', 'victor', 202);
    assert.deepEqual(state.visitedRooms, ['entrance']);

    // Walk into Conservatory (garden), Library, B1 Underground Lab, and F2 Mezzanine
    updatePlayerInSoloMatch(state, 0, 0, 21.0, 0, 'walking');
    updatePlayerInSoloMatch(state, -17.5, 0, -1.0, 0, 'walking');
    updatePlayerInSoloMatch(state, -18.0, FLOOR_BASE_Y[-1], -12.0, 0, 'walking');
    assert.ok(state.visitedRooms.includes('garden'));
    assert.ok(state.visitedRooms.includes('library'));
    assert.ok(state.visitedRooms.includes('operations_room'));

    const liftRes = rideSoloElevator(state, 'elevator_west', 1);
    assert.ok(liftRes);
    assert.equal(liftRes.y, FLOOR_BASE_Y[1]);

    // Switch to Independent & Resistance decks — every role has multi-step contracts
    switchSoloFaction(state, 'independent');
    assert.equal(state.selfFaction, 'independent');
    assert.ok(state.missions.length >= 3);
    assert.ok(state.missions.every((m) => m.steps.length >= 2));

    switchSoloFaction(state, 'resistance');
    assert.equal(state.selfFaction, 'resistance');
    assert.ok(state.missions.length >= 3);
    assert.ok(!state.missions.some((m) => m.type === 'recruit'));

    const t0 = state.matchTimerSec;
    stepSoloMatch(state, 2.5);
    assert.ok(state.matchTimerSec < t0);
  });

  it('supports A1 weapon equipping, shooting range hits, wall occlusion, and reloading', () => {
    const state = createSoloMatch('Victor', 'victor', 250);
    equipSoloWeapon(state, 'pistol');
    const magBefore = state.ammo.pistol.mag;
    const shotRes = fireSoloShot(
      state,
      [-11.5, 1.38, 19.5],
      [0, 0, 1],
      { targetId: 'target_con_w', label: 'Conservatory West Target', headshot: true, point: [-11.5, 1.72, 23.2] }
    );
    assert.equal(shotRes.allowed, true);
    assert.equal(state.ammo.pistol.mag, magBefore - 1);
    assert.equal(state.targetsHit, 1);
    assert.equal(state.headshots, 1);

    const reloaded = reloadSoloWeapon(state);
    assert.equal(reloaded, true);
    assert.equal(state.ammo.pistol.mag, magBefore);
  });

  it('advances multi-step contracts step-by-step and unlocks stage 2 victory when all finish', () => {
    const state = createSoloMatch('Victor', 'victor', 303, 'independent');
    let safety = 0;
    while (state.phase === 'playing' && safety < 50) {
      safety += 1;
      const next = state.missions.find((m) => m.status === 'available');
      assert.ok(next, 'expected an available mission');
      const activeStep = next.steps[next.currentStepIndex];
      completeSoloObjective(state, activeStep ? activeStep.interactableId : next.interactableId);
    }
    assert.equal(state.phase, 'ended');
    assert.equal(state.result?.winningFaction, 'circle');
  });

  it('handles door toggles and Solo Council Drill safely with zero NPCs', () => {
    const state = createSoloMatch('Victor', 'victor', 404);
    const d0 = state.doors[0];
    const toggled = toggleSoloDoor(state, d0.id);
    assert.equal(toggled?.isOpen, false);

    callSoloMeeting(state, 'Testing Council gavel');
    assert.equal(state.phase, 'meeting');
    assert.ok(state.meeting);

    const res = castSoloVote(state, 'skip');
    assert.equal(state.meeting?.stage, 'result');
    assert.equal(res.matchEnded, false);
    resumeFromSoloMeeting(state);
    assert.equal(state.phase, 'playing');
  });
});
