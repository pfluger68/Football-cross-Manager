import { LegendsCard } from './Legends';
import { humanClub, now, squadOf, upgradeFacility, type GameState } from '../engine/career';
import { canUpgrade, FACILITY_KINDS, MAX_FACILITY_LEVEL, STADIUM_CAPACITY, upgradeCost, upgradeDurationMs } from '../engine/facilities';
import type { FacilityKind } from '../engine/types';
import { duration, money, t } from '../i18n';
import { useGame, useGameState } from '../store/game';
import { useState } from 'react';
import { crestOf, kitsOf } from '../engine/design';
import { Modal } from './common';
import { ClubDesigner, CrestSvg, KitSvg, type Identity } from './design';
import { useTicker } from './hooks';
import { AchievementsCard } from './Achievements';
import { VitrinaCard } from './Vitrina';
import { Resources } from './Resources';
import { TownView } from './Town';

const ICON: Record<FacilityKind, string> = { stadium: '🏟️', training: '🏋️', medical: '🏥', youth: '🌱', scouting: '🔭', shop: '🛍️' };

function effect(k: FacilityKind, level: number) {
  switch (k) {
    case 'stadium': return t('club.effects.stadium', { cap: STADIUM_CAPACITY[level].toLocaleString() });
    case 'training': return t('club.effects.training', { n: (level - 1) * 8 });
    case 'medical': return t('club.effects.medical', { n: (level - 1) * 10 });
    default: return t(`club.effects.${k}`);
  }
}

export function Club() {
  const g = useGameState();
  const { mutate, toast } = useGame.getState();
  useTicker(1000);
  const club = humanClub(g);
  const wages = squadOf(g, club.id).reduce((a, p) => a + p.wage, 0);

  return (
    <div className="col" style={{ gap: 16 }}>
      <h1>{t('club.title')}</h1>
      <div className="card">
        <div className="card-title">
          <h3>{t('club.finances')}</h3>
          <button className="btn sm accent" onClick={() => useGame.getState().go('finance')}>💰 {t('nav.finance')} →</button>
        </div>
        <div className="grid3" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))' }}>
          <Stat label={t('common.money')} value={money(club.money)} color="var(--accent3)" />
          <Stat label={t('club.weeklyWages')} value={money(wages)} />
          <Stat label={t('club.fans')} value={club.fans.toLocaleString()} />
          <Stat label={t('club.capacity')} value={STADIUM_CAPACITY[club.facilities.stadium.level].toLocaleString()} />
        </div>
      </div>
      {/* lo que se usa seguido, arriba: instalaciones y recursos */}
      <div data-tour="facilities">
        <h2 className="section">{t('club.facilities')}</h2>
        <TownView
          g={g}
          onPick={(k) => {
            const el = document.getElementById(`fac-${k}`);
            if (!el) return;
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            el.classList.add('flash');
            window.setTimeout(() => el.classList.remove('flash'), 1400);
          }}
        />
        <div className="grid3" style={{ marginTop: 12 }}>
          {FACILITY_KINDS.map((k) => (
            <FacilityCard key={k} k={k} g={g} onUpgrade={() => {
              let err: string | null = null;
              mutate((s) => {
                err = upgradeFacility(s, k);
              });
              if (err) toast(err === 'noMoney' ? t('club.noMoney') : err, 'bad');
            }} />
          ))}
        </div>
      </div>
      <Resources />
      <IdentityCard />
      <VitrinaCard />
      <AchievementsCard />
      <LegendsCard />
      <div className="tiny muted">{club.name} · {t('common.level', { n: Math.round(Object.values(club.facilities).reduce((a, f) => a + f.level, 0) / 6) })}</div>
    </div>
  );
}

function FacilityCard({ k, g, onUpgrade }: { k: FacilityKind; g: GameState; onUpgrade: () => void }) {
  const club = humanClub(g);
  const f = club.facilities[k];
  const err = canUpgrade(club, k);
  const next = f.level + 1;
  return (
    <div className="card facility" id={`fac-${k}`}>
      <div className="row between">
        <div className="row">
          <span style={{ fontSize: '1.8rem' }}>{ICON[k]}</span>
          <div>
            <h3>{t(`club.names.${k}`)}</h3>
            <div className="tiny muted">{t('common.level', { n: f.level })}</div>
          </div>
        </div>
      </div>
      <div className="lvl-pips">
        {Array.from({ length: MAX_FACILITY_LEVEL }, (_, i) => <i key={i} className={i < f.level ? 'on' : ''} />)}
      </div>
      <div className="small">{effect(k, f.level)}</div>
      {f.upgradeEndsAt ? (
        <div className="chip">🏗️ {t('club.upgrading', { time: duration(f.upgradeEndsAt - now(g)) })}</div>
      ) : f.level >= MAX_FACILITY_LEVEL ? (
        <div className="chip good">{t('club.maxLevel')}</div>
      ) : (
        <>
          <div className="tiny muted">→ {effect(k, next)} · {t('club.duration', { time: duration(upgradeDurationMs(next)) })}</div>
          <button className="btn primary sm" disabled={!!err} onClick={onUpgrade}>
            ⬆ {t('club.upgrade', { money: money(upgradeCost(k, next)) })}
          </button>
        </>
      )}
    </div>
  );
}

function Stat({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <div>
      <div className="tiny muted">{label}</div>
      <div className="display" style={{ fontSize: '1.5rem', color }}>{value}</div>
    </div>
  );
}

function IdentityCard() {
  const g = useGameState();
  const { mutate, toast } = useGame.getState();
  const club = humanClub(g);
  const [draft, setDraft] = useState<Identity | null>(null);
  const kits = kitsOf(club);
  return (
    <div className="card">
      <div className="card-title">
        <h3>{t('design.title')}</h3>
        <button className="btn sm" onClick={() => setDraft({ crest: crestOf(club), kits: kitsOf(club) })}>✏️ {t('design.edit')}</button>
      </div>
      <div className="row wrap" style={{ gap: 14, alignItems: 'flex-end' }}>
        <CrestSvg d={crestOf(club)} size={56} />
        {(['home', 'away', 'gkHome', 'gkAway'] as const).map((k) => (
          <div key={k} className="col center" style={{ gap: 2, alignItems: 'center' }}>
            <KitSvg kit={kits[k]} size={48} num={k.startsWith('gk') ? 1 : 10} />
            <span className="tiny muted">{t(`design.${k}`)}</span>
          </div>
        ))}
      </div>
      {draft && (
        <Modal onClose={() => setDraft(null)}>
          <div className="card-title">
            <h2>{t('design.title')}</h2>
            <button className="btn sm" onClick={() => setDraft(null)}>✕</button>
          </div>
          <ClubDesigner value={draft} onChange={setDraft} />
          <div className="row" style={{ justifyContent: 'flex-end', marginTop: 14 }}>
            <button className="btn ghost" onClick={() => setDraft(null)}>{t('common.cancel')}</button>
            <button
              className="btn primary"
              onClick={() => {
                mutate((s) => {
                  const c = humanClub(s);
                  c.crest = draft.crest;
                  c.kits = draft.kits;
                  c.colors = { primary: draft.kits.home.primary, secondary: draft.kits.home.secondary };
                });
                setDraft(null);
                toast(t('design.saved'), 'good');
              }}
            >
              {t('common.save')}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
