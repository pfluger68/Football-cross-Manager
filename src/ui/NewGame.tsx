import { isOffensive } from '../engine/profanity';
import { useState } from 'react';
import type { Lang } from '../engine/career';
import { defaultCrest, defaultKits, initialsOf } from '../engine/design';
import { CLUB_COLORS } from '../engine/names';
import { randomSeed } from '../engine/rng';
import { setLang, t } from '../i18n';
import { isDevMode, useGame } from '../store/game';
import { Seg } from './common';
import { ClubDesigner, type Identity } from './design';

export function NewGame() {
  const start = useGame((s) => s.start);
  const [lang, setL] = useState<Lang>('es');
  setLang(lang);
  const [manager, setManager] = useState('');
  const [club, setClub] = useState(t('newGame.defaultClub'));
  const [identity, setIdentity] = useState<Identity>(() => {
    const [primary, secondary] = CLUB_COLORS[0];
    return { crest: defaultCrest({ primary, secondary }, initialsOf(t('newGame.defaultClub'))), kits: defaultKits({ primary, secondary }) };
  });
  const [initialsTouched, setInitialsTouched] = useState(false);

  // los nombres los ven tus amigos: sin insultos
  const badName = isOffensive(manager) || isOffensive(club) || isOffensive(identity.crest.initials ?? '');
  return (
    <div className="newgame">
      <div className="card hero col" style={{ gap: 16 }}>
        <div className="row">
          <div className="brand-logo">FC</div>
          <div>
            <h1 className="display">FOOTBALL CROSS MANAGER</h1>
            <div className="muted small">{t('app.tagline')}</div>
          </div>
        </div>
        <div>
          <h2>{t('newGame.title')}</h2>
          <div className="muted small">{t('newGame.subtitle')}</div>
        </div>
        <div className="field">
          {t('newGame.language')}
          <Seg value={lang} options={[{ v: 'es', label: 'Español' }, { v: 'en', label: 'English' }]} onChange={setL} />
        </div>
        <label className="field">
          {t('newGame.manager')}
          <input id="ng-manager" type="text" value={manager} maxLength={24} onChange={(e) => setManager(e.target.value)} placeholder="Manager" />
        </label>
        <label className="field">
          {t('newGame.club')}
          <input
            id="ng-club"
            type="text"
            value={club}
            maxLength={28}
            onChange={(e) => {
              setClub(e.target.value);
              if (!initialsTouched) setIdentity((v) => ({ ...v, crest: { ...v.crest, initials: initialsOf(e.target.value) } }));
            }}
          />
        </label>
        <div className="field">
          {t('design.title')}
          <div className="tiny muted" style={{ fontWeight: 400 }}>{t('design.subtitle')}</div>
          <ClubDesigner
            value={identity}
            onChange={(v) => {
              if (v.crest.initials !== identity.crest.initials) setInitialsTouched(true);
              setIdentity(v);
            }}
          />
        </div>
        <div className="tiny muted">🕗 {t('newGame.scheduleInfo')}</div>
        {badName && <div className="small bad">🚫 {t('newGame.badName')}</div>}
        <button
          className="btn primary lg block"
          disabled={!club.trim() || badName}
          onClick={() =>
            start({
              managerName: manager.trim() || 'Manager',
              clubName: club.trim(),
              colors: [identity.kits.home.primary, identity.kits.home.secondary],
              crest: identity.crest,
              kits: identity.kits,
              lang,
              scheduleMode: isDevMode() ? 'free' : 'fixed',
              seed: randomSeed(),
            })
          }
        >
          {t('newGame.start')} ⚽
        </button>
      </div>
    </div>
  );
}
