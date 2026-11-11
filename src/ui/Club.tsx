import { humanClub, now, squadOf, type GameState } from '../engine/career';
import { canUpgrade, FACILITY_KINDS, MAX_FACILITY_LEVEL, STADIUM_CAPACITY, startUpgrade, upgradeCost, upgradeDurationMs } from '../engine/facilities';
import type { FacilityKind } from '../engine/types';
import { duration, money, t } from '../i18n';
import { useGame, useGameState } from '../store/game';
import { useTicker } from './hooks';
import { Resources } from './Resources';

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
        <div className="card-title"><h3>{t('club.finances')}</h3></div>
        <div className="grid3" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))' }}>
          <Stat label={t('common.money')} value={money(club.money)} color="var(--accent3)" />
          <Stat label={t('club.weeklyWages')} value={money(wages)} />
          <Stat label={t('club.fans')} value={club.fans.toLocaleString()} />
          <Stat label={t('club.capacity')} value={STADIUM_CAPACITY[club.facilities.stadium.level].toLocaleString()} />
        </div>
      </div>
      <div>
        <h2 className="section">{t('club.facilities')}</h2>
        <div className="grid3">
          {FACILITY_KINDS.map((k) => (
            <FacilityCard key={k} k={k} g={g} onUpgrade={() => {
              let err: string | null = null;
              mutate((s) => {
                err = startUpgrade(humanClub(s), k, now(s));
              });
              if (err) toast(err === 'noMoney' ? t('club.noMoney') : err, 'bad');
            }} />
          ))}
        </div>
      </div>
      <Resources />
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
    <div className="card facility">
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
