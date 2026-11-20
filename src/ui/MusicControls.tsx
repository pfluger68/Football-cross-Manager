import { useEffect, useState } from 'react';
import { music } from '../audio/music';
import { sfx } from '../audio/sfx';
import { t } from '../i18n';

function useMusic() {
  const [, set] = useState(0);
  useEffect(() => music.onChange(() => set((x) => x + 1)), []);
  return music;
}

function useSfx() {
  const [, set] = useState(0);
  useEffect(() => sfx.onChange(() => set((x) => x + 1)), []);
  return sfx;
}

/** Botón en el partido: prende/apaga silbato e hinchada. */
export function SfxButton() {
  const s = useSfx();
  const on = s.prefs.on;
  return (
    <button className="btn sm" onClick={() => s.setOn(!on)} aria-label={t(on ? 'sfx.off' : 'sfx.on')} title={t(on ? 'sfx.off' : 'sfx.on')}>
      {on ? '🔊' : '🔈'}
    </button>
  );
}

/** Botón rápido de la barra de arriba: prende/apaga la música. */
export function MusicButton() {
  const m = useMusic();
  const on = m.prefs.on;
  return (
    <button className="btn sm ghost" onClick={() => m.setOn(!on)} aria-label={t(on ? 'music.off' : 'music.on')} title={t(on ? 'music.off' : 'music.on')}>
      {on ? '🎵' : '🔇'}
    </button>
  );
}

/** Opciones de música (en Ajustes). */
export function MusicCard() {
  const m = useMusic();
  const s = useSfx();
  const on = m.prefs.on;
  return (
    <div className="card col">
      <h3>🎵 {t('music.title')}</h3>
      <div className="small muted">{t('music.desc')}</div>
      <div className="row wrap" style={{ gap: 8 }}>
        <button className={`btn sm ${on ? 'accent' : ''}`} onClick={() => m.setOn(true)}>🎵 {t('music.onShort')}</button>
        <button className={`btn sm ${!on ? 'accent' : ''}`} onClick={() => m.setOn(false)}>🔇 {t('music.offShort')}</button>
        <button className="btn sm" disabled={!on} onClick={() => { m.next(); m.start(); }}>⏭️ {t('music.next')}</button>
      </div>
      <label className="field">
        {t('music.volume')}: {Math.round(m.prefs.volume * 100)}%
        <input type="range" min={0} max={100} value={Math.round(m.prefs.volume * 100)} disabled={!on} onChange={(e) => m.setVolume(Number(e.target.value) / 100)} />
      </label>
      <h3 style={{ marginTop: 8 }}>🔊 {t('sfx.title')}</h3>
      <div className="small muted">{t('sfx.desc')}</div>
      <div className="row wrap" style={{ gap: 8 }}>
        <button className={`btn sm ${s.prefs.on ? 'accent' : ''}`} onClick={() => s.setOn(true)}>🔊 {t('music.onShort')}</button>
        <button className={`btn sm ${!s.prefs.on ? 'accent' : ''}`} onClick={() => s.setOn(false)}>🔈 {t('music.offShort')}</button>
      </div>
      <label className="field">
        {t('music.volume')}: {Math.round(s.prefs.volume * 100)}%
        <input type="range" min={0} max={100} value={Math.round(s.prefs.volume * 100)} disabled={!s.prefs.on} onChange={(e) => s.setVolume(Number(e.target.value) / 100)} />
      </label>
    </div>
  );
}
