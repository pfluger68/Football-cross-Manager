# Torneos de selecciones

## Cuándo se juegan

| Temporada | Torneo | Se desbloquea en |
|---|---|---|
| Pares (2, 4, 6…) | **Copa del Mundo de Naciones** | División 4 |
| Impares (3, 5, 7…) | **Copas continentales**: Copa de Europa de Naciones, Copa Sudamericana de Naciones, Copa del Norte (Norte y Centroamérica), Copa de Asia y Copa de África | División 6 |

Desde la División 6 hay un torneo de selecciones **todas las temporadas** (se alternan).
Los nombres son propios del juego (los reales son marcas registradas).

## Calendario (última semana de la temporada, 23:00)

- **Día 21:** se anuncian las convocatorias.
- **Copa del Mundo** (32 selecciones, 8 grupos de 4): grupos días 22-24, octavos 25, cuartos 26, semis 27, 3er puesto y final 28.
- **Copa de Europa** (16, 4 grupos): grupos 23-25, cuartos 26, semis 27, final 28.
- **Demás continentales** (8, 2 grupos): grupos 23-25, semis 27, final 28.
- Eliminatorias a partido único; si hay empate, penales.

Los convocados juegan con su club **y** con su selección: se cansan más y conviene rotar.

## Convocatorias

Cada selección lleva a sus **23 mejores jugadores del nivel de tu división** (3 arqueros, 8 defensores,
7 mediocampistas y 5 delanteros). Tus jugadores compiten por un lugar con los del resto del mundo:
entrar en Brasil o Francia es más difícil que en Uzbekistán o Jamaica (cada país tiene su fuerza en
[`src/engine/nations.ts`](../src/engine/nations.ts)).

## Qué hacés vos

- No dirigís a la selección: mirás **en vivo** los partidos de tus convocados (sección Liga → Selecciones,
  o desde Inicio) y les das **aliento** (cada 10 minutos de juego): sube su moral y con ella su rendimiento.
- Ser convocado da +10 de moral; cada partido suma moral (más si ganan).
- Pueden volver cansados o lesionados.
- Si salen campeones: moral al máximo, +1 en una habilidad (experiencia) y el título queda en su ficha,
  junto con sus partidos y goles con la selección.

## Selecciones (48)

- **Europa (16):** Francia, España, Inglaterra, Alemania, Portugal, Italia, Países Bajos, Bélgica, Croacia,
  Dinamarca, Suiza, Serbia, Polonia, Austria, Suecia, Ucrania.
- **Sudamérica (10):** Argentina, Brasil, Uruguay, Colombia, Ecuador, Chile, Paraguay, Perú, Venezuela, Bolivia.
- **Norte y Centroamérica (8):** Estados Unidos, México, Canadá, Costa Rica, Panamá, Jamaica, Honduras, El Salvador.
- **Asia (8):** Japón, Corea del Sur, Irán, Australia, Arabia Saudita, Catar, Uzbekistán, China.
- **África (8):** Marruecos, Senegal, Nigeria, Egipto, Costa de Marfil, Camerún, Argelia, Ghana.

La Copa del Mundo reúne 32: 13 de Europa, 6 de Sudamérica, 3 del Norte, 5 de Asia y 5 de África.

## Compensación al club

Como el programa real que les paga a los clubes que forman o mantienen jugadores de selección
(montos × nivel de división; se ven en Finanzas → "Selecciones"):

| | Copa del Mundo | Continental |
|---|---|---|
| Por jugador convocado | 50K | 25K |
| Por partido jugado | 10K | 5K |
| Por jugador campeón | 300K | 150K |
| Por jugador subcampeón | 120K | 60K |
| Por jugador 3º (Mundial) | 60K | — |

Si un jugador tuyo es campeón: la hinchada se enorgullece (+5 de ánimo en el Mundial, +3 continental), llegan
hinchas nuevos, las ofertas de sponsors de la temporada siguiente mejoran (prestigio) y el jugador vale más
(+15% por cada título con la selección).
