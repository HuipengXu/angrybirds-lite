import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowRight,
  Calendar,
  Check,
  Cloud,
  Copy,
  Download,
  Home,
  Map,
  Play,
  RotateCcw,
  Share2,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  LeaderboardEntry,
  LevelDefinition,
  LevelRunStats,
  PlayerProgress,
} from '../game/types';
import { DAILY_MISSIONS, getMissionCurrentValue } from '../game/physicsLogic';
import { CAMPAIGN_LEVELS } from '../game/levels';
import { BirdBadgeSvg, PigBadgeSvg, StarSvg } from './GameIcons';
import { buildShareSummaryText, generateShareCardDataUrl } from '../utils/shareCard';
import { gameAudio } from '../game/audio';

/* ================= PAUSE MODAL ================= */
interface PauseModalProps {
  levelName: string;
  sfxMuted: boolean;
  bgmMuted: boolean;
  onResume: () => void;
  onRestart: () => void;
  onOpenLevels: () => void;
  onReturnTitle: () => void;
  onToggleSfx: () => void;
  onToggleBgm: () => void;
}

export function PauseModal({
  levelName,
  sfxMuted,
  bgmMuted,
  onResume,
  onRestart,
  onOpenLevels,
  onReturnTitle,
  onToggleSfx,
  onToggleBgm,
}: PauseModalProps) {
  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#140a04]/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="游戏已暂停"
    >
      <div className="wood-panel w-full max-w-sm rounded-3xl p-6 text-[#361904] flex flex-col gap-4">
        <div className="text-center">
          <h2 className="font-display text-2xl font-black tracking-wide">游戏暂停</h2>
          <p className="text-sm font-bold text-[#7c461f] mt-0.5">{levelName}</p>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={onToggleSfx}
            className="wood-btn-secondary flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-sm font-bold cursor-pointer"
          >
            {sfxMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            <span>音效：{sfxMuted ? '关' : '开'}</span>
          </button>
          <button
            type="button"
            onClick={onToggleBgm}
            className="wood-btn-secondary flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-sm font-bold cursor-pointer"
          >
            {bgmMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            <span>音乐：{bgmMuted ? '关' : '开'}</span>
          </button>
        </div>

        <div className="flex flex-col gap-2.5 pt-1">
          <button
            type="button"
            onClick={onResume}
            className="wood-btn-green w-full flex items-center justify-center gap-2 py-3 rounded-2xl text-lg font-display font-bold cursor-pointer"
          >
            <Play className="w-5 h-5 fill-current" />
            <span>继续游戏</span>
          </button>

          <button
            type="button"
            onClick={onRestart}
            className="wood-btn-primary w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-base font-bold cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>重置本关</span>
          </button>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onOpenLevels}
              className="wood-btn-secondary flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-sm font-bold cursor-pointer"
            >
              <Map className="w-4 h-4" />
              <span>关卡地图</span>
            </button>
            <button
              type="button"
              onClick={onReturnTitle}
              className="wood-btn-secondary flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-sm font-bold cursor-pointer"
            >
              <Home className="w-4 h-4" />
              <span>返回主菜单</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ================= OUTCOME (VICTORY / DEFEAT) MODAL ================= */
interface OutcomeModalProps {
  stats: LevelRunStats;
  hasNextLevel: boolean;
  playerName: string;
  onRetry: () => void;
  onNextLevel: () => void;
  onOpenLevels: () => void;
  onOpenLeaderboard: () => void;
}

export function OutcomeModal({
  stats,
  hasNextLevel,
  playerName,
  onRetry,
  onNextLevel,
  onOpenLevels,
  onOpenLeaderboard,
}: OutcomeModalProps) {
  const [revealedStars, setRevealedStars] = useState(0);
  const [displayScore, setDisplayScore] = useState(0);
  const [shareOpen, setShareOpen] = useState(false);
  const [shareImageUrl, setShareImageUrl] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setRevealedStars(0);
    setDisplayScore(0);

    // Smooth ease-out cubic rolling score counter
    const duration = 720;
    const startMs = performance.now();
    let raf = 0;
    const animateScore = (now: number) => {
      const t = Math.min(1, (now - startMs) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplayScore(Math.round(stats.totalScore * eased));
      if (t < 1) {
        raf = requestAnimationFrame(animateScore);
      }
    };
    raf = requestAnimationFrame(animateScore);

    const timers: number[] = [];
    if (stats.outcome === 'victory' && stats.stars > 0) {
      for (let i = 1; i <= stats.stars; i++) {
        timers.push(
          window.setTimeout(() => {
            setRevealedStars(i);
            gameAudio.playStar(i);
          }, i * 280)
        );
      }
    }
    return () => {
      cancelAnimationFrame(raf);
      timers.forEach((t) => window.clearTimeout(t));
    };
  }, [stats]);

  const handleOpenShare = () => {
    gameAudio.playUiClick();
    setShareImageUrl(generateShareCardDataUrl(stats, playerName));
    setShareOpen(true);
  };

  const handleCopyShareText = async () => {
    const text = buildShareSummaryText(stats, playerName);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopied(false);
    }
  };

  const handleDownloadCard = () => {
    if (!shareImageUrl) return;
    const link = document.createElement('a');
    link.href = shareImageUrl;
    link.download = `angry-sling-${stats.levelId}-${stats.totalScore}.png`;
    link.click();
  };

  const isVictory = stats.outcome === 'victory';

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#140a04]/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={isVictory ? '关卡胜利结算' : '关卡挑战失败'}
    >
      <div className="wood-panel w-full max-w-md rounded-3xl p-6 text-[#361904] flex flex-col gap-4">
        <div className="text-center">
          <h2
            className={`font-display text-3xl font-black tracking-wide ${
              isVictory ? 'text-[#166534]' : 'text-[#991b1b]'
            }`}
          >
            {isVictory ? '关卡突破！' : '绿猪偷笑逃脱了'}
          </h2>
          <p className="text-sm font-bold text-[#7c461f] mt-0.5">{stats.levelName}</p>
        </div>

        {/* Stars Display or Defeat Pig */}
        {isVictory ? (
          <div className="flex items-center justify-center gap-3 py-1">
            {[1, 2, 3].map((idx) => {
              const earned = idx <= revealedStars;
              return (
                <div
                  key={idx}
                  className={`relative transition-transform duration-300 ${
                    earned ? 'scale-110' : 'scale-90 opacity-55'
                  } ${idx === 2 ? '-mt-2' : ''}`}
                >
                  {earned && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-0 rounded-full bg-[#facc15]/35 blur-md -z-10"
                    />
                  )}
                  <StarSvg filled={earned} size={idx === 2 ? 58 : 46} />
                </div>
              );
            })}
          </div>
        ) : (
          <div className="flex flex-col items-center gap-1 py-1">
            <PigBadgeSvg size={54} />
            <span className="text-xs font-bold text-[#7c461f]">
              已消灭绿猪 {stats.pigsDefeated}/{stats.totalPigs} · 再试一次调整弹道吧！
            </span>
          </div>
        )}

        {/* Score Breakdown Tiles */}
        <div className="rounded-2xl bg-[#efe0be] border-2 border-[#c29763] p-4 flex flex-col gap-2">
          <div className="flex items-center justify-between text-sm font-bold">
            <span className="text-[#7c461f]">结构破坏得分</span>
            <span className="font-mono-num">{stats.destructionScore.toLocaleString()}</span>
          </div>
          {isVictory && (
            <div className="flex items-center justify-between text-sm font-bold">
              <span className="text-[#7c461f]">
                剩余小鸟奖励 ({stats.birdsRemaining} 只)
              </span>
              <span className="font-mono-num text-[#15803d]">
                +{stats.unusedBirdBonus.toLocaleString()}
              </span>
            </div>
          )}
          <div className="h-px bg-[#c29763]/70 my-0.5" />
          <div className="flex items-baseline justify-between">
            <div className="flex items-center gap-2">
              <span className="text-base font-black">总计得分</span>
              {stats.isNewRecord && (
                <span className="text-xs font-black text-[#b45309]">新纪录！</span>
              )}
            </div>
            <span className="font-mono-num text-2xl font-black text-[#9a3412]">
              {displayScore.toLocaleString()}
            </span>
          </div>
        </div>

        {/* Share Card Preview (expandable) */}
        {shareOpen && shareImageUrl && (
          <div className="rounded-2xl bg-[#fff8e7] border-2 border-[#b45309]/40 p-3 flex flex-col gap-2.5">
            <img
              src={shareImageUrl}
              alt="战绩分享卡片预览"
              className="w-full rounded-xl border border-[#593317]/30"
            />
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleCopyShareText}
                className="wood-btn-secondary flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-bold cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-[#86efac]" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? '已复制战绩文案' : '复制战绩分享'}</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadCard}
                className="wood-btn-primary flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-bold cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>保存战绩海报</span>
              </button>
            </div>
          </div>
        )}

        {/* Primary & Secondary CTAs */}
        <div className="flex flex-col gap-2.5 pt-1">
          {isVictory && hasNextLevel && !stats.isDaily ? (
            <button
              type="button"
              data-start="true"
              onClick={onNextLevel}
              className="wood-btn-green w-full flex items-center justify-center gap-2 py-3 rounded-2xl text-lg font-display font-bold cursor-pointer"
            >
              <span>下一关</span>
              <ArrowRight className="w-5 h-5" />
            </button>
          ) : (
            <button
              type="button"
              data-start="true"
              onClick={onRetry}
              className="wood-btn-green w-full flex items-center justify-center gap-2 py-3 rounded-2xl text-lg font-display font-bold cursor-pointer"
            >
              <RotateCcw className="w-5 h-5" />
              <span>{isVictory ? '再次挑战刷分' : '再来一次'}</span>
            </button>
          )}

          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={onRetry}
              className="wood-btn-secondary flex items-center justify-center gap-1 py-2.5 rounded-xl text-xs sm:text-sm font-bold cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>重玩</span>
            </button>
            <button
              type="button"
              onClick={handleOpenShare}
              className="wood-btn-primary flex items-center justify-center gap-1 py-2.5 rounded-xl text-xs sm:text-sm font-bold cursor-pointer"
            >
              <Share2 className="w-4 h-4" />
              <span>分享战绩</span>
            </button>
            <button
              type="button"
              onClick={stats.isDaily ? onOpenLeaderboard : onOpenLevels}
              className="wood-btn-secondary flex items-center justify-center gap-1 py-2.5 rounded-xl text-xs sm:text-sm font-bold cursor-pointer"
            >
              {stats.isDaily ? <Trophy className="w-4 h-4" /> : <Map className="w-4 h-4" />}
              <span>{stats.isDaily ? '排行榜' : '选关'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ================= LEVEL SELECT MODAL ================= */
interface LevelSelectModalProps {
  progress: PlayerProgress;
  onSelectLevel: (index: number) => void;
  onClose: () => void;
}

export function LevelSelectModal({
  progress,
  onSelectLevel,
  onClose,
}: LevelSelectModalProps) {
  const chapters = [
    { title: '第一章 · 绿野木堡', range: [0, 4] as const, badge: '入门 · 机关初探' },
    { title: '第二章 · 落日石垒', range: [4, 8] as const, badge: '进阶 · 连锁爆破' },
    { title: '第三章 · 皇家要塞', range: [8, 12] as const, badge: '大师 · 多层奇观' },
  ];

  const getDifficultyLabel = (idx: number) => {
    if (idx <= 1) return { text: '入门', color: 'text-[#15803d]' };
    if (idx <= 4) return { text: '进阶', color: 'text-[#b45309]' };
    if (idx <= 8) return { text: '挑战', color: 'text-[#c2410c]' };
    return { text: '大师', color: 'text-[#991b1b]' };
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#140a04]/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="选择关卡"
    >
      <div className="wood-panel w-full max-w-3xl rounded-3xl p-5 sm:p-6 text-[#361904] max-h-[88vh] flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-2xl font-black">冒险关卡地图</h2>
            <p className="text-xs sm:text-sm font-bold text-[#7c461f]">
              共 {CAMPAIGN_LEVELS.length} 大复合机关关卡 · 总星数 {progress.totalStars}/
              {CAMPAIGN_LEVELS.length * 3}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭关卡地图"
            className="wood-btn-secondary w-9 h-9 flex items-center justify-center rounded-xl cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex flex-col gap-4 overflow-y-auto pr-1">
          {chapters.map((chapter) => {
            const slice = CAMPAIGN_LEVELS.slice(chapter.range[0], chapter.range[1]);
            return (
              <section key={chapter.title} className="flex flex-col gap-2">
                <div className="flex items-baseline justify-between px-1">
                  <h3 className="font-display text-base font-black text-[#7c2d12]">
                    {chapter.title}
                  </h3>
                  <span className="text-xs font-bold text-[#7c461f]">{chapter.badge}</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  {slice.map((lvl) => {
                    const rec = progress.levels[lvl.id];
                    const stars = rec?.stars ?? 0;
                    const diff = getDifficultyLabel(lvl.index);

                    return (
                      <button
                        key={lvl.id}
                        type="button"
                        onClick={() => onSelectLevel(lvl.index)}
                        className="text-left rounded-2xl p-3 border-2 bg-[#fff8e7] border-[#854d0e] hover:-translate-y-0.5 transition-transform cursor-pointer shadow-sm flex flex-col justify-between"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-display text-xs font-black text-[#9a3412]">
                              第 {lvl.index + 1} 关
                            </span>
                            <span className={`text-[11px] font-black ${diff.color}`}>
                              {diff.text}
                            </span>
                          </div>

                          <div className="font-display text-base font-black mt-0.5 truncate">
                            {lvl.name}
                          </div>

                          <div className="text-[11px] font-bold text-[#7c461f] mt-0.5">
                            {lvl.blocks.length} 构件 · {lvl.pigs.length} 绿猪
                          </div>

                          <div className="flex items-center gap-0.5 mt-1.5">
                            {[1, 2, 3].map((s) => (
                              <StarSvg key={s} filled={s <= stars} size={18} />
                            ))}
                          </div>
                        </div>

                        <div className="flex items-center justify-between mt-2 pt-1.5 border-t border-[#d4b687]">
                          <div className="flex -space-x-1">
                            {lvl.birds.slice(0, 5).map((b, bi) => (
                              <BirdBadgeSvg key={`${b}-${bi}`} type={b} size={18} />
                            ))}
                          </div>
                          <span className="font-mono-num text-[11px] font-bold text-[#7c461f]">
                            {rec?.bestScore ? `${rec.bestScore.toLocaleString()}` : '挑战'}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* ================= DAILY CHALLENGE & MISSIONS MODAL ================= */
interface DailyModalProps {
  dailyLevel: LevelDefinition;
  progress: PlayerProgress;
  onStartDaily: () => void;
  onClaimMission: (missionId: string) => void;
  onClose: () => void;
}

export function DailyModal({
  dailyLevel,
  progress,
  onStartDaily,
  onClaimMission,
  onClose,
}: DailyModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#140a04]/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="每日挑战与碎片化任务"
    >
      <div className="wood-panel w-full max-w-xl rounded-3xl p-5 sm:p-6 text-[#361904] max-h-[88vh] flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Calendar className="w-6 h-6 text-[#b45309]" />
            <div>
              <h2 className="font-display text-2xl font-black">每日挑战与任务</h2>
              <p className="text-xs font-bold text-[#7c461f]">
                日期 {dailyLevel.dailyDate} · 全球同图每日刷新，完成碎片化任务赢取额外积分
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭每日挑战"
            className="wood-btn-secondary w-9 h-9 flex items-center justify-center rounded-xl cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Today's Featured Fortress */}
        <div className="rounded-2xl bg-[#fff8e7] border-2 border-[#b45309] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-col gap-1">
            <div className="font-display text-lg font-black text-[#9a3412]">
              {dailyLevel.name}
            </div>
            <p className="text-xs font-bold text-[#7c461f]">
              {dailyLevel.theme === 'sunset' ? '落日峡谷堡垒' : '绿野木石堡垒'} · 绿猪{' '}
              {dailyLevel.pigs.length} 只 · 今日最高{' '}
              <span className="font-mono-num text-[#b45309]">
                {progress.daily.dailyBestScore.toLocaleString()} 分
              </span>
            </p>
            <div className="flex items-center gap-1 pt-1">
              {dailyLevel.birds.map((b, i) => (
                <BirdBadgeSvg key={`${b}-${i}`} type={b} size={22} />
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={onStartDaily}
            className="wood-btn-green px-5 py-2.5 rounded-xl text-sm font-display font-bold whitespace-nowrap cursor-pointer shrink-0"
          >
            立即挑战今日堡垒
          </button>
        </div>

        {/* 4 Daily Fragmented Missions */}
        <div className="flex flex-col gap-2.5 overflow-y-auto pr-1">
          <h3 className="text-sm font-black text-[#7c461f]">今日碎片化悬赏任务</h3>
          {DAILY_MISSIONS.map((mission) => {
            const current = Math.min(
              mission.target,
              getMissionCurrentValue(mission, progress.daily)
            );
            const pct = Math.round((current / mission.target) * 100);
            const completed = current >= mission.target;
            const claimed = progress.daily.claimedIds.includes(mission.id);

            return (
              <div
                key={mission.id}
                className="rounded-2xl bg-[#efe0be] border border-[#c29763] px-4 py-3 flex items-center justify-between gap-3"
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between text-sm font-bold">
                    <span className="truncate">{mission.title}</span>
                    <span className="font-mono-num text-xs text-[#7c461f] shrink-0 ml-2">
                      {current}/{mission.target}
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-[#d6be92] mt-1.5 overflow-hidden">
                    <div
                      className="h-full bg-[#2d9a28] transition-all duration-300"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>

                <button
                  type="button"
                  disabled={!completed || claimed}
                  onClick={() => onClaimMission(mission.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-black whitespace-nowrap shrink-0 ${
                    claimed
                      ? 'bg-[#c9b38c] text-[#593317] cursor-default'
                      : completed
                      ? 'wood-btn-primary cursor-pointer'
                      : 'bg-[#d9c49e] text-[#7c5c3e] cursor-not-allowed'
                  }`}
                >
                  {claimed ? '已领取' : `+${mission.reward.toLocaleString()} 分`}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* ================= LEADERBOARD MODAL ================= */
interface LeaderboardModalProps {
  entries: LeaderboardEntry[];
  mode: 'global' | 'daily';
  loading: boolean;
  user: User | null;
  onChangeMode: (mode: 'global' | 'daily') => void;
  onSignInCloud: () => void;
  onClose: () => void;
}

export function LeaderboardModal({
  entries,
  mode,
  loading,
  user,
  onChangeMode,
  onSignInCloud,
  onClose,
}: LeaderboardModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#140a04]/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="全球排行榜"
    >
      <div className="wood-panel w-full max-w-xl rounded-3xl p-5 sm:p-6 text-[#361904] max-h-[88vh] flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Trophy className="w-6 h-6 text-[#b45309]" />
            <div>
              <h2 className="font-display text-2xl font-black">弹弓大师排行榜</h2>
              <p className="text-xs font-bold text-[#7c461f]">
                实时同步云端玩家战绩与社区挑战榜
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭排行榜"
            className="wood-btn-secondary w-9 h-9 flex items-center justify-center rounded-xl cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Segmented Filter Buttons */}
        <div className="flex items-center gap-2 p-1 rounded-xl bg-[#dfc698] border border-[#b8925a]">
          <button
            type="button"
            onClick={() => onChangeMode('global')}
            className={`flex-1 py-2 rounded-lg text-sm font-black transition-colors cursor-pointer ${
              mode === 'global'
                ? 'bg-[#fff8e7] text-[#361904] shadow-sm'
                : 'text-[#6e4621] hover:text-[#361904]'
            }`}
          >
            冒险总分榜
          </button>
          <button
            type="button"
            onClick={() => onChangeMode('daily')}
            className={`flex-1 py-2 rounded-lg text-sm font-black transition-colors cursor-pointer ${
              mode === 'daily'
                ? 'bg-[#fff8e7] text-[#361904] shadow-sm'
                : 'text-[#6e4621] hover:text-[#361904]'
            }`}
          >
            每日挑战日榜
          </button>
        </div>

        {/* Cloud sync callout for guest users */}
        {!user && (
          <div className="rounded-2xl bg-[#fff8e7] border border-[#c29763] px-4 py-2.5 flex items-center justify-between gap-3">
            <span className="text-xs font-bold text-[#7c461f]">
              登录 Google 账号即可将你的战绩同步至云端全球榜
            </span>
            <button
              type="button"
              onClick={onSignInCloud}
              className="wood-btn-primary flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-black whitespace-nowrap cursor-pointer shrink-0"
            >
              <Cloud className="w-3.5 h-3.5" />
              <span>云端上榜</span>
            </button>
          </div>
        )}

        {/* Scoreboard Rows */}
        <div className="flex flex-col gap-2 overflow-y-auto pr-1 min-h-[220px]">
          {loading ? (
            <div className="py-12 text-center text-sm font-bold text-[#7c461f]">
              正在拉取云端排行榜数据...
            </div>
          ) : entries.length === 0 ? (
            <div className="py-12 text-center text-sm font-bold text-[#7c461f]">
              暂无榜单记录，快来抢占榜首！
            </div>
          ) : (
            entries.map((entry, idx) => {
              const rank = idx + 1;
              const score = mode === 'daily' ? entry.dailyBestScore : entry.totalScore;
              return (
                <div
                  key={entry.uid}
                  className={`rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-3 border ${
                    entry.isCurrentUser
                      ? 'bg-[#fef3c7] border-[#d97706] shadow-sm'
                      : 'bg-[#efe0be] border-[#c29763]/70'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`font-mono-num w-7 h-7 rounded-lg flex items-center justify-center text-xs font-black shrink-0 ${
                        rank === 1
                          ? 'bg-[#facc15] text-[#422006]'
                          : rank === 2
                          ? 'bg-[#cbd5e1] text-[#1e293b]'
                          : rank === 3
                          ? 'bg-[#d97706] text-[#fffbeb]'
                          : 'bg-[#d4b687] text-[#593317]'
                      }`}
                    >
                      {rank}
                    </span>
                    <div className="min-w-0">
                      <div className="font-bold text-sm truncate">
                        {entry.displayName}
                        {entry.isCurrentUser ? ' (你)' : ''}
                      </div>
                      <div className="text-[11px] font-bold text-[#7c461f]">
                        {entry.totalStars} 颗星 · {entry.isSeed ? '社区守擂' : '云端玩家'}
                      </div>
                    </div>
                  </div>

                  <span className="font-mono-num text-base font-black text-[#9a3412] shrink-0">
                    {score.toLocaleString()}
                  </span>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
