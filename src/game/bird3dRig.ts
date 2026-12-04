import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { BirdType } from './types';

export type Bird3DPose = 'idle' | 'aiming' | 'flight';

let cachedSoftwareGl: boolean | null = null;

/**
 * Detects software WebGL rasterizers (SwiftShader, llvmpipe, WARP) from the GPU renderer string.
 */
export function detectSoftwareGl(): boolean {
  if (cachedSoftwareGl !== null) return cachedSoftwareGl;
  if (typeof document === 'undefined') {
    cachedSoftwareGl = true;
    return true;
  }
  try {
    const probeCanvas = document.createElement('canvas');
    const gl =
      (probeCanvas.getContext('webgl2') as WebGL2RenderingContext | null) ||
      (probeCanvas.getContext('webgl') as WebGLRenderingContext | null);
    if (!gl) {
      cachedSoftwareGl = true;
      return true;
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    cachedSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    return cachedSoftwareGl;
  } catch {
    cachedSoftwareGl = true;
    return true;
  }
}

export interface BirdRigParts {
  root: THREE.Group;
  upperBeak: THREE.Object3D;
  lowerBeak: THREE.Object3D;
  leftBrow: THREE.Object3D;
  rightBrow: THREE.Object3D;
  leftWing: THREE.Object3D;
  rightWing: THREE.Object3D;
  crestGroup: THREE.Object3D;
  ember?: THREE.Mesh;
}

function createExtrudedFeather(
  length: number,
  width: number,
  depth: number,
  curveBias = 0.12
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.quadraticCurveTo(width * 0.65, length * 0.45 + curveBias, width * 0.18, length);
  shape.quadraticCurveTo(0, length * 1.08, -width * 0.18, length * 0.96);
  shape.quadraticCurveTo(-width * 0.58, length * 0.42, 0, 0);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: depth * 0.45,
    bevelSize: width * 0.16,
    bevelSegments: 2,
    curveSegments: 10,
  });
  geo.translate(0, 0, -depth * 0.5);
  return geo;
}

function createBrowGeometry(width: number, height: number, depth: number): THREE.ExtrudeGeometry {
  const hw = width * 0.5;
  const hh = height * 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hh * 0.7);
  shape.lineTo(hw, -hh);
  shape.lineTo(hw * 0.95, hh);
  shape.lineTo(-hw * 0.95, hh * 0.85);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: depth * 0.32,
    bevelSize: height * 0.18,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -depth * 0.5);
  return geo;
}

/**
 * Builds a richly sculpted 10-16 part procedural 3D character model (THREE.Group)
 * for each Angry Bird species with PBR materials (clearcoat, sheen, metalness contrast).
 * Facing direction: +Z is front, +Y is up, +X is right.
 */
export function buildBird3DModel(type: BirdType, pose: Bird3DPose = 'idle'): BirdRigParts {
  const root = new THREE.Group();
  root.name = `bird-3d-${type}`;

  // Shared high-gloss cornea eyeball & beak PBR materials
  const scleraMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.08,
    metalness: 0.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
  });
  const pupilMat = new THREE.MeshPhysicalMaterial({
    color: 0x0b0f19,
    roughness: 0.05,
    metalness: 0.08,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
  });
  const beakUpperMat = new THREE.MeshPhysicalMaterial({
    color: 0xf59e0b,
    roughness: 0.24,
    metalness: 0.04,
    clearcoat: 0.65,
    clearcoatRoughness: 0.18,
  });
  const beakLowerMat = new THREE.MeshPhysicalMaterial({
    color: 0xd97706,
    roughness: 0.28,
    metalness: 0.04,
    clearcoat: 0.5,
    clearcoatRoughness: 0.22,
  });
  const mouthMat = new THREE.MeshStandardMaterial({
    color: 0x6b1111,
    roughness: 0.78,
    metalness: 0.0,
    envMapIntensity: 0.35,
  });
  const jetFeatherMat = new THREE.MeshStandardMaterial({
    color: 0x11131a,
    roughness: 0.56,
    metalness: 0.04,
    envMapIntensity: 0.45,
  });

  // Species-specific rich saturated PBR plumage materials (calibrated for ACES Filmic)
  let bodyMat: THREE.MeshPhysicalMaterial;
  let bellyMat: THREE.MeshStandardMaterial;
  let browMat: THREE.MeshStandardMaterial;

  if (type === 'red') {
    bodyMat = new THREE.MeshPhysicalMaterial({
      color: 0xb91212,
      roughness: 0.52,
      metalness: 0.0,
      sheen: 0.28,
      sheenColor: new THREE.Color(0xef4444),
      sheenRoughness: 0.7,
      clearcoat: 0.1,
      clearcoatRoughness: 0.45,
      envMapIntensity: 0.52,
    });
    bellyMat = new THREE.MeshStandardMaterial({
      color: 0xf6e3ba,
      roughness: 0.78,
      metalness: 0.0,
      envMapIntensity: 0.42,
    });
    browMat = new THREE.MeshStandardMaterial({
      color: 0x121010,
      roughness: 0.5,
      metalness: 0.04,
      envMapIntensity: 0.45,
    });
  } else if (type === 'yellow') {
    bodyMat = new THREE.MeshPhysicalMaterial({
      color: 0xeab308,
      roughness: 0.46,
      metalness: 0.0,
      sheen: 0.25,
      sheenColor: new THREE.Color(0xfef08a),
      sheenRoughness: 0.6,
      clearcoat: 0.14,
      clearcoatRoughness: 0.38,
      envMapIntensity: 0.52,
    });
    bellyMat = new THREE.MeshStandardMaterial({
      color: 0xfcf4d6,
      roughness: 0.76,
      metalness: 0.0,
      envMapIntensity: 0.42,
    });
    browMat = new THREE.MeshStandardMaterial({
      color: 0x8c1919,
      roughness: 0.48,
      metalness: 0.04,
      envMapIntensity: 0.45,
    });
  } else if (type === 'blue') {
    bodyMat = new THREE.MeshPhysicalMaterial({
      color: 0x1d4ed8,
      roughness: 0.42,
      metalness: 0.0,
      sheen: 0.3,
      sheenColor: new THREE.Color(0x60a5fa),
      sheenRoughness: 0.55,
      clearcoat: 0.22,
      clearcoatRoughness: 0.32,
      envMapIntensity: 0.58,
    });
    bellyMat = new THREE.MeshStandardMaterial({
      color: 0xbfdbfe,
      roughness: 0.74,
      metalness: 0.0,
      envMapIntensity: 0.45,
    });
    browMat = new THREE.MeshStandardMaterial({
      color: 0x172554,
      roughness: 0.48,
      metalness: 0.04,
      envMapIntensity: 0.45,
    });
  } else {
    // Black Bomb Bird
    bodyMat = new THREE.MeshPhysicalMaterial({
      color: 0x171c26,
      roughness: 0.42,
      metalness: 0.08,
      sheen: 0.22,
      sheenColor: new THREE.Color(0x475569),
      sheenRoughness: 0.6,
      clearcoat: 0.18,
      clearcoatRoughness: 0.35,
      envMapIntensity: 0.62,
    });
    bellyMat = new THREE.MeshStandardMaterial({
      color: 0x646c78,
      roughness: 0.72,
      metalness: 0.04,
      envMapIntensity: 0.45,
    });
    browMat = new THREE.MeshStandardMaterial({
      color: 0x991b1b,
      roughness: 0.46,
      metalness: 0.04,
      envMapIntensity: 0.48,
    });
  }

  // 1. PRIMARY SCULPTED BODY SILHOUETTE (LatheGeometry — organic plump 3D volume)
  let bodyMesh: THREE.Mesh;
  if (type === 'yellow') {
    // Aerodynamic rounded-cone wedge (Chuck!)
    const pts: THREE.Vector2[] = [];
    for (let i = 0; i <= 20; i++) {
      const t = i / 20;
      const y = -0.82 + t * 1.88;
      // Wide rounded base tapering smoothly to an aerodynamic rounded apex
      const r =
        t < 0.16
          ? Math.sin((t / 0.16) * (Math.PI * 0.5)) * 1.06
          : Math.pow(1 - (t - 0.16) / 0.84, 0.82) * 1.06 * (0.98 + 0.05 * Math.sin(t * Math.PI));
      pts.push(new THREE.Vector2(Math.max(0.001, r), y));
    }
    const bodyGeo = new THREE.LatheGeometry(pts, 36);
    bodyGeo.scale(1.04, 1.0, 0.94);
    bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
  } else if (type === 'black') {
    // Heavy pear-bomb silhouette
    const pts: THREE.Vector2[] = [];
    for (let i = 0; i <= 22; i++) {
      const t = i / 22;
      const a = t * Math.PI;
      const sinA = Math.sin(a);
      const y = -Math.cos(a) * 1.08;
      // Heavier base, subtly tapered dome near the brass collar
      const pearFactor = 1.04 - 0.14 * Math.pow(t, 1.4);
      const r = Math.max(0.001, sinA * 1.05 * pearFactor);
      pts.push(new THREE.Vector2(r, y));
    }
    const bodyGeo = new THREE.LatheGeometry(pts, 36);
    bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
  } else {
    // Plump expressive cardinal / bluebird ovoid
    const pts: THREE.Vector2[] = [];
    for (let i = 0; i <= 22; i++) {
      const t = i / 22;
      const a = t * Math.PI;
      const sinA = Math.sin(a);
      const y = -Math.cos(a) * (type === 'blue' ? 0.94 : 1.0);
      const fullness = 1.02 + 0.07 * Math.sin(t * Math.PI * 1.15);
      const r = Math.max(0.001, sinA * 0.98 * fullness);
      pts.push(new THREE.Vector2(r, y));
    }
    const bodyGeo = new THREE.LatheGeometry(pts, 36);
    bodyGeo.scale(1.03, 1.0, 0.98);
    bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
  }
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  root.add(bodyMesh);

  // 2. SCULPTED 3D BELLY PATCH
  const bellyGeo = new THREE.SphereGeometry(0.74, 24, 18);
  const bellyMesh = new THREE.Mesh(bellyGeo, bellyMat);
  if (type === 'yellow') {
    bellyMesh.scale.set(0.95, 0.68, 0.72);
    bellyMesh.position.set(0, -0.34, 0.44);
  } else if (type === 'black') {
    bellyMesh.scale.set(0.84, 0.74, 0.7);
    bellyMesh.position.set(0, -0.36, 0.56);
  } else {
    bellyMesh.scale.set(0.88, 0.72, 0.74);
    bellyMesh.position.set(0, -0.34, 0.5);
  }
  root.add(bellyMesh);

  // Optional forehead white/gray spot for Black Bird
  if (type === 'black') {
    const spotGeo = new THREE.SphereGeometry(0.24, 18, 14);
    const spotMesh = new THREE.Mesh(spotGeo, bellyMat);
    spotMesh.scale.set(1.15, 0.85, 0.4);
    spotMesh.position.set(0, 0.48, 0.86);
    root.add(spotMesh);
  }

  // 3. SCULPTED 3D SIDE WINGLETS (adds tactile 3D character depth!)
  const wingGeo = new THREE.SphereGeometry(0.32, 18, 14);
  const leftWing = new THREE.Mesh(wingGeo, bodyMat);
  leftWing.scale.set(0.45, 0.95, 1.25);
  leftWing.position.set(-0.96, -0.1, -0.04);
  leftWing.rotation.set(0.18, -0.12, 0.28);

  const rightWing = new THREE.Mesh(wingGeo, bodyMat);
  rightWing.scale.set(0.45, 0.95, 1.25);
  rightWing.position.set(0.96, -0.1, -0.04);
  rightWing.rotation.set(0.18, 0.12, -0.28);
  root.add(leftWing, rightWing);

  // 4. HEAD CREST / BOMB FUSE CAP
  const crestGroup = new THREE.Group();
  let ember: THREE.Mesh | undefined;

  if (type === 'red') {
    const plume1 = new THREE.Mesh(createExtrudedFeather(0.62, 0.24, 0.1), bodyMat);
    plume1.position.set(0, 0.92, 0.05);
    plume1.rotation.set(-0.42, 0, 0.14);
    const plume2 = new THREE.Mesh(createExtrudedFeather(0.46, 0.2, 0.09), bodyMat);
    plume2.position.set(0, 0.86, -0.14);
    plume2.rotation.set(-0.85, 0, -0.12);
    crestGroup.add(plume1, plume2);
  } else if (type === 'yellow') {
    // Swept aerodynamic golden-black mohawk tufts
    for (let i = 0; i < 3; i++) {
      const f = new THREE.Mesh(
        createExtrudedFeather(0.54 - i * 0.09, 0.18, 0.08),
        i === 0 ? jetFeatherMat : bodyMat
      );
      f.position.set(0, 0.95 - i * 0.08, -0.04 - i * 0.14);
      f.rotation.set(-0.55 - i * 0.24, 0, (i - 1) * 0.1);
      crestGroup.add(f);
    }
  } else if (type === 'blue') {
    const f1 = new THREE.Mesh(createExtrudedFeather(0.48, 0.2, 0.08), bodyMat);
    f1.position.set(0, 0.86, 0.08);
    f1.rotation.set(-0.22, 0, 0.16);
    const f2 = new THREE.Mesh(createExtrudedFeather(0.36, 0.16, 0.07), bodyMat);
    f2.position.set(0, 0.82, -0.08);
    f2.rotation.set(-0.62, 0, -0.18);
    crestGroup.add(f1, f2);
  } else {
    // Black Bomb Bird: Brushed metallic collar + curved braided rope fuse + glowing ember!
    const collarMat = new THREE.MeshStandardMaterial({
      color: 0x9ca3af,
      roughness: 0.24,
      metalness: 0.86,
    });
    const brassRingMat = new THREE.MeshStandardMaterial({
      color: 0xd97706,
      roughness: 0.28,
      metalness: 0.82,
    });
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.24, 24), collarMat);
    cap.position.set(0, 1.02, 0);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.045, 12, 24), brassRingMat);
    ring.rotation.x = Math.PI * 0.5;
    ring.position.set(0, 0.96, 0);

    const fuseCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 1.12, 0),
      new THREE.Vector3(0.05, 1.38, -0.05),
      new THREE.Vector3(0.18, 1.56, -0.12),
      new THREE.Vector3(0.34, 1.52, -0.06),
    ]);
    const fuseMat = new THREE.MeshStandardMaterial({
      color: 0xd6b588,
      roughness: 0.88,
      metalness: 0.0,
    });
    const fuseMesh = new THREE.Mesh(new THREE.TubeGeometry(fuseCurve, 18, 0.065, 10, false), fuseMat);

    const emberMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: new THREE.Color(0xff5a00),
      emissiveIntensity: 2.4,
      roughness: 0.2,
    });
    ember = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 14), emberMat);
    ember.position.set(0.35, 1.51, -0.05);

    const emberHalo = new THREE.Mesh(
      new THREE.SphereGeometry(0.2, 12, 12),
      new THREE.MeshBasicMaterial({
        color: 0xf97316,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      })
    );
    emberHalo.position.copy(ember.position);

    crestGroup.add(cap, ring, fuseMesh, ember, emberHalo);
  }
  root.add(crestGroup);

  // 5. FANNED 3D BEVELED TAIL FEATHERS
  const tailGroup = new THREE.Group();
  const tailCount = type === 'black' ? 2 : 3;
  for (let i = 0; i < tailCount; i++) {
    const spread = (i - (tailCount - 1) * 0.5) * 0.34;
    const tf = new THREE.Mesh(createExtrudedFeather(0.5, 0.16, 0.05), jetFeatherMat);
    tf.position.set(0, -0.06, -0.94);
    tf.rotation.set(-Math.PI * 0.56 + spread * 0.5, spread * 0.45, spread * 0.25);
    tailGroup.add(tf);
  }
  root.add(tailGroup);

  // 6. GLOSSY PROTRUDING 3D EYES + SPECIES EYE RINGS
  const eyeY = type === 'yellow' ? 0.05 : 0.12;
  const eyeZ = type === 'yellow' ? 0.72 : 0.82;
  const eyeSpacing = type === 'blue' ? 0.3 : 0.27;
  const eyeRadius = type === 'blue' ? 0.25 : 0.23;

  const eyeGeo = new THREE.SphereGeometry(eyeRadius, 22, 18);
  const pupilGeo = new THREE.SphereGeometry(eyeRadius * 0.44, 16, 14);
  const catchlightGeo = new THREE.SphereGeometry(eyeRadius * 0.16, 10, 10);
  const catchlightMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

  const createEye = (side: -1 | 1) => {
    const eyeGroup = new THREE.Group();
    eyeGroup.position.set(side * eyeSpacing, eyeY, eyeZ);

    // Subtle coral orbital mask for Blue Bird
    if (type === 'blue') {
      const mask = new THREE.Mesh(
        new THREE.TorusGeometry(eyeRadius * 1.02, 0.055, 10, 22),
        new THREE.MeshStandardMaterial({ color: 0xfb923c, roughness: 0.65 })
      );
      mask.position.z = -0.02;
      eyeGroup.add(mask);
    }

    // Subtle shadow socket ring for depth
    const socket = new THREE.Mesh(
      new THREE.TorusGeometry(eyeRadius * 0.98, 0.024, 8, 22),
      new THREE.MeshStandardMaterial({ color: 0x261209, roughness: 0.8 })
    );
    socket.position.z = 0.02;
    eyeGroup.add(socket);

    const ball = new THREE.Mesh(eyeGeo, scleraMat);
    ball.scale.set(1, 1.05, 0.78);
    eyeGroup.add(ball);

    const pupil = new THREE.Mesh(pupilGeo, pupilMat);
    pupil.position.set(side * -0.03, -0.01, eyeRadius * 0.65);
    eyeGroup.add(pupil);

    const glint = new THREE.Mesh(catchlightGeo, catchlightMat);
    glint.position.set(side * -0.06 + 0.04, 0.06, eyeRadius * 0.82);
    eyeGroup.add(glint);

    return eyeGroup;
  };

  root.add(createEye(-1), createEye(1));

  // 7. FURROWED 3D ANGRY EYEBROWS (Beveled ExtrudeGeometry)
  const browW = type === 'black' ? 0.56 : type === 'blue' ? 0.36 : 0.48;
  const browH = type === 'black' ? 0.18 : type === 'blue' ? 0.1 : 0.15;
  const browGeo = createBrowGeometry(browW, browH, 0.12);

  const leftBrow = new THREE.Mesh(browGeo, browMat);
  const rightBrow = new THREE.Mesh(browGeo, browMat);

  const browTilt = type === 'blue' ? 0.18 : 0.34;
  leftBrow.position.set(-eyeSpacing - 0.02, eyeY + eyeRadius * 0.95, eyeZ + 0.14);
  leftBrow.rotation.set(0.1, -0.22, -browTilt);

  rightBrow.position.set(eyeSpacing + 0.02, eyeY + eyeRadius * 0.95, eyeZ + 0.14);
  rightBrow.rotation.set(0.1, 0.22, browTilt);

  root.add(leftBrow, rightBrow);

  // 8. ARTICULATED 3D DIAMOND BEAK (Upper + hinged lower mandible, clean tucked mouth)
  const beakGroup = new THREE.Group();
  beakGroup.position.set(0, eyeY - 0.22, eyeZ + 0.06);

  const upperBeak = new THREE.Group();
  const upperCone = new THREE.Mesh(
    new THREE.ConeGeometry(type === 'blue' ? 0.25 : 0.32, type === 'yellow' ? 0.74 : 0.64, 4),
    beakUpperMat
  );
  upperCone.rotation.x = Math.PI * 0.52;
  upperCone.rotation.y = Math.PI * 0.25;
  upperCone.scale.set(1.12, 1.0, 0.76);
  upperCone.position.set(0, 0.05, 0.25);
  upperBeak.add(upperCone);

  const lowerBeak = new THREE.Group();
  const lowerCone = new THREE.Mesh(
    new THREE.ConeGeometry(type === 'blue' ? 0.19 : 0.25, type === 'yellow' ? 0.54 : 0.46, 4),
    beakLowerMat
  );
  lowerCone.rotation.x = Math.PI * 0.48;
  lowerCone.rotation.y = Math.PI * 0.25;
  lowerCone.scale.set(1.02, 1.0, 0.66);
  lowerCone.position.set(0, -0.07, 0.18);
  lowerBeak.add(lowerCone);

  // Recessed dark mouth cavity — only visible when beak opens in battle-cry flight pose
  const mouthInterior = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), mouthMat);
  mouthInterior.scale.set(0.92, 0.65, 0.55);
  mouthInterior.position.set(0, -0.02, 0.04);
  mouthInterior.name = 'mouth-cavity';
  mouthInterior.visible = false;

  beakGroup.add(mouthInterior, upperBeak, lowerBeak);
  root.add(beakGroup);

  const parts: BirdRigParts = {
    root,
    upperBeak,
    lowerBeak,
    leftBrow,
    rightBrow,
    leftWing,
    rightWing,
    crestGroup,
    ember,
  };

  applyBird3DPose(parts, pose);
  return parts;
}

export function applyBird3DPose(parts: BirdRigParts, pose: Bird3DPose): void {
  const mouth = parts.root.getObjectByName('mouth-cavity');
  if (pose === 'flight') {
    // Open battle-cry beak & swept-back wings!
    parts.upperBeak.rotation.x = -0.24;
    parts.lowerBeak.rotation.x = 0.5;
    parts.leftWing.rotation.z = 0.68;
    parts.rightWing.rotation.z = -0.68;
    if (mouth) mouth.visible = true;
  } else if (pose === 'aiming') {
    // Focused determined scowl & tucked wings
    parts.upperBeak.rotation.x = 0.04;
    parts.lowerBeak.rotation.x = -0.04;
    parts.leftWing.rotation.z = 0.14;
    parts.rightWing.rotation.z = -0.14;
    if (mouth) mouth.visible = false;
  } else {
    parts.upperBeak.rotation.x = 0;
    parts.lowerBeak.rotation.x = 0;
    parts.leftWing.rotation.z = 0.28;
    parts.rightWing.rotation.z = -0.28;
    if (mouth) mouth.visible = false;
  }
}

export function disposeObject3D(obj: THREE.Object3D): void {
  obj.traverse((node) => {
    if (node instanceof THREE.Mesh) {
      node.geometry?.dispose();
      const mats = Array.isArray(node.material) ? node.material : [node.material];
      for (const m of mats) {
        m?.dispose();
      }
    }
  });
}

export type Bird3DSpriteMap = Record<BirdType, Record<Bird3DPose, HTMLCanvasElement>>;

let cachedSpriteBank: Bird3DSpriteMap | null = null;
let bakingFailed = false;

/**
 * Bakes crisp 256×256 studio-lit 3D PBR sprites for all 4 birds × 3 expressive poses
 * using a temporary offscreen Three.js WebGLRenderer + RoomEnvironment, then disposes
 * all WebGL resources cleanly so live Box2D gameplay runs at a locked 60fps.
 */
export function getBird3DSpriteBank(): Bird3DSpriteMap | null {
  if (cachedSpriteBank) return cachedSpriteBank;
  if (bakingFailed || typeof document === 'undefined') return null;

  const isSoftwareGl = detectSoftwareGl();
  const size = isSoftwareGl ? 192 : 256;

  let renderer: THREE.WebGLRenderer | null = null;
  let envRT: THREE.WebGLRenderTarget | null = null;
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: true,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    renderer.setSize(size, size, false);
    renderer.setPixelRatio(1);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.94;
    renderer.setClearColor(0x000000, 0);

    const scene = new THREE.Scene();

    // Studio IBL reflections via RoomEnvironment
    const pmrem = new THREE.PMREMGenerator(renderer);
    envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    pmrem.dispose();

    // Balanced 3-Point Warm/Cool Studio Rig for deep rich color & crisp 3D volume
    const hemi = new THREE.HemisphereLight(0xd8ecff, 0x6b3a18, 0.72);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff4de, 1.55);
    keyLight.position.set(3.2, 4.4, 4.6);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xffd78c, 1.15);
    rimLight.position.set(-4.2, 2.8, -3.4);
    scene.add(rimLight);

    const fillLight = new THREE.DirectionalLight(0x93c5fd, 0.45);
    fillLight.position.set(-2.5, -1.2, 3.2);
    scene.add(fillLight);

    // Slight telephoto PerspectiveCamera gives authentic 3D parallax without distortion
    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 20);
    camera.position.set(0, 0.18, 5.4);
    camera.lookAt(0, 0.08, 0);

    const birds: BirdType[] = ['red', 'yellow', 'blue', 'black'];
    const poses: Bird3DPose[] = ['idle', 'aiming', 'flight'];

    const bank = {} as Bird3DSpriteMap;

    for (const birdType of birds) {
      bank[birdType] = {} as Record<Bird3DPose, HTMLCanvasElement>;
      const rig = buildBird3DModel(birdType, 'idle');

      // 3/4 hero angle facing right (+X toward the pigs' fortress) so both eyes, 3D beak,
      // furrowed brows, crest, and feathered tail read with unmistakable 3D volume!
      rig.root.rotation.y = 1.02; // ~58 deg toward viewer-right
      rig.root.rotation.x = 0.06;
      if (birdType === 'black') {
        rig.root.position.y = -0.16;
        rig.root.scale.setScalar(0.88);
      } else if (birdType === 'yellow') {
        rig.root.position.y = -0.06;
        rig.root.scale.setScalar(0.92);
      } else {
        rig.root.position.y = -0.06;
        rig.root.scale.setScalar(0.95);
      }

      scene.add(rig.root);

      for (const pose of poses) {
        applyBird3DPose(rig, pose);
        if (pose === 'aiming') {
          rig.root.rotation.z = 0.12;
          rig.root.rotation.y = 1.12;
        } else if (pose === 'flight') {
          rig.root.rotation.z = -0.08;
          rig.root.rotation.y = 1.06;
        } else {
          rig.root.rotation.z = 0;
          rig.root.rotation.y = 1.02;
        }

        renderer.render(scene, camera);

        const out = document.createElement('canvas');
        out.width = size;
        out.height = size;
        const octx = out.getContext('2d');
        if (octx) {
          octx.drawImage(renderer.domElement, 0, 0);
        }
        bank[birdType][pose] = out;
      }

      scene.remove(rig.root);
      disposeObject3D(rig.root);
    }

    cachedSpriteBank = bank;
    return bank;
  } catch (err) {
    console.warn('3D bird studio baking fallback activated:', err);
    bakingFailed = true;
    return null;
  } finally {
    envRT?.dispose();
    if (renderer) {
      renderer.dispose();
    }
  }
}
