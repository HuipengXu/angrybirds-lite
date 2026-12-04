import type { BirdType, MaterialType, PigType, ThemeType, Vec2Point } from './types';
import { PHYSICS_CONSTANTS } from './physicsLogic';
import type { ParticlePool } from './particles';
import { getBird3DSpriteBank, type Bird3DPose, type Bird3DSpriteMap } from './bird3dRig';

export interface RenderBlock {
  id: string;
  material: MaterialType;
  shape: 'box' | 'circle';
  x: number;
  y: number;
  width: number;
  height: number;
  angle: number;
  hp: number;
  maxHp: number;
  hitFlash: number;
}

export interface RenderPig {
  id: string;
  type: PigType;
  x: number;
  y: number;
  radius: number;
  angle: number;
  hp: number;
  maxHp: number;
  hitFlash: number;
  blinkPhase: number;
  alarmed: boolean;
}

export interface RenderBird {
  id: string;
  type: BirdType;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  angle: number;
  inFlight: boolean;
  abilityUsed: boolean;
  fuseTimer: number;
  squashX: number;
  squashY: number;
}

export interface CameraState {
  x: number;
  y: number;
  zoom: number;
  shakeX: number;
  shakeY: number;
}

export interface SceneRenderState {
  theme: ThemeType;
  time: number;
  camera: CameraState;
  blocks: RenderBlock[];
  pigs: RenderPig[];
  activeBirds: RenderBird[];
  slingshotBird: BirdType | null;
  slingshotPos: Vec2Point;
  slingshotHopProgress: number; // 0..1 smooth arc into fork
  isPulling: boolean;
  pullPowerRatio: number;
  waitingBirds: BirdType[];
  trajectoryPoints: Vec2Point[];
  previousTrail: Vec2Point[];
  particles: ParticlePool;
  blastFlash: number;
}

const BACKDROP_URLS: Record<ThemeType, string> = {
  meadow: '/src/assets/images/meadow_backdrop_1796355217334.jpg',
  sunset: '/src/assets/images/sunset_backdrop_1796355219578.jpg',
};

export class GameCanvasRenderer {
  private images: Partial<Record<ThemeType, HTMLImageElement>> = {};
  private loaded: Partial<Record<ThemeType, boolean>> = {};
  private bgCache: Partial<
    Record<ThemeType, { canvas: HTMLCanvasElement; w: number; h: number }>
  > = {};
  private bird3dSprites: Bird3DSpriteMap | null = null;
  private bird3dInitialized = false;

  constructor() {
    if (typeof Image !== 'undefined') {
      (['meadow', 'sunset'] as ThemeType[]).forEach((theme) => {
        const img = new Image();
        img.src = BACKDROP_URLS[theme];
        img.onload = () => {
          this.loaded[theme] = true;
          delete this.bgCache[theme];
        };
        this.images[theme] = img;
      });
    }
  }

  private ensure3dSprites(): Bird3DSpriteMap | null {
    if (!this.bird3dInitialized) {
      this.bird3dInitialized = true;
      this.bird3dSprites = getBird3DSpriteBank();
    }
    return this.bird3dSprites;
  }

  public getPixelsPerMeter(viewportW: number, viewportH: number, zoom: number): number {
    const baseFit = Math.min(viewportW / 34.0, viewportH / 16.5);
    return Math.max(18, baseFit * zoom);
  }

  public worldToScreen(
    wx: number,
    wy: number,
    viewportW: number,
    viewportH: number,
    cam: CameraState
  ): Vec2Point {
    const ppm = this.getPixelsPerMeter(viewportW, viewportH, cam.zoom);
    return {
      x: (wx - cam.x + cam.shakeX) * ppm + viewportW * 0.5,
      y: viewportH * 0.74 - (wy - cam.y + cam.shakeY) * ppm,
    };
  }

  public screenToWorld(
    sx: number,
    sy: number,
    viewportW: number,
    viewportH: number,
    cam: CameraState
  ): Vec2Point {
    const ppm = this.getPixelsPerMeter(viewportW, viewportH, cam.zoom);
    return {
      x: (sx - viewportW * 0.5) / ppm + cam.x - cam.shakeX,
      y: (viewportH * 0.74 - sy) / ppm + cam.y - cam.shakeY,
    };
  }

  public render(
    ctx: CanvasRenderingContext2D,
    viewportW: number,
    viewportH: number,
    state: SceneRenderState
  ): void {
    const { camera, theme, time } = state;
    const ppm = this.getPixelsPerMeter(viewportW, viewportH, camera.zoom);

    ctx.save();
    this.drawSkyAndBackdrop(ctx, viewportW, viewportH, theme, camera, time);

    const originX = viewportW * 0.5 + (-camera.x + camera.shakeX) * ppm;
    const originY = viewportH * 0.74 + (camera.y - camera.shakeY) * ppm;

    ctx.save();
    ctx.translate(originX, originY);
    ctx.scale(ppm, -ppm);

    this.drawGround(ctx, theme, camera, viewportW, ppm, time);
    this.drawContactShadows(ctx, state);
    this.drawSlingshotBack(ctx, state);
    this.drawAimTensionArc(ctx, state);
    this.drawPreviousTrail(ctx, state.previousTrail);
    this.drawTrajectory(ctx, state.trajectoryPoints, time);
    this.drawWaitingBirds(ctx, state.waitingBirds, time);

    // Box2D blocks
    for (const blk of state.blocks) {
      this.drawBlock(ctx, blk, time);
    }

    // Pigs
    for (const pig of state.pigs) {
      this.drawPig(ctx, pig, time);
    }

    // Loaded bird on slingshot (or smoothly hopping into fork!)
    if (state.slingshotBird) {
      const anchor = PHYSICS_CONSTANTS.SLINGSHOT_ANCHOR;
      const hop = state.slingshotHopProgress;
      let bx = state.slingshotPos.x;
      let by = state.slingshotPos.y;
      let sx = 1;
      let sy = 1;
      let angle = 0;

      if (hop < 1) {
        const startX = anchor.x - 1.9;
        const startY = 0.5;
        bx = startX + (anchor.x - startX) * hop;
        by = startY + (anchor.y - startY) * hop + Math.sin(hop * Math.PI) * 1.45;
        angle = (1 - hop) * -0.5;
        sx = 0.92 + Math.sin(hop * Math.PI) * 0.14;
        sy = 1.08 - Math.sin(hop * Math.PI) * 0.14;
      } else if (state.isPulling) {
        const dx = anchor.x - state.slingshotPos.x;
        const dy = anchor.y - state.slingshotPos.y;
        angle = Math.atan2(dy, dx) * 0.35;
        sx = 1 + state.pullPowerRatio * 0.12;
        sy = 1 - state.pullPowerRatio * 0.08;
      } else {
        // Gentle living breath idle
        const breath = Math.sin(time * 3.1) * 0.03;
        sx = 1 + breath;
        sy = 1 - breath;
      }

      this.drawBirdSprite(
        ctx,
        state.slingshotBird,
        bx,
        by,
        angle,
        false,
        false,
        0,
        sx,
        sy,
        state.isPulling,
        time
      );
    }

    // Front slingshot fork & elastic band OVER loaded bird
    this.drawSlingshotFront(ctx, state);

    // Active In-Flight Birds + subtle motion streaks
    for (const bird of state.activeBirds) {
      this.drawBirdMotionWake(ctx, bird);
      this.drawBirdSprite(
        ctx,
        bird.type,
        bird.x,
        bird.y,
        bird.angle,
        bird.inFlight,
        bird.abilityUsed,
        bird.fuseTimer,
        bird.squashX,
        bird.squashY,
        false,
        time
      );
    }

    // Shockwaves & Pooled Particles
    this.drawShockwaves(ctx, state.particles);
    this.drawParticles(ctx, state.particles);

    ctx.restore();

    // Subtle sunlit ambient pollen motes in screen space
    this.drawAmbientMotes(ctx, viewportW, viewportH, theme, time);

    // Explosion screen-edge warm impact flash
    if (state.blastFlash > 0.01) {
      ctx.fillStyle = `rgba(255, 244, 214, ${Math.min(0.32, state.blastFlash * 0.35)})`;
      ctx.fillRect(0, 0, viewportW, viewportH);
    }

    // Crisp upright floating score popups
    this.drawScoreFloaters(ctx, state.particles, viewportW, viewportH, camera);

    ctx.restore();
  }

  private getScaledBackdrop(
    theme: ThemeType,
    w: number,
    h: number
  ): HTMLCanvasElement | null {
    const img = this.images[theme];
    if (!img || !this.loaded[theme] || img.naturalWidth === 0) return null;

    const targetW = Math.ceil(w * 1.16);
    const scale = Math.max(targetW / img.naturalWidth, (h * 1.02) / img.naturalHeight);
    const drawW = Math.ceil(img.naturalWidth * scale);
    const drawH = Math.ceil(img.naturalHeight * scale);

    const existing = this.bgCache[theme];
    if (existing && existing.w === drawW && existing.h === drawH) {
      return existing.canvas;
    }

    const off = document.createElement('canvas');
    off.width = drawW;
    off.height = drawH;
    const octx = off.getContext('2d');
    if (!octx) return null;
    octx.drawImage(img, 0, 0, drawW, drawH);

    // Bake warm sunlit corner glow once onto the offscreen backdrop cache
    const sunGrad = octx.createRadialGradient(
      drawW * 0.84,
      drawH * 0.14,
      10,
      drawW * 0.84,
      drawH * 0.14,
      Math.max(drawW, drawH) * 0.42
    );
    if (theme === 'sunset') {
      sunGrad.addColorStop(0, 'rgba(255, 224, 150, 0.28)');
      sunGrad.addColorStop(1, 'rgba(255, 180, 100, 0)');
    } else {
      sunGrad.addColorStop(0, 'rgba(255, 252, 220, 0.22)');
      sunGrad.addColorStop(1, 'rgba(255, 252, 220, 0)');
    }
    octx.fillStyle = sunGrad;
    octx.fillRect(0, 0, drawW, drawH);

    this.bgCache[theme] = { canvas: off, w: drawW, h: drawH };
    return off;
  }

  private drawSkyAndBackdrop(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    theme: ThemeType,
    cam: CameraState,
    time: number
  ): void {
    const cached = this.getScaledBackdrop(theme, w, h);
    if (cached) {
      const parallax = ((cam.x - 18) / 36) * (cached.width - w) * 0.45;
      const drawX = Math.round((w - cached.width) * 0.5 - parallax);
      const drawY = Math.round(h - cached.height);
      ctx.drawImage(cached, drawX, drawY);
    } else {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      if (theme === 'sunset') {
        grad.addColorStop(0, '#f59e6c');
        grad.addColorStop(0.5, '#fcd5a5');
        grad.addColorStop(1, '#9a4d2c');
      } else {
        grad.addColorStop(0, '#38bdf8');
        grad.addColorStop(0.55, '#bae6fd');
        grad.addColorStop(1, '#4ade80');
      }
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    }

    // Subtle drifting animated clouds
    ctx.save();
    ctx.fillStyle =
      theme === 'sunset' ? 'rgba(255, 237, 213, 0.26)' : 'rgba(255, 255, 255, 0.34)';
    for (let i = 0; i < 3; i++) {
      const speed = 6.5 + i * 3.2;
      const cx =
        (((time * speed + i * 440 - cam.x * 5) % (w + 300)) + (w + 300)) % (w + 300) -
        150;
      const cy = 58 + i * 36;
      const r = 22 + (i % 2) * 9;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.arc(cx + r * 0.9, cy - 6, r * 0.8, 0, Math.PI * 2);
      ctx.arc(cx + r * 1.6, cy + 2, r * 0.65, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawAmbientMotes(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    theme: ThemeType,
    time: number
  ): void {
    ctx.save();
    ctx.fillStyle =
      theme === 'sunset' ? 'rgba(254, 240, 138, 0.45)' : 'rgba(255, 255, 240, 0.5)';
    for (let i = 0; i < 10; i++) {
      const x = ((time * (14 + (i % 4) * 5) + i * 173) % (w + 40)) - 20;
      const y = h * 0.25 + ((i * 79) % (h * 0.52)) + Math.sin(time * 1.4 + i) * 14;
      const r = 1.4 + (i % 3) * 0.7;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawGround(
    ctx: CanvasRenderingContext2D,
    theme: ThemeType,
    cam: CameraState,
    viewportW: number,
    ppm: number,
    time: number
  ): void {
    const leftX = cam.x - viewportW / ppm - 8;
    const rightX = cam.x + viewportW / ppm + 8;
    const width = rightX - leftX;

    // Deep earth fill below y = 0 (tall enough for ultra-tall portrait mobile displays)
    ctx.fillStyle = theme === 'sunset' ? '#6b3a1e' : '#5b391e';
    ctx.fillRect(leftX, -26, width, 26);

    // Rich dark soil strata
    ctx.fillStyle = theme === 'sunset' ? '#4d2712' : '#432712';
    ctx.fillRect(leftX, -26, width, 24.1);

    // Soft bevel shadow under turf overhang
    ctx.fillStyle = 'rgba(20, 10, 4, 0.28)';
    ctx.fillRect(leftX, -0.68, width, 0.25);

    // Lush layered grass turf strip
    ctx.fillStyle = theme === 'sunset' ? '#b45309' : '#318a1d';
    ctx.fillRect(leftX, -0.48, width, 0.52);

    ctx.fillStyle = theme === 'sunset' ? '#d97706' : '#56c732';
    ctx.fillRect(leftX, -0.18, width, 0.23);

    // Sunlit grass top edge highlight
    ctx.fillStyle = theme === 'sunset' ? '#fbbf24' : '#8ce352';
    ctx.fillRect(leftX, -0.02, width, 0.06);

    // Crisp ground horizon outline
    ctx.strokeStyle = theme === 'sunset' ? '#451a03' : '#184210';
    ctx.lineWidth = 0.075;
    ctx.beginPath();
    ctx.moveTo(leftX, 0.03);
    ctx.lineTo(rightX, 0.03);
    ctx.stroke();

    // Swaying grass blades, meadow wildflowers & buried soil pebbles
    const startTile = Math.floor(leftX / 2) * 2;
    const sway = Math.sin(time * 2.2) * 0.06;
    for (let gx = startTile; gx < rightX; gx += 2.1) {
      // Swaying dual grass tuft
      ctx.fillStyle = theme === 'sunset' ? '#92400e' : '#2a7519';
      ctx.beginPath();
      ctx.moveTo(gx, 0.02);
      ctx.lineTo(gx + 0.11 + sway, 0.32);
      ctx.lineTo(gx + 0.24, 0.02);
      ctx.fill();

      ctx.fillStyle = theme === 'sunset' ? '#d97706' : '#52bf2e';
      ctx.beginPath();
      ctx.moveTo(gx + 0.16, 0.02);
      ctx.lineTo(gx + 0.28 + sway * 1.2, 0.24);
      ctx.lineTo(gx + 0.38, 0.02);
      ctx.fill();

      // Tiny meadow wildflower accents (avoid cluttered fortress zone)
      if (theme === 'meadow' && (Math.abs(gx) % 6.3) < 2.2 && (gx < 18 || gx > 35)) {
        ctx.fillStyle = Math.floor(Math.abs(gx)) % 2 === 0 ? '#fef08a' : '#fff7ed';
        ctx.beginPath();
        ctx.arc(gx + 0.22 + sway, 0.34, 0.08, 0, Math.PI * 2);
        ctx.fill();
      }

      // Soil stones at varied depths
      ctx.fillStyle = 'rgba(255, 224, 185, 0.11)';
      ctx.beginPath();
      ctx.ellipse(gx + 0.85, -1.05, 0.32, 0.15, 0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(20, 10, 4, 0.16)';
      ctx.beginPath();
      ctx.ellipse(gx + 1.65, -1.7, 0.24, 0.11, -0.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Slingshot earthen hill mound with soft highlight
    ctx.fillStyle = theme === 'sunset' ? '#92400e' : '#2f821b';
    ctx.strokeStyle = theme === 'sunset' ? '#451a03' : '#184210';
    ctx.lineWidth = 0.06;
    ctx.beginPath();
    ctx.ellipse(PHYSICS_CONSTANTS.SLINGSHOT_ANCHOR.x, -0.04, 2.0, 0.44, 0, 0, Math.PI);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = theme === 'sunset' ? '#d97706' : '#56c732';
    ctx.beginPath();
    ctx.ellipse(PHYSICS_CONSTANTS.SLINGSHOT_ANCHOR.x, 0.12, 1.35, 0.16, 0, 0, Math.PI);
    ctx.fill();
  }

  private drawContactShadows(ctx: CanvasRenderingContext2D, state: SceneRenderState): void {
    ctx.save();
    ctx.fillStyle = 'rgba(18, 12, 6, 0.28)';

    // Slingshot base shadow
    ctx.beginPath();
    ctx.ellipse(PHYSICS_CONSTANTS.SLINGSHOT_ANCHOR.x, 0.04, 0.72, 0.13, 0, 0, Math.PI * 2);
    ctx.fill();

    // Waiting birds ground shadows
    for (let i = 0; i < state.waitingBirds.length; i++) {
      const bx = PHYSICS_CONSTANTS.SLINGSHOT_ANCHOR.x - 1.9 - i * 1.25;
      ctx.beginPath();
      ctx.ellipse(bx, 0.03, 0.42, 0.09, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Ground-near blocks & pigs shadows
    for (const blk of state.blocks) {
      if (blk.y - blk.height * 0.5 < 1.1) {
        const proximity = Math.max(0.15, 1 - Math.max(0, blk.y - blk.height * 0.5));
        ctx.fillStyle = `rgba(18, 12, 6, ${0.26 * proximity})`;
        ctx.beginPath();
        ctx.ellipse(blk.x, 0.03, Math.max(0.32, blk.width * 0.52), 0.1, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    for (const pig of state.pigs) {
      if (pig.y - pig.radius < 1.1) {
        ctx.fillStyle = 'rgba(18, 12, 6, 0.28)';
        ctx.beginPath();
        ctx.ellipse(pig.x, 0.03, pig.radius * 0.88, 0.1, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  private drawAimTensionArc(ctx: CanvasRenderingContext2D, state: SceneRenderState): void {
    if (!state.isPulling || !state.slingshotBird || state.pullPowerRatio < 0.12) return;
    const a = PHYSICS_CONSTANTS.SLINGSHOT_ANCHOR;
    const dx = a.x - state.slingshotPos.x;
    const dy = a.y - state.slingshotPos.y;
    const angle = Math.atan2(dy, dx);
    const ratio = state.pullPowerRatio;

    ctx.save();
    // Subtle translucent range circle around anchor
    ctx.strokeStyle = 'rgba(255, 253, 240, 0.22)';
    ctx.lineWidth = 0.06;
    ctx.setLineDash([0.16, 0.16]);
    ctx.beginPath();
    ctx.arc(a.x, a.y, PHYSICS_CONSTANTS.MAX_PULL_RADIUS, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Colored tension arc showing launch power & direction
    const arcColor =
      ratio > 0.82 ? '#ef4444' : ratio > 0.5 ? '#f59e0b' : '#fef08a';
    ctx.strokeStyle = arcColor;
    ctx.lineWidth = 0.13;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(a.x, a.y, 1.15, angle - 0.42 * ratio, angle + 0.42 * ratio);
    ctx.stroke();

    ctx.restore();
  }

  private drawSlingshotBack(ctx: CanvasRenderingContext2D, state: SceneRenderState): void {
    const a = PHYSICS_CONSTANTS.SLINGSHOT_ANCHOR;
    const baseX = a.x;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Back fork prong
    ctx.strokeStyle = '#2d1607';
    ctx.lineWidth = 0.48;
    ctx.beginPath();
    ctx.moveTo(baseX, 0.1);
    ctx.lineTo(baseX, 1.85);
    ctx.lineTo(baseX + 0.44, a.y + 0.1);
    ctx.stroke();

    ctx.strokeStyle = '#733f1b';
    ctx.lineWidth = 0.32;
    ctx.beginPath();
    ctx.moveTo(baseX, 0.15);
    ctx.lineTo(baseX, 1.85);
    ctx.lineTo(baseX + 0.44, a.y + 0.1);
    ctx.stroke();

    // Back elastic band (only attached once bird finishes hop-in)
    if (state.slingshotBird && state.slingshotHopProgress >= 0.99) {
      const pullDist = Math.hypot(
        state.slingshotPos.x - a.x,
        state.slingshotPos.y - a.y
      );
      const bandThickness = Math.max(0.11, 0.22 - pullDist * 0.035);
      ctx.strokeStyle = '#2d1607';
      ctx.lineWidth = bandThickness + 0.08;
      ctx.beginPath();
      ctx.moveTo(baseX + 0.42, a.y + 0.02);
      ctx.lineTo(state.slingshotPos.x, state.slingshotPos.y);
      ctx.stroke();

      ctx.strokeStyle = '#5c2d16';
      ctx.lineWidth = bandThickness;
      ctx.beginPath();
      ctx.moveTo(baseX + 0.42, a.y + 0.02);
      ctx.lineTo(state.slingshotPos.x, state.slingshotPos.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawSlingshotFront(ctx: CanvasRenderingContext2D, state: SceneRenderState): void {
    const a = PHYSICS_CONSTANTS.SLINGSHOT_ANCHOR;
    const baseX = a.x;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (state.slingshotBird && state.slingshotHopProgress >= 0.99) {
      const pullDist = Math.hypot(
        state.slingshotPos.x - a.x,
        state.slingshotPos.y - a.y
      );
      const bandThickness = Math.max(0.11, 0.22 - pullDist * 0.035);

      const dirX = state.slingshotPos.x - a.x;
      const dirY = state.slingshotPos.y - a.y;
      const len = Math.hypot(dirX, dirY) || 1;
      const pouchX = state.slingshotPos.x + (dirX / len) * 0.34;
      const pouchY = state.slingshotPos.y + (dirY / len) * 0.34;

      ctx.strokeStyle = '#2d1607';
      ctx.lineWidth = bandThickness + 0.08;
      ctx.beginPath();
      ctx.moveTo(baseX - 0.36, a.y + 0.04);
      ctx.lineTo(pouchX, pouchY);
      ctx.stroke();

      ctx.strokeStyle = '#7c3c1d';
      ctx.lineWidth = bandThickness;
      ctx.beginPath();
      ctx.moveTo(baseX - 0.36, a.y + 0.04);
      ctx.lineTo(pouchX, pouchY);
      ctx.stroke();

      // Subtle highlight along stretched rubber band
      ctx.strokeStyle = 'rgba(255, 214, 170, 0.28)';
      ctx.lineWidth = bandThickness * 0.3;
      ctx.beginPath();
      ctx.moveTo(baseX - 0.36, a.y + 0.07);
      ctx.lineTo(pouchX, pouchY + 0.03);
      ctx.stroke();

      // Stitched leather pouch
      ctx.fillStyle = '#4a210f';
      ctx.strokeStyle = '#230f06';
      ctx.lineWidth = 0.06;
      ctx.beginPath();
      ctx.arc(pouchX, pouchY, 0.23, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Front wooden fork prong
    ctx.strokeStyle = '#2d1607';
    ctx.lineWidth = 0.5;
    ctx.beginPath();
    ctx.moveTo(baseX, 0.1);
    ctx.lineTo(baseX, 1.85);
    ctx.lineTo(baseX - 0.38, a.y + 0.12);
    ctx.stroke();

    ctx.strokeStyle = '#a8642f';
    ctx.lineWidth = 0.33;
    ctx.beginPath();
    ctx.moveTo(baseX, 0.16);
    ctx.lineTo(baseX, 1.85);
    ctx.lineTo(baseX - 0.38, a.y + 0.12);
    ctx.stroke();

    // Warm sunlit wood highlight
    ctx.strokeStyle = 'rgba(255, 230, 185, 0.42)';
    ctx.lineWidth = 0.09;
    ctx.beginPath();
    ctx.moveTo(baseX - 0.08, 0.35);
    ctx.lineTo(baseX - 0.08, 1.75);
    ctx.lineTo(baseX - 0.42, a.y + 0.02);
    ctx.stroke();

    // Decorative rope binding at fork Y-junction
    ctx.strokeStyle = '#d4a373';
    ctx.lineWidth = 0.09;
    ctx.beginPath();
    ctx.moveTo(baseX - 0.18, 1.56);
    ctx.lineTo(baseX + 0.18, 1.62);
    ctx.moveTo(baseX - 0.18, 1.72);
    ctx.lineTo(baseX + 0.18, 1.78);
    ctx.stroke();

    ctx.restore();
  }

  private drawPreviousTrail(ctx: CanvasRenderingContext2D, trail: Vec2Point[]): void {
    if (trail.length === 0) return;
    ctx.save();
    for (let i = 0; i < trail.length; i++) {
      const pt = trail[i];
      const r = i % 3 === 0 ? 0.12 : 0.07;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.52)';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawTrajectory(
    ctx: CanvasRenderingContext2D,
    pts: Vec2Point[],
    time: number
  ): void {
    if (pts.length === 0) return;
    ctx.save();
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const t = i / pts.length;
      const pulse = 1 + Math.sin(time * 8 - i * 0.45) * 0.08;
      const alpha = Math.max(0.18, 0.98 - t * 0.78);
      const radius = Math.max(0.085, (0.22 - t * 0.115) * pulse);
      ctx.fillStyle = `rgba(255, 253, 240, ${alpha})`;
      ctx.strokeStyle = `rgba(43, 24, 11, ${alpha * 0.85})`;
      ctx.lineWidth = 0.055;
      ctx.beginPath();
      ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawWaitingBirds(
    ctx: CanvasRenderingContext2D,
    waiting: BirdType[],
    time: number
  ): void {
    for (let i = 0; i < waiting.length; i++) {
      const bType = waiting[i];
      const bx = PHYSICS_CONSTANTS.SLINGSHOT_ANCHOR.x - 1.9 - i * 1.25;
      const hopPhase = Math.max(0, Math.sin(time * 3.4 + i * 1.7));
      const hopY = hopPhase > 0.72 ? (hopPhase - 0.72) * 1.35 : 0;
      const radius = bType === 'blue' ? 0.36 : bType === 'black' ? 0.54 : 0.45;
      const squashX = hopY > 0.02 ? 0.92 : 1;
      const squashY = hopY > 0.02 ? 1.1 : 1;
      this.drawBirdSprite(
        ctx,
        bType,
        bx,
        radius + hopY,
        0,
        false,
        false,
        0,
        squashX,
        squashY,
        false,
        time + i * 1.1
      );
    }
  }

  private drawBirdMotionWake(ctx: CanvasRenderingContext2D, bird: RenderBird): void {
    if (!bird.inFlight) return;
    const speed = Math.hypot(bird.vx, bird.vy);
    if (speed < 10) return;

    ctx.save();
    ctx.translate(bird.x, bird.y);
    ctx.rotate(Math.atan2(bird.vy, bird.vx));
    const len = Math.min(2.4, (speed - 8) * 0.11);
    const alpha = Math.min(0.65, (speed - 10) * 0.045);

    ctx.strokeStyle =
      bird.type === 'yellow' && bird.abilityUsed
        ? `rgba(254, 240, 138, ${alpha * 1.2})`
        : `rgba(255, 255, 255, ${alpha})`;
    ctx.lineWidth = bird.type === 'yellow' && bird.abilityUsed ? 0.11 : 0.06;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-bird.radius * 1.1, 0.22);
    ctx.lineTo(-bird.radius * 1.1 - len, 0.22);
    ctx.moveTo(-bird.radius * 1.2, -0.18);
    ctx.lineTo(-bird.radius * 1.2 - len * 1.15, -0.18);
    ctx.stroke();
    ctx.restore();
  }

  private drawBlock(ctx: CanvasRenderingContext2D, blk: RenderBlock, time: number): void {
    ctx.save();
    ctx.translate(blk.x, blk.y);
    ctx.rotate(blk.angle);

    const dmgRatio = 1 - Math.max(0, blk.hp) / blk.maxHp;

    if (blk.shape === 'circle') {
      const r = blk.width * 0.5;
      ctx.fillStyle = blk.hitFlash > 0 ? '#f5f5f4' : '#78716c';
      ctx.strokeStyle = '#292524';
      ctx.lineWidth = 0.085;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Sunlit upper crescent + deep lower shade for spherical 3D volume
      if (blk.hitFlash <= 0) {
        ctx.fillStyle = '#a8a29e';
        ctx.beginPath();
        ctx.arc(-r * 0.16, r * 0.18, r * 0.68, 0, Math.PI * 2);
        ctx.fill();
      }

      // Chiseled granite craters
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.beginPath();
      ctx.arc(-r * 0.28, r * 0.28, r * 0.24, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.beginPath();
      ctx.arc(r * 0.25, -r * 0.22, r * 0.22, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    const hw = blk.width * 0.5;
    const hh = blk.height * 0.5;

    if (blk.material === 'wood') {
      ctx.fillStyle = blk.hitFlash > 0 ? '#fffbeb' : '#d88832';
      ctx.fillRect(-hw, -hh, blk.width, blk.height);

      // Rich warm upper tone & deeper bottom plank shade (zero per-frame gradient alloc)
      if (blk.hitFlash <= 0) {
        ctx.fillStyle = '#e59f4d';
        ctx.fillRect(-hw, 0, blk.width, hh);
        ctx.fillStyle = '#b96920';
        ctx.fillRect(-hw, -hh, blk.width, hh * 0.42);
      }

      // Top sunlight bevel & bottom inner shadow
      ctx.fillStyle = 'rgba(255, 240, 200, 0.42)';
      ctx.fillRect(-hw + 0.04, hh - 0.1, blk.width - 0.08, 0.07);
      ctx.fillStyle = 'rgba(66, 28, 4, 0.26)';
      ctx.fillRect(-hw + 0.04, -hh + 0.03, blk.width - 0.08, 0.07);

      // Dual woodgrain lines
      ctx.strokeStyle = 'rgba(84, 38, 10, 0.32)';
      ctx.lineWidth = 0.036;
      ctx.beginPath();
      if (blk.width >= blk.height) {
        ctx.moveTo(-hw + 0.12, hh * 0.3);
        ctx.lineTo(hw - 0.12, hh * 0.3);
        ctx.moveTo(-hw + 0.18, -hh * 0.28);
        ctx.lineTo(hw - 0.18, -hh * 0.28);
      } else {
        ctx.moveTo(-hw * 0.26, -hh + 0.12);
        ctx.lineTo(-hw * 0.26, hh - 0.12);
        ctx.moveTo(hw * 0.28, -hh + 0.18);
        ctx.lineTo(hw * 0.28, hh - 0.18);
      }
      ctx.stroke();

      // Corner carpentry nail rivets on larger planks
      if (Math.max(blk.width, blk.height) >= 1.5) {
        ctx.fillStyle = '#4a2409';
        const nx = Math.max(0.08, hw - 0.15);
        const ny = Math.max(0.08, hh - 0.15);
        ctx.beginPath();
        ctx.arc(-nx, ny, 0.042, 0, Math.PI * 2);
        ctx.arc(nx, -ny, 0.042, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.strokeStyle = '#452007';
      ctx.lineWidth = 0.075;
      ctx.strokeRect(-hw, -hh, blk.width, blk.height);
    } else if (blk.material === 'ice') {
      ctx.fillStyle = blk.hitFlash > 0 ? '#ffffff' : 'rgba(135, 214, 252, 0.86)';
      ctx.fillRect(-hw, -hh, blk.width, blk.height);

      if (blk.hitFlash <= 0) {
        ctx.fillStyle = 'rgba(224, 246, 255, 0.45)';
        ctx.fillRect(-hw, 0, blk.width, hh);
        ctx.fillStyle = 'rgba(56, 182, 240, 0.35)';
        ctx.fillRect(-hw, -hh, blk.width, hh * 0.48);
      }

      // Diagonal specular crystal reflection bands
      ctx.fillStyle = 'rgba(255, 255, 255, 0.56)';
      ctx.beginPath();
      ctx.moveTo(-hw + 0.07, hh - 0.07);
      ctx.lineTo(-hw + Math.min(blk.width * 0.62, 0.72), hh - 0.07);
      ctx.lineTo(-hw + 0.07, hh - Math.min(blk.height * 0.62, 0.72));
      ctx.closePath();
      ctx.fill();

      // Inner crystal frost border
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
      ctx.lineWidth = 0.04;
      ctx.strokeRect(-hw + 0.06, -hh + 0.06, blk.width - 0.12, blk.height - 0.12);

      ctx.strokeStyle = '#0369a1';
      ctx.lineWidth = 0.07;
      ctx.strokeRect(-hw, -hh, blk.width, blk.height);
    } else if (blk.material === 'stone') {
      ctx.fillStyle = blk.hitFlash > 0 ? '#f8fafc' : '#808e9e';
      ctx.fillRect(-hw, -hh, blk.width, blk.height);

      if (blk.hitFlash <= 0) {
        ctx.fillStyle = '#9aa8b8';
        ctx.fillRect(-hw, 0, blk.width, hh);
        ctx.fillStyle = '#606d7d';
        ctx.fillRect(-hw, -hh, blk.width, hh * 0.42);
      }

      // Chiseled 3D masonry bevels
      ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
      ctx.fillRect(-hw + 0.05, hh - 0.12, blk.width - 0.1, 0.08);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
      ctx.fillRect(-hw + 0.05, -hh + 0.04, blk.width - 0.1, 0.09);

      // Mortar seam on long stone slabs
      if (blk.width > 2.4) {
        ctx.strokeStyle = 'rgba(30, 41, 59, 0.35)';
        ctx.lineWidth = 0.045;
        ctx.beginPath();
        ctx.moveTo(-hw * 0.33, -hh + 0.05);
        ctx.lineTo(-hw * 0.33, hh - 0.05);
        ctx.moveTo(hw * 0.33, -hh + 0.05);
        ctx.lineTo(hw * 0.33, hh - 0.05);
        ctx.stroke();
      }

      ctx.strokeStyle = '#1f2937';
      ctx.lineWidth = 0.08;
      ctx.strokeRect(-hw, -hh, blk.width, blk.height);
    } else if (blk.material === 'tnt') {
      const pulse = dmgRatio > 0.15 ? 0.5 + 0.5 * Math.sin(time * 16) : 0;
      ctx.fillStyle =
        blk.hitFlash > 0 ? '#ffffff' : pulse > 0.5 ? '#ef4444' : '#dc2626';
      ctx.fillRect(-hw, -hh, blk.width, blk.height);

      // Oak framing planks top & bottom
      ctx.fillStyle = '#c2782d';
      ctx.fillRect(-hw, hh - 0.19, blk.width, 0.19);
      ctx.fillRect(-hw, -hh, blk.width, 0.19);

      // Cream center label strip
      ctx.fillStyle = '#fef3c7';
      ctx.fillRect(-hw + 0.08, -0.23, blk.width - 0.16, 0.46);

      // Corner metal rivets
      ctx.fillStyle = '#451a03';
      for (const sx of [-hw + 0.12, hw - 0.12]) {
        for (const sy of [-hh + 0.09, hh - 0.09]) {
          ctx.beginPath();
          ctx.arc(sx, sy, 0.045, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Crisp upright TNT stencil
      ctx.save();
      ctx.scale(1, -1);
      ctx.fillStyle = '#991b1b';
      ctx.font = '900 0.34px Fredoka, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('TNT', 0, 0.01);
      ctx.restore();

      ctx.strokeStyle = '#450a0a';
      ctx.lineWidth = 0.085;
      ctx.strokeRect(-hw, -hh, blk.width, blk.height);
    }

    // Progressive crack overlay on damaged blocks
    if (dmgRatio > 0.28) {
      ctx.strokeStyle =
        blk.material === 'ice' ? 'rgba(255,255,255,0.92)' : 'rgba(28, 16, 7, 0.78)';
      ctx.lineWidth = 0.055;
      ctx.beginPath();
      ctx.moveTo(-hw * 0.45, hh * 0.35);
      ctx.lineTo(-0.04, 0.05);
      ctx.lineTo(hw * 0.42, -hh * 0.3);
      if (dmgRatio > 0.6) {
        ctx.moveTo(-0.04, 0.05);
        ctx.lineTo(-hw * 0.28, -hh * 0.46);
        ctx.moveTo(0.08, 0.02);
        ctx.lineTo(hw * 0.38, hh * 0.38);
      }
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawPig(ctx: CanvasRenderingContext2D, pig: RenderPig, time: number): void {
    const r = pig.radius;
    const damaged = pig.hp < pig.maxHp * 0.62;
    const critical = pig.hp < pig.maxHp * 0.34;
    const blinking = Math.sin(time * 2.1 + pig.blinkPhase) > 0.96;

    ctx.save();
    ctx.translate(pig.x, pig.y);
    ctx.rotate(pig.angle);

    // Subtle idle breathing pulse
    const breath = 1 + Math.sin(time * 2.8 + pig.blinkPhase) * 0.02;
    ctx.scale(breath, 2 - breath);

    // Ears
    ctx.fillStyle = pig.hitFlash > 0 ? '#ffffff' : '#65c428';
    ctx.strokeStyle = '#1d4009';
    ctx.lineWidth = 0.07;
    ctx.beginPath();
    ctx.arc(-r * 0.72, r * 0.68, r * 0.26, 0, Math.PI * 2);
    ctx.arc(r * 0.72, r * 0.68, r * 0.26, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Inner pink/dark ear hollow
    ctx.fillStyle = '#3f8a15';
    ctx.beginPath();
    ctx.arc(-r * 0.72, r * 0.68, r * 0.12, 0, Math.PI * 2);
    ctx.arc(r * 0.72, r * 0.68, r * 0.12, 0, Math.PI * 2);
    ctx.fill();

    // Main spherical shaded green body
    const bodyGrad = ctx.createRadialGradient(-r * 0.25, r * 0.35, r * 0.1, 0, 0, r);
    bodyGrad.addColorStop(0, pig.hitFlash > 0 ? '#ffffff' : '#a3f54c');
    bodyGrad.addColorStop(0.65, pig.hitFlash > 0 ? '#f7fee7' : '#7ae032');
    bodyGrad.addColorStop(1, '#4ca616');
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Glossy highlight sheen
    ctx.fillStyle = 'rgba(240, 255, 200, 0.5)';
    ctx.beginPath();
    ctx.ellipse(-r * 0.28, r * 0.4, r * 0.34, r * 0.18, -0.35, 0, Math.PI * 2);
    ctx.fill();

    // Eyes
    const eyeY = r * 0.14;
    const eyeOffX = r * 0.44;
    if (blinking && !pig.alarmed) {
      ctx.strokeStyle = '#1d4009';
      ctx.lineWidth = 0.06;
      ctx.beginPath();
      ctx.moveTo(-eyeOffX - 0.12, eyeY);
      ctx.lineTo(-eyeOffX + 0.12, eyeY);
      ctx.moveTo(eyeOffX - 0.12, eyeY);
      ctx.lineTo(eyeOffX + 0.12, eyeY);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#1d4009';
      ctx.lineWidth = 0.05;
      ctx.beginPath();
      ctx.arc(-eyeOffX, eyeY, r * 0.24, 0, Math.PI * 2);
      ctx.arc(eyeOffX, eyeY, r * 0.24, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#111827';
      const pupilR = pig.alarmed ? r * 0.075 : r * 0.11;
      ctx.beginPath();
      ctx.arc(-eyeOffX - 0.03, eyeY, pupilR, 0, Math.PI * 2);
      ctx.arc(eyeOffX - 0.03, eyeY, pupilR, 0, Math.PI * 2);
      ctx.fill();

      // Tiny eye catchlight
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(-eyeOffX - 0.06, eyeY + 0.04, r * 0.035, 0, Math.PI * 2);
      ctx.arc(eyeOffX - 0.06, eyeY + 0.04, r * 0.035, 0, Math.PI * 2);
      ctx.fill();
    }

    // Panic sweat drop when bird is incoming!
    if (pig.alarmed) {
      ctx.fillStyle = '#38bdf8';
      ctx.strokeStyle = '#0369a1';
      ctx.lineWidth = 0.035;
      ctx.beginPath();
      ctx.moveTo(r * 0.85, r * 0.35);
      ctx.quadraticCurveTo(r * 1.02, r * 0.12, r * 0.85, r * 0.05);
      ctx.quadraticCurveTo(r * 0.68, r * 0.12, r * 0.85, r * 0.35);
      ctx.fill();
      ctx.stroke();
    }

    // Bruise + band-aid when damaged
    if (damaged) {
      ctx.fillStyle = 'rgba(126, 34, 206, 0.38)';
      ctx.beginPath();
      ctx.arc(eyeOffX, eyeY, r * 0.28, 0, Math.PI * 2);
      ctx.fill();
    }
    if (critical) {
      ctx.save();
      ctx.translate(-r * 0.35, r * 0.56);
      ctx.rotate(-0.35);
      ctx.fillStyle = '#fde68a';
      ctx.strokeStyle = '#92400e';
      ctx.lineWidth = 0.035;
      ctx.fillRect(-0.18, -0.07, 0.36, 0.14);
      ctx.strokeRect(-0.18, -0.07, 0.36, 0.14);
      ctx.restore();
    }

    // Snout
    ctx.fillStyle = '#9cf542';
    ctx.strokeStyle = '#1d4009';
    ctx.lineWidth = 0.06;
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.08, r * 0.38, r * 0.28, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#1a3808';
    ctx.beginPath();
    ctx.ellipse(-r * 0.13, -r * 0.08, r * 0.075, r * 0.11, 0, 0, Math.PI * 2);
    ctx.ellipse(r * 0.13, -r * 0.08, r * 0.075, r * 0.11, 0, 0, Math.PI * 2);
    ctx.fill();

    // Mouth
    if (pig.alarmed || critical) {
      ctx.fillStyle = '#3f0e0e';
      ctx.beginPath();
      ctx.arc(0, -r * 0.52, r * 0.16, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.strokeStyle = '#1d4009';
      ctx.lineWidth = 0.05;
      ctx.beginPath();
      ctx.arc(0, -r * 0.42, r * 0.22, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    }

    // Corporal Steel Helmet
    if (pig.type === 'helmet') {
      ctx.fillStyle = '#64748b';
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 0.07;
      ctx.beginPath();
      ctx.arc(0, r * 0.12, r * 1.04, 0.14, Math.PI - 0.14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.38)';
      ctx.beginPath();
      ctx.ellipse(-r * 0.32, r * 0.66, r * 0.3, r * 0.13, 0.4, 0, Math.PI * 2);
      ctx.fill();
    }

    // King Pig Jeweled Crown
    if (pig.type === 'king') {
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = '#713f12';
      ctx.lineWidth = 0.065;
      ctx.beginPath();
      ctx.moveTo(-r * 0.55, r * 0.82);
      ctx.lineTo(-r * 0.65, r * 1.38);
      ctx.lineTo(-r * 0.22, r * 1.08);
      ctx.lineTo(0, r * 1.48);
      ctx.lineTo(r * 0.22, r * 1.08);
      ctx.lineTo(r * 0.65, r * 1.38);
      ctx.lineTo(r * 0.55, r * 0.82);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.arc(0, r * 1.02, r * 0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(-r * 0.34, r * 1.0, r * 0.07, 0, Math.PI * 2);
      ctx.arc(r * 0.34, r * 1.0, r * 0.07, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  private drawBirdSprite(
    ctx: CanvasRenderingContext2D,
    type: BirdType,
    x: number,
    y: number,
    angle: number,
    inFlight: boolean,
    abilityUsed: boolean,
    fuseTimer: number,
    squashX: number,
    squashY: number,
    isPulling: boolean,
    time: number
  ): void {
    const r =
      type === 'blue' ? 0.36 : type === 'black' ? 0.56 : type === 'yellow' ? 0.46 : 0.48;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(squashX, squashY);

    // Primary Path: Draw genuine Three.js 3D-sculpted PBR studio-rendered bird!
    const bank = this.ensure3dSprites();
    if (bank) {
      const pose: Bird3DPose = inFlight ? 'flight' : isPulling ? 'aiming' : 'idle';
      const sprite = bank[type]?.[pose];
      if (sprite) {
        // Sprite framing spans ~2.78x bird radius so crest, tail feathers, fuse & beak have zero clipping
        const drawSize =
          type === 'black'
            ? r * 3.35
            : type === 'yellow'
            ? r * 3.15
            : type === 'blue'
            ? r * 3.35
            : r * 3.05;
        const yOffset = type === 'black' ? r * 0.24 : r * 0.06;

        ctx.save();
        // Flip Y back upright inside Box2D's Y-up world transform
        ctx.scale(1, -1);
        ctx.drawImage(
          sprite,
          -drawSize * 0.5,
          -drawSize * 0.5 - yOffset,
          drawSize,
          drawSize
        );
        ctx.restore();

        // Dynamic animated fuse spark halo for Black Bomb Bird (blinks faster as fuse ticks)
        if (type === 'black') {
          const pulseFreq = fuseTimer > 0 ? 28 : 11;
          const pulse = 0.5 + 0.5 * Math.sin(time * pulseFreq);
          ctx.fillStyle = `rgba(255, 160, 30, ${0.35 + pulse * 0.45})`;
          ctx.beginPath();
          ctx.arc(r * 0.24, r * 1.18, r * (0.2 + pulse * 0.14), 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#fef9c3';
          ctx.beginPath();
          ctx.arc(r * 0.24, r * 1.18, r * (0.09 + pulse * 0.05), 0, Math.PI * 2);
          ctx.fill();
        }

        // Skill activation energy aura
        if (inFlight && abilityUsed) {
          ctx.strokeStyle =
            type === 'yellow'
              ? 'rgba(254, 240, 138, 0.85)'
              : type === 'blue'
              ? 'rgba(147, 197, 253, 0.85)'
              : 'rgba(252, 165, 165, 0.85)';
          ctx.lineWidth = 0.08;
          ctx.beginPath();
          ctx.arc(0, 0, r * 1.28, 0, Math.PI * 2);
          ctx.stroke();
        }

        ctx.restore();
        return;
      }
    }

    // Fallback 2D vector bird if WebGL is unavailable
    ctx.fillStyle = '#18181b';
    ctx.beginPath();
    ctx.moveTo(-r * 0.88, 0.05);
    ctx.lineTo(-r * 1.36, 0.22);
    ctx.lineTo(-r * 1.24, -0.02);
    ctx.lineTo(-r * 1.36, -0.2);
    ctx.lineTo(-r * 0.85, -0.14);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#231409';
    ctx.lineWidth = 0.075;

    if (type === 'yellow') {
      const grad = ctx.createRadialGradient(-r * 0.2, r * 0.4, r * 0.1, 0, 0, r * 1.2);
      grad.addColorStop(0, '#fef08a');
      grad.addColorStop(0.55, '#facc15');
      grad.addColorStop(1, '#ca8a04');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, r * 1.18);
      ctx.quadraticCurveTo(r * 1.08, -r * 0.2, r * 0.95, -r * 0.85);
      ctx.quadraticCurveTo(0, -r * 1.08, -r * 0.95, -r * 0.85);
      ctx.quadraticCurveTo(-r * 1.08, -r * 0.2, 0, r * 1.18);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#fef9c3';
      ctx.beginPath();
      ctx.ellipse(0.05, -r * 0.56, r * 0.65, r * 0.32, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const topColor =
        type === 'red'
          ? '#f87171'
          : type === 'blue'
          ? '#60a5fa'
          : fuseTimer > 0 && Math.floor(fuseTimer * 14) % 2 === 0
          ? '#f87171'
          : '#52525b';
      const midColor =
        type === 'red'
          ? '#dc2626'
          : type === 'blue'
          ? '#2563eb'
          : fuseTimer > 0 && Math.floor(fuseTimer * 14) % 2 === 0
          ? '#dc2626'
          : '#27272a';
      const darkColor =
        type === 'red' ? '#991b1b' : type === 'blue' ? '#1e40af' : '#09090b';

      const bodyGrad = ctx.createRadialGradient(-r * 0.25, r * 0.35, r * 0.1, 0, 0, r);
      bodyGrad.addColorStop(0, topColor);
      bodyGrad.addColorStop(0.6, midColor);
      bodyGrad.addColorStop(1, darkColor);

      ctx.fillStyle = bodyGrad;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle =
        type === 'red' ? '#fde68a' : type === 'blue' ? '#bfdbfe' : '#52525b';
      ctx.beginPath();
      ctx.ellipse(r * 0.08, -r * 0.55, r * 0.62, r * 0.34, 0, 0, Math.PI * 2);
      ctx.fill();

      if (type === 'black') {
        ctx.strokeStyle = '#18181b';
        ctx.lineWidth = 0.1;
        ctx.beginPath();
        ctx.moveTo(0, r * 0.92);
        ctx.quadraticCurveTo(0.14, r * 1.38, 0.34, r * 1.44);
        ctx.stroke();

        const sparkScale = 0.85 + Math.sin(time * 24) * 0.25;
        ctx.fillStyle = '#fb923c';
        ctx.beginPath();
        ctx.arc(0.36, r * 1.45, 0.17 * sparkScale, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(0.36, r * 1.45, 0.08 * sparkScale, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = midColor;
        ctx.beginPath();
        ctx.ellipse(-0.08, r * 1.05, 0.24, 0.12, 0.45, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    // Eyes (squint intently while pulling back slingshot!)
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#1c1917';
    ctx.lineWidth = 0.05;
    const eyeRy = isPulling ? r * 0.16 : r * 0.22;
    ctx.beginPath();
    ctx.ellipse(r * 0.18, r * 0.12, r * 0.22, eyeRy, 0, 0, Math.PI * 2);
    ctx.ellipse(r * 0.52, r * 0.12, r * 0.22, eyeRy, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#111827';
    ctx.beginPath();
    ctx.arc(r * 0.24, r * 0.12, r * 0.09, 0, Math.PI * 2);
    ctx.arc(r * 0.58, r * 0.12, r * 0.09, 0, Math.PI * 2);
    ctx.fill();

    // Fierce eyebrows
    ctx.strokeStyle = type === 'black' ? '#ea580c' : '#18181b';
    ctx.lineWidth = r * 0.21;
    ctx.lineCap = 'butt';
    ctx.beginPath();
    ctx.moveTo(-r * 0.06, r * 0.42);
    ctx.lineTo(r * 0.38, r * (isPulling ? 0.2 : 0.24));
    ctx.lineTo(r * 0.78, r * 0.44);
    ctx.stroke();

    // Beak (opens in battle cry during flight!)
    ctx.fillStyle = '#f59e0b';
    ctx.strokeStyle = '#451a03';
    ctx.lineWidth = 0.055;
    if (inFlight) {
      // Open yelling beak
      ctx.beginPath();
      ctx.moveTo(r * 0.35, -r * 0.02);
      ctx.lineTo(r * 1.08, -r * 0.06);
      ctx.lineTo(r * 0.38, -r * 0.2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#991b1b';
      ctx.beginPath();
      ctx.moveTo(r * 0.38, -r * 0.16);
      ctx.lineTo(r * 0.86, -r * 0.24);
      ctx.lineTo(r * 0.38, -r * 0.34);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#d97706';
      ctx.beginPath();
      ctx.moveTo(r * 0.38, -r * 0.24);
      ctx.lineTo(r * 0.92, -r * 0.32);
      ctx.lineTo(r * 0.38, -r * 0.4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(r * 0.35, -r * 0.04);
      ctx.lineTo(r * 1.06, -r * 0.14);
      ctx.lineTo(r * 0.38, -r * 0.34);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    if (inFlight && abilityUsed) {
      // Subtle glow halo after triggering skill
      ctx.strokeStyle =
        type === 'yellow'
          ? 'rgba(254, 240, 138, 0.75)'
          : type === 'blue'
          ? 'rgba(147, 197, 253, 0.75)'
          : 'rgba(252, 165, 165, 0.75)';
      ctx.lineWidth = 0.07;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.24, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawShockwaves(ctx: CanvasRenderingContext2D, pool: ParticlePool): void {
    for (const s of pool.shockwaves) {
      if (!s.active) continue;
      const t = s.age / s.life;
      const r = s.maxRadius * (0.2 + 0.8 * Math.sqrt(t));
      const alpha = Math.max(0, 1 - t);
      ctx.save();
      ctx.strokeStyle = s.color;
      ctx.globalAlpha = alpha * 0.88;
      ctx.lineWidth = Math.max(0.06, 0.32 * (1 - t));
      ctx.beginPath();
      ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawParticles(ctx: CanvasRenderingContext2D, pool: ParticlePool): void {
    for (const p of pool.particles) {
      if (!p.active) continue;
      const alpha = Math.max(0, 1 - (p.age / p.life) * 0.9);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      ctx.fillStyle = p.color;
      ctx.strokeStyle = p.stroke;
      ctx.lineWidth = 0.035;

      if (p.kind === 'smoke' || p.kind === 'fire' || p.kind === 'pigpop') {
        const scale =
          p.kind === 'smoke'
            ? 0.7 + (p.age / p.life) * 0.8
            : 1 - (p.age / p.life) * 0.4;
        ctx.beginPath();
        ctx.arc(0, 0, p.size * scale, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'feather') {
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size * p.aspect * 0.5, p.size * 0.45, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (p.kind === 'ice') {
        ctx.beginPath();
        ctx.moveTo(0, p.size);
        ctx.lineTo(p.size * 0.65, 0);
        ctx.lineTo(0, -p.size);
        ctx.lineTo(-p.size * 0.65, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        const w = p.size * p.aspect;
        const h = p.size;
        ctx.fillRect(-w * 0.5, -h * 0.5, w, h);
        ctx.strokeRect(-w * 0.5, -h * 0.5, w, h);
      }
      ctx.restore();
    }
  }

  private drawScoreFloaters(
    ctx: CanvasRenderingContext2D,
    pool: ParticlePool,
    viewportW: number,
    viewportH: number,
    cam: CameraState
  ): void {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (const f of pool.floaters) {
      if (!f.active) continue;
      const t = f.age / f.life;
      const popScale = t < 0.15 ? 0.7 + (t / 0.15) * 0.45 : 1.0;
      const alpha = t < 0.7 ? 1 : Math.max(0, 1 - (t - 0.7) / 0.3);
      const sp = this.worldToScreen(f.x, f.y, viewportW, viewportH, cam);
      const fontSize = Math.round(20 * f.scale * popScale);
      ctx.globalAlpha = alpha;
      ctx.font = `900 ${fontSize}px Fredoka, "Noto Sans SC", sans-serif`;
      ctx.lineWidth = 4.5;
      ctx.strokeStyle = '#2b180b';
      ctx.strokeText(f.text, sp.x, sp.y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, sp.x, sp.y);
    }
    ctx.restore();
  }
}
