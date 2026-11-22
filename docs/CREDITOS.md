# Créditos de recursos

## Modelo 3D de jugador (`public/models/player.glb`)
- Personaje "X Bot" y sus animaciones (parado, caminar, correr) de **Mixamo** (Adobe), tomados de los
  ejemplos de three.js. Las condiciones de Mixamo permiten usar personajes y animaciones sin regalías dentro
  de juegos (también comerciales); no se distribuyen como recursos sueltos.
- Optimizado para la web con gltf-transform: menos triángulos (~8 mil por jugador), sólo 3 animaciones y
  compresión meshopt (de 2,9 MB a ~230 KB).
- El uniforme de cada club se pinta en el juego (camiseta con su diseño, short, medias, botines).

## Gestos de fútbol (`public/models/gestures.json`)
- Remates (2), pase y festejo capturados a personas reales: **CMU Graphics Lab Motion Capture Database**
  (mocap.cs.cmu.edu; sujetos 10, 11 y 79), en la conversión a BVH de Bruce Hahne. La CMU indica que los
  datos son de uso libre en proyectos de investigación y comerciales; la conversión no agrega restricciones.
  "The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding
  from NSF EIA-0196217."
- Traspasados al esqueleto del jugador (rotaciones relativas a la pose de partida, corregidas hueso por
  hueso), recortados al momento útil y orientados según la dirección del golpe. En el juego, el golpe del
  pie se sincroniza con la salida de la pelota.

Pendiente: atajadas, cabezazos y barridas siguen animados a mano (no hay capturas libres que sirvan).
