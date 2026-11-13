import { useState } from 'react';
import { ACADEMY, academy, academyUnlocked, rivalTactics, suggestedPlan, totalStars, type AcademyRival } from '../engine/academy';
import { humanClub } from '../engine/career';
import type { Tactics } from '../engine/types';
import { t, tl } from '../i18n';
import { useGame, useGameState } from '../store/game';

export const rivalName = (r: AcademyRival) => t(`academy.rivals.${r.id}.name`);

export function StarsRow({ n, size = '1rem' }: { n: number; size?: string }) {
  return (
    <span style={{ fontSize: size, letterSpacing: 2 }}>
      {[0, 1, 2].map((i) => (
        <span key={i} style={{ color: i < n ? '#fbbf24' : 'rgba(255,255,255,0.2)' }}>★</span>
      ))}
    </span>
  );
}

/** Etiquetas de cómo juega un equipo. */
function styleTags(tc: Tactics) {
  return [
    tc.formation,
    tl('tactics.mentalities')[tc.mentality + 2],
    `${t('tactics.passing')}: ${t(`tactics.passingOpts.${tc.passing}`)}`,
    `${t('tactics.pressing')}: ${tl('tactics.levels')[tc.pressing]}`,
    `${t('tactics.line')}: ${tl('tactics.lineOpts')[tc.defensiveLine]}`,
    `${t('tactics.focus')}: ${t(`tactics.focusOpts.${tc.focus}`)}`,
    ...(tc.counterAttack ? [t('tactics.counter')] : []),
  ];
}

/** Tarjeta en el Inicio: invita a jugar mientras se espera el partido oficial. */
export function AcademyCard() {
  const g = useGameState();
  const go = useGame((s) => s.go);
  const st = academy(g);
  const next = ACADEMY.find((r, i) => academyUnlocked(g, i) && !(st.stars[r.id] ?? 0)) ?? null;
  return (
    <div className="card academy-card">
      <div className="card-title">
        <h3>🎓 {t('academy.title')}</h3>
        <span className="chip">★ {totalStars(g)} / {ACADEMY.length * 3}</span>
      </div>
      <div className="small muted" style={{ marginBottom: 10 }}>{t('academy.pitch')}</div>
      <div className="row between wrap" style={{ gap: 8 }}>
        <span className="small">
          {next ? <>{next.icon} {t('academy.nextRival')}: <b>{rivalName(next)}</b></> : st.master ? `🧠 ${t('academy.masterTitle')}` : `🏆 ${t('academy.cupName')}`}
        </span>
        <button className="btn primary" onClick={() => go('academy')}>{t('academy.enter')} →</button>
      </div>
    </div>
  );
}

export function AcademyScreen() {
  const g = useGameState();
  const st = academy(g);
  const [sel, setSel] = useState<string | null>(() => (ACADEMY.find((r, i) => academyUnlocked(g, i) && !(st.stars[r.id] ?? 0)) ?? ACADEMY[0]).id);
  const r = ACADEMY.find((x) => x.id === sel) ?? null;
  return (
    <div className="col" style={{ gap: 16 }}>
      <div className="row between wrap">
        <h1>🎓 {t('academy.title')}</h1>
        <span className="chip">★ {totalStars(g)} / {ACADEMY.length * 3}</span>
      </div>
      <div className="card flat small">
        {t('academy.intro')}
        <div className="row wrap" style={{ gap: 8, marginTop: 8 }}>
          <span className={`chip ${st.cup ? '' : 'muted'}`} style={{ opacity: st.cup ? 1 : 0.55 }}>🏆 {t('academy.cupName')}{st.cup ? ' ✔' : ` · ${t('academy.cupHow')}`}</span>
          <span className={`chip ${st.master ? '' : 'muted'}`} style={{ opacity: st.master ? 1 : 0.55 }}>🧠 {t('academy.masterTitle')}{st.master ? ' ✔' : ` · ${t('academy.masterHow')}`}</span>
        </div>
      </div>
      <div className="academy-grid">
        {ACADEMY.map((x, i) => {
          const open = academyUnlocked(g, i);
          return (
            <button key={x.id} className={`academy-rival ${sel === x.id ? 'sel' : ''} ${open ? '' : 'locked'}`} disabled={!open} onClick={() => setSel(x.id)}>
              <span style={{ fontSize: '1.8rem' }}>{open ? x.icon : '🔒'}</span>
              <b className="small">{rivalName(x)}</b>
              <StarsRow n={st.stars[x.id] ?? 0} />
            </button>
          );
        })}
      </div>
      {r && <RivalPrep r={r} />}
    </div>
  );
}

/** Previa: cómo juega el rival, cómo ganarle y el plan para este partido (no cambia tu táctica oficial). */
function RivalPrep({ r }: { r: AcademyRival }) {
  const g = useGameState();
  const startAcademy = useGame((s) => s.startAcademy);
  const mine = humanClub(g).lineup.tactics;
  const [useSuggested, setUseSuggested] = useState(true);
  const plan = useSuggested ? suggestedPlan(mine, r) : mine;
  const best = academy(g).stars[r.id] ?? 0;
  return (
    <div className="card" key={r.id}>
      <div className="card-title">
        <h3>{r.icon} {rivalName(r)}</h3>
        <StarsRow n={best} size="1.2rem" />
      </div>
      <div className="small" style={{ marginBottom: 10 }}>{t(`academy.rivals.${r.id}.desc`)}</div>
      <div className="tiny muted" style={{ marginBottom: 4 }}>{t('scout.style')}</div>
      <div className="row wrap" style={{ gap: 6, marginBottom: 14 }}>
        {styleTags(rivalTactics(r)).map((x) => (
          <span key={x} className="chip" style={{ fontSize: '0.75rem', padding: '4px 8px' }}>{x}</span>
        ))}
      </div>
      <div className="academy-tips">
        <b className="small">💡 {t('academy.howToWin')}</b>
        <div className="small">📐 {t('academy.formation', { f: r.counter.formation })}</div>
        {r.counter.tips.map((tip) => (
          <div key={tip.key} className="small">✅ {t(`academy.tips.${tip.key}`)}</div>
        ))}
      </div>
      <div className="row wrap" style={{ gap: 8, margin: '12px 0' }}>
        <button className={`btn sm ${useSuggested ? 'accent' : ''}`} onClick={() => setUseSuggested(true)}>🧠 {t('academy.useSuggested')}</button>
        <button className={`btn sm ${!useSuggested ? 'accent' : ''}`} onClick={() => setUseSuggested(false)}>📋 {t('academy.useMine')}</button>
      </div>
      <div className="tiny muted" style={{ marginBottom: 10 }}>
        {t('academy.planNow')}: {styleTags(plan).slice(0, 4).join(' · ')} — {t('academy.noEffects')}
      </div>
      <div className="tiny muted" style={{ marginBottom: 10 }}>{t('academy.starsRule')}</div>
      <div className="row wrap" style={{ gap: 8 }}>
        <button className="btn primary lg" onClick={() => startAcademy(r.id, plan, rivalName(r), true)}>▶ {t('home.playLive')}</button>
        <button className="btn lg" onClick={() => startAcademy(r.id, plan, rivalName(r), false)}>⏩ {t('home.simulate')}</button>
      </div>
    </div>
  );
}

/** Resultado en el informe: estrellas, premios y volver a la Academia. */
export function AcademyResult() {
  const res = useGame((s) => s.academyResult);
  const go = useGame((s) => s.go);
  const g = useGameState();
  if (!res || g.lastMatch?.fixtureId !== 'academy') return null;
  const r = ACADEMY.find((x) => x.id === res.rivalId)!;
  return (
    <div className="card academy-result" style={{ borderColor: res.stars ? 'var(--good)' : 'var(--line)' }}>
      <div className="center">
        <div className="small muted">🎓 {t('academy.title')} · {rivalName(r)}</div>
        <StarsRow n={res.stars} size="2.2rem" />
        <div className="small" style={{ marginTop: 4 }}>
          {res.stars === 0 ? t('academy.lost') : res.improved ? t('academy.newBest', { n: res.stars }) : t('academy.won')}
        </div>
        {res.cup && <div className="academy-prize">🏆 {t('academy.cupWon')}</div>}
        {res.master && <div className="academy-prize">🧠 {t('academy.masterWon')}</div>}
        {res.stars === 0 && <div className="tiny muted" style={{ marginTop: 6 }}>💡 {t(`academy.tips.${r.counter.tips[0].key}`)}</div>}
        <button className="btn primary" style={{ marginTop: 10 }} onClick={() => go('academy')}>🎓 {t('academy.back')}</button>
      </div>
    </div>
  );
}
