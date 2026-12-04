import type { BirdType, BlockSpec, LevelDefinition, MaterialType, PigSpec } from './types';
import { createSeededRng, getTodayDateKey } from './physicsLogic';

// Helper builders for geometrically exact, stable Box2D stacking (ground at y = 0)
function box(
  id: string,
  material: MaterialType,
  x: number,
  bottomY: number,
  width: number,
  height: number,
  angle = 0
): BlockSpec {
  return {
    id,
    material,
    shape: 'box',
    x,
    y: bottomY + height / 2,
    width,
    height,
    angle,
  };
}

function boulder(id: string, x: number, bottomY: number, radius: number): BlockSpec {
  return {
    id,
    material: 'boulder',
    shape: 'circle',
    x,
    y: bottomY + radius,
    width: radius * 2,
    height: radius * 2,
  };
}

function pig(
  id: string,
  type: PigSpec['type'],
  x: number,
  bottomY: number,
  radius?: number
): PigSpec {
  const r = radius ?? (type === 'king' ? 0.68 : type === 'helmet' ? 0.56 : 0.48);
  return {
    id,
    type,
    x,
    y: bottomY + r,
    radius: r,
  };
}

export const CAMPAIGN_LEVELS: LevelDefinition[] = [
  // LEVEL 1: Classic Wood House (Tutorial friendly)
  {
    id: 'lvl-1',
    index: 0,
    name: '初试啼声',
    subtitle: '绿野木堡 · 经典木架结构',
    theme: 'meadow',
    birds: ['red', 'red', 'yellow'],
    starThresholds: [16000, 24000, 31000],
    blocks: [
      box('l1-p1', 'wood', 22.0, 0, 0.45, 2.6),
      box('l1-p2', 'wood', 25.4, 0, 0.45, 2.6),
      box('l1-b1', 'wood', 23.7, 2.6, 4.1, 0.42),
      box('l1-p3', 'wood', 22.5, 3.02, 0.4, 2.1),
      box('l1-p4', 'wood', 24.9, 3.02, 0.4, 2.1),
      box('l1-b2', 'wood', 23.7, 5.12, 3.2, 0.38),
      box('l1-ice1', 'ice', 20.5, 0, 0.4, 1.9),
      box('l1-box1', 'wood', 27.2, 0, 1.1, 1.1),
      box('l1-roof', 'ice', 23.7, 5.5, 1.4, 0.45),
    ],
    pigs: [
      pig('l1-pig1', 'minion', 23.7, 0),
      pig('l1-pig2', 'minion', 23.7, 3.02),
    ],
  },

  // LEVEL 2: Glass & Wood Tower (Blue Split + Yellow Speed)
  {
    id: 'lvl-2',
    index: 1,
    name: '冰霜高塔',
    subtitle: '绿野木堡 · 冰晶与木梁叠层',
    theme: 'meadow',
    birds: ['blue', 'yellow', 'red', 'blue'],
    starThresholds: [22000, 32000, 41000],
    blocks: [
      box('l2-i1', 'ice', 20.8, 0, 0.42, 2.4),
      box('l2-i2', 'ice', 23.4, 0, 0.42, 2.4),
      box('l2-ib1', 'ice', 22.1, 2.4, 3.2, 0.38),
      box('l2-i3', 'ice', 21.2, 2.78, 0.38, 1.8),
      box('l2-i4', 'ice', 23.0, 2.78, 0.38, 1.8),
      box('l2-ib2', 'wood', 22.1, 4.58, 2.5, 0.36),

      box('l2-s1', 'stone', 26.2, 0, 0.5, 2.6),
      box('l2-s2', 'stone', 29.4, 0, 0.5, 2.6),
      box('l2-wb1', 'wood', 27.8, 2.6, 4.0, 0.42),
      box('l2-w3', 'wood', 26.6, 3.02, 0.42, 2.2),
      box('l2-w4', 'wood', 29.0, 3.02, 0.42, 2.2),
      box('l2-wb2', 'wood', 27.8, 5.22, 3.2, 0.38),
      box('l2-i5', 'ice', 27.8, 5.6, 1.8, 0.45),
    ],
    pigs: [
      pig('l2-pig1', 'minion', 22.1, 0),
      pig('l2-pig2', 'minion', 22.1, 2.78),
      pig('l2-pig3', 'helmet', 27.8, 0),
      pig('l2-pig4', 'minion', 27.8, 3.02),
    ],
  },

  // LEVEL 3: TNT Chain Reaction Bunker (Black Bomb Bird!)
  {
    id: 'lvl-3',
    index: 2,
    name: '连锁爆破',
    subtitle: '绿野木堡 · TNT 弹药库突袭',
    theme: 'meadow',
    birds: ['black', 'yellow', 'red', 'blue'],
    starThresholds: [26000, 36000, 46000],
    blocks: [
      box('l3-sh1', 'stone', 20.2, 0, 0.55, 2.6),
      box('l3-sh2', 'wood', 20.2, 2.6, 0.5, 1.8),

      box('l3-w1', 'wood', 22.4, 0, 0.45, 2.8),
      box('l3-w2', 'wood', 26.2, 0, 0.45, 2.8),
      box('l3-b1', 'stone', 24.3, 2.8, 4.5, 0.44),
      box('l3-tnt1', 'tnt', 24.3, 0, 1.15, 1.15),

      box('l3-w3', 'wood', 23.0, 3.24, 0.42, 2.2),
      box('l3-w4', 'wood', 25.6, 3.24, 0.42, 2.2),
      box('l3-b2', 'wood', 24.3, 5.44, 3.4, 0.4),

      box('l3-s2', 'wood', 27.1, 0, 0.45, 2.8),
      box('l3-s3', 'stone', 30.3, 0, 0.5, 2.8),
      box('l3-b3', 'wood', 28.7, 2.8, 3.8, 0.42),
      box('l3-tnt2', 'tnt', 28.7, 0, 1.15, 1.15),
      box('l3-ice1', 'ice', 28.7, 3.22, 1.6, 1.2),
    ],
    pigs: [
      pig('l3-pig1', 'helmet', 24.3, 3.24),
      pig('l3-pig2', 'minion', 22.9, 5.84),
      pig('l3-pig3', 'minion', 30.0, 3.22),
      pig('l3-pig4', 'minion', 25.7, 5.84),
    ],
  },

  // LEVEL 4: Sunset Twin Towers & Domino Boulders
  {
    id: 'lvl-4',
    index: 3,
    name: '双塔奇谋',
    subtitle: '绿野木堡 · 滚石多米诺机关',
    theme: 'meadow',
    birds: ['yellow', 'blue', 'black', 'red'],
    starThresholds: [28000, 39000, 50000],
    blocks: [
      box('l4-p1', 'wood', 20.6, 0, 0.42, 3.0),
      box('l4-p2', 'wood', 22.8, 0, 0.42, 3.0),
      box('l4-b1', 'wood', 21.7, 3.0, 2.9, 0.4),
      box('l4-p3', 'ice', 20.9, 3.4, 0.4, 2.2),
      box('l4-p4', 'ice', 22.5, 3.4, 0.4, 2.2),
      box('l4-b2', 'wood', 21.7, 5.6, 2.5, 0.38),
      boulder('l4-boulder1', 21.7, 5.98, 0.62),

      box('l4-mid1', 'wood', 25.2, 0, 0.45, 2.2),
      box('l4-mid2', 'wood', 27.6, 0, 0.45, 2.2),
      box('l4-midb', 'wood', 26.4, 2.2, 3.1, 0.38),
      box('l4-tnt1', 'tnt', 26.4, 0, 1.1, 1.1),

      box('l4-r1', 'stone', 29.8, 0, 0.5, 3.0),
      box('l4-r2', 'stone', 32.8, 0, 0.5, 3.0),
      box('l4-rb1', 'stone', 31.3, 3.0, 3.8, 0.44),
      box('l4-r3', 'wood', 30.2, 3.44, 0.42, 2.2),
      box('l4-r4', 'wood', 32.4, 3.44, 0.42, 2.2),
      box('l4-rb2', 'wood', 31.3, 5.64, 3.0, 0.38),
    ],
    pigs: [
      pig('l4-pig1', 'minion', 21.7, 0),
      pig('l4-pig2', 'minion', 26.4, 2.58),
      pig('l4-pig3', 'helmet', 31.3, 0),
      pig('l4-pig4', 'minion', 31.3, 3.44),
    ],
  },

  // LEVEL 5: Suspended Boulders & Ice Keystones
  {
    id: 'lvl-5',
    index: 4,
    name: '悬石天堑',
    subtitle: '绿野木堡 · 冰柱机关与双悬石陷阱',
    theme: 'meadow',
    birds: ['blue', 'yellow', 'black', 'red'],
    starThresholds: [29000, 41000, 52000],
    blocks: [
      // Left arch with ice keystone holding boulder
      box('l5n-a1', 'stone', 19.8, 0, 0.5, 3.2),
      box('l5n-a2', 'ice', 23.0, 0, 0.44, 3.2),
      box('l5n-ab1', 'wood', 21.4, 3.2, 4.1, 0.42),
      boulder('l5n-b1', 21.4, 3.62, 0.64),

      // Center glass vault with roof TNT
      box('l5n-c1', 'ice', 24.8, 0, 0.42, 2.4),
      box('l5n-c2', 'ice', 27.6, 0, 0.42, 2.4),
      box('l5n-cb1', 'ice', 26.2, 2.4, 3.5, 0.38),
      box('l5n-tnt1', 'tnt', 26.2, 2.78, 1.1, 1.1),

      // Right elevated stone/ice arch holding second boulder
      box('l5n-r1', 'ice', 29.5, 0, 0.44, 3.4),
      box('l5n-r2', 'stone', 32.7, 0, 0.52, 3.4),
      box('l5n-rb1', 'stone', 31.1, 3.4, 4.1, 0.44),
      box('l5n-r3', 'wood', 30.0, 3.84, 0.4, 2.0),
      box('l5n-r4', 'wood', 32.2, 3.84, 0.4, 2.0),
      box('l5n-rb2', 'wood', 31.1, 5.84, 3.0, 0.38),
      boulder('l5n-b2', 31.1, 6.22, 0.64),
    ],
    pigs: [
      pig('l5n-p1', 'minion', 21.4, 0),
      pig('l5n-p2', 'minion', 26.2, 0),
      pig('l5n-p3', 'helmet', 31.1, 0),
      pig('l5n-p4', 'minion', 31.1, 3.84),
    ],
  },

  // LEVEL 6: 3-Story Crystal Conservatory Maze
  {
    id: 'lvl-6',
    index: 5,
    name: '晶宫迷阵',
    subtitle: '绿野木堡 · 三连室冰木温室与隐秘核心',
    theme: 'meadow',
    birds: ['blue', 'blue', 'yellow', 'black', 'red'],
    starThresholds: [34000, 48000, 62000],
    blocks: [
      // Front glass shield
      box('l6n-sh', 'ice', 17.8, 0, 0.42, 2.8),

      // Bay 1 (Left)
      box('l6n-b1p1', 'ice', 19.3, 0, 0.42, 2.6),
      box('l6n-b1p2', 'wood', 22.6, 0, 0.44, 2.6),
      box('l6n-b1f1', 'wood', 20.95, 2.6, 3.8, 0.4),
      box('l6n-b1p3', 'ice', 19.6, 3.0, 0.4, 2.2),
      box('l6n-b1p4', 'ice', 22.3, 3.0, 0.4, 2.2),
      box('l6n-b1f2', 'ice', 20.95, 5.2, 3.4, 0.38),

      // Bay 2 (Center with hidden TNT & 3rd floor spire)
      box('l6n-b2p1', 'wood', 23.3, 0, 0.44, 2.6),
      box('l6n-b2p2', 'wood', 26.7, 0, 0.44, 2.6),
      box('l6n-b2f1', 'stone', 25.0, 2.6, 3.9, 0.4),
      box('l6n-tnt1', 'tnt', 25.0, 0, 1.1, 1.1),
      box('l6n-b2p3', 'wood', 23.7, 3.0, 0.42, 2.2),
      box('l6n-b2p4', 'wood', 26.3, 3.0, 0.42, 2.2),
      box('l6n-b2f2', 'wood', 25.0, 5.2, 3.4, 0.38),
      box('l6n-b2p5', 'ice', 23.8, 5.58, 0.4, 2.0),
      box('l6n-b2p6', 'ice', 26.2, 5.58, 0.4, 2.0),
      box('l6n-b2f3', 'ice', 25.0, 7.58, 3.1, 0.38),

      // Bay 3 (Right)
      box('l6n-b3p1', 'wood', 27.4, 0, 0.44, 2.6),
      box('l6n-b3p2', 'ice', 30.7, 0, 0.42, 2.6),
      box('l6n-b3f1', 'wood', 29.05, 2.6, 3.8, 0.4),
      box('l6n-b3p3', 'ice', 27.7, 3.0, 0.4, 2.2),
      box('l6n-b3p4', 'ice', 30.4, 3.0, 0.4, 2.2),
      box('l6n-b3f2', 'ice', 29.05, 5.2, 3.4, 0.38),
    ],
    pigs: [
      pig('l6n-p1', 'minion', 20.95, 0),
      pig('l6n-p2', 'minion', 29.05, 0),
      pig('l6n-p3', 'minion', 20.95, 3.0),
      pig('l6n-p4', 'helmet', 25.0, 3.0),
      pig('l6n-p5', 'minion', 25.0, 5.58),
    ],
  },

  // LEVEL 7: Heavy Stone Castle with King Pig
  {
    id: 'lvl-7',
    index: 6,
    name: '重装堡垒',
    subtitle: '落日石垒 · 钢盔卫队与石墙要塞',
    theme: 'sunset',
    birds: ['black', 'yellow', 'blue', 'black', 'red'],
    starThresholds: [34000, 48000, 62000],
    blocks: [
      box('l5-f1', 'stone', 20.8, 0, 0.52, 2.8),
      box('l5-f2', 'stone', 23.6, 0, 0.52, 2.8),
      box('l5-fb1', 'stone', 22.2, 2.8, 3.6, 0.44),
      box('l5-fi1', 'ice', 21.3, 3.24, 0.4, 1.8),
      box('l5-fi2', 'ice', 23.1, 3.24, 0.4, 1.8),
      box('l5-fb2', 'wood', 22.2, 5.04, 2.6, 0.38),

      box('l5-m1', 'stone', 25.4, 0, 0.55, 3.2),
      box('l5-m2', 'stone', 29.8, 0, 0.55, 3.2),
      box('l5-mb1', 'stone', 27.6, 3.2, 5.2, 0.48),

      box('l5-m3', 'wood', 26.0, 3.68, 0.45, 2.4),
      box('l5-m4', 'wood', 29.2, 3.68, 0.45, 2.4),
      box('l5-mb2', 'wood', 27.6, 6.08, 4.0, 0.42),
      box('l5-tnt1', 'tnt', 27.6, 6.5, 1.15, 1.15),

      box('l5-r0', 'wood', 30.8, 0, 0.45, 2.8),
      box('l5-r1', 'wood', 33.4, 0, 0.45, 2.8),
      box('l5-rb1', 'wood', 32.1, 2.8, 3.3, 0.4),
    ],
    pigs: [
      pig('l5-pig1', 'helmet', 22.2, 0),
      pig('l5-pig2', 'king', 27.6, 0),
      pig('l5-pig3', 'helmet', 27.6, 3.68),
      pig('l5-pig4', 'minion', 32.1, 0),
      pig('l5-pig5', 'minion', 22.2, 3.24),
    ],
  },

  // LEVEL 8: 3-Tier Cascading TNT Arsenal
  {
    id: 'lvl-8',
    index: 7,
    name: '阶梯火药库',
    subtitle: '落日石垒 · 三级阶梯连锁引爆机关',
    theme: 'sunset',
    birds: ['yellow', 'black', 'blue', 'yellow', 'red'],
    starThresholds: [36000, 51000, 66000],
    blocks: [
      // Tier 1 (Front Low)
      box('l8-t1p1', 'wood', 18.8, 0, 0.44, 2.3),
      box('l8-t1p2', 'wood', 21.6, 0, 0.44, 2.3),
      box('l8-t1b1', 'wood', 20.2, 2.3, 3.5, 0.4),
      box('l8-tnt1', 'tnt', 20.2, 0, 1.1, 1.1),

      // Tier 2 (Mid Terraced)
      box('l8-t2p1', 'stone', 23.4, 0, 0.5, 3.0),
      box('l8-t2p2', 'stone', 27.0, 0, 0.5, 3.0),
      box('l8-t2b1', 'stone', 25.2, 3.0, 4.3, 0.44),
      box('l8-t2p3', 'wood', 23.9, 3.44, 0.44, 2.2),
      box('l8-t2p4', 'wood', 26.5, 3.44, 0.44, 2.2),
      box('l8-t2b2', 'wood', 25.2, 5.64, 3.4, 0.4),
      box('l8-tnt2', 'tnt', 25.2, 3.44, 1.1, 1.1),

      // Tier 3 (Rear High Arsenal)
      box('l8-t3p1', 'stone', 29.0, 0, 0.54, 3.2),
      box('l8-t3p2', 'stone', 33.0, 0, 0.54, 3.2),
      box('l8-t3b1', 'stone', 31.0, 3.2, 4.8, 0.46),
      box('l8-tnt3', 'tnt', 31.0, 0, 1.15, 1.15),
      box('l8-t3p3', 'wood', 29.5, 3.66, 0.45, 2.4),
      box('l8-t3p4', 'wood', 32.5, 3.66, 0.45, 2.4),
      box('l8-t3b2', 'wood', 31.0, 6.06, 3.8, 0.42),
      box('l8-t3p5', 'ice', 29.9, 6.48, 0.42, 2.0),
      box('l8-t3p6', 'ice', 32.1, 6.48, 0.42, 2.0),
      box('l8-t3b3', 'wood', 31.0, 8.48, 3.0, 0.38),
      boulder('l8-boulder', 31.0, 8.86, 0.62),
    ],
    pigs: [
      pig('l8-p1', 'minion', 20.2, 2.7),
      pig('l8-p2', 'helmet', 25.2, 0),
      pig('l8-p3', 'minion', 25.2, 6.04),
      pig('l8-p4', 'helmet', 31.0, 3.66),
      pig('l8-p5', 'minion', 31.0, 6.48),
    ],
  },

  // LEVEL 9: Grand 3-Span Stone Viaduct
  {
    id: 'lvl-9',
    index: 8,
    name: '三连拱桥',
    subtitle: '落日石垒 · 跨谷三跨石桥与双滚石卫塔',
    theme: 'meadow',
    birds: ['black', 'yellow', 'blue', 'black', 'red'],
    starThresholds: [40000, 56000, 72000],
    blocks: [
      // Span 1
      box('l9-s1p1', 'stone', 19.0, 0, 0.52, 3.2),
      box('l9-s1p2', 'stone', 22.2, 0, 0.52, 3.2),
      box('l9-s1b1', 'stone', 20.6, 3.2, 4.1, 0.44),
      box('l9-s1p3', 'ice', 19.5, 3.64, 0.42, 2.1),
      box('l9-s1p4', 'ice', 21.7, 3.64, 0.42, 2.1),
      box('l9-s1b2', 'wood', 20.6, 5.74, 2.9, 0.38),
      boulder('l9-b1', 20.6, 6.12, 0.6),

      // Ground TNT between span 1 & 2
      box('l9-tnt1', 'tnt', 23.3, 0, 1.1, 1.1),

      // Span 2 (Center Royal Pavilion)
      box('l9-s2p1', 'wood', 24.4, 0, 0.48, 3.2),
      box('l9-s2p2', 'wood', 28.0, 0, 0.48, 3.2),
      box('l9-s2b1', 'wood', 26.2, 3.2, 4.5, 0.44),
      box('l9-s2p3', 'wood', 24.9, 3.64, 0.44, 2.4),
      box('l9-s2p4', 'wood', 27.5, 3.64, 0.44, 2.4),
      box('l9-s2b2', 'stone', 26.2, 6.04, 3.5, 0.42),
      box('l9-tnt2', 'tnt', 26.2, 6.46, 1.1, 1.1),

      // Span 3
      box('l9-s3p1', 'stone', 30.2, 0, 0.52, 3.2),
      box('l9-s3p2', 'stone', 33.4, 0, 0.52, 3.2),
      box('l9-s3b1', 'stone', 31.8, 3.2, 4.1, 0.44),
      box('l9-s3p3', 'ice', 30.7, 3.64, 0.42, 2.1),
      box('l9-s3p4', 'ice', 32.9, 3.64, 0.42, 2.1),
      box('l9-s3b2', 'wood', 31.8, 5.74, 2.9, 0.38),
      boulder('l9-b2', 31.8, 6.12, 0.6),
    ],
    pigs: [
      pig('l9-p1', 'minion', 20.6, 0),
      pig('l9-p2', 'king', 26.2, 0),
      pig('l9-p3', 'helmet', 31.8, 0),
      pig('l9-p4', 'minion', 20.6, 3.64),
      pig('l9-p5', 'helmet', 26.2, 3.64),
      pig('l9-p6', 'minion', 31.8, 3.64),
    ],
  },

  // LEVEL 10: 4-Story Glacial Spire & Armored Vault
  {
    id: 'lvl-10',
    index: 9,
    name: '冰火双子星',
    subtitle: '皇家要塞 · 四层冰晶尖塔与重甲石窟',
    theme: 'sunset',
    birds: ['blue', 'black', 'yellow', 'black', 'red'],
    starThresholds: [42000, 58000, 75000],
    blocks: [
      // Front 4-Story Glacial Spire
      box('l10-f1p1', 'ice', 19.6, 0, 0.46, 2.5),
      box('l10-f1p2', 'ice', 22.8, 0, 0.46, 2.5),
      box('l10-f1b', 'wood', 21.2, 2.5, 4.0, 0.4),
      box('l10-f2p1', 'ice', 19.9, 2.9, 0.44, 2.2),
      box('l10-f2p2', 'ice', 22.5, 2.9, 0.44, 2.2),
      box('l10-f2b', 'ice', 21.2, 5.1, 3.4, 0.38),
      box('l10-f3p1', 'wood', 20.1, 5.48, 0.42, 2.0),
      box('l10-f3p2', 'wood', 22.3, 5.48, 0.42, 2.0),
      box('l10-f3b', 'wood', 21.2, 7.48, 2.9, 0.38),
      box('l10-tnt1', 'tnt', 21.2, 7.86, 1.1, 1.1),

      // Middle Shield & TNT Pit
      box('l10-sh', 'stone', 25.0, 0, 0.58, 3.4),
      box('l10-tnt2', 'tnt', 26.2, 0, 1.15, 1.15),

      // Rear Armored Stone Vault
      box('l10-r1p1', 'stone', 28.4, 0, 0.58, 3.4),
      box('l10-r1p2', 'stone', 33.2, 0, 0.58, 3.4),
      box('l10-r1b', 'stone', 30.8, 3.4, 5.6, 0.48),
      box('l10-r2p1', 'stone', 29.0, 3.88, 0.52, 2.5),
      box('l10-r2p2', 'stone', 32.6, 3.88, 0.52, 2.5),
      box('l10-r2b', 'stone', 30.8, 6.38, 4.5, 0.44),
      box('l10-r3p1', 'wood', 29.6, 6.82, 0.44, 2.0),
      box('l10-r3p2', 'wood', 32.0, 6.82, 0.44, 2.0),
      box('l10-r3b', 'wood', 30.8, 8.82, 3.2, 0.4),
      boulder('l10-b1', 30.8, 9.22, 0.64),
    ],
    pigs: [
      pig('l10-p1', 'minion', 21.2, 0),
      pig('l10-p2', 'minion', 21.2, 2.9),
      pig('l10-p3', 'minion', 21.2, 5.48),
      pig('l10-p4', 'king', 30.8, 0),
      pig('l10-p5', 'helmet', 30.8, 3.88),
      pig('l10-p6', 'helmet', 30.8, 6.82),
    ],
  },

  // LEVEL 11: Grand Citadel of the Pig King
  {
    id: 'lvl-11',
    index: 10,
    name: '终极猪王殿',
    subtitle: '皇家要塞 · 全鸟种协作攻城战',
    theme: 'sunset',
    birds: ['blue', 'yellow', 'black', 'black', 'red'],
    starThresholds: [44000, 60000, 76000],
    blocks: [
      box('l6-o1', 'ice', 19.6, 0, 0.42, 2.5),
      box('l6-o2', 'ice', 22.0, 0, 0.42, 2.5),
      box('l6-ob1', 'ice', 20.8, 2.5, 3.0, 0.38),
      box('l6-tnt0', 'tnt', 20.8, 2.88, 1.1, 1.1),

      box('l6-c1', 'stone', 24.0, 0, 0.56, 3.2),
      box('l6-c2', 'stone', 28.4, 0, 0.56, 3.2),
      box('l6-cb1', 'stone', 26.2, 3.2, 5.2, 0.48),

      box('l6-c3', 'wood', 24.5, 3.68, 0.45, 2.5),
      box('l6-c4', 'wood', 27.9, 3.68, 0.45, 2.5),
      box('l6-cb2', 'stone', 26.2, 6.18, 4.3, 0.44),

      box('l6-c5', 'ice', 25.2, 6.62, 0.4, 1.9),
      box('l6-c6', 'ice', 27.2, 6.62, 0.4, 1.9),
      box('l6-cb3', 'wood', 26.2, 8.52, 2.8, 0.38),

      box('l6-r1', 'stone', 30.4, 0, 0.52, 3.2),
      box('l6-r2', 'stone', 34.6, 0, 0.52, 3.2),
      box('l6-rb1', 'wood', 32.5, 3.2, 4.8, 0.44),
      box('l6-tnt2', 'tnt', 33.4, 0, 1.15, 1.15),
      boulder('l6-boulder', 32.5, 3.64, 0.62),
    ],
    pigs: [
      pig('l6-pig1', 'minion', 20.8, 0),
      pig('l6-pig2', 'king', 26.2, 0),
      pig('l6-pig3', 'helmet', 26.2, 3.68),
      pig('l6-pig4', 'minion', 26.2, 6.62),
      pig('l6-pig5', 'helmet', 31.6, 0),
    ],
  },

  // LEVEL 12: Grand Finale 4-Tier Sky Citadel
  {
    id: 'lvl-12',
    index: 11,
    name: '霸王空中城',
    subtitle: '皇家要塞 · 四层天际王城与三联爆破终战',
    theme: 'sunset',
    birds: ['blue', 'yellow', 'black', 'yellow', 'black', 'red'],
    starThresholds: [52000, 72000, 92000],
    blocks: [
      // Outer Siege Gate
      box('l12-g1', 'stone', 18.0, 0, 0.5, 2.8),
      box('l12-g2', 'stone', 20.4, 0, 0.5, 2.8),
      box('l12-gb1', 'stone', 19.2, 2.8, 3.2, 0.42),
      box('l12-g3', 'ice', 18.4, 3.22, 0.4, 2.0),
      box('l12-g4', 'ice', 20.0, 3.22, 0.4, 2.0),
      box('l12-gb2', 'wood', 19.2, 5.22, 2.4, 0.38),
      box('l12-tnt1', 'tnt', 19.2, 5.6, 1.1, 1.1),

      // Central 4-Story Royal Keep
      box('l12-k1', 'stone', 23.4, 0, 0.65, 3.2),
      box('l12-k2', 'stone', 28.6, 0, 0.65, 3.2),
      box('l12-kb1', 'stone', 26.0, 3.2, 6.2, 0.5),
      box('l12-tnt2', 'tnt', 24.4, 0, 1.1, 1.1),

      box('l12-k3', 'stone', 24.0, 3.7, 0.56, 2.5),
      box('l12-k4', 'stone', 28.0, 3.7, 0.56, 2.5),
      box('l12-kb2', 'wood', 26.0, 6.2, 5.0, 0.44),

      box('l12-k5', 'wood', 24.5, 6.64, 0.48, 2.1),
      box('l12-k6', 'wood', 27.5, 6.64, 0.48, 2.1),
      box('l12-kb3', 'wood', 26.0, 8.74, 3.9, 0.42),
      boulder('l12-b1', 26.0, 9.16, 0.64),

      // Rear Armory Spire
      box('l12-r1', 'stone', 31.0, 0, 0.55, 3.2),
      box('l12-r2', 'stone', 35.0, 0, 0.55, 3.2),
      box('l12-rb1', 'stone', 33.0, 3.2, 4.8, 0.46),
      box('l12-tnt3', 'tnt', 33.0, 0, 1.15, 1.15),

      box('l12-r3', 'wood', 31.5, 3.66, 0.46, 2.4),
      box('l12-r4', 'wood', 34.5, 3.66, 0.46, 2.4),
      box('l12-rb2', 'wood', 33.0, 6.06, 3.8, 0.42),

      box('l12-r5', 'ice', 32.0, 6.48, 0.42, 2.0),
      box('l12-r6', 'ice', 34.0, 6.48, 0.42, 2.0),
      box('l12-rb3', 'wood', 33.0, 8.48, 2.8, 0.38),
      boulder('l12-b2', 33.0, 8.86, 0.62),
    ],
    pigs: [
      pig('l12-p1', 'minion', 19.2, 0),
      pig('l12-p2', 'minion', 19.2, 3.22),
      pig('l12-p3', 'king', 26.7, 0),
      pig('l12-p4', 'helmet', 26.0, 3.7),
      pig('l12-p5', 'minion', 26.0, 6.64),
      pig('l12-p6', 'helmet', 33.0, 3.66),
      pig('l12-p7', 'minion', 33.0, 6.48),
    ],
  },
];

/**
 * Generates a deterministic, playable Daily Challenge fortress based on YYYY-MM-DD.
 */
export function getDailyChallengeLevel(dateKey: string = getTodayDateKey()): LevelDefinition {
  const rng = createSeededRng(`angry-sling-daily-${dateKey}`);
  const theme = rng() > 0.5 ? 'sunset' : 'meadow';
  const primaryMat: MaterialType = rng() > 0.5 ? 'wood' : 'stone';
  const secondaryMat: MaterialType = primaryMat === 'wood' ? 'ice' : 'wood';

  const birdPool: BirdType[] = ['red', 'yellow', 'blue', 'black'];
  const birds: BirdType[] = [
    birdPool[Math.floor(rng() * birdPool.length)],
    'yellow',
    'black',
    birdPool[Math.floor(rng() * birdPool.length)],
  ];

  const towerOffset = Math.round((rng() * 2.2 - 1.1) * 10) / 10;
  const x1 = 22.0 + towerOffset;
  const x2 = 28.4 + towerOffset;

  const blocks: BlockSpec[] = [
    box('d-a1', primaryMat, x1 - 1.5, 0, 0.48, 2.8),
    box('d-a2', primaryMat, x1 + 1.5, 0, 0.48, 2.8),
    box('d-ab1', secondaryMat, x1, 2.8, 3.8, 0.42),
    box('d-a3', secondaryMat, x1 - 1.1, 3.22, 0.42, 2.1),
    box('d-a4', secondaryMat, x1 + 1.1, 3.22, 0.42, 2.1),
    box('d-ab2', primaryMat, x1, 5.32, 3.0, 0.4),
    box('d-tnt', 'tnt', (x1 + x2) / 2, 0, 1.15, 1.15),
    box('d-b1', 'stone', x2 - 1.7, 0, 0.52, 3.0),
    box('d-b2', 'stone', x2 + 1.7, 0, 0.52, 3.0),
    box('d-bb1', 'wood', x2, 3.0, 4.2, 0.44),
    box('d-b3', 'ice', x2 - 1.2, 3.44, 0.42, 2.2),
    box('d-b4', 'ice', x2 + 1.2, 3.44, 0.42, 2.2),
    box('d-bb2', 'wood', x2, 5.64, 3.2, 0.4),
  ];

  if (rng() > 0.4) {
    blocks.push(boulder('d-boulder', x1, 5.72, 0.6));
  } else {
    blocks.push(box('d-tnt2', 'tnt', x2, 6.04, 1.1, 1.1));
  }

  const pigs: PigSpec[] = [
    pig('d-p1', 'minion', x1, 0),
    pig('d-p2', 'minion', x1, 3.22),
    pig('d-p3', 'king', x2, 0),
    pig('d-p4', 'helmet', x2, 3.44),
  ];

  return {
    id: `daily-${dateKey}`,
    index: 99,
    name: `每日挑战 · ${dateKey.slice(5)}`,
    subtitle: '全球同图限时堡垒 · 冲刺日榜高分',
    theme,
    birds,
    blocks,
    pigs,
    starThresholds: [28000, 40000, 52000],
    isDaily: true,
    dailyDate: dateKey,
  };
}
