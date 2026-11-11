import { scoutReport } from '../engine/scouting';
import { t, tl } from '../i18n';
import { useGameState } from '../store/game';

/** Altura en metros con el separador decimal del idioma (1,82 m / 1.82 m). */
export function cm(h: number) {
  if (!h) return '—';
  const v = (h / 100).toFixed(2);
  return `${document.documentElement.lang === 'en' ? v : v.replace('.', ',')} m`;
}

/** Informe del rival: cómo juega, comparación física y consejo táctico. */
export function OpponentReport({ oppId }: { oppId: string }) {
  const g = useGameState();
  const r = scoutReport(g, oppId, g.humanClubId);
  const tc = r.tactics;
  const tags = [
    tc.formation,
    tl('tactics.mentalities')[tc.mentality + 2],
    `${t('tactics.passing')}: ${t(`tactics.passingOpts.${tc.passing}`)}`,
    `${t('tactics.pressing')}: ${tl('tactics.levels')[tc.pressing]}`,
    `${t('tactics.line')}: ${tl('tactics.lineOpts')[tc.defensiveLine]}`,
    `${t('tactics.width')}: ${tl('tactics.widthOpts')[tc.defWidth ?? 1]}`,
    `${t('tactics.focus')}: ${t(`tactics.focusOpts.${tc.focus}`)}`,
    ...(tc.counterAttack ? [t('tactics.counter')] : []),
  ];
  return (
    <div className="card flat" style={{ marginTop: 14, padding: 14 }}>
      <h3 style={{ marginBottom: 8 }}>🔎 {t('scout.title')}</h3>
      <div className="tiny muted" style={{ marginBottom: 4 }}>{t('scout.style')}</div>
      <div className="row wrap" style={{ gap: 6, marginBottom: 12 }}>
        {tags.map((x) => (
          <span key={x} className="chip" style={{ fontSize: '0.75rem', padding: '4px 8px' }}>{x}</span>
        ))}
      </div>
      <div className="grid2" style={{ gap: 10 }}>
        <div>
          <div className="tiny muted" style={{ marginBottom: 4 }}>{t('scout.keys')}</div>
          <div className="small">🎯 {t('scout.yourFwd')} vs {t('scout.theirDef').toLowerCase()}:</div>
          <div className="small muted" style={{ marginBottom: 6 }}>
            {t('scout.heightCmp', { a: cm(r.myFwdHeight), b: cm(r.oppDefHeight) })} · {t('scout.paceCmp', { a: r.myFwdPace, b: r.oppDefPace })}
          </div>
          <div className="small">🛡️ {t('scout.yourDef')} vs {t('scout.theirFwd').toLowerCase()}:</div>
          <div className="small muted">
            {t('scout.heightCmp', { a: cm(r.myDefHeight), b: cm(r.oppFwdHeight) })} · {t('scout.paceCmp', { a: r.myDefPace, b: r.oppFwdPace })}
          </div>
        </div>
        <div>
          <div className="tiny muted" style={{ marginBottom: 4 }}>{t('scout.advice')}</div>
          <div className="col" style={{ gap: 6 }}>
            {r.advice.map((a) => (
              <div key={a} className="small">💡 {t(`scout.tips.${a}`)}</div>
            ))}
            {r.aerialDisadvantage && <div className="small warn">{t('scout.aerialWarn')}</div>}
            {r.paceAdvantage && <div className="small good">{t('scout.paceGood')}</div>}
            {r.adaptChance > 0 && <div className="small" style={{ color: 'var(--accent2)' }}>{t('scout.adapts', { n: Math.round(r.adaptChance * 100) })}</div>}
          </div>
        </div>
      </div>
    </div>
  );
}
