import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth } from './firebase';
import { AngryBirdsEngine } from './game/engine';
import { CAMPAIGN_LEVELS, getDailyChallengeLevel } from './game/levels';
import {
  DAILY_MISSIONS,
  getTodayDateKey,
  recomputeTotals,
} from './game/physicsLogic';
import type {
  GameShellState,
  HudSnapshot,
  LeaderboardEntry,
  LevelDefinition,
  LevelRunStats,
  PlayerProgress,
} from './game/types';
import { gameAudio } from './game/audio';
import {
  fetchLeaderboard,
  loadLocalProgress,
  saveLocalProgress,
  signInWithGoogleCloud,
  signOutCloud,
  syncCloudProgress,
} from './services/cloudSync';
import { TitleOverlay } from './components/TitleOverlay';
import { GameHud } from './components/GameHud';
import {
  DailyModal,
  LeaderboardModal,
  LevelSelectModal,
  OutcomeModal,
  PauseModal,
} from './components/GameModals';
import { BirdShowcaseModal } from './components/BirdShowcaseModal';
import { ErrorBoundary } from './components/ErrorBoundary';

type ActiveModal = 'none' | 'levels' | 'daily' | 'leaderboard' | 'birds';

const INITIAL_HUD: HudSnapshot = {
  score: 0,
  pigsRemaining: 2,
  totalPigs: 2,
  activeBird: 'red',
  activeBirdInFlight: false,
  activeBirdAbilityUsed: false,
  remainingBirds: ['red', 'red', 'yellow'],
  starThresholds: [16000, 24000, 31000],
  tutorialStep: 0,
  zoom: 1,
  isPulling: false,
  pullPowerRatio: 0,
  comboCount: 0,
};

function AngrySlingApp() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<AngryBirdsEngine | null>(null);

  const todayKey = useMemo(() => getTodayDateKey(), []);
  const dailyLevel = useMemo(() => getDailyChallengeLevel(todayKey), [todayKey]);

  const [progress, setProgress] = useState<PlayerProgress>(() => loadLocalProgress());
  const progressRef = useRef<PlayerProgress>(progress);
  progressRef.current = progress;

  const [shellState, setShellState] = useState<GameShellState>('title');
  const shellStateRef = useRef<GameShellState>(shellState);
  shellStateRef.current = shellState;

  const [activeLevel, setActiveLevel] = useState<LevelDefinition>(CAMPAIGN_LEVELS[0]);
  const activeLevelRef = useRef<LevelDefinition>(activeLevel);
  activeLevelRef.current = activeLevel;

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [runStats, setRunStats] = useState<LevelRunStats | null>(null);
  const [activeModal, setActiveModal] = useState<ActiveModal>('none');
  const activeModalRef = useRef<ActiveModal>(activeModal);
  activeModalRef.current = activeModal;

  const [user, setUser] = useState<User | null>(null);
  const userRef = useRef<User | null>(null);
  userRef.current = user;

  const [cloudSyncing, setCloudSyncing] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [sfxMuted, setSfxMuted] = useState(false);
  const [bgmMuted, setBgmMuted] = useState(false);

  const [leaderboardMode, setLeaderboardMode] = useState<'global' | 'daily'>('global');
  const [leaderboardEntries, setLeaderboardEntries] = useState<LeaderboardEntry[]>([]);
  const [leaderboardLoading, setLeaderboardLoading] = useState(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 2600);
  }, []);

  // Mirror game state to document.body.dataset.state & conserve CPU while modals/settlement are open
  useEffect(() => {
    document.body.dataset.state = shellState;
    const shouldPauseRender =
      shellState === 'paused' ||
      shellState === 'gameover' ||
      activeModal !== 'none';
    engineRef.current?.setPaused(shouldPauseRender);
  }, [shellState, activeModal]);

  // Persist progress locally + push to Firestore when signed in
  const commitProgress = useCallback(
    (updater: (prev: PlayerProgress) => PlayerProgress) => {
      setProgress((prev) => {
        const next = recomputeTotals({
          ...updater(prev),
          updatedAtMs: Date.now(),
        });
        saveLocalProgress(next);
        progressRef.current = next;

        const currentUser = userRef.current;
        if (currentUser) {
          syncCloudProgress(currentUser, next).catch((err) => {
            console.warn('Background cloud sync deferred:', err);
          });
        }
        return next;
      });
    },
    []
  );

  // Start or restart any campaign or daily level
  const launchLevel = useCallback(
    (level: LevelDefinition) => {
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      setActiveLevel(level);
      activeLevelRef.current = level;
      setRunStats(null);
      setActiveModal('none');
      setShellState('playing');
      document.body.dataset.state = 'playing';

      const prevBest = level.isDaily
        ? progressRef.current.daily.dailyBestScore
        : progressRef.current.levels[level.id]?.bestScore ?? 0;
      const showTutorial = !progressRef.current.tutorialCompleted && level.index === 0;

      if (engineRef.current) {
        engineRef.current.setPaused(false);
        engineRef.current.setPreviewMode(false);
        engineRef.current.loadLevel(level, prevBest, showTutorial);
      }

      gameAudio.unlock();
      if (!gameAudio.isBgmMuted()) {
        gameAudio.startBgm();
      }
    },
    []
  );

  // Callback invoked when Box2D engine settles Victory or Defeat
  const handleLevelFinish = useCallback(
    (stats: LevelRunStats) => {
      setRunStats(stats);
      setShellState('gameover');
      document.body.dataset.state = 'gameover';

      commitProgress((prev) => {
        const nextLevels = { ...prev.levels };
        let highestUnlocked = prev.highestUnlockedIndex;

        if (!stats.isDaily && stats.outcome === 'victory') {
          const existing = nextLevels[stats.levelId];
          nextLevels[stats.levelId] = {
            bestScore: Math.max(existing?.bestScore ?? 0, stats.totalScore),
            stars: Math.max(existing?.stars ?? 0, stats.stars),
            cleared: true,
          };
          const finishedIdx = CAMPAIGN_LEVELS.findIndex((l) => l.id === stats.levelId);
          if (finishedIdx >= 0 && finishedIdx + 1 < CAMPAIGN_LEVELS.length) {
            highestUnlocked = Math.max(highestUnlocked, finishedIdx + 1);
          }
        }

        const prevDaily =
          prev.daily.date === todayKey
            ? prev.daily
            : {
                date: todayKey,
                pigsDefeated: 0,
                blocksDestroyed: 0,
                skillsUsed: 0,
                threeStarCount: 0,
                claimedIds: [],
                dailyLevelCleared: false,
                dailyBestScore: 0,
              };

        return {
          ...prev,
          levels: nextLevels,
          highestUnlockedIndex: highestUnlocked,
          tutorialCompleted:
            prev.tutorialCompleted || (stats.levelId === 'lvl-1' && stats.outcome === 'victory'),
          daily: {
            ...prevDaily,
            pigsDefeated: prevDaily.pigsDefeated + stats.pigsDefeated,
            blocksDestroyed: prevDaily.blocksDestroyed + stats.blocksDestroyed,
            skillsUsed: prevDaily.skillsUsed + stats.skillsUsed,
            threeStarCount:
              prevDaily.threeStarCount + (stats.outcome === 'victory' && stats.stars === 3 ? 1 : 0),
            dailyLevelCleared:
              prevDaily.dailyLevelCleared || (stats.isDaily && stats.outcome === 'victory'),
            dailyBestScore: stats.isDaily && stats.outcome === 'victory'
              ? Math.max(prevDaily.dailyBestScore, stats.totalScore)
              : prevDaily.dailyBestScore,
          },
        };
      });
    },
    [commitProgress, todayKey]
  );

  const finishRef = useRef(handleLevelFinish);
  finishRef.current = handleLevelFinish;

  // Mount Box2D Engine ONCE and never recreate on HUD updates
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const engine = new AngryBirdsEngine(canvas, {
      onHudUpdate: (snapshot) => setHud(snapshot),
      onLevelFinish: (stats) => finishRef.current(stats),
    });

    engineRef.current = engine;
    const params = new URLSearchParams(window.location.search);
    const autoStart = params.get('autostart') === '1';
    const levelParam = Number(params.get('level'));
    const validLevelParam =
      Number.isInteger(levelParam) &&
      levelParam >= 1 &&
      levelParam <= CAMPAIGN_LEVELS.length;

    const startIdx = Math.min(
      progressRef.current.highestUnlockedIndex,
      CAMPAIGN_LEVELS.length - 1
    );
    const chosenIdx = validLevelParam ? levelParam - 1 : autoStart ? 0 : startIdx;
    const initialLvl = CAMPAIGN_LEVELS[chosenIdx] ?? CAMPAIGN_LEVELS[0];
    setActiveLevel(initialLvl);
    activeLevelRef.current = initialLvl;

    engine.loadLevel(
      initialLvl,
      progressRef.current.levels[initialLvl.id]?.bestScore ?? 0,
      !progressRef.current.tutorialCompleted && initialLvl.index === 0
    );

    if (autoStart) {
      engine.setPreviewMode(false);
      setShellState('playing');
      document.body.dataset.state = 'playing';
    } else {
      engine.setPreviewMode(true);
      setShellState('title');
      document.body.dataset.state = 'title';
    }

    engine.startLoop();

    return () => {
      gameAudio.stopBgm();
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  // Firebase Auth state subscription & automatic cloud save merge
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      userRef.current = nextUser;
      if (nextUser) {
        setCloudSyncing(true);
        try {
          const merged = await syncCloudProgress(nextUser, progressRef.current);
          setProgress(merged);
          progressRef.current = merged;
          showToast(`云存档已同步 (${nextUser.displayName || '玩家'})`);
        } catch (err) {
          console.error('Cloud sync failed:', err);
          showToast('云存档同步遇到网络波动，已保留本地进度');
        } finally {
          setCloudSyncing(false);
        }
      }
    });
    return () => unsub();
  }, [showToast]);

  // Load leaderboard whenever modal opens or tab changes
  const refreshLeaderboard = useCallback(
    async (mode: 'global' | 'daily') => {
      setLeaderboardLoading(true);
      const list = await fetchLeaderboard(mode, userRef.current, progressRef.current);
      setLeaderboardEntries(list);
      setLeaderboardLoading(false);
    },
    []
  );

  useEffect(() => {
    if (activeModal === 'leaderboard') {
      void refreshLeaderboard(leaderboardMode);
    }
  }, [activeModal, leaderboardMode, refreshLeaderboard]);

  // Global keyboard shortcuts (Enter/Space on Title, Space ability, R restart, P/Esc pause, M mute, V overview)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;

      if (shellStateRef.current === 'title' && activeModalRef.current === 'none') {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          const idx = Math.min(
            progressRef.current.highestUnlockedIndex,
            CAMPAIGN_LEVELS.length - 1
          );
          launchLevel(CAMPAIGN_LEVELS[idx] ?? CAMPAIGN_LEVELS[0]);
        }
        return;
      }

      if (e.code === 'Escape') {
        e.preventDefault();
        if (activeModalRef.current !== 'none') {
          setActiveModal('none');
          return;
        }
        if (shellStateRef.current === 'playing') {
          engineRef.current?.setPaused(true);
          gameAudio.stopBgm();
          setShellState('paused');
        } else if (shellStateRef.current === 'paused') {
          engineRef.current?.setPaused(false);
          if (!gameAudio.isBgmMuted()) gameAudio.startBgm();
          setShellState('playing');
        }
        return;
      }

      if (activeModalRef.current !== 'none') return;

      if (e.code === 'KeyP' && (shellStateRef.current === 'playing' || shellStateRef.current === 'paused')) {
        e.preventDefault();
        const nextPaused = shellStateRef.current === 'playing';
        engineRef.current?.setPaused(nextPaused);
        if (nextPaused) gameAudio.stopBgm();
        else if (!gameAudio.isBgmMuted()) gameAudio.startBgm();
        setShellState(nextPaused ? 'paused' : 'playing');
      } else if (e.code === 'KeyR' && shellStateRef.current === 'playing') {
        e.preventDefault();
        launchLevel(activeLevelRef.current);
      } else if (e.code === 'Space' && shellStateRef.current === 'playing') {
        e.preventDefault();
        engineRef.current?.triggerActiveBirdAbility();
      } else if (e.code === 'KeyV' && shellStateRef.current === 'playing') {
        e.preventDefault();
        engineRef.current?.toggleOverviewCamera();
      } else if (e.code === 'KeyM') {
        e.preventDefault();
        const allMuted = gameAudio.toggleAllMute();
        setSfxMuted(allMuted);
        setBgmMuted(allMuted);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [launchLevel]);

  const handleToggleAllMute = () => {
    gameAudio.unlock();
    const muted = gameAudio.toggleAllMute();
    setSfxMuted(muted);
    setBgmMuted(muted);
  };

  const handleToggleSfx = () => {
    const next = !sfxMuted;
    gameAudio.setSfxMuted(next);
    setSfxMuted(next);
  };

  const handleToggleBgm = () => {
    const next = !bgmMuted;
    gameAudio.setBgmMuted(next);
    setBgmMuted(next);
    if (!next && shellState === 'playing') {
      gameAudio.startBgm();
    }
  };

  const handleCloudAuthClick = async () => {
    gameAudio.playUiClick();
    if (user) {
      await signOutCloud();
      showToast('已退出云存档账号，继续使用本地进度');
      return;
    }
    setCloudSyncing(true);
    try {
      await signInWithGoogleCloud();
    } catch {
      showToast('未完成 Google 登录，当前进度已保存在本地');
      setCloudSyncing(false);
    }
  };

  const handleClaimMission = (missionId: string) => {
    const mission = DAILY_MISSIONS.find((m) => m.id === missionId);
    if (!mission) return;
    gameAudio.playStar(3);
    commitProgress((prev) => {
      if (prev.daily.claimedIds.includes(missionId)) return prev;
      return {
        ...prev,
        daily: {
          ...prev.daily,
          claimedIds: [...prev.daily.claimedIds, missionId],
        },
      };
    });
    showToast(`任务奖励已领取：+${mission.reward.toLocaleString()} 分！`);
  };

  const handleSkipTutorial = () => {
    engineRef.current?.skipTutorial();
    commitProgress((prev) => ({ ...prev, tutorialCompleted: true }));
  };

  const handleReturnToTitle = () => {
    gameAudio.playUiClick();
    gameAudio.stopBgm();
    setActiveModal('none');
    setRunStats(null);
    setShellState('title');
    if (engineRef.current) {
      engineRef.current.setPaused(false);
      engineRef.current.setPreviewMode(true);
      engineRef.current.loadLevel(CAMPAIGN_LEVELS[0], 0, false);
    }
  };

  const currentBest = activeLevel.isDaily
    ? progress.daily.dailyBestScore
    : progress.levels[activeLevel.id]?.bestScore ?? 0;

  const hasNextLevel =
    !activeLevel.isDaily && activeLevel.index + 1 < CAMPAIGN_LEVELS.length;

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#1b2e1b]">
      {/* Isolated Full-Bleed Box2D Game Canvas */}
      <canvas
        ref={canvasRef}
        data-testid="game-canvas"
        className="block w-full h-full cursor-grab active:cursor-grabbing"
      />

      {/* Title Screen */}
      {shellState === 'title' && (
        <TitleOverlay
          totalStars={progress.totalStars}
          maxStars={CAMPAIGN_LEVELS.length * 3}
          totalScore={progress.totalScore}
          muted={sfxMuted && bgmMuted}
          user={user}
          cloudSyncing={cloudSyncing}
          onStartPlay={() => {
            gameAudio.playUiClick();
            const idx = Math.min(
              progress.highestUnlockedIndex,
              CAMPAIGN_LEVELS.length - 1
            );
            launchLevel(CAMPAIGN_LEVELS[idx] ?? CAMPAIGN_LEVELS[0]);
          }}
          onOpenLevels={() => {
            gameAudio.playUiClick();
            setActiveModal('levels');
          }}
          onOpenDaily={() => {
            gameAudio.playUiClick();
            setActiveModal('daily');
          }}
          onOpenBirds={() => {
            gameAudio.playUiClick();
            setActiveModal('birds');
          }}
          onOpenLeaderboard={() => {
            gameAudio.playUiClick();
            setActiveModal('leaderboard');
          }}
          onToggleCloudAuth={handleCloudAuthClick}
          onToggleMute={handleToggleAllMute}
        />
      )}

      {/* Active Gameplay HUD */}
      {shellState === 'playing' && (
        <GameHud
          level={activeLevel}
          hud={hud}
          bestScore={currentBest}
          muted={sfxMuted && bgmMuted}
          onPause={() => {
            gameAudio.playUiClick();
            engineRef.current?.setPaused(true);
            gameAudio.stopBgm();
            setShellState('paused');
          }}
          onRestart={() => {
            gameAudio.playUiClick();
            launchLevel(activeLevel);
          }}
          onToggleMute={handleToggleAllMute}
          onToggleOverview={() => {
            gameAudio.playUiClick();
            engineRef.current?.toggleOverviewCamera();
          }}
          onTriggerAbility={() => {
            engineRef.current?.triggerActiveBirdAbility();
          }}
          onSkipTutorial={handleSkipTutorial}
        />
      )}

      {/* Pause Modal */}
      {shellState === 'paused' && (
        <PauseModal
          levelName={activeLevel.name}
          sfxMuted={sfxMuted}
          bgmMuted={bgmMuted}
          onResume={() => {
            gameAudio.playUiClick();
            engineRef.current?.setPaused(false);
            if (!gameAudio.isBgmMuted()) gameAudio.startBgm();
            setShellState('playing');
          }}
          onRestart={() => {
            gameAudio.playUiClick();
            launchLevel(activeLevel);
          }}
          onOpenLevels={() => {
            gameAudio.playUiClick();
            setActiveModal('levels');
          }}
          onReturnTitle={handleReturnToTitle}
          onToggleSfx={handleToggleSfx}
          onToggleBgm={handleToggleBgm}
        />
      )}

      {/* Victory / Defeat Score Settlement Modal */}
      {shellState === 'gameover' && runStats && (
        <OutcomeModal
          stats={runStats}
          hasNextLevel={hasNextLevel}
          playerName={user?.displayName || '弹弓冒险家'}
          onRetry={() => {
            gameAudio.playUiClick();
            launchLevel(activeLevel);
          }}
          onNextLevel={() => {
            gameAudio.playUiClick();
            const next = CAMPAIGN_LEVELS[activeLevel.index + 1];
            if (next) launchLevel(next);
          }}
          onOpenLevels={() => {
            gameAudio.playUiClick();
            setActiveModal('levels');
          }}
          onOpenLeaderboard={() => {
            gameAudio.playUiClick();
            setLeaderboardMode(runStats.isDaily ? 'daily' : 'global');
            setActiveModal('leaderboard');
          }}
        />
      )}

      {/* Sub-Modals: Level Select / Daily Missions / Leaderboard */}
      {activeModal === 'levels' && (
        <LevelSelectModal
          progress={progress}
          onSelectLevel={(index) => {
            gameAudio.playUiClick();
            const lvl = CAMPAIGN_LEVELS[index];
            if (lvl) launchLevel(lvl);
          }}
          onClose={() => {
            gameAudio.playUiClick();
            setActiveModal('none');
          }}
        />
      )}

      {activeModal === 'daily' && (
        <DailyModal
          dailyLevel={dailyLevel}
          progress={progress}
          onStartDaily={() => {
            gameAudio.playUiClick();
            launchLevel(dailyLevel);
          }}
          onClaimMission={handleClaimMission}
          onClose={() => {
            gameAudio.playUiClick();
            setActiveModal('none');
          }}
        />
      )}

      {activeModal === 'leaderboard' && (
        <LeaderboardModal
          entries={leaderboardEntries}
          mode={leaderboardMode}
          loading={leaderboardLoading}
          user={user}
          onChangeMode={(m) => {
            gameAudio.playUiClick();
            setLeaderboardMode(m);
          }}
          onSignInCloud={handleCloudAuthClick}
          onClose={() => {
            gameAudio.playUiClick();
            setActiveModal('none');
          }}
        />
      )}

      {activeModal === 'birds' && (
        <BirdShowcaseModal
          initialBird={hud.activeBird ?? 'red'}
          onClose={() => {
            gameAudio.playUiClick();
            setActiveModal('none');
          }}
        />
      )}

      {/* Non-blocking Toast Banner */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-xl bg-[#3c200b] border-2 border-[#facc15] text-[#fff8e7] text-sm font-bold shadow-xl pointer-events-none whitespace-nowrap"
        >
          {toast}
        </div>
      )}
    </main>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AngrySlingApp />
    </ErrorBoundary>
  );
}
