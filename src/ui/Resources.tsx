import { useState } from 'react';
import { humanClub, rewardVideo, squadOf, applyItem, videosLeft, MAX_RESTS_PER_DAY, MAX_VIDEOS_PER_DAY, restsLeft, restsUsedToday, type ItemKind } from '../engine/career';
import { overall } from '../engine/player';
import { t } from '../i18n';
import { useGame, useGameState } from '../store/game';
import { Bar, Modal, Pos } from './common';

const KINDS: { k: ItemKind; icon: string }[] = [
  { k: 'rest', icon: '🔋' },
  { k: 'morale', icon: '📣' },
  { k: 'medic', icon: '🩺' },
];

export function Resources() {
  const g = useGameState();
  const { mutate, toast } = useGame.getState();
  const [ad, setAd] = useState<ItemKind | null>(null);
  const [using, setUsing] = useState<ItemKind | null>(null);

  const watch = (k: ItemKind) => {
    if (videosLeft(g, k) <= 0) {
      toast(t('items.noVideos'), 'bad');
      return;
    }
    setAd(k);
    // Fase 1: video simulado. En Android se integrará un SDK de anuncios con recompensa.
    window.setTimeout(() => {
      mutate((s) => rewardVideo(s, k));
      setAd(null);
      toast(t('items.adReward', { item: t(`items.${k}`) }), 'good');
    }, 3000);
  };

  return (
    <div className="card" data-tour="resources">
      <div className="card-title">
        <h3>{t('items.title')}</h3>
        <span className="tiny muted">{t('items.videosPerKind', { n: MAX_VIDEOS_PER_DAY })}</span>
      </div>
      <div className="grid3">
        {KINDS.map(({ k, icon }) => (
          <div key={k} className="card flat" style={{ padding: 12 }}>
            <div className="row between">
              <div className="row">
                <span style={{ fontSize: '1.6rem' }}>{icon}</span>
                <div>
                  <div style={{ fontWeight: 700 }}>{t(`items.${k}`)}</div>
                  <div className="tiny muted">{t(`items.${k}Desc`)}</div>
                </div>
              </div>
              <div className="display" style={{ fontSize: '1.6rem' }}>×{g.items[k]}</div>
            </div>
            {k === 'rest' && (
              <div className={`tiny ${restsLeft(g) ? 'muted' : 'bad'}`} style={{ marginTop: 6 }}>
                {t('items.restToday', { n: restsUsedToday(g), max: MAX_RESTS_PER_DAY })}
              </div>
            )}
            <div className="row" style={{ marginTop: 10 }}>
              <button className="btn sm grow" disabled={g.items[k] <= 0 || (k === 'rest' && !restsLeft(g))} onClick={() => setUsing(k)}>{t('items.use')}</button>
              <button className="btn sm accent grow" disabled={videosLeft(g, k) <= 0} onClick={() => watch(k)}>▶ {t('items.watchVideo')} ({videosLeft(g, k)})</button>
            </div>
          </div>
        ))}
      </div>
      <div className="tiny muted" style={{ marginTop: 10 }}>🤝 {t('items.fairNote')}</div>

      {ad && (
        <div className="ad-overlay">
          <div className="col center" style={{ alignItems: 'center' }}>
            <div className="spinner" />
            <div>{t('items.adPlaying')}</div>
          </div>
        </div>
      )}

      {using && (
        <Modal onClose={() => setUsing(null)}>
          <div className="card-title">
            <h2>{t('items.useOn')} {t(`items.${using}`)} (×{g.items[using]})</h2>
            <button className="btn sm" onClick={() => setUsing(null)}>{t('common.close')}</button>
          </div>
          <div className="col" style={{ gap: 4 }}>
            {squadOf(g, humanClub(g).id)
              .filter((p) => (using === 'medic' ? p.injuryDays > 0 : using === 'rest' ? p.condition < 100 : p.morale < 100))
              .sort((a, b) => (using === 'rest' ? a.condition - b.condition : using === 'morale' ? a.morale - b.morale : b.injuryDays - a.injuryDays))
              .map((p) => (
                <div
                  key={p.id}
                  className="list-player"
                  onClick={() => {
                    if (g.items[using] <= 0) return;
                    let ok = false;
                    mutate((s) => {
                      ok = applyItem(s, using, p.id);
                    });
                    if (!ok && using === 'rest' && !restsLeft(useGame.getState().game!)) toast(t('items.restLimit', { max: MAX_RESTS_PER_DAY }), 'bad');
                  }}
                >
                  <Pos p={p.position} />
                  <span className="grow ellipsis">{p.firstName[0]}. {p.lastName} <span className="muted tiny">{overall(p)}</span></span>
                  {using === 'medic' ? (
                    <span className="bad small">🩹 {p.injuryDays}d</span>
                  ) : (
                    <div style={{ width: 90 }}>
                      <Bar v={using === 'rest' ? p.condition : p.morale} color={using === 'morale' ? 'var(--accent2)' : undefined} />
                    </div>
                  )}
                  <span className="small" style={{ width: 32, textAlign: 'right' }}>
                    {using === 'medic' ? '' : Math.round(using === 'rest' ? p.condition : p.morale)}
                  </span>
                </div>
              ))}
          </div>
        </Modal>
      )}
    </div>
  );
}
