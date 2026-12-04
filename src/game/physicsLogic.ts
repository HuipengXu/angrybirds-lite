import type {
  BirdMeta,
  BirdType,
  DailyMission,
  DailyMissionState,
  MaterialMeta,
  MaterialType,
  PigMeta,
  PigType,
  PlayerProgress,
  Vec2Point,
} from './types';

export const PHYSICS_CONSTANTS = {
  GRAVITY: -14.5,
  SLINGSHOT_ANCHOR: { x: 6.2, y: 3.15 } as Vec2Point,
  MAX_PULL_RADIUS: 2.55,
  MIN_PULL_LAUNCH: 0.45,
  LAUNCH_SPEED_MULTIPLIER: 8.6,
  MIN_DAMAGE_IMPULSE: 1.55,
  IMPULSE_TO_DAMAGE: 13.8,
  UNUSED_BIRD_BONUS: 10000,
  WORLD_WIDTH: 48,
  WORLD_HEIGHT: 26,
  GROUND_Y: 0,
  TNT_RADIUS: 4.3,
  TNT_FORCE: 26,
  TNT_MAX_DAMAGE: 165,
  RED_SONIC_RADIUS: 3.8,
  RED_SONIC_FORCE: 13.5,
  BLACK_BLAST_RADIUS: 5.0,
  BLACK_BLAST_FORCE: 32,
  BLACK_BLAST_DAMAGE: 195,
} as const;

export const BIRD_META: Record<BirdType, BirdMeta> = {
  red: {
    type: 'red',
    name: '红怒鸟',
    skillName: '音爆震荡',
    skillHint: '飞行中点击：释放震荡波推倒周围木块',
    radius: 0.48,
    density: 2.35,
    restitution: 0.34,
    primaryColor: '#dc2626',
    accentColor: '#fef3c7',
  },
  yellow: {
    type: 'yellow',
    name: '疾风黄鸟',
    skillName: '极速冲刺',
    skillHint: '飞行中点击：2.3倍极速穿透木结构',
    radius: 0.46,
    density: 2.15,
    restitution: 0.3,
    primaryColor: '#facc15',
    accentColor: '#fef9c3',
  },
  blue: {
    type: 'blue',
    name: '分裂蓝鸟',
    skillName: '一分为三',
    skillHint: '飞行中点击：分裂为三只，专克冰块玻璃',
    radius: 0.36,
    density: 1.75,
    restitution: 0.4,
    primaryColor: '#2563eb',
    accentColor: '#bfdbfe',
  },
  black: {
    type: 'black',
    name: '爆裂黑鸟',
    skillName: '高能爆破',
    skillHint: '飞行中点击或落地后：剧烈爆炸粉碎石堡',
    radius: 0.56,
    density: 3.1,
    restitution: 0.24,
    primaryColor: '#1f2937',
    accentColor: '#f97316',
  },
};

export const MATERIAL_META: Record<MaterialType, MaterialMeta> = {
  ice: {
    type: 'ice',
    label: '冰块',
    hp: 46,
    density: 0.85,
    friction: 0.25,
    restitution: 0.14,
    scoreValue: 500,
  },
  wood: {
    type: 'wood',
    label: '木块',
    hp: 82,
    density: 1.15,
    friction: 0.55,
    restitution: 0.12,
    scoreValue: 650,
  },
  stone: {
    type: 'stone',
    label: '石块',
    hp: 155,
    density: 2.05,
    friction: 0.68,
    restitution: 0.08,
    scoreValue: 950,
  },
  tnt: {
    type: 'tnt',
    label: 'TNT炸药箱',
    hp: 26,
    density: 1.0,
    friction: 0.6,
    restitution: 0.1,
    scoreValue: 1200,
  },
  boulder: {
    type: 'boulder',
    label: '滚动巨石',
    hp: 260,
    density: 2.5,
    friction: 0.45,
    restitution: 0.18,
    scoreValue: 1000,
  },
};

export const PIG_META: Record<PigType, PigMeta> = {
  minion: {
    type: 'minion',
    label: '小绿猪',
    hp: 52,
    scoreValue: 5000,
  },
  helmet: {
    type: 'helmet',
    label: '钢盔猪',
    hp: 105,
    scoreValue: 7500,
  },
  king: {
    type: 'king',
    label: '猪国王',
    hp: 165,
    scoreValue: 12000,
  },
};

/**
 * Clamp slingshot drag position to a maximum radius around the anchor.
 */
export function clampSlingshotPull(
  anchor: Vec2Point,
  pointerWorld: Vec2Point,
  maxRadius: number = PHYSICS_CONSTANTS.MAX_PULL_RADIUS
): Vec2Point {
  const dx = pointerWorld.x - anchor.x;
  const dy = pointerWorld.y - anchor.y;
  const dist = Math.hypot(dx, dy);
  if (dist <= maxRadius || dist === 0) {
    return { x: pointerWorld.x, y: Math.max(0.55, pointerWorld.y) };
  }
  const scale = maxRadius / dist;
  return {
    x: anchor.x + dx * scale,
    y: Math.max(0.55, anchor.y + dy * scale),
  };
}

/**
 * Compute initial Box2D linear velocity vector from slingshot pull point.
 */
export function computeLaunchVelocity(
  anchor: Vec2Point,
  pullPoint: Vec2Point,
  multiplier: number = PHYSICS_CONSTANTS.LAUNCH_SPEED_MULTIPLIER
): Vec2Point {
  return {
    x: (anchor.x - pullPoint.x) * multiplier,
    y: (anchor.y - pullPoint.y) * multiplier,
  };
}

/**
 * Predict exact parabolic trajectory points matching Box2D gravity.
 */
export function predictTrajectory(
  start: Vec2Point,
  velocity: Vec2Point,
  steps: number = 22,
  dtStep: number = 0.075,
  gravity: number = PHYSICS_CONSTANTS.GRAVITY
): Vec2Point[] {
  const points: Vec2Point[] = [];
  for (let i = 1; i <= steps; i++) {
    const t = i * dtStep;
    const x = start.x + velocity.x * t;
    const y = start.y + velocity.y * t + 0.5 * gravity * t * t;
    if (y < PHYSICS_CONSTANTS.GROUND_Y) {
      break;
    }
    points.push({ x, y });
  }
  return points;
}

/**
 * Compute material-aware damage from Box2D post-solve normal impulse.
 */
export function calculateImpactDamage(
  normalImpulse: number,
  targetMaterial: MaterialType | 'pig',
  attackerBird?: BirdType
): number {
  if (normalImpulse < PHYSICS_CONSTANTS.MIN_DAMAGE_IMPULSE) {
    return 0;
  }

  let multiplier = 1.0;
  if (attackerBird === 'blue' && targetMaterial === 'ice') {
    multiplier = 2.35;
  } else if (attackerBird === 'yellow' && targetMaterial === 'wood') {
    multiplier = 2.1;
  } else if (attackerBird === 'black' && targetMaterial === 'stone') {
    multiplier = 2.15;
  } else if (attackerBird === 'red' && targetMaterial === 'wood') {
    multiplier = 1.2;
  }

  if (targetMaterial === 'pig') {
    multiplier *= 1.25;
  }

  const effectiveImpulse = normalImpulse - PHYSICS_CONSTANTS.MIN_DAMAGE_IMPULSE * 0.55;
  return Math.max(0, Math.round(effectiveImpulse * PHYSICS_CONSTANTS.IMPULSE_TO_DAMAGE * multiplier));
}

/**
 * Calculate 0-3 star rating given final score and level thresholds.
 */
export function calculateLevelStars(
  score: number,
  thresholds: [number, number, number],
  cleared: boolean
): number {
  if (!cleared) return 0;
  if (score >= thresholds[2]) return 3;
  if (score >= thresholds[1]) return 2;
  if (score >= thresholds[0]) return 1;
  return 1; // Clearing a level always awards at least 1 star
}

export function calculateUnusedBirdBonus(birdsRemaining: number): number {
  return Math.max(0, Math.floor(birdsRemaining)) * PHYSICS_CONSTANTS.UNUSED_BIRD_BONUS;
}

/**
 * Deterministic date string (YYYY-MM-DD) in local time.
 */
export function getTodayDateKey(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Seeded Mulberry32 PRNG for deterministic daily challenges.
 */
export function createSeededRng(seedStr: string): () => number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let a = h >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const DAILY_MISSIONS: DailyMission[] = [
  {
    id: 'daily_pigs_5',
    title: '消灭 5 只捣蛋绿猪',
    target: 5,
    reward: 3500,
    metric: 'pigs',
  },
  {
    id: 'daily_blocks_18',
    title: '击碎 18 块建筑材质',
    target: 18,
    reward: 3000,
    metric: 'blocks',
  },
  {
    id: 'daily_skills_3',
    title: '空中触发 3 次小鸟技能',
    target: 3,
    reward: 2500,
    metric: 'skills',
  },
  {
    id: 'daily_threestar_1',
    title: '任意关卡获得 3 星评价',
    target: 1,
    reward: 5000,
    metric: 'threeStar',
  },
];

export function getMissionCurrentValue(
  mission: DailyMission,
  daily: DailyMissionState
): number {
  switch (mission.metric) {
    case 'pigs':
      return daily.pigsDefeated;
    case 'blocks':
      return daily.blocksDestroyed;
    case 'skills':
      return daily.skillsUsed;
    case 'threeStar':
      return daily.threeStarCount;
  }
}

export function createInitialProgress(dateKey: string = getTodayDateKey()): PlayerProgress {
  return {
    levels: {},
    totalScore: 0,
    totalStars: 0,
    highestUnlockedIndex: 0,
    tutorialCompleted: false,
    daily: {
      date: dateKey,
      pigsDefeated: 0,
      blocksDestroyed: 0,
      skillsUsed: 0,
      threeStarCount: 0,
      claimedIds: [],
      dailyLevelCleared: false,
      dailyBestScore: 0,
    },
    updatedAtMs: Date.now(),
  };
}

export function recomputeTotals(progress: PlayerProgress): PlayerProgress {
  let totalScore = 0;
  let totalStars = 0;
  for (const lvl of Object.values(progress.levels)) {
    totalScore += lvl.bestScore;
    totalStars += lvl.stars;
  }
  totalScore += progress.daily.dailyBestScore;
  for (const mission of DAILY_MISSIONS) {
    if (progress.daily.claimedIds.includes(mission.id)) {
      totalScore += mission.reward;
    }
  }
  return {
    ...progress,
    totalScore,
    totalStars,
  };
}

/**
 * Merge local & cloud PlayerProgress without losing best scores, stars, or unlocks.
 */
export function mergeProgress(
  local: PlayerProgress,
  remote: PlayerProgress,
  todayKey: string = getTodayDateKey()
): PlayerProgress {
  const mergedLevels: PlayerProgress['levels'] = { ...local.levels };

  for (const [lvlId, rLvl] of Object.entries(remote.levels || {})) {
    const lLvl = mergedLevels[lvlId];
    if (!lLvl) {
      mergedLevels[lvlId] = { ...rLvl };
    } else {
      mergedLevels[lvlId] = {
        bestScore: Math.max(lLvl.bestScore, rLvl.bestScore),
        stars: Math.max(lLvl.stars, rLvl.stars),
        cleared: lLvl.cleared || rLvl.cleared,
      };
    }
  }

  const localDailyValid = local.daily?.date === todayKey;
  const remoteDailyValid = remote.daily?.date === todayKey;

  let mergedDaily: DailyMissionState;
  if (localDailyValid && remoteDailyValid) {
    mergedDaily = {
      date: todayKey,
      pigsDefeated: Math.max(local.daily.pigsDefeated, remote.daily.pigsDefeated),
      blocksDestroyed: Math.max(local.daily.blocksDestroyed, remote.daily.blocksDestroyed),
      skillsUsed: Math.max(local.daily.skillsUsed, remote.daily.skillsUsed),
      threeStarCount: Math.max(local.daily.threeStarCount, remote.daily.threeStarCount),
      claimedIds: Array.from(
        new Set([...local.daily.claimedIds, ...remote.daily.claimedIds])
      ),
      dailyLevelCleared: local.daily.dailyLevelCleared || remote.daily.dailyLevelCleared,
      dailyBestScore: Math.max(local.daily.dailyBestScore, remote.daily.dailyBestScore),
    };
  } else if (remoteDailyValid) {
    mergedDaily = { ...remote.daily };
  } else if (localDailyValid) {
    mergedDaily = { ...local.daily };
  } else {
    mergedDaily = createInitialProgress(todayKey).daily;
  }

  const merged: PlayerProgress = {
    levels: mergedLevels,
    totalScore: 0,
    totalStars: 0,
    highestUnlockedIndex: Math.max(
      local.highestUnlockedIndex || 0,
      remote.highestUnlockedIndex || 0
    ),
    tutorialCompleted: Boolean(local.tutorialCompleted || remote.tutorialCompleted),
    daily: mergedDaily,
    updatedAtMs: Math.max(local.updatedAtMs || 0, remote.updatedAtMs || 0, Date.now()),
  };

  return recomputeTotals(merged);
}
