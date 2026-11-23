import { useEffect, useState } from 'react';
import { backupBeforeRestore, listBackups, loadBackup, type Backup } from '../cloud/backups';
import { money, t } from '../i18n';
import { useGame } from '../store/game';
import { Modal } from './common';

/** Ajustes: copias de seguridad (una por día, las últimas 3) para volver atrás si algo sale mal. */
export function BackupsCard() {
  const user = useGame((s) => s.user);
  const lang = useGame((s) => s.game?.lang);
  const { restoreGame, toast } = useGame.getState();
  const [list, setList] = useState<Backup[] | null>(null);
  const [ask, setAsk] = useState<Backup | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    void listBackups(user?.id).then((l) => alive && setList(l));
    return () => {
      alive = false;
    };
  }, [user?.id]);

  const restore = async (b: Backup) => {
    setBusy(true);
    try {
      const g = await loadBackup(b, user?.id);
      const cur = useGame.getState().game;
      if (cur) await backupBeforeRestore(cur);
      if (g && restoreGame(g)) toast(t('backups.restored'), 'good');
      else toast(t('backups.failed'), 'bad');
    } catch {
      toast(t('backups.failed'), 'bad');
    } finally {
      setBusy(false);
      setAsk(null);
    }
  };

  return (
    <div className="card col">
      <h3>🗂️ {t('backups.title')}</h3>
      <div className="small muted">{t('backups.desc')}</div>
      {list === null && <div className="tiny muted">…</div>}
      {list && !list.length && <div className="small muted">{t('backups.none')}</div>}
      {list?.map((b) => (
        <div key={`${b.where}-${b.day}`} className="row between wrap" style={{ gap: 8, borderTop: '1px solid var(--line)', paddingTop: 8 }}>
          <div className="small">
            <b>{b.where === 'cloud' ? '☁️' : '📱'} {new Date(b.at).toLocaleString(lang, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</b>
            {b.day.endsWith('⟲') && <span className="tiny muted"> · {t('backups.beforeRestore')}</span>}
            <div className="tiny muted">{b.club} · {t('backups.summary', { season: b.season, day: b.gameDay })} · 💰 {money(b.money)}</div>
          </div>
          <button className="btn sm" disabled={busy} onClick={() => setAsk(b)}>↩️ {t('backups.restore')}</button>
        </div>
      ))}
      {ask && (
        <Modal onClose={() => setAsk(null)}>
          <h3>↩️ {t('backups.confirmTitle')}</h3>
          <div className="small" style={{ margin: '8px 0 12px' }}>{t('backups.confirm', { date: new Date(ask.at).toLocaleString(lang, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) })}</div>
          <div className="row" style={{ gap: 8 }}>
            <button className="btn primary" disabled={busy} onClick={() => void restore(ask)}>{t('backups.restore')}</button>
            <button className="btn ghost" onClick={() => setAsk(null)}>{t('common.cancel')}</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
