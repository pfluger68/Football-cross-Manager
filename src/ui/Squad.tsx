import { useState } from 'react';
import { humanClub, squadOf, WANTS_MINUTES } from '../engine/career';
import { overall, positionLine, POSITION_ORDER } from '../engine/player';
import type { Player } from '../engine/types';
import { money, t } from '../i18n';
import { useGame, useGameState } from '../store/game';
import { Bar, Nat, Ovr, Pos, Rarity, Stars, StatusIcons, Tabs } from './common';
import { cm } from './OpponentReport';
import { PlayerModal } from './PlayerModal';
import { RecoveryInfo } from './Recovery';
import { YouthAcademyView } from './Youth';

type Filter = 'all' | 'GK' | 'DEF' | 'MID' | 'ATT';

export function Squad() {
  const g = useGameState();
  const [view, setView] = useState<'squad' | 'youth'>('squad');
  const n = g.youth?.candidates.length ?? 0;
  return (
    <div>
      <div className="comp-switch section" data-tour="squad-switch" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
        <button className={`comp-btn league ${view === 'squad' ? 'on' : ''}`} onClick={() => setView('squad')}>👥 {t('squad.title')}</button>
        <button className={`comp-btn elite ${view === 'youth' ? 'on' : ''}`} onClick={() => setView('youth')}>
          🌱 {t('youth.title')} {n > 0 && <span className="count-badge">{n}</span>}
        </button>
      </div>
      {view === 'squad' ? <SquadList /> : <YouthAcademyView />}
    </div>
  );
}

function SquadList() {
  const g = useGameState();
  const club = humanClub(g);
  const [filter, setFilter] = useState<Filter>('all');
  // se puede llegar con un jugador para abrir su ficha (por ejemplo, desde una oferta)
  const [sel, setSel] = useState<string | null>(() => {
    const id = useGame.getState().openPlayer;
    if (id) useGame.setState({ openPlayer: null });
    return id;
  });
  const squad = squadOf(g, club.id)
    .filter((p) => filter === 'all' || positionLine(p.position) === filter)
    .sort((a, b) => POSITION_ORDER.indexOf(a.position) - POSITION_ORDER.indexOf(b.position) || overall(b) - overall(a));
  const wages = squadOf(g, club.id).reduce((a, p) => a + p.wage, 0);
  const listed = new Set(g.auctions.filter((a) => a.sellerIsHuman).map((a) => a.player.id));

  return (
    <div>
      <div className="row between wrap section">
        <h1>{t('squad.title')}</h1>
        <div className="row wrap small muted">
          <span>{t('squad.players', { n: club.playerIds.length })}</span>·<span>{t('squad.wages', { money: money(wages) })}</span>
          <RecoveryInfo />
        </div>
      </div>
      <Tabs
        value={filter}
        onChange={setFilter}
        tabs={[
          { v: 'all', label: t('squad.filterAll') },
          { v: 'GK', label: t('positions.GK') },
          { v: 'DEF', label: t('skillGroups.defense') },
          { v: 'MID', label: 'MID' },
          { v: 'ATT', label: t('skillGroups.attack') },
        ]}
      />
      <div className="card scroll-x" data-tour="squad-table" style={{ padding: 8 }}>
        <table className="table">
          <thead>
            <tr>
              <th>{t('common.pos')}</th>
              <th>#</th>
              <th></th>
              <th className="num">{t('common.age')}</th>
              <th className="num">{t('common.height')}</th>
              <th className="num">{t('common.ovr')}</th>
              <th>★</th>
              <th style={{ minWidth: 80 }}>{t('common.cond')}</th>
              <th style={{ minWidth: 80 }}>{t('common.morale')}</th>
              <th className="num" title={t('squad.appsHint')}>{t('squad.apps')}</th>
              <th className="num">{t('squad.avgRating')}</th>
              <th className="num" title={t('contracts.title')}>📝</th>
            </tr>
          </thead>
          <tbody>
            {squad.map((p) => (
              <Row key={p.id} p={p} starter={club.lineup.starters.includes(p.id)} listed={listed.has(p.id)} onClick={() => setSel(p.id)} />
            ))}
          </tbody>
        </table>
      </div>
      {sel && g.players[sel] && <PlayerModal id={sel} onClose={() => setSel(null)} />}
    </div>
  );
}

function Row({ p, starter, listed, onClick }: { p: Player; starter: boolean; listed: boolean; onClick: () => void }) {
  const ovr = overall(p);
  const avg = p.stats.apps ? (p.stats.ratingSum / p.stats.apps).toFixed(1) : '-';
  return (
    <tr className="click" onClick={onClick}>
      <td><Pos p={p.position} /></td>
      <td className="muted">{p.shirt}</td>
      <td style={{ minWidth: 150 }}>
        <div className="row" style={{ gap: 6 }}>
          <Nat code={p.nationality} />
          <span style={{ fontWeight: starter ? 800 : 500 }} className="ellipsis">{p.firstName[0]}. {p.lastName}</span>
          <Rarity p={p} />
          <StatusIcons p={p} />
          {listed && <span title={t('squad.listed')}>🏷️</span>}
          {(p.benchStreak ?? 0) >= WANTS_MINUTES && <span title={t('squad.wantsMinutes', { n: p.benchStreak ?? 0 })}>😤</span>}
        </div>
      </td>
      <td className="num">{p.age}</td>
      <td className="num muted small" style={{ whiteSpace: 'nowrap' }}>{cm(p.height)}</td>
      <td className="num"><Ovr v={ovr} /></td>
      <td><Stars ovr={ovr} /></td>
      <td><Bar v={p.condition} /></td>
      <td><Bar v={p.morale} color="var(--accent2)" /></td>
      <td className={`num ${p.stats.apps === 0 ? 'muted' : ''}`}>{p.stats.apps}</td>
      <td className="num">{avg}</td>
      <td className="num small" style={{ whiteSpace: 'nowrap' }}>
        {p.retiring ? <span title={t('contracts.retiring')}>👋</span> : <span className={p.contractYears <= 1 ? 'warn' : 'muted'} title={t('contracts.left', { n: p.contractYears })}>{p.contractYears <= 1 ? '⚠️ ' : ''}{p.contractYears}</span>}
      </td>
    </tr>
  );
}
