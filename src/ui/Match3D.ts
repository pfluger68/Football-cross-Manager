/**
 * VISTA 3D DEL PARTIDO (beta)
 * Dibuja la MISMA simulación que la vista 2D, en un estadio 3D: cancha, arcos, tribunas,
 * jugadores con la camiseta de su club, pelota que vuela en los pelotazos y centros,
 * y una cámara de TV que sigue la jugada (detrás del arco en las repeticiones).
 * Tus jugadores llevan un aro de color y su apellido, para seguirlos fácil.
 * Se carga sólo cuando se elige "3D" (three.js no entra en la descarga inicial).
 */
import * as THREE from 'three';
import { defaultKits, matchKits, readableOn } from '../engine/design';
import { FORMATIONS } from '../engine/formations';
import type { MatchSim, SimPlayer } from '../engine/match';
import type { Kit } from '../engine/types';
import type { PitchView } from './broadcast';

const PW = 105;
const PH = 68;
/** coordenadas del motor (0-1) → metros (centro de la cancha en 0,0) */
const wx = (x: number) => (x - 0.5) * PW;
const wz = (y: number) => (y - 0.5) * PH;

const MINE = '#22d3ee';
const SKIN = ['#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#ffdbac', '#a0662f'];

function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

function canvasTex(w: number, h: number, paint: (c: CanvasRenderingContext2D) => void) {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  paint(cv.getContext('2d')!);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Césped con franjas y todas las líneas reglamentarias. */
function pitchTexture() {
  const S = 20; // px por metro
  const M = 4; // margen en metros
  return canvasTex((PW + M * 2) * S, (PH + M * 2) * S, (c) => {
    const X = (m: number) => (m + M) * S;
    for (let i = 0; i < 14; i++) {
      c.fillStyle = i % 2 ? '#2f8f45' : '#2a823e';
      c.fillRect(X(-M + (i * (PW + 2 * M)) / 14), 0, ((PW + 2 * M) / 14) * S + 1, (PH + 2 * M) * S);
    }
    c.strokeStyle = 'rgba(255,255,255,0.92)';
    c.lineWidth = 0.14 * S;
    c.strokeRect(X(0), X(0), PW * S, PH * S);
    c.beginPath();
    c.moveTo(X(PW / 2), X(0));
    c.lineTo(X(PW / 2), X(PH));
    c.stroke();
    c.beginPath();
    c.arc(X(PW / 2), X(PH / 2), 9.15 * S, 0, Math.PI * 2);
    c.stroke();
    c.fillStyle = 'rgba(255,255,255,0.92)';
    c.beginPath();
    c.arc(X(PW / 2), X(PH / 2), 0.3 * S, 0, Math.PI * 2);
    c.fill();
    for (const side of [0, 1]) {
      const x0 = side === 0 ? 0 : PW;
      const d = side === 0 ? 1 : -1;
      const box = (len: number, wid: number) => c.strokeRect(X(d > 0 ? x0 : x0 - len), X(PH / 2 - wid / 2), len * S, wid * S);
      box(16.5, 40.3);
      box(5.5, 18.3);
      c.beginPath();
      c.arc(X(x0 + d * 11), X(PH / 2), 0.3 * S, 0, Math.PI * 2);
      c.fill();
      c.beginPath();
      c.arc(X(x0 + d * 11), X(PH / 2), 9.15 * S, d > 0 ? -0.93 : Math.PI - 0.93, d > 0 ? 0.93 : Math.PI + 0.93);
      c.stroke();
    }
  });
}

/** Tribuna con hinchas (puntitos de colores, con los de los dos clubes). */
function crowdTexture(colors: string[]) {
  return canvasTex(512, 128, (c) => {
    c.fillStyle = '#1b2233';
    c.fillRect(0, 0, 512, 128);
    for (let i = 0; i < 2600; i++) {
      c.fillStyle = Math.random() < 0.55 ? colors[i % colors.length] : ['#e5e7eb', '#9ca3af', '#374151', '#fbbf24'][i % 4];
      c.fillRect(Math.random() * 512, Math.random() * 128, 3, 4);
    }
  });
}

/** Camiseta: color, diseño y número (adelante y atrás). */
function shirtTexture(kit: Kit, num: number) {
  return canvasTex(128, 128, (c) => {
    c.fillStyle = kit.primary;
    c.fillRect(0, 0, 128, 128);
    c.fillStyle = kit.secondary;
    if (kit.pattern === 'vstripes') for (let i = 0; i < 128; i += 32) c.fillRect(i + 8, 0, 16, 128);
    if (kit.pattern === 'hstripes') for (let i = 0; i < 128; i += 32) c.fillRect(0, i + 8, 128, 16);
    if (kit.pattern === 'halves') c.fillRect(64, 0, 64, 128);
    if (kit.pattern === 'sash') {
      c.beginPath();
      c.moveTo(0, 20);
      c.lineTo(20, 0);
      c.lineTo(128, 108);
      c.lineTo(108, 128);
      c.fill();
    }
    if (kit.pattern === 'vneck') {
      c.beginPath();
      c.moveTo(40, 0);
      c.lineTo(64, 30);
      c.lineTo(88, 0);
      c.fill();
    }
    c.font = 'bold 60px Inter, Arial, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.lineWidth = 6;
    c.strokeStyle = readableOn(kit.number) === '#111827' ? 'rgba(0,0,0,0.6)' : 'rgba(255,255,255,0.6)';
    c.strokeText(String(num), 64, 70);
    c.fillStyle = kit.number;
    c.fillText(String(num), 64, 70);
  });
}

function labelSprite(text: string, color: string) {
  const tex = canvasTex(256, 64, (c) => {
    c.font = 'bold 34px Inter, Arial, sans-serif';
    const w = Math.min(250, c.measureText(text).width + 24);
    c.fillStyle = 'rgba(10,14,25,0.78)';
    c.beginPath();
    c.roundRect(128 - w / 2, 8, w, 48, 14);
    c.fill();
    c.fillStyle = color;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(text, 128, 33);
  });
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  sp.scale.set(3.6, 0.9, 1);
  sp.renderOrder = 10;
  return sp;
}

interface Figure {
  root: THREE.Group;
  legL: THREE.Object3D;
  legR: THREE.Object3D;
  armL: THREE.Object3D;
  armR: THREE.Object3D;
  label?: THREE.Sprite;
  ring?: THREE.Mesh;
  phase: number;
  heading: number;
}

export function createRenderer3D(container: HTMLElement, sim: MatchSim, humanClubId: string) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: false });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  container.appendChild(renderer.domElement);
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  renderer.domElement.style.display = 'block';

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#0b1020');
  scene.fog = new THREE.Fog('#0b1020', 140, 260);
  const camera = new THREE.PerspectiveCamera(36, 16 / 9, 0.5, 600);
  camera.position.set(0, 30, -70);

  // luces de estadio
  scene.add(new THREE.HemisphereLight('#dbeafe', '#1f3d2a', 1.1));
  const sun = new THREE.DirectionalLight('#ffffff', 1.6);
  sun.position.set(-30, 70, -40);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  sc.left = -65;
  sc.right = 65;
  sc.top = 45;
  sc.bottom = -45;
  sc.far = 200;
  scene.add(sun);

  // cancha
  const grass = new THREE.Mesh(new THREE.PlaneGeometry(PW + 8, PH + 8), new THREE.MeshLambertMaterial({ map: pitchTexture() }));
  grass.rotation.x = -Math.PI / 2;
  grass.receiveShadow = true;
  scene.add(grass);
  const apron = new THREE.Mesh(new THREE.PlaneGeometry(PW + 40, PH + 40), new THREE.MeshLambertMaterial({ color: '#226b34' }));
  apron.rotation.x = -Math.PI / 2;
  apron.position.y = -0.02;
  scene.add(apron);

  // arcos
  const white = new THREE.MeshLambertMaterial({ color: '#ffffff' });
  const netMat = new THREE.MeshBasicMaterial({ color: '#e5e7eb', wireframe: true, transparent: true, opacity: 0.35 });
  for (const side of [-1, 1]) {
    const gx = side * (PW / 2);
    const post = new THREE.CylinderGeometry(0.07, 0.07, 2.44, 10);
    for (const z of [-3.66, 3.66]) {
      const m = new THREE.Mesh(post, white);
      m.position.set(gx, 1.22, z);
      m.castShadow = true;
      scene.add(m);
    }
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 7.32, 10), white);
    bar.rotation.x = Math.PI / 2;
    bar.position.set(gx, 2.44, 0);
    bar.castShadow = true;
    scene.add(bar);
    const net = new THREE.Mesh(new THREE.BoxGeometry(2, 2.44, 7.32, 4, 6, 14), netMat);
    net.position.set(gx + side * 1, 1.22, 0);
    scene.add(net);
  }

  // carteles y tribunas
  const [home, away] = sim.teams;
  const kits = matchKits(home.input.kits ?? defaultKits(home.input.colors), away.input.kits ?? defaultKits(away.input.colors));
  const crowd = new THREE.MeshLambertMaterial({ map: crowdTexture([kits.home.primary, kits.home.secondary, kits.away.primary]) });
  const boardMat = new THREE.MeshBasicMaterial({
    map: canvasTex(512, 32, (c) => {
      c.fillStyle = '#0e1630';
      c.fillRect(0, 0, 512, 32);
      c.font = 'bold 22px Inter, Arial, sans-serif';
      c.fillStyle = '#22d3ee';
      c.fillText('FOOTBALL CROSS MANAGER', 12, 24);
      c.fillStyle = '#a78bfa';
      c.fillText('★ FCM ★', 360, 24);
    }),
  });
  const stand = (w: number, x: number, z: number, rotY: number) => {
    const g = new THREE.Group();
    for (let i = 0; i < 4; i++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(w, 2.4, 4), crowd);
      step.position.set(0, 1.2 + i * 2.4, i * 4);
      g.add(step);
    }
    const board = new THREE.Mesh(new THREE.BoxGeometry(w, 0.9, 0.2), boardMat);
    board.position.set(0, 0.45, -3.5);
    g.add(board);
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    scene.add(g);
  };
  stand(PW + 20, 0, PH / 2 + 8, 0);
  stand(PW + 20, 0, -PH / 2 - 8, Math.PI);
  stand(PH + 12, PW / 2 + 9, 0, -Math.PI / 2);
  stand(PH + 12, -PW / 2 - 9, 0, Math.PI / 2);

  // pelota y su sombra
  const ballTex = canvasTex(128, 64, (c) => {
    c.fillStyle = '#ffffff';
    c.fillRect(0, 0, 128, 64);
    c.fillStyle = '#111827';
    for (let i = 0; i < 6; i++) {
      c.beginPath();
      c.arc(12 + i * 22, 16 + (i % 2) * 30, 7, 0, Math.PI * 2);
      c.fill();
    }
  });
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.3, 20, 14), new THREE.MeshLambertMaterial({ map: ballTex }));
  ball.castShadow = true;
  scene.add(ball);
  const ballShadow = new THREE.Mesh(new THREE.CircleGeometry(0.35, 16), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.35 }));
  ballShadow.rotation.x = -Math.PI / 2;
  scene.add(ballShadow);

  // jugadores
  const humanSide = home.input.clubId === humanClubId ? 0 : away.input.clubId === humanClubId ? 1 : -1;
  const figures = new Map<SimPlayer, Figure>();
  const box = (w: number, h: number, d: number, mat: THREE.Material) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.castShadow = true;
    return m;
  };
  const limb = (w: number, h: number, mat: THREE.Material, y: number, x: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, 0);
    const m = box(w, h, w, mat);
    m.position.y = -h / 2;
    pivot.add(m);
    return pivot;
  };
  const figureOf = (sp: SimPlayer): Figure => {
    let f = figures.get(sp);
    if (f) return f;
    const team = sim.teams[sp.side];
    const isGK = FORMATIONS[team.tactics.formation][sp.slot]?.pos === 'GK';
    const kit = sp.side === 0 ? (isGK ? kits.homeGk : kits.home) : isGK ? kits.awayGk : kits.away;
    const shirt = new THREE.MeshLambertMaterial({ map: shirtTexture(kit, sp.p.shirt) });
    const plain = new THREE.MeshLambertMaterial({ color: kit.primary });
    const shorts = new THREE.MeshLambertMaterial({ color: kit.secondary });
    const skin = new THREE.MeshLambertMaterial({ color: SKIN[hash(sp.p.id) % SKIN.length] });
    const root = new THREE.Group();
    const s = 0.94 + ((hash(sp.p.id) % 9) / 100) * ((sp.p.height ?? 180) > 185 ? 1.3 : 1);
    const legL = limb(0.2, 0.88, plain, 0.92, -0.13);
    const legR = limb(0.2, 0.88, plain, 0.92, 0.13);
    const hips = box(0.48, 0.3, 0.28, shorts);
    hips.position.y = 0.98;
    const torso = box(0.52, 0.62, 0.3, shirt);
    torso.position.y = 1.43;
    const armL = limb(0.14, 0.62, shirt, 1.68, -0.34);
    const armR = limb(0.14, 0.62, shirt, 1.68, 0.34);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 10), skin);
    head.position.y = 1.92;
    head.castShadow = true;
    const body = new THREE.Group();
    body.add(legL, legR, hips, torso, armL, armR, head);
    body.scale.setScalar(s * 1.25); // un poco más grandes para verlos desde la cámara de TV
    root.add(body);
    f = { root, legL, legR, armL, armR, phase: hash(sp.p.id) % 7, heading: sp.side === 0 ? 0 : Math.PI };
    if (sp.side === humanSide) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.75, 0.95, 28), new THREE.MeshBasicMaterial({ color: MINE, transparent: true, opacity: 0.85 }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.03;
      root.add(ring);
      f.ring = ring;
      const label = labelSprite(sp.p.lastName, MINE);
      label.position.y = 3.2;
      root.add(label);
      f.label = label;
    }
    scene.add(root);
    figures.set(sp, f);
    return f;
  };
  let holderLabel: THREE.Sprite | null = null;
  let holderFor: SimPlayer | null = null;

  // tamaño
  const resize = () => {
    const w = container.clientWidth || 800;
    const h = Math.round(w * 0.6);
    container.style.height = `${h}px`;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  resize();
  const ro = new ResizeObserver(resize);
  ro.observe(container);

  const camTarget = new THREE.Vector3(0, 0, 0);
  const camPos = new THREE.Vector3(0, 30, -70);
  let last = performance.now();
  let lastCut = -1;

  function render(view: PitchView) {
    const now = performance.now();
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    const seen = new Set<SimPlayer>();
    for (const tm of view.sim.teams) {
      for (const sp of tm.all) {
        const at = view.pos(sp);
        const f = figures.get(sp);
        if (!at) {
          if (f) f.root.visible = false;
          continue;
        }
        const fig = f ?? figureOf(sp);
        seen.add(sp);
        fig.root.visible = true;
        fig.root.position.set(wx(at[0]), 0, wz(at[1]));
        // hacia dónde mira y si corre
        const pv = view.prev(sp) ?? at;
        const dx = wx(at[0]) - wx(pv[0]);
        const dz = wz(at[1]) - wz(pv[1]);
        const speed = Math.hypot(dx, dz); // metros por tick (2 s)
        let want = fig.heading;
        if (speed > 0.4) want = Math.atan2(dx, dz);
        else {
          const bxd = wx(view.ball[0]) - fig.root.position.x;
          const bzd = wz(view.ball[1]) - fig.root.position.z;
          if (Math.hypot(bxd, bzd) > 0.5) want = Math.atan2(bxd, bzd);
        }
        let d = want - fig.heading;
        while (d > Math.PI) d -= Math.PI * 2;
        while (d < -Math.PI) d += Math.PI * 2;
        fig.heading += d * Math.min(1, dt * 6);
        fig.root.rotation.y = fig.heading;
        const run = Math.min(1, speed / 6);
        fig.phase += dt * (3 + run * 9);
        const sw = Math.sin(fig.phase) * (0.15 + run * 0.75);
        fig.legL.rotation.x = sw;
        fig.legR.rotation.x = -sw;
        fig.armL.rotation.x = -sw * 0.8;
        fig.armR.rotation.x = sw * 0.8;
      }
    }
    for (const [sp, f] of figures) if (!seen.has(sp)) f.root.visible = false;

    // nombre del que tiene la pelota
    if (view.holder !== holderFor) {
      if (holderLabel) {
        holderLabel.parent?.remove(holderLabel);
        holderLabel.material.map?.dispose();
        holderLabel.material.dispose();
        holderLabel = null;
      }
      holderFor = view.holder;
      if (holderFor && holderFor.side !== humanSide) {
        holderLabel = labelSprite(holderFor.p.lastName, '#ffffff');
        holderLabel.position.y = 3.3;
        figures.get(holderFor)?.root.add(holderLabel);
      }
    }
    for (const [sp, f] of figures) {
      if (f.ring) (f.ring.material as THREE.MeshBasicMaterial).color.set(sp === view.holder ? '#fde047' : MINE);
    }

    // pelota
    const bx = wx(view.ball[0]);
    const bz = wz(view.ball[1]);
    const bh = view.ball[2];
    ball.position.set(bx, 0.3 + bh, bz);
    ball.rotation.x += dt * 6;
    ballShadow.position.set(bx, 0.02, bz);
    ballShadow.scale.setScalar(1 + bh * 0.08);

    // cámara de TV: de costado, siguiendo la pelota; en la repetición, detrás del arco
    if (view.replay) {
      const goalX = bx >= 0 ? PW / 2 : -PW / 2;
      camPos.lerp(new THREE.Vector3(goalX + Math.sign(goalX) * 16, 9, bz * 0.5 + 12), Math.min(1, dt * 2));
      camTarget.lerp(new THREE.Vector3(bx - Math.sign(goalX) * 6, 1, bz), Math.min(1, dt * 3));
    } else {
      const fx = THREE.MathUtils.clamp(bx, -40, 40);
      camPos.lerp(new THREE.Vector3(fx * 0.9, 19, -PH / 2 - 22 + Math.abs(bz) * 0.1), Math.min(1, dt * 1.6));
      camTarget.lerp(new THREE.Vector3(fx, 0, bz * 0.45), Math.min(1, dt * 2.2));
    }
    // corte de cámara: al saltar a otra jugada, la cámara no "vuela" por la cancha
    if (view.cut !== lastCut) {
      lastCut = view.cut;
      if (view.replay) {
        const gx = bx >= 0 ? PW / 2 : -PW / 2;
        camPos.set(gx + Math.sign(gx) * 16, 9, bz * 0.5 + 12);
        camTarget.set(bx - Math.sign(gx) * 6, 1, bz);
      } else {
        const fx = THREE.MathUtils.clamp(bx, -40, 40);
        camPos.set(fx * 0.9, 19, -PH / 2 - 22 + Math.abs(bz) * 0.1);
        camTarget.set(fx, 0, bz * 0.45);
      }
    }
    camera.position.copy(camPos);
    camera.lookAt(camTarget);
    renderer.render(scene, camera);
  }

  function dispose() {
    ro.disconnect();
    scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
      for (const mat of mats) {
        (mat as THREE.MeshBasicMaterial).map?.dispose();
        mat.dispose();
      }
    });
    renderer.dispose();
    renderer.domElement.remove();
  }

  return { render: (v: PitchView) => render(v), dispose };
}
