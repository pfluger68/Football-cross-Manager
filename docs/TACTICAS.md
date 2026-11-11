# Tácticas: el ciclo de contra-tácticas

En Football Cross Manager la táctica es tan importante como la calidad del plantel.
Cada estilo **le gana a otro y pierde contra otro** ("piedra, papel o tijera"), pero solo si tus jugadores
tienen las **cualidades** para ejecutarlo.

## El ciclo

| Estilo | Le gana a… | Porque… | Necesitás jugadores con… |
|---|---|---|---|
| Presión alta | Salida en pase corto | Roba la pelota cerca del arco rival | Velocidad y resistencia (los que presionan) |
| Pase largo | Presión alta | Saltea la presión y encuentra espacio a la espalda | Delanteros altos y buenos cabeceadores |
| Pase corto | Pase largo | El mediocampo junto gana las segundas pelotas | Buen pase (contra la presión, el pase flojo se pierde) |
| Contraataque | Mentalidad muy ofensiva / línea alta | Aprovecha los espacios que deja el rival | Delanteros rápidos |
| Juego por las bandas | Defensa cerrada | La defensa cerrada deja las bandas libres | Buen centro y delanteros que ganen de arriba |
| Defensa cerrada | Juego por el centro | Tapa los caminos por el medio | Defensores con buena marca y posición |

## Las cualidades pesan

El juego aéreo combina **altura**, cabezazo, fuerza y ubicación.
Ejemplo medido (300 partidos, equipos de igual calidad):

- Pelotazos con delanteros de **1,65 m** contra centrales de **1,90 m**: **33%** de los puntos.
- Pelotazos con delanteros de **1,92 m** contra la misma táctica: **62%** de los puntos.
- Ataque por bandas con delanteros de 1,65 m contra una defensa cerrada de 1,90 m: 38%; con delanteros de 1,92 m: 57%.

## Calidad vs. táctica

- Elegir la contra-táctica correcta compensa aproximadamente **4 puntos de media** de diferencia.
- Con una diferencia grande (10 puntos o más) sigue ganando el mejor plantel: entrenar y fichar importa.

## Mediciones actuales (400 partidos por cruce)

| Cruce | % de puntos para el primero |
|---|---|
| Presión alta vs pase corto | 61% |
| Pase largo vs presión alta | 57% |
| Pase corto vs pase largo | 55% |
| Contraataque vs muy ofensivo | 55% |
| Bandas vs defensa cerrada | 55% |
| Defensa cerrada vs juego por el centro | 61% |
| Cada estilo vs uno equilibrado | entre 49% y 55% |

Para volver a medir después de cambiar el motor:

```bash
scripts/cycle.sh 400
```
