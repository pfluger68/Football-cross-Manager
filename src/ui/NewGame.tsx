import { useState } from 'react';
import type { Lang, ScheduleMode } from '../engine/career';
import { CLUB_COLORS } from '../engine/names';
import { randomSeed } from '../engine/rng';
import { setLang, t } from '../i18n';
import { useGame } from '../store/game';
import { Crest, Seg } from './common';

export function NewGame() {
  const start = useGame((s) => s.start);
  const [lang, setL] = useState<Lang>(navigator.language?.startsWith('en') ? 'en' : 'es');
  setLang(lang);
  const [manager, setManager] = useState('');
  const [club, setClub] = useState(t('newGame.defaultClub'));
  const [colors, setColors] = useState<[string, string]>(CLUB_COLORS[0]);
  const [mode, setMode] = useState<ScheduleMode>('free');
  const short = club.split(' ').filter(Boolean).map((w) => w[0]).join('').slice(0, 3).toUpperCase();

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
        <label className="field">
          {t('newGame.language')}
          <Seg value={lang} options={[{ v: 'es', label: 'Español' }, { v: 'en', label: 'English' }]} onChange={setL} />
        </label>
        <label className="field">
          {t('newGame.manager')}
          <input type="text" value={manager} maxLength={24} onChange={(e) => setManager(e.target.value)} placeholder="Manager" />
        </label>
        <label className="field">
          {t('newGame.club')}
          <input type="text" value={club} maxLength={28} onChange={(e) => setClub(e.target.value)} />
        </label>
        <div className="field">
          <span style={{ fontWeight: 600, fontSize: '0.85rem' }}>{t('newGame.colors')}</span>
          <div className="row wrap">
            <Crest colors={{ primary: colors[0], secondary: colors[1] }} size={44} short={short} />
            {CLUB_COLORS.map((c) => (
              <button
                key={c.join()}
                className={`color-opt ${c === colors ? 'on' : ''}`}
                style={{ background: `linear-gradient(135deg, ${c[0]} 55%, ${c[1]} 55%)` }}
                onClick={() => setColors(c)}
              />
            ))}
          </div>
        </div>
        <div className="field">
          <span style={{ fontWeight: 600, fontSize: '0.85rem' }}>{t('newGame.mode')}</span>
          <Seg value={mode} options={[{ v: 'free', label: t('newGame.modeFree') }, { v: 'fixed', label: t('newGame.modeFixed') }]} onChange={setMode} />
          <div className="muted small">{mode === 'free' ? t('newGame.modeFreeDesc') : t('newGame.modeFixedDesc')}</div>
        </div>
        <button
          className="btn primary lg block"
          disabled={!club.trim()}
          onClick={() =>
            start({ managerName: manager.trim() || 'Manager', clubName: club.trim(), colors, lang, scheduleMode: mode, seed: randomSeed() })
          }
        >
          {t('newGame.start')} ⚽
        </button>
      </div>
    </div>
  );
}
