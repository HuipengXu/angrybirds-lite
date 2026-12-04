import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PHYSICS_CONSTANTS,
  calculateImpactDamage,
  calculateLevelStars,
  calculateUnusedBirdBonus,
  clampSlingshotPull,
  computeLaunchVelocity,
  createInitialProgress,
  mergeProgress,
  predictTrajectory,
} from './physicsLogic';
import { CAMPAIGN_LEVELS, getDailyChallengeLevel } from './levels';

test('clampSlingshotPull constrains drag distance to max radius and above ground', () => {
  const anchor = PHYSICS_CONSTANTS.SLINGSHOT_ANCHOR;
  const farPull = clampSlingshotPull(anchor, { x: anchor.x - 10, y: anchor.y - 10 });
  const dist = Math.hypot(farPull.x - anchor.x, farPull.y - anchor.y);
  assert.ok(dist <= PHYSICS_CONSTANTS.MAX_PULL_RADIUS + 1e-6);
  assert.ok(farPull.y >= 0.55);
});

test('computeLaunchVelocity fires opposite to pull direction', () => {
  const anchor = { x: 6, y: 3 };
  const pull = { x: 4, y: 2 };
  const vel = computeLaunchVelocity(anchor, pull, 8);
  assert.equal(vel.x, 16);
  assert.equal(vel.y, 8);
});

test('predictTrajectory follows kinematic parabola under Box2D gravity', () => {
  const start = { x: 6, y: 3 };
  const vel = { x: 14, y: 12 };
  const pts = predictTrajectory(start, vel, 10, 0.1, -10);
  assert.ok(pts.length > 0);
  // At t = 0.1s: x = 6 + 1.4 = 7.4, y = 3 + 1.2 - 0.05 = 4.15
  assert.ok(Math.abs(pts[0].x - 7.4) < 1e-6);
  assert.ok(Math.abs(pts[0].y - 4.15) < 1e-6);
});

test('calculateImpactDamage applies material multipliers and ignores micro-impulses', () => {
  assert.equal(calculateImpactDamage(0.5, 'wood', 'red'), 0);

  const blueVsIce = calculateImpactDamage(4.0, 'ice', 'blue');
  const redVsIce = calculateImpactDamage(4.0, 'ice', 'red');
  assert.ok(blueVsIce > redVsIce * 2, 'Blue bird should deal >2x damage to ice');

  const yellowVsWood = calculateImpactDamage(4.0, 'wood', 'yellow');
  const blueVsWood = calculateImpactDamage(4.0, 'wood', 'blue');
  assert.ok(yellowVsWood > blueVsWood * 1.8, 'Yellow bird should excel against wood');

  const blackVsStone = calculateImpactDamage(4.0, 'stone', 'black');
  const redVsStone = calculateImpactDamage(4.0, 'stone', 'red');
  assert.ok(blackVsStone > redVsStone * 1.8, 'Black bird should excel against stone');
});

test('calculateLevelStars and unused bird bonus compute accurate rewards', () => {
  assert.equal(calculateUnusedBirdBonus(2), 20000);
  assert.equal(calculateUnusedBirdBonus(-1), 0);

  assert.equal(calculateLevelStars(50000, [15000, 25000, 35000], false), 0);
  assert.equal(calculateLevelStars(12000, [15000, 25000, 35000], true), 1);
  assert.equal(calculateLevelStars(26000, [15000, 25000, 35000], true), 2);
  assert.equal(calculateLevelStars(36000, [15000, 25000, 35000], true), 3);
});

test('daily challenge generator is deterministic per date and distinct across dates', () => {
  const dayA1 = getDailyChallengeLevel('2026-12-03');
  const dayA2 = getDailyChallengeLevel('2026-12-03');
  const dayB = getDailyChallengeLevel('2026-12-04');

  assert.deepEqual(dayA1, dayA2);
  assert.notEqual(dayA1.id, dayB.id);
  assert.ok(dayA1.pigs.length >= 3);
  assert.ok(dayA1.blocks.length >= 10);
});

test('campaign levels all have valid non-overlapping geometry above ground', () => {
  assert.equal(CAMPAIGN_LEVELS.length, 12);
  for (const level of CAMPAIGN_LEVELS) {
    assert.ok(level.birds.length >= 3, `${level.id} needs >=3 birds`);
    assert.ok(level.pigs.length >= 2, `${level.id} needs >=2 pigs`);
    assert.ok(
      level.starThresholds[0] < level.starThresholds[1] &&
        level.starThresholds[1] < level.starThresholds[2],
      `${level.id} thresholds must be strictly increasing`
    );

    for (const blk of level.blocks) {
      assert.ok(blk.y - blk.height / 2 >= -0.01, `Block ${blk.id} penetrates ground`);
      assert.ok(
        blk.x + blk.width / 2 < PHYSICS_CONSTANTS.WORLD_WIDTH,
        `Block ${blk.id} exceeds world width`
      );
    }

    // Verify no two blocks significantly interpenetrate at spawn
    for (let i = 0; i < level.blocks.length; i++) {
      const a = level.blocks[i];
      for (let j = i + 1; j < level.blocks.length; j++) {
        const b = level.blocks[j];
        const overlapX = Math.min(a.x + a.width / 2, b.x + b.width / 2) - Math.max(a.x - a.width / 2, b.x - b.width / 2);
        const overlapY = Math.min(a.y + a.height / 2, b.y + b.height / 2) - Math.max(a.y - a.height / 2, b.y - b.height / 2);
        assert.ok(
          !(overlapX > 0.05 && overlapY > 0.05),
          `${level.id}: blocks ${a.id} and ${b.id} overlap (${overlapX.toFixed(2)} x ${overlapY.toFixed(2)})`
        );
      }
    }

    for (const p of level.pigs) {
      assert.ok(p.y - p.radius >= -0.01, `Pig ${p.id} penetrates ground`);
      for (const blk of level.blocks) {
        const overlapX = Math.min(p.x + p.radius, blk.x + blk.width / 2) - Math.max(p.x - p.radius, blk.x - blk.width / 2);
        const overlapY = Math.min(p.y + p.radius, blk.y + blk.height / 2) - Math.max(p.y - p.radius, blk.y - blk.height / 2);
        assert.ok(
          !(overlapX > 0.08 && overlapY > 0.08),
          `${level.id}: pig ${p.id} overlaps block ${blk.id}`
        );
      }
    }
  }
});

test('mergeProgress retains highest scores, stars, unlocks, and mission counts', () => {
  const local = createInitialProgress('2026-12-03');
  local.levels['lvl-1'] = { bestScore: 28000, stars: 2, cleared: true };
  local.highestUnlockedIndex = 1;
  local.daily.pigsDefeated = 4;

  const remote = createInitialProgress('2026-12-03');
  remote.levels['lvl-1'] = { bestScore: 32000, stars: 3, cleared: true };
  remote.levels['lvl-2'] = { bestScore: 24000, stars: 1, cleared: true };
  remote.highestUnlockedIndex = 2;
  remote.daily.pigsDefeated = 2;
  remote.daily.blocksDestroyed = 20;
  remote.tutorialCompleted = true;

  const merged = mergeProgress(local, remote, '2026-12-03');
  assert.equal(merged.levels['lvl-1'].bestScore, 32000);
  assert.equal(merged.levels['lvl-1'].stars, 3);
  assert.equal(merged.levels['lvl-2'].cleared, true);
  assert.equal(merged.highestUnlockedIndex, 2);
  assert.equal(merged.daily.pigsDefeated, 4);
  assert.equal(merged.daily.blocksDestroyed, 20);
  assert.equal(merged.tutorialCompleted, true);
  assert.equal(merged.totalStars, 4);
});
