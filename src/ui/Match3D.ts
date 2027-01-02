/**
 * VISTA 3D DEL PARTIDO (beta)
 * Dibuja la MISMA simulación que la vista 2D, en un estadio 3D: cancha, arcos, tribunas,
 * jugadores con la camiseta de su club, pelota que vuela en los pelotazos y centros,
 * y una cámara de TV que sigue la jugada (detrás del arco en las repeticiones).
 * Tus jugadores llevan un aro de color y su apellido, para seguirlos fácil.
 * Se carga sólo cuando se elige "3D" (three.js no entra en la descarga inicial).
 */
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { defaultKits, matchKits, readableOn } from '../engine/design';
import { FORMATIONS } from '../engine/formations';
import type { MatchSim, SimPlayer } from '../engine/match';
import type { Kit } from '../engine/types';
import { KEEPER_REACH, KICK_AT, PREV_FRAMES, type PitchView, type Touch } from './broadcast';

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

/** Cielo de noche de partido: degradé, estrellas y el resplandor de la ciudad en el horizonte. */
function skyTexture() {
  const tex = canvasTex(64, 512, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0, '#020617');
    g.addColorStop(0.45, '#0b1736');
    g.addColorStop(0.75, '#1e2a5a');
    g.addColorStop(1, '#3b3270');
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 512);
    for (let i = 0; i < 60; i++) {
      c.fillStyle = `rgba(255,255,255,${0.3 + Math.random() * 0.6})`;
      c.fillRect(Math.random() * 64, Math.random() * 260, 1, 1);
    }
  });
  tex.mapping = THREE.EquirectangularReflectionMapping;
  return tex;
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
    const TW = (PW + 2 * M) * S;
    const TH = (PH + 2 * M) * S;
    // franjas del corte de pasto (a lo largo) y un damero suave (a lo ancho)
    for (let i = 0; i < 14; i++) {
      c.fillStyle = i % 2 ? '#2f8f45' : '#28803c';
      c.fillRect(X(-M + (i * (PW + 2 * M)) / 14), 0, ((PW + 2 * M) / 14) * S + 1, TH);
    }
    for (let j = 0; j < 8; j++) {
      if (j % 2) continue;
      c.fillStyle = 'rgba(255,255,255,0.035)';
      c.fillRect(0, (j * TH) / 8, TW, TH / 8);
    }
    // textura del pasto: miles de briznas de tonos apenas distintos
    for (let i = 0; i < 60000; i++) {
      const l = Math.random();
      c.fillStyle = l < 0.5 ? 'rgba(20,70,30,0.18)' : l < 0.85 ? 'rgba(90,170,90,0.12)' : 'rgba(160,200,120,0.12)';
      c.fillRect(Math.random() * TW, Math.random() * TH, 2, 3 + Math.random() * 3);
    }
    // pasto gastado frente a los arcos y en el medio
    const worn = (x: number, y: number, r: number, a: number) => {
      const g = c.createRadialGradient(X(x), X(y), 0, X(x), X(y), r * S);
      g.addColorStop(0, `rgba(120,110,60,${a})`);
      g.addColorStop(1, 'rgba(120,110,60,0)');
      c.fillStyle = g;
      c.fillRect(X(x) - r * S, X(y) - r * S, r * 2 * S, r * 2 * S);
    };
    for (const gx of [0, PW]) {
      worn(gx + (gx ? -3 : 3), PH / 2, 6, 0.35);
      worn(gx + (gx ? -11 : 11), PH / 2, 3, 0.25);
    }
    worn(PW / 2, PH / 2, 5, 0.12);
    // luz de estadio: el centro más iluminado, los bordes más oscuros
    const vg = c.createRadialGradient(TW / 2, TH / 2, TH * 0.2, TW / 2, TH / 2, TW * 0.62);
    vg.addColorStop(0, 'rgba(255,255,255,0.05)');
    vg.addColorStop(1, 'rgba(0,0,0,0.22)');
    c.fillStyle = vg;
    c.fillRect(0, 0, TW, TH);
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
const SKINS = ['#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#ffdbac', '#a0522d'];
const pickC = (a: string[]) => a[Math.floor(Math.random() * a.length)];

/** Camiseta de un hincha: casi todos con los colores de su club (local mayoría), algunos neutros. */
function fanColor(home: [string, string], away: [string, string], awaySide: boolean) {
  const r = Math.random();
  if (r < 0.12) return pickC(['#e5e7eb', '#1f2937', '#64748b', '#f8fafc']);
  const team = awaySide ? (r < 0.6 ? away : home) : r < 0.85 ? home : away;
  return Math.random() < 0.7 ? team[0] : team[1];
}

/**
 * Hinchada vista de frente (lo que mira a la cancha en cada escalón): dos filas de gente sentada,
 * con cabeza, cuerpo y camiseta; algunos con los brazos arriba, bufandas y alguna bandera.
 * 16 m de tribuna por cada repetición (cada persona ~0,5 m).
 */
function crowdFrontTexture(home: [string, string], away: [string, string], awaySide = false) {
  const Wt = 1024;
  const Ht = 160;
  return canvasTex(Wt, Ht, (c) => {
    c.fillStyle = '#1e293b';
    c.fillRect(0, 0, Wt, Ht);
    // butacas
    c.fillStyle = '#0f172a';
    for (let x = 0; x < Wt; x += 32) c.fillRect(x + 2, Ht - 30, 28, 30);
    const row = (baseY: number, scale: number) => {
      for (let x = -10; x < Wt + 10; x += 31 + Math.random() * 4) {
        if (Math.random() < 0.06) continue; // algún lugar vacío
        const col = fanColor(home, away, awaySide);
        const bw = 22 * scale;
        const bh = 38 * scale;
        const cx = x + Math.random() * 4;
        // brazos arriba
        if (Math.random() < 0.22) {
          c.strokeStyle = col;
          c.lineWidth = 6 * scale;
          c.beginPath();
          c.moveTo(cx - bw / 2 + 3, baseY - bh + 10);
          c.lineTo(cx - bw / 2 - 4, baseY - bh - 18 * scale);
          c.moveTo(cx + bw / 2 - 3, baseY - bh + 10);
          c.lineTo(cx + bw / 2 + 4, baseY - bh - 18 * scale);
          c.stroke();
        }
        // cuerpo
        c.fillStyle = col;
        c.beginPath();
        c.roundRect(cx - bw / 2, baseY - bh, bw, bh, 7 * scale);
        c.fill();
        // bufanda
        if (Math.random() < 0.18) {
          c.fillStyle = awaySide ? away[1] : home[1];
          c.fillRect(cx - bw / 2, baseY - bh + 2, bw, 5 * scale);
        }
        // cabeza
        c.fillStyle = pickC(SKINS);
        c.beginPath();
        c.arc(cx, baseY - bh - 9 * scale, 9 * scale, 0, Math.PI * 2);
        c.fill();
        // pelo o gorro
        c.fillStyle = Math.random() < 0.15 ? (awaySide ? away[0] : home[0]) : pickC(['#1c1917', '#3f2a1d', '#78350f', '#d6b370', '#111827']);
        c.beginPath();
        c.arc(cx, baseY - bh - 11 * scale, 9 * scale, Math.PI, Math.PI * 2);
        c.fill();
      }
    };
    row(95, 0.95);
    row(158, 1.05);
    // alguna bandera grande colgada
    if (Math.random() < 0.8) {
      const fx = Math.random() * (Wt - 260);
      const team = awaySide ? away : home;
      for (let i = 0; i < 6; i++) {
        c.fillStyle = i % 2 ? team[1] : team[0];
        c.fillRect(fx + i * 40, 104, 40, 50);
      }
    }
  });
}

/** Hinchada vista desde arriba (el escalón): filas de butacas con cabezas y hombros. */
function crowdTopTexture(home: [string, string], away: [string, string], awaySide = false) {
  const Wt = 1024;
  const Ht = 256;
  return canvasTex(Wt, Ht, (c) => {
    c.fillStyle = '#334155';
    c.fillRect(0, 0, Wt, Ht);
    for (let r = 0; r < 4; r++) {
      const y = 28 + r * 62;
      c.fillStyle = '#1e293b';
      c.fillRect(0, y + 20, Wt, 10);
      for (let x = 4; x < Wt; x += 32) {
        if (Math.random() < 0.07) continue;
        c.fillStyle = fanColor(home, away, awaySide);
        c.beginPath();
        c.ellipse(x + 14, y + 12, 14, 10, 0, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = Math.random() < 0.7 ? pickC(['#1c1917', '#3f2a1d', '#78350f', '#d6b370']) : pickC(SKINS);
        c.beginPath();
        c.arc(x + 14, y + 6, 7, 0, Math.PI * 2);
        c.fill();
      }
    }
  });
}


/** Camiseta: color, diseño y número (adelante y atrás). */
/** Camiseta que envuelve el torso: color, diseño y número adelante y atrás. */
function shirtTexture(kit: Kit, num: number) {
  return canvasTex(256, 128, (c) => {
    c.fillStyle = kit.primary;
    c.fillRect(0, 0, 256, 128);
    c.fillStyle = kit.secondary;
    if (kit.pattern === 'vstripes') for (let i = 0; i < 256; i += 32) c.fillRect(i + 8, 0, 14, 128);
    if (kit.pattern === 'hstripes') for (let i = 0; i < 128; i += 30) c.fillRect(0, i + 6, 256, 14);
    if (kit.pattern === 'halves') {
      c.fillRect(64, 0, 64, 128);
      c.fillRect(192, 0, 64, 128);
    }
    if (kit.pattern === 'sash') {
      c.beginPath();
      c.moveTo(0, 14);
      c.lineTo(14, 0);
      c.lineTo(128, 114);
      c.lineTo(114, 128);
      c.fill();
    }
    if (kit.pattern === 'pinstripes') for (let i = 0; i < 256; i += 12) c.fillRect(i + 4, 0, 3, 128);
    if (kit.pattern === 'quarters') for (const o of [0, 128]) {
      c.fillRect(o + 64, 0, 64, 64);
      c.fillRect(o, 64, 64, 64);
    }
    if (kit.pattern === 'chevron') for (const o of [0, 128]) {
      c.beginPath();
      c.moveTo(o, 20);
      c.lineTo(o + 64, 60);
      c.lineTo(o + 128, 20);
      c.lineTo(o + 128, 40);
      c.lineTo(o + 64, 80);
      c.lineTo(o, 40);
      c.fill();
    }
    if (kit.pattern === 'band') c.fillRect(0, 44, 256, 22);
    if (kit.pattern === 'diagonal') for (const o of [0, 128]) {
      c.beginPath();
      c.moveTo(o, 128);
      c.lineTo(o + 128, 0);
      c.lineTo(o + 128, 128);
      c.fill();
    }
    if (kit.pattern === 'checks') for (let i = 0; i < 16; i++) for (let j = 0; j < 8; j++) if ((i + j) % 2) c.fillRect(i * 16, j * 16, 16, 16);
    // cuello
    c.fillRect(0, 0, 256, kit.pattern === 'vneck' ? 0 : 6);
    if (kit.pattern === 'vneck') {
      c.beginPath();
      c.moveTo(44, 0);
      c.lineTo(64, 22);
      c.lineTo(84, 0);
      c.fill();
    }
    c.font = 'bold 54px Inter, Arial, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.lineWidth = 5;
    c.strokeStyle = readableOn(kit.number) === '#111827' ? 'rgba(0,0,0,0.55)' : 'rgba(255,255,255,0.55)';
    for (const x of num > 0 ? [64, 192] : []) {
      c.strokeText(String(num), x, 70);
      c.fillStyle = kit.number;
      c.fillText(String(num), x, 70);
    }
  });
}

/**
 * Pelota de fútbol clásica (pentágonos negros y hexágonos blancos con costuras), pintada
 * en una textura que envuelve la esfera.
 */
function ballTexture() {
  const PHI = (1 + Math.sqrt(5)) / 2;
  const pent: number[][] = [];
  for (const a of [-1, 1]) for (const b of [-PHI, PHI]) pent.push([0, a, b], [a, b, 0], [b, 0, a]);
  const hex: number[][] = [];
  for (const a of [-1, 1]) for (const b of [-1, 1]) for (const c of [-1, 1]) hex.push([a, b, c]);
  for (const a of [-1, 1]) for (const b of [-1, 1]) hex.push([0, a / PHI, b * PHI], [a / PHI, b * PHI, 0], [b * PHI, 0, a / PHI]);
  const norm = (v: number[]) => {
    const l = Math.hypot(v[0], v[1], v[2]);
    return [v[0] / l, v[1] / l, v[2] / l];
  };
  const pts = [...pent.map((v) => ({ v: norm(v), p: true })), ...hex.map((v) => ({ v: norm(v), p: false }))];
  const W = 512;
  const H = 256;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const c = cv.getContext('2d')!;
  const img = c.createImageData(W, H);
  for (let y = 0; y < H; y++) {
    const lat = Math.PI / 2 - ((y + 0.5) / H) * Math.PI;
    for (let x = 0; x < W; x++) {
      const lon = ((x + 0.5) / W) * Math.PI * 2;
      const d = [Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon)];
      let b1 = -2;
      let b2 = -2;
      let pen = false;
      for (const q of pts) {
        // los pentágonos son un poco más chicos que los hexágonos
        const dot = d[0] * q.v[0] + d[1] * q.v[1] + d[2] * q.v[2] - (q.p ? 0.02 : 0);
        if (dot > b1) {
          b2 = b1;
          b1 = dot;
          pen = q.p;
        } else if (dot > b2) b2 = dot;
      }
      const seam = b1 - b2 < 0.012;
      const i = (y * W + x) * 4;
      const v = seam ? 120 : pen ? 22 : 246;
      img.data[i] = v;
      img.data[i + 1] = v;
      img.data[i + 2] = pen && !seam ? 34 : v;
      img.data[i + 3] = 255;
    }
  }
  c.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Número para la espalda de la camiseta. */
/** Cara (ojos, cejas, nariz y boca) sobre fondo transparente; algunas variantes según el jugador. */
const faceCache = new Map<number, THREE.CanvasTexture>();
function faceTexture(v: number) {
  const hit = faceCache.get(v);
  if (hit) return hit;
  const tex = canvasTex(128, 128, (c) => {
    c.clearRect(0, 0, 128, 128);
    const eyeY = 54 + (v % 3) * 2;
    const gap = 22 + (v % 2) * 3;
    // ojos
    for (const sx of [-1, 1]) {
      c.fillStyle = '#f8fafc';
      c.beginPath();
      c.ellipse(64 + sx * gap, eyeY, 9, 6, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = ['#3b2414', '#1f2937', '#365314', '#1e3a8a'][v % 4];
      c.beginPath();
      c.arc(64 + sx * gap, eyeY, 4.5, 0, Math.PI * 2);
      c.fill();
      // cejas
      c.strokeStyle = 'rgba(30,20,10,0.85)';
      c.lineWidth = 4;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(64 + sx * (gap - 10), eyeY - 13 - (v % 2) * 2);
      c.lineTo(64 + sx * (gap + 10), eyeY - 15);
      c.stroke();
    }
    // nariz (sombra suave)
    c.strokeStyle = 'rgba(80,40,20,0.35)';
    c.lineWidth = 4;
    c.beginPath();
    c.moveTo(66, eyeY + 6);
    c.quadraticCurveTo(70, eyeY + 20, 62, eyeY + 24);
    c.stroke();
    // boca
    c.strokeStyle = 'rgba(120,40,40,0.8)';
    c.lineWidth = 4;
    c.beginPath();
    const smile = v % 3 === 0 ? 6 : 2;
    c.moveTo(50, eyeY + 38);
    c.quadraticCurveTo(64, eyeY + 38 + smile, 78, eyeY + 38);
    c.stroke();
    // barba en algunos
    if (v % 5 === 0) {
      c.fillStyle = 'rgba(40,25,15,0.28)';
      c.beginPath();
      c.ellipse(64, eyeY + 44, 26, 14, 0, 0, Math.PI * 2);
      c.fill();
    }
  });
  faceCache.set(v, tex);
  return tex;
}

function numberTexture(num: number, kit: Kit) {
  return canvasTex(64, 64, (c) => {
    c.clearRect(0, 0, 64, 64);
    c.font = 'bold 46px Inter, Arial, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.lineWidth = 5;
    c.strokeStyle = readableOn(kit.number) === '#111827' ? 'rgba(0,0,0,0.6)' : 'rgba(255,255,255,0.6)';
    c.strokeText(String(num), 32, 35);
    c.fillStyle = kit.number;
    c.fillText(String(num), 32, 35);
  });
}

/** Red del arco: cuadrícula blanca sobre fondo transparente. */
function netTexture() {
  const tex = canvasTex(64, 64, (c) => {
    c.clearRect(0, 0, 64, 64);
    c.strokeStyle = 'rgba(255,255,255,0.95)';
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(0, 1);
    c.lineTo(64, 1);
    c.moveTo(1, 0);
    c.lineTo(1, 64);
    c.stroke();
  });
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/** Brillo redondo (reflectores y luces). */
function glowTexture(color: string) {
  return canvasTex(64, 64, (c) => {
    const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, color);
    g.addColorStop(0.25, color);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
  });
}

/** Cartel con el nombre (y una flechita si es el que tiene la pelota). */
function labelSprite(text: string, color: string, arrow = false) {
  const tex = canvasTex(256, 80, (c) => {
    c.font = 'bold 32px Inter, Arial, sans-serif';
    const w = Math.min(250, c.measureText(text).width + 24);
    c.fillStyle = 'rgba(10,14,25,0.8)';
    c.beginPath();
    c.roundRect(128 - w / 2, 6, w, 46, 12);
    c.fill();
    c.fillStyle = color;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(text, 128, 30);
    if (arrow) {
      c.fillStyle = '#ffffff';
      c.beginPath();
      c.moveTo(116, 58);
      c.lineTo(140, 58);
      c.lineTo(128, 76);
      c.fill();
    }
  });
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  sp.scale.set(3.6, 1.12, 1);
  sp.renderOrder = 10;
  return sp;
}

interface Figure {
  root: THREE.Group;
  /** posición dibujada en el cuadro anterior (para medir la velocidad real en pantalla) */
  mx?: number;
  mz?: number;
  legL: THREE.Object3D;
  legR: THREE.Object3D;
  kneeL: THREE.Object3D;
  kneeR: THREE.Object3D;
  armL: THREE.Object3D;
  armR: THREE.Object3D;
  torso: THREE.Object3D;
  body: THREE.Object3D;
  label?: THREE.Sprite;
  ring?: THREE.Mesh;
  phase: number;
  heading: number;
  /** inclinación en las curvas y hacia dónde mira la cabeza (suavizados) */
  lean?: number;
  look?: number;
  /** personaje con esqueleto y animaciones reales (si se pudo cargar el modelo) */
  rig?: Rig;
}

interface Rig {
  mixer: THREE.AnimationMixer;
  idle: THREE.AnimationAction;
  walk: THREE.AnimationAction;
  run: THREE.AnimationAction;
  bones: Record<'upL' | 'upR' | 'legL' | 'legR' | 'spine' | 'armL' | 'armR' | 'neck', THREE.Object3D>;
  /** todos los huesos por nombre (para los gestos capturados) */
  named: Record<string, THREE.Object3D>;
  /** usa la otra variante de remate */
  alt: boolean;
  /** zurdo (sólo visual: qué pierna usa en los gestos) */
  left: boolean;
  /** tiempo festejando */
  cel?: number;
  /** patada en curso (se anima a velocidad real, con el golpe en el momento en que sale la pelota) */
  kick?: { key: string; clip: Gesture; hitAt: number; seen: number };
  /** velocidad real en pantalla (m/s), suavizada */
  v: number;
  lx?: number;
  lz?: number;
  /** posición anterior y si va caminando hacia atrás (defensor que retrocede mirando la pelota) */
  px?: number;
  pz?: number;
  back?: boolean;
  /** aceleración suavizada (m/s²) */
  acc?: number;
}

/** Uniforme pintado sobre el cuerpo del modelo según la altura de cada parte (pose de referencia). */
function kitMaterial(kit: Kit, skin: string, joints: boolean, box: THREE.Box3, normalMap: THREE.Texture | null = null) {
  // (el relieve del modelo: músculos, cara, manos)
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.7, metalness: 0, normalMap });
  const uni = {
    uShirt: { value: new THREE.Color(kit.primary) },
    uTrim: { value: new THREE.Color(kit.secondary) },
    uShorts: { value: new THREE.Color(kit.secondary) },
    uSocks: { value: new THREE.Color(kit.primary) },
    uSkin: { value: new THREE.Color(skin) },
    uBoots: { value: new THREE.Color('#111827') },
    uPattern: { value: ['plain', 'vstripes', 'hstripes', 'halves', 'sash', 'vneck', 'pinstripes', 'quarters', 'chevron', 'band', 'sleeves', 'diagonal', 'checks'].indexOf(kit.pattern) },
    // las articulaciones apenas más oscuras (que no parezca un maniquí de madera)
    uJoint: { value: joints ? 0.93 : 1 },
    // la geometría puede venir comprimida: se trabaja en proporciones de la altura del modelo
    uMinY: { value: box.min.y },
    uH: { value: Math.max(1e-6, box.max.y - box.min.y) },
    uCx: { value: (box.min.x + box.max.x) / 2 },
  };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uni);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBind;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBind = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vBind;
uniform vec3 uShirt; uniform vec3 uTrim; uniform vec3 uShorts; uniform vec3 uSocks; uniform vec3 uSkin; uniform vec3 uBoots;
uniform int uPattern; uniform float uJoint; uniform float uMinY; uniform float uH; uniform float uCx;
float kRegion; // 0 piel, 1 camiseta, 2 short, 3 medias, 4 botines
float kY;
vec3 kitColor(vec3 p) {
  // proporciones del cuerpo (0 = pies, 1 = cabeza), en pose de referencia (brazos abiertos)
  float y = (p.y - uMinY) / uH; float x = (p.x - uCx) / uH; float ax = abs(x);
  kY = y;
  kRegion = 0.0;
  if (y > 0.875 || (y > 0.83 && ax < 0.042)) return uSkin; // cuello y cabeza (la camiseta cubre los hombros)
  if (ax > 0.19 && y > 0.66) return uSkin;         // antebrazos y manos
  if (y > 0.6) {                                   // camiseta (la pelvis del modelo queda en el short)
    kRegion = 1.0;
    vec3 c = uShirt;
    if (uPattern == 1 && fract(x * 16.0) > 0.5) c = uTrim;
    if (uPattern == 2 && fract(y * 18.0) > 0.5) c = uTrim;
    if (uPattern == 3 && x > 0.0) c = uTrim;
    if (uPattern == 4 && abs(x - (y - 0.69) * 0.9) < 0.028) c = uTrim;
    if (uPattern == 6 && fract(x * 42.0) > 0.78) c = uTrim;                       // rayas finas
    if (uPattern == 7 && ((x > 0.0) != (y > 0.70))) c = uTrim;                   // cuartos
    if (uPattern == 8 && abs(y - (0.735 - ax * 0.9)) < 0.022) c = uTrim;           // chevrón
    if (uPattern == 9 && y > 0.675 && y < 0.725) c = uTrim;                        // banda en el pecho
    if (uPattern == 10 && ax > 0.125 && y > 0.66) c = uTrim;                      // mangas de otro color
    if (uPattern == 11 && x + (y - 0.70) * 0.8 > 0.0) c = uTrim;                  // diagonal
    if (uPattern == 12 && mod(floor(x * 24.0) + floor(y * 24.0), 2.0) > 0.5) c = uTrim; // cuadros
    if (ax > 0.155 && y > 0.66) c = uTrim;          // borde de la manga
    if (y > 0.815 && ax < 0.058) c = uTrim;         // cuello
    // costura del ruedo y de los costados (más oscuras), pliegues suaves de la tela
    if (y < 0.61) c *= 0.86;
    if (abs(ax - 0.075) < 0.004 && y < 0.66) c *= 0.85;
    c *= 0.965 + 0.035 * sin(y * 140.0 + sin(x * 55.0) * 2.5);
    return c;
  }
  if (y > 0.365) {                                 // short
    kRegion = 2.0;
    vec3 c = uShorts;
    if (y > 0.588) c *= 0.86;                      // cintura
    if (y < 0.378) c *= 0.8;                       // ruedo
    if (ax > 0.052 && ax < 0.062 && y < 0.5) c = mix(c, uShirt, 0.85); // vivo al costado
    c *= 0.97 + 0.03 * sin(y * 120.0 + x * 30.0);
    return c;
  }
  if (y > 0.28) return uSkin;                      // rodillas
  if (y > 0.047) {                                 // medias, con franja arriba
    kRegion = 3.0;
    vec3 c = uSocks;
    if (y > 0.248 && y < 0.262) c = uTrim;
    return c;
  }
  kRegion = 4.0;                                   // botines, con suela clara
  if (y < 0.011) return vec3(0.85);
  return uBoots;
}`,
      )
      .replace(
        'vec4 diffuseColor = vec4( diffuse, opacity );',
        // un poco de sombra cerca del piso (el pasto tapa la luz de abajo)
        'vec4 diffuseColor = vec4( kitColor(vBind) * uJoint * mix(0.84, 1.0, smoothstep(0.0, 0.3, kY)), opacity );',
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
roughnessFactor = kRegion == 4.0 ? 0.32 : kRegion == 0.0 ? 0.52 : kRegion == 2.0 ? 0.6 : 0.74;`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
{
  // luz de contorno: separa la figura del pasto y le da volumen
  float fr = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);
  totalEmissiveRadiance += vec3(0.78, 0.85, 1.0) * fr * 0.32 * smoothstep(-0.3, 0.4, normal.y + 0.3) * diffuseColor.rgb * 1.6;
  // la piel deja pasar un poco de luz (más viva, menos plástico)
  if (kRegion == 0.0) totalEmissiveRadiance += diffuseColor.rgb * vec3(0.10, 0.04, 0.03);
}`,
      );
  };
  return m;
}

/**
 * Gestos capturados de personas reales (base de datos de captura de movimiento de la CMU,
 * traspasados al esqueleto del jugador): remates, pase y festejo. Cuadros parejos por hueso.
 */
interface Gesture {
  dur: number;
  fps: number;
  /** segundo del golpe a la pelota */
  hit: number;
  /** sólo la parte de arriba del cuerpo (las piernas siguen corriendo) */
  upper?: boolean;
  bones: Record<string, number[]>;
  hips?: number[];
}
let gestureData: Promise<void> | null = null;
let gestures: Record<string, Gesture> | null = null;
function loadGestures() {
  if (!gestureData)
    gestureData = fetch(`${import.meta.env.BASE_URL}models/gestures.json`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { clips?: Record<string, Gesture> } | null) => {
        gestures = d?.clips ?? null;
      })
      .catch(() => {
        gestures = null;
      });
  return gestureData;
}
const UPPER = new Set(['Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightShoulder', 'RightArm', 'RightForeArm', 'RightHand']);
const gq = new THREE.Quaternion();
const gq2 = new THREE.Quaternion();
/** Pone al jugador en la pose del gesto en ese segundo, mezclado (w) con lo que ya estaba haciendo. */
function applyGesture(rg: Rig, g: Gesture, time: number, w: number, neckW = 1) {
  if (w <= 0) return;
  const fp = Math.max(0, Math.min(g.dur, time)) * g.fps;
  for (const [name, v] of Object.entries(g.bones)) {
    if (g.upper && !UPPER.has(name)) continue;
    const b = rg.named[name];
    if (!b) continue;
    const n = v.length / 4;
    const i0 = Math.min(n - 1, Math.floor(fp));
    const i1 = Math.min(n - 1, i0 + 1);
    gq.fromArray(v, i0 * 4);
    gq2.fromArray(v, i1 * 4);
    gq.slerp(gq2, fp - i0);
    b.quaternion.slerp(gq, name === 'Neck' || name === 'Head' ? w * neckW : w);
  }
  const hips = rg.named.Hips;
  if (g.hips && !g.upper && hips) {
    const n = g.hips.length / 3;
    const i0 = Math.min(n - 1, Math.floor(fp));
    const i1 = Math.min(n - 1, i0 + 1);
    const y = mix(g.hips[i0 * 3 + 1], g.hips[i1 * 3 + 1], fp - i0);
    hips.position.y = mix(hips.position.y, y, w);
  }
}
/** avance del gesto (0-1) en el que la pelota sale del pie */
const HIT_P = 0.3 + 0.7 * KICK_AT;
/** el gesto de la patada ya llegó al golpe (si no, la pelota espera en su pie) */
const struck = (rg: Rig | undefined) => !rg?.kick || performance.now() >= rg.kick.hitAt;

/**
 * Patada a velocidad REAL (no atada a lo rápido que va la transmisión): se calcula en cuántos
 * milisegundos sale la pelota y la captura arranca justo para que el golpe del pie caiga ahí;
 * después el jugador termina su movimiento aunque la jugada ya haya seguido.
 * Devuelve true si está pateando (y ya se puso la pose).
 */
function kickGesture(rg: Rig, touch: Touch | null, fps: number): boolean {
  const gs = gestures;
  const now = performance.now();
  if (gs && touch && (touch.kind === 'pass' || touch.kind === 'shot')) {
    const key = `${touch.kind}:${touch.to[0].toFixed(3)},${touch.to[1].toFixed(3)}`;
    // el gesto según el toque: pase corto, pelotazo/centro o uno de los remates (cada remate elige
    // uno distinto, fijo durante el gesto); los zurdos, los mismos en espejo
    let clip: Gesture | undefined;
    if (touch.kind === 'shot') {
      const opts = (rg.left ? [gs.shotL, gs.shot3L] : [gs.shot, gs.shot2, gs.shot3, gs.shot4]).filter((x): x is Gesture => !!x);
      clip = opts.length ? opts[hash(key) % opts.length] : gs.shot;
    } else if (touch.long) clip = (rg.left ? gs.longL : gs.long) ?? gs.long ?? gs.pass;
    else clip = (rg.left ? gs.passL : gs.pass) ?? gs.pass;
    if (clip) {
      // cuadros que faltan para la salida: el gesto empieza al final del cuadro anterior (p 0 → 0,3)
      // y sigue en el de la patada (p 0,3 → 1), donde la pelota sale en HIT_P
      const p = clamp01(touch.p);
      const frames = p < 0.3 ? (0.3 - p) / 0.75 + (HIT_P - 0.3) / 0.7 : Math.max(0, HIT_P - p) / 0.7;
      // (la transmisión dice cuánto falta; si no, se estima con el ritmo medido)
      const hitAt = now + (touch.hitIn ?? frames / Math.max(0.3, fps)) * 1000;
      if (!rg.kick || rg.kick.key !== key) rg.kick = { key, clip, hitAt, seen: now };
      // mientras no arrancó el gesto, se corrige (por si la transmisión frena o acelera);
      // ya arrancado no se corrige hacia atrás (se vería ir y volver)
      else if (p < HIT_P && now < rg.kick.hitAt - rg.kick.clip.hit * 1000) rg.kick.hitAt = hitAt;
      // la pelota todavía no salió: el pie no le pega al aire, espera en el contacto
      if (p < HIT_P && now > rg.kick.hitAt) rg.kick.hitAt = now;
    }
  }
  const k = rg.kick;
  if (!k) return false;
  const g = k.clip.hit + (now - k.hitAt) / 1000;
  if (g >= k.clip.dur) {
    rg.kick = undefined;
    return false;
  }
  if (g <= 0) return !!touch && (touch.kind === 'pass' || touch.kind === 'shot');
  const w = Math.min(clamp01((now - k.seen) / 110), clamp01(g / 0.15), clamp01((k.clip.dur - g) / 0.25));
  applyGesture(rg, k.clip, g, w);
  return true;
}

let playerModel: Promise<GLTF | null> | null = null;
/** Modelo de jugador con esqueleto y animaciones (se descarga sólo al usar la vista 3D). */
function loadPlayerModel() {
  if (!playerModel) playerModel = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(`${import.meta.env.BASE_URL}models/player.glb`).catch(() => null);
  return playerModel;
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
/** Acerca `cur` a `to` con un resorte amortiguado (como SmoothDamp): sin tirones ni rebotes. */
function smoothDamp(cur: THREE.Vector3, vel: THREE.Vector3, to: THREE.Vector3, time: number, dt: number) {
  if (dt <= 0) return;
  const w = 2 / time;
  const x = w * dt;
  const e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  for (const k of ['x', 'y', 'z'] as const) {
    const ch = cur[k] - to[k];
    const tmp = (vel[k] + w * ch) * dt;
    vel[k] = (vel[k] - w * tmp) * e;
    cur[k] = to[k] + (ch + tmp) * e;
  }
}
/** suavizado (arranca y termina despacio) */
const ease = (v: number) => {
  const x = clamp01(v);
  return x * x * (3 - 2 * x);
};
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

/**
 * Animación de un toque, con todo el cuerpo:
 *  - pase o remate: pierna de apoyo flexionada, la otra atrás, cadera y hombros que giran,
 *    el brazo contrario abierto para equilibrar, el cuerpo hacia atrás al pegarle y la pierna
 *    que acompaña el golpe;
 *  - cabezazo: salto, brazos arriba, el cuerpo se arquea y golpea con la frente;
 *  - atajada: el arquero se estira en el aire hacia el lado de la pelota.
 */
function animateTouch(f: Figure, t: Touch, side: 1 | -1, reach = KEEPER_REACH) {
  const p = clamp01(t.p);
  if (t.kind === 'pass' || t.kind === 'shot') {
    const k = t.kind === 'shot' ? 1 : 0.72;
    const wind = ease(p / 0.42);
    const strike = ease((p - 0.42) / 0.2);
    const follow = ease((p - 0.62) / 0.38);
    // pierna que le pega (atrás → impacto → acompaña arriba → vuelve)
    let leg = mix(0, 1.05 * k, wind);
    leg = mix(leg, -1.55 * k, strike);
    leg = mix(leg, -0.25, follow);
    f.legR.rotation.x = leg;
    f.kneeR.rotation.x = mix(mix(0.2, 1.65 * k, wind), 0.08, strike) + follow * 0.15;
    // pierna de apoyo, flexionada (el cuerpo baja un poco)
    f.legL.rotation.x = -0.28 * k;
    f.kneeL.rotation.x = 0.5 * k * (1 - follow * 0.6);
    f.body.position.y = -0.07 * k * (1 - follow) + Math.sin(follow * Math.PI) * 0.06 * k;
    // tronco: se abre al armar el remate, gira al pegarle y se tira atrás en los remates fuertes
    f.torso.rotation.y = mix(0.5 * k, -0.4 * k, strike);
    f.torso.rotation.x = mix(0.05, -0.32 * k, strike) * (1 - follow * 0.5);
    f.body.rotation.z = 0.14 * k * (wind - follow * 0.7);
    // brazos: el contrario bien abierto y arriba, el otro atrás
    f.armL.rotation.z = 0.1 + 1.25 * k * wind;
    f.armL.rotation.x = -0.45 * wind;
    f.armR.rotation.z = -0.1 - 0.55 * k * wind;
    f.armR.rotation.x = mix(0.8 * k * wind, -0.5 * k, strike);
  } else if (t.kind === 'header') {
    // salto: sube, se arquea hacia atrás y la mete con la frente
    const up = Math.sin(clamp01(p * 1.12) * Math.PI);
    f.body.position.y = Math.max(0, up) * 0.85;
    const arch = ease(p / 0.42);
    const hit = ease((p - 0.42) / 0.2);
    f.torso.rotation.x = mix(mix(0, -0.65, arch), 0.75, hit) * (1 - ease((p - 0.75) / 0.25) * 0.7);
    f.legL.rotation.x = -0.7 * up;
    f.kneeL.rotation.x = 1.5 * up;
    f.legR.rotation.x = 0.45 * up;
    f.kneeR.rotation.x = 1.1 * up;
    f.armL.rotation.z = 0.1 + 1.1 * up;
    f.armR.rotation.z = -0.1 - 1.1 * up;
    f.armL.rotation.x = -0.9 * up;
    f.armR.rotation.x = -0.9 * up;
  } else if (t.kind === 'control' || t.kind === 'chest' || t.kind === 'intercept') {
    // recepción: se perfila, amortigua la pelota al llegar y la deja lista para jugar
    const bell = Math.sin(clamp01((p - 0.45) / 0.55) * Math.PI);
    if (t.kind === 'control') {
      f.legR.rotation.x = -0.6 * bell;
      f.kneeR.rotation.x = 0.25 + 0.55 * bell;
      f.kneeL.rotation.x = 0.3 * bell;
      f.torso.rotation.x = -0.1 * bell;
      f.armL.rotation.z = 0.1 + 0.5 * bell;
      f.armR.rotation.z = -0.1 - 0.5 * bell;
    } else if (t.kind === 'chest') {
      // de pecho: se tira hacia atrás y abre los brazos
      f.torso.rotation.x = -0.5 * bell;
      f.kneeL.rotation.x = 0.35 * bell;
      f.kneeR.rotation.x = 0.35 * bell;
      f.body.position.y = -0.05 * bell;
      f.armL.rotation.z = 0.1 + 1.0 * bell;
      f.armR.rotation.z = -0.1 - 1.0 * bell;
    } else {
      // corte: estira la pierna para robarla
      f.legR.rotation.x = -1.05 * bell;
      f.kneeR.rotation.x = 0.15;
      f.kneeL.rotation.x = 0.9 * bell;
      f.body.position.y = -0.18 * bell;
      f.torso.rotation.x = 0.35 * bell;
      f.body.rotation.z = 0.2 * bell;
      f.armL.rotation.z = 0.1 + 0.8 * bell;
    }
  } else if (t.kind === 'celebrate') {
    // festejo: brazos abiertos como un avión, pecho inflado y saltitos
    f.armL.rotation.z = 1.45;
    f.armR.rotation.z = -1.45;
    f.armL.rotation.x = -0.2;
    f.armR.rotation.x = -0.2;
    f.torso.rotation.x = -0.15;
    f.body.position.y += Math.abs(Math.sin(p * Math.PI * 4)) * 0.12;
  } else if (t.kind === 'save') {
    // estirada en el aire hacia el lado de la pelota, con los brazos extendidos
    // (la pelota sale a 0,32 del cuadro y llega al final: la estirada termina justo ahí)
    const dive = ease((p - 0.3) / 0.62);
    f.body.rotation.z = -side * dive * 1.4;
    f.body.position.x = side * dive * reach;
    f.body.position.y = Math.sin(dive * Math.PI * 0.55) * 0.75;
    f.armL.rotation.x = -2.9 * dive;
    f.armR.rotation.x = -2.9 * dive;
    f.armL.rotation.z = 0.1 + side * 0.25 * dive;
    f.armR.rotation.z = -0.1 + side * 0.25 * dive;
    f.legL.rotation.x = 0.35 * dive;
    f.legR.rotation.x = -0.25 * dive;
    f.kneeL.rotation.x = 0.4 * dive;
  }
}

/**
 * Jugador con esqueleto: mezcla las animaciones reales (parado, caminar, correr) según la velocidad
 * con la que se lo ve moverse, y encima suma los gestos con la pelota (pase, remate, cabezazo...).
 */
function animateRig(f: Figure, rg: Rig, touch: Touch | null, side: 1 | -1, dt: number, fps = 4, reach = KEEPER_REACH) {
  const p = f.root.position;
  if (rg.lx !== undefined && rg.lz !== undefined && dt > 0) {
    const v = Math.hypot(p.x - rg.lx, p.z - rg.lz) / dt;
    const v0 = rg.v;
    rg.v += (Math.min(v, 14) - rg.v) * Math.min(1, dt * 6);
    // aceleración (m/s²), suavizada: para inclinar el cuerpo al arrancar y al frenar
    rg.acc = (rg.acc ?? 0) + ((rg.v - v0) / dt - (rg.acc ?? 0)) * Math.min(1, dt * 4);
  }
  rg.lx = p.x;
  rg.lz = p.z;
  const v = rg.v;
  const wRun = clamp01((v - 2.4) / 2.6);
  const wWalk = clamp01(v / 1.2) * (1 - wRun);
  rg.run.setEffectiveWeight(wRun);
  rg.walk.setEffectiveWeight(wWalk);
  rg.idle.setEffectiveWeight(1 - wRun - wWalk);
  // ¿se mueve hacia atrás respecto de donde mira? (defensor que retrocede): pasos al revés
  const mx = p.x - (rg.px ?? p.x);
  const mz = p.z - (rg.pz ?? p.z);
  rg.px = p.x;
  rg.pz = p.z;
  const ml = Math.hypot(mx, mz);
  if (ml > 1e-4) rg.back = (mx * Math.sin(f.root.rotation.y) + mz * Math.cos(f.root.rotation.y)) / ml < -0.3;
  const dir = rg.back ? -1 : 1;
  rg.run.timeScale = dir * Math.max(0.7, Math.min(2.2, v / 5.5));
  rg.walk.timeScale = dir * Math.max(0.6, Math.min(1.8, v / 1.4));
  rg.mixer.update(dt);
  f.phase = (rg.run.time / rg.run.getClip().duration) * Math.PI * 2;
  // gestos con la pelota, sumados a la animación
  for (const o of [f.legL, f.legR, f.kneeL, f.kneeR, f.armL, f.armR, f.torso]) o.rotation.set(0, 0, 0);
  f.body.position.set(0, 0, 0);
  f.body.rotation.set(0, 0, 0);
  if (touch?.kind !== 'celebrate') rg.cel = 0;
  if (kickGesture(rg, touch, fps)) return;
  if (!touch) return;
  // gestos capturados de personas reales (si se pudieron cargar)
  const gs = gestures;
  if (gs && (touch.kind === 'pass' || touch.kind === 'shot') && rg.kick) return;
  if (gs?.celebrate && touch.kind === 'celebrate') {
    // brazos al cielo, de ida y vuelta (las piernas siguen corriendo)
    rg.cel = (rg.cel ?? 0) + dt;
    const g = gs.celebrate;
    const cyc = rg.cel % (2 * g.dur);
    // (cuello y cabeza apenas: la captura los tira muy atrás y con el modelo nuevo parecía quebrado)
    applyGesture(rg, g, cyc > g.dur ? 2 * g.dur - cyc : cyc, clamp01(rg.cel / 0.3), 0.3);
    return;
  }
  animateTouch(f, touch, side, reach);
  const b = rg.bones;
  b.upL.rotateX(f.legL.rotation.x);
  b.upR.rotateX(f.legR.rotation.x);
  b.legL.rotateX(f.kneeL.rotation.x);
  b.legR.rotateX(f.kneeR.rotation.x);
  b.spine.rotateX(f.torso.rotation.x);
  b.spine.rotateY(f.torso.rotation.y);
  b.armL.rotateZ(f.armL.rotation.z - 0.1);
  b.armR.rotateZ(f.armR.rotation.z + 0.1);
  b.armL.rotateX(f.armL.rotation.x);
  b.armR.rotateX(f.armR.rotation.x);
}

export function createRenderer3D(container: HTMLElement, sim: MatchSim, humanClubId: string, onLost?: () => void) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: false });
  // si el celular le quita la placa de video a la página (otra app, poca memoria), se vuelve a armar
  renderer.domElement.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    onLost?.();
  });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  // tono "de cine": colores más ricos y luces que no se queman
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  // texturas nítidas aunque la cámara mire la cancha en ángulo
  const maxAniso = Math.min(16, renderer.capabilities.getMaxAnisotropy());
  container.appendChild(renderer.domElement);
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  renderer.domElement.style.display = 'block';

  const scene = new THREE.Scene();
  // (sólo en desarrollo: para las pruebas con cámara de cerca)
  if (import.meta.env.DEV) Object.assign(window, { __scene: scene, __THREE: THREE });
  scene.background = skyTexture();
  scene.fog = new THREE.Fog('#101a33', 150, 300);
  // reflejos del entorno: camisetas, pelota y carteles con brillo y volumen
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envMap = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envMap;
  scene.environmentIntensity = 0.45;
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
  // luz de relleno del otro lado (los jugadores no quedan con un costado negro)
  const fill = new THREE.DirectionalLight('#c7d2fe', 0.45);
  fill.position.set(40, 40, 50);
  scene.add(fill);

  // cancha
  const pitchMap = pitchTexture();
  pitchMap.anisotropy = maxAniso;
  const grass = new THREE.Mesh(new THREE.PlaneGeometry(PW + 8, PH + 8), new THREE.MeshLambertMaterial({ map: pitchMap }));
  grass.rotation.x = -Math.PI / 2;
  grass.receiveShadow = true;
  scene.add(grass);
  const apron = new THREE.Mesh(new THREE.PlaneGeometry(PW + 40, PH + 40), new THREE.MeshLambertMaterial({ color: '#226b34' }));
  apron.rotation.x = -Math.PI / 2;
  apron.position.y = -0.02;
  scene.add(apron);

  // arcos: palos, travesaño, soportes de atrás y una red de verdad (que se infla con el gol)
  const white = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.35, metalness: 0.1 });
  const grey = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.5 });
  const GD = 2.2; // profundidad del arco
  const nets: { back: THREE.Mesh; base: Float32Array; side: number; bulge: number; at: [number, number] }[] = [];
  for (const side of [-1, 1]) {
    const gx = side * (PW / 2);
    const tube = (len: number, r = 0.06, mat: THREE.Material = white) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 12), mat);
      m.castShadow = true;
      scene.add(m);
      return m;
    };
    for (const z of [-3.66, 3.66]) {
      tube(2.44).position.set(gx, 1.22, z);
      // soportes: del travesaño hacia atrás y abajo
      const back = tube(Math.hypot(GD, 2.44 - 0.9), 0.03, grey);
      back.position.set(gx + side * GD / 2, (2.44 + 0.9) / 2, z);
      back.rotation.z = side * Math.atan2(GD, 2.44 - 0.9);
      tube(0.9, 0.03, grey).position.set(gx + side * GD, 0.45, z);
      const floor = tube(GD, 0.03, grey);
      floor.rotation.z = Math.PI / 2;
      floor.position.set(gx + side * GD / 2, 0.03, z);
    }
    const bar = tube(7.44);
    bar.rotation.x = Math.PI / 2;
    bar.position.set(gx, 2.44, 0);
    const mat = (rx: number, ry: number) => {
      const t = netTexture();
      t.repeat.set(rx, ry);
      return new THREE.MeshBasicMaterial({ map: t, transparent: true, side: THREE.DoubleSide, depthWrite: false, opacity: 0.85 });
    };
    // fondo de la red (se deforma)
    const backGeo = new THREE.PlaneGeometry(7.32, 0.9, 24, 6);
    const back = new THREE.Mesh(backGeo, mat(30, 4));
    back.rotation.y = Math.PI / 2;
    back.position.set(gx + side * GD, 0.45, 0);
    scene.add(back);
    // techo inclinado y laterales
    const roofLen = Math.hypot(GD, 2.44 - 0.9);
    const roof = new THREE.Mesh(new THREE.PlaneGeometry(roofLen, 7.32), mat(9, 30));
    roof.rotation.x = -Math.PI / 2;
    roof.rotation.y = side * Math.atan2(2.44 - 0.9, GD);
    roof.position.set(gx + side * GD / 2, (2.44 + 0.9) / 2, 0);
    scene.add(roof);
    for (const z of [-3.66, 3.66]) {
      const shape = new THREE.Shape();
      shape.moveTo(0, 0);
      shape.lineTo(side * GD, 0);
      shape.lineTo(side * GD, 0.9);
      shape.lineTo(0, 2.44);
      shape.closePath();
      const g = new THREE.ShapeGeometry(shape);
      const uv = g.attributes.uv as THREE.BufferAttribute;
      const pos = g.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, Math.abs(pos.getX(i)) * 4, pos.getY(i) * 4);
      const sideNet = new THREE.Mesh(g, mat(1, 1));
      sideNet.position.set(gx, 0, z);
      scene.add(sideNet);
    }
    nets.push({ back, base: Float32Array.from(backGeo.attributes.position.array as ArrayLike<number>), side, bulge: 0, at: [0, 0.45] });
  }
  /** Inflar la red donde pega la pelota (y que vuelva de a poco). */
  const updateNets = (bx: number, by: number, bz: number, dt: number) => {
    for (const n of nets) {
      const inside = Math.sign(bx) === n.side && Math.abs(bx) > PW / 2 + 0.3 && Math.abs(bz) < 3.66 && by < 2.44;
      if (inside) {
        n.bulge = Math.min(1, n.bulge + dt * 6);
        n.at = [bz, Math.min(0.9, by)];
      } else n.bulge = Math.max(0, n.bulge - dt * 1.5);
      const pos = n.back.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        const px = n.base[i * 3];
        const py = n.base[i * 3 + 1];
        // en coordenadas del plano: x = a lo ancho del arco (z del mundo, invertido), y = alto
        const d = Math.hypot(-px - n.at[0], py + 0.45 - n.at[1]);
        const k = Math.max(0, 1 - d / 2.6);
        pos.setZ(i, n.side * n.bulge * 0.9 * k * k);
      }
      pos.needsUpdate = true;
    }
  };

  // banderines del córner (flamean)
  const flags: THREE.Mesh[] = [];
  for (const x of [-PW / 2, PW / 2]) {
    for (const z of [-PH / 2, PH / 2]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.6, 6), new THREE.MeshStandardMaterial({ color: '#f8fafc' }));
      pole.position.set(x, 0.8, z);
      pole.castShadow = true;
      scene.add(pole);
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.36, 8, 1), new THREE.MeshStandardMaterial({ color: '#facc15', side: THREE.DoubleSide }));
      flag.position.set(x + (x > 0 ? -0.25 : 0.25), 1.42, z);
      scene.add(flag);
      flags.push(flag);
    }
  }
  const flagBase = Float32Array.from(flags[0].geometry.attributes.position.array as ArrayLike<number>);

  // carteles y tribunas
  const [home, away] = sim.teams;
  const kits = matchKits(home.input.kits ?? defaultKits(home.input.colors), away.input.kits ?? defaultKits(away.input.colors));
  // carteles LED que se desplazan, con los nombres de los dos clubes
  const ledTex = canvasTex(1024, 48, (c) => {
    c.fillStyle = '#070b1a';
    c.fillRect(0, 0, 1024, 48);
    c.font = 'bold 30px Inter, Arial, sans-serif';
    c.textBaseline = 'middle';
    const items: [string, string][] = [
      ['FOOTBALL CROSS MANAGER', '#22d3ee'],
      [home.input.name.toUpperCase(), kits.home.primary],
      ['★', '#facc15'],
      [away.input.name.toUpperCase(), kits.away.primary === '#ffffff' ? '#e5e7eb' : kits.away.primary],
      ['FCM', '#a78bfa'],
    ];
    let x = 16;
    for (const [txt, col] of items) {
      c.fillStyle = col;
      c.fillText(txt, x, 25);
      x += c.measureText(txt).width + 40;
    }
  });
  ledTex.wrapS = THREE.RepeatWrapping;
  ledTex.repeat.set(3, 1);
  const boardMat = new THREE.MeshBasicMaterial({ map: ledTex, toneMapped: false });
  const roofMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.8, side: THREE.DoubleSide });
  const crowdGroups: THREE.Group[] = [];
  const homeC: [string, string] = [kits.home.primary, kits.home.secondary];
  const awayC: [string, string] = [kits.away.primary, kits.away.secondary];
  const concrete = new THREE.MeshLambertMaterial({ color: '#1e293b' });
  const stand = (w: number, x: number, z: number, rotY: number, hasRoof = true, awaySide = false) => {
    const g = new THREE.Group();
    const people = new THREE.Group();
    // hinchada a escala real (16 m por repetición); cada escalón corrido para que no se repita igual
    const front = crowdFrontTexture(homeC, awayC, awaySide);
    const top = crowdTopTexture(homeC, awayC, awaySide);
    for (const tx of [front, top]) {
      tx.wrapS = THREE.RepeatWrapping;
      tx.repeat.set(w / 16, 1);
      tx.anisotropy = maxAniso;
    }
    for (let i = 0; i < 6; i++) {
      const f = front.clone();
      f.offset.x = i * 0.37;
      const tp = top.clone();
      tp.offset.x = i * 0.61;
      // caras de la caja: costados, arriba (gente desde arriba), abajo, atrás, frente (gente mirando la cancha)
      const mats = [concrete, concrete, new THREE.MeshLambertMaterial({ map: tp }), concrete, concrete, new THREE.MeshLambertMaterial({ map: f })];
      const step = new THREE.Mesh(new THREE.BoxGeometry(w, 2.4, 4), mats);
      step.position.set(0, 1.2 + i * 2.4, i * 4);
      people.add(step);
    }
    g.add(people);
    crowdGroups.push(people);
    // techo de la tribuna
    if (hasRoof) {
      const roof = new THREE.Mesh(new THREE.PlaneGeometry(w, 16), roofMat);
      roof.rotation.x = Math.PI / 2 - 0.12;
      roof.position.set(0, 17.5, 12);
      g.add(roof);
    }
    const board = new THREE.Mesh(new THREE.BoxGeometry(w, 0.9, 0.2), boardMat);
    board.position.set(0, 0.45, -3.5);
    g.add(board);
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    scene.add(g);
  };
  // torres de iluminación en las esquinas, con su brillo
  const glow = new THREE.SpriteMaterial({ map: glowTexture('rgba(255,250,225,1)'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) {
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.6, 34, 8), new THREE.MeshStandardMaterial({ color: '#334155' }));
      tower.position.set(x * (PW / 2 + 16), 17, z * (PH / 2 + 18));
      scene.add(tower);
      const panel = new THREE.Mesh(new THREE.BoxGeometry(5, 3, 0.6), new THREE.MeshBasicMaterial({ color: '#fffbe6', toneMapped: false }));
      panel.position.set(x * (PW / 2 + 16), 35, z * (PH / 2 + 18));
      panel.lookAt(0, 0, 0);
      scene.add(panel);
      const sp = new THREE.Sprite(glow);
      sp.scale.set(16, 16, 1);
      sp.position.copy(panel.position);
      scene.add(sp);
    }
  }
  stand(PW + 20, 0, PH / 2 + 8, 0);
  // la tribuna de la cámara de TV no tiene techo (taparía la imagen)
  stand(PW + 20, 0, -PH / 2 - 8, Math.PI, false);
  // (las gradas crecen hacia afuera de la cancha)
  stand(PH + 12, PW / 2 + 9, 0, Math.PI / 2);
  // (una cabecera es de la hinchada visitante)
  stand(PH + 12, -PW / 2 - 9, 0, -Math.PI / 2, true, true);

  // pelota y su sombra
  const BALL_R = 0.26;
  const ball = new THREE.Mesh(new THREE.SphereGeometry(BALL_R, 32, 20), new THREE.MeshStandardMaterial({ map: ballTexture(), roughness: 0.35, metalness: 0 }));
  ball.castShadow = true;
  scene.add(ball);
  const ballShadow = new THREE.Mesh(new THREE.CircleGeometry(0.32, 20), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.35, depthWrite: false }));
  ballShadow.rotation.x = -Math.PI / 2;
  scene.add(ballShadow);
  // estela de la pelota (remates y pelotazos)
  const TRAIL = 18;
  const trailPos = new Float32Array(TRAIL * 3);
  const trailCol = new Float32Array(TRAIL * 3);
  const trailGeo = new THREE.BufferGeometry();
  trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3));
  trailGeo.setAttribute('color', new THREE.BufferAttribute(trailCol, 3));
  const trail = new THREE.Line(trailGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  trail.frustumCulled = false;
  scene.add(trail);
  const trailPts: { p: THREE.Vector3; t: number }[] = [];
  const lastBall = new THREE.Vector3(0, BALL_R, 0);
  const rollAxis = new THREE.Vector3();

  // jugadores
  const humanSide = home.input.clubId === humanClubId ? 0 : away.input.clubId === humanClubId ? 1 : -1;
  const figures = new Map<SimPlayer, Figure>();
  // ---- cuerpos redondeados (cápsulas y cilindros), con rodillas y codos
  const capsule = (r: number, len: number, mat: THREE.Material) => {
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 4, 12), mat);
    m.castShadow = true;
    return m;
  };
  const HAIR = ['#1f1b16', '#3b2a1a', '#6b4423', '#b8860b', '#111111', '#7a5230'];
  /** Arma el cuerpo de un jugador (o del árbitro) con su ropa. */
  let gltf: GLTF | null = null;
  const makeBody = (kit: Kit, num: number, id: string, height: number): Figure => (gltf ? makeRig(gltf, kit, num, id, height) : makeSimple(kit, num, id, height));
  /** Jugador con esqueleto: animaciones reales de parado, caminar y correr, más los gestos con la pelota. */
  const makeRig = (g: GLTF, kit: Kit, num: number, id: string, height: number): Figure => {
    const model = cloneSkinned(g.scene);
    model.scale.setScalar(1.3 * (height / 180));
    const skin = SKIN[hash(id) % SKIN.length];
    // modelo con cara, ojos y pelo de verdad (Quaternius) o el maniquí anterior
    let real = false;
    model.traverse((o) => {
      if (o.name.includes('Human_Body')) real = true;
    });
    const hairColor = HAIR[hash(id + 'h') % HAIR.length];
    const hairStyle = hash(id + 'hs') % 4;
    model.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      if (!m.isSkinnedMesh) return;
      m.castShadow = true;
      m.frustumCulled = false;
      if (real && !m.name.includes('Body')) {
        const src = m.material as THREE.MeshStandardMaterial;
        m.castShadow = false;
        if (m.name.includes('Eyes')) return; // los ojos quedan con su textura
        if (m.name.includes('Hair')) {
          // (algunos rapados)
          if (hairStyle === 3) m.visible = false;
          m.material = new THREE.MeshStandardMaterial({ color: hairColor, normalMap: src.normalMap, roughness: 0.75, alphaMap: null });
          m.castShadow = true;
          return;
        }
        // cejas y pestañas
        m.material = new THREE.MeshStandardMaterial({ color: new THREE.Color(hairColor).multiplyScalar(0.7), roughness: 0.9, map: src.map, transparent: !!src.map, alphaTest: 0.3, depthWrite: !src.map });
        return;
      }
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
      const normal = real ? (m.material as THREE.MeshStandardMaterial).normalMap : null;
      m.material = kitMaterial(kit, skin, m.name.includes('Joints'), m.geometry.boundingBox!, normal);
    });
    const body = new THREE.Group();
    body.add(model);
    const root = new THREE.Group();
    root.add(body);
    const mixer = new THREE.AnimationMixer(model);
    const clip = (n: string) => g.animations.find((a) => a.name === n)!;
    const act = (n: string, w: number) => {
      const a = mixer.clipAction(clip(n));
      a.play();
      a.setEffectiveWeight(w);
      a.time = (hash(id + n) % 100) / 100 * clip(n).duration;
      return a;
    };
    const bone = (n: string) => model.getObjectByName(`mixamorig${n}`) ?? new THREE.Object3D();
    const proxy = () => new THREE.Object3D();
    // detalles: pelo (de colores distintos) y el número en la espalda
    model.updateMatrixWorld(true);
    const meters = 1.3 * (height / 180);
    const attach = (b: THREE.Object3D, o: THREE.Object3D, off: [number, number, number]) => {
      const ws = new THREE.Vector3();
      b.getWorldScale(ws);
      const k = 1 / (ws.x || 1);
      o.scale.multiplyScalar(k);
      o.position.set(off[0] * k, off[1] * k, off[2] * k);
      b.add(o);
    };
    const head = bone('Head');
    if (!real) {
    // la cara (de cerca deja de ser un maniquí)
    const face = new THREE.Mesh(
      new THREE.PlaneGeometry(0.15 * meters, 0.15 * meters),
      new THREE.MeshStandardMaterial({ map: faceTexture(hash(id + 'f') % 20), transparent: true, alphaTest: 0.35, roughness: 0.8, depthWrite: false }),
    );
    // (en este modelo el hueso de la cabeza está girado 180°: su "adelante" apunta a la nuca, así
    // que la cara va del lado -Z y dada vuelta; la superficie está a ~0,137 y ~0,1 sobre el cuello)
    face.rotation.y = Math.PI;
    attach(head, face, [0, 0.095 * meters, -0.141 * meters]);
    if (hairStyle !== 3) {
      const hair = new THREE.Mesh(
        new THREE.SphereGeometry(0.1 * meters, 16, 10, 0, Math.PI * 2, 0, Math.PI * (hairStyle === 2 ? 0.62 : 0.5)),
        new THREE.MeshStandardMaterial({ color: HAIR[hash(id + 'h') % HAIR.length], roughness: 0.9 }),
      );
      hair.scale.set(1, hairStyle === 1 ? 1.25 : 1.05, 1.08);
      hair.castShadow = true;
      attach(head, hair, [0, 0.085 * meters, -0.012 * meters]);
    }
    }
    if (num > 0) {
      const back = new THREE.Mesh(
        new THREE.PlaneGeometry(0.2 * meters, 0.2 * meters),
        new THREE.MeshBasicMaterial({ map: numberTexture(num, kit), transparent: true, depthWrite: false }),
      );
      back.rotation.y = Math.PI;
      // (en el modelo nuevo la espalda está a ~0,145 del centro: el número va apenas afuera)
      attach(bone('Spine2'), back, real ? [0, 0.05 * meters, -0.162 * meters] : [0, 0.02 * meters, -0.125 * meters]);
    }
    return {
      root, body, legL: proxy(), legR: proxy(), kneeL: proxy(), kneeR: proxy(), armL: proxy(), armR: proxy(), torso: proxy(),
      phase: hash(id) % 7, heading: 0,
      rig: {
        mixer, idle: act('idle', 1), walk: act('walk', 0), run: act('run', 0), v: 0,
        named: (() => {
          const m: Record<string, THREE.Object3D> = {};
          model.traverse((o) => {
            if (o.name.startsWith('mixamorig')) m[o.name.slice(9)] = o;
          });
          return m;
        })(),
        alt: hash(id + 'k') % 2 === 0,
        left: hash(id + 'f') % 4 === 0,
        bones: { upL: bone('LeftUpLeg'), upR: bone('RightUpLeg'), legL: bone('LeftLeg'), legR: bone('RightLeg'), spine: bone('Spine1'), armL: bone('LeftArm'), armR: bone('RightArm'), neck: bone('Neck') },
      },
    };
  };
  const makeSimple = (kit: Kit, num: number, id: string, height: number): Figure => {
    const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ roughness: 0.75, metalness: 0, ...o });
    const shirt = std({ map: shirtTexture(kit, num) });
    const sleeve = std({ color: kit.pattern === 'sleeves' ? kit.secondary : kit.primary });
    const shorts = std({ color: kit.secondary });
    const socks = std({ color: kit.primary });
    const skin = std({ color: SKIN[hash(id) % SKIN.length], roughness: 0.6 });
    const hairMat = std({ color: HAIR[hash(id + 'h') % HAIR.length], roughness: 0.9 });
    const boots = std({ color: hash(id) % 3 === 0 ? '#f8fafc' : '#111827', roughness: 0.4 });
    const root = new THREE.Group();
    const s = 0.92 + Math.max(-0.06, Math.min(0.1, (height - 180) / 120));

    // piernas: muslo (piel) + rodilla + canilla con media + botín
    const leg = (x: number) => {
      const hip = new THREE.Group();
      hip.position.set(x, 0.93, 0);
      const thigh = capsule(0.085, 0.3, skin);
      thigh.position.y = -0.2;
      hip.add(thigh);
      const knee = new THREE.Group();
      knee.position.y = -0.42;
      const shin = capsule(0.07, 0.3, socks);
      shin.position.y = -0.2;
      knee.add(shin);
      const boot = capsule(0.065, 0.12, boots);
      boot.rotation.x = Math.PI / 2;
      boot.position.set(0, -0.43, 0.06);
      knee.add(boot);
      hip.add(knee);
      return { hip, knee };
    };
    const L = leg(-0.11);
    const R = leg(0.11);
    // short
    const hips = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.26, 16), shorts);
    hips.position.y = 0.97;
    hips.castShadow = true;
    // torso: más ancho en los hombros
    const torso = new THREE.Group();
    torso.position.y = 1.1;
    const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.19, 0.56, 18, 1), shirt);
    chest.position.y = 0.3;
    chest.castShadow = true;
    torso.add(chest);
    const shoulders = new THREE.Mesh(new THREE.SphereGeometry(0.24, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), sleeve);
    shoulders.scale.set(1, 0.45, 0.8);
    shoulders.position.y = 0.57;
    torso.add(shoulders);
    // brazos: manga + antebrazo, con el codo un poco flexionado
    const arm = (x: number) => {
      const sh = new THREE.Group();
      sh.position.set(x, 0.52, 0);
      const upper = capsule(0.062, 0.18, sleeve);
      upper.position.y = -0.14;
      sh.add(upper);
      const elbow = new THREE.Group();
      elbow.position.y = -0.3;
      elbow.rotation.x = -0.45;
      const fore = capsule(0.05, 0.2, skin);
      fore.position.y = -0.14;
      elbow.add(fore);
      sh.add(elbow);
      sh.rotation.z = x < 0 ? 0.1 : -0.1;
      torso.add(sh);
      return sh;
    };
    const armL = arm(-0.29);
    const armR = arm(0.29);
    // cuello, cabeza y pelo
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.1, 10), skin);
    neck.position.y = 0.65;
    torso.add(neck);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 20, 16), skin);
    head.scale.set(0.95, 1.1, 1);
    head.position.y = 0.82;
    head.castShadow = true;
    torso.add(head);
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.136, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), hairMat);
    hair.scale.set(0.97, 1.12, 1.03);
    hair.position.set(0, 0.83, -0.01);
    hair.rotation.x = -0.25;
    torso.add(hair);

    const body = new THREE.Group();
    body.add(L.hip, R.hip, hips, torso);
    body.scale.setScalar(s * 1.3); // un poco más grandes para verlos desde la cámara de TV
    root.add(body);
    return { root, body, legL: L.hip, legR: R.hip, kneeL: L.knee, kneeR: R.knee, armL, armR, torso, phase: hash(id) % 7, heading: 0 };
  };
  const figureOf = (sp: SimPlayer): Figure => {
    let f = figures.get(sp);
    if (f) return f;
    const team = sim.teams[sp.side];
    const isGK = FORMATIONS[team.tactics.formation][sp.slot]?.pos === 'GK';
    const kit = sp.side === 0 ? (isGK ? kits.homeGk : kits.home) : isGK ? kits.awayGk : kits.away;
    f = makeBody(kit, sp.p.shirt, sp.p.id, sp.p.height ?? 180);
    f.heading = sp.side === 0 ? 0 : Math.PI;
    if (sp.side === humanSide) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.75, 0.95, 28), new THREE.MeshBasicMaterial({ color: MINE, transparent: true, opacity: 0.85 }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.03;
      f.root.add(ring);
      f.ring = ring;
      const label = labelSprite(`${sp.p.shirt} ${sp.p.lastName}`, MINE);
      label.position.y = 3.2;
      f.root.add(label);
      f.label = label;
    }
    scene.add(f.root);
    figures.set(sp, f);
    return f;
  };
  let holderLabel: THREE.Sprite | null = null;
  let holderFor: SimPlayer | null = null;

  // árbitro: sigue la jugada a unos metros, en diagonal (no interviene en la simulación)
  const REF_KIT: Kit = { pattern: 'plain', primary: '#facc15', secondary: '#111827', number: '#111827' };
  let referee = makeBody(REF_KIT, 0, 'arbitro', 178);
  referee.root.position.set(0, 0, 10);
  scene.add(referee.root);

  // cuando termina de bajar el modelo con esqueleto, los jugadores se rearman con él
  let disposed = false;
  void loadGestures();
  loadPlayerModel().then((g) => {
    if (!g || disposed) return;
    gltf = g;
    for (const f of figures.values()) scene.remove(f.root);
    figures.clear();
    const at = referee.root.position.clone();
    scene.remove(referee.root);
    referee = makeBody(REF_KIT, 0, 'arbitro', 178);
    referee.root.position.copy(at);
    scene.add(referee.root);
    holderFor = null;
  });
  const moveReferee = (bx: number, bz: number, dt: number) => {
    const r = referee.root.position;
    const tx = THREE.MathUtils.clamp(bx * 0.8, -44, 44);
    const tz = THREE.MathUtils.clamp(bz * 0.5 + (bz > 0 ? -11 : 11), -30, 30);
    const dx = tx - r.x;
    const dz = tz - r.z;
    const dist = Math.hypot(dx, dz);
    const step = Math.min(dist, Math.max(6, dist * 1.8) * dt);
    if (dist > 0.01) {
      r.x += (dx / dist) * step;
      r.z += (dz / dist) * step;
    }
    const v = step / Math.max(dt, 1e-3);
    const want = v > 1 ? Math.atan2(dx, dz) : Math.atan2(bx - r.x, bz - r.z);
    let d = want - referee.heading;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    referee.heading += d * Math.min(1, dt * 5);
    referee.root.rotation.y = referee.heading;
    if (referee.rig) {
      animateRig(referee, referee.rig, null, 1, dt);
      return;
    }
    const run = Math.min(1, v / 7);
    referee.phase += dt * (3 + run * 9);
    const sw = Math.sin(referee.phase) * (0.12 + run * 0.7);
    referee.legL.rotation.x = sw;
    referee.legR.rotation.x = -sw;
    referee.kneeL.rotation.x = Math.max(0, -Math.sin(referee.phase)) * (0.2 + run);
    referee.kneeR.rotation.x = Math.max(0, Math.sin(referee.phase)) * (0.2 + run);
    referee.armL.rotation.x = -sw;
    referee.armR.rotation.x = sw;
    referee.torso.rotation.x = run * 0.2;
  };

  // tamaño
  const resize = () => {
    const w = container.clientWidth || 800;
    // en una notebook (pantalla ancha y baja) la cancha no ocupa toda la altura: el marcador y los
    // controles quedan a la vista sin bajar
    const wide = window.innerWidth > 1000;
    const h = Math.round(wide ? Math.max(260, Math.min(w * 0.6, window.innerHeight - 300)) : w * 0.6);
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
  const camPosVel = new THREE.Vector3();
  const camTgtVel = new THREE.Vector3();
  const camBall = new THREE.Vector3();
  const camBallVel = new THREE.Vector3();
  let camShot: 'main' | 'box' = 'main';
  let camBoxSide = 1;
  let camSince = 0;
  let camFov = 40;
  let last = performance.now();
  let lastCut = -1;

  // pelota: diferencia que se va achicando al cambiar quién la "tiene" (sin saltos)
  const ballOff = new THREE.Vector3();
  let ballMode = 'free';
  let ballCut = -1;
  // ritmo de la transmisión (cuadros por segundo reales), para animar las patadas a velocidad real
  let lastHead = -1;
  let playFps = 4;
  function render(view: PitchView) {
    const now = performance.now();
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (lastHead >= 0 && dt > 0) {
      const d = view.head - lastHead;
      // (un salto, como un corte de cámara o una repetición, no cuenta)
      if (d >= 0 && d < 3) playFps += (d / dt - playFps) * Math.min(1, dt * 4);
    }
    lastHead = view.head;
    const seen = new Set<SimPlayer>();
    // pelota en los pies del que la lleva (conducción) o del que está por pegarle
    let dribble: [number, number, number] | null = null;
    let held: [number, number, number] | null = null;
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
        const speed = Math.hypot(dx, dz) / PREV_FRAMES; // metros por tick (2 s)
        const touch = view.touch(sp);
        let want = fig.heading;
        // atajada: se para de modo que la pelota le quede justo a un costado (mirando a la cancha)
        // y se estira hasta ella (antes se tiraba de costado respecto de su carrera: lejos de la pelota)
        let reach = KEEPER_REACH;
        let saveSide: 1 | -1 | 0 = 0;
        if (touch?.kind === 'save') {
          const vx = wx(touch.to[0]) - fig.root.position.x;
          const vz = wz(touch.to[1]) - fig.root.position.z;
          reach = Math.min(KEEPER_REACH, Math.hypot(vx, vz));
          const toBall = Math.atan2(vx, vz);
          // de los dos lados posibles, el que lo deja mirando hacia la cancha
          const field = Math.atan2(-Math.sign(wx(at[0])) || 1, 0);
          const off = (a: number) => Math.abs(Math.atan2(Math.sin(a - field), Math.cos(a - field)));
          saveSide = off(toBall - Math.PI / 2) <= off(toBall + Math.PI / 2) ? 1 : -1;
          if (reach > 0.2) want = toBall - (saveSide * Math.PI) / 2;
        } else if (touch && touch.kind !== 'celebrate') want = Math.atan2(wx(touch.to[0]) - wx(at[0]), wz(touch.to[1]) - wz(at[1]));
        else if (
          // defensor cerca de la jugada que acompaña despacio: mira la pelota (retrocede de frente)
          view.holder && view.holder.side !== sp.side && (fig.rig?.v ?? 9) < 4 &&
          Math.hypot(wx(view.ball[0]) - fig.root.position.x, wz(view.ball[1]) - fig.root.position.z) < 18
        ) want = Math.atan2(wx(view.ball[0]) - fig.root.position.x, wz(view.ball[1]) - fig.root.position.z);
        else if (speed > 0.4) want = Math.atan2(dx, dz);
        else {
          const bxd = wx(view.ball[0]) - fig.root.position.x;
          const bzd = wz(view.ball[1]) - fig.root.position.z;
          if (Math.hypot(bxd, bzd) > 0.5) want = Math.atan2(bxd, bzd);
        }
        let d = want - fig.heading;
        while (d > Math.PI) d -= Math.PI * 2;
        while (d < -Math.PI) d += Math.PI * 2;
        fig.heading += saveSide ? d : d * Math.min(1, dt * (touch ? 14 : 6));
        fig.root.rotation.y = fig.heading;
        // (sólo en desarrollo) medición: ¿corre para un lado mirando para otro?
        if (import.meta.env.DEV && fig.rig && dt > 0 && !touch && !fig.rig.back && view.ff < 0.02 && !view.replay) {
          const st = ((window as unknown as { __fcmRun?: Record<string, number> }).__fcmRun ??= { n: 0, side: 0, fast: 0 });
          const mvx = fig.root.position.x - (fig.mx ?? fig.root.position.x);
          const mvz = fig.root.position.z - (fig.mz ?? fig.root.position.z);
          const v = Math.hypot(mvx, mvz) / dt;
          if (v > 2.5 && v < 40) {
            st.n++;
            let a = Math.atan2(mvx, mvz) - fig.heading;
            while (a > Math.PI) a -= Math.PI * 2;
            while (a < -Math.PI) a += Math.PI * 2;
            if (Math.abs(a) > 0.6) st.side++;
            if (v > 12) st.fast++;
          }
        }
        fig.mx = fig.root.position.x;
        fig.mz = fig.root.position.z;
        // el arquero se tira hacia el lado de la pelota (mirando al que remata)
        const side: 1 | -1 = (() => {
          if (!touch) return 1;
          if (saveSide) return saveSide;
          const vx = wx(touch.to[0]) - fig.root.position.x;
          const vz = wz(touch.to[1]) - fig.root.position.z;
          return vx * Math.cos(fig.heading) - vz * Math.sin(fig.heading) >= 0 ? 1 : -1;
        })();
        if (fig.rig) {
          animateRig(fig, fig.rig, touch, side, dt, playFps, reach);
          if (!touch) {
            // se inclina hacia adentro en las curvas (como un jugador de verdad al correr)
            const turn = dt > 0 ? (d * Math.min(1, dt * 6)) / dt : 0;
            const lean = THREE.MathUtils.clamp(-turn * fig.rig.v * 0.035, -0.32, 0.32);
            fig.lean = mix(fig.lean ?? 0, lean, Math.min(1, dt * 5));
            fig.body.rotation.z = fig.lean;
            // hacia adelante al correr y más al arrancar; hacia atrás al frenar de golpe
            const accLean = THREE.MathUtils.clamp((fig.rig.acc ?? 0) * 0.035, -0.22, 0.16);
            fig.body.rotation.x = THREE.MathUtils.clamp(Math.min(0.12, fig.rig.v * 0.012) + (fig.rig.back ? -accLean : accLean), -0.2, 0.26);
          }
          // la cabeza sigue a la pelota
          const toBall = Math.atan2(wx(view.ball[0]) - fig.root.position.x, wz(view.ball[1]) - fig.root.position.z);
          let rel = toBall - fig.heading;
          while (rel > Math.PI) rel -= Math.PI * 2;
          while (rel < -Math.PI) rel += Math.PI * 2;
          // (mientras hace un gesto con la pelota o festeja, la cabeza va con el cuerpo)
          fig.look = mix(fig.look ?? 0, touch ? 0 : THREE.MathUtils.clamp(rel, -1, 1), Math.min(1, dt * 4));
          fig.rig.bones.neck.rotateY(fig.look * 0.6);
        } else {
          const run = Math.min(1, speed / 6);
          fig.phase += dt * (3 + run * 9);
          const sw = Math.sin(fig.phase) * (0.15 + run * 0.75);
          fig.legL.rotation.x = sw;
          fig.legR.rotation.x = -sw;
          // la rodilla se dobla cuando la pierna va hacia atrás
          fig.kneeL.rotation.x = Math.max(0, -Math.sin(fig.phase)) * (0.25 + run * 1.1);
          fig.kneeR.rotation.x = Math.max(0, Math.sin(fig.phase)) * (0.25 + run * 1.1);
          // brazos que acompañan la zancada (más amplios al correr)
          fig.armL.rotation.x = -sw * 1.05;
          fig.armR.rotation.x = sw * 1.05;
          fig.armL.rotation.z = 0.1 + run * 0.12;
          fig.armR.rotation.z = -0.1 - run * 0.12;
          // al correr: cuerpo inclinado hacia adelante, hombros que giran y un pequeño rebote
          fig.torso.rotation.x = run * 0.22;
          fig.torso.rotation.y = Math.sin(fig.phase) * 0.16 * run;
          fig.body.rotation.set(0, 0, 0);
          fig.body.position.set(0, Math.abs(Math.sin(fig.phase)) * 0.08 * run, 0);
          if (touch) animateTouch(fig, touch, side, reach);
        }
        // la transmisión ya soltó la pelota pero el pie todavía no le pegó: espera en su pie
        if (touch && (touch.kind === 'pass' || touch.kind === 'shot') && touch.p >= HIT_P && !struck(fig.rig)) {
          const ax = wx(touch.to[0]) - fig.root.position.x;
          const az = wz(touch.to[1]) - fig.root.position.z;
          const al = Math.hypot(ax, az) || 1;
          held = [fig.root.position.x + (ax / al) * 0.35, 0, fig.root.position.z + (az / al) * 0.35];
        }
        if (!touch && view.holder === sp && view.ball[2] < 0.6) {
          // conducción: la pelota va pegada al pie, con toques al ritmo de la zancada
          const step = 0.55 + 0.3 * Math.abs(Math.sin(fig.phase));
          dribble = [fig.root.position.x + Math.sin(fig.heading) * step, 0.02, fig.root.position.z + Math.cos(fig.heading) * step];
        }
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
      // el que tiene la pelota: número | apellido con una flechita (los tuyos ya tienen su nombre)
      if (holderFor) {
        const fh = figures.get(holderFor);
        if (fh?.label) fh.label.visible = false;
        holderLabel = labelSprite(`${holderFor.p.shirt} | ${holderFor.p.lastName}`, holderFor.side === humanSide ? MINE : '#ffffff', true);
        holderLabel.position.y = 3.35;
        fh?.root.add(holderLabel);
      }
      for (const [sp, f] of figures) if (f.label && sp !== holderFor) f.label.visible = true;
    }
    for (const [sp, f] of figures) {
      if (f.ring) (f.ring.material as THREE.MeshBasicMaterial).color.set(sp === view.holder ? '#fde047' : MINE);
    }

    // pelota
    const at = held ?? dribble;
    let bx = at ? at[0] : wx(view.ball[0]);
    let bz = at ? at[2] : wz(view.ball[1]);
    let bh = at ? at[1] : view.ball[2];
    // al pasar de "en el pie" a "libre" (o al revés) la pelota no salta: se desliza en un instante
    const mode = held ? 'held' : dribble ? 'dribble' : 'free';
    if (view.cut !== ballCut || view.replay) {
      ballOff.set(0, 0, 0);
      ballCut = view.cut;
    } else if (mode !== ballMode) ballOff.set(ball.position.x - bx, ball.position.y - BALL_R - bh, ball.position.z - bz);
    ballMode = mode;
    ballOff.multiplyScalar(Math.exp(-dt / 0.09));
    bx += ballOff.x;
    bz += ballOff.z;
    bh = Math.max(0, bh + ballOff.y);
    ball.position.set(bx, BALL_R + bh, bz);
    // la pelota rueda en la dirección en que va (gira según la distancia recorrida)
    const mvx = bx - lastBall.x;
    const mvz = bz - lastBall.z;
    const moved = Math.hypot(mvx, mvz);
    if (moved > 1e-4 && moved < 8) {
      rollAxis.set(mvz, 0, -mvx).normalize();
      ball.rotateOnWorldAxis(rollAxis, moved / BALL_R);
    }
    const ballSpeed = dt > 0 ? Math.hypot(mvx, bh + BALL_R - lastBall.y, mvz) / dt : 0;
    lastBall.set(bx, bh + BALL_R, bz);
    ballShadow.position.set(bx, 0.02, bz);
    ballShadow.scale.setScalar(1 + bh * 0.08);
    (ballShadow.material as THREE.MeshBasicMaterial).opacity = 0.38 / (1 + bh * 0.25);
    // estela: sólo cuando va rápido o por el aire
    if (view.cut !== lastCut) trailPts.length = 0;
    // estela corta: sólo los últimos 0,2 segundos (no depende de los cuadros por segundo)
    if ((ballSpeed > 14 || bh > 1) && moved < 4) trailPts.push({ p: ball.position.clone(), t: now });
    while (trailPts.length && (now - trailPts[0].t > 200 || trailPts.length > TRAIL)) trailPts.shift();
    for (let i = 0; i < TRAIL; i++) {
      const pt = trailPts[Math.max(0, trailPts.length - TRAIL + i)]?.p ?? ball.position;
      trailPos.set([pt.x, pt.y, pt.z], i * 3);
      const a = trailPts.length ? (i / TRAIL) * 0.85 : 0;
      trailCol.set([a, a, a * 0.9], i * 3);
    }
    trailGeo.attributes.position.needsUpdate = true;
    trailGeo.attributes.color.needsUpdate = true;
    updateNets(bx, bh, bz, dt);
    // banderines flameando y carteles que pasan
    const tt = now / 1000;
    for (const fl of flags) {
      const pos = fl.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        const px = flagBase[i * 3];
        pos.setZ(i, Math.sin(tt * 6 + px * 9) * 0.06 * (px + 0.25));
      }
      pos.needsUpdate = true;
    }
    ledTex.offset.x = (tt * 0.03) % 1;
    // la hinchada salta con el gol
    const party = view.celebrating ? 1 : 0;
    crowdGroups.forEach((g, i) => (g.position.y = party * Math.abs(Math.sin(tt * 9 + i)) * 0.35));
    moveReferee(bx, bz, dt);

    // ---- cámara de TV (como un director de transmisión) ----
    // - principal: fija arriba en la tribuna, a la altura de la mitad; gira y hace zoom siguiendo la
    //   jugada con suavidad y un poco por delante de la pelota (no copia cada tirón);
    // - en el último tercio, corte a la cámara del área (más baja y cerca); al salir, vuelve;
    // - festejo: primer plano del goleador; repeticiones: detrás del arco o a ras del piso, del otro lado.
    const near = 1 - Math.min(1, view.ff * 1.5);
    // hacia dónde va la pelota (para anticipar) y hacia qué arco ataca el que la tiene
    if (dt > 0) {
      const vx = (bx - camBall.x) / dt;
      const vz = (bz - camBall.z) / dt;
      if (Math.hypot(vx, vz) < 60) camBallVel.lerp(new THREE.Vector3(vx, 0, vz), Math.min(1, dt * 3));
    }
    camBall.set(bx, 0, bz);
    const lead = camBallVel.clone().multiplyScalar(0.45 * near);
    if (lead.length() > 9) lead.setLength(9);
    const aim = new THREE.Vector3(THREE.MathUtils.clamp(bx + lead.x, -PW / 2 + 6, PW / 2 - 6), 0.5, THREE.MathUtils.clamp(bz + lead.z, -PH / 2 + 4, PH / 2 - 4));
    // cámara del área: entra a 30 m del arco y sale a 38 (sin parpadeos: al menos 2,5 s en cada una)
    const fromGoal = PW / 2 - Math.abs(aim.x);
    const wantBox = near > 0.6 && !view.replay && (camShot === 'box' ? fromGoal < 38 && Math.sign(aim.x) === camBoxSide : fromGoal < 30);
    let cutNow = false;
    if ((wantBox ? 'box' : 'main') !== camShot && now - camSince > 2500) {
      camShot = wantBox ? 'box' : 'main';
      camBoxSide = Math.sign(aim.x) || 1;
      camSince = now;
      cutNow = true;
    }
    let goalPos: THREE.Vector3;
    let hfov: number;
    // el zoom encuadra siempre el mismo ancho de cancha, esté cerca o lejos la pelota
    const frame = (pos: THREE.Vector3, width: number) => THREE.MathUtils.radToDeg(2 * Math.atan(width / 2 / Math.max(8, pos.distanceTo(aim))));
    if (camShot === 'box') {
      goalPos = new THREE.Vector3(camBoxSide * (PW / 2 - 18), 13, -PH / 2 - 16);
      hfov = frame(goalPos, 30);
    } else {
      // (se corre un poco sobre su riel para no ver la cancha tan de costado en los extremos)
      goalPos = new THREE.Vector3(aim.x * 0.3, 19 + 6 * (1 - near), -PH / 2 - 28);
      hfov = frame(goalPos, 34 + 36 * (1 - near));
    }
    // festejo del gol: primer plano del goleador (la cámara se pone del lado de la cancha)
    const cel = view.celebrating && !view.replay ? figures.get(view.celebrating) : undefined;
    const goalX = bx >= 0 ? PW / 2 : -PW / 2;
    const sgn = Math.sign(goalX) || 1;
    // repeticiones: una detrás del arco y la siguiente a ras del piso desde la otra tribuna
    const rpLow = view.cut % 2 === 1;
    const rpPos = rpLow ? new THREE.Vector3(bx - sgn * 12, 2.2, PH / 2 + 5) : new THREE.Vector3(goalX + sgn * 4, 6.5, bz * 0.35);
    const rpTarget = rpLow ? new THREE.Vector3(bx, 1, bz) : new THREE.Vector3(bx - sgn * 9, 1, bz * 0.8);
    // en los planos cercanos (festejo, repetición) no van los carteles con los nombres
    const bare = !!cel || view.replay;
    for (const [sp, f] of figures) if (f.label) f.label.visible = !bare && sp !== holderFor;
    if (holderLabel) holderLabel.visible = !bare;
    if (cel) {
      const P = cel.root.position;
      const toC = new THREE.Vector3(-P.x, 0, -P.z).normalize();
      camPos.lerp(new THREE.Vector3(P.x + toC.x * 7, 2.6, P.z + toC.z * 7), Math.min(1, dt * 2.5));
      camTarget.lerp(new THREE.Vector3(P.x, 1.4, P.z), Math.min(1, dt * 4));
      hfov = 40;
    } else if (view.replay) {
      camPos.lerp(rpPos, Math.min(1, dt * 2));
      camTarget.lerp(rpTarget, Math.min(1, dt * 3.5));
      hfov = rpLow ? 38 : 46;
    } else {
      // movimiento suave (resorte amortiguado): arranca y frena de a poco, como un camarógrafo
      smoothDamp(camPos, camPosVel, goalPos, 0.9, dt);
      smoothDamp(camTarget, camTgtVel, aim, near > 0.5 ? 0.38 : 0.6, dt);
    }
    // corte de cámara (cambio de plano, repetición): sin "vuelo" por la cancha
    if (view.cut !== lastCut || cutNow) {
      lastCut = view.cut;
      camPos.copy(view.replay ? rpPos : goalPos);
      camTarget.copy(view.replay ? rpTarget : aim);
      camPosVel.set(0, 0, 0);
      camTgtVel.set(0, 0, 0);
      camFov = hfov;
    }
    // zoom: ángulo horizontal pedido, convertido al vertical según el formato de la pantalla
    camFov += (hfov - camFov) * Math.min(1, dt * 2.2);
    const vfov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(camFov) / 2) / Math.max(0.5, camera.aspect)));
    if (Math.abs(camera.fov - vfov) > 0.01) {
      camera.fov = Math.min(75, vfov);
      camera.updateProjectionMatrix();
    }
    camera.position.copy(camPos);
    camera.lookAt(camTarget);
    const dbg = import.meta.env.DEV ? (window as unknown as { __fcmCam?: { d?: number; h?: number; flip?: boolean; pos?: number[]; at?: number[] } }).__fcmCam : undefined;
    if (dbg?.pos && dbg.at) {
      camera.position.set(dbg.pos[0], dbg.pos[1], dbg.pos[2]);
      camera.lookAt(dbg.at[0], dbg.at[1], dbg.at[2]);
    } else if (dbg) {
      // revisión de detalles de cerca (sólo en desarrollo): sigue a la pelota de cerca
      const d = dbg.d ?? 5;
      const sgn = dbg.flip ? -1 : 1;
      camera.position.set(bx - d * 0.8 * sgn, dbg.h ?? 2.2, bz - d * sgn);
      camera.lookAt(bx, 1, bz);
    }
    renderer.render(scene, camera);
  }

  function dispose() {
    disposed = true;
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
    envMap.dispose();
    pmrem.dispose();
    (scene.background as THREE.Texture | null)?.dispose?.();
    renderer.dispose();
    // libera la placa de video (los navegadores permiten pocas vistas 3D a la vez)
    renderer.forceContextLoss();
    renderer.domElement.remove();
  }

  return { render: (v: PitchView) => render(v), dispose };
}
