/**
 * Arma `public/models/player.glb` con el modelo "Universal Base Characters" de Quaternius (CC0)
 * y las animaciones del jugador que ya usa el juego (esqueleto Mixamo).
 *
 * Uso:
 *   GESTURES=public/models/gestures.json node scripts/model/build-player.mjs <Male.glb de Quaternius> <player.glb anterior (Mixamo)> <salida.glb>
 *   (GESTURES ajusta una sola vez la altura de cadera de los gestos capturados)
 *
 * Cómo funciona: los dos modelos están en la misma pose de referencia (brazos abiertos, mirando
 * hacia +Z) y con medidas casi iguales. En el esqueleto Mixamo todos los huesos tienen rotación
 * nula en esa pose, así que al esqueleto nuevo se le ponen los mismos nombres y también rotación
 * nula (sólo cambia la orientación interna de cada hueso, el cuerpo no se mueve). Así las
 * animaciones de parado/caminar/correr y los gestos capturados (gestures.json) le sirven tal cual.
 */
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, meshopt, prune, textureCompress, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';
import * as THREE from 'three';

const [, , srcModel, srcAnim, out] = process.argv;
if (!srcModel || !srcAnim || !out) {
  console.error('uso: node scripts/model/build-player.mjs Male.glb player.glb salida.glb');
  process.exit(1);
}
await MeshoptDecoder.ready;
await MeshoptEncoder.ready;
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });

// nombres: esqueleto de Quaternius (estilo Unreal) → Mixamo
const MAP = {
  pelvis: 'Hips', spine_01: 'Spine', spine_02: 'Spine1', spine_03: 'Spine2', neck_01: 'Neck', Head: 'Head',
  thigh_l: 'LeftUpLeg', calf_l: 'LeftLeg', foot_l: 'LeftFoot', ball_l: 'LeftToeBase', ball_leaf_l: 'LeftToe_End',
  thigh_r: 'RightUpLeg', calf_r: 'RightLeg', foot_r: 'RightFoot', ball_r: 'RightToeBase', ball_leaf_r: 'RightToe_End',
  clavicle_l: 'LeftShoulder', upperarm_l: 'LeftArm', lowerarm_l: 'LeftForeArm', hand_l: 'LeftHand',
  clavicle_r: 'RightShoulder', upperarm_r: 'RightArm', lowerarm_r: 'RightForeArm', hand_r: 'RightHand',
};
for (const side of ['l', 'r']) {
  const S = side === 'l' ? 'Left' : 'Right';
  for (const [ue, mx] of [['index', 'Index'], ['middle', 'Middle'], ['ring', 'Ring'], ['pinky', 'Pinky'], ['thumb', 'Thumb']]) {
    for (let i = 1; i <= 4; i++) MAP[`${ue}_0${i}${i === 4 ? '_leaf' : ''}_${side}`] = `${S}Hand${mx}${i}`;
  }
}
const CM = 0.01; // el esqueleto Mixamo trabaja en centímetros (Armature con escala 0,01)

const doc = await io.read(srcModel);
const root = doc.getRoot();
const scene = root.listScenes()[0];
const skin = root.listSkins()[0];
const joints = skin.listJoints();

// posición de cada hueso en la pose de referencia (la de las matrices de vínculo)
const ibm = skin.getInverseBindMatrices().getArray();
const bindPos = new Map();
joints.forEach((j, i) => {
  const m = new THREE.Matrix4().fromArray(ibm, i * 16).invert();
  bindPos.set(j, new THREE.Vector3().setFromMatrixPosition(m));
});

// esqueleto nuevo: Armature (escala 0,01) → Hips → ...; rotaciones nulas, posiciones en cm
const armature = doc.createNode('Armature').setScale([CM, CM, CM]);
scene.addChild(armature);
const pelvis = joints.find((j) => j.getName() === 'pelvis');
const rootBone = joints.find((j) => j.getName() === 'root');
const parentOf = new Map();
const walk = (n) => {
  for (const c of n.listChildren()) {
    parentOf.set(c, n);
    walk(c);
  }
};
walk(pelvis);
for (const j of joints) {
  if (j === rootBone) continue;
  const name = MAP[j.getName()];
  if (name) j.setName(`mixamorig:${name}`);
  const p = bindPos.get(j);
  const par = parentOf.get(j);
  const base = par ? bindPos.get(par) : new THREE.Vector3();
  j.setRotation([0, 0, 0, 1]).setScale([1, 1, 1]).setTranslation(p.clone().sub(base).divideScalar(CM).toArray());
}
armature.addChild(pelvis);

// matrices de vínculo nuevas y sin el hueso "root" (su peso, si tiene, pasa a la cadera)
const keep = joints.filter((j) => j !== rootBone);
const rootIdx = joints.indexOf(rootBone);
const remap = joints.map((j) => (j === rootBone ? keep.indexOf(pelvis) : keep.indexOf(j)));
const newIbm = new Float32Array(keep.length * 16);
keep.forEach((j, i) => {
  const w = new THREE.Matrix4().makeScale(CM, CM, CM);
  w.setPosition(bindPos.get(j));
  // (el mundo del hueso: traslación en metros con la escala 0,01 del Armature)
  w.invert().toArray(newIbm, i * 16);
});
for (const j of joints) skin.removeJoint(j);
for (const j of keep) skin.addJoint(j);
skin.setSkeleton(pelvis);
skin.getInverseBindMatrices().setArray(newIbm);
for (const mesh of root.listMeshes()) {
  for (const prim of mesh.listPrimitives()) {
    const J = prim.getAttribute('JOINTS_0');
    if (!J) continue;
    const a = J.getArray();
    for (let i = 0; i < a.length; i++) a[i] = remap[a[i]] ?? a[i];
    J.setArray(a);
  }
}
if (rootBone) {
  if (rootIdx < 0) throw new Error('root');
  rootBone.dispose();
}
// los cuerpos quedan en la raíz de la escena, sin transformación
for (const n of root.listNodes()) {
  if (n.getMesh()) {
    for (const p of n.listParents()) if (p !== scene && p.propertyType === 'Node') p.removeChild(n);
    scene.addChild(n);
    n.setTranslation([0, 0, 0]).setRotation([0, 0, 0, 1]).setScale([1, 1, 1]).setSkin(skin);
  }
}
for (const n of scene.listChildren()) if (n.getName() === 'Armature' && n !== armature) n.dispose();

// ---- animaciones del jugador (idle, walk, run) traídas del modelo Mixamo
const anim = await io.read(srcAnim);
const byName = new Map(keep.map((j) => [j.getName(), j]));
const srcHips = anim.getRoot().listNodes().find((n) => n.getName() === 'mixamorig:Hips');
const hipRatio = bindPos.get(pelvis).y / CM / srcHips.getTranslation()[1];
for (const a of anim.getRoot().listAnimations()) {
  const na = doc.createAnimation(a.getName());
  for (const ch of a.listChannels()) {
    const path = ch.getTargetPath();
    const name = ch.getTargetNode()?.getName();
    const target = byName.get(name);
    // sólo rotaciones (las medidas son las del modelo nuevo) y la altura de la cadera
    if (!target || path === 'scale' || (path === 'translation' && name !== 'mixamorig:Hips')) continue;
    const s = ch.getSampler();
    // (los valores pueden venir comprimidos como enteros: getElement los devuelve ya convertidos)
    const floats = (acc) => {
      const n = acc.getElementSize();
      const r = new Float32Array(acc.getCount() * n);
      for (let i = 0; i < acc.getCount(); i++) r.set(acc.getElement(i, []), i * n);
      return r;
    };
    const inp = doc.createAccessor().setType('SCALAR').setArray(floats(s.getInput()));
    const vals = floats(s.getOutput());
    if (path === 'translation') for (let i = 0; i < vals.length; i++) vals[i] *= hipRatio;
    const outp = doc.createAccessor().setType(path === 'rotation' ? 'VEC4' : 'VEC3').setArray(vals);
    const ns = doc.createAnimationSampler().setInput(inp).setOutput(outp).setInterpolation(s.getInterpolation());
    na.addSampler(ns).addChannel(doc.createAnimationChannel().setTargetNode(target).setTargetPath(path).setSampler(ns));
  }
}
console.log('altura de cadera: relación', hipRatio.toFixed(3));

// ---- texturas: sólo lo que se usa (color y relieve del cuerpo, ojos y pelo), más livianas
for (const mat of root.listMaterials()) {
  mat.setMetallicRoughnessTexture(null);
  if (mat.getName().includes('Eye')) mat.setNormalTexture(null);
}
await doc.transform(
  prune(),
  dedup(),
  weld(),
  textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [1024, 1024], quality: 82 }),
  ...(process.env.NO_MESHOPT ? [] : [meshopt({ encoder: MeshoptEncoder, level: 'medium' })]),
);
await io.write(out, doc);
const fs = await import('fs');
// los gestos capturados (gestures.json) guardan la altura de cadera del modelo anterior
const gestPath = process.env.GESTURES;
if (gestPath) {
  const g = JSON.parse(fs.readFileSync(gestPath, 'utf8'));
  for (const c of Object.values(g.clips)) if (c.hips) c.hips = c.hips.map((v) => Math.round(v * hipRatio * 1e4) / 1e4);
  g.hipScaled = true;
  fs.writeFileSync(gestPath, JSON.stringify(g));
  console.log('gestos: cadera ajustada en', gestPath);
}
const bytes = fs.statSync(out).size;
console.log('listo:', out, (bytes / 1024).toFixed(0), 'KB');
