import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  CAMPAIGN_ROOMS,
  FLOOR_BASE_Y,
  FLOOR_HEIGHT,
  getCampaignRoomAt,
  getFloorFromY,
  getMultiFloorHeightAt,
  raycastMultiFloor,
  resolveMultiFloorCollision,
} from './campaignMansion.ts';
import { TOP_10_MISSIONS } from './campaignMissions.ts';

describe('Multi-Floor Enclosed Mansion & 10 Missions', () => {
  it('contains all 3 vertical floors and all luxury rooms strictly indoors', () => {
    const floors = new Set(CAMPAIGN_ROOMS.map((r) => r.floor));
    assert.deepEqual([...floors].sort(), [-1, 0, 1]);

    assert.equal(getCampaignRoomAt(0, 0, 14), 'entrance');
    assert.equal(getCampaignRoomAt(-28, 0, 10), 'cinema');
    assert.equal(getCampaignRoomAt(28, 0, 0), 'indoor_pool');
    assert.equal(getCampaignRoomAt(-18, FLOOR_HEIGHT, 0), 'master_suite');
    assert.equal(getCampaignRoomAt(-18, FLOOR_HEIGHT, -20), 'luxury_bathroom');
    assert.equal(getCampaignRoomAt(16, -FLOOR_HEIGHT, 0), 'underground_garage');
    assert.equal(getCampaignRoomAt(-14, -FLOOR_HEIGHT, 0), 'underground_lab');
  });

  it('smoothly elevates along Grand Staircases between F1 and F2 and B1', () => {
    const baseY = getMultiFloorHeightAt(-6.4, 9.4, 0);
    const midY = getMultiFloorHeightAt(-6.4, 5.4, 1.5);
    const topY = getMultiFloorHeightAt(-6.4, 1.4, 4.2);
    assert.equal(baseY, 0);
    assert.ok(midY > 1.8 && midY < 3.0, `Expected mid stair height, got ${midY}`);
    assert.ok(Math.abs(topY - FLOOR_HEIGHT) < 0.01);

    const bMidY = getMultiFloorHeightAt(9.0, -24.0, -2.0);
    assert.ok(bMidY > -3.0 && bMidY < -1.5, `Expected basement stair height, got ${bMidY}`);
    assert.equal(getFloorFromY(-4.8), -1);
    assert.equal(getFloorFromY(4.8), 1);
  });

  it('keeps walls isolated by floor so F2 walking is not blocked by F1 walls', () => {
    const posF2 = resolveMultiFloorCollision(0, FLOOR_HEIGHT, -9.0, 0.4, new Set());
    assert.ok(Math.abs(posF2.z - -9.0) < 0.05);
    const hitF1 = raycastMultiFloor(0, 1.4, 14, 0, 0, 1, 20, new Set());
    assert.ok(hitF1 < 18, 'Expected enclosed mansion wall hit');
  });

  it('includes all 10 named cinematic missions in exact sequence', () => {
    assert.equal(TOP_10_MISSIONS.length, 10);
    const titles = TOP_10_MISSIONS.map((m) => m.title);
    assert.ok(titles[0].includes('The Arrival'));
    assert.ok(titles[4].includes('The Blackout'));
    assert.ok(titles[6].includes('The Underground'));
    assert.ok(titles[9].includes('The Last Night'));
  });
});
