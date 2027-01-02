// uso: node run.cjs <script.js con la función main(rt) a evaluar> [salida.png]
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const SP = path.dirname(__filename);
(async () => {
  const b = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1200, height: 900 } });
  p.on('pageerror', (e) => console.log('PAGEERR ' + e.message));
  p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'log') console.log('[page]', m.text()); });
  await p.route('**/__rt/**', (r) => {
    const rel = new URL(r.request().url()).pathname.replace('/__rt/', '');
    const file = rel.startsWith('bvh/') ? path.join(process.env.CMU_BVH ?? path.join(SP, 'cmu-data'), rel.slice(4)) : path.join(SP, rel);
    r.fulfill({ body: fs.readFileSync(file), contentType: file.endsWith('.js') ? 'text/javascript' : 'text/plain' });
  });
  // RT_MODEL: traspasar sobre otro modelo (el actual no tiene las puntas de los huesos que se usan
  // de referencia; los gestos se arman sobre el modelo anterior, con el mismo esqueleto Mixamo)
  if (process.env.RT_MODEL) await p.route('**/models/player.glb', (r) => r.fulfill({ body: fs.readFileSync(process.env.RT_MODEL), contentType: 'model/gltf-binary' }));
  await p.goto('http://127.0.0.1:5173/');
  const code = fs.readFileSync(process.argv[2], 'utf8');
  const out = await p.evaluate(async (code) => {
    const rt = await import('/__rt/retarget.js');
    const fn = new Function('rt', `return (async () => { ${code} })()`);
    const r = await fn(rt);
    const c = document.querySelector('canvas');
    return { r, img: c ? c.toDataURL('image/png') : null };
  }, code);
  if (process.argv[4]) fs.writeFileSync(process.argv[4], await p.evaluate(() => window.__gest));
  if (out.r !== undefined) console.log(typeof out.r === 'string' ? out.r : JSON.stringify(out.r));
  if (out.img && process.argv[3]) fs.writeFileSync(process.argv[3], Buffer.from(out.img.split(',')[1], 'base64'));
  await b.close();
})();
