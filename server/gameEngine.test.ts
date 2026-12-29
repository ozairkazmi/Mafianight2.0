import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { CHARACTERS } from '../shared/characters.ts';
import { ELEVATOR_SHAFTS, FLOOR_BASE_Y, INTERACTABLES } from '../shared/mansionLayout.ts';
import { GameEngine, type InternalRoom } from './gameEngine.ts';

function setupTenPlayerMatch(): {
  engine: GameEngine;
  room: InternalRoom;
  playerIds: string[];
} {
  const engine = new GameEngine();
  const room = engine.createRoom('Syndicate Manor Test');
  const playerIds: string[] = [];

  for (let i = 0; i < 10; i++) {
    const joined = engine.joinRoom(room.code, `Player ${i + 1}`, CHARACTERS[i].id);
    if (!joined.ok) throw new Error(joined.message);
    playerIds.push(joined.value.player.id);
    if (i > 0) {
      const r = engine.setReady(room, joined.value.player.id, true);
      assert.equal(r.ok, true);
    }
  }

  const started = engine.startMatch(room, playerIds[0]);
  assert.equal(started.ok, true);
  // All players skip cinematic_intro -> role_reveal, then enter playing
  for (const pid of playerIds) {
    engine.skipIntro(room, pid);
  }
  engine.skipIntro(room, playerIds[0]);
  return { engine, room, playerIds };
}

describe('Server GameEngine Rules, Privacy, Combat & Multi-Step Missions', () => {
  it('enforces zero NPCs, strict Circle/Independent secrecy, and full Resistance dossier knowledge', () => {
    const { engine, room, playerIds } = setupTenPlayerMatch();
    assert.equal(room.players.size, 10);
    assert.equal(room.phase, 'playing');

    const pub = engine.buildRoomPublicState(room);
    for (const p of pub.players) {
      assert.equal('faction' in p, false);
      assert.equal('startingFaction' in p, false);
    }

    for (const pid of playerIds) {
      const player = room.players.get(pid)!;
      const priv = engine.buildPrivateKnowledge(room, player)!;
      assert.ok(priv);
      if (priv.faction === 'resistance') {
        assert.equal(priv.knownPlayers.length, 9);
        const reasons = new Set(priv.knownPlayers.map((k) => k.reason));
        assert.ok(reasons.has('circle_dossier'));
        assert.ok(reasons.has('resistance_partner'));
      } else {
        assert.equal(priv.knownPlayers.length, 0);
      }

      // Every role (Circle, Resistance, AND Independent) receives multi-step Mafia missions
      assert.ok(priv.missions.length > 0, `expected missions for ${priv.faction}`);
      assert.ok(priv.missions.some((m) => m.steps.length >= 2));
    }
  });

  it('advances multi-step Mafia contracts step-by-step for Independents and Circle', () => {
    const { engine, room, playerIds } = setupTenPlayerMatch();

    const indepId = playerIds.find((id) => room.players.get(id)?.faction === 'independent');
    assert.ok(indepId);
    const indep = room.players.get(indepId)!;
    const privBefore = engine.buildPrivateKnowledge(room, indep)!;
    const mission = privBefore.missions[0];
    assert.ok(mission.steps.length >= 2);

    const step0 = mission.steps[0];
    const step0Obj = room.independentMissions.get(indepId)!.get(mission.id)!;
    assert.equal(step0Obj.currentStepIndex, 0);

    const spec0 = INTERACTABLES.find((i) => i.id === step0.interactableId)!;
    indep.transform.x = spec0.x;
    indep.transform.y = FLOOR_BASE_Y[spec0.floor ?? 0];
    indep.transform.z = spec0.z;

    const res1 = engine.completeMission(room, indepId, mission.id);
    assert.equal(res1.ok, true);
    if (res1.ok) {
      assert.equal(res1.value.stepCompleted, true);
      assert.equal(res1.value.mission.status, 'in_progress');
    }
    assert.equal(step0Obj.currentStepIndex, 1);
  });

  it('enforces wall occlusion and server-authoritative headshot combat', () => {
    const { engine, room, playerIds } = setupTenPlayerMatch();
    const shooter = room.players.get(playerIds[0])!;
    const target = room.players.get(playerIds[1])!;

    shooter.transform.x = 0;
    shooter.transform.z = 4.0;
    target.transform.x = 0;
    target.transform.z = -1.0;

    const equip = engine.equipWeapon(room, shooter.id, 'pistol');
    assert.equal(equip.ok, true);

    const hpBefore = target.hp + target.armor;
    const shot = engine.fireWeapon(room, shooter.id, [0, 1.4, 4.0], [0, 0.04, -1]);
    assert.equal(shot.ok, true);
    if (shot.ok) {
      assert.equal(shot.value.shot.hitPlayerId, target.id);
      assert.ok(target.hp + target.armor < hpBefore);
    }

    // Solid masonry walls along z = 2.0 separate West Wing (x = -15) from East Wing (x = 15)
    shooter.transform.x = -15.0;
    shooter.transform.z = 2.0;
    target.transform.x = 15.0;
    target.transform.z = 2.0;
    shooter.lastShotAt = 0;
    const hpBlockedBefore = target.hp + target.armor;
    const blockedShot = engine.fireWeapon(room, shooter.id, [-15.0, 1.4, 2.0], [1, 0, 0]);
    assert.equal(blockedShot.ok, true);
    if (blockedShot.ok) {
      assert.equal(blockedShot.value.shot.hitPlayerId, null);
      assert.equal(target.hp + target.armor, hpBlockedBefore);
    }
  });

  it('resolves Council votes strictly when plurality exceeds Skip votes', () => {
    const { engine, room, playerIds } = setupTenPlayerMatch();
    room.meetingCooldownUntil = 0;
    const called = engine.callMeeting(room, playerIds[0], 'Suspicious movement near Vault');
    assert.equal(called.ok, true);

    room.meeting!.stage = 'voting';
    const targetId = playerIds[2];
    for (let i = 0; i < 10; i++) {
      const voteFor = i < 6 ? targetId : 'skip';
      engine.castVote(room, playerIds[i], voteFor);
    }
    assert.equal(room.meeting!.stage, 'result');
    assert.equal(room.meeting!.result?.eliminatedPlayerId, targetId);
    assert.equal(room.players.get(targetId)?.status, 'eliminated');
  });

  it('supports 3-floor elevator travel and blocks cross-floor shots between B1, F1, and F2', () => {
    const { engine, room, playerIds } = setupTenPlayerMatch();
    const rider = room.players.get(playerIds[0])!;
    const victim = room.players.get(playerIds[1])!;
    const shaft = ELEVATOR_SHAFTS[0];

    rider.transform.x = shaft.panelX;
    rider.transform.y = 0;
    rider.transform.z = shaft.panelZ;

    // Ride West Private Elevator up to F2
    const up = engine.rideElevator(room, rider.id, shaft.id, 1);
    assert.equal(up.ok, true);
    if (up.ok) {
      assert.equal(up.value.floor, 1);
      assert.equal(up.value.transform.y, FLOOR_BASE_Y[1]);
    }

    // Verify F2 shooter cannot hit F1 player directly below
    victim.transform.x = shaft.panelX;
    victim.transform.y = 0;
    victim.transform.z = shaft.panelZ - 2.0;
    engine.equipWeapon(room, rider.id, 'pistol');
    rider.lastShotAt = 0;
    const hpBefore = victim.hp + victim.armor;
    const crossFloorShot = engine.fireWeapon(
      room,
      rider.id,
      [shaft.panelX, FLOOR_BASE_Y[1] + 1.4, shaft.panelZ],
      [0, -0.5, -0.86]
    );
    assert.equal(crossFloorShot.ok, true);
    if (crossFloorShot.ok) {
      assert.equal(crossFloorShot.value.shot.hitPlayerId, null);
      assert.equal(victim.hp + victim.armor, hpBefore);
    }

    // Ride down to B1 Underground Garage / Lab
    const down = engine.rideElevator(room, rider.id, shaft.id, -1);
    assert.equal(down.ok, true);
    if (down.ok) {
      assert.equal(down.value.floor, -1);
      assert.equal(down.value.transform.y, FLOOR_BASE_Y[-1]);
    }

    // Verify unified B1 archive vault door exists
    assert.ok(room.doors.has('c_door_archive_b1'));
  });
});
