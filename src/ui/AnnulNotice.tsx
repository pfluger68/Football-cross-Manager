/**
 * Si alguna vez se anula un partido que se jugó antes de hora (por un error del juego), se avisa
 * con claridad y disculpas, y se compensa: nunca un borrado sin explicación.
 */
import { t } from '../i18n';
import { useGame, useGameState } from '../store/game';
import { Modal } from './common';

export function AnnulNotice() {
  const g = useGameState();
  const screen = useGame((s) => s.screen);
  const { mutate } = useGame.getState();
  if (!g.annulNotice || screen === 'match') return null;
  const close = () => mutate((s) => {
    s.annulNotice = undefined;
  });
  return (
    <Modal onClose={close}>
      <div className="col center" style={{ alignItems: 'center', gap: 10, textAlign: 'center' }}>
        <div style={{ fontSize: 40 }}>🙏</div>
        <h2>{t('annul.title')}</h2>
        <div className="small">{t('annul.text')}</div>
        <div className="card flat small" style={{ padding: 10 }}>🎁 {t('annul.gift')}</div>
        <button className="btn primary" onClick={close}>{t('annul.ok')}</button>
      </div>
    </Modal>
  );
}
