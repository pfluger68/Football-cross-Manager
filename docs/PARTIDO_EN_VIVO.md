# Partido en vivo: 2D, 3D y "modo TV"

## Regla de oro
El partido se simula **una sola vez** con el mismo motor; 2D y 3D son sólo dos formas de mirarlo.
Ver en 3D no da ninguna ventaja (balanceado), y en el modo online todos ven el mismo partido.

## Duración: máximo 5 minutos (modo TV 📺, el que viene por defecto)
- Presupuesto: 4 min 25 s para los 90 minutos + repeticiones de goles. Tope duro: 4 min 50 s
  (si se acerca al tope, se saltean las repeticiones). El entretiempo no cuenta: lo decide el mánager.
- **Jugadas destacadas**: cuando la pelota llega al último cuarto de cancha, hay un centro, un pase
  filtrado al área o un remate, la transmisión **frena** (cámara lenta suave) y aparece "🔥 Jugada de peligro".
  La pelota dando vueltas en el medio pasa **rápido**.
- **Goles**: cartel "¡GOOOL!" y **repetición** de la jugada (en 3D, con la cámara detrás del arco).
- Velocidades 2x / 4x / 8x para el que quiera ir más rápido (se sacó la 1x porque pasaba los 5 min).

## Vista 2D (la principal)
- Se ve toda la cancha: es la mejor para entender la táctica (línea defensiva, presión, espacios).
- Funciona fluida en cualquier celular y gasta poca batería y datos.
- Pelota alta: se agranda y su sombra se separa (pelotazos, centros, despejes).

## Vista 3D (beta)
- Estadio con tribunas, carteles, arcos con red, cancha con todas las líneas y sombras.
- Jugadores con la **camiseta real de cada club** (color, diseño y número) y altura distinta.
- **Tus jugadores** llevan un aro celeste y su apellido encima: se los sigue fácil.
  El que tiene la pelota se marca en amarillo; si es rival, aparece su apellido.
- La pelota vuela en los pelotazos, centros y despejes.
- Cámara de TV de costado que sigue la jugada; en las repeticiones, cámara detrás del arco.
- three.js se descarga **sólo** si elegís 3D, así no hace más pesada la app para nadie.
  La app recuerda la última vista elegida.

### Mi opinión
1. **2D como vista principal y 3D como "modo estadio" opcional.** El 2D es más claro para dirigir;
   el 3D es para disfrutar el partido y ver a tu equipo.
2. Para que el 3D se vea "pro" (como un juego comercial) faltaría:
   - modelos 3D con animaciones reales (correr, pasar, patear, cabecear, atajar, festejar).
     Se pueden usar modelos con licencia libre o encargarlos a un artista 3D;
   - más cámaras: TV, detrás del arco, **"cámara de mi equipo"** (sigue a tu jugador estrella);
   - festejos de gol, sonido de hinchada y relato;
   - calidad automática según el celular (para que no se trabe en equipos baratos).
3. Un modo **"Sólo resumen"** (1-2 minutos, únicamente las jugadas de peligro) para el que no quiere
   ver los 5 minutos. El resultado es el mismo; sólo se saltea lo intrascendente.

## Alargue y penales: máximo 6 minutos
Hoy no hay alargue: en las llaves de ida y vuelta, si el global termina empatado se va directo a penales
(y la definición no se muestra en vivo). Propuesta:
- **Finales a partido único**: alargue de 30 minutos mostrado en ~45 s (mismo modo TV) + **tanda de
  penales en vivo** (~3 s por remate, ~40 s en total). Total: 5 min + 45 s + 40 s ≈ **6 min como máximo**.
- **Llaves de ida y vuelta**: sin alargue (como ahora), pero la tanda de penales se ve en vivo.

## Para decidir
- ¿Te gusta el modo TV como viene (lento en el peligro, rápido en el medio, repetición de goles)?
- ¿Agregamos "Sólo resumen"?
- ¿Alargue sólo en las finales, o en todas las llaves?
- ¿Avanzamos con el 3D "pro" (animaciones y cámaras) o lo dejamos en beta por ahora?
