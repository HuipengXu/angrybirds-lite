import type { User } from 'firebase/auth';
import {
  Calendar,
  Cloud,
  CloudOff,
  Map,
  Play,
  Rotate3d,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AngrySlingEmblem, StarSvg } from './GameIcons';

interface TitleOverlayProps {
  totalStars: number;
  maxStars: number;
  totalScore: number;
  muted: boolean;
  user: User | null;
  cloudSyncing: boolean;
  onStartPlay: () => void;
  onOpenLevels: () => void;
  onOpenDaily: () => void;
  onOpenBirds: () => void;
  onOpenLeaderboard: () => void;
  onToggleCloudAuth: () => void;
  onToggleMute: () => void;
}

export function TitleOverlay({
  totalStars,
  maxStars,
  totalScore,
  muted,
  user,
  cloudSyncing,
  onStartPlay,
  onOpenLevels,
  onOpenDaily,
  onOpenBirds,
  onOpenLeaderboard,
  onToggleCloudAuth,
  onToggleMute,
}: TitleOverlayProps) {
  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between pointer-events-none p-4 sm:p-6">
      {/* Top utility row: compact score summary on left, social/cloud/sound utilities on right */}
      <div className="flex items-start justify-between gap-3">
        <div className="pointer-events-auto flex items-center gap-3 px-3.5 py-2 rounded-2xl bg-[#3c200b]/85 border-2 border-[#7c461f] text-[#fff8e7] shadow-lg">
          <div className="flex items-center gap-1.5">
            <StarSvg filled size={20} />
            <span className="font-mono-num text-sm font-bold">
              {totalStars}/{maxStars}
            </span>
          </div>
          <span className="text-[#c08c5c]" aria-hidden="true">
            ·
          </span>
          <span className="font-mono-num text-sm font-bold text-[#fde047]">
            {totalScore.toLocaleString()} 分
          </span>
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenBirds}
            aria-label="打开 3D 小鸟模型图鉴"
            className="wood-btn-secondary flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-bold whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Rotate3d className="w-4 h-4 text-[#fbbf24]" />
            <span className="hidden sm:inline">3D图鉴</span>
          </button>

          <button
            type="button"
            onClick={onOpenLeaderboard}
            aria-label="打开排行榜"
            className="wood-btn-secondary flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-bold whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Trophy className="w-4 h-4 text-[#fde047]" />
            <span className="hidden sm:inline">排行榜</span>
          </button>

          <button
            type="button"
            onClick={onToggleCloudAuth}
            disabled={cloudSyncing}
            aria-label={user ? '管理云存档账号' : '登录 Google 同步云存档'}
            className="wood-btn-secondary flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-bold whitespace-nowrap shrink-0 cursor-pointer"
          >
            {user ? (
              <Cloud className="w-4 h-4 text-[#86efac]" />
            ) : (
              <CloudOff className="w-4 h-4 text-[#fed7aa]" />
            )}
            <span className="max-w-[110px] truncate">
              {cloudSyncing
                ? '同步中...'
                : user
                ? user.displayName || '已云同步'
                : '云存档登录'}
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? '开启声音' : '静音'}
            className="wood-btn-secondary w-10 h-10 flex items-center justify-center rounded-xl shrink-0 cursor-pointer"
          >
            {muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Center focal lockup positioned cleanly in the upper calm sky negative space */}
      <div className="flex flex-col items-center justify-start -mt-14 sm:-mt-24 gap-4">
        <div className="w-full flex justify-center px-2">
          <AngrySlingEmblem />
        </div>

        <div className="pointer-events-auto flex flex-col items-center gap-2.5 w-full max-w-xs sm:max-w-sm">
          <button
            type="button"
            data-start="true"
            onClick={onStartPlay}
            className="wood-btn-green w-full flex items-center justify-center gap-2.5 py-3.5 px-8 rounded-2xl text-xl sm:text-2xl font-display font-bold tracking-wide cursor-pointer whitespace-nowrap"
          >
            <Play className="w-6 h-6 fill-current" />
            <span>开始冒险</span>
          </button>

          <div className="grid grid-cols-2 gap-3 w-full">
            <button
              type="button"
              onClick={onOpenLevels}
              className="wood-btn-primary flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-base font-bold cursor-pointer whitespace-nowrap"
            >
              <Map className="w-4 h-4" />
              <span>关卡地图</span>
            </button>

            <button
              type="button"
              onClick={onOpenDaily}
              className="wood-btn-primary flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-base font-bold cursor-pointer whitespace-nowrap"
            >
              <Calendar className="w-4 h-4" />
              <span>每日挑战</span>
            </button>
          </div>
        </div>
      </div>

      {/* Bottom flat borderless control hint */}
      <div className="flex justify-center pb-1">
        <p className="text-xs sm:text-sm font-bold text-[#fffdf5] game-stroke-sm text-center tracking-wide">
          拖拽弹弓瞄准发射 · 飞行中点击或按 Space 触发小鸟技能 · 滚轮/双指缩放 · R 重置 · P 暂停
        </p>
      </div>
    </div>
  );
}
