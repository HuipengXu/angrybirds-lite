import * as planck from 'planck';
import type {
  BirdType,
  HudSnapshot,
  LevelDefinition,
  LevelRunStats,
  MaterialType,
  PigType,
  Vec2Point,
} from './types';
import {
  BIRD_META,
  MATERIAL_META,
  PHYSICS_CONSTANTS,
  PIG_META,
  calculateImpactDamage,
  calculateLevelStars,
  calculateUnusedBirdBonus,
  clampSlingshotPull,
  computeLaunchVelocity,
  predictTrajectory,
} from './physicsLogic';
import { ParticlePool } from './particles';
import {
  GameCanvasRenderer,
  type CameraState,
  type RenderBird,
  type RenderBlock,
  type RenderPig,
} from './renderer';
import { gameAudio } from './audio';
import { detectSoftwareGl } from './bird3dRig';

interface BodyUserData {
  kind: 'ground' | 'block' | 'pig' | 'bird';
  id: string;
  material?: MaterialType;
  pigType?: PigType;
  birdType?: BirdType;
}

interface BlockEntity {
  id: string;
  body: planck.Body;
  material: MaterialType;
  shape: 'box' | 'circle';
  width: number;
  height: number;
  hp: number;
  maxHp: number;
  hitFlash: number;
  destroyed: boolean;
}

interface PigEntity {
  id: string;
  body: planck.Body;
  type: PigType;
  radius: number;
  hp: number;
  maxHp: number;
  hitFlash: number;
  blinkPhase: number;
  destroyed: boolean;
}

interface ActiveBirdEntity {
  id: string;
  body: planck.Body;
  type: BirdType;
  radius: number;
  abilityUsed: boolean;
  hasCollided: boolean;
  flightTime: number;
  postImpactTime: number;
  fuseTimer: number;
  squashX: number;
  squashY: number;
  trailTimer: number;
  destroyed: boolean;
}

interface DamageEvent {
  kind: 'block' | 'pig';
  id: string;
  amount: number;
  intensity: number;
}

export interface EngineCallbacks {
  onHudUpdate: (hud: HudSnapshot) => void;
  onLevelFinish: (stats: LevelRunStats) => void;
  onTutorialStepChange?: (step: number) => void;
}

export class AngryBirdsEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private renderer = new GameCanvasRenderer();
  private particles = new ParticlePool();
  private callbacks: EngineCallbacks;

  private world!: planck.World;
  private level!: LevelDefinition;
  private blocks = new Map<string, BlockEntity>();
  private pigs = new Map<string, PigEntity>();
  private activeBirds: ActiveBirdEntity[] = [];
  private pendingDamages: DamageEvent[] = [];
  private pendingExplosions: Array<{ x: number; y: number; radius: number; force: number; maxDmg: number }> = [];

  private birdQueue: BirdType[] = [];
  private loadedBird: BirdType | null = null;
  private slingshotPos: Vec2Point = { ...PHYSICS_CONSTANTS.SLINGSHOT_ANCHOR };
  private slingshotHopProgress = 1;
  private isPulling = false;
  private activePointerId: number | null = null;

  // Camera & pan/zoom
  private camera: CameraState = { x: 16.8, y: 1.9, zoom: 1.0, shakeX: 0, shakeY: 0 };
  private targetCamX = 16.8;
  private targetCamY = 1.9;
  private targetZoom = 1.0;
  private isPanning = false;
  private panStartScreenX = 0;
  private panStartCamX = 0;
  private overviewMode = false;
  private pointers = new Map<number, Vec2Point>();
  private pinchStartDist = 0;
  private pinchStartZoom = 1;

  // Game loop & juice
  private rafId: number | null = null;
  private yieldTimerId: number | null = null;
  private lastTimestamp = 0;
  private elapsedTime = 0;
  private physicsAccum = 0;
  private graceTimer = 0;
  private hitstopTimer = 0;
  private trauma = 0;
  private blastFlash = 0;
  private comboCount = 0;
  private comboTimer = 0;
  private paused = false;
  private needsPauseFrame = false;
  private previewMode = true;
  private finished = false;
  private finishTimer = -1;
  private turnSettleTimer = 0;

  // Scoring & stats
  private score = 0;
  private totalPigs = 0;
  private pigsDefeated = 0;
  private blocksDestroyed = 0;
  private skillsUsed = 0;
  private previousBest = 0;
  private previousTrail: Vec2Point[] = [];
  private currentTrail: Vec2Point[] = [];

  // Interactive Tutorial (Level 1)
  private tutorialEnabled = false;
  private tutorialStep = 0; // 0: off, 1: pull sling, 2: release launch, 3: tap mid-air skill, 4: clear pigs

  private resizeObserver: ResizeObserver | null = null;
  private viewportW = 1280;
  private viewportH = 720;
  private lastHudKey = '';
  private birdIdCounter = 0;

  constructor(canvas: HTMLCanvasElement, callbacks: EngineCallbacks) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Could not initialize 2D rendering context');
    }
    this.ctx = context;
    this.callbacks = callbacks;

    this.handleResize();
    this.bindInputEvents();

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(canvas);
    }
    window.addEventListener('blur', this.handleWindowBlur);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
  }

  public startLoop(): void {
    if (this.rafId !== null || this.yieldTimerId !== null) return;
    this.lastTimestamp = performance.now();

    const isSoftGl = detectSoftwareGl();
    const scheduleNext = (frameWorkMs: number) => {
      const delay = this.paused
        ? 120
        : isSoftGl
        ? 55
        : frameWorkMs > 10
        ? 16
        : 0;
      if (delay > 0) {
        this.yieldTimerId = window.setTimeout(() => {
          this.yieldTimerId = null;
          this.rafId = requestAnimationFrame(tick);
        }, delay);
      } else {
        this.rafId = requestAnimationFrame(tick);
      }
    };

    const tick = (now: number) => {
      this.rafId = null;
      const startWork = performance.now();
      const rawDt = Math.max(0, (now - this.lastTimestamp) / 1000);
      this.lastTimestamp = now;
      const dt = Math.min(rawDt, 0.05);

      if (!this.paused) {
        this.update(dt);
        this.renderFrame();
      } else if (this.needsPauseFrame) {
        this.needsPauseFrame = false;
        this.renderFrame();
      }

      const workMs = performance.now() - startWork;
      scheduleNext(workMs);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public destroy(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.yieldTimerId !== null) {
      window.clearTimeout(this.yieldTimerId);
      this.yieldTimerId = null;
    }
    this.unbindInputEvents();
    this.resizeObserver?.disconnect();
    window.removeEventListener('blur', this.handleWindowBlur);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      this.needsPauseFrame = true;
      this.clearPointers();
    }
  }

  public setPreviewMode(preview: boolean): void {
    this.previewMode = preview;
    if (!preview) {
      this.targetCamX = this.getDefaultCameraX();
      this.targetCamY = 1.9;
      this.targetZoom = this.getDefaultZoom();
      this.pushHud(true);
    }
  }

  public toggleOverviewCamera(): void {
    this.overviewMode = !this.overviewMode;
    if (this.overviewMode) {
      const maxX = this.level
        ? Math.max(28, ...this.level.blocks.map((b) => b.x + b.width * 0.5))
        : 32;
      this.targetCamX = Math.max(19.5, (6.2 + maxX) * 0.5);
      this.targetCamY = 2.8;
      this.targetZoom = maxX > 33 ? 0.78 : 0.84;
    } else {
      this.targetCamX = this.getDefaultCameraX();
      this.targetCamY = 1.9;
      this.targetZoom = this.getDefaultZoom();
    }
    this.pushHud(true);
  }

  public skipTutorial(): void {
    this.tutorialEnabled = false;
    this.tutorialStep = 0;
    this.callbacks.onTutorialStepChange?.(0);
    this.pushHud(true);
  }

  public loadLevel(
    level: LevelDefinition,
    previousBest = 0,
    enableTutorial = false
  ): void {
    this.level = level;
    this.previousBest = previousBest;
    this.particles.clear();
    this.blocks.clear();
    this.pigs.clear();
    this.activeBirds = [];
    this.pendingDamages = [];
    this.pendingExplosions = [];
    this.previousTrail = [];
    this.currentTrail = [];

    this.score = 0;
    this.pigsDefeated = 0;
    this.blocksDestroyed = 0;
    this.skillsUsed = 0;
    this.finished = false;
    this.finishTimer = -1;
    this.turnSettleTimer = 0;
    this.graceTimer = 1.25;
    this.hitstopTimer = 0;
    this.trauma = 0;
    this.blastFlash = 0;
    this.comboCount = 0;
    this.comboTimer = 0;
    this.physicsAccum = 0;
    this.isPulling = false;
    this.overviewMode = false;
    this.slingshotHopProgress = 1;

    this.tutorialEnabled = enableTutorial && level.index === 0;
    this.tutorialStep = this.tutorialEnabled ? 1 : 0;
    this.callbacks.onTutorialStepChange?.(this.tutorialStep);

    this.birdQueue = [...level.birds];
    this.loadedBird = this.birdQueue.shift() ?? null;
    this.slingshotPos = { ...PHYSICS_CONSTANTS.SLINGSHOT_ANCHOR };

    // Initialize authentic Box2D World
    this.world = new planck.World({
      gravity: planck.Vec2(0, PHYSICS_CONSTANTS.GRAVITY),
      allowSleep: true,
    });

    // Ground & World Walls
    const ground = this.world.createBody({
      type: 'static',
      position: planck.Vec2(PHYSICS_CONSTANTS.WORLD_WIDTH / 2, -1.0),
    });
    ground.createFixture(planck.Box(PHYSICS_CONSTANTS.WORLD_WIDTH, 1.0), {
      friction: 0.85,
      restitution: 0.12,
    });
    ground.setUserData({ kind: 'ground', id: 'ground' } satisfies BodyUserData);

    const rightWall = this.world.createBody({
      type: 'static',
      position: planck.Vec2(PHYSICS_CONSTANTS.WORLD_WIDTH + 2, 12),
    });
    rightWall.createFixture(planck.Box(1, 20), { friction: 0.5 });
    rightWall.setUserData({ kind: 'ground', id: 'right-wall' } satisfies BodyUserData);

    // Spawn structural blocks
    for (const spec of level.blocks) {
      const meta = MATERIAL_META[spec.material];
      const body = this.world.createBody({
        type: 'dynamic',
        position: planck.Vec2(spec.x, spec.y),
        angle: spec.angle ?? 0,
        linearDamping: 0.08,
        angularDamping: 0.14,
      });

      const shape =
        spec.shape === 'circle'
          ? planck.Circle(spec.width * 0.5)
          : planck.Box(spec.width * 0.5, spec.height * 0.5);

      body.createFixture(shape, {
        density: meta.density,
        friction: meta.friction,
        restitution: meta.restitution,
      });

      body.setUserData({
        kind: 'block',
        id: spec.id,
        material: spec.material,
      } satisfies BodyUserData);

      this.blocks.set(spec.id, {
        id: spec.id,
        body,
        material: spec.material,
        shape: spec.shape,
        width: spec.width,
        height: spec.height,
        hp: meta.hp,
        maxHp: meta.hp,
        hitFlash: 0,
        destroyed: false,
      });
    }

    // Spawn Pigs
    this.totalPigs = level.pigs.length;
    for (const spec of level.pigs) {
      const meta = PIG_META[spec.type];
      const body = this.world.createBody({
        type: 'dynamic',
        position: planck.Vec2(spec.x, spec.y),
        linearDamping: 0.15,
        angularDamping: 0.35,
      });
      body.createFixture(planck.Circle(spec.radius), {
        density: 1.05,
        friction: 0.55,
        restitution: 0.25,
      });
      body.setUserData({
        kind: 'pig',
        id: spec.id,
        pigType: spec.type,
      } satisfies BodyUserData);

      this.pigs.set(spec.id, {
        id: spec.id,
        body,
        type: spec.type,
        radius: spec.radius,
        hp: meta.hp,
        maxHp: meta.hp,
        hitFlash: 0,
        blinkPhase: Math.random() * Math.PI * 2,
        destroyed: false,
      });
    }

    // Box2D post-solve impulse damage listener
    this.world.on('post-solve', (contact, impulse) => {
      if (this.graceTimer > 0) return;
      const normalImpulse = impulse.normalImpulses[0] ?? 0;
      if (normalImpulse < PHYSICS_CONSTANTS.MIN_DAMAGE_IMPULSE) return;

      const dataA = contact.getFixtureA().getBody().getUserData() as BodyUserData | null;
      const dataB = contact.getFixtureB().getBody().getUserData() as BodyUserData | null;
      if (!dataA || !dataB) return;

      this.recordCollisionImpulse(dataA, dataB, normalImpulse);
      this.recordCollisionImpulse(dataB, dataA, normalImpulse);
    });

    // Frame camera nicely to show slingshot, waiting birds, and target fortress
    this.targetCamX = this.getDefaultCameraX();
    this.targetCamY = 1.9;
    this.targetZoom = this.getDefaultZoom();
    this.camera.x = this.targetCamX;
    this.camera.y = this.targetCamY;
    this.camera.zoom = this.targetZoom;

    this.pushHud(true);
  }

  private getDefaultCameraX(): number {
    return this.viewportW < 700 ? 13.5 : 17.2;
  }

  private getDefaultZoom(): number {
    return this.viewportW < 700 ? 1.08 : 1.0;
  }

  private recordCollisionImpulse(
    target: BodyUserData,
    other: BodyUserData,
    normalImpulse: number
  ): void {
    // Mark bird collision state
    if (target.kind === 'bird') {
      const b = this.activeBirds.find((item) => item.id === target.id);
      if (b && !b.hasCollided) {
        b.hasCollided = true;
        b.squashX = 1.24;
        b.squashY = 0.78;
        const pos = b.body.getPosition();
        this.particles.spawnFeathers(pos.x, pos.y, b.type, 7);
        if (b.type === 'black' && !b.abilityUsed && b.fuseTimer <= 0) {
          b.fuseTimer = 1.35;
        }
      }
      return;
    }

    const attackerBird = other.kind === 'bird' ? other.birdType : undefined;
    const intensity = Math.min(1, normalImpulse / 14);

    if (target.kind === 'block' && target.material) {
      const dmg = calculateImpactDamage(normalImpulse, target.material, attackerBird);
      if (dmg > 0) {
        this.pendingDamages.push({
          kind: 'block',
          id: target.id,
          amount: dmg,
          intensity,
        });
      }
    } else if (target.kind === 'pig') {
      const dmg = calculateImpactDamage(normalImpulse, 'pig', attackerBird);
      if (dmg > 0) {
        this.pendingDamages.push({
          kind: 'pig',
          id: target.id,
          amount: dmg,
          intensity,
        });
      }
    }
  }

  public triggerActiveBirdAbility(): boolean {
    if (this.paused || this.previewMode || this.finished) return false;
    const leadBird = this.activeBirds.find((b) => !b.destroyed && !b.abilityUsed && !b.hasCollided)
      ?? this.activeBirds.find((b) => !b.destroyed && !b.abilityUsed && b.type === 'black');
    if (!leadBird) return false;

    leadBird.abilityUsed = true;
    this.skillsUsed++;
    const pos = leadBird.body.getPosition();
    const vel = leadBird.body.getLinearVelocity();

    gameAudio.playAbility(leadBird.type);

    if (this.tutorialEnabled && this.tutorialStep === 3) {
      this.tutorialStep = 4;
      this.callbacks.onTutorialStepChange?.(4);
    }

    if (leadBird.type === 'yellow') {
      // 2.3x turbo speed boost along current heading
      const speed = Math.hypot(vel.x, vel.y) || 12;
      const boost = Math.max(24, speed * 2.3);
      const dirX = vel.x / speed;
      const dirY = vel.y / speed;
      leadBird.body.setLinearVelocity(planck.Vec2(dirX * boost, dirY * boost));
      leadBird.squashX = 1.35;
      leadBird.squashY = 0.72;
      this.particles.spawnShockwave(pos.x, pos.y, 2.2, '#facc15', 0.28);
      this.particles.spawnFeathers(pos.x, pos.y, 'yellow', 8);
      this.addTrauma(0.22);
    } else if (leadBird.type === 'blue') {
      // Split into 3 birds at -14°, 0°, +14°
      const baseAngle = Math.atan2(vel.y, vel.x);
      const speed = Math.hypot(vel.x, vel.y);
      this.particles.spawnShockwave(pos.x, pos.y, 1.8, '#60a5fa', 0.24);
      this.particles.spawnFeathers(pos.x, pos.y, 'blue', 10);

      for (const deltaDeg of [-14, 14]) {
        const rad = baseAngle + (deltaDeg * Math.PI) / 180;
        const clone = this.spawnDynamicBird(
          'blue',
          { x: pos.x, y: pos.y + (deltaDeg > 0 ? 0.25 : -0.25) },
          { x: Math.cos(rad) * speed * 1.06, y: Math.sin(rad) * speed * 1.06 },
          true
        );
        this.activeBirds.push(clone);
      }
    } else if (leadBird.type === 'black') {
      // Immediate high-energy bomb detonation!
      this.detonateExplosion(
        pos.x,
        pos.y,
        PHYSICS_CONSTANTS.BLACK_BLAST_RADIUS,
        PHYSICS_CONSTANTS.BLACK_BLAST_FORCE,
        PHYSICS_CONSTANTS.BLACK_BLAST_DAMAGE
      );
      this.world.destroyBody(leadBird.body);
      leadBird.destroyed = true;
    } else {
      // Red bird sonic shockwave pushing nearby structures
      this.particles.spawnShockwave(
        pos.x,
        pos.y,
        PHYSICS_CONSTANTS.RED_SONIC_RADIUS,
        '#fca5a5',
        0.32
      );
      this.particles.spawnFeathers(pos.x, pos.y, 'red', 9);
      this.applyRadialPulse(
        pos.x,
        pos.y,
        PHYSICS_CONSTANTS.RED_SONIC_RADIUS,
        PHYSICS_CONSTANTS.RED_SONIC_FORCE,
        42
      );
      this.addTrauma(0.28);
    }

    this.pushHud(true);
    return true;
  }

  private detonateExplosion(
    x: number,
    y: number,
    radius: number,
    force: number,
    maxDamage: number
  ): void {
    gameAudio.playExplosion();
    this.particles.spawnExplosion(x, y, radius);
    this.particles.spawnScoreFloater(x, y + 0.9, 'BOOM!', '#fb923c', 1.35);
    this.hitstopTimer = Math.max(this.hitstopTimer, 0.058);
    this.blastFlash = 1.0;
    this.addTrauma(0.78);
    this.applyRadialPulse(x, y, radius, force, maxDamage);
  }

  private applyRadialPulse(
    cx: number,
    cy: number,
    radius: number,
    maxForce: number,
    maxDamage: number
  ): void {
    for (const blk of this.blocks.values()) {
      if (blk.destroyed) continue;
      const p = blk.body.getPosition();
      const dx = p.x - cx;
      const dy = p.y - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > radius || dist < 0.001) continue;
      const falloff = 1 - dist / radius;
      const nx = dx / dist;
      const ny = dy / dist;
      blk.body.setAwake(true);
      blk.body.applyLinearImpulse(
        planck.Vec2(nx * maxForce * falloff, (ny + 0.35) * maxForce * falloff),
        p,
        true
      );
      this.pendingDamages.push({
        kind: 'block',
        id: blk.id,
        amount: Math.round(maxDamage * falloff),
        intensity: falloff,
      });
    }

    for (const pig of this.pigs.values()) {
      if (pig.destroyed) continue;
      const p = pig.body.getPosition();
      const dx = p.x - cx;
      const dy = p.y - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > radius || dist < 0.001) continue;
      const falloff = 1 - dist / radius;
      const nx = dx / dist;
      const ny = dy / dist;
      pig.body.setAwake(true);
      pig.body.applyLinearImpulse(
        planck.Vec2(nx * maxForce * 0.7 * falloff, (ny + 0.4) * maxForce * 0.7 * falloff),
        p,
        true
      );
      this.pendingDamages.push({
        kind: 'pig',
        id: pig.id,
        amount: Math.round(maxDamage * 1.15 * falloff),
        intensity: falloff,
      });
    }
  }

  private spawnDynamicBird(
    type: BirdType,
    pos: Vec2Point,
    vel: Vec2Point,
    abilityAlreadyUsed = false
  ): ActiveBirdEntity {
    const meta = BIRD_META[type];
    const id = `bird-${++this.birdIdCounter}`;
    const body = this.world.createBody({
      type: 'dynamic',
      bullet: true,
      position: planck.Vec2(pos.x, pos.y),
      linearVelocity: planck.Vec2(vel.x, vel.y),
      linearDamping: 0.0,
      angularDamping: 0.25,
    });
    body.createFixture(planck.Circle(meta.radius), {
      density: meta.density,
      friction: 0.5,
      restitution: meta.restitution,
    });
    body.setUserData({
      kind: 'bird',
      id,
      birdType: type,
    } satisfies BodyUserData);

    return {
      id,
      body,
      type,
      radius: meta.radius,
      abilityUsed: abilityAlreadyUsed,
      hasCollided: false,
      flightTime: 0,
      postImpactTime: 0,
      fuseTimer: 0,
      squashX: 1.18,
      squashY: 0.84,
      trailTimer: 0,
      destroyed: false,
    };
  }

  private launchLoadedBird(): void {
    if (!this.loadedBird) return;
    const anchor = PHYSICS_CONSTANTS.SLINGSHOT_ANCHOR;
    const pullDist = Math.hypot(
      this.slingshotPos.x - anchor.x,
      this.slingshotPos.y - anchor.y
    );

    if (pullDist < PHYSICS_CONSTANTS.MIN_PULL_LAUNCH) {
      this.slingshotPos = { ...anchor };
      return;
    }

    const vel = computeLaunchVelocity(anchor, this.slingshotPos);
    const birdType = this.loadedBird;
    this.loadedBird = null;
    this.slingshotPos = { ...anchor };
    this.previousTrail = [...this.currentTrail];
    this.currentTrail = [];

    const launched = this.spawnDynamicBird(birdType, anchor, vel, false);
    this.activeBirds.push(launched);
    this.graceTimer = 0;
    this.overviewMode = false;
    this.turnSettleTimer = 0;

    gameAudio.unlock();
    gameAudio.playLaunch(birdType);
    this.particles.spawnFeathers(anchor.x, anchor.y, birdType, 6);

    if (this.tutorialEnabled && this.tutorialStep <= 2) {
      this.tutorialStep = 3;
      this.callbacks.onTutorialStepChange?.(3);
    }

    this.pushHud(true);
  }

  private addTrauma(amount: number): void {
    this.trauma = Math.min(1, this.trauma + amount);
  }

  private update(dt: number): void {
    this.elapsedTime += dt;

    // Update camera shake & particles in real dt (even during brief hitstop)
    if (this.trauma > 0) {
      this.trauma = Math.max(0, this.trauma - dt * 1.9);
      const mag = this.trauma * this.trauma * 0.55;
      this.camera.shakeX = (Math.random() * 2 - 1) * mag;
      this.camera.shakeY = (Math.random() * 2 - 1) * mag;
    } else {
      this.camera.shakeX = 0;
      this.camera.shakeY = 0;
    }

    if (this.blastFlash > 0) {
      this.blastFlash = Math.max(0, this.blastFlash - dt * 3.8);
    }

    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.comboCount = 0;
      }
    }

    if (this.slingshotHopProgress < 1) {
      this.slingshotHopProgress = Math.min(1, this.slingshotHopProgress + dt * 3.2);
    }

    this.particles.update(dt, PHYSICS_CONSTANTS.GRAVITY);

    if (this.paused) return;

    if (this.previewMode) {
      // Gentle scenic parallax sweep keeping slingshot & fortress framed
      this.camera.x = 16.5 + Math.sin(this.elapsedTime * 0.35) * 1.8;
      this.camera.y = 1.9 + Math.sin(this.elapsedTime * 0.22) * 0.18;
      this.camera.zoom = 1.0;
      return;
    }

    // Hitstop freeze frame for crunchy impact feel
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      return;
    }

    if (this.graceTimer > 0) {
      this.graceTimer = Math.max(0, this.graceTimer - dt);
    }

    // Fixed-timestep Box2D simulation (1/60s)
    const FIXED_STEP = 1 / 60;
    this.physicsAccum += dt;
    let steps = 0;
    while (this.physicsAccum >= FIXED_STEP && steps < 4) {
      this.world.step(FIXED_STEP, 10, 6);
      this.physicsAccum -= FIXED_STEP;
      steps++;
    }

    this.processPendingDamages();
    this.processPendingExplosions();
    this.updateEntities(dt);
    this.updateCamera(dt);
    this.checkTurnAndOutcome(dt);
    this.pushHud(false);
  }

  private processPendingDamages(): void {
    if (this.pendingDamages.length === 0) return;

    const batch = this.pendingDamages;
    this.pendingDamages = [];

    for (const evt of batch) {
      if (evt.kind === 'block') {
        const blk = this.blocks.get(evt.id);
        if (!blk || blk.destroyed) continue;
        blk.hp -= evt.amount;
        blk.hitFlash = 0.07;

        if (blk.hp <= 0) {
          blk.destroyed = true;
          const pos = blk.body.getPosition();
          this.world.destroyBody(blk.body);

          if (blk.material === 'tnt') {
            this.pendingExplosions.push({
              x: pos.x,
              y: pos.y,
              radius: PHYSICS_CONSTANTS.TNT_RADIUS,
              force: PHYSICS_CONSTANTS.TNT_FORCE,
              maxDmg: PHYSICS_CONSTANTS.TNT_MAX_DAMAGE,
            });
          } else {
            gameAudio.playMaterialBreak(blk.material);
            this.particles.spawnMaterialBurst(pos.x, pos.y, blk.material, 12);
          }

          const pts = MATERIAL_META[blk.material].scoreValue;
          this.comboCount++;
          this.comboTimer = 1.5;
          const comboBonus = this.comboCount >= 3 ? this.comboCount * 150 : 0;
          this.score += pts + comboBonus;
          this.blocksDestroyed++;
          this.particles.spawnScoreFloater(pos.x, pos.y + 0.4, `+${pts}`, '#fef08a', 0.92);
          if (this.comboCount === 3 || this.comboCount === 5 || this.comboCount === 8) {
            this.particles.spawnScoreFloater(
              pos.x,
              pos.y + 1.25,
              `${this.comboCount}x 连锁破坏!`,
              '#fb923c',
              1.18
            );
          }
          this.addTrauma(0.18);
        } else if (evt.amount >= 8) {
          gameAudio.playMaterialHit(blk.material, evt.intensity);
          const pos = blk.body.getPosition();
          this.particles.spawnMaterialBurst(pos.x, pos.y, blk.material, 3);
        }
      } else if (evt.kind === 'pig') {
        const pig = this.pigs.get(evt.id);
        if (!pig || pig.destroyed) continue;
        pig.hp -= evt.amount;
        pig.hitFlash = 0.08;

        if (pig.hp <= 0) {
          pig.destroyed = true;
          const pos = pig.body.getPosition();
          this.world.destroyBody(pig.body);
          gameAudio.playPigPop();
          this.particles.spawnPigPop(pos.x, pos.y);
          const pts = PIG_META[pig.type].scoreValue;
          this.comboCount++;
          this.comboTimer = 1.6;
          this.score += pts;
          this.pigsDefeated++;
          this.particles.spawnScoreFloater(pos.x, pos.y + 0.6, `+${pts}`, '#bef264', 1.3);
          if (this.pigsDefeated >= this.totalPigs) {
            this.particles.spawnConfettiBurst(pos.x, pos.y + 0.8, 28);
          }
          this.hitstopTimer = Math.max(this.hitstopTimer, 0.045);
          this.addTrauma(0.34);
          this.pushHud(true);
        }
      }
    }
  }

  private processPendingExplosions(): void {
    let guard = 0;
    while (this.pendingExplosions.length > 0 && guard < 6) {
      guard++;
      const exp = this.pendingExplosions.shift()!;
      this.detonateExplosion(exp.x, exp.y, exp.radius, exp.force, exp.maxDmg);
      this.processPendingDamages();
    }
  }

  private updateEntities(dt: number): void {
    for (const blk of this.blocks.values()) {
      if (blk.destroyed) continue;
      if (blk.hitFlash > 0) blk.hitFlash = Math.max(0, blk.hitFlash - dt);
      const pos = blk.body.getPosition();
      if (pos.y < -3 || pos.x > PHYSICS_CONSTANTS.WORLD_WIDTH + 6 || pos.x < -8) {
        blk.destroyed = true;
        this.world.destroyBody(blk.body);
      }
    }

    for (const pig of this.pigs.values()) {
      if (pig.destroyed) continue;
      if (pig.hitFlash > 0) pig.hitFlash = Math.max(0, pig.hitFlash - dt);
      const pos = pig.body.getPosition();
      if (pos.y < -2 || pos.x > PHYSICS_CONSTANTS.WORLD_WIDTH + 4 || pos.x < -6) {
        pig.destroyed = true;
        this.world.destroyBody(pig.body);
        this.pigsDefeated++;
        this.score += PIG_META[pig.type].scoreValue;
        gameAudio.playPigPop();
        this.pushHud(true);
      }
    }

    for (const bird of this.activeBirds) {
      if (bird.destroyed) continue;
      bird.flightTime += dt;
      if (bird.hasCollided) bird.postImpactTime += dt;

      // Exponentially damp squash-and-stretch back to 1
      bird.squashX += (1 - bird.squashX) * Math.min(1, dt * 12);
      bird.squashY += (1 - bird.squashY) * Math.min(1, dt * 12);

      const pos = bird.body.getPosition();
      const vel = bird.body.getLinearVelocity();

      // Record breadcrumb flight trail & subtle sizzling sparks / feathers
      if (!bird.hasCollided) {
        bird.trailTimer += dt;
        if (bird.trailTimer >= 0.055 && this.currentTrail.length < 48) {
          bird.trailTimer = 0;
          this.currentTrail.push({ x: pos.x, y: pos.y });
          if (bird.type === 'black') {
            this.particles.spawnFuseSpark(pos.x + 0.25, pos.y + bird.radius * 1.15);
          } else if (Math.random() < 0.22) {
            this.particles.spawnFeathers(pos.x, pos.y, bird.type, 1);
          }
        }
      } else if (bird.type === 'black' && bird.fuseTimer > 0 && Math.random() < 0.35) {
        this.particles.spawnFuseSpark(pos.x + 0.2, pos.y + bird.radius * 1.1);
      }

      // Black bird auto-fuse countdown after impact
      if (bird.type === 'black' && bird.fuseTimer > 0 && !bird.abilityUsed) {
        bird.fuseTimer -= dt;
        if (bird.fuseTimer <= 0) {
          bird.abilityUsed = true;
          this.detonateExplosion(
            pos.x,
            pos.y,
            PHYSICS_CONSTANTS.BLACK_BLAST_RADIUS,
            PHYSICS_CONSTANTS.BLACK_BLAST_FORCE,
            PHYSICS_CONSTANTS.BLACK_BLAST_DAMAGE
          );
          this.world.destroyBody(bird.body);
          bird.destroyed = true;
          continue;
        }
      }

      const speed = Math.hypot(vel.x, vel.y);
      const outOfBounds = pos.x > PHYSICS_CONSTANTS.WORLD_WIDTH + 5 || pos.x < -6 || pos.y < -3;
      const stoppedAfterImpact = bird.hasCollided && ((speed < 0.35 && bird.postImpactTime > 1.2) || bird.postImpactTime > 4.2);
      const flightExpired = bird.flightTime > 8.5;

      if (outOfBounds || stoppedAfterImpact || flightExpired) {
        this.particles.spawnFeathers(pos.x, pos.y, bird.type, 5);
        this.world.destroyBody(bird.body);
        bird.destroyed = true;
      }
    }

    this.activeBirds = this.activeBirds.filter((b) => !b.destroyed);
  }

  private updateCamera(dt: number): void {
    if (!this.isPanning && !this.overviewMode) {
      if (this.activeBirds.length > 0) {
        const lead = this.activeBirds[0];
        const pos = lead.body.getPosition();
        this.targetCamX = Math.max(12, Math.min(32.5, pos.x + 2.8));
        this.targetCamY = Math.max(1.9, Math.min(7.4, pos.y * 0.42 + 1.4));
      } else if (this.isPulling) {
        this.targetCamX = this.viewportW < 700 ? 11.2 : 15.8;
        this.targetCamY = 1.9;
      } else {
        this.targetCamX = this.getDefaultCameraX();
        this.targetCamY = 1.9;
      }
    }

    const lerp = Math.min(1, dt * 4.5);
    this.camera.x += (this.targetCamX - this.camera.x) * lerp;
    this.camera.y += (this.targetCamY - this.camera.y) * lerp;
    this.camera.zoom += (this.targetZoom - this.camera.zoom) * Math.min(1, dt * 6);
  }

  private checkTurnAndOutcome(dt: number): void {
    if (this.finished) return;

    const pigsLeft = this.totalPigs - this.pigsDefeated;

    // Victory condition: all pigs popped!
    if (pigsLeft <= 0) {
      if (this.finishTimer < 0) {
        this.finishTimer = 1.05;
      } else {
        this.finishTimer -= dt;
        if (this.finishTimer <= 0) {
          this.finalizeLevel('victory');
        }
      }
      return;
    }

    // Load next bird once active flight finishes
    if (!this.loadedBird && this.activeBirds.length === 0) {
      if (this.birdQueue.length > 0) {
        this.turnSettleTimer += dt;
        if (this.turnSettleTimer >= 0.45) {
          this.turnSettleTimer = 0;
          this.loadedBird = this.birdQueue.shift() ?? null;
          this.slingshotPos = { ...PHYSICS_CONSTANTS.SLINGSHOT_ANCHOR };
          this.slingshotHopProgress = 0;
          this.pushHud(true);
        }
      } else {
        // No birds left: wait until structure finishes collapsing, then defeat
        const worldMoving = this.isWorldStillMoving();
        this.turnSettleTimer += dt;
        if ((!worldMoving && this.turnSettleTimer > 1.1) || this.turnSettleTimer > 4.2) {
          this.finalizeLevel('defeat');
        }
      }
    }
  }

  private isWorldStillMoving(): boolean {
    for (const blk of this.blocks.values()) {
      if (blk.destroyed || !blk.body.isAwake()) continue;
      const v = blk.body.getLinearVelocity();
      if (Math.hypot(v.x, v.y) > 0.35) return true;
    }
    for (const pig of this.pigs.values()) {
      if (pig.destroyed || !pig.body.isAwake()) continue;
      const v = pig.body.getLinearVelocity();
      if (Math.hypot(v.x, v.y) > 0.3) return true;
    }
    return false;
  }

  private finalizeLevel(outcome: 'victory' | 'defeat'): void {
    this.finished = true;
    const remainingBirds = (this.loadedBird ? 1 : 0) + this.birdQueue.length;
    const unusedBirdBonus =
      outcome === 'victory' ? calculateUnusedBirdBonus(remainingBirds) : 0;
    const totalScore = this.score + unusedBirdBonus;
    const stars = calculateLevelStars(
      totalScore,
      this.level.starThresholds,
      outcome === 'victory'
    );

    if (outcome === 'victory') {
      gameAudio.playVictory();
      // Celebratory floating bonus pops for remaining birds
      for (let i = 0; i < remainingBirds; i++) {
        this.particles.spawnScoreFloater(
          PHYSICS_CONSTANTS.SLINGSHOT_ANCHOR.x - i * 1.1,
          4.2 + i * 0.4,
          '+10000',
          '#fde047',
          1.2
        );
      }
    } else {
      gameAudio.playDefeat();
    }

    const stats: LevelRunStats = {
      levelId: this.level.id,
      levelName: this.level.name,
      isDaily: Boolean(this.level.isDaily),
      outcome,
      destructionScore: this.score,
      unusedBirdBonus,
      totalScore,
      stars,
      pigsDefeated: this.pigsDefeated,
      totalPigs: this.totalPigs,
      birdsRemaining: remainingBirds,
      blocksDestroyed: this.blocksDestroyed,
      skillsUsed: this.skillsUsed,
      isNewRecord: outcome === 'victory' && totalScore > this.previousBest,
      previousBest: this.previousBest,
    };

    this.pushHud(true);
    this.callbacks.onLevelFinish(stats);
  }

  private renderFrame(): void {
    const blocks: RenderBlock[] = [];
    for (const blk of this.blocks.values()) {
      if (blk.destroyed) continue;
      const pos = blk.body.getPosition();
      blocks.push({
        id: blk.id,
        material: blk.material,
        shape: blk.shape,
        x: pos.x,
        y: pos.y,
        width: blk.width,
        height: blk.height,
        angle: blk.body.getAngle(),
        hp: blk.hp,
        maxHp: blk.maxHp,
        hitFlash: blk.hitFlash,
      });
    }

    const activeBirds: RenderBird[] = [];
    for (const b of this.activeBirds) {
      if (b.destroyed) continue;
      const pos = b.body.getPosition();
      const vel = b.body.getLinearVelocity();
      const flightAngle = !b.hasCollided ? Math.atan2(vel.y, vel.x) : b.body.getAngle();
      activeBirds.push({
        id: b.id,
        type: b.type,
        x: pos.x,
        y: pos.y,
        vx: vel.x,
        vy: vel.y,
        radius: b.radius,
        angle: flightAngle,
        inFlight: !b.hasCollided,
        abilityUsed: b.abilityUsed,
        fuseTimer: b.fuseTimer,
        squashX: b.squashX,
        squashY: b.squashY,
      });
    }

    const pigs: RenderPig[] = [];
    for (const pig of this.pigs.values()) {
      if (pig.destroyed) continue;
      const pos = pig.body.getPosition();
      let alarmed = false;
      for (const b of activeBirds) {
        if (Math.hypot(b.x - pos.x, b.y - pos.y) < 5.5) {
          alarmed = true;
          break;
        }
      }
      pigs.push({
        id: pig.id,
        type: pig.type,
        x: pos.x,
        y: pos.y,
        radius: pig.radius,
        angle: pig.body.getAngle(),
        hp: pig.hp,
        maxHp: pig.maxHp,
        hitFlash: pig.hitFlash,
        blinkPhase: pig.blinkPhase,
        alarmed,
      });
    }

    const anchor = PHYSICS_CONSTANTS.SLINGSHOT_ANCHOR;
    const pullDist = this.isPulling
      ? Math.hypot(this.slingshotPos.x - anchor.x, this.slingshotPos.y - anchor.y)
      : 0;

    let trajectoryPoints: Vec2Point[] = [];
    if (this.isPulling && this.loadedBird && pullDist >= PHYSICS_CONSTANTS.MIN_PULL_LAUNCH) {
      const vel = computeLaunchVelocity(anchor, this.slingshotPos);
      trajectoryPoints = predictTrajectory(anchor, vel, 22, 0.072);
    }

    this.renderer.render(this.ctx, this.viewportW, this.viewportH, {
      theme: this.level?.theme ?? 'meadow',
      time: this.elapsedTime,
      camera: this.camera,
      blocks,
      pigs,
      activeBirds,
      slingshotBird: this.loadedBird,
      slingshotPos: this.slingshotPos,
      slingshotHopProgress: this.slingshotHopProgress,
      isPulling: this.isPulling,
      pullPowerRatio: Math.min(1, pullDist / PHYSICS_CONSTANTS.MAX_PULL_RADIUS),
      waitingBirds: this.birdQueue,
      trajectoryPoints,
      previousTrail: this.previousTrail,
      particles: this.particles,
      blastFlash: this.blastFlash,
    });
  }

  private pushHud(force: boolean): void {
    const anchor = PHYSICS_CONSTANTS.SLINGSHOT_ANCHOR;
    const pullDist = this.isPulling
      ? Math.hypot(this.slingshotPos.x - anchor.x, this.slingshotPos.y - anchor.y)
      : 0;
    const flyingBird = this.activeBirds[0];
    const activeBird = this.loadedBird ?? flyingBird?.type ?? null;
    const activeBirdInFlight = Boolean(flyingBird && !flyingBird.hasCollided);
    const activeBirdAbilityUsed = Boolean(flyingBird?.abilityUsed);
    const pigsRemaining = Math.max(0, this.totalPigs - this.pigsDefeated);
    const remainingCount = (this.loadedBird ? 1 : 0) + this.birdQueue.length;
    const pullBucket = Math.round((pullDist / PHYSICS_CONSTANTS.MAX_PULL_RADIUS) * 20);

    const key = `${this.score}|${pigsRemaining}|${activeBird}|${activeBirdInFlight}|${activeBirdAbilityUsed}|${remainingCount}|${this.tutorialStep}|${this.isPulling}|${pullBucket}|${this.comboCount}`;
    if (!force && key === this.lastHudKey) return;
    this.lastHudKey = key;

    this.callbacks.onHudUpdate({
      score: this.score,
      pigsRemaining,
      totalPigs: this.totalPigs,
      activeBird,
      activeBirdInFlight,
      activeBirdAbilityUsed,
      remainingBirds: this.loadedBird
        ? [this.loadedBird, ...this.birdQueue]
        : [...this.birdQueue],
      starThresholds: this.level?.starThresholds ?? [15000, 25000, 35000],
      tutorialStep: this.tutorialStep,
      zoom: this.camera.zoom,
      isPulling: this.isPulling,
      pullPowerRatio: Math.min(1, pullDist / PHYSICS_CONSTANTS.MAX_PULL_RADIUS),
      comboCount: this.comboCount,
    });
  }

  // ===== Pointer, Touch & Keyboard Input Handling =====
  private handleResize(): void {
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(320, Math.round(rect.width || window.innerWidth));
    const h = Math.max(240, Math.round(rect.height || window.innerHeight));
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);

    this.viewportW = w;
    this.viewportH = h;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  private getCanvasPoint(e: PointerEvent | WheelEvent): Vec2Point {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  }

  private onPointerDown = (e: PointerEvent): void => {
    if (this.paused || this.previewMode || this.finished) return;
    gameAudio.unlock();

    const sp = this.getCanvasPoint(e);
    this.pointers.set(e.pointerId, sp);

    // Multi-touch pinch zoom
    if (this.pointers.size === 2) {
      const pts = Array.from(this.pointers.values());
      this.pinchStartDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      this.pinchStartZoom = this.targetZoom;
      this.isPulling = false;
      this.isPanning = false;
      return;
    }

    // If a bird is currently airborne without having used its skill, tap triggers skill!
    const canTriggerSkill = this.activeBirds.some(
      (b) => !b.destroyed && !b.abilityUsed && (!b.hasCollided || b.type === 'black')
    );
    if (canTriggerSkill) {
      this.triggerActiveBirdAbility();
      return;
    }

    const worldPt = this.renderer.screenToWorld(
      sp.x,
      sp.y,
      this.viewportW,
      this.viewportH,
      this.camera
    );

    const anchor = PHYSICS_CONSTANTS.SLINGSHOT_ANCHOR;
    const distToSling = Math.hypot(worldPt.x - anchor.x, worldPt.y - anchor.y);

    if (this.loadedBird && distToSling <= 3.1) {
      this.isPulling = true;
      this.activePointerId = e.pointerId;
      this.canvas.setPointerCapture?.(e.pointerId);
      this.slingshotPos = clampSlingshotPull(anchor, worldPt);
      if (this.tutorialEnabled && this.tutorialStep === 1) {
        this.tutorialStep = 2;
        this.callbacks.onTutorialStepChange?.(2);
      }
      this.pushHud(true);
    } else {
      // Pan camera smoothly across battlefield
      this.isPanning = true;
      this.activePointerId = e.pointerId;
      this.panStartScreenX = sp.x;
      this.panStartCamX = this.targetCamX;
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (this.paused || this.previewMode) return;
    const sp = this.getCanvasPoint(e);
    if (this.pointers.has(e.pointerId)) {
      this.pointers.set(e.pointerId, sp);
    }

    if (this.pointers.size === 2 && this.pinchStartDist > 10) {
      const pts = Array.from(this.pointers.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const ratio = dist / this.pinchStartDist;
      this.targetZoom = Math.max(0.75, Math.min(1.5, this.pinchStartZoom * ratio));
      return;
    }

    if (this.isPulling && e.pointerId === this.activePointerId) {
      const worldPt = this.renderer.screenToWorld(
        sp.x,
        sp.y,
        this.viewportW,
        this.viewportH,
        this.camera
      );
      const anchor = PHYSICS_CONSTANTS.SLINGSHOT_ANCHOR;
      this.slingshotPos = clampSlingshotPull(anchor, worldPt);
      const ratio =
        Math.hypot(this.slingshotPos.x - anchor.x, this.slingshotPos.y - anchor.y) /
        PHYSICS_CONSTANTS.MAX_PULL_RADIUS;
      if (ratio > 0.2) {
        gameAudio.playStretch(ratio);
      }
      this.pushHud(false);
    } else if (this.isPanning && e.pointerId === this.activePointerId) {
      const ppm = this.renderer.getPixelsPerMeter(
        this.viewportW,
        this.viewportH,
        this.camera.zoom
      );
      const dxWorld = (sp.x - this.panStartScreenX) / ppm;
      this.targetCamX = Math.max(8, Math.min(34, this.panStartCamX - dxWorld));
    }
  };

  private onPointerUp = (e: PointerEvent): void => {
    this.pointers.delete(e.pointerId);
    try {
      if (this.canvas.hasPointerCapture?.(e.pointerId)) {
        this.canvas.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore release errors when pointer was not captured
    }
    if (this.isPulling && e.pointerId === this.activePointerId) {
      this.isPulling = false;
      this.activePointerId = null;
      this.launchLoadedBird();
    } else if (this.isPanning && e.pointerId === this.activePointerId) {
      this.isPanning = false;
      this.activePointerId = null;
    }
  };

  private onWheel = (e: WheelEvent): void => {
    if (this.paused || this.previewMode) return;
    e.preventDefault();
    const delta = -Math.sign(e.deltaY) * 0.08;
    this.targetZoom = Math.max(0.78, Math.min(1.48, this.targetZoom + delta));
  };

  private handleWindowBlur = (): void => {
    this.clearPointers();
  };

  private handleVisibilityChange = (): void => {
    if (document.hidden) {
      this.clearPointers();
    }
  };

  private clearPointers(): void {
    this.pointers.clear();
    if (this.isPulling) {
      this.isPulling = false;
      this.slingshotPos = { ...PHYSICS_CONSTANTS.SLINGSHOT_ANCHOR };
    }
    this.isPanning = false;
    this.activePointerId = null;
  }

  private bindInputEvents(): void {
    this.canvas.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
    this.canvas.addEventListener('wheel', this.onWheel, { passive: false });
  }

  private unbindInputEvents(): void {
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    this.canvas.removeEventListener('wheel', this.onWheel);
  }
}
