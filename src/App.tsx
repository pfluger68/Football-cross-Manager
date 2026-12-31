import { EventsScreen } from './ui/Events';
import { backupIfNeeded } from './cloud/backups';
import { pushScore } from './cloud/eventScores';
import { weekPoints } from './engine/eventPoints';
import { eventSeasonOf, eventsActive, eventWeekOf } from './engine/eventsTrack';
import { now } from './engine/career';
import { LiveMini } from './ui/LiveMini';
import { MusicButton } from './ui/MusicControls';
import { bootMusic, music } from './audio/music';
import { CloudConflict } from './ui/CloudConflict';
import { useEffect } from 'react';
import { humanClub, nextRecoveryIn, sync } from './engine/career';
import { money, t } from './i18n';
import { useGame, pullCloud, isDevMode } from './store/game';
import { cloudEnabled } from './cloud/client';
import { Login } from './ui/Login';
import { Club } from './ui/Club';
import { FinanceScreen } from './ui/Finance';
import { ChallengeModal, readChallengeFromUrl } from './ui/Friendly';
import { Crest, Icon, Toasts } from './ui/common';
import { Home } from './ui/Home';
import { AuctionWatchBar, SigningModal, useAuctionWatch } from './ui/AuctionWatch';
import { LiveChallengeModals } from './ui/LiveChallenge';
import { ScreenTip, Tour } from './ui/Tour';
import { usePendingReminder } from './ui/Pending';
import { useOfferAlerts } from './ui/Contracts';
import { FarewellModal } from './ui/Legends';
import { AnnulNotice } from './ui/AnnulNotice';
import { MatchCountdownBar, useMatchAlerts } from './ui/MatchAlert';
import { bootClock, syncClock } from './net/clock';
import { pendingByScreen } from './engine/pending';
import { useNetLink } from './net/challenges';
import { AcademyScreen } from './ui/Academy';
import { League } from './ui/League';
import { Market } from './ui/Market';
import { MatchScreen } from './ui/Match';
import { NewGame } from './ui/NewGame';
import { Report } from './ui/Report';
import { Settings } from './ui/Settings';
import { Squad } from './ui/Squad';
import { TacticsScreen } from './ui/Tactics';
import { Training } from './ui/Training';
import type { Screen } from './store/game';
import { initHistory } from './ui/history';

const NAV: Screen[] = ['home', 'squad', 'tactics', 'training', 'league', 'market', 'club', 'finance', 'settings'];
const MOBILE_NAV: Screen[] = ['home', 'squad', 'tactics', 'training', 'league', 'market', 'club'];

export default function App() {
  // tus subastas siguen vivas (y te avisan) desde cualquier pantalla
  useAuctionWatch();
  // amigos conectados e invitaciones a desafíos en vivo
  useNetLink();
  // recordatorio de pendientes antes de los partidos
  usePendingReminder();
  // ofertas de otros clubes por tus jugadores
  useOfferAlerts();
  // "tu partido comienza en 10 minutos / en 1 minuto"
  useMatchAlerts();
  const game = useGame((s) => s.game);
  const screen = useGame((s) => s.screen);
  const go = useGame((s) => s.go);
  useGame((s) => s.rev);

  const user = useGame((s) => s.user);
  const authReady = useGame((s) => s.authReady);
  const offline = useGame((s) => s.offline);

  useEffect(() => {
    // hora real: hasta confirmarla con el servidor no se juegan partidos de hora fija
    bootClock();
    bootMusic();
    useGame.getState().load();
    useGame.getState().initAuth();
    void syncClock().then(() => {
      const st = useGame.getState();
      if (st.game) st.mutate((g) => sync(g), true);
    });
    const clockId = window.setInterval(() => void syncClock(), 10 * 60_000);
    // ¿se abrió un link de desafío?
    const ct = readChallengeFromUrl();
    if (ct) useGame.getState().setPendingChallenge(ct);
    return () => window.clearInterval(clockId);
  }, []);

  // reloj: cada 30 s sincroniza (mejoras, subastas, partidos de hora fija) y, en cuanto
  // toca un punto de recuperación de condición, lo aplica (se ve en vivo en las barras)
  useEffect(() => {
    let last = Date.now();
    const id = window.setInterval(() => {
      const st = useGame.getState();
      if (!st.game || st.live) return;
      if (Date.now() - last >= 30_000 || nextRecoveryIn(st.game) <= 0) {
        last = Date.now();
        st.mutate((g) => sync(g), true);
      }
    }, 2_000);
    return () => window.clearInterval(id);
  }, []);

  // el partido que se juega sin mirar sigue avanzando (al mismo ritmo que la transmisión)
  useEffect(() => {
    let last = Date.now();
    const id = window.setInterval(() => {
      const now = Date.now();
      useGame.getState().awayTick(Math.min(60, (now - last) / 1000));
      last = now;
    }, 500);
    return () => window.clearInterval(id);
  }, []);

  // copia de seguridad del día (en el dispositivo y, con cuenta, en la nube)
  useEffect(() => {
    const run = () => {
      const st = useGame.getState();
      if (st.game && !isDevMode()) void backupIfNeeded(st.game, st.user?.id);
    };
    const first = window.setTimeout(run, 15_000);
    const id = window.setInterval(run, 10 * 60_000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(id);
    };
  }, []);

  // eventos: tu puntaje de la semana sube al ranking de amigos y global (si cambió)
  useEffect(() => {
    const run = () => {
      const st = useGame.getState();
      const g = st.game;
      if (!g || !st.user || isDevMode()) return;
      const tNow = now(g);
      if (!eventsActive(tNow)) return;
      const { event, points } = weekPoints(g, tNow);
      void pushScore(st.user.id, eventSeasonOf(tNow), eventWeekOf(tNow), event, points, g.clubs[g.humanClubId]?.name ?? '', g.managerName).catch(() => {});
    };
    const id = window.setInterval(run, 120_000);
    const first = window.setTimeout(run, 20_000);
    return () => {
      window.clearInterval(id);
      window.clearTimeout(first);
    };
  }, []);

  // durante los partidos, la música más bajita
  useEffect(() => music.setQuiet(screen === 'match'), [screen]);
  useEffect(() => initHistory(), []);

  // otro dispositivo (celular/PC) pudo haber jugado: se revisa la nube al volver a la
  // pestaña y cada minuto
  useEffect(() => {
    const check = () => {
      if (document.visibilityState === 'visible') void pullCloud();
    };
    document.addEventListener('visibilitychange', check);
    window.addEventListener('focus', check);
    const id = window.setInterval(check, 60_000);
    return () => {
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('focus', check);
      window.clearInterval(id);
    };
  }, []);

  if (cloudEnabled && !authReady) {
    return <div className="newgame muted">{t('auth.loading')}</div>;
  }

  if (cloudEnabled && !user && !offline) {
    return (
      <>
        <Login />
        <Toasts />
      </>
    );
  }

  if (!game) {
    return (
      <>
        <NewGame />
        <Toasts />
      </>
    );
  }

  if (screen === 'match') {
    return (
      <>
        <MatchScreen />
        <Toasts />
      </>
    );
  }

  const club = humanClub(game);
  const pend = pendingByScreen(game);
  const body = (() => {
    switch (screen) {
      case 'squad': return <Squad />;
      case 'tactics': return <TacticsScreen />;
      case 'training': return <Training />;
      case 'league': return <League />;
      case 'market': return <Market />;
      case 'club': return <Club />;
      case 'finance': return <FinanceScreen />;
      case 'academy': return <AcademyScreen />;
      case 'events': return <EventsScreen />;
      case 'settings': return <Settings />;
      case 'report': return <Report />;
      default: return <Home />;
    }
  })();

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-logo">FC</div>
          <div className="brand-name">FOOTBALL CROSS<br />MANAGER</div>
        </div>
        {NAV.map((n) => (
          <button key={n} data-tour={`nav-${n}`} className={`nav-btn ${screen === n ? 'active' : ''}`} onClick={() => go(n)}>
            <Icon name={n} />
            {t(`nav.${n}`)}
            {!!pend[n] && <span className="nav-badge">{pend[n]}</span>}
          </button>
        ))}
      </aside>
      <main className="main">
        <div className="topbar">
          <div className="row" style={{ minWidth: 0 }}>
            <Crest c={club} size={30} />
            <div style={{ minWidth: 0 }}>
              <div className="ellipsis" style={{ fontWeight: 800 }}>
                {club.name}
                {game.academy?.master ? <span className="title-chip">🧠 {t('academy.masterTitle')}</span> : game.academy?.cup ? <span className="title-chip">🏆 {t('academy.strategistTitle')}</span> : null}
              </div>
              <div className="tiny muted">
                {t('common.season', { n: game.season })} · {t('league.division', { n: game.leagueLevel })} · {t('common.day', { n: Math.min(game.day + 1, 28) })}
              </div>
            </div>
          </div>
          <div className="row">
            <button className="chip money" data-tour="money" style={{ cursor: 'pointer' }} onClick={() => go('finance')} title={t('nav.finance')}>💰 {money(club.money)}{!!pend.finance && <span className="nav-badge">{pend.finance}</span>}</button>
            <MusicButton />
            <button className="btn sm ghost" data-tour="settings" onClick={() => go('settings')} aria-label={t('nav.settings')}>
              <Icon name="settings" className="nav-ico" />
            </button>
          </div>
        </div>
        <LiveMini />
        <MatchCountdownBar />
        <AuctionWatchBar />
        {body}
      </main>
      <nav className="bottom-nav">
        {MOBILE_NAV.map((n) => (
          <button key={n} data-tour={`nav-${n}`} className={`nav-btn ${screen === n ? 'active' : ''}`} onClick={() => go(n)}>
            <Icon name={n} />
            {t(`nav.${n}`)}
            {!!pend[n] && <span className="nav-badge">{pend[n]}</span>}
          </button>
        ))}
      </nav>
      <ChallengeModal />
      <LiveChallengeModals />
      <CloudConflict />
      <SigningModal />
      <FarewellModal />
      <AnnulNotice />
      <Tour />
      <ScreenTip />
      <Toasts />
    </div>
  );
}
