# Reglas de juego balanceado

Estas reglas son la base del proyecto. Cualquier función nueva tiene que respetarlas.

## Lo que nunca se vende
- Jugadores, cantera, entrenamiento, mejoras de jugadores o de instalaciones.
- Dinero del juego, recursos (descanso, moral, médico) o acelerar tiempos de espera.
- Nada que haga a un equipo más fuerte que otro.

## Cómo se consiguen las cosas
- **Dinero del club:** jugando (taquilla, premios, sponsor, ventas de jugadores).
- **Recursos (descanso, charla, médico):** ganando partidos o viendo videos, con un **tope de 5 videos por día igual para todos**.
- **Mejoras de instalaciones:** con dinero del juego y **tiempo real** (no se pueden acelerar).
- **Fenómenos:** solo por azar (cantera, mercado), con probabilidad muy baja.

## Ingresos permitidos
1. **Videos con recompensa** (Android, AdMob), con el tope diario de arriba.
2. **Compras cosméticas**, que solo cambian cómo se ve el club y no afectan el rendimiento:
   - diseños de camiseta y escudo,
   - aspecto del estadio,
   - efectos de celebración de gol,
   - temas de color de la app.

## Balance deportivo
- Ciclo de contra-tácticas medido con simulaciones (ver [TACTICAS.md](TACTICAS.md)).
- La táctica correcta compensa unos 4 puntos de media; una diferencia grande de calidad sigue pesando.
- Los técnicos de la IA se adaptan al último partido del rival, más cuanto más alta la división.

## Chequeo: campeón de todo vs. un 7º de la división siguiente

Simulamos temporadas completas (`npm run balance -- 1|4|6`) de un club que gana todo (liga, copas, goleadores,
muchos convocados) y de un club que termina ~7º en la división de arriba y se mantiene.

| | Antes del ajuste | Después |
|---|---|---|
| Campeón Div 1 vs 7º Div 2 | ~1,2× | ~1,2× |
| Campeón Div 4 vs 7º Div 5 | hasta ~3,7× | 2,1× – 2,7× |
| Campeón Div 6 vs 7º Div 7 | hasta ~3,9× | 2,0× – 2,8× |

Ajustes: premios de las copas Élite, Continental y Nacional a la mitad (aprox.), compensación de selecciones más
baja y bono por victoria de los sponsors sólo en partidos de liga. Ganar todo sigue pagando bastante más
(merece reconocimiento), pero sin que el dinero se dispare y permita comprar una plantilla entera.

## Estrellas relativas a la división (sin perder habilidades)

Las estrellas comparan a cada jugador con el nivel de tu división actual: un titular típico de la liga tiene
2,5★ y 12 puntos por encima ya es 5★. Al ascender las estrellas bajan (≈1★ por división) porque los rivales son
mejores, pero **las habilidades no cambian**: no se pierde nada de lo entrenado. Así se entiende que la nueva
división es más difícil sin castigar al que gana.

## Auditoría completa (después de todos los cambios)
Se corre con `npm run audit` (200-300 partidos por escenario) y `npm run balance -- 1|4|6`.

| Qué se mide | Resultado | ¿Equilibrado? |
|---|---|---|
| Ventaja de local (equipos iguales) | local gana 40%, empata 31%, pierde 29% | Sí (parecido al fútbol real) |
| Calidad +3 / +6 / +10 de media | gana 49% / 49% / 61% | Sí: pesa, pero no decide todo |
| Ciclo táctico (usar la contra del rival) | +13 a +22 puntos de diferencia a favor | Sí: la táctica importa |
| Estrategias de un toque vs rival equilibrado | entre 28% y 45% de victorias | Sí: ninguna domina |
| Asistente en vivo | gana 3 puntos más de partidos | Sí: ayuda sin decidir |
| Llaves empatadas | alargue 25%, penales 13% | Sí (como el fútbol real) |
| Goles por partido | 2,6 a 2,8 (empates 25-27%, ~25 remates) | Sí (como el fútbol real) |
| Campeón de todo vs 7º de la división siguiente | Div 1: 1,2-1,5× · Div 4: 2,6-2,8× | Sí (tope buscado: ~3×) |
| Academia de Estrategas | sin cansancio, dinero ni puntos | Sí: sólo orgullo y aprendizaje |
| Mercado (subastas cada ~30 s) | para ganar hay que superar el máximo oculto de la IA (0,55-1,35× el valor) | Sí: no hay compras regaladas |

Para tener en cuenta: un equipo que no toca su táctica pierde más seguido contra la IA que se adapta
(34% G · 41% P contra un rival que presiona). Es intencional: el mánager que se adapta gana; cuando no
mirás el partido, tu equipo también se adapta solo.

## Contratos y economía (chequeo con `npm run economy`)

4 temporadas seguidas con un mánager que **renueva todos los contratos pagando lo que piden** (el caso más caro):

| Escenario | Sueldos por temporada | Ingresos por temporada | Caja tras 4 temporadas | Plantel |
|---|---|---|---|---|
| Rechaza todas las ofertas | 176K – 220K | 2,0M – 5,4M | 12,5M – 15,3M | 19 – 22 |
| Acepta 1 de cada 3 ofertas | 145K – 180K | 1,5M – 5,7M | 11,8M – 15,7M | 15 – 18 |

- Los sueldos son el 4–9% de los ingresos: los contratos **no funden a nadie**.
- Desde los 30 años los jugadores aceptan rebajas al renovar (hasta 25%): los sueldos no suben sin fin.
- El riesgo real es quedarse **con pocos jugadores** (retiros + contratos vencidos + ventas): no llegan ofertas con 18 o menos y "Pendientes" avisa con menos de 18.
