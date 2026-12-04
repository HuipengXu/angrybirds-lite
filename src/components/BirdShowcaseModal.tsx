import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Rotate3d, Sparkles, X } from 'lucide-react';
import type { BirdType } from '../game/types';
import { BIRD_META } from '../game/physicsLogic';
import {
  applyBird3DPose,
  buildBird3DModel,
  detectSoftwareGl,
  disposeObject3D,
  type Bird3DPose,
  type BirdRigParts,
} from '../game/bird3dRig';
import { gameAudio } from '../game/audio';

interface BirdShowcaseModalProps {
  initialBird?: BirdType;
  onClose: () => void;
}

const BIRD_ORDER: BirdType[] = ['red', 'yellow', 'blue', 'black'];

const BIRD_DETAILS: Record<
  BirdType,
  { counter: string; massLabel: string; lore: string }
> = {
  red: {
    counter: '均衡破拆 · 推倒高塔',
    massLabel: '中等质量',
    lore: '拥有立体冠羽与厚重怒眉的先锋队长，飞行中点击可释放环形音爆震荡波。',
  },
  yellow: {
    counter: '专克木质结构',
    massLabel: '高速流线型',
    lore: '三角流线气动造型配三叉尾翼，触发极速冲刺后可直接凿穿多层木墙。',
  },
  blue: {
    counter: '专克冰晶玻璃',
    massLabel: '轻盈三连分裂',
    lore: '小巧灵动的冰蓝精灵，空中一键一分为三，覆盖大面积冰晶迷宫与天窗。',
  },
  black: {
    counter: '专克厚重石垒',
    massLabel: '重装爆破核心',
    lore: '配备金属雷管颈环与燃烧引信的重型炸弹鸟，高能爆破轻松粉碎钢盔卫队与石堡。',
  },
};

export function BirdShowcaseModal({
  initialBird = 'red',
  onClose,
}: BirdShowcaseModalProps) {
  const [selectedBird, setSelectedBird] = useState<BirdType>(initialBird);
  const [pose, setPose] = useState<Bird3DPose>('idle');
  const mountRef = useRef<HTMLDivElement | null>(null);

  const selectedRef = useRef<BirdType>(selectedBird);
  selectedRef.current = selectedBird;
  const poseRef = useRef<Bird3DPose>(pose);
  poseRef.current = pose;

  const swapModelRef = useRef<((type: BirdType, pose: Bird3DPose) => void) | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const width = container.clientWidth || 560;
    const height = container.clientHeight || 340;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.94;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    // Studio IBL via RoomEnvironment
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    pmrem.dispose();

    // Balanced 3-Point Warm/Cool Studio Rig
    const hemi = new THREE.HemisphereLight(0xd8ecff, 0x6b3a18, 0.74);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff4dd, 1.55);
    keyLight.position.set(3.5, 5.2, 4.5);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.left = -2.5;
      keyLight.shadow.camera.right = 2.5;
      keyLight.shadow.camera.top = 2.5;
      keyLight.shadow.camera.bottom = -2.5;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xffd89c, 1.15);
    rimLight.position.set(-4.0, 2.6, -3.5);
    scene.add(rimLight);

    // Sculpted wooden pedestal + soft radial contact shadow
    const pedestalGroup = new THREE.Group();
    pedestalGroup.position.y = -1.24;

    const baseWoodMat = new THREE.MeshStandardMaterial({
      color: 0x7c461f,
      roughness: 0.68,
      metalness: 0.04,
    });
    const brassTrimMat = new THREE.MeshStandardMaterial({
      color: 0xd97706,
      roughness: 0.25,
      metalness: 0.85,
    });
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.62, 0.22, 36), baseWoodMat);
    plinth.receiveShadow = true;
    const trim = new THREE.Mesh(new THREE.TorusGeometry(1.46, 0.035, 12, 36), brassTrimMat);
    trim.rotation.x = Math.PI * 0.5;
    trim.position.y = 0.11;

    // Soft radial contact shadow plane
    const shadowCanvas = document.createElement('canvas');
    shadowCanvas.width = 128;
    shadowCanvas.height = 128;
    const sctx = shadowCanvas.getContext('2d');
    if (sctx) {
      const sg = sctx.createRadialGradient(64, 64, 8, 64, 64, 60);
      sg.addColorStop(0, 'rgba(30, 14, 4, 0.55)');
      sg.addColorStop(1, 'rgba(30, 14, 4, 0)');
      sctx.fillStyle = sg;
      sctx.fillRect(0, 0, 128, 128);
    }
    const shadowTex = new THREE.CanvasTexture(shadowCanvas);
    const contactPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(2.3, 2.3),
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
      })
    );
    contactPlane.rotation.x = -Math.PI * 0.5;
    contactPlane.position.y = 0.13;

    pedestalGroup.add(plinth, trim, contactPlane);
    scene.add(pedestalGroup);

    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 40);
    camera.position.set(2.25, 0.95, 5.25);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enablePan = false;
    controls.minDistance = 3.0;
    controls.maxDistance = 7.4;
    controls.minPolarAngle = Math.PI * 0.18;
    controls.maxPolarAngle = Math.PI * 0.62;
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.target.set(0, 0.12, 0);
    controls.update();

    let currentRig: BirdRigParts | null = null;
    const mountBird = (type: BirdType, nextPose: Bird3DPose) => {
      if (currentRig) {
        scene.remove(currentRig.root);
        disposeObject3D(currentRig.root);
      }
      currentRig = buildBird3DModel(type, nextPose);
      currentRig.root.position.y = type === 'yellow' ? -0.22 : type === 'black' ? -0.14 : -0.1;
      scene.add(currentRig.root);
      requestRender();
    };

    let frameId = 0;
    let disposed = false;
    let renderBusy = false;
    let renderDirty = false;
    let lastTime = performance.now();
    const startTime = lastTime;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
          if (status === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 8);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 8);
      } else {
        frameId = window.setTimeout(cb, 80);
      }
    };

    function requestRender() {
      if (disposed) return;
      if (!isSoftwareGl) return; // GPU uses continuous rAF below
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        if (disposed) return;
        renderDirty = false;
        controls.update();
        renderer.render(scene, camera);
        afterDraw(() => {
          renderBusy = false;
          if (renderDirty && !disposed) requestRender();
        });
      });
    }

    swapModelRef.current = mountBird;
    mountBird(selectedRef.current, poseRef.current);

    const onControlChange = () => {
      if (isSoftwareGl) requestRender();
    };
    controls.addEventListener('change', onControlChange);

    // Smooth GPU idle turntable & gentle breathing; on software WebGL render on-demand cleanly
    if (!isSoftwareGl) {
      const animate = (now: number) => {
        if (disposed) return;
        const dt = Math.min(Math.max(0, (now - lastTime) / 1000), 0.05);
        lastTime = now;
        const t = (now - startTime) / 1000;
        if (currentRig) {
          currentRig.root.rotation.y += dt * 0.42;
          const breath = 1 + Math.sin(t * 2.8) * 0.018;
          currentRig.root.scale.set(breath, 2 - breath, breath);
          if (currentRig.ember) {
            const pulse = 0.9 + Math.sin(t * 14) * 0.25;
            currentRig.ember.scale.setScalar(pulse);
          }
        }
        controls.update();
        renderer.render(scene, camera);
        frameId = requestAnimationFrame(animate);
      };
      frameId = requestAnimationFrame(animate);
    }

    const ro = new ResizeObserver(() => {
      if (disposed || !container) return;
      const w = container.clientWidth || 560;
      const h = container.clientHeight || 340;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      if (isSoftwareGl) requestRender();
    });
    ro.observe(container);

    return () => {
      disposed = true;
      swapModelRef.current = null;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      controls.removeEventListener('change', onControlChange);
      controls.dispose();
      if (currentRig) {
        scene.remove(currentRig.root);
        disposeObject3D(currentRig.root);
      }
      disposeObject3D(pedestalGroup);
      shadowTex.dispose();
      envRT.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  useEffect(() => {
    swapModelRef.current?.(selectedBird, pose);
  }, [selectedBird, pose]);

  const meta = BIRD_META[selectedBird];
  const detail = BIRD_DETAILS[selectedBird];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#140a04]/78 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="3D 小鸟模型图鉴"
    >
      <div className="wood-panel w-full max-w-2xl rounded-3xl p-5 sm:p-6 text-[#361904] max-h-[90vh] flex flex-col gap-3.5">
        {/* Top Header */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <Rotate3d className="w-6 h-6 text-[#b45309]" />
            <div>
              <h2 className="font-display text-2xl font-black">3D 小鸟模型图鉴</h2>
              <p className="text-xs font-bold text-[#7c461f]">
                拖拽可 360° 旋转检视 Three.js 实时 PBR 3D 建模细节
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭 3D 小鸟图鉴"
            className="wood-btn-secondary w-9 h-9 flex items-center justify-center rounded-xl cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Unobstructed 3D Studio Viewport */}
        <div className="relative w-full h-[270px] sm:h-[310px] rounded-2xl overflow-hidden border-2 border-[#854d0e] bg-[radial-gradient(circle_at_50%_35%,#fff8e7_0%,#e5c896_62%,#b98952_100%)]">
          <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

          {/* Top-left Pose Toggle */}
          <div className="absolute top-3 left-3 flex items-center gap-1.5 bg-[#3c200b]/90 border border-[#854d0e] p-1 rounded-xl">
            {(
              [
                ['idle', '待机'],
                ['aiming', '蓄力'],
                ['flight', '战吼'],
              ] as Array<[Bird3DPose, string]>
            ).map(([p, label]) => (
              <button
                key={p}
                type="button"
                onClick={() => {
                  gameAudio.playUiClick();
                  setPose(p);
                }}
                className={`px-2.5 py-1 rounded-lg text-xs font-black transition-colors cursor-pointer ${
                  pose === p
                    ? 'bg-[#facc15] text-[#361904]'
                    : 'text-[#fde68a] hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Bottom-right subtle spec badge */}
          <div className="pointer-events-none absolute bottom-3 right-3 px-3 py-1.5 rounded-xl bg-[#3c200b]/88 border border-[#854d0e] text-[#fff8e7] text-xs font-bold flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-[#facc15]" />
            <span>
              {meta.skillName} · {detail.massLabel}
            </span>
          </div>
        </div>

        {/* Info & Bird Switcher Dock */}
        <div className="rounded-2xl bg-[#efe0be] border border-[#c29763] p-3.5 flex flex-col gap-2">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <span className="font-display text-lg font-black text-[#361904]">
              {meta.name}
            </span>
            <span className="text-xs font-black text-[#9a3412]">{detail.counter}</span>
          </div>
          <p className="text-xs sm:text-sm font-bold text-[#6e4621] leading-relaxed">
            {detail.lore}
          </p>
        </div>

        <div className="grid grid-cols-4 gap-2">
          {BIRD_ORDER.map((b) => {
            const bm = BIRD_META[b];
            const active = selectedBird === b;
            return (
              <button
                key={b}
                type="button"
                onClick={() => {
                  gameAudio.playUiClick();
                  setSelectedBird(b);
                }}
                className={`py-2.5 px-2 rounded-xl border-2 text-xs sm:text-sm font-black transition-transform cursor-pointer ${
                  active
                    ? 'bg-[#fff8e7] border-[#b45309] text-[#361904] -translate-y-0.5 shadow-sm'
                    : 'bg-[#e3cea3] border-[#b8925a] text-[#6e4621] hover:bg-[#efe0be]'
                }`}
              >
                {bm.name}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
