import { useRef, useState } from 'react';
import type { Lang, ScheduleMode } from '../engine/career';
import { setLang, t } from '../i18n';
import { useGame, useGameState } from '../store/game';
import { Seg } from './common';

export function Settings() {
  const g = useGameState();
  const { mutate, reset, importSave, toast } = useGame.getState();
  const [confirm, setConfirm] = useState(false);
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
          <Seg<ScheduleMode>
            value={g.scheduleMode}
            options={[{ v: 'free', label: t('newGame.modeFree') }, { v: 'fixed', label: t('newGame.modeFixed') }]}
            onChange={(m) =>
              mutate((s) => {
                s.scheduleMode = m;
              })
            }
          />
          <div className="tiny muted">{g.scheduleMode === 'free' ? t('newGame.modeFreeDesc') : t('newGame.modeFixedDesc')}</div>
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
        {!confirm ? (
          <button className="btn danger" onClick={() => setConfirm(true)}>{t('settings.reset')}</button>
        ) : (
          <button className="btn danger" onClick={() => reset()}>{t('settings.resetConfirm')}</button>
        )}
      </div>
      <div className="card">
        <h3>{t('settings.about')}</h3>
        <div className="small muted" style={{ marginTop: 6 }}>{t('settings.aboutText')}</div>
      </div>
    </div>
  );
}
