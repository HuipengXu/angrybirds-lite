import {
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../firebase';
import type { LeaderboardEntry, PlayerProgress } from '../game/types';
import {
  createInitialProgress,
  getTodayDateKey,
  mergeProgress,
  recomputeTotals,
} from '../game/physicsLogic';

const LOCAL_STORAGE_KEY = 'angry_sling_progress_v1';

// Deterministic community benchmark rivals so leaderboard is engaging immediately
export function getSeedLeaderboard(todayKey: string): LeaderboardEntry[] {
  return [
    {
      uid: 'seed-1',
      displayName: '弹弓大师阿红',
      totalScore: 248500,
      totalStars: 18,
      dailyBestScore: 54200,
      dailyDate: todayKey,
      isSeed: true,
    },
    {
      uid: 'seed-2',
      displayName: '疾风斩木手',
      totalScore: 215400,
      totalStars: 16,
      dailyBestScore: 49800,
      dailyDate: todayKey,
      isSeed: true,
    },
    {
      uid: 'seed-3',
      displayName: '爆破专家黑羽',
      totalScore: 184200,
      totalStars: 14,
      dailyBestScore: 45100,
      dailyDate: todayKey,
      isSeed: true,
    },
    {
      uid: 'seed-4',
      displayName: '碎冰三胞胎',
      totalScore: 142800,
      totalStars: 11,
      dailyBestScore: 38900,
      dailyDate: todayKey,
      isSeed: true,
    },
    {
      uid: 'seed-5',
      displayName: '绿野神射手',
      totalScore: 98600,
      totalStars: 8,
      dailyBestScore: 31400,
      dailyDate: todayKey,
      isSeed: true,
    },
  ];
}

export function loadLocalProgress(): PlayerProgress {
  const today = getTodayDateKey();
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return createInitialProgress(today);
    const parsed = JSON.parse(raw) as Partial<PlayerProgress>;
    const base = createInitialProgress(today);
    const hydrated: PlayerProgress = {
      ...base,
      ...parsed,
      levels: parsed.levels && typeof parsed.levels === 'object' ? parsed.levels : {},
      daily:
        parsed.daily && parsed.daily.date === today
          ? {
              ...base.daily,
              ...parsed.daily,
              claimedIds: Array.isArray(parsed.daily.claimedIds)
                ? parsed.daily.claimedIds
                : [],
            }
          : base.daily,
    };
    return recomputeTotals(hydrated);
  } catch {
    return createInitialProgress(today);
  }
}

export function saveLocalProgress(progress: PlayerProgress): void {
  try {
    window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota issues in restricted iframes
  }
}

export async function signInWithGoogleCloud(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutCloud(): Promise<void> {
  await signOut(auth);
}

function sanitizeDisplayName(user: User): string {
  const raw = (user.displayName || '弹弓冒险家').trim();
  const safe = raw.length > 0 ? raw : '弹弓冒险家';
  return safe.slice(0, 40);
}

function clampInt(val: number, min: number, max: number): number {
  const n = Math.round(Number.isFinite(val) ? val : min);
  return Math.max(min, Math.min(max, n));
}

/**
 * Fetches cloud save for signed-in user, merges with local progress, and syncs back to Firestore.
 */
export async function syncCloudProgress(
  user: User,
  localProgress: PlayerProgress
): Promise<PlayerProgress> {
  const today = getTodayDateKey();
  const userPath = `users/${user.uid}`;
  const userRef = doc(db, 'users', user.uid);

  let existingRemote: PlayerProgress | null = null;
  let docExists = false;

  try {
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      docExists = true;
      const data = snap.data();
      existingRemote = {
        levels: (data.levels as PlayerProgress['levels']) || {},
        totalScore: Number(data.totalScore) || 0,
        totalStars: Number(data.totalStars) || 0,
        highestUnlockedIndex: Number(data.highestUnlockedIndex) || 0,
        tutorialCompleted: Boolean(data.tutorialCompleted),
        daily: (data.daily as PlayerProgress['daily']) || createInitialProgress(today).daily,
        updatedAtMs: Date.now(),
      };
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, userPath);
  }

  const merged = existingRemote
    ? mergeProgress(localProgress, existingRemote, today)
    : recomputeTotals(localProgress);

  saveLocalProgress(merged);

  // Enforce schema volumetric boundaries from firebase-blueprint.json
  const boundedLevels: PlayerProgress['levels'] = {};
  Object.entries(merged.levels)
    .slice(0, 20)
    .forEach(([k, v]) => {
      boundedLevels[k] = {
        bestScore: clampInt(v.bestScore, 0, 500000),
        stars: clampInt(v.stars, 0, 3),
        cleared: Boolean(v.cleared),
      };
    });

  const boundedDaily = {
    date: today,
    pigsDefeated: clampInt(merged.daily.pigsDefeated, 0, 9999),
    blocksDestroyed: clampInt(merged.daily.blocksDestroyed, 0, 99999),
    skillsUsed: clampInt(merged.daily.skillsUsed, 0, 9999),
    threeStarCount: clampInt(merged.daily.threeStarCount, 0, 999),
    claimedIds: merged.daily.claimedIds.slice(0, 10),
    dailyLevelCleared: Boolean(merged.daily.dailyLevelCleared),
    dailyBestScore: clampInt(merged.daily.dailyBestScore, 0, 1000000),
  };

  try {
    if (!docExists) {
      await setDoc(userRef, {
        uid: user.uid,
        totalScore: clampInt(merged.totalScore, 0, 10000000),
        totalStars: clampInt(merged.totalStars, 0, 100),
        highestUnlockedIndex: clampInt(merged.highestUnlockedIndex, 0, 20),
        tutorialCompleted: Boolean(merged.tutorialCompleted),
        levels: boundedLevels,
        daily: boundedDaily,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(userRef, {
        totalScore: clampInt(merged.totalScore, 0, 10000000),
        totalStars: clampInt(merged.totalStars, 0, 100),
        highestUnlockedIndex: clampInt(merged.highestUnlockedIndex, 0, 20),
        tutorialCompleted: Boolean(merged.tutorialCompleted),
        levels: boundedLevels,
        daily: boundedDaily,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(
      err,
      docExists ? OperationType.UPDATE : OperationType.CREATE,
      userPath
    );
  }

  // Also publish PII-free leaderboard entry
  await syncLeaderboardEntry(user, merged);
  return merged;
}

export async function syncLeaderboardEntry(
  user: User,
  progress: PlayerProgress
): Promise<void> {
  const today = getTodayDateKey();
  const lbPath = `leaderboard/${user.uid}`;
  const lbRef = doc(db, 'leaderboard', user.uid);

  let exists = false;
  try {
    const snap = await getDoc(lbRef);
    exists = snap.exists();
  } catch {
    exists = false;
  }

  const dailyScore = progress.daily.date === today ? progress.daily.dailyBestScore : 0;

  try {
    if (!exists) {
      await setDoc(lbRef, {
        uid: user.uid,
        displayName: sanitizeDisplayName(user),
        totalScore: clampInt(progress.totalScore, 0, 10000000),
        totalStars: clampInt(progress.totalStars, 0, 100),
        dailyBestScore: clampInt(dailyScore, 0, 1000000),
        dailyDate: today,
        isPublic: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(lbRef, {
        displayName: sanitizeDisplayName(user),
        totalScore: clampInt(progress.totalScore, 0, 10000000),
        totalStars: clampInt(progress.totalStars, 0, 100),
        dailyBestScore: clampInt(dailyScore, 0, 1000000),
        dailyDate: today,
        isPublic: true,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(
      err,
      exists ? OperationType.UPDATE : OperationType.CREATE,
      lbPath
    );
  }
}

export async function fetchLeaderboard(
  mode: 'global' | 'daily',
  currentUser: User | null,
  localProgress: PlayerProgress
): Promise<LeaderboardEntry[]> {
  const today = getTodayDateKey();
  const lbPath = 'leaderboard';
  const liveEntries: LeaderboardEntry[] = [];

  try {
    const q = query(
      collection(db, lbPath),
      where('isPublic', '==', true),
      orderBy(mode === 'daily' ? 'dailyBestScore' : 'totalScore', 'desc'),
      limit(25)
    );
    const snap = await getDocs(q);
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      liveEntries.push({
        uid: String(d.uid || docSnap.id),
        displayName: String(d.displayName || '冒险家'),
        totalScore: Number(d.totalScore) || 0,
        totalStars: Number(d.totalStars) || 0,
        dailyBestScore: d.dailyDate === today ? Number(d.dailyBestScore) || 0 : 0,
        dailyDate: String(d.dailyDate || today),
        isCurrentUser: currentUser?.uid === docSnap.id,
      });
    });
  } catch (err) {
    // Gracefully fall back to local + benchmark rivals if offline or index warming up
    console.warn('Leaderboard fetch fallback:', err);
  }

  // Merge live entries with deterministic seed rivals + current player local preview if not yet synced
  const map = new Map<string, LeaderboardEntry>();
  for (const seed of getSeedLeaderboard(today)) {
    map.set(seed.uid, seed);
  }
  for (const entry of liveEntries) {
    map.set(entry.uid, entry);
  }

  const localUid = currentUser?.uid ?? 'local-player';
  if (!map.has(localUid) && (localProgress.totalScore > 0 || currentUser)) {
    map.set(localUid, {
      uid: localUid,
      displayName: currentUser ? sanitizeDisplayName(currentUser) : '当前玩家 (本地)',
      totalScore: localProgress.totalScore,
      totalStars: localProgress.totalStars,
      dailyBestScore:
        localProgress.daily.date === today ? localProgress.daily.dailyBestScore : 0,
      dailyDate: today,
      isCurrentUser: true,
    });
  }

  return Array.from(map.values()).sort((a, b) =>
    mode === 'daily'
      ? b.dailyBestScore - a.dailyBestScore
      : b.totalScore - a.totalScore
  );
}
