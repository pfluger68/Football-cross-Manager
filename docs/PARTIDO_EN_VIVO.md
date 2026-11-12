# Partido en vivo: 2D, 3D y "modo TV"

## Regla de oro
El partido se simula **una sola vez** con el mismo motor; 2D y 3D son sólo dos formas de mirarlo.
Ver en 3D no da ninguna ventaja (balanceado), y en el modo online todos ven el mismo partido.

## Cómo se muestra (movimiento fluido)
Cada instante de la simulación (2 s de juego) se guarda y se muestra con un pequeño margen de anticipación.
Eso permite dibujar el movimiento con **curvas suaves** (no se traba ni cambia de dirección de golpe) y
que el marcador, el minuto y el relato acompañen lo que se ve (nunca adelantan un gol).

## Modos
- **⭐ Jugadas** (por defecto en 3D): sólo las jugadas de peligro, con los ~10 segundos previos, a una
  velocidad natural; lo que no tiene peligro se saltea con un corte ("⏩ 34'"). Dura ~2-3 minutos.
- **📺 TV** (por defecto en 2D): el partido entero en 5 minutos como máximo; frena en el peligro y
  acelera (sin pasar de 18 instantes por segundo, para que no salte) en el medio.
- **2x / 4x / 8x**: velocidad fija.
- En ⭐ y 📺: cartel "¡GOOOL!" y **repetición** de cada gol (en 3D, cámara detrás del arco).
- El entretiempo no cuenta en el tiempo: lo decide el mánager.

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
3. Modo **⭐ Jugadas** (hecho): para ver sólo lo importante, fluido, en 2-3 minutos.

## Alargue y penales (hecho): máximo 6 minutos
Como en el fútbol real: si el partido que define una llave (la final, o la vuelta con el global igualado)
termina empatado, se juega **alargue** de 30 minutos (2 tiempos de 15). Si sigue empatado, **penales**:
patean los que están en cancha, los mejores definidores primero, contra el arquero rival
(definición, condición y moral del que patea contra reflejos y ubicación del arquero).
- Mismas reglas en los partidos que simula la IA (alargue rápido y tanda).
- También en la eliminación directa de los torneos de selecciones.
- En pantalla: cartel "⏱️ ¡ALARGUE!", el minuto llega a 120' y la tanda se muestra remate por remate.
- El modo TV suma ~45 s por el alargue y ~25 s por la tanda: **6 minutos como máximo**.

## Para decidir
- ¿Te gusta el modo TV como viene (lento en el peligro, rápido en el medio, repetición de goles)?
- ¿Avanzamos con el 3D "pro" (animaciones y cámaras) o lo dejamos en beta por ahora?
