import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { ActId, GamePhase, WeatherType } from '../game/types';

export interface Scene3DProps {
  act: ActId;
  phase: GamePhase;
  weather: WeatherType;
  foresightRed: boolean;
  quakeIntensity: number; // 0..1
  monochrome: boolean;
  waterLevelRatio: number; // 0..1 for Act 2 flood rise
  valveProgress: number; // 0..100 for Act 5 spinning valve
  valveJammed: boolean;
  walkStep: number; // 0..4 for Act 6 walk & slip
  hasStone: boolean;
  thirdPerson: boolean;
  suppliesDelivered: boolean;
  timeOfDayOverride: number | null;
}

const _dummy = new THREE.Object3D();
const _targetPos = new THREE.Vector3();
const _targetLook = new THREE.Vector3();
const _color = new THREE.Color();

function createHazardTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#18181b';
    ctx.fillRect(0, 0, 256, 64);
    ctx.fillStyle = '#eab308';
    for (let x = -64; x < 320; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, 64);
      ctx.lineTo(x + 24, 0);
      ctx.lineTo(x + 48, 0);
      ctx.lineTo(x + 24, 64);
      ctx.closePath();
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  return tex;
}

function createRoadTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#1c1f26';
    ctx.fillRect(0, 0, 256, 512);
    // Asphalt speckle
    for (let i = 0; i < 1200; i++) {
      const shade = 20 + Math.floor(Math.random() * 24);
      ctx.fillStyle = `rgb(${shade},${shade + 2},${shade + 5})`;
      ctx.fillRect(Math.random() * 256, Math.random() * 512, 2, 2);
    }
    // Faded center dashed line
    ctx.fillStyle = '#a18138';
    for (let y = 16; y < 512; y += 96) {
      ctx.fillRect(122, y, 12, 46);
    }
    // Edge lines
    ctx.fillStyle = '#525866';
    ctx.fillRect(12, 0, 5, 512);
    ctx.fillRect(239, 0, 5, 512);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 8);
  return tex;
}

function createConcreteTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#272a30';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 1600; i++) {
      const v = 32 + Math.floor(Math.random() * 22);
      ctx.fillStyle = `rgba(${v},${v + 1},${v + 3},0.65)`;
      ctx.fillRect(Math.random() * 256, Math.random() * 256, 3, 3);
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.22)';
    ctx.lineWidth = 2;
    ctx.strokeRect(0, 0, 128, 128);
    ctx.strokeRect(128, 0, 128, 128);
    ctx.strokeRect(0, 128, 128, 128);
    ctx.strokeRect(128, 128, 128, 128);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  return tex;
}

function buildWreckedCar(bodyColor: number): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.78, metalness: 0.35 });
  const rustMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.92, metalness: 0.2 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x161618, roughness: 0.95, metalness: 0.05 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x1f2b36, roughness: 0.25, metalness: 0.65 });

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.7, 4.3), bodyMat);
  chassis.position.y = 0.65;
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  g.add(chassis);

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.65, 2.2), rustMat);
  cabin.position.set(0, 1.25, -0.25);
  cabin.castShadow = true;
  g.add(cabin);

  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.5, 0.08), glassMat);
  windshield.position.set(0, 1.24, 0.86);
  windshield.rotation.x = -0.32;
  g.add(windshield);

  const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.22, 0.28), rustMat);
  bumper.position.set(0, 0.42, 2.18);
  g.add(bumper);

  const wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.28, 12);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheelCoords = [
    [-1.02, 0.36, 1.3],
    [1.02, 0.36, 1.3],
    [-1.02, 0.36, -1.35],
    [1.02, 0.36, -1.35],
  ];
  for (const [wx, wy, wz] of wheelCoords) {
    const w = new THREE.Mesh(wheelGeo, tireMat);
    w.position.set(wx, wy, wz);
    g.add(w);
  }
  return g;
}

function buildRaider(scale = 1, hasPipe = false, jacketColor = 0x2c2e33): THREE.Group {
  const g = new THREE.Group();
  const coatMat = new THREE.MeshStandardMaterial({ color: jacketColor, roughness: 0.85, metalness: 0.1 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xc2987c, roughness: 0.72, metalness: 0.05 });
  const pantMat = new THREE.MeshStandardMaterial({ color: 0x1a1c20, roughness: 0.9, metalness: 0.05 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x8a929e, roughness: 0.32, metalness: 0.85 });

  // Legs
  const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.88, 0.24), pantMat);
  leftLeg.position.set(-0.18, 0.44, 0);
  g.add(leftLeg);
  const rightLeg = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.88, 0.24), pantMat);
  rightLeg.position.set(0.18, 0.44, 0);
  g.add(rightLeg);

  // Torso + shoulder pads
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.78, 0.36), coatMat);
  torso.position.set(0, 1.25, 0);
  torso.castShadow = true;
  g.add(torso);

  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.12, 0.4), metalMat);
  belt.position.set(0, 0.92, 0);
  g.add(belt);

  // Head
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 12), skinMat);
  head.position.set(0, 1.85, 0);
  g.add(head);

  // Arms
  const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.7, 0.18), coatMat);
  leftArm.position.set(-0.46, 1.25, 0.08);
  leftArm.rotation.x = -0.35;
  g.add(leftArm);

  const rightArm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.7, 0.18), coatMat);
  rightArm.position.set(0.46, 1.28, hasPipe ? 0.22 : 0.05);
  rightArm.rotation.x = hasPipe ? -1.1 : -0.25;
  g.add(rightArm);

  if (hasPipe) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.25, 8), metalMat);
    pipe.position.set(0.5, 1.68, 0.55);
    pipe.rotation.x = 0.55;
    g.add(pipe);
  }

  g.scale.setScalar(scale);
  return g;
}

function buildWaterTower(concreteMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x3b4048, roughness: 0.48, metalness: 0.78 });
  const rustTankMat = new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.62, metalness: 0.55 });

  const basePad = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.4, 4.4), concreteMat);
  basePad.position.y = 0.2;
  g.add(basePad);

  const legOffsets = [
    [-1.4, -1.4],
    [1.4, -1.4],
    [-1.4, 1.4],
    [1.4, 1.4],
  ];
  for (const [lx, lz] of legOffsets) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 3.8, 8), steelMat);
    leg.position.set(lx, 2.2, lz);
    g.add(leg);
  }

  const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 1.9, 3.4, 16), rustTankMat);
  tank.position.y = 5.4;
  tank.castShadow = true;
  g.add(tank);

  const rim = new THREE.Mesh(new THREE.TorusGeometry(1.93, 0.08, 8, 20), steelMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 3.9;
  g.add(rim);

  const roof = new THREE.Mesh(new THREE.ConeGeometry(2.15, 1.15, 16), steelMat);
  roof.position.y = 7.65;
  g.add(roof);

  return g;
}

function buildValveWheel(): THREE.Group {
  const g = new THREE.Group();
  const redWheelMat = new THREE.MeshStandardMaterial({
    color: 0xb91c1c,
    roughness: 0.38,
    metalness: 0.68,
  });
  const hubMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.3,
    metalness: 0.9,
  });

  const rim = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.11, 14, 32), redWheelMat);
  g.add(rim);

  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.35, 16), hubMat);
  hub.rotation.x = Math.PI / 2;
  g.add(hub);

  for (let i = 0; i < 6; i++) {
    const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.05, 10), redWheelMat);
    spoke.rotation.z = (i * Math.PI) / 3;
    g.add(spoke);
  }

  return g;
}

export function Scene3D(props: Scene3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const propsRef = useRef<Scene3DProps>(props);
  propsRef.current = props;
  const [contextLost, setContextLost] = useState(false);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(container.clientWidth, container.clientHeight);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => {
      setContextLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0c0f16);
    scene.fog = new THREE.FogExp2(0x0c0f16, 0.032);

    const camera = new THREE.PerspectiveCamera(
      56,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.1,
      140,
    );
    camera.position.set(0, 3.2, 11);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    scene.environment = pmremGenerator.fromScene(roomEnv, 0.04).texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    // Shared procedural textures
    const concreteTex = createConcreteTexture();
    const roadTex = createRoadTexture();
    const hazardTex = createHazardTexture();
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    concreteTex.anisotropy = maxAniso;
    roadTex.anisotropy = maxAniso;
    hazardTex.anisotropy = maxAniso;

    const concreteMat = new THREE.MeshStandardMaterial({
      map: concreteTex,
      roughness: 0.88,
      metalness: 0.06,
    });
    const hazardMat = new THREE.MeshStandardMaterial({
      map: hazardTex,
      roughness: 0.6,
      metalness: 0.35,
    });

    // Global 3-point warm/cool lighting rig
    const hemiLight = new THREE.HemisphereLight(0x8fa8c8, 0x2b241d, 0.72);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xffe0b2, 1.55);
    keyLight.position.set(10, 16, 12);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.55);
    rimLight.position.set(-10, 6, -12);
    scene.add(rimLight);

    const emergencyPoint = new THREE.PointLight(0xef4444, 0, 22, 1.5);
    emergencyPoint.position.set(0, 3.8, 0);
    scene.add(emergencyPoint);

    // -------------------------------------------------------------
    // Scene Groups per Act / Mode
    // -------------------------------------------------------------
    const gTitle = new THREE.Group();
    const gAct1 = new THREE.Group();
    const gAct2 = new THREE.Group();
    const gAct3 = new THREE.Group();
    const gAct4 = new THREE.Group();
    const gAct5 = new THREE.Group();
    const gAct6 = new THREE.Group();

    scene.add(gTitle, gAct1, gAct2, gAct3, gAct4, gAct5, gAct6);

    // === TITLE & WASTELAND HIGHWAY ===
    {
      const ground = new THREE.Mesh(
        new THREE.PlaneGeometry(140, 140),
        new THREE.MeshStandardMaterial({ color: 0x1d1a16, roughness: 0.96, metalness: 0.02 }),
      );
      ground.rotation.x = -Math.PI / 2;
      ground.receiveShadow = true;
      gTitle.add(ground);

      const road = new THREE.Mesh(
        new THREE.PlaneGeometry(8.5, 90),
        new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.86, metalness: 0.08 }),
      );
      road.rotation.x = -Math.PI / 2;
      road.position.y = 0.02;
      road.receiveShadow = true;
      gTitle.add(road);

      const car1 = buildWreckedCar(0x4b3b30);
      car1.position.set(-2.9, 0, 2);
      car1.rotation.y = 0.28;
      gTitle.add(car1);

      const car2 = buildWreckedCar(0x36414b);
      car2.position.set(3.4, 0, -9);
      car2.rotation.y = -0.45;
      gTitle.add(car2);

      // Distant mountain bunker silhouette
      const mountain = new THREE.Mesh(
        new THREE.ConeGeometry(28, 19, 7),
        new THREE.MeshStandardMaterial({ color: 0x1a1c21, roughness: 0.95, metalness: 0.02 }),
      );
      mountain.position.set(0, 8.5, -42);
      gTitle.add(mountain);

      const bunkerPortal = new THREE.Mesh(new THREE.BoxGeometry(6.5, 4.2, 3), concreteMat);
      bunkerPortal.position.set(0, 2.0, -24);
      gTitle.add(bunkerPortal);

      const bunkerGlow = new THREE.Mesh(
        new THREE.BoxGeometry(3.8, 0.28, 0.2),
        new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 1.8 }),
      );
      bunkerGlow.position.set(0, 3.4, -22.4);
      gTitle.add(bunkerGlow);

      // Glowing road bollards (InstancedMesh)
      const bollardGeo = new THREE.BoxGeometry(0.18, 0.85, 0.18);
      const bollardMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.7, metalness: 0.4 });
      const bollards = new THREE.InstancedMesh(bollardGeo, bollardMat, 24);
      for (let i = 0; i < 24; i++) {
        const side = i % 2 === 0 ? -4.8 : 4.8;
        const z = 14 - Math.floor(i / 2) * 3.8;
        _dummy.position.set(side, 0.42, z);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.set(1, 0.9 + Math.random() * 0.2, 1);
        _dummy.updateMatrix();
        bollards.setMatrixAt(i, _dummy.matrix);
      }
      bollards.computeBoundingSphere();
      gTitle.add(bollards);
    }

    // === ACT 1: APARTMENT BEFORE APOCALYPSE ===
    const act1Supplies = new THREE.Group();
    {
      const floor = new THREE.Mesh(
        new THREE.PlaneGeometry(14, 14),
        new THREE.MeshStandardMaterial({ color: 0x4b3b2c, roughness: 0.72, metalness: 0.08 }),
      );
      floor.rotation.x = -Math.PI / 2;
      floor.receiveShadow = true;
      gAct1.add(floor);

      const wallMat = new THREE.MeshStandardMaterial({ color: 0x2c303a, roughness: 0.9, metalness: 0.02 });
      const backWallL = new THREE.Mesh(new THREE.BoxGeometry(4.2, 6, 0.3), wallMat);
      backWallL.position.set(-4.9, 3, -5);
      gAct1.add(backWallL);
      const backWallR = new THREE.Mesh(new THREE.BoxGeometry(4.2, 6, 0.3), wallMat);
      backWallR.position.set(4.9, 3, -5);
      gAct1.add(backWallR);
      const backWallLow = new THREE.Mesh(new THREE.BoxGeometry(6, 1.5, 0.3), wallMat);
      backWallLow.position.set(0, 0.75, -5);
      gAct1.add(backWallLow);

      // Blazing sun outside window
      const sunDisc = new THREE.Mesh(
        new THREE.CircleGeometry(3.2, 24),
        new THREE.MeshBasicMaterial({ color: 0xffd166 }),
      );
      sunDisc.position.set(0.8, 3.8, -18);
      gAct1.add(sunDisc);

      // Distant city skyscrapers through window
      const towerMat = new THREE.MeshStandardMaterial({ color: 0x1e2430, roughness: 0.7, metalness: 0.25 });
      for (let i = -3; i <= 3; i++) {
        const h = 5 + Math.abs(Math.sin(i * 1.7)) * 7;
        const tower = new THREE.Mesh(new THREE.BoxGeometry(2.1, h, 2.1), towerMat);
        tower.position.set(i * 2.8, h / 2 - 2, -13 - (Math.abs(i) % 2) * 2);
        gAct1.add(tower);
      }

      // AC unit
      const ac = new THREE.Mesh(
        new THREE.BoxGeometry(1.7, 0.52, 0.45),
        new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.38, metalness: 0.2 }),
      );
      ac.position.set(-3.2, 4.4, -4.65);
      gAct1.add(ac);

      // Sofa
      const sofaMat = new THREE.MeshStandardMaterial({ color: 0x3b4454, roughness: 0.92, metalness: 0.04 });
      const sofaBase = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.65, 1.2), sofaMat);
      sofaBase.position.set(-2.5, 0.32, -1.6);
      gAct1.add(sofaBase);
      const sofaBack = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.0, 0.3), sofaMat);
      sofaBack.position.set(-2.5, 0.75, -2.1);
      gAct1.add(sofaBack);

      // TV Stand & Glowing News Screen
      const tvStand = new THREE.Mesh(
        new THREE.BoxGeometry(2.5, 0.65, 0.7),
        new THREE.MeshStandardMaterial({ color: 0x262320, roughness: 0.8 }),
      );
      tvStand.position.set(2.9, 0.32, -2.8);
      gAct1.add(tvStand);
      const tvScreen = new THREE.Mesh(
        new THREE.BoxGeometry(2.1, 1.2, 0.1),
        new THREE.MeshStandardMaterial({
          color: 0xf97316,
          emissive: 0xd9480f,
          emissiveIntensity: 0.75,
          roughness: 0.2,
        }),
      );
      tvScreen.position.set(2.9, 1.35, -2.85);
      gAct1.add(tvScreen);

      // Delivered supplies stack (hidden until Act 2 / suppliesDelivered)
      const waterMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.25, metalness: 0.15 });
      const boxMat = new THREE.MeshStandardMaterial({ color: 0xa16207, roughness: 0.9 });
      for (let i = 0; i < 6; i++) {
        const crate = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.65, 0.9), i % 2 === 0 ? waterMat : boxMat);
        crate.position.set(-0.6 + (i % 3) * 1.0, 0.32 + Math.floor(i / 3) * 0.66, -1.2);
        act1Supplies.add(crate);
      }
      act1Supplies.visible = false;
      gAct1.add(act1Supplies);
    }

    // === ACT 2: ROOFTOP FLOOD ===
    const floodPlaneMat = new THREE.MeshStandardMaterial({
      color: 0x0c4a6e,
      roughness: 0.14,
      metalness: 0.72,
      transparent: true,
      opacity: 0.86,
    });
    const floodPlane = new THREE.Mesh(new THREE.PlaneGeometry(110, 110), floodPlaneMat);
    {
      const roofFloor = new THREE.Mesh(new THREE.BoxGeometry(16, 1, 16), concreteMat);
      roofFloor.position.y = -0.5;
      roofFloor.receiveShadow = true;
      gAct2.add(roofFloor);

      // Parapet edges
      const parapetGeo = new THREE.BoxGeometry(16, 1.1, 0.45);
      const pBack = new THREE.Mesh(parapetGeo, concreteMat);
      pBack.position.set(0, 0.55, -7.8);
      gAct2.add(pBack);
      const pLeft = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.1, 16), concreteMat);
      pLeft.position.set(-7.8, 0.55, 0);
      gAct2.add(pLeft);
      const pRight = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.1, 16), concreteMat);
      pRight.position.set(7.8, 0.55, 0);
      gAct2.add(pRight);

      const waterTower = buildWaterTower(concreteMat);
      waterTower.position.set(-3.2, 0, -3.5);
      gAct2.add(waterTower);

      // Submerged neighbor buildings
      const bMat = new THREE.MeshStandardMaterial({ color: 0x161f2b, roughness: 0.75, metalness: 0.25 });
      for (let i = 0; i < 10; i++) {
        const bw = 3 + (i % 3) * 1.4;
        const bh = 6 + (i % 4) * 3.5;
        const b = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bw), bMat);
        const angle = (i / 10) * Math.PI * 2;
        b.position.set(Math.cos(angle) * 20, bh / 2 - 9, Math.sin(angle) * 18 - 10);
        gAct2.add(b);
      }

      floodPlane.rotation.x = -Math.PI / 2;
      floodPlane.position.y = -4.2;
      gAct2.add(floodPlane);
    }

    // === ACT 3: COLLAPSED SUPERMARKET RUINS ===
    const ruinGlints: THREE.Mesh[] = [];
    {
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(36, 36), concreteMat);
      floor.rotation.x = -Math.PI / 2;
      floor.receiveShadow = true;
      gAct3.add(floor);

      const shelfMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.58, metalness: 0.55 });
      const crateMat = new THREE.MeshStandardMaterial({ color: 0x78502e, roughness: 0.9 });
      for (let i = 0; i < 6; i++) {
        const shelf = new THREE.Group();
        const frame = new THREE.Mesh(new THREE.BoxGeometry(3.2, 3.6, 0.75), shelfMat);
        frame.position.y = 1.8;
        shelf.add(frame);
        for (let l = 0; l < 3; l++) {
          const box = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.55, 0.65), crateMat);
          box.position.set(-0.9 + l * 0.9, 0.9 + l * 0.85, 0.15);
          shelf.add(box);
        }
        shelf.position.set((i % 2 === 0 ? -4.2 : 4.2) + (i - 2) * 0.4, 0, -2 - i * 2.2);
        shelf.rotation.z = i % 2 === 0 ? 0.24 : -0.35;
        shelf.rotation.y = (i - 2.5) * 0.18;
        gAct3.add(shelf);
      }

      // Glowing loot glints
      const glintMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
      const glintCoords = [
        [-2.2, 0.6, -2.5],
        [2.6, 0.8, -3.8],
        [-0.4, 0.45, -5.2],
        [3.1, 0.55, -7.2],
        [-2.9, 0.7, -8.5],
      ];
      for (const [gx, gy, gz] of glintCoords) {
        const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), glintMat);
        orb.position.set(gx, gy, gz);
        gAct3.add(orb);
        ruinGlints.push(orb);
      }
    }

    // === ACT 4: HIGHWAY AMBUSH & RAIDERS ===
    const raiderGroup = new THREE.Group();
    {
      const ground = new THREE.Mesh(
        new THREE.PlaneGeometry(140, 140),
        new THREE.MeshStandardMaterial({ color: 0x26201a, roughness: 0.96 }),
      );
      ground.rotation.x = -Math.PI / 2;
      gAct4.add(ground);

      const road = new THREE.Mesh(
        new THREE.PlaneGeometry(9, 100),
        new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.86 }),
      );
      road.rotation.x = -Math.PI / 2;
      road.position.y = 0.02;
      gAct4.add(road);

      const wreck = buildWreckedCar(0x523426);
      wreck.position.set(-4.3, 0, -4);
      wreck.rotation.y = 0.55;
      gAct4.add(wreck);

      const wreck2 = buildWreckedCar(0x2f3c42);
      wreck2.position.set(4.8, 0, -7);
      wreck2.rotation.y = -0.35;
      gAct4.add(wreck2);

      // 3 raiders: bald leader, skinny flanker, heavy lookout
      const leader = buildRaider(1.05, true, 0x3b2f2f);
      leader.position.set(0, 0, -2.5);
      raiderGroup.add(leader);

      const skinny = buildRaider(0.92, true, 0x1e293b);
      skinny.position.set(2.3, 0, -1.6);
      skinny.rotation.y = -0.35;
      raiderGroup.add(skinny);

      const fat = buildRaider(1.18, false, 0x334155);
      fat.position.set(-2.4, 0, -4.1);
      fat.rotation.y = 0.25;
      raiderGroup.add(fat);

      gAct4.add(raiderGroup);

      // Mountain bunker ahead
      const ridge = new THREE.Mesh(
        new THREE.ConeGeometry(22, 16, 7),
        new THREE.MeshStandardMaterial({ color: 0x1e2026, roughness: 0.96 }),
      );
      ridge.position.set(0, 7, -34);
      gAct4.add(ridge);
    }

    // === ACT 5: BUNKER BLAST DOOR & HYDRAULIC VALVE ===
    const valveWheel = buildValveWheel();
    const beaconMat = new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x22c55e,
      emissiveIntensity: 2.2,
    });
    {
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), concreteMat);
      floor.rotation.x = -Math.PI / 2;
      gAct5.add(floor);

      // Blast door bulkhead wall
      const wall = new THREE.Mesh(new THREE.BoxGeometry(16, 9, 1.4), concreteMat);
      wall.position.set(0, 4.5, -5.2);
      gAct5.add(wall);

      const hazardStrip = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.55, 0.16), hazardMat);
      hazardStrip.position.set(0, 5.8, -4.45);
      gAct5.add(hazardStrip);

      const doorMat = new THREE.MeshStandardMaterial({
        color: 0x334155,
        roughness: 0.34,
        metalness: 0.88,
      });
      const blastDoor = new THREE.Mesh(new THREE.CylinderGeometry(2.85, 2.85, 0.5, 28), doorMat);
      blastDoor.rotation.x = Math.PI / 2;
      blastDoor.position.set(0, 2.9, -4.45);
      gAct5.add(blastDoor);

      const doorRim = new THREE.Mesh(new THREE.TorusGeometry(2.92, 0.22, 12, 32), hazardMat);
      doorRim.position.set(0, 2.9, -4.35);
      gAct5.add(doorRim);

      valveWheel.position.set(0, 2.85, -3.95);
      gAct5.add(valveWheel);

      const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.35, 12), beaconMat);
      beacon.position.set(0, 6.45, -4.3);
      gAct5.add(beacon);
    }

    // === ACT 6: DARK BUNKER CORRIDOR, GENERATOR CORNER & PEBBLE ===
    const act6LampLight = new THREE.PointLight(0x22c55e, 1.6, 16, 1.4);
    const act6Pebble = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.14, 1),
      new THREE.MeshStandardMaterial({ color: 0xd4d4d8, roughness: 0.25, metalness: 0.4 }),
    );
    const cornerHighlightMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      emissive: 0x94a3b8,
      emissiveIntensity: 0.25,
      roughness: 0.16,
      metalness: 0.96,
    });
    {
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(8, 32), concreteMat);
      floor.rotation.x = -Math.PI / 2;
      gAct6.add(floor);

      const ceil = new THREE.Mesh(new THREE.PlaneGeometry(8, 32), concreteMat);
      ceil.rotation.x = Math.PI / 2;
      ceil.position.y = 4.2;
      gAct6.add(ceil);

      const wallL = new THREE.Mesh(new THREE.BoxGeometry(0.6, 4.4, 32), concreteMat);
      wallL.position.set(-4, 2.2, 0);
      gAct6.add(wallL);
      const wallR = new THREE.Mesh(new THREE.BoxGeometry(0.6, 4.4, 32), concreteMat);
      wallR.position.set(4, 2.2, 0);
      gAct6.add(wallR);
      const endWall = new THREE.Mesh(new THREE.BoxGeometry(8.5, 4.4, 0.6), concreteMat);
      endWall.position.set(0, 2.2, -13);
      gAct6.add(endWall);

      // Flickering green emergency ceiling strip
      const lamp = new THREE.Mesh(
        new THREE.BoxGeometry(1.6, 0.12, 0.26),
        new THREE.MeshBasicMaterial({ color: 0x4ade80 }),
      );
      lamp.position.set(0, 4.08, -5);
      gAct6.add(lamp);
      act6LampLight.position.set(0, 3.6, -5);
      gAct6.add(act6LampLight);

      // Backup generator with gleaming sharp metal corner
      const genGroup = new THREE.Group();
      const genBody = new THREE.Mesh(
        new THREE.BoxGeometry(2.4, 1.55, 1.9),
        new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.48, metalness: 0.65 }),
      );
      genBody.position.y = 0.78;
      genGroup.add(genBody);

      const genTrim = new THREE.Mesh(new THREE.BoxGeometry(2.46, 0.18, 1.96), hazardMat);
      genTrim.position.y = 0.15;
      genGroup.add(genTrim);

      // The notorious sharp metal corner
      const sharpCorner = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.26, 0.26), cornerHighlightMat);
      sharpCorner.position.set(-1.18, 1.48, 0.92);
      sharpCorner.rotation.set(0.3, 0.78, 0.2);
      genGroup.add(sharpCorner);

      genGroup.position.set(1.25, 0, -5.8);
      gAct6.add(genGroup);

      // The notorious round pebble right on step 3
      act6Pebble.position.set(-0.22, 0.08, -1.85);
      act6Pebble.scale.set(1.2, 0.72, 1.0);
      gAct6.add(act6Pebble);
    }

    // === SHARED WEATHER PARTICLE SYSTEM (InstancedMesh) ===
    const particleCount = 180;
    const rainGeo = new THREE.BoxGeometry(0.03, 0.75, 0.03);
    const rainMat = new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.55,
    });
    const particles = new THREE.InstancedMesh(rainGeo, rainMat, particleCount);
    particles.frustumCulled = false;
    const pData = Array.from({ length: particleCount }, () => ({
      x: (Math.random() - 0.5) * 32,
      y: Math.random() * 16,
      z: (Math.random() - 0.5) * 26,
      speed: 7 + Math.random() * 9,
      drift: (Math.random() - 0.5) * 0.8,
    }));
    scene.add(particles);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Mouse parallax (subtle, cinematic)
    let pointerX = 0;
    let pointerY = 0;
    const onPointerMove = (e: PointerEvent) => {
      pointerX = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
      pointerY = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
    };
    window.addEventListener('pointermove', onPointerMove);

    const onResize = () => {
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    // Software WebGL frame pacing via fenceSync
    let frameId = 0;
    let disposed = false;
    const clock = new THREE.Clock();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (sync && state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;
      const dt = Math.min(0.05, clock.getDelta());
      const elapsed = clock.getElapsedTime();
      const p = propsRef.current;

      // Toggle visible scene group
      const isTitle = p.phase === 'title';
      gTitle.visible = isTitle;
      gAct1.visible = !isTitle && p.act === 1;
      gAct2.visible = !isTitle && p.act === 2;
      gAct3.visible = !isTitle && p.act === 3;
      gAct4.visible = !isTitle && p.act === 4;
      gAct5.visible = !isTitle && p.act === 5;
      gAct6.visible = !isTitle && p.act === 6;

      act1Supplies.visible = p.suppliesDelivered;
      act6Pebble.scale.setScalar(p.hasStone ? 1.45 : 1.0);
      act6Pebble.scale.y = p.hasStone ? 0.92 : 0.72;

      // Background, fog, and lighting by act & weather
      let bgHex = 0x101218;
      let fogDensity = 0.03;
      let keyColor = 0xffd6a5;
      let keyIntensity = 1.45;
      let hemiIntensity = 0.72;

      if (isTitle) {
        bgHex = 0x1b1512;
        fogDensity = 0.028;
        keyColor = 0xf59e0b;
        keyIntensity = 1.65;
      } else if (p.act === 1) {
        bgHex = p.foresightRed ? 0x3b080c : 0x452b18;
        fogDensity = 0.025;
        keyColor = p.foresightRed ? 0xef4444 : 0xffe4a1;
        keyIntensity = 1.85;
      } else if (p.act === 2) {
        bgHex = 0x0c1927;
        fogDensity = 0.042;
        keyColor = 0x7dd3fc;
        keyIntensity = 1.05 + (Math.sin(elapsed * 2.1) > 0.96 ? 1.4 : 0);
      } else if (p.act === 3) {
        bgHex = 0x261e16;
        fogDensity = 0.05;
        keyColor = 0xd97706;
        keyIntensity = 1.15;
      } else if (p.act === 4) {
        bgHex = p.monochrome ? 0x141414 : 0x241d17;
        fogDensity = 0.032;
        keyColor = p.monochrome ? 0xffffff : 0xfbbf24;
        keyIntensity = 1.65;
      } else if (p.act === 5) {
        bgHex = 0x0c1912;
        fogDensity = 0.048;
        keyColor = 0x4ade80;
        keyIntensity = 1.25;
      } else if (p.act === 6) {
        bgHex = 0x050807;
        fogDensity = 0.068;
        keyColor = 0x22c55e;
        keyIntensity = 0.45;
        hemiIntensity = 0.25;
      }

      // Weather override tint
      if (!isTitle && p.act !== 6) {
        if (p.weather === 'acid_rain') {
          bgHex = 0x101c10;
          fogDensity = 0.048;
        } else if (p.weather === 'sandstorm') {
          bgHex = 0x2f2114;
          fogDensity = 0.058;
        } else if (p.weather === 'blizzard') {
          bgHex = 0x1d2838;
          fogDensity = 0.055;
        }
      }

      if (p.timeOfDayOverride !== null && !isTitle && p.act !== 6) {
        const sun = Math.sin(((p.timeOfDayOverride - 6) / 12) * Math.PI);
        keyIntensity = Math.max(0.35, 0.7 + sun * 1.4);
      }

      _color.setHex(bgHex);
      if (scene.background instanceof THREE.Color) {
        scene.background.lerp(_color, Math.min(1, dt * 4));
      }
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.lerp(_color, Math.min(1, dt * 4));
        scene.fog.density = THREE.MathUtils.damp(scene.fog.density, fogDensity, 3, dt);
      }
      keyLight.color.lerp(_color.setHex(keyColor), Math.min(1, dt * 5));
      keyLight.intensity = THREE.MathUtils.damp(keyLight.intensity, keyIntensity, 4, dt);
      hemiLight.intensity = THREE.MathUtils.damp(hemiLight.intensity, hemiIntensity, 4, dt);

      // Emergency strobe in foresight/valve jam
      emergencyPoint.intensity = p.foresightRed
        ? 3.2 + Math.sin(elapsed * 20) * 1.2
        : p.act === 5 && p.valveJammed
          ? 2.8 + Math.sin(elapsed * 16) * 1.4
          : 0;

      // Dynamic scene props
      if (gAct2.visible) {
        const targetWaterY = -3.8 + p.waterLevelRatio * 4.45;
        floodPlane.position.y = THREE.MathUtils.damp(floodPlane.position.y, targetWaterY, 2.5, dt);
        floodPlane.position.x = Math.sin(elapsed * 0.7) * 0.35;
      }

      if (gAct3.visible) {
        for (let i = 0; i < ruinGlints.length; i++) {
          ruinGlints[i].rotation.y += dt * (1.6 + i * 0.2);
          ruinGlints[i].position.y = 0.55 + Math.sin(elapsed * 3 + i) * 0.14;
        }
      }

      if (gAct4.visible) {
        raiderGroup.children.forEach((child, idx) => {
          child.position.y = Math.sin(elapsed * 2.5 + idx) * 0.04;
        });
      }

      if (gAct5.visible) {
        const targetAngle = -(p.valveProgress / 100) * Math.PI * 6;
        valveWheel.rotation.z = THREE.MathUtils.damp(valveWheel.rotation.z, targetAngle, 6, dt);
        beaconMat.color.setHex(p.valveJammed ? 0xef4444 : 0x22c55e);
        beaconMat.emissive.setHex(p.valveJammed ? 0xef4444 : 0x22c55e);
        beaconMat.emissiveIntensity = p.valveJammed ? 2.6 + Math.sin(elapsed * 14) : 1.5;
      }

      if (gAct6.visible) {
        act6LampLight.intensity = 1.4 + (Math.sin(elapsed * 11) > 0.8 ? -0.9 : 0.2);
      }

      // Weather particles update
      const isRain = p.weather === 'cold_rain' || p.weather === 'acid_rain' || (p.act === 2 && !isTitle);
      const isSnow = p.weather === 'blizzard';
      const isSand = p.weather === 'sandstorm' || p.act === 3;
      const showParticles = isTitle || isRain || isSnow || isSand || p.act === 5;
      particles.visible = showParticles;

      if (showParticles) {
        rainMat.color.setHex(
          p.weather === 'acid_rain' || p.act === 5
            ? 0x84cc16
            : isSnow
              ? 0xe2e8f0
              : isSand
                ? 0xd97706
                : isRain
                  ? 0x7dd3fc
                  : 0xf59e0b,
        );
        rainMat.opacity = isRain ? 0.55 : isSnow ? 0.68 : 0.34;

        for (let i = 0; i < particleCount; i++) {
          const item = pData[i];
          if (isRain) {
            item.y -= item.speed * dt * 1.4;
            if (item.y < -1) item.y = 14;
            _dummy.scale.set(0.9, 1.35, 0.9);
            _dummy.rotation.set(0, 0, 0.08);
          } else {
            item.y -= item.speed * dt * (isSnow ? 0.32 : 0.14);
            item.x += item.drift * dt * (isSand ? 3.2 : 1.1);
            if (item.y < -1) item.y = 12;
            if (item.x > 16) item.x = -16;
            if (item.x < -16) item.x = 16;
            _dummy.scale.set(2.2, 0.12, 2.2);
            _dummy.rotation.set(elapsed + i, elapsed * 0.5, 0);
          }
          _dummy.position.set(item.x, item.y, item.z);
          _dummy.updateMatrix();
          particles.setMatrixAt(i, _dummy.matrix);
        }
        particles.instanceMatrix.needsUpdate = true;
      }

      // Smooth camera target per Act
      const px = pointerX * 0.7;
      const py = pointerY * 0.35;
      const tpOffset = p.thirdPerson ? 2.4 : 0;

      if (isTitle) {
        _targetPos.set(Math.sin(elapsed * 0.16) * 2.2 + px, 3.2 - py, 10.5);
        _targetLook.set(0, 1.6, -12);
      } else if (p.act === 1) {
        _targetPos.set(px, 2.45 - py * 0.5, 4.9 + tpOffset * 0.6);
        _targetLook.set(0.2, 1.9, -4.5);
      } else if (p.act === 2) {
        _targetPos.set(2.4 + px, 3.6 - py * 0.5, 8.2 + tpOffset);
        _targetLook.set(-1.5, 2.8, -3.5);
      } else if (p.act === 3) {
        _targetPos.set(px * 0.8, 2.3 - py * 0.4, 3.6 + tpOffset * 0.6);
        _targetLook.set(0, 1.4, -5.5);
      } else if (p.act === 4) {
        _targetPos.set(px * 0.9, 2.0 - py * 0.3, 4.8 + tpOffset * 0.7);
        _targetLook.set(0, 1.45, -4);
      } else if (p.act === 5) {
        _targetPos.set(px * 0.45, 2.65 - py * 0.3, 2.1 + tpOffset * 0.6);
        _targetLook.set(0, 2.85, -4.2);
      } else if (p.act === 6) {
        // Walk forward 3 steps into the dark bunker; step 4 slips & hits generator corner!
        if (p.walkStep >= 4) {
          _targetPos.set(0.45, 1.15, -4.65);
          _targetLook.set(0.95, 1.42, -5.4);
        } else {
          const zWalk = 3.2 - p.walkStep * 1.65;
          _targetPos.set(px * 0.3, 1.68 + Math.sin(p.walkStep * 1.8) * 0.08, zWalk);
          _targetLook.set(0.2, 1.35, -6.5);
        }
      }

      // Apply earthquake jitter
      if (p.quakeIntensity > 0) {
        _targetPos.x += (Math.random() - 0.5) * 0.6 * p.quakeIntensity;
        _targetPos.y += (Math.random() - 0.5) * 0.45 * p.quakeIntensity;
      }

      const camLambda = p.act === 6 && p.walkStep >= 4 ? 10 : 4.2;
      camera.position.x = THREE.MathUtils.damp(camera.position.x, _targetPos.x, camLambda, dt);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, _targetPos.y, camLambda, dt);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, _targetPos.z, camLambda, dt);
      camera.rotation.z = THREE.MathUtils.damp(
        camera.rotation.z,
        p.act === 6 && p.walkStep >= 4 ? -0.92 : p.quakeIntensity * Math.sin(elapsed * 28) * 0.04,
        8,
        dt,
      );
      camera.lookAt(_targetLook);

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.InstancedMesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material.dispose();
          }
        }
      });
      concreteTex.dispose();
      roadTex.dispose();
      hazardTex.dispose();
      if (scene.environment) scene.environment.dispose();
      renderer.dispose();
    };
  }, []);

  return (
    <div className="fixed inset-0 z-0 overflow-hidden bg-[#090b0f]">
      <div
        ref={mountRef}
        className={`w-full h-full transition-all duration-300 ${
          props.monochrome ? 'grayscale contrast-150 brightness-110' : ''
        }`}
      />
      {contextLost && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#090b0f] text-slate-300 text-sm">
          3D 視窗已暫時釋放資源，正在恢復畫面…
        </div>
      )}
      {/* Measured scrim for text readability over 3D scenes */}
      <div className="pointer-events-none fixed inset-0 bg-gradient-to-t from-[#090b0f]/90 via-transparent to-[#090b0f]/55" />
      {props.foresightRed && (
        <div className="pointer-events-none fixed inset-0 bg-red-600/35 mix-blend-screen animate-foresight-flash scanlines" />
      )}
      {props.monochrome && (
        <div className="pointer-events-none fixed inset-0 scanlines bg-black/20" />
      )}
    </div>
  );
}
