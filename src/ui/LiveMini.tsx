import { t } from '../i18n';
import { useGame } from '../store/game';
import { CrestSvg } from './design';
import type { CrestDesign } from '../engine/types';

function Row({ name, crest, goals, win }: { name: string; crest?: CrestDesign; goals: number; win: boolean }) {
  return (
    <div className="lm-row">
      {crest ? <CrestSvg d={crest} size={22} /> : <span style={{ width: 22 }} />}
      <span className={`lm-name ${win ? 'win' : ''}`}>{name}</span>
      <b className="lm-goals">{goals}</b>
    </div>
  );
}

/**
 * Recuadro con el partido que se está jugando sin mirarlo (como el marcador de un partido real):
 * resultado y minuto en vivo; tocándolo se vuelve a la transmisión. Al terminar queda el final.
 */
export function LiveMini() {
  const sim = useGame((s) => s.live);
  const away = useGame((s) => s.liveAway);
  const final = useGame((s) => s.liveFinal);
  const screen = useGame((s) => s.screen);
  useGame((s) => s.rev);
  const { watchLive, go } = useGame.getState();
  if (screen === 'match') return null;

  if (away && sim) {
    const [h, a] = sim.score;
    return (
      <button className="live-mini card" onClick={watchLive} aria-label={t('liveMini.watch')}>
        <div className="lm-teams">
          <Row name={sim.teams[0].input.name} crest={sim.teams[0].input.crest} goals={h} win={h > a} />
          <Row name={sim.teams[1].input.name} crest={sim.teams[1].input.crest} goals={a} win={a > h} />
        </div>
        <div className="lm-status">
          <span className="lm-live"><i />{t('liveMini.live')}</span>
          <b>{sim.minute}'</b>
          <span className="tiny muted">▶ {t('liveMini.watch')}</span>
        </div>
      </button>
    );
  }

  if (final) {
    const [h, a] = final.score;
    const close = () => useGame.setState({ liveFinal: null });
    return (
      <div className="live-mini card" style={{ position: 'relative' }}>
        <button className="lm-close" onClick={close} aria-label={t('common.close')}>✕</button>
        <button className="lm-teams" onClick={() => { close(); go(final.report); }} aria-label={t('liveMini.report')}>
          <Row name={final.names[0]} crest={final.crests[0]} goals={h} win={h > a || (h === a && !!final.pens && final.pens[0] > final.pens[1])} />
          <Row name={final.names[1]} crest={final.crests[1]} goals={a} win={a > h || (h === a && !!final.pens && final.pens[1] > final.pens[0])} />
        </button>
        <div className="lm-status">
          <span className="tiny muted">{t('liveMini.final')}</span>
          {final.pens && <span className="tiny muted">({final.pens[0]}-{final.pens[1]} {t('liveMini.pens')})</span>}
          <button className="btn sm" onClick={() => { close(); go(final.report); }}>📋 {t('liveMini.reportShort')}</button>
        </div>
      </div>
    );
  }
  return null;
}
