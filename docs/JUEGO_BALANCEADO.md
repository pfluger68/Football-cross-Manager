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
