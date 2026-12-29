import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DOOR_SPECS,
  FLOOR_BASE_Y,
  WORLD_BOUNDS,
  getCeilingAt,
  getDetailedRoomAt,
  getMultiFloorHeightAt,
  getRoomAt,
  raycastEnvironment,
  resolveCircleAABBCollision,
} from './mansionLayout.ts';

describe('Unified 3-Floor Enclosed Mansion Layout & Collision', () => {
  it('classifies key interior rooms across F1, F2, and B1 accurately', () => {
    assert.equal(getRoomAt(0, 14.8, 0), 'entrance');
    assert.equal(getRoomAt(0, 21.0, 0), 'garden'); // Enclosed Winter Conservatory
    assert.equal(getRoomAt(0, 1.5, 0), 'grand_hall');
    assert.equal(getRoomAt(0, -16.0, 0), 'council_room');
    assert.equal(getRoomAt(-18.0, -1.0, 0), 'library');
    assert.equal(getRoomAt(18.0, -1.0, 0), 'kitchen');
    assert.equal(getRoomAt(-5.0, -25.0, 0), 'financial_office');
    // B1 Underground Archive & Laboratory
    assert.equal(getRoomAt(-5.0, -25.0, FLOOR_BASE_Y[-1]), 'basement_archive');
    assert.equal(getRoomAt(-18.0, -12.0, FLOOR_BASE_Y[-1]), 'operations_room');
    // F2 Penthouse Suites
    assert.equal(getDetailedRoomAt(-18.0, FLOOR_BASE_Y[1], 10.0).id, 'master_suite');
    assert.equal(getDetailedRoomAt(0, FLOOR_BASE_Y[1], -15.0).floor, 1);
  });

  it('provides finite enclosed ceilings across all three floors including double-height Grand Atrium', () => {
    const hallCeil = getCeilingAt(0, 1.5, 0);
    const gardenCeil = getCeilingAt(0, 21.0, 0);
    const archiveCeil = getCeilingAt(-5.0, -25.0, FLOOR_BASE_Y[-1]);
    assert.ok(hallCeil >= 8.5 && hallCeil <= 10.2, `expected double-height atrium ceiling, got ${hallCeil}`);
    assert.ok(gardenCeil >= 4.0 && gardenCeil <= 5.5, `expected conservatory skylight, got ${gardenCeil}`);
    assert.ok(archiveCeil >= -1.0 && archiveCeil <= 0.2, `expected B1 vault ceiling below F1, got ${archiveCeil}`);
  });

  it('computes smooth vertical height along the Grand Atrium staircases', () => {
    const midY = getMultiFloorHeightAt(-6.4, 5.4, 1.5);
    assert.ok(midY > 1.0 && midY < 3.8, `expected mid-stair elevation, got ${midY}`);
  });

  it('keeps players inside enclosed mansion perimeter bounds', () => {
    const outsideEast = resolveCircleAABBCollision(100, 0, 0.4, new Set(), 0);
    assert.ok(outsideEast.x <= WORLD_BOUNDS.maxX);
    const outsideSouth = resolveCircleAABBCollision(0, 100, 0.4, new Set(), 0);
    assert.ok(outsideSouth.z <= WORLD_BOUNDS.maxZ);
  });

  it('blocks closed doors while allowing passage through open doors', () => {
    const door = DOOR_SPECS.find((d) => d.axis === 'z' && (d.floor ?? 0) === 0);
    assert.ok(door, 'expected an F1 z-axis door');
    const closed = new Set([door.id]);
    const blocked = resolveCircleAABBCollision(door.x, door.z, 0.42, closed, door.y ?? 0);
    const distFromClosedDoor = Math.hypot(blocked.x - door.x, blocked.z - door.z);
    assert.ok(distFromClosedDoor > 0.3, 'closed door should push player back');

    const opened = resolveCircleAABBCollision(door.x, door.z, 0.42, new Set(), door.y ?? 0);
    assert.ok(Math.hypot(opened.x - door.x, opened.z - door.z) < 0.05);
  });

  it('pulls third-person camera raycast inward before hitting south conservatory glass wall', () => {
    // South conservatory wall sits at z = 31.0 in unified 3-floor Blackwood Manor
    const hitDist = raycastEnvironment(0, 1.6, 27.0, 0, 0, 1, 6.0, new Set());
    assert.ok(hitDist < 4.5, `expected wall hit closer than 4.5m, got ${hitDist}`);
  });
});
