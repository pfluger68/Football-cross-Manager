# Competiciones

Cada temporada (28 días) se juega la **liga** y tres copas. Los nombres son propios del juego
(las marcas "Champions" y "UEFA" están registradas).

## Desbloqueo

- La **Copa Nacional** se juega desde la División 1.
- La **Copa Élite** y la **Copa Continental** están **bloqueadas en la División 1** y se desbloquean al
  ascender a la **División 2**. A partir de ahí hay que clasificarse en la liga (1º-3º o 4º-6º) para jugarlas
  la temporada siguiente. Si descendés a la División 1, se vuelven a bloquear.

## Clasificación (vale para la temporada siguiente)

| Puesto en la liga | Copa |
|---|---|
| 1º a 3º | **Copa Élite** (+ Copa Nacional) |
| 4º a 6º | **Copa Continental** (+ Copa Nacional) |
| 1º a 6º | **Copa Nacional** |

Además: **ascienden 3** y, desde la División 2, **descienden 2**.

## Formato

**Copa Élite** (32 equipos)
- Fase de grupos: 8 grupos de 4 (A-H), todos contra todos a una vuelta (3 partidos; 48 en total).
- Pasan los 2 primeros de cada grupo; **el 3º sigue en la Copa Continental**.
- Octavos, cuartos y semifinales de **ida y vuelta**; **final y 3er puesto a partido único**.

**Copa Continental** (32 equipos)
- 8 grupos de 4. Los **1º** pasan directo a octavos.
- Los **2º** juegan un **repechaje de ida y vuelta** contra los **3º de la Copa Élite**.
- Octavos, cuartos y semis de ida y vuelta; final a partido único.

**Copa Nacional** (32 equipos: del 1º al 6º de las ligas del mismo nivel)
- Eliminación directa de **ida y vuelta** (16avos, octavos, cuartos, semis); **final única**.

Si el resultado global termina empatado, se define por **penales**.

## Calendario y horarios

Definidos en [`src/engine/schedule.ts`](../src/engine/schedule.ts) (los decide el juego, no los jugadores):

| Competición | Hora | Días de la temporada |
|---|---|---|
| Liga | sorteada entre 12:00 y 19:00 | 1 a 26 |
| Copa Nacional | 20:00 | días impares (16avos 4/6, octavos 8/10, cuartos 12/14, semis 16/18, final 24) |
| Copa Élite y Continental | 21:00 | días pares (grupos 3/5/7, repechaje 9/11, octavos 13/15, cuartos 17/19, semis 21/23, final 25) |

Así nadie juega más de **dos partidos por día** (liga + una copa): la profundidad del plantel importa.

## Premios (por nivel de división: se multiplican por el número de división)

| | Élite | Continental | Nacional |
|---|---|---|---|
| Participación | 500K | 180K | 70K |
| Victoria en grupos | 120K | 50K | — |
| Empate en grupos | 40K | 16K | — |
| Repechaje | — | 60K | — |
| Octavos | 350K | 130K | 50K |
| Cuartos | 450K | 180K | 90K |
| Semifinales | 600K | 240K | 150K |
| Final | 800K | 320K | 230K |
| Campeón | 1M | 450K | 350K |

La **taquilla** de cada partido de local también crece en cada ronda (×1,4 en grupos hasta ×3 en la final).

## Rivales

Los rivales de otras ligas son clubes "livianos": se guarda su nivel, su escudo y su táctica, y el plantel se
genera sólo cuando juegan contra vos. Los partidos entre clubes de la IA se resuelven con un modelo rápido
según la calidad; los tuyos, con el motor completo.
