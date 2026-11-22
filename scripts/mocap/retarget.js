// Herramienta (fuera del juego): traspasa capturas BVH de la CMU al esqueleto Mixamo del jugador.
import * as THREE from '/node_modules/.vite/deps/three.js';
import { BVHLoader } from '/node_modules/three/examples/jsm/loaders/BVHLoader.js';
import { GLTFLoader } from '/node_modules/three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from '/node_modules/three/examples/jsm/libs/meshopt_decoder.module.js';
import { clone as cloneSkinned } from '/node_modules/three/examples/jsm/utils/SkeletonUtils.js';

// destino (Mixamo) <- origen (CMU)
const MAP = {
  Hips: 'Hips', Spine: 'LowerBack', Spine1: 'Spine', Spine2: 'Spine1', Neck: 'Neck', Head: 'Head',
  LeftShoulder: 'LeftShoulder', LeftArm: 'LeftArm', LeftForeArm: 'LeftForeArm', LeftHand: 'LeftHand',
  RightShoulder: 'RightShoulder', RightArm: 'RightArm', RightForeArm: 'RightForeArm', RightHand: 'RightHand',
  LeftUpLeg: 'LeftUpLeg', LeftLeg: 'LeftLeg', LeftFoot: 'LeftFoot', LeftToeBase: 'LeftToeBase',
  RightUpLeg: 'RightUpLeg', RightLeg: 'RightLeg', RightFoot: 'RightFoot', RightToeBase: 'RightToeBase',
};
// hacia dónde "apunta" cada hueso (hijo de referencia) en cada esqueleto
const TGT_CHILD = {
  Spine: 'Spine1', Spine1: 'Spine2', Neck: 'Head', Head: 'HeadTop_End',
  LeftShoulder: 'LeftArm', LeftArm: 'LeftForeArm', LeftForeArm: 'LeftHand', LeftHand: 'LeftHandMiddle1',
  RightShoulder: 'RightArm', RightArm: 'RightForeArm', RightForeArm: 'RightHand', RightHand: 'RightHandMiddle1',
  LeftUpLeg: 'LeftLeg', LeftLeg: 'LeftFoot', LeftFoot: 'LeftToeBase', LeftToeBase: 'LeftToe_End',
  RightUpLeg: 'RightLeg', RightLeg: 'RightFoot', RightFoot: 'RightToeBase', RightToeBase: 'RightToe_End',
};
const SRC_CHILD = {
  LowerBack: 'Spine', Spine: 'Spine1', Neck: 'Neck1', Head: 'HeadEnd',
  LeftShoulder: 'LeftArm', LeftArm: 'LeftForeArm', LeftForeArm: 'LeftHand', LeftHand: 'LeftFingerBase',
  RightShoulder: 'RightArm', RightArm: 'RightForeArm', RightForeArm: 'RightHand', RightHand: 'RightFingerBase',
  LeftUpLeg: 'LeftLeg', LeftLeg: 'LeftFoot', LeftFoot: 'LeftToeBase', LeftToeBase: 'LeftToeEnd',
  RightUpLeg: 'RightLeg', RightLeg: 'RightFoot', RightFoot: 'RightToeBase', RightToeBase: 'RightToeEnd',
};

const wq = (o) => o.getWorldQuaternion(new THREE.Quaternion());
const wp = (o) => o.getWorldPosition(new THREE.Vector3());

function basis(up, right) {
  const y = up.clone().normalize();
  const x = right.clone().sub(y.clone().multiplyScalar(right.dot(y))).normalize();
  const z = new THREE.Vector3().crossVectors(x, y).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
}

let modelP = null;
export async function loadModel() {
  if (!modelP) modelP = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('/models/player.glb');
  return modelP;
}

/** Carga un BVH: arma el esqueleto de origen (con puntas para direcciones) y su mezclador. */
async function loadSource(url) {
  const res = new BVHLoader().parse(await (await fetch(url)).text());
  const root = res.skeleton.bones[0];
  // las "puntas" (End Site) se llaman ENDSITE en three: les ponemos nombre según el padre
  root.traverse((b) => {
    if (b.name === 'ENDSITE') {
      const p = b.parent.name;
      b.name = p === 'Head' ? 'HeadEnd' : p === 'LeftToeBase' ? 'LeftToeEnd' : p === 'RightToeBase' ? 'RightToeEnd' : `${p}_end`;
    }
  });
  const clip = res.clip.clone();
  clip.tracks.forEach((t) => (t.name = t.name.replace(/^\.bones\[(.+)\]/, '$1')));
  const holder = new THREE.Group();
  holder.add(root);
  holder.updateMatrixWorld(true);
  const mixer = new THREE.AnimationMixer(holder);
  return { root, holder, clip, mixer };
}

/**
 * Traspasa [from, to] segundos de la captura. inPlace: sin desplazamiento horizontal.
 * yaw: giro extra (rad) para que mire hacia adelante. Devuelve un AnimationClip para el jugador.
 */
export async function retarget(url, { from = 0, to, fps = 30, inPlace = true, yaw = null, name = 'clip', mirror = false, face = null } = {}) {
  const g = await loadModel();
  const tgt = cloneSkinned(g.scene);
  tgt.updateMatrixWorld(true);
  const T = (n) => tgt.getObjectByName(`mixamorig${n}`);
  const src = await loadSource(url);
  const S = (n) => src.root.getObjectByName(n);

  // poses de descanso
  const restS = {}, restT = {};
  for (const [t, s] of Object.entries(MAP)) {
    restS[s] = { q: wq(S(s)), p: wp(S(s)) };
    restT[t] = { q: wq(T(t)), p: wp(T(t)) };
  }
  // corrección de pose de partida (el destino está en "T", el origen no)
  const C = {};
  for (const [t, s] of Object.entries(MAP)) {
    if (t === 'Hips' || t === 'Spine2') continue;
    const dT = wp(T(TGT_CHILD[t])).sub(restT[t].p).normalize();
    const dS = wp(S(SRC_CHILD[s])).sub(restS[s].p).normalize();
    C[t] = new THREE.Quaternion().setFromUnitVectors(dT, dS);
  }
  const bT = (hips) => hips
    ? basis(wp(T('Spine1')).sub(wp(T('Hips'))), wp(T('RightUpLeg')).sub(wp(T('LeftUpLeg'))))
    : basis(wp(T('Head')).sub(wp(T('Spine2'))), wp(T('RightArm')).sub(wp(T('LeftArm'))));
  const bS = (hips) => hips
    ? basis(wp(S('Spine')).sub(wp(S('Hips'))), wp(S('RightUpLeg')).sub(wp(S('LeftUpLeg'))))
    : basis(wp(S('Head')).sub(wp(S('Spine1'))), wp(S('RightArm')).sub(wp(S('LeftArm'))));
  C.Hips = bS(true).multiply(bT(true).invert());
  C.Spine2 = bS(false).multiply(bT(false).invert());
  // escala: largo de pierna
  const legT = restT.Hips.p.y - restT.LeftFoot.p.y;
  const legS = restS.Hips.p.y - restS.LeftFoot.p.y;
  const scale = legT / legS;

  const action = src.mixer.clipAction(src.clip);
  action.play();
  const end = to ?? src.clip.duration;
  const n = Math.max(2, Math.round((end - from) * fps) + 1);
  const times = [];
  const quats = Object.fromEntries(Object.keys(MAP).map((k) => [k, []]));
  const hipPos = [];
  const order = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightShoulder', 'RightArm', 'RightForeArm', 'RightHand', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'LeftToeBase', 'RightUpLeg', 'RightLeg', 'RightFoot', 'RightToeBase'];

  // giro para mirar hacia adelante (+Z del jugador): según hacia dónde miraba al empezar
  const sampleAt = (t) => {
    src.mixer.setTime(t);
    src.holder.updateMatrixWorld(true);
  };
  let fix = new THREE.Quaternion();
  sampleAt(from);
  const hips0 = wq(S('Hips')).multiply(restS.Hips.q.clone().invert()).multiply(C.Hips).multiply(restT.Hips.q);
  const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(hips0.clone().multiply(restT.Hips.q.clone().invert()));
  let ang = yaw ?? -Math.atan2(fwd.x, fwd.z);
  // face: { bone, at, to: [x, z] } -> el movimiento de ese hueso en ese instante apunta hacia "to"
  if (face) {
    sampleAt(face.at - 0.03);
    const a = wp(S(face.bone));
    sampleAt(face.at + 0.03);
    const v = wp(S(face.bone)).sub(a);
    ang = Math.atan2(face.to[0], face.to[1]) - Math.atan2(v.x, v.z);
    sampleAt(from);
  }
  fix.setFromAxisAngle(new THREE.Vector3(0, 1, 0), ang);
  const p0 = wp(S('Hips'));

  const hipsParent = T('Hips').parent;
  for (let i = 0; i < n; i++) {
    const t = from + (i / (n - 1)) * (end - from);
    sampleAt(t);
    times.push(t - from);
    const W = {};
    for (const k of order) {
      const s = MAP[k];
      const delta = wq(S(s)).multiply(restS[s].q.clone().invert());
      W[k] = fix.clone().multiply(delta).multiply(C[k]).multiply(restT[k].q);
    }
    // a locales: padre (ya convertido) inverso por mundo
    for (const k of order) {
      const parent = T(k).parent;
      const pName = parent.name.replace('mixamorig', '');
      const pw = W[pName] ?? wq(parent);
      quats[k].push(pw.clone().invert().multiply(W[k]));
    }
    // posición de la cadera
    const d = wp(S('Hips')).sub(p0).multiplyScalar(scale).applyQuaternion(fix);
    if (inPlace) { d.x = 0; d.z = 0; }
    const world = restT.Hips.p.clone().add(d);
    hipPos.push(hipsParent.worldToLocal(world.clone()));
  }
  const tracks = [];
  for (const k of order) {
    const arr = [];
    for (const q of quats[k]) {
      const qq = mirror ? new THREE.Quaternion(q.x, -q.y, -q.z, q.w) : q;
      arr.push(qq.x, qq.y, qq.z, qq.w);
    }
    const tk = mirror ? (k.startsWith('Left') ? `Right${k.slice(4)}` : k.startsWith('Right') ? `Left${k.slice(5)}` : k) : k;
    tracks.push(new THREE.QuaternionKeyframeTrack(`mixamorig${tk}.quaternion`, times, arr));
  }
  const pos = [];
  for (const p of hipPos) pos.push(mirror ? -p.x : p.x, p.y, p.z);
  tracks.push(new THREE.VectorKeyframeTrack('mixamorigHips.position', times, pos));
  return new THREE.AnimationClip(name, end - from, tracks);
}

/** Datos de la captura para elegir el tramo: velocidad de cada pie y altura de la cadera por cuadro. */
export async function analyze(url, fps = 30) {
  const src = await loadSource(url);
  const a = src.mixer.clipAction(src.clip);
  a.play();
  const out = [];
  let prevL = null, prevR = null;
  for (let t = 0; t <= src.clip.duration; t += 1 / fps) {
    src.mixer.setTime(t);
    src.holder.updateMatrixWorld(true);
    const l = wp(src.root.getObjectByName('LeftFoot')), r = wp(src.root.getObjectByName('RightFoot')), h = wp(src.root.getObjectByName('Hips'));
    out.push({ t: +t.toFixed(2), vl: prevL ? +(l.distanceTo(prevL) * fps).toFixed(1) : 0, vr: prevR ? +(r.distanceTo(prevR) * fps).toFixed(1) : 0, hy: +h.y.toFixed(1), hx: +h.x.toFixed(1), hz: +h.z.toFixed(1) });
    prevL = l; prevR = r;
  }
  return { duration: src.clip.duration, frames: out };
}

/** Dibuja el jugador con el clip en varios momentos (tira de cuadros) en un canvas. */
export async function filmstrip(clip, cols = 6, rows = 1, w = 180, h = 260, side = false) {
  const g = await loadModel();
  const canvas = document.createElement('canvas');
  canvas.width = cols * w; canvas.height = rows * h;
  document.body.appendChild(canvas);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(cols * w, rows * h, false);
  renderer.setScissorTest(true);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x203040);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x445566, 2.5));
  const dl = new THREE.DirectionalLight(0xffffff, 2); dl.position.set(2, 4, 3); scene.add(dl);
  const m = cloneSkinned(g.scene);
  scene.add(m);
  const grid = new THREE.GridHelper(4, 8, 0x88aa88, 0x557755); scene.add(grid);
  const hgt = 1.8;
  const hipsBone = m.getObjectByName('mixamorigHips');
  const cam = new THREE.PerspectiveCamera(35, w / h, 0.01, 100);
  const mixer = new THREE.AnimationMixer(m);
  mixer.clipAction(clip).play();
  const total = cols * rows;
  for (let i = 0; i < total; i++) {
    const t = (i / (total - 1)) * clip.duration;
    mixer.setTime(t);
    m.updateMatrixWorld(true);
    const c = hipsBone.getWorldPosition(new THREE.Vector3());
    if (side) cam.position.set(c.x + hgt * 3.2, hgt * 0.55, c.z);
    else cam.position.set(c.x + hgt * 1.6, hgt * 0.6, c.z + hgt * 2.8);
    cam.lookAt(c.x, hgt * 0.45, c.z);
    const x = (i % cols) * w, y = (rows - 1 - Math.floor(i / cols)) * h;
    renderer.setViewport(x, y, w, h); renderer.setScissor(x, y, w, h);
    renderer.render(scene, cam);
  }
  return canvas;
}

export { THREE };

/** Clip -> datos compactos para el juego (cuadros parejos, 4 decimales). */
export function pack(clip, fps, extra = {}) {
  const r4 = (v) => Math.round(v * 10000) / 10000;
  const out = { dur: +clip.duration.toFixed(3), fps, bones: {}, ...extra };
  for (const t of clip.tracks) {
    const [bone, prop] = t.name.split('.');
    const k = bone.replace('mixamorig', '');
    if (prop === 'quaternion') out.bones[k] = Array.from(t.values, r4);
    else out.hips = Array.from(t.values, (v) => Math.round(v * 10) / 10);
  }
  return out;
}
