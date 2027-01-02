const F = 30;
const fwd = [0, 1];
const defs = [
  // nombre, archivo, desde, hasta, golpe (seg. de la captura), opciones
  ['shot', '010/10_01', 4.1, 5.7, 5.0, { face: { bone: 'RightFoot', at: 5.0, to: fwd } }],
  ['shot2', '011/11_01', 2.6, 4.0, 3.4, { face: { bone: 'RightFoot', at: 3.4, to: fwd } }],
  ['pass', '010/10_04', 2.3, 3.6, 2.97, { face: { bone: 'RightFoot', at: 2.97, to: fwd } }],
  ['celebrate', '079/79_69', 1.05, 1.75, 1.05, { upper: true }],
  // pelotazo, centro y despeje: patada completa con mucho acompañamiento
  ['long', '010/10_02', 2.0, 3.5, 2.93, { face: { bone: 'RightFoot', at: 2.93, to: fwd } }],
  // más remates (para que no sea siempre el mismo)
  ['shot3', '010/10_05', 1.6, 3.1, 2.53, { face: { bone: 'RightFoot', at: 2.53, to: fwd } }],
  ['shot4', '010/10_06', 2.5, 4.0, 3.43, { face: { bone: 'RightFoot', at: 3.43, to: fwd } }],
  // zurdos: los mismos gestos en espejo
  ['passL', '010/10_04', 2.3, 3.6, 2.97, { face: { bone: 'RightFoot', at: 2.97, to: fwd }, mirror: true }],
  ['longL', '010/10_02', 2.0, 3.5, 2.93, { face: { bone: 'RightFoot', at: 2.93, to: fwd }, mirror: true }],
  ['shotL', '010/10_01', 4.1, 5.7, 5.0, { face: { bone: 'RightFoot', at: 5.0, to: fwd }, mirror: true }],
  ['shot3L', '010/10_05', 1.6, 3.1, 2.53, { face: { bone: 'RightFoot', at: 2.53, to: fwd }, mirror: true }],
];
const out = { fps: F, clips: {} };
const strips = [];
for (const [name, file, from, to, hit, o] of defs) {
  const c = await rt.retarget(`/__rt/bvh/${file}.bvh`, { from, to, fps: F, name, ...o });
  out.clips[name] = rt.pack(c, F, { hit: +(hit - from).toFixed(3), ...(o.upper ? { upper: true } : {}) });
  strips.push(c);
}
window.__gest = JSON.stringify(out);
// tira de control: pase y remate zurdos, de frente
const cv = document.createElement('canvas'); cv.width = 8 * 130; cv.height = 2 * 190; document.body.appendChild(cv);
const ctx = cv.getContext('2d');
for (const [i, k] of [7, 9].entries()) { const c = await rt.filmstrip(strips[k], 8, 1, 130, 190, false); ctx.drawImage(c, 0, i * 190); c.remove(); }
document.querySelectorAll('canvas').forEach((c) => { if (c !== cv) c.remove(); });
document.body.prepend(cv);
return Math.round(window.__gest.length / 1024) + ' KB';
