import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ChevronDown, ChevronUp, Network, RotateCcw, RefreshCw } from 'lucide-react';
import { Facility, FacilityMapStatus, RedistributionRecommendation } from '../../types/medisentinel';
import { FACILITY_MAP_META } from '../../lib/intelligence';
import heartGlassImg from '../../assets/images/medical_heart_care_glass_1798467838559.jpg';

export interface HeroFacilityPoint {
  facility: Facility;
  status: FacilityMapStatus;
}

interface RwandaHeroSceneProps {
  facilities: HeroFacilityPoint[];
  recommendations: RedistributionRecommendation[];
  theme: 'dark' | 'light';
}

// Accurate simplified Rwanda geographic polygon [longitude, latitude]
const RWANDA_GEO_RING: [number, number][] = [
  [29.02, -2.74],
  [28.86, -2.46],
  [29.10, -2.28],
  [29.27, -2.05],
  [29.24, -1.78],
  [29.36, -1.62],
  [29.55, -1.42],
  [29.82, -1.33],
  [30.05, -1.39],
  [30.22, -1.16],
  [30.44, -1.06],
  [30.58, -1.24],
  [30.67, -1.48],
  [30.86, -1.75],
  [30.88, -2.14],
  [30.82, -2.38],
  [30.65, -2.44],
  [30.42, -2.40],
  [30.20, -2.46],
  [29.96, -2.36],
  [29.84, -2.62],
  [29.66, -2.83],
  [29.40, -2.81],
  [29.18, -2.75],
];

const LON_CENTER = 29.92;
const LAT_CENTER = -1.96;
const GEO_SCALE = 3.2;

function projectGeo(lon: number, lat: number): [number, number] {
  return [(lon - LON_CENTER) * GEO_SCALE, -(lat - LAT_CENTER) * GEO_SCALE];
}

function createTopographicTexture(isDark: boolean): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, size, size);
  if (isDark) {
    grad.addColorStop(0, '#0E294E');
    grad.addColorStop(0.5, '#0B1E3B');
    grad.addColorStop(1, '#10375E');
  } else {
    grad.addColorStop(0, '#D7E9F7');
    grad.addColorStop(0.5, '#C4DEF3');
    grad.addColorStop(1, '#B3D4EE');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Subtle coordinate grid lines
  ctx.strokeStyle = isDark ? 'rgba(34, 211, 238, 0.16)' : 'rgba(8, 145, 178, 0.22)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= size; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  // Subtle organic contour rings representing the Land of a Thousand Hills
  ctx.strokeStyle = isDark ? 'rgba(125, 211, 252, 0.12)' : 'rgba(11, 30, 59, 0.12)';
  for (let r = 30; r < 220; r += 26) {
    ctx.beginPath();
    ctx.ellipse(size * 0.42, size * 0.46, r * 1.15, r * 0.78, 0.35, 0, Math.PI * 2);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(0.24, 0.24);
  return tex;
}

function buildCompositeShieldGroup(isDark: boolean, isSoftwareGl: boolean): THREE.Group {
  const group = new THREE.Group();

  // Primary outer beveled shield body
  const shieldShape = new THREE.Shape();
  shieldShape.moveTo(0, 1.35);
  shieldShape.bezierCurveTo(0.45, 1.24, 0.86, 1.05, 1.08, 0.94);
  shieldShape.bezierCurveTo(1.10, 0.15, 0.86, -0.78, 0, -1.32);
  shieldShape.bezierCurveTo(-0.86, -0.78, -1.10, 0.15, -1.08, 0.94);
  shieldShape.bezierCurveTo(-0.86, 1.05, -0.45, 1.24, 0, 1.35);

  const outerGeo = new THREE.ExtrudeGeometry(shieldShape, {
    depth: 0.18,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.05,
    bevelSegments: 4,
    curveSegments: 24,
  });
  outerGeo.center();

  const outerMat = new THREE.MeshPhysicalMaterial({
    color: isDark ? 0x0b2a54 : 0x0b2548,
    metalness: 0.72,
    roughness: 0.22,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12,
  });
  const outerShield = new THREE.Mesh(outerGeo, outerMat);
  group.add(outerShield);

  // Translucent sapphire-cyan inner shield plate
  const innerShape = new THREE.Shape();
  innerShape.moveTo(0, 1.04);
  innerShape.bezierCurveTo(0.35, 0.95, 0.66, 0.81, 0.82, 0.72);
  innerShape.bezierCurveTo(0.84, 0.12, 0.66, -0.58, 0, -1.02);
  innerShape.bezierCurveTo(-0.66, -0.58, -0.84, 0.12, -0.82, 0.72);
  innerShape.bezierCurveTo(-0.66, 0.81, -0.35, 0.95, 0, 1.04);

  const innerGeo = new THREE.ExtrudeGeometry(innerShape, {
    depth: 0.08,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.02,
    bevelSegments: 3,
    curveSegments: 20,
  });
  innerGeo.center();
  const innerMat = new THREE.MeshPhysicalMaterial({
    color: 0x0ea5e9,
    emissive: 0x0891b2,
    emissiveIntensity: 0.35,
    metalness: 0.25,
    roughness: 0.14,
    transmission: isSoftwareGl ? 0 : 0.45,
    transparent: true,
    opacity: isSoftwareGl ? 0.55 : 0.88,
  });
  const innerShield = new THREE.Mesh(innerGeo, innerMat);
  innerShield.position.z = 0.14;
  group.add(innerShield);

  // Sculpted medical cross
  const crossMat = new THREE.MeshStandardMaterial({
    color: 0xe0f7ff,
    emissive: 0x22d3ee,
    emissiveIntensity: 0.45,
    metalness: 0.35,
    roughness: 0.2,
  });
  const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.86, 0.10), crossMat);
  vBar.position.set(0, 0.04, 0.22);
  group.add(vBar);

  const hBar = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.28, 0.10), crossMat);
  hBar.position.set(0, 0.04, 0.22);
  group.add(hBar);

  // Glowing heartbeat ECG ribbon across the cross
  const ecgPoints = [
    new THREE.Vector3(-0.62, 0.04, 0.29),
    new THREE.Vector3(-0.24, 0.04, 0.29),
    new THREE.Vector3(-0.14, 0.32, 0.30),
    new THREE.Vector3(0.02, -0.28, 0.30),
    new THREE.Vector3(0.16, 0.18, 0.30),
    new THREE.Vector3(0.26, 0.04, 0.29),
    new THREE.Vector3(0.62, 0.04, 0.29),
  ];
  const ecgCurve = new THREE.CatmullRomCurve3(ecgPoints);
  const ecgTube = new THREE.Mesh(
    new THREE.TubeGeometry(ecgCurve, 36, 0.032, 8, false),
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0x67e8f9,
      emissiveIntensity: 0.9,
      roughness: 0.15,
      metalness: 0.2,
    })
  );
  group.add(ecgTube);

  // Dynamic orbital swoosh ring echoing the uploaded MediSentinel logo
  const ringMat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x06b6d4,
    emissiveIntensity: 0.45,
    metalness: 0.85,
    roughness: 0.16,
  });
  const orbitRing = new THREE.Mesh(new THREE.TorusGeometry(1.48, 0.04, 14, 72, Math.PI * 1.48), ringMat);
  orbitRing.rotation.set(Math.PI * 0.42, 0.35, -0.42);
  orbitRing.position.z = 0.05;
  group.add(orbitRing);

  return group;
}

export const RwandaHeroScene: React.FC<RwandaHeroSceneProps> = ({
  facilities,
  recommendations,
  theme,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [showNetwork, setShowNetwork] = useState(true);
  const [autoRotate, setAutoRotate] = useState(true);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [webglFailed, setWebglFailed] = useState(false);

  const showNetworkRef = useRef(showNetwork);
  showNetworkRef.current = showNetwork;
  const autoRotateRef = useRef(autoRotate);
  autoRotateRef.current = autoRotate;
  const resetCamRef = useRef<(() => void) | null>(null);

  const dataRef = useRef({ facilities, recommendations });
  dataRef.current = { facilities, recommendations };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas');
        const gl = probe.getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const isDark = theme === 'dark';
    const width = container.clientWidth || 720;
    const height = container.clientHeight || 460;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      return;
    }
    setWebglFailed(false);

    const scene = new THREE.Scene();
    const bgHex = isDark ? 0x071024 : 0xeaf2fb;
    scene.background = new THREE.Color(bgHex);
    scene.fog = new THREE.FogExp2(bgHex, 0.042);

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 80);
    const defaultCamPos = new THREE.Vector3(0.4, 5.1, 7.6);
    camera.position.copy(defaultCamPos);

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = isDark ? 1.15 : 1.06;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(width, height);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglFailed(true);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost, false);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    // Balanced studio 3-point warm/cool + subtle iridescent violet rim light
    const hemi = new THREE.HemisphereLight(isDark ? 0xc4b5fd : 0xf0f9ff, isDark ? 0x081326 : 0x94a3b8, isDark ? 0.95 : 1.25);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff5e4, isDark ? 1.9 : 1.8);
    keyLight.position.set(6, 10, 6);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.left = -6;
      keyLight.shadow.camera.right = 6;
      keyLight.shadow.camera.top = 6;
      keyLight.shadow.camera.bottom = -6;
      keyLight.shadow.bias = -0.0004;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x22d3ee, isDark ? 1.7 : 0.95);
    rimLight.position.set(-7, 4, -6);
    scene.add(rimLight);

    const prismLight = new THREE.DirectionalLight(0xc084fc, isDark ? 1.15 : 0.55);
    prismLight.position.set(7, 3, -5);
    scene.add(prismLight);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.enablePan = false;
    controls.minDistance = 4.2;
    controls.maxDistance = 14;
    controls.maxPolarAngle = Math.PI * 0.48;
    controls.target.set(0, 0.3, 0);

    let resetAnim = false;
    controls.addEventListener('start', () => {
      resetAnim = false;
    });
    resetCamRef.current = () => {
      resetAnim = true;
    };

    // World stage group
    const stageGroup = new THREE.Group();
    scene.add(stageGroup);

    // Subtle ground reference grid & soft contact glow
    const gridHelper = new THREE.GridHelper(18, 22, isDark ? 0x0e7490 : 0x94a3b8, isDark ? 0x0f2442 : 0xcbd5e1);
    gridHelper.position.y = -0.58;
    if (Array.isArray(gridHelper.material)) {
      gridHelper.material.forEach((m) => {
        m.transparent = true;
        m.opacity = isDark ? 0.35 : 0.4;
      });
    } else {
      gridHelper.material.transparent = true;
      gridHelper.material.opacity = isDark ? 0.35 : 0.4;
    }
    stageGroup.add(gridHelper);

    // Extruded Rwanda 3D Map Plateau
    const shape = new THREE.Shape();
    RWANDA_GEO_RING.forEach(([lon, lat], idx) => {
      const [px, pz] = projectGeo(lon, lat);
      if (idx === 0) shape.moveTo(px, -pz);
      else shape.lineTo(px, -pz);
    });
    shape.closePath();

    const mapTex = createTopographicTexture(isDark);
    mapTex.anisotropy = renderer.capabilities.getMaxAnisotropy();

    const rwandaGeo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.34,
      bevelEnabled: true,
      bevelThickness: 0.05,
      bevelSize: 0.05,
      bevelSegments: 3,
    });
    rwandaGeo.rotateX(-Math.PI / 2);

    const rwandaMat = new THREE.MeshPhysicalMaterial({
      color: isDark ? 0x164473 : 0x7cb7df,
      map: mapTex,
      roughness: 0.42,
      metalness: 0.25,
      clearcoat: 0.35,
    });
    const rwandaSideMat = new THREE.MeshStandardMaterial({
      color: isDark ? 0x0a2342 : 0x1e5c8a,
      emissive: 0x0891b2,
      emissiveIntensity: isDark ? 0.22 : 0.05,
      roughness: 0.35,
      metalness: 0.6,
    });
    const rwandaMesh = new THREE.Mesh(rwandaGeo, [rwandaMat, rwandaSideMat]);
    rwandaMesh.position.y = -0.22;
    rwandaMesh.receiveShadow = true;
    rwandaMesh.castShadow = true;
    stageGroup.add(rwandaMesh);

    // Glowing cyan coastal border outline tube along top of Rwanda
    const borderPts = RWANDA_GEO_RING.map(([lon, lat]) => {
      const [px, pz] = projectGeo(lon, lat);
      return new THREE.Vector3(px, 0.18, pz);
    });
    const borderCurve = new THREE.CatmullRomCurve3(borderPts, true);
    const borderTube = new THREE.Mesh(
      new THREE.TubeGeometry(borderCurve, 128, 0.032, 6, true),
      new THREE.MeshStandardMaterial({
        color: isDark ? 0x67e8f9 : 0x0891b2,
        emissive: isDark ? 0x22d3ee : 0x0891b2,
        emissiveIntensity: isDark ? 1.2 : 0.45,
        roughness: 0.2,
      })
    );
    stageGroup.add(borderTube);

    // Floating 3D Medical Shield emblem beside Rwanda
    const shieldGroup = buildCompositeShieldGroup(isDark, isSoftwareGl);
    shieldGroup.scale.setScalar(0.86);
    shieldGroup.position.set(2.85, 1.38, -1.65);
    shieldGroup.rotation.y = -0.45;
    stageGroup.add(shieldGroup);

    // Facility markers group (live coordinates & colors from MediSentinel records)
    const markersGroup = new THREE.Group();
    stageGroup.add(markersGroup);

    const pulseRings: { mesh: THREE.Mesh; phase: number }[] = [];
    const markerGeo = new THREE.SphereGeometry(0.105, 16, 16);
    const stemGeo = new THREE.CylinderGeometry(0.016, 0.016, 0.36, 8);
    const ringGeo = new THREE.RingGeometry(0.13, 0.18, 24);
    ringGeo.rotateX(-Math.PI / 2);

    const facCoords = new Map<string, THREE.Vector3>();
    dataRef.current.facilities.forEach(({ facility, status }, idx) => {
      const [px, pz] = projectGeo(facility.longitude, facility.latitude);
      const pos = new THREE.Vector3(px, 0.56, pz);
      facCoords.set(facility.id, pos);

      const hex = new THREE.Color(FACILITY_MAP_META[status].hex).getHex();

      const stem = new THREE.Mesh(
        stemGeo,
        new THREE.MeshStandardMaterial({
          color: hex,
          emissive: hex,
          emissiveIntensity: 0.35,
          roughness: 0.3,
          metalness: 0.5,
        })
      );
      stem.position.set(px, 0.36, pz);
      markersGroup.add(stem);

      const orb = new THREE.Mesh(
        markerGeo,
        new THREE.MeshStandardMaterial({
          color: hex,
          emissive: hex,
          emissiveIntensity: 0.72,
          roughness: 0.15,
          metalness: 0.25,
        })
      );
      orb.position.copy(pos);
      markersGroup.add(orb);

      const ring = new THREE.Mesh(
        ringGeo,
        new THREE.MeshBasicMaterial({
          color: hex,
          transparent: true,
          opacity: 0.55,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      ring.position.set(px, 0.2, pz);
      markersGroup.add(ring);
      pulseRings.push({ mesh: ring, phase: idx * 0.65 });
    });

    // Redistribution network arcs + gliding courier spheres
    const networkGroup = new THREE.Group();
    stageGroup.add(networkGroup);

    const packets: { curve: THREE.QuadraticBezierCurve3; mesh: THREE.Mesh; speed: number; offset: number }[] = [];
    const packetGeo = new THREE.SphereGeometry(0.065, 12, 12);
    const packetMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0x22d3ee,
      emissiveIntensity: 1.4,
      roughness: 0.1,
    });

    const activeRecs = dataRef.current.recommendations.slice(0, 6);
    activeRecs.forEach((rec, i) => {
      const start = facCoords.get(rec.sourceFacilityId);
      const end = facCoords.get(rec.targetFacilityId);
      if (!start || !end) return;
      const mid = new THREE.Vector3().addVectors(start, end).multiplyScalar(0.5);
      const dist = start.distanceTo(end);
      mid.y += Math.max(0.7, dist * 0.38);

      const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
      const tubeGeo = new THREE.TubeGeometry(curve, 36, 0.018, 6, false);
      const arcColor = rec.priority === 'CRITICAL' ? 0x38bdf8 : 0x22d3ee;
      const tubeMat = new THREE.MeshBasicMaterial({
        color: arcColor,
        transparent: true,
        opacity: isDark ? 0.58 : 0.72,
      });
      networkGroup.add(new THREE.Mesh(tubeGeo, tubeMat));

      const pkt = new THREE.Mesh(packetGeo, packetMat);
      networkGroup.add(pkt);
      packets.push({ curve, mesh: pkt, speed: 0.22 + (i % 3) * 0.07, offset: i * 0.19 });
    });

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const clock = new THREE.Clock();
    const _pktPos = new THREE.Vector3();
    let frameId = 0;
    let disposed = false;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext | WebGLRenderingContext;
      if (!('fenceSync' in gl) || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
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
      const delta = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.getElapsedTime();

      if (autoRotateRef.current) {
        stageGroup.rotation.y += delta * 0.12;
      }

      // Gentle float on the medical shield
      shieldGroup.position.y = 1.38 + Math.sin(elapsed * 1.4) * 0.11;
      shieldGroup.rotation.y = -0.45 + Math.sin(elapsed * 0.65) * 0.14;

      // Subtle marker pulse rings
      pulseRings.forEach(({ mesh, phase }) => {
        const t = (elapsed * 0.7 + phase) % 1;
        const s = 0.8 + t * 1.45;
        mesh.scale.set(s, s, 1);
        const mat = mesh.material as THREE.MeshBasicMaterial;
        mat.opacity = (1 - t) * 0.55;
      });

      // Toggle network arcs
      networkGroup.visible = showNetworkRef.current;
      if (showNetworkRef.current) {
        packets.forEach((p) => {
          const t = (elapsed * p.speed + p.offset) % 1;
          p.curve.getPoint(t, _pktPos);
          p.mesh.position.copy(_pktPos);
        });
      }

      // Smooth damped camera reset
      if (resetAnim) {
        camera.position.x = THREE.MathUtils.damp(camera.position.x, defaultCamPos.x, 4, delta);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, defaultCamPos.y, 4, delta);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, defaultCamPos.z, 4, delta);
        if (camera.position.distanceTo(defaultCamPos) < 0.05) resetAnim = false;
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    }

    tick();

    const handleResize = () => {
      if (!container || disposed) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w > 0 && h > 0) {
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
    };
    const resizeObs = new ResizeObserver(handleResize);
    resizeObs.observe(container);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObs.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost, false);
      controls.dispose();
      mapTex.dispose();
      envTex.dispose();
      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry.dispose();
          if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
          else m.material.dispose();
        }
      });
      renderer.dispose();
    };
  }, [theme, facilities.length, recommendations.length]);

  if (webglFailed) {
    return (
      <div className="relative w-full h-full min-h-[420px] lg:min-h-[500px] rounded-3xl overflow-hidden ms-prism-ring shadow-2xl bg-gradient-to-br from-[#07152e] via-[#131d47] to-[#23103a]">
        <img
          src={heartGlassImg}
          alt="Iridescent crystalline glass heart protected inside a glowing shield"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#050b18]/88 via-[#071229]/30 to-transparent" />
        <div className="relative z-10 h-full flex flex-col justify-end p-6 sm:p-8 text-white">
          <p className="text-xs font-medium text-cyan-200">Rwanda Healthcare Network</p>
          <p className="text-lg font-bold mt-1">
            Monitoring{' '}
            <span className="font-mono tabular-nums">{facilities.length}</span> facilities &amp;{' '}
            <span className="font-mono tabular-nums">{recommendations.length}</span> redistribution
            links across Rwanda.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative w-full h-full min-h-[420px] lg:min-h-[500px] rounded-3xl overflow-hidden ms-prism-ring shadow-2xl">
      {/* Dedicated isolated WebGL canvas mount */}
      <div ref={mountRef} className="w-full h-full" />

      {/* Minimal corner label (non-blur HUD over WebGL) */}
      <div className="absolute top-3.5 left-3.5 ms-webgl-hud px-3 py-1.5 rounded-lg text-[11px] font-medium text-[#0B1E3B] dark:text-slate-100 pointer-events-none">
        Rwanda Interactive 3D Network · Drag to orbit
      </div>

      {/* Collapsible bottom control dock (Zero viewport center occlusion, no backdrop-filter over WebGL) */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex flex-col items-center max-w-[94%]">
        <button
          type="button"
          onClick={() => setDockCollapsed((v) => !v)}
          className="ms-webgl-hud px-3 py-1 rounded-t-lg text-[11px] font-medium text-[#0B1E3B] dark:text-slate-200 flex items-center gap-1 hover:text-[#0891B2] dark:hover:text-cyan-300 transition-colors"
        >
          {dockCollapsed ? (
            <>
              <ChevronUp className="w-3.5 h-3.5" /> Show 3D Controls
            </>
          ) : (
            <>
              <ChevronDown className="w-3.5 h-3.5" /> Hide Controls
            </>
          )}
        </button>

        {!dockCollapsed && (
          <div className="ms-webgl-hud px-3 py-2 rounded-xl flex items-center gap-2 flex-wrap justify-center">
            <button
              type="button"
              onClick={() => setShowNetwork((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap ${
                showNetwork
                  ? 'bg-[#0891B2] text-white'
                  : 'text-[#0B1E3B] dark:text-slate-300 hover:bg-slate-200/50 dark:hover:bg-white/10'
              }`}
            >
              <Network className="w-3.5 h-3.5" />
              Network Arcs
            </button>
            <button
              type="button"
              onClick={() => setAutoRotate((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap ${
                autoRotate
                  ? 'bg-[#0B1E3B] text-white dark:bg-cyan-500/25 dark:text-cyan-200'
                  : 'text-[#0B1E3B] dark:text-slate-300 hover:bg-slate-200/50 dark:hover:bg-white/10'
              }`}
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Auto-Rotate
            </button>
            <button
              type="button"
              onClick={() => resetCamRef.current?.()}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium text-[#0B1E3B] dark:text-slate-200 hover:bg-slate-200/50 dark:hover:bg-white/10 transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset View
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
