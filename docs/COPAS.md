# Competiciones

Cada temporada (28 días) se juega la **liga** y tres copas. Los nombres son propios del juego
(las marcas "Champions" y "UEFA" están registradas).

## Copa de Ascenso (sólo División 1)
Para que la División 1 tenga ritmo desde el primer día: **16 equipos** (los 14 de tu liga y 2 de otra zona),
**octavos, cuartos y semis de ida y vuelta** y **final única**, a las 20:00 (días con 2 partidos).
Todos los equipos de la División 1 la juegan. Premios: participación 30K, cuartos 45K, semis 70K, final 110K,
campeón 180K.

## Ascensos y desbloqueo

- **División 1:** ascienden los **6 primeros**. En la División 1 **no se juegan copas**.
- **División 2 en adelante:** ascienden **4** y descienden **2**.
- Las copas se juegan **desde la División 2**. Los 6 que ascienden de la División 1 llevan su puesto como
  clasificación: 1º-3º juegan la **Copa Élite** y 4º-6º la **Copa Continental**; todos juegan la **Copa Nacional**.

## Clasificación (vale para la temporada siguiente)

| Puesto en la liga | Temporada siguiente |
|---|---|
| 1º a 3º | Liga + **Copa Nacional** + **Copa Élite** (no juegan la Continental) |
| 4º a 6º | Liga + **Copa Nacional** + **Copa Continental** |
| 7º en adelante | Sólo liga |

El 3º de cada grupo de la Copa Élite pasa al repechaje de la Copa Continental.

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
