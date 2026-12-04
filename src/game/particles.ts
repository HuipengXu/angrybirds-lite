import type { BirdType, MaterialType } from './types';

export type ParticleKind =
  | 'wood'
  | 'ice'
  | 'stone'
  | 'feather'
  | 'smoke'
  | 'fire'
  | 'pigpop'
  | 'spark';

interface PooledParticle {
  active: boolean;
  kind: ParticleKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  aspect: number;
  angle: number;
  spin: number;
  age: number;
  life: number;
  gravityScale: number;
  color: string;
  stroke: string;
}

interface PooledFloater {
  active: boolean;
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  scale: number;
  age: number;
  life: number;
}

interface PooledShockwave {
  active: boolean;
  x: number;
  y: number;
  maxRadius: number;
  color: string;
  age: number;
  life: number;
}

const MAX_PARTICLES = 260;
const MAX_FLOATERS = 36;
const MAX_SHOCKWAVES = 14;

/**
 * Zero-GC pre-allocated particle, shockwave, and score floater pool.
 */
export class ParticlePool {
  public readonly particles: PooledParticle[] = [];
  public readonly floaters: PooledFloater[] = [];
  public readonly shockwaves: PooledShockwave[] = [];
  private pCursor = 0;
  private fCursor = 0;
  private sCursor = 0;

  constructor() {
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({
        active: false,
        kind: 'wood',
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        size: 0.2,
        aspect: 1,
        angle: 0,
        spin: 0,
        age: 0,
        life: 0.6,
        gravityScale: 1,
        color: '#d97706',
        stroke: '#451a03',
      });
    }
    for (let i = 0; i < MAX_FLOATERS; i++) {
      this.floaters.push({
        active: false,
        x: 0,
        y: 0,
        vy: 2.2,
        text: '',
        color: '#fde047',
        scale: 1,
        age: 0,
        life: 0.95,
      });
    }
    for (let i = 0; i < MAX_SHOCKWAVES; i++) {
      this.shockwaves.push({
        active: false,
        x: 0,
        y: 0,
        maxRadius: 3.5,
        color: '#fb923c',
        age: 0,
        life: 0.38,
      });
    }
  }

  public clear(): void {
    for (let i = 0; i < MAX_PARTICLES; i++) this.particles[i].active = false;
    for (let i = 0; i < MAX_FLOATERS; i++) this.floaters[i].active = false;
    for (let i = 0; i < MAX_SHOCKWAVES; i++) this.shockwaves[i].active = false;
  }

  private nextParticle(): PooledParticle {
    const p = this.particles[this.pCursor];
    this.pCursor = (this.pCursor + 1) % MAX_PARTICLES;
    p.active = true;
    p.age = 0;
    return p;
  }

  public spawnMaterialBurst(
    x: number,
    y: number,
    material: MaterialType,
    count: number
  ): void {
    for (let i = 0; i < count; i++) {
      const p = this.nextParticle();
      const angle = Math.random() * Math.PI * 2;
      const speed = 2.4 + Math.random() * 7.2;
      p.x = x + (Math.random() - 0.5) * 0.45;
      p.y = y + (Math.random() - 0.5) * 0.45;
      p.vx = Math.cos(angle) * speed;
      p.vy = Math.sin(angle) * speed + 2.5;
      p.angle = Math.random() * Math.PI * 2;
      p.spin = (Math.random() - 0.5) * 14;
      p.life = 0.55 + Math.random() * 0.45;
      p.gravityScale = 1.0;

      if (material === 'ice') {
        p.kind = 'ice';
        p.size = 0.16 + Math.random() * 0.18;
        p.aspect = 1.4;
        p.color = i % 2 === 0 ? '#bae6fd' : '#7dd3fc';
        p.stroke = '#0369a1';
      } else if (material === 'stone' || material === 'boulder') {
        p.kind = 'stone';
        p.size = 0.15 + Math.random() * 0.2;
        p.aspect = 1.15;
        p.color = i % 2 === 0 ? '#94a3b8' : '#64748b';
        p.stroke = '#1e293b';
      } else {
        p.kind = 'wood';
        p.size = 0.14 + Math.random() * 0.2;
        p.aspect = 2.4;
        p.color = i % 2 === 0 ? '#d98a36' : '#b46924';
        p.stroke = '#4a260a';
      }
    }
  }

  public spawnFeathers(x: number, y: number, birdType: BirdType, count = 8): void {
    const color =
      birdType === 'red'
        ? '#ef4444'
        : birdType === 'yellow'
        ? '#facc15'
        : birdType === 'blue'
        ? '#3b82f6'
        : '#374151';

    for (let i = 0; i < count; i++) {
      const p = this.nextParticle();
      const angle = Math.random() * Math.PI * 2;
      const speed = 1.8 + Math.random() * 4.5;
      p.kind = 'feather';
      p.x = x;
      p.y = y;
      p.vx = Math.cos(angle) * speed;
      p.vy = Math.sin(angle) * speed + 1.8;
      p.size = 0.18 + Math.random() * 0.12;
      p.aspect = 2.1;
      p.angle = angle;
      p.spin = (Math.random() - 0.5) * 8;
      p.life = 0.8 + Math.random() * 0.55;
      p.gravityScale = 0.22;
      p.color = color;
      p.stroke = '#1c1917';
    }
  }

  public spawnPigPop(x: number, y: number): void {
    this.spawnShockwave(x, y, 1.9, '#bef264', 0.28);
    for (let i = 0; i < 16; i++) {
      const p = this.nextParticle();
      const angle = (i / 16) * Math.PI * 2 + Math.random() * 0.3;
      const speed = 1.6 + Math.random() * 4.6;
      p.kind = i % 3 === 0 ? 'spark' : 'pigpop';
      p.x = x;
      p.y = y;
      p.vx = Math.cos(angle) * speed;
      p.vy = Math.sin(angle) * speed + 1.4;
      p.size = i % 3 === 0 ? 0.15 : 0.26 + Math.random() * 0.24;
      p.aspect = 1;
      p.angle = Math.random() * Math.PI * 2;
      p.spin = (Math.random() - 0.5) * 6;
      p.life = 0.45 + Math.random() * 0.35;
      p.gravityScale = -0.18;
      p.color = i % 3 === 0 ? '#fde047' : '#d9f99d';
      p.stroke = '#3f6212';
    }
  }

  public spawnExplosion(x: number, y: number, radius: number): void {
    this.spawnShockwave(x, y, radius * 1.15, '#fb923c', 0.38);
    this.spawnShockwave(x, y, radius * 0.72, '#fef08a', 0.24);

    for (let i = 0; i < 28; i++) {
      const p = this.nextParticle();
      const angle = Math.random() * Math.PI * 2;
      const speed = 3.2 + Math.random() * 10.5;
      const isFire = i < 16;
      p.kind = isFire ? 'fire' : 'smoke';
      p.x = x + (Math.random() - 0.5) * 0.4;
      p.y = y + (Math.random() - 0.5) * 0.4;
      p.vx = Math.cos(angle) * speed;
      p.vy = Math.sin(angle) * speed + 2.0;
      p.size = isFire ? 0.32 + Math.random() * 0.35 : 0.42 + Math.random() * 0.4;
      p.aspect = 1;
      p.angle = Math.random() * Math.PI * 2;
      p.spin = (Math.random() - 0.5) * 5;
      p.life = isFire ? 0.35 + Math.random() * 0.28 : 0.65 + Math.random() * 0.45;
      p.gravityScale = isFire ? -0.15 : -0.3;
      p.color = isFire
        ? i % 2 === 0
          ? '#fb923c'
          : '#fef08a'
        : '#52525b';
      p.stroke = isFire ? '#9a3412' : '#27272a';
    }
  }

  public spawnFuseSpark(x: number, y: number): void {
    const p = this.nextParticle();
    const angle = Math.random() * Math.PI * 2;
    const speed = 1.1 + Math.random() * 2.6;
    p.kind = 'spark';
    p.x = x;
    p.y = y;
    p.vx = Math.cos(angle) * speed;
    p.vy = Math.sin(angle) * speed + 1.5;
    p.size = 0.09 + Math.random() * 0.08;
    p.aspect = 1.6;
    p.angle = angle;
    p.spin = (Math.random() - 0.5) * 16;
    p.life = 0.22 + Math.random() * 0.18;
    p.gravityScale = 0.35;
    p.color = Math.random() > 0.4 ? '#fef08a' : '#fb923c';
    p.stroke = '#9a3412';
  }

  public spawnConfettiBurst(x: number, y: number, count = 24): void {
    const palette = ['#facc15', '#ef4444', '#38bdf8', '#4ade80', '#fb923c', '#f472b6'];
    for (let i = 0; i < count; i++) {
      const p = this.nextParticle();
      const angle = (Math.PI * 0.15) + Math.random() * (Math.PI * 0.7);
      const speed = 4.2 + Math.random() * 7.8;
      p.kind = 'feather';
      p.x = x + (Math.random() - 0.5) * 1.2;
      p.y = y + Math.random() * 0.6;
      p.vx = Math.cos(angle) * speed * (Math.random() > 0.5 ? 1 : -1) * 0.65;
      p.vy = Math.sin(angle) * speed;
      p.size = 0.16 + Math.random() * 0.12;
      p.aspect = 1.8;
      p.angle = Math.random() * Math.PI * 2;
      p.spin = (Math.random() - 0.5) * 12;
      p.life = 1.1 + Math.random() * 0.7;
      p.gravityScale = 0.34;
      p.color = palette[i % palette.length];
      p.stroke = '#2b180b';
    }
  }

  public spawnShockwave(
    x: number,
    y: number,
    maxRadius: number,
    color: string,
    life = 0.35
  ): void {
    const s = this.shockwaves[this.sCursor];
    this.sCursor = (this.sCursor + 1) % MAX_SHOCKWAVES;
    s.active = true;
    s.x = x;
    s.y = y;
    s.maxRadius = maxRadius;
    s.color = color;
    s.age = 0;
    s.life = life;
  }

  public spawnScoreFloater(
    x: number,
    y: number,
    text: string,
    color = '#fde047',
    scale = 1
  ): void {
    const f = this.floaters[this.fCursor];
    this.fCursor = (this.fCursor + 1) % MAX_FLOATERS;
    f.active = true;
    f.x = x;
    f.y = y;
    f.vy = 2.3;
    f.text = text;
    f.color = color;
    f.scale = scale;
    f.age = 0;
    f.life = 1.0;
  }

  public update(dt: number, gravity: number): void {
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        continue;
      }
      p.vy += gravity * p.gravityScale * dt;
      const drag = p.kind === 'feather' ? 0.94 : p.kind === 'smoke' ? 0.95 : 0.99;
      p.vx *= drag;
      p.vy *= drag;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.y < 0.05 && p.vy < 0) {
        p.y = 0.05;
        p.vy *= -0.35;
        p.vx *= 0.7;
      }
      p.angle += p.spin * dt;
    }

    for (let i = 0; i < MAX_FLOATERS; i++) {
      const f = this.floaters[i];
      if (!f.active) continue;
      f.age += dt;
      if (f.age >= f.life) {
        f.active = false;
        continue;
      }
      f.y += f.vy * dt;
      f.vy *= 0.96;
    }

    for (let i = 0; i < MAX_SHOCKWAVES; i++) {
      const s = this.shockwaves[i];
      if (!s.active) continue;
      s.age += dt;
      if (s.age >= s.life) {
        s.active = false;
      }
    }
  }
}
