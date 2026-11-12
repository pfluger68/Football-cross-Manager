# ⚽ Football Cross Manager

Juego de gestión de fútbol **competitivo y balanceado**, del estilo de los managers online por temporadas.
Dirigí tu club desde la última división: tácticas con peso real, entrenamiento, mercado de subastas,
instalaciones que se mejoran con el tiempo y partidos en 2D en vivo.

> **Principio del juego:** nadie gana por pagar. Los únicos extras se consiguen viendo videos,
> con el **mismo límite diario para todos**.

## Estado actual: Fase 1 (un jugador, en el navegador)

- Liga de 14 equipos, 26 fechas, temporada de 28 días: ascienden 6 desde la División 1 y 4 desde la División 2
  en adelante; descienden 2 (desde la División 2).
- **Copas** (desde la División 2): Copa Élite (1º-3º), Copa Continental (4º-6º) y Copa Nacional (1º-6º), con grupos, ida y vuelta,
  penales y premios por ronda. Ver [docs/COPAS.md](docs/COPAS.md).
- **Finanzas e hinchada**: libro de ingresos y gastos, sponsors (seguros o arriesgados), precio de entradas,
  inversiones, y una hinchada con ánimo que llena (o vacía) la cancha y empuja de local. Ver [docs/FINANZAS.md](docs/FINANZAS.md).
- **Selecciones**: Copa del Mundo de Naciones (desde la División 4) y copas continentales (desde la 6), alternadas
  por temporada. Tus mejores jugadores pueden ser convocados; mirás sus partidos en vivo y les das aliento.
  Ver [docs/SELECCIONES.md](docs/SELECCIONES.md).
- **Logros e insignias** (24) con recursos de regalo, y **Copa de Ascenso** para que la División 1 tenga 2 partidos
  por día desde el inicio.
- **Guía** en Inicio, **consejos antes de cada partido** y **partido de práctica con tutorial**.
- **Motor de partido 2D** con jugadores que se mueven, relato de las jugadas importantes y estadísticas en vivo.
- **Tácticas que importan**: formación, mentalidad, presión, línea defensiva, estilo de pase, juego por bandas o por el centro,
  contraataque, entradas e instrucciones individuales. Ejemplo: si mandás a un central a presionar y lo superan, queda un hueco.
- **Ciclo de contra-tácticas** (presión, pelotazo, toque, contraataque, bandas, defensa cerrada) que depende de las
  **cualidades** de los jugadores, incluida la **altura** en el juego aéreo. Ver [docs/TACTICAS.md](docs/TACTICAS.md).
- **Informe del rival** antes de cada partido, con comparación física y consejo táctico.
- Cambios y ajustes tácticos durante el partido (y en el entretiempo).
- Entrenamiento por ejercicios: los jóvenes con potencial progresan más rápido.
- Mercado: **subastas** contra otros clubes (con extensión anti "último segundo") y **jugadores libres** con negociación de sueldo.
- **Cantera**: cada 7 días llegan 2 a 4 candidatos juveniles (según el nivel de la Cantera) para promover o descartar
  en 3 días; los Ojeadores afinan la estimación del potencial.
- Rareza: con una probabilidad muy baja aparece un **"fenómeno"** (nivel leyenda) en la cantera o en el mercado.
- Instalaciones (estadio, entrenamiento, médico, cantera, ojeadores, tienda) con **mejoras que tardan horas reales** (ej.: estadio nivel 2 = 24 h).
- Recursos (descanso, charla, médico) que se ganan jugando o viendo videos (máx. 5 por día).
- **Cuentas**: inicio de sesión con Google o email y guardado en la nube (configuración en [docs/CUENTAS.md](docs/CUENTAS.md)).
- Español e inglés. Todos los nombres son inventados.
- **Calendario mundial**: todas las temporadas empiezan en la misma fecha para todos (cada 28 días). Quien se une a
  mitad de temporada entra a una liga de la División 1 en curso, entre el 2º y el 6º puesto y con chance de campeonar.
- **Amistosos** (rival de tu liga o sorpresa) y **desafíos por link** (por WhatsApp): no suman puntos ni premios,
  pero cansan, cambian la moral y puede haber lesiones.
- **Horario fijo**: cada liga juega a una hora que se sortea en cada temporada; los horarios por competencia
  se configuran en `src/engine/schedule.ts` (los define el juego, no los jugadores). Modo pruebas oculto: `?modo=pruebas`.
- **Escudo y camisetas** a elección: forma, diseño, símbolo y colores del escudo; camiseta titular, suplente y de arquero.

## Cómo jugarlo

### En tu PC (para desarrollo)
1. Instalá [Node.js](https://nodejs.org) versión 22 o superior.
2. En la carpeta del proyecto, ejecutá:

```bash
npm install
```

```bash
npm run dev
```

3. Abrí el enlace que aparece (por ejemplo `http://localhost:5173`).

### Online (Vercel)
El juego está publicado en **Vercel** (https://football-cross-manager.vercel.app/) y se vuelve a publicar solo cada vez que se suben cambios al repositorio.

Desde Chrome o Edge se puede **instalar como aplicación** en Windows (ícono de instalar en la barra de direcciones).

## Comandos útiles

| Comando | Qué hace |
|---|---|
| `npm run dev` | Inicia el juego en modo desarrollo |
| `npm test` | Corre las pruebas del motor (balance, determinismo, temporada completa) |
| `npm run build` | Genera la versión final en `dist/` |
| `scripts/cycle.sh 400` | Mide el ciclo de contra-tácticas con cientos de partidos por cruce |

## Estructura

```
src/engine/   Lógica pura del juego (sin interfaz): se reutilizará en el servidor online
  match.ts      Motor de partido (simulación por ticks de 2 s, determinista)
  career.ts     Temporada, calendario, economía, tiempo, mercado
  player.ts     Jugadores, medias por puesto, valor, cantera
  tactics.ts    Tácticas y alineación automática
  training.ts   Ejercicios y progreso
  market.ts     Subastas y jugadores libres
  facilities.ts Instalaciones y mejoras con tiempo
src/ui/       Pantallas (React)
src/i18n/     Textos en español e inglés
tests/        Pruebas automáticas
docs/         Arquitectura y hoja de ruta
```

Más detalles en [docs/ARQUITECTURA.md](docs/ARQUITECTURA.md), [docs/ROADMAP.md](docs/ROADMAP.md),
[docs/TACTICAS.md](docs/TACTICAS.md) y [docs/JUEGO_BALANCEADO.md](docs/JUEGO_BALANCEADO.md).
