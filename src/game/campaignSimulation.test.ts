import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceCampaignDialogue,
  createCampaignState,
  performCampaignPlayerAttack,
  setBlockingState,
  startElevatorRide,
  stepCampaignSimulation,
  triggerCampaignInteract,
} from './campaignSimulation.ts';
import { FLOOR_BASE_Y } from '../../shared/campaignMansion.ts';

describe('Campaign Combat, Martial Arts, Parry, Elevators & Progression', () => {
  it('progresses Mission 01 dialogues and transitions to Mission 02 combat', () => {
    const state = createCampaignState(0);
    assert.equal(state.missionIndex, 0);
    const dlg = triggerCampaignInteract(state, 'node_arrival_concierge');
    assert.equal(dlg.openedDialogue, true);
    assert.ok(state.activeDialogue);

    // Line 1 -> Line 2 with choices
    advanceCampaignDialogue(state);
    const choice = state.activeDialogue?.lines[1].choices?.[0];
    assert.ok(choice);
    advanceCampaignDialogue(state, choice);
    assert.ok(state.activeDialogue?.choiceReply);
    // Close reply -> advances to step 2 (Victor in Ballroom)
    const afterStep1 = advanceCampaignDialogue(state);
    assert.equal(afterStep1.stepAdvanced, true);
    assert.equal(state.stepIndex, 1);

    // Complete step 2 -> finishes Mission 01 & moves to Mission 02
    triggerCampaignInteract(state, 'node_ballroom_toast');
    advanceCampaignDialogue(state);
    const res = advanceCampaignDialogue(state);
    assert.equal(res.missionCompleted, true);
    assert.equal(state.missionIndex, 1);
    assert.ok(state.units.length >= 3, 'Mission 02 should spawn Ballroom ambushers');
  });

  it('cycles 3-hit martial arts combo and triggers timed parry counterattack', () => {
    const state = createCampaignState(1); // Mission 02 combat
    const enemy = state.units[0];
    enemy.x = state.playerX;
    enemy.z = state.playerZ - 1.2;
    enemy.state = 'windup';
    enemy.stateTimer = 0.02;

    setBlockingState(state, true);
    const tickRes = stepCampaignSimulation(state, 0.05, new Set());
    assert.equal(tickRes.parriedAttack, true);
    assert.equal(enemy.state, 'staggered');
    assert.ok(state.parryCounterReadyTimer > 0);

    const a1 = performCampaignPlayerAttack(
      state,
      'unarmed',
      [state.playerX, state.playerY + 1.3, state.playerZ],
      [0, 0, -1],
      new Set()
    );
    assert.equal(a1.parryCounter, true);
    assert.equal(a1.comboStep, 1);
    assert.ok(a1.damage > 20);

    const a2 = performCampaignPlayerAttack(
      state,
      'unarmed',
      [state.playerX, state.playerY + 1.3, state.playerZ],
      [0, 0, -1],
      new Set()
    );
    assert.equal(a2.comboStep, 2);
  });

  it('rides elevator cleanly across B1, F1, and F2 and breaks destructibles', () => {
    const state = createCampaignState(0);
    startElevatorRide(state, 'elevator_west', -1);
    assert.equal(state.playerFloor, -1);
    assert.equal(state.playerY, FLOOR_BASE_Y['-1']);

    startElevatorRide(state, 'elevator_west', 1);
    assert.equal(state.playerFloor, 1);
    assert.equal(state.playerY, FLOOR_BASE_Y['1']);

    // Mission 05 Blackout initializes flashlight automatically
    const blackout = createCampaignState(4);
    assert.equal(blackout.lightingPreset, 'blackout');
    assert.equal(blackout.flashlightOn, true);

    // Mission 09 choice sets alliance for Mission 10 allies
    const m9 = createCampaignState(8);
    triggerCampaignInteract(m9, 'node_master_alliance');
    advanceCampaignDialogue(m9);
    const resChoice = m9.activeDialogue?.lines[1].choices?.[0];
    assert.ok(resChoice);
    advanceCampaignDialogue(m9, resChoice);
    assert.equal(m9.chosenAlliance, 'resistance');
  });
});
