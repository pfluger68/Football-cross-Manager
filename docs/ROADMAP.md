# Hoja de ruta por fases

## ✅ Fase 1: núcleo de un jugador (actual)
- Motor de partido 2D con tácticas con peso real, calibrado con miles de simulaciones.
- Carrera: liga, divisiones, ascensos y descensos, economía, entrenamiento, instalaciones con tiempo real.
- Mercado: subastas contra la IA, jugadores libres con negociación, venta de jugadores.
- Cantera con probabilidad muy baja de "fenómenos".
- Recursos con videos (simulados) y tope diario.
- Español e inglés, web adaptable a móvil, instalable como app (PWA).

## Fase 2: más profundidad
- ✅ Copa Élite, Copa Continental y Copa Nacional (ver [COPAS.md](COPAS.md)).
- ✅ Torneos de selecciones: Copa del Mundo de Naciones y copas continentales (ver [SELECCIONES.md](SELECCIONES.md)).
- Contratos: renovaciones, jugadores que piden aumento, fin de contrato.
- Química y familiaridad táctica (jugar seguido con la misma formación).
- Instrucciones de jugador más detalladas y estrategias de pelota parada.
- Amistosos y partidos de práctica.
- Más estadísticas: mapa de calor, mapa de remates, historial de jugadores.

## ✅ Adelantado: cuentas
- Inicio de sesión con Google o email (Supabase) y guardado en la nube. Ver [CUENTAS.md](CUENTAS.md).

## Fase 3: online
- Ligas con managers reales y la IA completando los lugares vacíos.
- Partidos a hora fija simulados en el servidor y vistos en vivo por ambos managers.
- Subastas en tiempo real entre managers reales.
- ✅ Desafíos por link (ya disponibles: el amigo juega contra tu equipo dirigido por la IA).
- Desafíos en vivo entre dos managers conectados (requiere servidor).
- ✅ Calendario mundial único y entrada a mitad de temporada (entre el 2º y el 6º).
- Asociaciones/clanes y rankings.

## Fase 4: Windows y Android
- Instalador para Windows con Tauri.
- App Android con Capacitor, anuncios con recompensa reales (AdMob) y publicación en Google Play.
- Tienda de **cosméticos** (camisetas, escudos, estadio, celebraciones): solo estética, sin ventaja deportiva.
  Ver [JUEGO_BALANCEADO.md](JUEGO_BALANCEADO.md).
- Notificaciones (empieza tu partido, subasta por terminar, mejora lista).

## Fase 5: gráficos
- Mejoras visuales del 2D (animaciones, repeticiones de goles).
- Vista 3D opcional con Three.js usando las mismas posiciones del motor.
