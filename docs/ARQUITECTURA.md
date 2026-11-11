# Arquitectura y elección de tecnología

## Requisitos
- Jugar en **web**, descargar en **Windows** y publicar en **Android** (Google Play).
- A futuro: **multijugador online** con miles de jugadores, partidos a **hora fija**, subastas en vivo y desafíos entre amigos.
- Juego **balanceado**: el servidor debe ser la única fuente de verdad (anti trampas).

## Decisión: TypeScript + React (una sola base de código)

| Opción | Web | Windows | Android | Comentario |
|---|---|---|---|---|
| **TypeScript + React + Vite** ✅ | Nativo | Tauri/Electron o PWA | Capacitor | Un solo código para todo. El mismo motor corre en el servidor (Node.js). |
| Unity (C#) | Pesado (WebGL) | Sí | Sí | Mejor para 3D, pero sobredimensionado para un manager y más difícil de mantener en la web. |
| Flutter | Aceptable | Sí | Sí | Bueno para móvil; el motor no se puede compartir con un servidor en Node. |
| Godot | Aceptable | Sí | Sí | Bueno para juegos, pero la interfaz de menús/tablas (el 80% de un manager) es más costosa. |

**Por qué TypeScript:** un manager es sobre todo interfaz (plantel, tácticas, mercado) y lógica. Con TypeScript:
- el **motor de partido es código puro** (`src/engine`) que corre igual en el navegador y en el servidor;
- la web sale gratis, Windows con **Tauri** (instalador liviano, ~10 MB) y Android con **Capacitor** (APK/AAB para Google Play);
- el 2D se dibuja con Canvas, y si más adelante se quiere **3D** se puede sumar **Three.js / Babylon.js** sin cambiar el motor:
  el motor ya produce posiciones de los 22 jugadores y la pelota en cada instante.

## Motor determinista (clave para el online)
El partido se simula con un generador aleatorio **con semilla**. Misma semilla + mismas alineaciones + mismos cambios
= mismo partido. Para el modo online:
1. A la hora fija, el **servidor** simula el partido (autoritativo) y guarda semilla, alineaciones y cambios.
2. Los clientes **re-simulan** localmente para ver el partido en 2D (o 3D), sin transmitir video.
3. Los cambios en vivo se envían al servidor con su minuto, y se aplican en la simulación oficial.

## Hosting recomendado para la fase online

| Pieza | Recomendación | Costo inicial |
|---|---|---|
| Web (estático) | GitHub Pages o Cloudflare Pages | Gratis |
| Base de datos + usuarios + tiempo real | **Supabase** (PostgreSQL, login con Google/email, canales en tiempo real para subastas) | Gratis hasta ~50.000 usuarios activos/mes; luego ~25 USD/mes |
| Servidor de partidos (simulación a hora fija, subastas) | Node.js en **Fly.io** o **Railway**, reutilizando `src/engine` | ~5 USD/mes al principio |
| Anuncios con recompensa (Android) | Google AdMob (rewarded ads) | Genera ingresos |

Escala: miles de jugadores son fáciles; un partido se simula en ~30 ms, así que 10.000 partidos a las 20:00 son ~5 minutos de CPU,
repartibles en varios procesos.

Alternativa evaluada: Firebase (similar a Supabase, pero con base no relacional; las ligas, tablas y subastas encajan mejor en SQL).

## Juego balanceado (diseño)
- Sin moneda premium comprable. Los recursos (descanso, moral, médico) se ganan jugando o viendo videos, con **tope diario igual para todos**.
- Las mejoras de instalaciones **tardan tiempo real** y no se pueden acelerar pagando.
- En el online, el servidor valida todo (dinero, pujas, alineaciones) para evitar trampas.
