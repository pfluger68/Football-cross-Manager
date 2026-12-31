import { askConfirm } from './confirm';
import { GuideCard } from './Home';
import { useRef } from 'react';
import type { Lang } from '../engine/career';
import { cloudEnabled } from '../cloud/client';
import { setLang, t } from '../i18n';
import { useGame, useGameState } from '../store/game';
import { Seg } from './common';
import { MusicCard } from './MusicControls';
import { BackupsCard } from './Backups';
import { ReportProblemCard } from './ReportProblem';

export function Settings() {
  const g = useGameState();
  const { mutate, reset, importSave, toast, signOut, goOnline } = useGame.getState();
  const user = useGame((s) => s.user);
  const cloudStatus = useGame((s) => s.cloudStatus);
  const lastSync = useGame((s) => s.lastCloudSync);
  const file = useRef<HTMLInputElement>(null);

  const exportSave = () => {
    const blob = new Blob([JSON.stringify(g)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `football-cross-manager-s${g.season}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div className="col" style={{ gap: 16, maxWidth: 640 }}>
      <h1>{t('settings.title')}</h1>
      <GuideCard />
      <MusicCard />
      <BackupsCard />
      <ReportProblemCard />
      {cloudEnabled && (
        <div className="card col">
          <h3>{t('auth.account')}</h3>
          {user ? (
            <>
              <div className="row">
                {user.avatar && <img src={user.avatar} alt="" width={36} height={36} style={{ borderRadius: '50%' }} referrerPolicy="no-referrer" />}
                <div>
                  <div style={{ fontWeight: 700 }}>{t('auth.signedInAs', { name: user.name })}</div>
                  <div className="tiny muted">{user.email}</div>
                </div>
              </div>
              <div className={`small ${cloudStatus === 'error' ? 'bad' : cloudStatus === 'synced' ? 'good' : 'muted'}`}>
                ☁️ {t(`auth.status.${cloudStatus}`)}
                {lastSync && cloudStatus === 'synced' && (
                  <span className="muted"> · {t('auth.lastSync', { time: new Date(lastSync).toLocaleTimeString(g.lang, { hour: '2-digit', minute: '2-digit' }) })}</span>
                )}
              </div>
              <div>
                <button className="btn" onClick={() => void signOut()}>{t('auth.signOut')}</button>
              </div>
            </>
          ) : (
            <>
              <div className="small muted">{t('auth.offlineMode')}</div>
              <div>
                <button className="btn primary" onClick={goOnline}>{t('auth.signInNow')}</button>
              </div>
            </>
          )}
        </div>
      )}
      <div className="card col">
        <div className="field">
          <b className="small">{t('settings.language')}</b>
          <Seg<Lang>
            value={g.lang}
            options={[{ v: 'es', label: 'Español' }, { v: 'en', label: 'English' }]}
            onChange={(l) => {
              setLang(l);
              mutate((s) => {
                s.lang = l;
              });
            }}
          />
        </div>
        <div className="field">
          <b className="small">{t('settings.mode')}</b>
          <div className="small muted">{t('settings.scheduleFixed', { h: `${String(g.matchHour).padStart(2, '0')}:00` })}</div>
          {g.scheduleMode === 'free' && <span className="chip warn" style={{ alignSelf: 'flex-start' }}>🧪 {t('settings.devMode')}</span>}
        </div>
      </div>
      <div className="card row wrap">
        <button className="btn" onClick={exportSave}>⬇ {t('settings.export')}</button>
        <button className="btn" onClick={() => file.current?.click()}>⬆ {t('settings.import')}</button>
        <input
          ref={file}
          type="file"
          accept="application/json"
          style={{ display: 'none' }}
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            if (!importSave(await f.text())) toast(t('settings.importError'), 'bad');
          }}
        />
        <button
          className="btn danger"
          onClick={() => askConfirm({ title: t('confirm.resetTitle'), text: t('confirm.resetText'), ok: t('confirm.resetOk'), danger: true, onOk: () => reset() })}
        >
          {t('settings.reset')}
        </button>
      </div>
      <div className="card">
        <h3>{t('settings.about')}</h3>
        <div className="small muted" style={{ marginTop: 6 }}>{t('settings.aboutText')}</div>
        <a className="small" style={{ color: 'var(--accent)' }} href="./privacidad.html" target="_blank" rel="noopener">{t('auth.privacy')}</a>
      </div>
    </div>
  );
}
