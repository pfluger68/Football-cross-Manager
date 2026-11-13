import { useState } from 'react';
import { preMatchTips } from '../engine/advice';
import { humanClub, nextHumanFixture, squadOf } from '../engine/career';
import { clubInfo } from '../engine/clubs';
import { autoLineup } from '../engine/tactics';
import { t } from '../i18n';
import { useGame, useGameState } from '../store/game';
import { Crest } from './common';
import { OpponentReport } from './OpponentReport';

/** Avisos que se resuelven armando de nuevo el once (mejores disponibles y descansados). */
const FIX_WITH_AUTO = new Set(['unavailable', 'exhausted', 'tired', 'outOfPosition', 'thinBench']);

/**
 * PREPARAR EL PARTIDO (en Tácticas): rival, avisos del plantel e informe del rival,
 * todo con botones para actuar ahí mismo.
 */
export function MatchPrep() {
  const g = useGameState();
  const { mutate, toast } = useGame.getState();
  const [open, setOpen] = useState(true);
  const f = nextHumanFixture(g);
  if (!f) return null;
  const club = humanClub(g);
  const home = f.homeId === club.id;
  const opp = clubInfo(g, home ? f.awayId : f.homeId);
  const tips = preMatchTips(g);
  const autoPick = () => {
    mutate((s) => {
      const c = humanClub(s);
      const auto = autoLineup(squadOf(s, c.id), c.lineup.tactics);
      c.lineup = { ...c.lineup, starters: auto.starters, subs: auto.subs };
    });
    toast(t('prep.autoDone'), 'good');
  };
  const when = new Date(f.scheduledAt).toLocaleString(g.lang, { weekday: 'short', hour: '2-digit', minute: '2-digit' });
  return (
    <div className="card prep" style={{ marginBottom: 14 }}>
      <div className="card-title" style={{ cursor: 'pointer', flexWrap: 'wrap', gap: 6 }} onClick={() => setOpen(!open)}>
        <h3 className="row" style={{ gap: 8 }}>
          🎯 {t('prep.title')}: <Crest c={opp} size={22} /> <span className="ellipsis">{opp.name}</span>
        </h3>
        <span className="row tiny muted" style={{ gap: 6 }}>
          {home ? t('home.home') : t('home.away')} · {when}
          {f.comp && f.comp !== 'league' && <span className="chip tiny">{t(`cups.${f.comp}`)}</span>}
          <span>{open ? '▲' : '▼'}</span>
        </span>
      </div>
      {open && (
        <>
          <div className="tiny muted" style={{ marginBottom: 6 }}>📝 {t('tips.title')}</div>
          <div className="col small" style={{ gap: 6 }}>
            {tips.map((tip) => (
              <div key={tip.kind} className={`row between ${tip.level === 'bad' ? 'bad' : tip.level === 'warn' ? 'warn' : tip.level === 'good' ? 'good' : ''}`} style={{ gap: 8, alignItems: 'flex-start' }}>
                <span>{t(`tips.${tip.kind}`, { n: tip.n ?? 0, players: (tip.players ?? []).join(', ') })}</span>
                {FIX_WITH_AUTO.has(tip.kind) && (
                  <button className="btn sm accent" style={{ whiteSpace: 'nowrap' }} onClick={autoPick}>✨ {t('prep.fix')}</button>
                )}
              </div>
            ))}
          </div>
          <OpponentReport oppId={opp.id} actions />
        </>
      )}
    </div>
  );
}
