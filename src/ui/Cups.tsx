import { useState } from 'react';
import { clubInfo } from '../engine/clubs';
import { CUP_PRIZES, CUP_UNLOCK_LEVEL, cupsUnlocked, groupTable, type Cup, type CupId, type CupTie } from '../engine/cups';
import type { CupStage, Fixture } from '../engine/types';
import { money, t } from '../i18n';
import { useGameState } from '../store/game';
import { Crest, Help, Modal } from './common';
import { ScorersCard } from './Scorers';
import { Bracket } from './Bracket';
import { useMatchDetail } from './MatchDetail';
import { clubCompEntries } from '../engine/scorers';
import type { GameState } from '../engine/career';

const STAGE_ORDER: CupStage[] = ['playoff', 'r32', 'r16', 'qf', 'sf', 'third', 'final'];

/** "Div. 2 · Zona C · 3º" a partir del origen guardado ("2|C|3"). */
export function originLabel(origin?: string): string {
  if (!origin) return '';
  const [div, zone, pos] = origin.split('|');
  return t('cups.origin', { div, zone, pos });
}

function ClubName({ g, id, small }: { g: GameState; id: string; small?: boolean }) {
  const c = clubInfo(g, id);
  return (
    <span className="row" style={{ gap: 6, minWidth: 0 }}>
      <Crest c={c} size={small ? 14 : 16} />
      <span className="ellipsis" style={{ fontWeight: c.isHuman ? 800 : 500 }} title={originLabel(c.origin)}>{c.name}</span>
    </span>
  );
}

export function CupView({ id }: { id: CupId }) {
  const g = useGameState();
  const cup = g.cups?.[id];
  const human = g.humanClubId;
  const [showPrizes, setShowPrizes] = useState(false);
  if (!cup && id !== 'promo' && !cupsUnlocked(g.leagueLevel)) {
    return (
      <div className="card locked">
        <div style={{ fontSize: '2rem' }}>🔒</div>
        <h3>{t(`cups.${id}`)}</h3>
        <div className="small">{t('cups.locked', { n: CUP_UNLOCK_LEVEL })}</div>
        <div className="small muted">{t(`cups.format.${id}`)}</div>
      </div>
    );
  }
  if (!cup && id === 'super') {
    return (
      <div className="card locked">
        <div style={{ fontSize: '2rem' }}>👑</div>
        <h3>{t('cups.super')}</h3>
        <div className="small">{t('cups.format.super')}</div>
        <div className="small muted">{t('cups.superWaiting')}</div>
      </div>
    );
  }
  if (!cup) return <div className="card muted small">{t('cups.pending')}</div>;
  const prizes = CUP_PRIZES[id];
  // la llave se ve desde la primera ronda de eliminación (en la Élite y la Continental, al
  // terminar los grupos)
  const hasBracket = id !== 'super' && cup.ties.some((x) => x.stage === 'r32' || x.stage === 'r16');
  const lvl = cup.level;

  return (
    <div className="col" style={{ gap: 14 }}>
      <div className="card">
        <div className="row between" style={{ gap: 8, alignItems: 'center' }}>
          <h3>{t(`cups.${id}`)}</h3>
          <div className="row" style={{ gap: 6 }}>
            <Help title={t('cups.howItWorks')} icon="📖">
              <div>{t(`cups.format.${id}`)}</div>
            </Help>
            <button className="help-btn" title={t('cups.prizes')} aria-label={t('cups.prizes')} onClick={() => setShowPrizes(true)}>
              💰 <span className="help-q">?</span>
            </button>
          </div>
        </div>
        {!cup.humanIn && <div className="small warn" style={{ marginTop: 8 }}>ℹ️ {t('cups.notQualified', { rule: t(`cups.rules.${id}`) })}</div>}
        {cup.humanIn && <YourRun cup={cup} />}
        {cup.champion && (
          <div className="row" style={{ marginTop: 10, gap: 8 }}>
            🏆 <b>{t('cups.champion', { club: '' })}</b> <ClubName g={g} id={cup.champion} />
          </div>
        )}
      </div>

      {cup.groups.length > 0 && (
        <div>
          <h3 className="section">{t('cups.stages.groups')}</h3>
          <div className="grid3" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))' }}>
            {cup.groups.map((gr) => {
              const rows = groupTable(g, cup, gr);
              const mine = gr.clubIds.includes(human);
              return (
                <div key={gr.name} className="card" style={{ padding: 10, borderColor: mine ? 'var(--accent)' : undefined }}>
                  <div className="row between" style={{ marginBottom: 4 }}>
                    <b>{t('cups.group', { g: gr.name })}</b>
                    <span className="tiny muted">{t('league.p')} · {t('league.gd')} · {t('league.pts')}</span>
                  </div>
                  {rows.map((r, i) => (
                    <div key={r.clubId} className="row small" style={{ padding: '3px 0', borderLeft: `3px solid ${i < 2 ? 'var(--good)' : i === 2 && id === 'elite' ? 'var(--accent3)' : 'transparent'}`, paddingLeft: 6 }}>
                      <span className="grow" style={{ minWidth: 0 }}><ClubName g={g} id={r.clubId} small /></span>
                      <span className="muted tiny" style={{ width: 18, textAlign: 'center' }}>{r.played}</span>
                      <span className="muted tiny" style={{ width: 26, textAlign: 'center' }}>{r.gf - r.ga > 0 ? '+' : ''}{r.gf - r.ga}</span>
                      <b style={{ width: 20, textAlign: 'right' }}>{r.points}</b>
                    </div>
                  ))}
                  <GroupFixtures g={g} cup={cup} group={gr.name} />
                </div>
              );
            })}
          </div>
        </div>
      )}

      {hasBracket && <Bracket g={g} cup={cup} />}
      {hasBracket ? (
        <details className="card" style={{ padding: 12 }}>
          <summary className="small" style={{ cursor: 'pointer', fontWeight: 700 }}>📋 {t('cups.allMatches')}</summary>
          <Stages g={g} cup={cup} />
        </details>
      ) : (
        <Stages g={g} cup={cup} />
      )}

      {showPrizes && (
        <Modal onClose={() => setShowPrizes(false)}>
          <div className="card-title">
            <h3>💰 {t('cups.prizes')}</h3>
            <button className="btn sm ghost" onClick={() => setShowPrizes(false)}>✕</button>
          </div>
        <div className="col small" style={{ gap: 4 }}>
          <PrizeRow label={t('cups.prizeParticipation')} v={prizes.participation * lvl} />
          {prizes.win > 0 && <PrizeRow label={t('cups.prizeWin')} v={prizes.win * lvl} />}
          {prizes.draw > 0 && <PrizeRow label={t('cups.prizeDraw')} v={prizes.draw * lvl} />}
          {Object.entries(prizes.reach).filter(([, v]) => v).map(([st, v]) => (
            <PrizeRow key={st} label={t('cups.prizeReach', { stage: t(`cups.stages.${st}`).toLowerCase() })} v={(v ?? 0) * lvl} />
          ))}
          <PrizeRow label={t('cups.prizeChampion')} v={prizes.champion * lvl} />
          <div className="tiny muted">+ 🎟️ {t('cups.gateNote')}</div>
        </div>
      </Modal>
      )}
      {id !== 'super' && <ScorersCard comp={id} entries={clubCompEntries(g, id)} team={(cid) => clubInfo(g, cid)?.name ?? cid} />}
    </div>
  );
}

function Stages({ g, cup }: { g: GameState; cup: Cup }) {
  return (
    <>
      {STAGE_ORDER.filter((st) => cup.ties.some((x) => x.stage === st)).map((st) => (
        <div key={st}>
          <h3 className="section">{t(`cups.stages.${st}`)}</h3>
          <div className="grid2" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 10 }}>
            {cup.ties.filter((x) => x.stage === st).map((tie) => <TieCard key={tie.id} g={g} tie={tie} />)}
          </div>
        </div>
      ))}
    </>
  );
}

function PrizeRow({ label, v }: { label: string; v: number }) {
  return (
    <div className="row between">
      <span>{label}</span>
      <b style={{ color: 'var(--accent3)' }}>{money(v)}</b>
    </div>
  );
}

function YourRun({ cup }: { cup: Cup }) {
  const won = cup.champion !== undefined && cup.champion === 'human';
  return (
    <div className="small" style={{ marginTop: 8 }}>
      <b>{t('cups.yourRun')}: </b>
      {won ? t('cups.youChampion') : cup.humanOut ? t('cups.eliminated', { stage: t(`cups.stages.${cup.humanOut}`).toLowerCase() }) : t('cups.stillIn', { stage: cup.stage === 'done' ? '' : t(`cups.stages.${cup.stage}`).toLowerCase() })}
    </div>
  );
}

function GroupFixtures({ g, cup, group }: { g: GameState; cup: Cup; group: string }) {
  const list = g.fixtures.filter((f) => f.comp === cup.id && f.group === group).sort((a, b) => (a.day ?? 0) - (b.day ?? 0));
  return (
    <details style={{ marginTop: 6 }}>
      <summary className="tiny muted" style={{ cursor: 'pointer' }}>{t('league.fixtures')}</summary>
      <div className="col" style={{ gap: 2, marginTop: 4 }}>
        {list.map((f) => <MiniFixture key={f.id} g={g} f={f} />)}
      </div>
    </details>
  );
}

function MiniFixture({ g, f }: { g: GameState; f: Fixture }) {
  const h = clubInfo(g, f.homeId);
  const a = clubInfo(g, f.awayId);
  const { openMatch, detail } = useMatchDetail();
  return (
    <div className={`row tiny ${f.result ? 'tap-row' : ''}`} style={{ gap: 6, fontWeight: h.isHuman || a.isHuman ? 800 : 400 }} onClick={() => f.result && openMatch(f.id)}>
      {detail}
      <span className="grow ellipsis right">{h.short}</span>
      <b style={{ minWidth: 34, textAlign: 'center' }}>{f.result ? `${f.result.homeGoals}-${f.result.awayGoals}` : '–'}</b>
      <span className="grow ellipsis">{a.short}</span>
    </div>
  );
}

function TieCard({ g, tie }: { g: GameState; tie: CupTie }) {
  const legs = g.fixtures.filter((f) => f.tieId === tie.id).sort((x, y) => (x.leg ?? 1) - (y.leg ?? 1));
  let ga = 0;
  let gb = 0;
  for (const f of legs) {
    if (!f.result) continue;
    ga += f.homeId === tie.a ? f.result.homeGoals : f.result.awayGoals;
    gb += f.homeId === tie.b ? f.result.homeGoals : f.result.awayGoals;
  }
  const mine = tie.a === g.humanClubId || tie.b === g.humanClubId;
  const { openMatch, detail } = useMatchDetail();
  const played = legs.filter((f) => f.result).map((f) => f.id);
  const side = (id: string) => (
    <div className="row" style={{ gap: 6, opacity: tie.winner && tie.winner !== id ? 0.5 : 1 }}>
      <span className="grow" style={{ minWidth: 0 }}><ClubName g={g} id={id} /></span>
      {tie.winner === id && <span className="good tiny">✔</span>}
    </div>
  );
  return (
    <div className={`card ${played.length ? 'tap-row' : ''}`} style={{ padding: 10, borderColor: mine ? 'var(--accent)' : undefined }} onClick={() => played.length && openMatch(played)}>
      {detail}
      {side(tie.a)}
      {side(tie.b)}
      <div className="row wrap tiny muted" style={{ marginTop: 6, gap: 10 }}>
        {legs.map((f) => (
          <span key={f.id}>
            {tie.legs === 2 ? `${f.leg === 1 ? t('cups.leg1') : t('cups.leg2')}: ` : ''}{f.result ? `${clubInfo(g, f.homeId).short} ${f.result.homeGoals}-${f.result.awayGoals} ${clubInfo(g, f.awayId).short}` : `${t('common.day', { n: (f.day ?? 0) + 1 })}`}
          </span>
        ))}
        {tie.legs === 2 && legs.some((f) => f.result) && <b>{t('cups.aggregate', { a: ga, b: gb })}</b>}
        {tie.pens && <b className="warn">{t('cups.pens', { a: tie.pens[0], b: tie.pens[1] })}</b>}
        {played.length > 0 && <span className="good">📋 {t('detail.open')}</span>}
      </div>
    </div>
  );
}
