import { humanClub } from '../engine/career';
import { scoutReport } from '../engine/scouting';
import type { Tactics } from '../engine/types';
import { t, tl } from '../i18n';
import { useGame, useGameState } from '../store/game';

type Patch = Partial<Omit<Tactics, 'instructions' | 'formation'>>;

/** Qué cambio de táctica corresponde a cada consejo del informe. */
const ADVICE_PATCH: Record<string, Patch> = {
  vsPress: { passing: 'long' },
  vsShort: { pressing: 2 },
  vsLong: { passing: 'short' },
  vsAttacking: { counterAttack: true },
  vsNarrow: { focus: 'wings' },
  vsCenter: { defWidth: 0 },
  vsWings: { defWidth: 2 },
  aerial: { focus: 'center', passing: 'short' },
  pace: { counterAttack: true },
};

function ApplyBtn({ patch }: { patch: Patch }) {
  const g = useGameState();
  const { mutate, toast } = useGame.getState();
  const tc = humanClub(g).lineup.tactics;
  const done = (Object.keys(patch) as (keyof Patch)[]).every((k) => (tc[k] ?? 1) === patch[k]);
  if (done) return <span className="tiny good" style={{ whiteSpace: 'nowrap' }}>✔ {t('scout.applied')}</span>;
  return (
    <button
      className="btn sm primary"
      onClick={() => {
        mutate((s) => {
          const l = humanClub(s).lineup;
          l.tactics = { ...l.tactics, ...patch, instructions: [...l.tactics.instructions] };
        });
        toast(t('scout.appliedToast'), 'good');
      }}
    >
      {t('strategy.apply')}
    </button>
  );
}

/** Altura en metros con el separador decimal del idioma (1,82 m / 1.82 m). */
export function cm(h: number) {
  if (!h) return '—';
  const v = (h / 100).toFixed(2);
  return `${document.documentElement.lang === 'en' ? v : v.replace('.', ',')} m`;
}

/** Informe del rival: cómo juega, comparación física y consejo táctico. */
export function OpponentReport({ oppId, actions }: { oppId: string; actions?: boolean }) {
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
              <div key={a} className="small row between" style={{ gap: 8, alignItems: 'flex-start' }}>
                <span>💡 {t(`scout.tips.${a}`)}</span>
                {actions && ADVICE_PATCH[a] && <ApplyBtn patch={ADVICE_PATCH[a]} />}
              </div>
            ))}
            {r.aerialDisadvantage && (
              <div className="small warn row between" style={{ gap: 8, alignItems: 'flex-start' }}>
                <span>{t('scout.aerialWarn')}</span>
                {actions && <ApplyBtn patch={ADVICE_PATCH.aerial} />}
              </div>
            )}
            {r.paceAdvantage && (
              <div className="small good row between" style={{ gap: 8, alignItems: 'flex-start' }}>
                <span>{t('scout.paceGood')}</span>
                {actions && <ApplyBtn patch={ADVICE_PATCH.pace} />}
              </div>
            )}
            {r.adaptChance > 0 && <div className="small" style={{ color: 'var(--accent2)' }}>{t('scout.adapts', { n: Math.round(r.adaptChance * 100) })}</div>}
          </div>
        </div>
      </div>
    </div>
  );
}
