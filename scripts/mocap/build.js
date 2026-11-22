const F = 30;
const fwd = [0, 1];
const defs = [
  // nombre, archivo, desde, hasta, golpe (seg. de la captura), opciones
  ['shot', '010/10_01', 4.1, 5.7, 5.0, { face: { bone: 'RightFoot', at: 5.0, to: fwd } }],
  ['shot2', '011/11_01', 2.6, 4.0, 3.4, { face: { bone: 'RightFoot', at: 3.4, to: fwd } }],
  ['pass', '010/10_04', 2.3, 3.6, 2.97, { face: { bone: 'RightFoot', at: 2.97, to: fwd } }],
  ['celebrate', '079/79_69', 1.05, 1.75, 1.05, { upper: true }],
];
const out = { fps: F, clips: {} };
const strips = [];
for (const [name, file, from, to, hit, o] of defs) {
  const c = await rt.retarget(`/__rt/bvh/${file}.bvh`, { from, to, fps: F, name, ...o });
  out.clips[name] = rt.pack(c, F, { hit: +(hit - from).toFixed(3), ...(o.upper ? { upper: true } : {}) });
  strips.push(c);
}
window.__gest = JSON.stringify(out);
// tira de control: festejo de frente
await rt.filmstrip(strips[3], 8, 1, 150, 230, false);
return Math.round(window.__gest.length / 1024) + ' KB';
