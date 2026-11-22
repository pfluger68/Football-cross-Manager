# Gestos capturados (mocap) → `public/models/gestures.json`

Herramienta para traspasar capturas BVH de la base de la CMU al esqueleto Mixamo del jugador 3D.

1. Bajar los BVH (conversión de Bruce Hahne), por ejemplo de `github.com/sfd158/cmu-mocap` (carpeta `data/`).
2. Levantar el juego en desarrollo: `npx vite --port 5173`.
3. Generar el archivo (y una tira de control):
   ```
   CMU_BVH=/ruta/a/data node scripts/mocap/run.cjs scripts/mocap/build.js control.png public/models/gestures.json
   ```
- `build.js`: qué tramo de cada captura se usa, el segundo del golpe y hacia dónde mira.
- `retarget.js`: el traspaso (rotaciones relativas a la pose de partida, corregidas hueso por hueso),
  `analyze` (velocidad de los pies, para encontrar el golpe) y `filmstrip` (dibuja el resultado).
