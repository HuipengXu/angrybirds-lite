export type BirdType = 'red' | 'yellow' | 'blue' | 'black';

export type MaterialType = 'wood' | 'ice' | 'stone' | 'tnt' | 'boulder';

export type PigType = 'minion' | 'helmet' | 'king';

export type ThemeType = 'meadow' | 'sunset';

export type GameShellState = 'title' | 'playing' | 'paused' | 'gameover';

export type LevelOutcome = 'none' | 'victory' | 'defeat';

export interface Vec2Point {
  x: number;
  y: number;
}

export interface BlockSpec {
  id: string;
  material: MaterialType;
  shape: 'box' | 'circle';
  x: number;
  y: number;
  width: number;
  height: number;
  angle?: number;
}

export interface PigSpec {
  id: string;
  type: PigType;
  x: number;
  y: number;
  radius: number;
}

export interface LevelDefinition {
  id: string;
  index: number;
  name: string;
  subtitle: string;
  theme: ThemeType;
  birds: BirdType[];
  blocks: BlockSpec[];
  pigs: PigSpec[];
  starThresholds: [number, number, number];
  isDaily?: boolean;
  dailyDate?: string;
}

export interface BirdMeta {
  type: BirdType;
  name: string;
  skillName: string;
  skillHint: string;
  radius: number;
  density: number;
  restitution: number;
  primaryColor: string;
  accentColor: string;
}

export interface MaterialMeta {
  type: MaterialType;
  label: string;
  hp: number;
  density: number;
  friction: number;
  restitution: number;
  scoreValue: number;
}

export interface PigMeta {
  type: PigType;
  label: string;
  hp: number;
  scoreValue: number;
}

export interface LevelProgress {
  bestScore: number;
  stars: number;
  cleared: boolean;
}

export interface DailyMission {
  id: string;
  title: string;
  target: number;
  reward: number;
  metric: 'pigs' | 'blocks' | 'skills' | 'threeStar';
}

export interface DailyMissionState {
  date: string;
  pigsDefeated: number;
  blocksDestroyed: number;
  skillsUsed: number;
  threeStarCount: number;
  claimedIds: string[];
  dailyLevelCleared: boolean;
  dailyBestScore: number;
}

export interface PlayerProgress {
  levels: Record<string, LevelProgress>;
  totalScore: number;
  totalStars: number;
  highestUnlockedIndex: number;
  tutorialCompleted: boolean;
  daily: DailyMissionState;
  updatedAtMs: number;
}

export interface LeaderboardEntry {
  uid: string;
  displayName: string;
  totalScore: number;
  totalStars: number;
  dailyBestScore: number;
  dailyDate: string;
  isCurrentUser?: boolean;
  isSeed?: boolean;
}

export interface LevelRunStats {
  levelId: string;
  levelName: string;
  isDaily: boolean;
  outcome: LevelOutcome;
  destructionScore: number;
  unusedBirdBonus: number;
  totalScore: number;
  stars: number;
  pigsDefeated: number;
  totalPigs: number;
  birdsRemaining: number;
  blocksDestroyed: number;
  skillsUsed: number;
  isNewRecord: boolean;
  previousBest: number;
}

export interface HudSnapshot {
  score: number;
  pigsRemaining: number;
  totalPigs: number;
  activeBird: BirdType | null;
  activeBirdInFlight: boolean;
  activeBirdAbilityUsed: boolean;
  remainingBirds: BirdType[];
  starThresholds: [number, number, number];
  tutorialStep: number;
  zoom: number;
  isPulling: boolean;
  pullPowerRatio: number;
  comboCount: number;
}
