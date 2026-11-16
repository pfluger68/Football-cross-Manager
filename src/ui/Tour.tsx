/**
 * RECORRIDO GUIADO para los que recién empiezan: va pantalla por pantalla, ilumina dónde está
 * cada cosa y explica qué se hace ahí. Arranca solo al crear la partida y se puede repetir
 * desde "¿Cómo se juega?".
 */
import { useEffect, useLayoutEffect, useState } from 'react';
import { t } from '../i18n';
import { useGame, type Screen } from '../store/game';

interface Step {
  id: string;
  screen: Screen;
  /** elemento a iluminar (data-tour); sin objetivo, el cartel va al centro */
  target?: string;
}

export const TOUR: Step[] = [
  { id: 'welcome', screen: 'home' },
  // Inicio
  { id: 'agenda', screen: 'home', target: 'agenda' },
  { id: 'pending', screen: 'home', target: 'pending' },
  { id: 'next', screen: 'home', target: 'next' },
  { id: 'round', screen: 'home', target: 'round' },
  { id: 'resources', screen: 'home', target: 'resources' },
  { id: 'news', screen: 'home', target: 'news' },
  // Plantel
  { id: 'squad', screen: 'squad', target: 'nav-squad' },
  { id: 'squadTable', screen: 'squad', target: 'squad-table' },
  { id: 'youth', screen: 'squad', target: 'squad-switch' },
  // Tácticas
  { id: 'tactics', screen: 'tactics', target: 'nav-tactics' },
  { id: 'prep', screen: 'tactics', target: 'prep' },
  { id: 'autopick', screen: 'tactics', target: 'autopick' },
  { id: 'pitch', screen: 'tactics', target: 'pitch' },
  { id: 'controls', screen: 'tactics', target: 'tactic-controls' },
  // Entrenar
  { id: 'training', screen: 'training', target: 'nav-training' },
  { id: 'drills', screen: 'training', target: 'drills' },
  { id: 'trainPlayers', screen: 'training', target: 'train-players' },
  // Liga
  { id: 'league', screen: 'league', target: 'nav-league' },
  { id: 'comps', screen: 'league', target: 'comps' },
  { id: 'leagueTabs', screen: 'league', target: 'league-tabs' },
  // Mercado
  { id: 'market', screen: 'market', target: 'nav-market' },
  { id: 'marketTabs', screen: 'market', target: 'market-tabs' },
  { id: 'auction', screen: 'market', target: 'auction' },
  // Club y finanzas
  { id: 'club', screen: 'club', target: 'nav-club' },
  { id: 'facilities', screen: 'club', target: 'facilities' },
  { id: 'money', screen: 'finance', target: 'money' },
  { id: 'sponsors', screen: 'finance', target: 'sponsors' },
  { id: 'settings', screen: 'home', target: 'settings' },
  // para disfrutar
  { id: 'academy', screen: 'home', target: 'academy' },
  { id: 'friends', screen: 'home', target: 'friends' },
  { id: 'end', screen: 'home' },
];

/** El elemento visible con ese data-tour (en el celular, la barra de abajo; en la compu, la lateral). */
function findTarget(id: string): HTMLElement | null {
  const all = document.querySelectorAll<HTMLElement>(`[data-tour="${id}"]`);
  for (const el of all) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) return el;
  }
  return null;
}

export function startTour() {
  useGame.setState({ tour: 0 });
}

export function Tour() {
  const step = useGame((s) => s.tour);
  const go = useGame((s) => s.go);
  const startPractice = useGame((s) => s.startPractice);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const st = step === null ? null : TOUR[step];

  // ir a la pantalla del paso
  useEffect(() => {
    if (st && useGame.getState().screen !== st.screen) go(st.screen);
  }, [st, go]);

  // seguir al elemento iluminado (puede moverse al hacer scroll o al cambiar el tamaño)
  useLayoutEffect(() => {
    if (!st?.target) {
      setRect(null);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    let scrolled = false;
    const update = () => {
      const el = findTarget(st.target!);
      if (el && !scrolled) {
        scrolled = true;
        // si es más alto que media pantalla, se muestra desde arriba y el cartel va abajo
        const tall = el.getBoundingClientRect().height > window.innerHeight * 0.5;
        el.scrollIntoView({ block: tall ? 'start' : 'center', behavior: 'smooth' });
      }
      setRect(el ? el.getBoundingClientRect() : null);
    };
    update();
    const id = window.setInterval(update, 150);
    window.addEventListener('resize', update);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('resize', update);
    };
  }, [st]);

  if (step === null || !st) return null;
  const close = () => useGame.setState({ tour: null });
  const last = step === TOUR.length - 1;
  const next = () => (last ? close() : useGame.setState({ tour: step + 1 }));
  const back = () => step > 0 && useGame.setState({ tour: step - 1 });
  const pad = 6;
  // el cartel va del lado opuesto al elemento iluminado
  const below = rect ? rect.height > window.innerHeight * 0.5 || rect.top + rect.height / 2 < window.innerHeight / 2 : true;
  return (
    <div className="tour" role="dialog" aria-live="polite">
      {rect ? (
        <div
          className="tour-hole"
          style={{ left: rect.left - pad, top: rect.top - pad, width: rect.width + pad * 2, height: rect.height + pad * 2 }}
        />
      ) : (
        <div className="tour-dim" />
      )}
      <div className={`tour-card card ${rect ? (below ? 'bottom' : 'top') : 'center'}`}>
        <div className="row between" style={{ gap: 8 }}>
          <span className="tiny muted">🧭 {t('tour.title')} · {step + 1} / {TOUR.length}</span>
          {!last && <button className="btn sm ghost" onClick={close}>{t('tour.skip')}</button>}
        </div>
        <h3 style={{ margin: '6px 0 4px' }}>{t(`tour.steps.${st.id}.title`)}</h3>
        <div className="small">{t(`tour.steps.${st.id}.text`)}</div>
        <div className="row wrap" style={{ gap: 8, marginTop: 12, justifyContent: 'flex-end' }}>
          {step > 0 && <button className="btn sm ghost" onClick={back}>← {t('tour.back')}</button>}
          {last && (
            <button className="btn sm accent" onClick={() => { close(); startPractice(); }}>🎓 {t('guide.practice')}</button>
          )}
          <button className="btn sm primary" onClick={next}>{last ? t('tour.done') : `${t('tour.next')} →`}</button>
        </div>
      </div>
    </div>
  );
}
