import { Eye, Pause, RotateCcw, Sparkles, Volume2, VolumeX } from 'lucide-react';
import type { HudSnapshot, LevelDefinition } from '../game/types';
import { BIRD_META } from '../game/physicsLogic';
import { BirdBadgeSvg, PigBadgeSvg, StarSvg } from './GameIcons';

interface GameHudProps {
  level: LevelDefinition;
  hud: HudSnapshot;
  bestScore: number;
  muted: boolean;
  onPause: () => void;
  onRestart: () => void;
  onToggleMute: () => void;
  onToggleOverview: () => void;
  onTriggerAbility: () => void;
  onSkipTutorial: () => void;
}

const TUTORIAL_MESSAGES: Record<number, { title: string; body: string }> = {
  1: {
    title: '第 1 步 · 拉动弹弓',
    body: '按住弹弓上的小鸟向后拖拽，调整蓄力力度与仰角。',
  },
  2: {
    title: '第 2 步 · 瞄准抛物线',
    body: '观察白色抛物线瞄准木块支撑柱，松手即可弹射！',
  },
  3: {
    title: '第 3 步 · 触发空中技能',
    body: '小鸟飞行途中点击屏幕任意位置（或按 Space）释放专属技能！',
  },
  4: {
    title: '第 4 步 · 推倒堡垒',
    body: '利用重力倒塌与连锁碰撞消灭全部捣蛋绿猪，剩余小鸟每只奖励 10,000 分！',
  },
};

export function GameHud({
  level,
  hud,
  bestScore,
  muted,
  onPause,
  onRestart,
  onToggleMute,
  onToggleOverview,
  onTriggerAbility,
  onSkipTutorial,
}: GameHudProps) {
  const activeMeta = hud.activeBird ? BIRD_META[hud.activeBird] : null;
  const maxThreshold = hud.starThresholds[2] || 30000;
  const progressPct = Math.min(100, Math.round((hud.score / maxThreshold) * 100));
  const tutorialCopy = TUTORIAL_MESSAGES[hud.tutorialStep];

  const handleUtilityClick =
    (fn: () => void) => (e: React.MouseEvent<HTMLButtonElement>) => {
      e.currentTarget.blur();
      fn();
    };

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-3 sm:p-4">
      {/* Top Perimeter Clusters — leaves >=88% of viewport open */}
      <div className="flex items-start justify-between gap-2">
        {/* Top-Left: Level Info + Remaining Birds + Pigs */}
        <div className="flex flex-col gap-1.5 max-w-[52vw] sm:max-w-sm">
          <div className="flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-[#3c200b]/85 border-2 border-[#7c461f] shadow-md">
            <span className="font-display font-bold text-sm sm:text-base text-[#fef08a] whitespace-nowrap truncate">
              {level.name}
            </span>
            <span className="text-[#a87544]" aria-hidden="true">
              ·
            </span>
            <div className="flex items-center gap-1 shrink-0" aria-label={`剩余绿猪 ${hud.pigsRemaining} 只`}>
              <PigBadgeSvg size={20} />
              <span className="font-mono-num text-sm font-bold text-[#bef264]">
                {hud.pigsRemaining}/{hud.totalPigs}
              </span>
            </div>
          </div>

          {/* Remaining birds queue + active skill hint */}
          <div className="flex items-center gap-2 px-2.5 py-1 rounded-xl bg-[#2b180b]/75 border border-[#6e3e19]">
            <div className="flex items-center -space-x-1 shrink-0" aria-label={`剩余小鸟 ${hud.remainingBirds.length} 只`}>
              {hud.remainingBirds.slice(0, 5).map((bType, i) => (
                <div
                  key={`${bType}-${i}`}
                  className={i === 0 ? 'scale-110 z-10' : 'opacity-80 scale-90'}
                >
                  <BirdBadgeSvg type={bType} size={24} />
                </div>
              ))}
              {hud.remainingBirds.length === 0 && (
                <span className="text-xs text-[#fed7aa] px-1">无待发小鸟</span>
              )}
            </div>
            {activeMeta && (
              <span className="hidden sm:inline text-xs font-medium text-[#fef3c7] truncate">
                {activeMeta.name} · {activeMeta.skillName}
              </span>
            )}
          </div>
        </div>

        {/* Top-Right: Score + Star Progress + Compact Utility Buttons */}
        <div className="flex flex-col-reverse sm:flex-row items-end sm:items-start gap-1.5 sm:gap-3 shrink-0">
          {/* Live Score & Star Threshold Meter */}
          <div className="flex flex-col items-end px-2.5 sm:px-3 py-1.5 rounded-xl bg-[#3c200b]/88 border-2 border-[#7c461f] shadow-md min-w-[126px] sm:min-w-[178px]">
            <div className="flex items-baseline gap-1.5 sm:gap-2">
              {hud.comboCount >= 3 ? (
                <span className="text-[11px] font-black text-[#fb923c] tracking-wide">
                  {hud.comboCount}x 连锁
                </span>
              ) : hud.isPulling ? (
                <span className="font-mono-num text-[11px] font-bold text-[#fde047]">
                  蓄力 {Math.round(hud.pullPowerRatio * 100)}%
                </span>
              ) : (
                <span className="text-[11px] font-bold text-[#fed7aa] tracking-wider">得分</span>
              )}
              <span
                data-testid="hud-score"
                className="font-mono-num text-lg sm:text-2xl font-bold text-[#fffdf5] leading-none"
              >
                {hud.score.toLocaleString()}
              </span>
            </div>

            <div className="w-full mt-1.5 flex items-center gap-1.5">
              <div className="relative flex-1 h-2 rounded-full bg-[#241206] overflow-hidden border border-[#6e3e19]">
                <div
                  className="h-full bg-gradient-to-r from-[#f59e0b] to-[#fde047] transition-all duration-150"
                  style={{ width: `${progressPct}%` }}
                />
                {/* Exact 1-star & 2-star threshold tick marks */}
                {[0, 1].map((idx) => {
                  const pct = Math.min(96, Math.round((hud.starThresholds[idx] / maxThreshold) * 100));
                  return (
                    <span
                      key={idx}
                      aria-hidden="true"
                      className="absolute top-0 bottom-0 w-0.5 bg-[#3c200b]/80"
                      style={{ left: `${pct}%` }}
                    />
                  );
                })}
              </div>
              <div className="flex items-center gap-0.5 shrink-0">
                {hud.starThresholds.map((th, idx) => (
                  <StarSvg key={idx} filled={hud.score >= th} size={13} />
                ))}
              </div>
            </div>

            {bestScore > 0 && (
              <span className="font-mono-num text-[11px] text-[#fde68a]/85 mt-0.5">
                最高 {bestScore.toLocaleString()}
              </span>
            )}
          </div>

          {/* Square Icon Utility Controls */}
          <div className="pointer-events-auto flex items-center gap-1 sm:gap-1.5">
            <button
              type="button"
              tabIndex={-1}
              onClick={handleUtilityClick(onToggleOverview)}
              aria-label="切换全景视野"
              title="切换全景视野 (V)"
              className="wood-btn-secondary w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center rounded-xl cursor-pointer"
            >
              <Eye className="w-4 h-4" />
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={handleUtilityClick(onToggleMute)}
              aria-label={muted ? '开启声音' : '静音'}
              title="音效开关 (M)"
              className="wood-btn-secondary w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center rounded-xl cursor-pointer"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={handleUtilityClick(onRestart)}
              aria-label="重置当前关卡"
              title="重置关卡 (R)"
              className="wood-btn-secondary w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center rounded-xl cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={handleUtilityClick(onPause)}
              aria-label="暂停游戏"
              title="暂停 (P / Esc)"
              className="wood-btn-primary w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center rounded-xl cursor-pointer"
            >
              <Pause className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Bottom Interactive Row: Tutorial Banner & Airborne Skill Trigger */}
      <div className="flex items-end justify-between gap-3">
        {tutorialCopy ? (
          <div className="pointer-events-auto wood-panel rounded-2xl px-4 py-2.5 max-w-md flex items-center justify-between gap-3 text-[#361904]">
            <div className="min-w-0">
              <div className="text-xs font-black text-[#9a3412]">{tutorialCopy.title}</div>
              <p className="text-xs sm:text-sm font-bold leading-snug">{tutorialCopy.body}</p>
            </div>
            <button
              type="button"
              tabIndex={-1}
              onClick={handleUtilityClick(onSkipTutorial)}
              className="px-2.5 py-1.5 rounded-lg bg-[#593317]/15 hover:bg-[#593317]/25 text-xs font-bold text-[#593317] whitespace-nowrap shrink-0 cursor-pointer"
            >
              跳过引导
            </button>
          </div>
        ) : (
          <div />
        )}

        {hud.activeBirdInFlight && !hud.activeBirdAbilityUsed && activeMeta && (
          <button
            type="button"
            tabIndex={-1}
            onClick={handleUtilityClick(onTriggerAbility)}
            className="pointer-events-auto wood-btn-primary flex items-center gap-2 px-4 py-2.5 rounded-2xl text-sm font-black whitespace-nowrap cursor-pointer"
          >
            <Sparkles className="w-4 h-4 text-[#b45309]" />
            <span>释放 {activeMeta.skillName} (Space)</span>
          </button>
        )}
      </div>
    </div>
  );
}
