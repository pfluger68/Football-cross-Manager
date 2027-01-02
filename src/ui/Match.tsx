import { sfx } from '../audio/sfx';
import { SfxButton } from './MusicControls';
import { useEffect, useRef, useState } from 'react';
import { EXHAUSTED_COND, HALF_TICK, subsAllowed, TICKS_PER_MINUTE, type MatchEvent, type MatchSim, type SimPlayer } from '../engine/match';
import { defaultKits, matchKits, readableOn } from '../engine/design';
import { FORMATIONS } from '../engine/formations';
import { drawKitDisc } from './design';
import { shortPlayerName } from '../engine/player';
import type { MatchStats } from '../engine/types';
import { t, tl } from '../i18n';
import { saveLiveSnapshot, useGame } from '../store/game';
import { Bar, Crest, Pos, Seg, Tabs } from './common';
import { TacticsControls } from './TacticsControls';
import { Broadcast, PREV_FRAMES, type Kick, type Pace, type PitchView } from './broadcast';
import { StrategyPanel } from './Strategy';
import { FFBoard } from './FFBoard';
import { controlOf, controls, type OnlineMatch } from '../net/onlineMatch';
import { MatchList } from './RoundCard';
import { siblingMatches } from '../engine/round';

type Renderer3D = { render: (v: PitchView, humanSide: 0 | 1) => void; dispose: () => void };

// ⭐ Jugadas: sólo las de peligro · 📺 TV: todo el partido en 5 min como máximo
const SPEEDS: { v: Pace; label: string }[] = [
  { v: 'hl', label: '⭐' },
  { v: 'tv', label: '📺 TV' },
];

// dimensiones del lienzo (1 px = 10 cm)
const PAD = 26;
/** espera del entretiempo antes de que arranque solo el segundo tiempo */
const HALF_AUTO_MS = 10_000;
const W = 1050;
const H = 680;

export function MatchScreen() {
  const sim = useGame((s) => s.live);
  const game = useGame((s) => s.game)!;
  const finishLive = useGame((s) => s.finishLive);
  const leaveLive = useGame((s) => s.leaveLive);
  const online = useGame((s) => !!s.online);
  const practice = useGame((s) => s.practice);
  const intlLive = useGame((s) => s.intlLiveId);
  const toast = useGame((s) => s.toast);
  const [lastCheer, setLastCheer] = useState(-9999);
  const [cheers, setCheers] = useState(0);
  const [step, setStep] = useState(0);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [mode, setModeRaw] = useState<'2d' | '3d'>(() => {
    try {
      return localStorage.getItem('fcm-view') === '3d' ? '3d' : '2d';
    } catch {
      return '2d';
    }
  });
  // por defecto: ⭐ Jugadas (las de peligro a velocidad para entenderlas y avance rápido entre ellas)
  const [speed, setSpeed] = useState<Pace>('hl');
  const setMode = setModeRaw;
  const box3d = useRef<HTMLDivElement>(null);
  const r3d = useRef<Renderer3D | null>(null);
  const [loading3d, setLoading3d] = useState(false);
  /** se incrementa para volver a armar la vista 3D */
  const [gl, setGl] = useState(0);
  const tv = useRef<Broadcast | null>(null);
  if (sim && (!tv.current || tv.current.sim !== sim)) tv.current = new Broadcast(sim, controls.get(sim) as OnlineMatch | undefined);
  const [paused, setPaused] = useState(false);
  const [halfShown, setHalfShown] = useState(false);
  // entretiempo: el segundo tiempo arranca solo a los pocos segundos (salvo que el mánager pida esperar)
  const halfAuto = useRef<{ at: number; hold: boolean } | null>(null);
  const [, setUi] = useState(0);
  const [tab, setTab] = useState<'feed' | 'stats' | 'changes' | 'others'>('feed');
  const liveFixtureId = useGame((s) => s.liveFixtureId);
  // leyenda de lo que acaba de pasar (gol, atajada, remate, tarjeta, cambio...)
  const [caption, setCaption] = useState<{ text: string; icon: string; minute: number; side: 0 | 1; until: number; goal?: { scorer: string; assist?: string } } | null>(null);
  const seenEv = useRef(0);
  const pausedRef = useRef(paused);
  const speedRef = useRef(speed);
  pausedRef.current = paused;
  speedRef.current = speed;

  const mineIds = new Set(game.clubs[game.humanClubId]?.playerIds ?? []);
  const countMine = (side: 0 | 1) => sim?.teams[side].all.filter((sp) => mineIds.has(sp.p.id)).length ?? 0;
  const humanSide: 0 | 1 = intlLive ? (countMine(0) >= countMine(1) ? 0 : 1) : sim && sim.teams[0].input.clubId === game.humanClubId ? 0 : 1;
  const CHEER_TICKS = 300; // 10 minutos de juego entre alientos
  const cheer = () => {
    if (!sim || sim.finished || sim.tick - lastCheer < CHEER_TICKS) return;
    // el aliento motiva a tus convocados: sube su moral (y con ella su rendimiento)
    for (const tm of sim.teams) for (const sp of tm.all) if (mineIds.has(sp.p.id)) sp.p.morale = Math.min(100, sp.p.morale + 6);
    setLastCheer(sim.tick);
    setCheers((c) => c + 1);
    toast(t('intl.cheered'), 'good');
  };

  useEffect(() => {
    if (!sim) return;
    let raf = 0;
    let last = performance.now();
    let lastUi = 0;
    let lastSave = 0;
    /**
     * Avanza la transmisión con el tiempo real transcurrido (en pasos cortos, así no se saltea nada).
     * Si saliste de la pestaña o se bloqueó la pantalla, el partido sigue corriendo igual que un
     * partido de verdad: al volver, se pone al día.
     */
    const advance = (ts: number) => {
      // (el primer cuadro puede traer una hora apenas anterior: nunca negativo)
      let left = Math.max(0, (ts - last) / 1000);
      last = ts;
      const b = tv.current!;
      while (left > 0) {
        const real = Math.min(0.25, left);
        left -= real;
        const at = ts - left * 1000;
        if (!pausedRef.current && b.update(real, speedRef.current, at) === 'half') {
          pausedRef.current = true;
          setPaused(true);
          setHalfShown(true);
          setTab('changes');
          halfAuto.current = { at: at + HALF_AUTO_MS, hold: false };
        }
        // se cumplió la espera del entretiempo: arranca el segundo tiempo
        if (halfAuto.current && !halfAuto.current.hold && at >= halfAuto.current.at) {
          halfAuto.current = null;
          b.resumeHalf();
          pausedRef.current = false;
          setPaused(false);
        }
        if (b.shown().done) break;
      }
    };
    // con la pestaña oculta el navegador no dibuja: el reloj sigue igual
    const bg = window.setInterval(() => {
      if (document.hidden) advance(performance.now());
    }, 1000);
    const loop = (ts: number) => {
      advance(ts);
      const b = tv.current!;
      const view = b.view();
      if (r3d.current) r3d.current.render(view, humanSide);
      else if (canvas.current) draw(canvas.current, view, humanSide, b.fastForward < 0.35);
      if (ts - lastSave > 2000) {
        lastSave = ts;
        // si se recarga la página, el partido sigue desde acá
        if (!b.shown().done || !sim.finished) saveLiveSnapshot(b.shown().tick);
      }
      if (ts - lastUi > 150) {
        lastUi = ts;
        // leyenda para el evento importante más reciente que ya se mostró
        const sh = b.shown();
        if (sh.events > seenEv.current) {
          // sonidos (si se puso al día de golpe, no suena todo junto); en el avance rápido, sólo lo importante
          const all = sim.events.slice(seenEv.current, sh.events);
          if (all.length <= 6) for (const e of all) if (b.fastForward < 0.3 || LOUD.has(e.type)) sfx.event(e);
          const fresh = all.filter((e) => CAPTION.has(e.type));
          seenEv.current = sh.events;
          const e = fresh[fresh.length - 1];
          if (e) {
            const names = playerNames(sim);
            const isGoal = e.type === 'goal' || e.type === 'penaltyGoal';
            setCaption({
              text: eventText(sim, e, names), icon: ICON[e.type] ?? '', minute: e.minute, side: e.side, until: ts + (isGoal ? 6000 : 3200),
              goal: isGoal ? { scorer: e.playerId ? names.get(e.playerId) ?? '' : '', assist: e.otherId ? names.get(e.otherId) : undefined } : undefined,
            });
          }
        }
        setUi((x) => x + 1);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      window.clearInterval(bg);
    };
  }, [sim, humanSide]);

  // la hinchada de fondo, mientras estás en el partido
  useEffect(() => {
    if (!sim) return;
    sfx.enterMatch();
    return () => sfx.leaveMatch();
  }, [sim]);

  // vista 3D: se carga sólo cuando se elige (three.js pesa bastante)
  useEffect(() => {
    try {
      localStorage.setItem('fcm-view', mode);
    } catch {
      /* sin almacenamiento */
    }
    if (mode !== '3d' || !sim) return;
    let alive = true;
    let r: Renderer3D | null = null;
    setLoading3d(true);
    // se descarga la vista 3D (si falla la conexión, se reintenta una vez)
    const load = () => import('./Match3D');
    load()
      .catch(() => new Promise((ok) => window.setTimeout(ok, 1200)).then(load))
      .then(({ createRenderer3D }) => {
        if (!alive || !box3d.current) return;
        r = createRenderer3D(box3d.current, sim, game.humanClubId, () => {
          // se perdió la placa de video: se vuelve a armar la vista 3D
          if (alive) window.setTimeout(() => setGl((x) => x + 1), 300);
        });
        r3d.current = r;
      })
      .catch((e) => {
        console.error('3D no disponible', e);
        useGame.getState().toast(t('match.no3d'), 'bad');
        setMode('2d');
      })
      .finally(() => setLoading3d(false));
    return () => {
      alive = false;
      r3d.current = null;
      r?.dispose();
    };
  }, [mode, sim, game.humanClubId, gl]);

  if (!sim) return null;
  const [home, away] = sim.teams;
  const b = tv.current!;
  const now = performance.now();
  const shown = b.shown();
  const cap = caption && caption.until > now ? caption : null;
  // los otros partidos de tu fecha, en vivo (sólo en partidos oficiales)
  const others = liveFixtureId && !practice && !intlLive ? siblingMatches(game, liveFixtureId) : [];
  const othersLive = others.filter((m) => m.status === 'live').length;
  const minute = shown.minute;
  const isHalf = paused && halfShown && sim.tick === HALF_TICK && !sim.finished;

  return (
    <div className="main" style={{ maxWidth: 1400 }}>
      {practice && <div className="chip" style={{ marginBottom: 10, color: 'var(--accent3)' }}>🎓 {t('tutorial.badge')}</div>}
      {practice && step >= 0 && (
        <TutorialCard
          step={step}
          onNext={() => {
            const n = step + 1;
            const steps = tl('tutorial.steps').length;
            if (n >= steps) setStep(-1);
            else {
              setStep(n);
              if (n === 2) setTab('feed');
              if (n === 3) setTab('stats');
              if (n === 4 || n === 5) setTab('changes');
            }
          }}
          onSkip={() => setStep(-1)}
        />
      )}
      <div className="card scoreboard" style={{ marginBottom: 12 }}>
        <div className="row" style={{ justifyContent: 'flex-end', minWidth: 0 }}>
          <b className="ellipsis"><span className="sb-full">{home.input.name}</span><span className="sb-short">{home.input.short || home.input.name}</span></b>
          <Crest c={home.input} size={34} />
        </div>
        <div className="center">
          <div className="score">{shown.score[0]} - {shown.score[1]}</div>
          {shown.pens && <div className="tiny warn" style={{ fontWeight: 700 }}>{t('match.pensShort', { a: shown.pens[0], b: shown.pens[1] })}</div>}
          {shown.extra && !shown.done && <span className="chip tiny" style={{ marginBottom: 2 }}>⏱️ {t('match.et')}</span>}
          <span className="minute">{shown.done ? t('match.fulltime') : isHalf ? t('match.halftime') : `${minute}'`}</span>
        </div>
        <div className="row" style={{ minWidth: 0 }}>
          <Crest c={away.input} size={34} />
          <b className="ellipsis"><span className="sb-full">{away.input.name}</span><span className="sb-short">{away.input.short || away.input.name}</span></b>
        </div>
      </div>

      <div className="match-wrap">
        <div className="col">
          <div className="canvas-box" style={{ position: 'relative' }}>
            {mode === '2d' ? <canvas ref={canvas} width={W + PAD * 2} height={H + PAD * 2} /> : <div ref={box3d} className="pitch3d" />}
            {loading3d && <div className="tv-badge" style={{ left: '50%', top: '45%', transform: 'translateX(-50%)' }}>{t('match.loading3d')}</div>}
            {b.replay && <div className="tv-badge replay">⟲ {t('match.replay')}</div>}
            {b.banner && b.banner.until > now && (
              <div className="tv-goal">
                <span>{t('match.goalBanner')}</span>
                <small>{sim.teams[b.banner.side].input.name}</small>
              </div>
            )}
            {speed === 'tv' && !b.replay && !shown.done && shown.danger && <div className="tv-badge danger">🔥 {t('match.danger')}</div>}
            {speed === 'hl' && !b.replay && !shown.done && b.fastForward < 0.1 && <div className="tv-badge danger">⭐ {t('match.highlights')}</div>}
            {speed === 'hl' && !b.replay && !shown.done && b.fastForward > 0.05 && b.fastForward <= 0.35 && (
              <div className="tv-ff" style={{ opacity: Math.min(1, b.fastForward * 2.5) }}>
                <span>⏩ {minute}'</span>
              </div>
            )}
            {speed === 'hl' && !b.replay && !shown.done && b.fastForward > 0.35 && (
              <FFBoard sim={sim} minute={minute} momentum={b.momentum()} humanSide={humanSide} opacity={Math.min(1, (b.fastForward - 0.35) / 0.3)} events={shown.events} />
            )}
            {b.notice && b.notice.until > now && (
              <div className="tv-goal">
                <span>{t(b.notice.key === 'extraTime' ? 'match.extraTimeBanner' : 'match.shootoutBanner')}</span>
              </div>
            )}
            {shown.kicks && <Shootout sim={sim} kicks={shown.kicks} />}
            {cap?.goal && !shown.kicks && (
              <div key={`g${cap.until}`} className="goal-card" style={{ borderLeftColor: cap.side === 0 ? kitsFor(sim).home.primary : kitsFor(sim).away.primary }}>
                <span className="goal-word">⚽ {t('match.goalWord')}</span>
                <b className="goal-name">{cap.goal.scorer}</b>
                <span className="small">
                  {cap.goal.assist ? `${t('match.assistBy', { name: cap.goal.assist })} · ` : ''}{sim.teams[cap.side].input.name} · {cap.minute}'
                </span>
              </div>
            )}
            {cap && !cap.goal && !shown.kicks && !b.replay && !(speed === 'hl' && b.fastForward > 0.35) && (
              <div key={cap.until} className="tv-caption" style={{ borderLeftColor: cap.side === 0 ? kitsFor(sim).home.primary : kitsFor(sim).away.primary }}>
                <span className="m">{cap.minute}'</span>
                <span>{cap.icon}</span>
                <span>{cap.text}</span>
              </div>
            )}
          </div>
          <div className="bar" style={{ height: 4 }}>
            <i style={{ width: `${(shown.tick / shown.endTick) * 100}%`, background: 'var(--grad)' }} />
          </div>
          <div className="row wrap between">
            <div className="row wrap">
              <Seg value={mode} onChange={setMode} options={[{ v: '2d' as const, label: '2D' }, { v: '3d' as const, label: '3D' }]} />
              <Seg value={speed} onChange={setSpeed} options={SPEEDS.map((s) => ({ v: s.v, label: s.v === 'hl' ? `⭐ ${t('match.hlShort')}` : s.label }))} />
              <SfxButton />
              {/* dejar de mirar: el partido sigue en un recuadro arriba (no en la práctica ni en un desafío en vivo) */}
              {!practice && !online && !shown.done && (
                <button className="btn sm" onClick={leaveLive} title={t('liveMini.leaveHint')}>🏠 {t('liveMini.leave')}</button>
              )}
              {/* los partidos no se pausan ni se saltan: sólo se sigue desde el entretiempo */}
              {!shown.done && isHalf && (
                <button
                  className="btn sm"
                  onClick={() => {
                    if (isHalf) {
                      b.resumeHalf();
                      halfAuto.current = null;
                    }
                    setPaused(!paused);
                  }}
                >
                  {paused ? `▶ ${isHalf ? t('match.continueAfter') : t('match.resume')}` : `⏸ ${t('match.pause')}`}
                </button>
              )}
            </div>
            {shown.done && (
              <button className="btn primary" onClick={finishLive}>{practice ? `🏠 ${t('tutorial.backHome')}` : intlLive ? `🌍 ${t('match.continueAfter')}` : `📋 ${t('match.report')}`}</button>
            )}
          </div>
          {isHalf && (
            <div className="card flat small row between wrap" style={{ borderColor: 'var(--accent3)', gap: 8 }}>
              <span>
                ☕ {!intlLive && t('match.halftimeTip')}{' '}
                {halfAuto.current && !halfAuto.current.hold && (
                  <b>{t('match.secondHalfIn', { n: Math.max(0, Math.ceil((halfAuto.current.at - now) / 1000)) })}</b>
                )}
              </span>
              {halfAuto.current && !halfAuto.current.hold && (
                <button className="btn sm ghost" onClick={() => { if (halfAuto.current) halfAuto.current.hold = true; setUi((x) => x + 1); }}>⏸ {t('match.holdHalf')}</button>
              )}
            </div>
          )}
          {!intlLive && !shown.done && (
            <div className="strat-left">
              <StrategyPanel sim={sim} side={humanSide} minute={minute} score={shown.score} onChange={() => setUi((x) => x + 1)} onSubs={() => setTab('changes')} />
            </div>
          )}
          {intlLive && (
            <div className="card flat cheer-box">
              <div className="row between wrap">
                <button className="btn primary lg" disabled={sim.finished || sim.tick - lastCheer < CHEER_TICKS} onClick={cheer}>
                  {t('intl.cheer')} {cheers > 0 && `×${cheers}`}
                </button>
                {!sim.finished && sim.tick - lastCheer < CHEER_TICKS && (
                  <span className="tiny muted">{t('intl.cheerWait', { n: Math.ceil((CHEER_TICKS - (sim.tick - lastCheer)) / TICKS_PER_MINUTE) })}</span>
                )}
              </div>
              <div className="tiny muted" style={{ marginTop: 6 }}>{t('intl.cheerInfo')}</div>
            </div>
          )}
        </div>

        <div className="col match-side">
        {/* en pantallas anchas la estrategia va en la columna derecha, junto a la cancha */}
        {!intlLive && !shown.done && (
          <div className="strat-right">
            <StrategyPanel sim={sim} side={humanSide} minute={minute} score={shown.score} onChange={() => setUi((x) => x + 1)} onSubs={() => setTab('changes')} />
          </div>
        )}
        <div className="card" style={{ padding: 12 }}>
          <Tabs
            value={tab}
            onChange={setTab}
            tabs={[
              { v: 'feed', label: t('match.commentary') },
              { v: 'stats', label: t('match.stats') },
              intlLive ? { v: 'changes' as const, label: t('intl.yourPlayers') } : { v: 'changes' as const, label: t('match.changes') },
              ...(others.length ? [{ v: 'others' as const, label: `${t('match.others')}${othersLive ? ` 🔴${othersLive}` : ''}` }] : []),
            ]}
          />
          {tab === 'feed' && <Feed sim={sim} count={shown.events} />}
          {tab === 'stats' && <StatsView stats={liveStats(sim)} />}
          {tab === 'changes' && !intlLive && <Changes sim={sim} side={humanSide} onChange={() => setUi((x) => x + 1)} />}
          {tab === 'changes' && intlLive && <MyCalledUp sim={sim} mine={mineIds} />}
          {tab === 'others' && <MatchList matches={others} />}
        </div>
        </div>
      </div>
    </div>
  );
}

/** Tanda de penales: remate por remate, con quién patea y si fue gol. */
function Shootout({ sim, kicks }: { sim: MatchSim; kicks: Kick[] }) {
  const names = playerNames(sim);
  const last = kicks[kicks.length - 1];
  const rounds = Math.max(5, Math.ceil(kicks.length / 2));
  return (
    <div className="shootout">
      <b className="small">{t('match.shootoutBanner')}</b>
      {([0, 1] as const).map((side) => {
        const mine = kicks.filter((k) => k.side === side);
        return (
          <div key={side} className="row" style={{ gap: 8 }}>
            <span className="ellipsis small" style={{ width: 120 }}>{sim.teams[side].input.short || sim.teams[side].input.name}</span>
            <span className="row" style={{ gap: 4 }}>
              {Array.from({ length: rounds }, (_, i) => (
                <span key={i} className={`kick ${mine[i] ? (mine[i].ok ? 'ok' : 'no') : ''}`}>{mine[i] ? (mine[i].ok ? '⚽' : '✖') : ''}</span>
              ))}
            </span>
            <b>{mine.filter((k) => k.ok).length}</b>
          </div>
        );
      })}
      {last && (
        <div className="tiny" style={{ marginTop: 4 }}>
          {last.ok ? '✅' : '❌'} {last.playerId ? names.get(last.playerId) : ''}
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ relato

export function eventText(sim: { teams: MatchSim['teams'] }, e: MatchEvent, allPlayers: Map<string, string>): string {
  const team = sim.teams[e.side].input.name;
  const player = e.playerId ? allPlayers.get(e.playerId) ?? '' : '';
  const other = e.otherId ? allPlayers.get(e.otherId) ?? '' : '';
  const score = e.score ? `(${e.score[0]}-${e.score[1]})` : '';
  const key = e.type === 'goal' && e.otherId ? 'goalAssist' : e.type;
  return t(`match.ev.${key}`, { player, other, team, score, m: e.minute });
}

function playerNames(sim: MatchSim): Map<string, string> {
  const m = new Map<string, string>();
  for (const team of sim.teams) for (const sp of team.all) m.set(sp.p.id, shortPlayerName(sp.p));
  return m;
}

/** Eventos que merecen una leyenda sobre la cancha. */
const CAPTION = new Set<MatchEvent['type']>(['goal', 'penaltyGoal', 'penaltyMiss', 'save', 'miss', 'blocked', 'bigChanceMiss', 'woodwork', 'red', 'secondYellow', 'yellow', 'injury', 'sub', 'tactics', 'counter', 'pressBroken', 'corner']);

const ICON: Partial<Record<MatchEvent['type'], string>> = {
  goal: '⚽', penaltyGoal: '⚽', penaltyMiss: '❌', save: '🧤', miss: '↗️', blocked: '🛡️', bigChanceMiss: '😱', woodwork: '🪵',
  yellow: '🟨', secondYellow: '🟥', red: '🟥', injury: '🩹', sub: '🔄', halftime: '⏸️', fulltime: '🏁', offside: '🚩',
  pressBroken: '💨', counter: '⚡', tactics: '📋', kickoff: '🟢', corner: '⛳',
  extraTime: '⏱️', extraHalf: '⏱️', shootout: '🎯', shootGoal: '✅', shootMiss: '❌',
};

/** Lo que suena aunque la transmisión esté en avance rápido. */
const LOUD = new Set(['kickoff', 'goal', 'penaltyGoal', 'halftime', 'fulltime', 'extraTime', 'red', 'secondYellow', 'shootGoal']);

function Feed({ sim, count }: { sim: MatchSim; count: number }) {
  const names = playerNames(sim);
  // el relato acompaña lo que se está mostrando (no adelanta goles)
  const evs = sim.events.slice(0, count).filter((e) => e.type !== 'foul').reverse();
  return (
    <div className="feed">
      {evs.map((e, i) => (
        <div
          key={count - i}
          className={`feed-item ${e.type === 'goal' || e.type === 'penaltyGoal' ? 'goal' : e.type === 'yellow' ? 'card' : e.type === 'red' || e.type === 'secondYellow' ? 'red' : ''}`}
        >
          <span className="m">{e.minute}'</span>
          <span>{ICON[e.type]}</span>
          <span style={{ borderLeft: `3px solid ${e.side === 0 ? kitsFor(sim).home.primary : kitsFor(sim).away.primary}`, paddingLeft: 8 }}>{eventText(sim, e, names)}</span>
        </div>
      ))}
    </div>
  );
}

// ------------------------------------------------------------------ estadísticas

function liveStats(sim: MatchSim): MatchStats {
  const s = sim.stats;
  if (sim.finished) return s;
  const tot = s.possession[0] + s.possession[1] || 1;
  const p0 = Math.round((s.possession[0] / tot) * 100);
  return { ...s, possession: [p0, 100 - p0], xg: [Math.round(s.xg[0] * 100) / 100, Math.round(s.xg[1] * 100) / 100] };
}

export function StatsView({ stats }: { stats: MatchStats }) {
  const keys: (keyof MatchStats)[] = ['possession', 'shots', 'shotsOnTarget', 'xg', 'passes', 'passAcc', 'tackles', 'fouls', 'corners', 'offsides', 'yellow', 'red'];
  return (
    <div>
      {keys.map((k) => {
        let [a, b] = stats[k];
        let suffix = '';
        if (k === 'passAcc') {
          a = stats.passes[0] ? Math.round((stats.passAcc[0] / stats.passes[0]) * 100) : 0;
          b = stats.passes[1] ? Math.round((stats.passAcc[1] / stats.passes[1]) * 100) : 0;
          suffix = '%';
        }
        if (k === 'possession') suffix = '%';
        const tot = a + b || 1;
        return (
          <div key={k}>
            <div className="lbl tiny muted center">{t(`match.statNames.${k}`)}</div>
            <div className="stat-row">
              <b>{a}{suffix}</b>
              <div className="dual">
                <i style={{ width: `${(a / tot) * 100}%`, background: 'var(--accent)' }} />
                <i style={{ width: `${(b / tot) * 100}%`, background: 'var(--accent2)' }} />
              </div>
              <b className="right">{b}{suffix}</b>
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ------------------------------------------------------------------ cambios

function Changes({ sim, side, onChange }: { sim: MatchSim; side: 0 | 1; onChange: () => void }) {
  const team = sim.teams[side];
  const [out, setOut] = useState<string | null>(null);
  const toast = useGame((s) => s.toast);
  const formation = FORMATIONS[team.tactics.formation];
  const onPitch = team.slots.filter((s): s is SimPlayer => !!s);
  const bench = team.bench.filter((b) => !b.onPitch && b.minutesOut < 0);
  const disabled = sim.finished || team.subsUsed >= subsAllowed(team.input);

  return (
    <div className="col" style={{ gap: 12 }}>
      <div className="tiny muted">{t('match.subsLeft', { n: subsAllowed(team.input) - team.subsUsed })}</div>
      <div>
        <h3 style={{ marginBottom: 6 }}>{out ? t('match.selectIn') : t('match.selectOut')}</h3>
        <div className="col" style={{ gap: 2, maxHeight: 260, overflowY: 'auto' }}>
          {(out ? bench : onPitch).map((sp) => (
            <div
              key={sp.p.id}
              className={`list-player ${out === sp.p.id ? 'sel' : ''}`}
              style={{ opacity: disabled ? 0.5 : 1 }}
              onClick={() => {
                if (disabled) return;
                if (!out) return setOut(sp.p.id);
                if (controlOf(sim).substitute(side, out, sp.p.id)) onChange();
                else toast(t(team.subsUsed >= subsAllowed(team.input) ? 'match.subNoneLeft' : 'match.subFailed'), 'bad');
                setOut(null);
              }}
            >
              <Pos p={out ? sp.p.position : formation[sp.slot]?.pos ?? sp.p.position} />
              <span className="grow ellipsis small" style={{ fontWeight: 600 }}>
                {sp.p.shirt}. {shortPlayerName(sp.p)} {sp.yellow > 0 && '🟨'} {sp.injured && '🩹'}
                {sp.cond < EXHAUSTED_COND && <span className="tired-badge">😵 {t('training.exhausted')}</span>}
              </span>
              {!out && <span className="tiny muted">{sp.rating.toFixed(1)}</span>}
              <div style={{ width: 56 }}>
                <Bar v={sp.cond} />
              </div>
            </div>
          ))}
        </div>
        {out && <button className="btn sm ghost" style={{ marginTop: 6 }} onClick={() => setOut(null)}>{t('common.cancel')}</button>}
      </div>
      <TacticsControls
        compact
        value={team.tactics}
        onChange={(tc) => {
          if (sim.finished) return;
          controlOf(sim).setTactics(side, tc);
          onChange();
        }}
      />
    </div>
  );
}

// ------------------------------------------------------------------ dibujo de la cancha

const kitCache = new WeakMap<MatchSim, ReturnType<typeof matchKits>>();
function kitsFor(sim: MatchSim) {
  let k = kitCache.get(sim);
  if (!k) {
    const [h, a] = sim.teams;
    k = matchKits(h.input.kits ?? defaultKits(h.input.colors), a.input.kits ?? defaultKits(a.input.colors));
    kitCache.set(sim, k);
  }
  return k;
}

/** Estela de la pelota (últimas posiciones dibujadas), para seguir pases y centros. */
const trails = new WeakMap<MatchSim, { cut: number; replay: boolean; pts: [number, number][] }>();

/** Cancha (fija): se dibuja una sola vez y después se copia en cada cuadro. */
let pitchLayer: HTMLCanvasElement | null = null;
function pitchCanvas(w: number, h: number): HTMLCanvasElement {
  if (pitchLayer && pitchLayer.width === w && pitchLayer.height === h) return pitchLayer;
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext('2d')!;
  const X = (x: number) => PAD + x * W;
  const Y = (y: number) => PAD + y * H;
  const m = W / 105;
  ctx.fillStyle = '#185f31';
  ctx.fillRect(0, 0, w, h);
  // franjas del corte (a lo largo) y damero suave (a lo ancho)
  for (let i = 0; i < 14; i++) {
    ctx.fillStyle = i % 2 ? '#1e7c3f' : '#1a7139';
    ctx.fillRect(PAD + (i * W) / 14, PAD, W / 14 + 1, H);
  }
  for (let j = 0; j < 8; j += 2) {
    ctx.fillStyle = 'rgba(255,255,255,0.03)';
    ctx.fillRect(PAD, PAD + (j * H) / 8, W, H / 8);
  }
  // briznas de pasto
  for (let i = 0; i < 9000; i++) {
    const l = Math.random();
    ctx.fillStyle = l < 0.5 ? 'rgba(10,50,20,0.16)' : 'rgba(120,200,120,0.08)';
    ctx.fillRect(Math.random() * w, Math.random() * h, 1.5, 2.5);
  }
  // pasto gastado frente a los arcos
  for (const gx of [0, 1]) {
    const cx = X(gx) + (gx ? -4 : 4) * m;
    const g = ctx.createRadialGradient(cx, Y(0.5), 0, cx, Y(0.5), 7 * m);
    g.addColorStop(0, 'rgba(130,120,60,0.28)');
    g.addColorStop(1, 'rgba(130,120,60,0)');
    ctx.fillStyle = g;
    ctx.fillRect(cx - 7 * m, Y(0.5) - 7 * m, 14 * m, 14 * m);
  }
  // líneas
  ctx.strokeStyle = 'rgba(255,255,255,0.82)';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(PAD, PAD, W, H);
  ctx.beginPath();
  ctx.moveTo(X(0.5), PAD);
  ctx.lineTo(X(0.5), PAD + H);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(X(0.5), Y(0.5), 9.15 * m, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath();
  ctx.arc(X(0.5), Y(0.5), 3, 0, Math.PI * 2);
  ctx.fill();
  // arcos de los córners
  for (const [cx, cy, a0] of [[PAD, PAD, 0], [PAD + W, PAD, Math.PI / 2], [PAD + W, PAD + H, Math.PI], [PAD, PAD + H, -Math.PI / 2]] as const) {
    ctx.beginPath();
    ctx.arc(cx, cy, 1 * m, a0, a0 + Math.PI / 2);
    ctx.stroke();
  }
  for (const side of [0, 1]) {
    const x0 = side === 0 ? PAD : PAD + W;
    const dir = side === 0 ? 1 : -1;
    const box = (len: number, wid: number) => {
      ctx.strokeRect(dir > 0 ? x0 : x0 - len * m, Y(0.5) - (wid / 2) * m, len * m, wid * m);
    };
    box(16.5, 40.3);
    box(5.5, 18.3);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.arc(x0 + dir * 11 * m, Y(0.5), 3, 0, Math.PI * 2);
    ctx.fill();
    // la medialuna del área
    ctx.beginPath();
    const a = Math.acos(5.5 / 9.15);
    if (dir > 0) ctx.arc(x0 + 11 * m, Y(0.5), 9.15 * m, -a, a);
    else ctx.arc(x0 - 11 * m, Y(0.5), 9.15 * m, Math.PI - a, Math.PI + a);
    ctx.stroke();
  }
  // luz de estadio: centro más iluminado
  const vg = ctx.createRadialGradient(w / 2, h / 2, h * 0.25, w / 2, h / 2, w * 0.6);
  vg.addColorStop(0, 'rgba(255,255,255,0.04)');
  vg.addColorStop(1, 'rgba(0,0,0,0.25)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, w, h);
  pitchLayer = cv;
  return cv;
}

/** Arco visto de arriba: red con profundidad (se infla si entra la pelota) y los palos. */
function drawGoal(ctx: CanvasRenderingContext2D, side: 0 | 1, ball: [number, number, number]) {
  const m = W / 105;
  const x0 = side === 0 ? PAD : PAD + W;
  const dir = side === 0 ? -1 : 1;
  const top = PAD + 0.5 * H - 3.66 * m;
  const bot = PAD + 0.5 * H + 3.66 * m;
  const depth = 2.2 * m;
  // ¿la pelota está adentro? la red se infla en ese punto
  const bxp = PAD + ball[0] * W;
  const byp = PAD + ball[1] * H;
  const inside = (side === 0 ? bxp < x0 : bxp > x0) && byp > top && byp < bot;
  const bulge = inside ? 0.9 * m : 0;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x0, top);
  ctx.lineTo(x0 + dir * depth, top + 0.6 * m);
  if (bulge) ctx.quadraticCurveTo(x0 + dir * (depth + bulge * 2), byp, x0 + dir * depth, bot - 0.6 * m);
  else ctx.lineTo(x0 + dir * depth, bot - 0.6 * m);
  ctx.lineTo(x0, bot);
  ctx.closePath();
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fill();
  ctx.clip();
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 1;
  const step = 0.45 * m;
  ctx.beginPath();
  for (let y = top; y <= bot; y += step) {
    ctx.moveTo(x0, y);
    ctx.lineTo(x0 + dir * (depth + bulge * 2), y);
  }
  for (let d = 0; d <= depth + bulge * 2; d += step) {
    ctx.moveTo(x0 + dir * d, top);
    ctx.lineTo(x0 + dir * d, bot);
  }
  ctx.stroke();
  ctx.restore();
  // palos y travesaño (vistos de arriba)
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x0, top);
  ctx.lineTo(x0, bot);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  for (const y of [top, bot]) {
    ctx.beginPath();
    ctx.arc(x0, y, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Pelota de fútbol vista de arriba: gajos que giran según lo que rueda. */
function drawBall(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, rot: number) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.clip();
  ctx.fillStyle = '#111827';
  // un pentágono al centro (que se desplaza al rodar) y cinco alrededor
  const pent = (cx: number, cy: number, pr: number, a: number) => {
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const t = a + (i * Math.PI * 2) / 5;
      const px = cx + Math.cos(t) * pr;
      const py = cy + Math.sin(t) * pr;
      if (i) ctx.lineTo(px, py);
      else ctx.moveTo(px, py);
    }
    ctx.fill();
  };
  const off = Math.sin(rot) * r * 0.35;
  pent(x + off, y, r * 0.36, rot);
  for (let i = 0; i < 5; i++) {
    const t = rot + (i * Math.PI * 2) / 5 + Math.PI / 5;
    pent(x + off + Math.cos(t) * r * 0.95, y + Math.sin(t) * r * 0.95, r * 0.3, t);
  }
  ctx.restore();
  // brillo de la luz
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, 0, x, y, r);
  g.addColorStop(0, 'rgba(255,255,255,0.55)');
  g.addColorStop(0.5, 'rgba(255,255,255,0)');
  g.addColorStop(1, 'rgba(0,0,0,0.25)');
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(0,0,0,0.6)';
  ctx.stroke();
}

/** Lo que va girando la pelota y hacia dónde mira cada jugador (entre cuadros). */
const ballSpin = new WeakMap<MatchSim, { x: number; y: number; rot: number }>();
const facing = new WeakMap<SimPlayer, number>();

function draw(c: HTMLCanvasElement, view: PitchView, humanSide: 0 | 1, showTrail = true) {
  const sim = view.sim;
  const ctx = c.getContext('2d');
  if (!ctx) return;
  const X = (x: number) => PAD + x * W;
  const Y = (y: number) => PAD + y * H;
  const m = W / 105; // px por metro
  // en pantallas chicas los jugadores se dibujan más grandes para que se vean
  const scale = c.clientWidth ? c.width / c.clientWidth : 1;
  const R = Math.min(24, Math.max(12, 8 * scale));

  // cancha (capa fija), arcos con red y banderines
  ctx.drawImage(pitchCanvas(c.width, c.height), 0, 0);
  drawGoal(ctx, 0, view.ball);
  drawGoal(ctx, 1, view.ball);
  const flagT = performance.now() / 300;
  for (const [fx, fy] of [[PAD, PAD], [PAD + W, PAD], [PAD, PAD + H], [PAD + W, PAD + H]]) {
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(fx, fy, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#facc15';
    const wave = Math.sin(flagT + fx) * 2;
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.lineTo(fx + (fx > PAD + W / 2 ? -1 : 1) * 12, fy - 5 + wave);
    ctx.lineTo(fx, fy - 9);
    ctx.fill();
  }
  void m;

  // jugadores (con la camiseta que corresponde: titular o suplente según el rival)
  const kits = kitsFor(sim);
  for (const team of sim.teams) {
    const formation = FORMATIONS[team.tactics.formation];
    for (const sp of team.slots) {
      if (!sp) continue;
      const at = view.pos(sp);
      if (!at) continue;
      const x = X(at[0]);
      const y = Y(at[1]);
      const isGK = formation[sp.slot]?.pos === 'GK';
      const kit = team.side === 0 ? (isGK ? kits.homeGk : kits.home) : isGK ? kits.awayGk : kits.away;
      // hacia dónde mira: hacia donde corre o, si está quieto, hacia la pelota
      const pv = view.prev(sp) ?? at;
      const mx = (at[0] - pv[0]) * 105;
      const my = (at[1] - pv[1]) * 68;
      let face = facing.get(sp) ?? (team.side === 0 ? 0 : Math.PI);
      const want = Math.hypot(mx, my) / PREV_FRAMES > 0.3 ? Math.atan2(my, mx) : Math.atan2(view.ball[1] * 68 - at[1] * 68, view.ball[0] * 105 - at[0] * 105);
      let dA = want - face;
      while (dA > Math.PI) dA -= Math.PI * 2;
      while (dA < -Math.PI) dA += Math.PI * 2;
      face += dA * 0.2;
      facing.set(sp, face);
      // sombra (más larga hacia un costado, como con las luces del estadio)
      ctx.beginPath();
      ctx.ellipse(x + 3, y + 4, R * 1.05, R * 0.85, 0.5, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.fill();
      // flechita de dirección por fuera del círculo
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(face) * (R + 6), y + Math.sin(face) * (R + 6));
      ctx.lineTo(x + Math.cos(face + 0.5) * (R + 0.5), y + Math.sin(face + 0.5) * (R + 0.5));
      ctx.lineTo(x + Math.cos(face - 0.5) * (R + 0.5), y + Math.sin(face - 0.5) * (R + 0.5));
      ctx.closePath();
      ctx.fillStyle = team.side === humanSide ? '#22d3ee' : 'rgba(255,255,255,0.85)';
      ctx.fill();
      drawKitDisc(ctx, x, y, R, kit, view.holder === sp);
      ctx.font = `bold ${Math.round(R)}px Inter, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      // contorno para que el número se lea sobre rayas o colores parecidos
      ctx.lineWidth = Math.max(2.5, R / (kit.pattern === 'plain' ? 5 : 3.2));
      ctx.lineJoin = 'round';
      ctx.strokeStyle = readableOn(kit.number) === '#111827' ? 'rgba(0,0,0,0.85)' : 'rgba(255,255,255,0.85)';
      ctx.strokeText(String(sp.p.shirt), x, y + 0.5);
      ctx.fillStyle = kit.number;
      ctx.fillText(String(sp.p.shirt), x, y + 0.5);
      // nombre del poseedor y de los nuestros con poca condición
      if (view.holder === sp) {
        ctx.font = `bold ${Math.round(R * 1.1)}px Inter, sans-serif`;
        ctx.fillStyle = 'rgba(0,0,0,0.6)';
        const name = sp.p.lastName;
        const w = ctx.measureText(name).width + 10;
        ctx.fillRect(x - w / 2, y - R - 24, w, R * 1.5);
        ctx.fillStyle = '#fff';
        ctx.fillText(name, x, y - R - 24 + R * 0.75);
      }
      if (team.side === humanSide && sp.cond < 55) {
        // naranja: cansado · rojo con aro: agotado (rinde mucho menos y se puede lesionar)
        const exhausted = sp.cond < EXHAUSTED_COND;
        ctx.fillStyle = exhausted ? '#ff4d6d' : '#fb923c';
        ctx.beginPath();
        ctx.arc(x + R * 0.8, y - R * 0.8, R / 3, 0, Math.PI * 2);
        ctx.fill();
        if (exhausted) {
          ctx.beginPath();
          ctx.arc(x, y, R + 4 + Math.sin(performance.now() / 180) * 1.5, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(255, 77, 109, 0.85)';
          ctx.lineWidth = 2;
          ctx.stroke();
        }
      }
    }
  }

  // pelota
  // vista de arriba: la pelota alta se ve más grande y su sombra se separa
  const bx = X(view.ball[0]);
  const by = Y(view.ball[1]);
  let tr = trails.get(sim);
  if (!tr || tr.cut !== view.cut || tr.replay !== view.replay) {
    tr = { cut: view.cut, replay: view.replay, pts: [] };
    trails.set(sim, tr);
  }
  const lastPt = tr.pts[tr.pts.length - 1];
  if (!lastPt || Math.hypot(lastPt[0] - bx, lastPt[1] - by) > 1.5) tr.pts.push([bx, by]);
  if (tr.pts.length > 26) tr.pts.shift();
  if (!showTrail) tr.pts = tr.pts.slice(-2);
  if (showTrail && tr.pts.length > 2) {
    ctx.lineCap = 'round';
    for (let i = 1; i < tr.pts.length; i++) {
      const a = i / tr.pts.length;
      ctx.beginPath();
      ctx.moveTo(tr.pts[i - 1][0], tr.pts[i - 1][1]);
      ctx.lineTo(tr.pts[i][0], tr.pts[i][1]);
      ctx.strokeStyle = `rgba(255,255,255,${(a * 0.55).toFixed(3)})`;
      ctx.lineWidth = 1 + a * 3;
      ctx.stroke();
    }
  }
  const hgt = view.ball[2];
  ctx.beginPath();
  const BR = (R / 2) * (1 + hgt / 14);
  ctx.arc(bx + 2 + hgt * 1.6, by + 3 + hgt * 2.2, R / 2, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fill();
  let spin = ballSpin.get(sim);
  if (!spin) {
    spin = { x: bx, y: by, rot: 0 };
    ballSpin.set(sim, spin);
  }
  const rolled = Math.hypot(bx - spin.x, by - spin.y);
  if (rolled < 200) spin.rot += rolled / Math.max(4, BR);
  spin.x = bx;
  spin.y = by;
  drawBall(ctx, bx, by, BR, spin.rot);
}

function TutorialCard({ step, onNext, onSkip }: { step: number; onNext: () => void; onSkip: () => void }) {
  const steps = tl('tutorial.steps');
  return (
    <div className="card tutorial" role="dialog" aria-live="polite">
      <div className="row between">
        <span className="tiny muted">{step + 1} / {steps.length}</span>
        <button className="btn sm ghost" onClick={onSkip}>{t('tutorial.skip')}</button>
      </div>
      <div style={{ margin: '6px 0 10px' }}>{steps[step]}</div>
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button className="btn primary sm" onClick={onNext}>{step + 1 >= steps.length ? t('tutorial.done') : `${t('tutorial.next')} →`}</button>
      </div>
    </div>
  );
}

/** Tus jugadores en un partido de selecciones (sólo para seguirlos). */
function MyCalledUp({ sim, mine }: { sim: MatchSim; mine: Set<string> }) {
  const list = sim.teams.flatMap((tm) => tm.all.filter((sp) => mine.has(sp.p.id)).map((sp) => ({ sp, team: tm.input.name })));
  return (
    <div className="col" style={{ gap: 4 }}>
      {list.map(({ sp, team }) => (
        <div key={sp.p.id} className="list-player">
          <Pos p={sp.p.position} />
          <span className="grow ellipsis small" style={{ fontWeight: 600 }}>
            {shortPlayerName(sp.p)} <span className="muted tiny">· {team}</span> {sp.goals > 0 && '⚽'.repeat(sp.goals)}
          </span>
          <span className="tiny muted">{sp.onPitch ? sp.rating.toFixed(1) : sp.minutesIn < 0 ? '🪑' : '—'}</span>
          <div style={{ width: 56 }}>
            <Bar v={sp.cond} />
          </div>
          <span className="tiny" title="moral">💪 {Math.round(sp.p.morale)}</span>
        </div>
      ))}
    </div>
  );
}
