import type { GameState } from '../engine/career';
import { money, t } from '../i18n';
import { useGame } from '../store/game';
import { Modal } from './common';
import { CrestSvg } from './design';

const when = (ms?: number) => (ms ? new Date(ms).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—');

function Summary({ g, title, onPick }: { g: GameState; title: string; onPick: () => void }) {
  const club = g.clubs[g.humanClubId];
  return (
    <div className="card flat col" style={{ padding: 12, gap: 6, flex: 1, minWidth: 220 }}>
      <b>{title}</b>
      <div className="row" style={{ gap: 8 }}>
        {club?.crest && <CrestSvg d={club.crest} size={32} />}
        <b className="ellipsis">{club?.name}</b>
      </div>
      <div className="small">{t('cloud.seasonDay', { season: g.season, day: g.day })}</div>
      <div className="small">💰 {money(club?.money ?? 0)} · 👥 {club?.playerIds.length ?? 0} {t('cloud.players')}</div>
      <div className="small muted">🕒 {t('cloud.lastPlay')}: {when(g.lastAction ?? g.savedAt)}</div>
      <button className="btn primary" onClick={onPick}>{t('cloud.keep')}</button>
    </div>
  );
}

/** Hay dos partidas distintas (este dispositivo y la nube): el usuario elige con cuál seguir. */
export function CloudConflict() {
  const conflict = useGame((s) => s.cloudConflict);
  const game = useGame((s) => s.game);
  const resolve = useGame((s) => s.resolveConflict);
  if (!conflict || !game) return null;
  return (
    <Modal onClose={() => {}}>
      <h2>☁️ {t('cloud.title')}</h2>
      <div className="small" style={{ margin: '6px 0 12px' }}>{t('cloud.desc')}</div>
      <div className="row wrap" style={{ gap: 10, alignItems: 'stretch' }}>
        <Summary g={game} title={`📱 ${t('cloud.thisDevice')}`} onPick={() => resolve('local')} />
        <Summary g={conflict.game} title={`☁️ ${t('cloud.otherDevice')}`} onPick={() => resolve('cloud')} />
      </div>
      <div className="tiny warn" style={{ marginTop: 10 }}>⚠️ {t('cloud.warn')}</div>
    </Modal>
  );
}
