import { useEffect, useState } from 'react';
import { now } from '../engine/career';
import { fetchScores, globalPosition, GLOBAL_MIN, type ScoreRow } from '../cloud/eventScores';
import { weekPoints } from '../engine/eventPoints';
import {
  claimTier,
  EVENTS_START,
  eventsActive,
  eventSeasonOf,
  missionsToday,
  TIER_XP,
  TIERS,
  tierOf,
  tierReward,
  unclaimedTiers,
  weekEndsAt,
  weekEvent,
  WEEK_EVENTS,
  WEEK_ICON,
  type TierReward,
} from '../engine/events';
import { evState, eventWeekOf } from '../engine/eventsTrack';
import { cupOf, cupRanking, cupRival, cupStatus, CUP_ROUNDS, roundsOpen, ROUND_MONEY, triesLeft } from '../engine/flashCup';
import { squadOverall } from '../engine/career';
import { claimProde, pickPoints, prodeClaimable, prodeLocked, prodeOf, prodePoints, prodeRanking, prodeToday, PRODE_GOALS, setPick } from '../engine/prode';
import { clubInfo } from '../engine/clubs';
import { collectTrip, FIND_POINTS, REGIONS, releaseFound, scoutOf, scoutRanking, signFound, startTrip, tripStatus, TRIPS_PER_DAY } from '../engine/scoutTrip';
import { overall } from '../engine/player';
import { potentialRange } from '../engine/youth';
import { humanClub } from '../engine/career';
import { claimGoalTarget, goalClaimable, goalRanking, goalsOf, goalTotal, GOAL_TARGETS } from '../engine/goalWeek';
import { PRACTICE_GOALS_PER_DAY } from '../engine/eventsTrack';
import { Nat, Ovr, Pos } from './common';
import { duration, money, t } from '../i18n';
import { useGame, useGameState } from '../store/game';
import { Bar } from './common';
import { useTicker } from './hooks';

const ITEM_ICON = { rest: '🔋', morale: '📣', medic: '🩺' } as const;
const BADGE_ICON = { bronze: '🥉', silver: '🥈', gold: '🥇', legend: '👑', flash: '⚡', prode: '🎯', scout: '🔭', goals: '⚽' } as const;

function rewardText(r: TierReward, level: number): string {
  const parts: string[] = [];
  if (r.badge) parts.push(BADGE_ICON[r.badge]);
  if (r.money) parts.push(`💰${money(r.money * level)}`);
  for (const [k, n] of Object.entries(r.items ?? {})) parts.push(`${ITEM_ICON[k as keyof typeof ITEM_ICON]}×${n}`);
  return parts.join(' ');
}

/** Aviso antes de que arranquen los eventos (cuenta regresiva y lo que viene). */
function Teaser({ tNow, lang }: { tNow: number; lang: string }) {
  return (
    <div className="card" style={{ borderColor: 'var(--accent3)' }}>
      <div className="card-title">
        <h3>🎉 {t('events.soonTitle')}</h3>
        <span className="chip">⏳ {duration(EVENTS_START - tNow)}</span>
      </div>
      <div className="small" style={{ marginBottom: 8 }}>{t('events.soonDesc', { date: new Date(EVENTS_START).toLocaleDateString(lang, { day: 'numeric', month: 'long' }) })}</div>
      <div className="col" style={{ gap: 4 }}>
        {WEEK_EVENTS.map((e, i) => (
          <div key={e} className="small">
            <b>{t('events.week', { n: i + 1 })}:</b> {WEEK_ICON[e]} {t(`events.names.${e}`)} <span className="tiny muted">— {t(`events.short.${e}`)}</span>
          </div>
        ))}
        <div className="small">📅 <b>{t('events.everyDay')}:</b> {t('events.passShort')}</div>
      </div>
    </div>
  );
}

/** Misiones de hoy (3) con su avance. */
function Missions({ compact }: { compact?: boolean }) {
  const g = useGameState();
  const tNow = now(g);
  const list = missionsToday(g, tNow);
  return (
    <div className="col" style={{ gap: compact ? 4 : 8 }}>
      {list.map((m) => (
        <div key={m.id} className="row small" style={{ gap: 8, opacity: m.done ? 0.6 : 1 }}>
          <span style={{ fontSize: '1.1rem' }}>{m.done ? '✅' : m.icon}</span>
          <span className="grow">{t(`events.missions.${m.id}`)}</span>
          <b className="tiny">{m.have}/{m.goal}</b>
        </div>
      ))}
    </div>
  );
}

/** Inicio: aviso de los eventos o el resumen del día (evento de la semana, misiones y pase). */
export function EventsCard() {
  const g = useGameState();
  useTicker(30_000);
  const tNow = now(g);
  if (!eventsActive(tNow)) return <Teaser tNow={tNow} lang={g.lang} />;
  const ev = evState(g, tNow);
  const we = weekEvent(tNow);
  const tier = tierOf(ev);
  const toClaim = unclaimedTiers(g, tNow).length;
  return (
    <div className="card" style={{ borderColor: toClaim ? 'var(--accent3)' : undefined }}>
      <div className="card-title">
        <h3>{WEEK_ICON[we]} {t(`events.names.${we}`)}</h3>
        <span className="chip">⏳ {duration(weekEndsAt(tNow) - tNow)}</span>
      </div>
      <div className="tiny muted" style={{ marginBottom: 6 }}>{t('events.todayMissions')}</div>
      <Missions compact />
      <div className="row between" style={{ marginTop: 10, gap: 8 }}>
        <div className="grow">
          <div className="tiny muted">{t('events.passTier', { n: tier, max: TIERS })}</div>
          <Bar v={ev.xp % TIER_XP} max={TIER_XP} color="var(--accent2)" />
        </div>
        <button className={`btn sm ${toClaim ? 'primary' : 'accent'}`} onClick={() => useGame.getState().go('events')}>
          {toClaim ? `🎁 ${t('events.claimN', { n: toClaim })}` : `${t('events.open')} →`}
        </button>
      </div>
    </div>
  );
}

/** Pantalla de eventos: misiones, la tira del pase para cobrar, insignias y el evento de la semana. */
export function EventsScreen() {
  const g = useGameState();
  const { mutate, toast, go } = useGame.getState();
  useTicker(30_000);
  const tNow = now(g);
  if (!eventsActive(tNow)) {
    return (
      <div className="col" style={{ gap: 16 }}>
        <div className="row between"><h1>🎉 {t('events.title')}</h1><button className="btn" onClick={() => go('home')}>{t('match.backHome')}</button></div>
        <Teaser tNow={tNow} lang={g.lang} />
      </div>
    );
  }
  const ev = evState(g, tNow);
  const tier = tierOf(ev);
  const toClaim = unclaimedTiers(g, tNow);
  const we = weekEvent(tNow);
  const claimAll = () => {
    const got: string[] = [];
    mutate((s) => {
      for (const n of unclaimedTiers(s, tNow)) {
        const r = claimTier(s, tNow, n);
        if (r) got.push(rewardText(r, s.leagueLevel));
      }
    });
    if (got.length) toast(`🎁 ${got.join(' · ')}`, 'good');
  };
  return (
    <div className="col" style={{ gap: 16 }}>
      <div className="row between">
        <h1>🎉 {t('events.title')}</h1>
        <button className="btn" onClick={() => go('home')}>{t('match.backHome')}</button>
      </div>

      {we === 'cup' ? (
        <FlashCupCard />
      ) : we === 'prode' ? (
        <ProdeCard />
      ) : we === 'scout' ? (
        <ScoutCard />
      ) : we === 'goals' ? (
        <GoalWeekCard />
      ) : (
        <div className="card">
          <div className="card-title">
            <h3>{WEEK_ICON[we]} {t(`events.names.${we}`)}</h3>
            <span className="chip">⏳ {duration(weekEndsAt(tNow) - tNow)}</span>
          </div>
          <div className="small">{t(`events.desc.${we}`)}</div>
          <div className="tiny muted" style={{ marginTop: 6 }}>{t('events.comingSoon')}</div>
        </div>
      )}

      <div className="card">
        <div className="card-title">
          <h3>📅 {t('events.todayMissions')}</h3>
          <span className="tiny muted">{t('events.missionsReset')}</span>
        </div>
        <Missions />
      </div>

      <div className="card">
        <div className="card-title">
          <h3>🎟️ {t('events.passTitle', { n: eventSeasonOf(tNow) + 1 })}</h3>
          <span className="chip">{tier} / {TIERS}</span>
        </div>
        <div className="small muted" style={{ marginBottom: 8 }}>{t('events.passDesc')}</div>
        <Bar v={ev.xp % TIER_XP} max={TIER_XP} color="var(--accent2)" />
        <div className="tiny muted" style={{ margin: '4px 0 10px' }}>{t('events.xpNext', { n: TIER_XP - (ev.xp % TIER_XP) })}</div>
        {toClaim.length > 0 && <button className="btn primary block" style={{ marginBottom: 10 }} onClick={claimAll}>🎁 {t('events.claimN', { n: toClaim.length })}</button>}
        <div className="pass-grid">
          {Array.from({ length: TIERS }, (_, i) => i + 1).map((n) => {
            const r = tierReward(n);
            const got = ev.claimed.includes(n);
            const ready = n <= tier && !got;
            return (
              <div key={n} className={`pass-tier ${got ? 'got' : ready ? 'ready' : n <= tier ? '' : 'locked'} ${r.badge ? 'big' : ''}`}>
                <b className="tiny">{n}</b>
                <span className="tiny">{got ? '✅' : rewardText(r, g.leagueLevel)}</span>
              </div>
            );
          })}
        </div>
      </div>

      {ev.badges.length > 0 && (
        <div className="card">
          <h3 style={{ marginBottom: 8 }}>🏅 {t('events.badges')}</h3>
          <div className="row wrap" style={{ gap: 10 }}>
            {ev.badges.map((b) => {
              const [s, kind] = b.split('-') as [string, keyof typeof BADGE_ICON];
              return (
                <span key={b} className="chip">{BADGE_ICON[kind]} {t(`events.badge.${kind}`)} · {t('events.seasonN', { n: Number(s.slice(1)) + 1 })}</span>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

/** Copa Relámpago: las 5 rondas, el rival que sigue, jugar y el ranking de tu liga. */
function FlashCupCard() {
  const g = useGameState();
  const { startCup } = useGame.getState();
  const tNow = now(g);
  const c = cupOf(g, tNow);
  const status = cupStatus(g, tNow);
  const open = roundsOpen(tNow);
  const mine = squadOverall(g, g.humanClubId);
  const rival = c.won < CUP_ROUNDS ? cupRival(g, c.won) : null;
  const rank = cupRanking(g, tNow);
  return (
    <div className="card" style={{ borderColor: status === 'play' ? 'var(--accent3)' : undefined }}>
      <div className="card-title">
        <h3>🏆 {t('events.names.cup')}</h3>
        <span className="chip">⏳ {duration(weekEndsAt(tNow) - tNow)}</span>
      </div>
      <div className="small muted" style={{ marginBottom: 10 }}>{t('events.desc.cup')}</div>
      <div className="flash-ladder">
        {Array.from({ length: CUP_ROUNDS }, (_, r) => {
          const st = r < c.won ? 'won' : r === c.won && status !== 'champion' ? (r < open ? 'next' : 'locked') : 'locked';
          const last = [...c.log].reverse().find((x) => x.round === r && x.win);
          return (
            <div key={r} className={`flash-round ${st}`}>
              <b className="tiny">{t(`flash.rounds.${r}`)}</b>
              <span className="tiny">{st === 'won' ? `✅ ${last ? `${last.score[0]}-${last.score[1]}` : ''}` : st === 'next' ? '⚔️' : r < open ? '·' : `🔒 ${t('flash.day', { n: r + 1 })}`}</span>
              <span className="tiny muted">💰{money(ROUND_MONEY[r] * g.leagueLevel)}</span>
            </div>
          );
        })}
      </div>
      {status === 'champion' && <div className="small good" style={{ marginTop: 10 }}>⚡ {t('flash.youChampion')}</div>}
      {rival && status !== 'champion' && (
        <div className="row between wrap" style={{ marginTop: 10, gap: 8 }}>
          <div className="small">
            {t('flash.next', { round: t(`flash.rounds.${c.won}`) })}: <b>{rival.name}</b>
            <div className="tiny muted">{t('flash.strength', { them: Math.round(rival.q), you: mine })} · {t('flash.tries', { n: triesLeft(g, tNow) })}</div>
          </div>
          {status === 'play' ? (
            <div className="row" style={{ gap: 6 }}>
              <button className="btn primary sm" onClick={() => startCup(true)}>⚡ {t('flash.playLive')}</button>
              <button className="btn sm" onClick={() => startCup(false)}>⏩ {t('flash.playQuick')}</button>
            </div>
          ) : (
            <span className="chip">{status === 'wait' ? `🔒 ${t('flash.waitTomorrow')}` : status === 'noTries' ? `⏳ ${t('flash.noTries')}` : ''}</span>
          )}
        </div>
      )}
      <RankTabs league={rank} />
    </div>
  );
}

/** Prode de la fecha: pronosticar los partidos de hoy, metas de la semana y ranking. */
function ProdeCard() {
  const g = useGameState();
  const { mutate, toast } = useGame.getState();
  const tNow = now(g);
  const list = prodeToday(g, tNow);
  const locked = prodeLocked(g, tNow);
  const p = prodeOf(g, tNow);
  const pts = prodePoints(g, tNow);
  const claimable = prodeClaimable(g, tNow);
  const rank = prodeRanking(g, tNow);
  const pick = (id: string) => p.picks[id] ?? [1, 1];
  const set = (id: string, side: 0 | 1, d: number) =>
    mutate((s) => {
      const cur = prodeOf(s, tNow).picks[id] ?? [1, 1];
      const next: [number, number] = [cur[0], cur[1]];
      next[side] = Math.max(0, Math.min(9, next[side] + d));
      setPick(s, tNow, id, next[0], next[1]);
    });
  const lockAt = list[0]?.scheduledAt;
  return (
    <div className="card" style={{ borderColor: !locked ? 'var(--accent3)' : undefined }}>
      <div className="card-title">
        <h3>🎯 {t('events.names.prode')}</h3>
        <span className="chip">⏳ {duration(weekEndsAt(tNow) - tNow)}</span>
      </div>
      <div className="small muted" style={{ marginBottom: 8 }}>{t('prode.rules')}</div>
      {list.length === 0 ? (
        <div className="small muted">{t('prode.noMatches')}</div>
      ) : (
        <>
          <div className="tiny muted" style={{ marginBottom: 6 }}>
            {locked ? `🔒 ${t('prode.locked')}` : `⏳ ${t('prode.closesIn', { time: duration(lockAt - tNow) })}`}
          </div>
          <div className="col" style={{ gap: 6 }}>
            {list.map((f) => {
              const [h, a] = pick(f.id);
              const has = !!p.picks[f.id];
              const got = has ? pickPoints(p.picks[f.id], f) : null;
              return (
                <div key={f.id} className="prode-row">
                  <div className="prode-names small">
                    <span className="ellipsis">{clubInfo(g, f.homeId).name}</span>
                    <span className="muted">vs</span>
                    <span className="ellipsis" style={{ textAlign: 'right' }}>{clubInfo(g, f.awayId).name}</span>
                  </div>
                  {locked ? (
                    <b className="small" style={{ minWidth: 70, textAlign: 'center' }}>{has ? `${h} - ${a}` : '—'}</b>
                  ) : (
                    <span className="row" style={{ gap: 2 }}>
                      <button className="btn sm ghost" onClick={() => set(f.id, 0, -1)}>−</button>
                      <b style={{ minWidth: 14, textAlign: 'center', opacity: has ? 1 : 0.5 }}>{h}</b>
                      <button className="btn sm ghost" onClick={() => set(f.id, 0, 1)}>+</button>
                      <span className="muted">-</span>
                      <button className="btn sm ghost" onClick={() => set(f.id, 1, -1)}>−</button>
                      <b style={{ minWidth: 14, textAlign: 'center', opacity: has ? 1 : 0.5 }}>{a}</b>
                      <button className="btn sm ghost" onClick={() => set(f.id, 1, 1)}>+</button>
                    </span>
                  )}
                  <span className="tiny" style={{ textAlign: 'center' }}>
                    {f.result ? `${t('prode.result')}: ${f.result.homeGoals}-${f.result.awayGoals}${got !== null ? ` · ${got === 3 ? '🎯 +3' : got === 1 ? '✅ +1' : '❌ 0'}` : ''}` : !has && !locked ? <span className="muted">{t('prode.tapToPick')}</span> : null}
                  </span>
                </div>
              );
            })}
          </div>
        </>
      )}
      <div className="row between" style={{ marginTop: 12 }}>
        <b>{t('prode.points', { n: pts })}</b>
      </div>
      <div className="row wrap" style={{ gap: 6, marginTop: 6 }}>
        {PRODE_GOALS.map((goal, i) => {
          const can = claimable.includes(i);
          const done = p.claimed.includes(i);
          return (
            <button
              key={i}
              className={`btn sm ${can ? 'primary' : ''}`}
              disabled={!can}
              onClick={() => {
                let ok = false;
                mutate((s) => {
                  ok = claimProde(s, tNow, i);
                });
                if (ok) toast(`🎯 ${t('prode.claimed', { n: goal.pts })}`, 'good');
              }}
            >
              {done ? '✅' : can ? '🎁' : '🔒'} {goal.pts} pts · 💰{money(goal.money * g.leagueLevel)}{'badge' in goal ? ' + 🎯' : ''}
            </button>
          );
        })}
      </div>
      <RankTabs league={rank} />
    </div>
  );
}

const TIER_ICON = ['🙂', '😃', '💎'];

/** Expedición de ojeadores: regiones, el viaje, la promesa que traen y el ranking. */
function ScoutCard() {
  const g = useGameState();
  const { mutate, toast } = useGame.getState();
  const tNow = now(g);
  const sc = scoutOf(g, tNow);
  const status = tripStatus(g, tNow);
  const rank = scoutRanking(g, tNow);
  const scouting = humanClub(g).facilities.scouting.level;
  const f = sc.found;
  const away = sc.active;
  const region = away ? REGIONS.find((r) => r.id === away.region) : null;
  return (
    <div className="card" style={{ borderColor: status === 'idle' || status === 'back' || status === 'decide' ? 'var(--accent3)' : undefined }}>
      <div className="card-title">
        <h3>🔭 {t('events.names.scout')}</h3>
        <span className="chip">⏳ {duration(weekEndsAt(tNow) - tNow)}</span>
      </div>
      <div className="small muted" style={{ marginBottom: 8 }}>{t('scoutTrip.rules', { n: TRIPS_PER_DAY })}</div>

      {status === 'away' && away && region && (
        <div className="card flat" style={{ padding: 12 }}>
          <div className="small">{region.icon} {t('scoutTrip.travelling', { region: t(`scoutTrip.regions.${region.id}`) })}</div>
          <Bar v={region.hours * 3_600_000 - (away.endsAt - tNow)} max={region.hours * 3_600_000} color="var(--accent2)" />
          <div className="tiny muted">⏳ {t('scoutTrip.backIn', { time: duration(away.endsAt - tNow) })}</div>
        </div>
      )}
      {status === 'back' && (
        <button className="btn primary block" onClick={() => mutate((s) => void collectTrip(s, tNow))}>🎒 {t('scoutTrip.seeFind')}</button>
      )}
      {status === 'decide' && f && (() => {
        const [lo, hi] = potentialRange(f, scouting);
        return (
          <div className="card flat" style={{ padding: 12, borderColor: f.tier === 2 ? '#eab308' : undefined }}>
            <div className="tiny muted">{TIER_ICON[f.tier]} {t(`scoutTrip.tier.${f.tier}`)}</div>
            <div className="row" style={{ gap: 8, margin: '6px 0' }}>
              <Ovr v={overall(f)} />
              <div>
                <b>{f.firstName} {f.lastName}</b>
                <div className="row small muted" style={{ gap: 6 }}><Nat code={f.nationality} /> <Pos p={f.position} /> <span>{t('common.age')} {f.age}</span></div>
              </div>
            </div>
            <div className="small">📈 {t('common.potential')}: <b>{lo === hi ? hi : `${lo}-${hi}`}</b> · 💵 {t('scoutTrip.wage', { money: money(f.wage) })}</div>
            <div className="row" style={{ gap: 6, marginTop: 8 }}>
              <button
                className="btn primary sm"
                onClick={() => {
                  let r: string = 'none';
                  mutate((s) => {
                    r = signFound(s, tNow);
                  });
                  toast(r === 'ok' ? `✍️ ${t('scoutTrip.signed', { player: f.lastName })}` : t('market.errors.squadFull'), r === 'ok' ? 'good' : 'bad');
                }}
              >
                ✍️ {t('scoutTrip.sign')}
              </button>
              <button className="btn sm ghost" onClick={() => mutate((s) => releaseFound(s, tNow))}>{t('scoutTrip.release')}</button>
            </div>
          </div>
        );
      })()}
      {(status === 'idle' || status === 'limit' || status === 'closed') && (
        <>
          <div className="scout-regions">
            {REGIONS.map((r) => (
              <button key={r.id} className="scout-region" disabled={status !== 'idle'} onClick={() => mutate((s) => void startTrip(s, tNow, r.id))}>
                <span style={{ fontSize: '1.4rem' }}>{r.icon}</span>
                <b className="small">{t(`scoutTrip.regions.${r.id}`)}</b>
                <span className="tiny muted">⏱️ {r.hours} h · 💎 {Math.round((r.gem + scouting * 0.008) * 100)}%</span>
              </button>
            ))}
          </div>
          <div className="tiny muted" style={{ marginTop: 6 }}>{status === 'limit' ? `⏳ ${t('scoutTrip.limit')}` : t('scoutTrip.left', { n: TRIPS_PER_DAY - sc.today })}</div>
        </>
      )}

      {sc.finds.length > 0 && (
        <div className="col" style={{ gap: 2, marginTop: 10 }}>
          <b className="small">{t('scoutTrip.finds')}</b>
          {sc.finds.map((x, i) => (
            <div key={i} className="row tiny" style={{ gap: 6 }}>
              <span>{TIER_ICON[x.tier]}</span>
              <span className="grow">{x.name}{x.signed ? ' ✍️' : ''}</span>
              <span className="muted">+{FIND_POINTS[x.tier]}</span>
            </div>
          ))}
        </div>
      )}

      <RankTabs league={rank} />
    </div>
  );
}

/** Semana del Gol: contador, metas con premios y ranking. */
function GoalWeekCard() {
  const g = useGameState();
  const { mutate, toast } = useGame.getState();
  const tNow = now(g);
  const gs = goalsOf(g, tNow);
  const tot = goalTotal(g, tNow);
  const claimable = goalClaimable(g, tNow);
  const next = GOAL_TARGETS.find((x) => x.goals > tot);
  const rank = goalRanking(g, tNow);
  const practiceToday = gs.day === evState(g, tNow).day ? gs.today : 0;
  return (
    <div className="card" style={{ borderColor: claimable.length ? 'var(--accent3)' : undefined }}>
      <div className="card-title">
        <h3>⚽ {t('events.names.goals')}</h3>
        <span className="chip">⏳ {duration(weekEndsAt(tNow) - tNow)}</span>
      </div>
      <div className="small muted" style={{ marginBottom: 8 }}>{t('goalWeek.rules', { n: PRACTICE_GOALS_PER_DAY })}</div>
      <div className="row" style={{ gap: 12, alignItems: 'flex-end' }}>
        <div className="display" style={{ fontSize: '2.4rem', lineHeight: 1 }}>{tot}</div>
        <div className="grow">
          <div className="tiny muted">{next ? t('goalWeek.next', { n: next.goals - tot }) : t('goalWeek.allDone')}</div>
          <Bar v={tot} max={next?.goals ?? tot} color="var(--accent3)" />
          <div className="tiny muted">{t('goalWeek.split', { o: gs.official, p: gs.practice, today: practiceToday, max: PRACTICE_GOALS_PER_DAY })}</div>
        </div>
      </div>
      <div className="row wrap" style={{ gap: 6, marginTop: 10 }}>
        {GOAL_TARGETS.map((x, i) => {
          const can = claimable.includes(i);
          const done = gs.claimed.includes(i);
          return (
            <button
              key={i}
              className={`btn sm ${can ? 'primary' : ''}`}
              disabled={!can}
              onClick={() => {
                let ok = false;
                mutate((s) => {
                  ok = claimGoalTarget(s, tNow, i);
                });
                if (ok) toast(`⚽ ${t('goalWeek.claimed', { n: x.goals })}`, 'good');
              }}
            >
              {done ? '✅' : can ? '🎁' : '🔒'} {x.goals} ⚽ · 💰{money(x.money * g.leagueLevel)}{x.badge ? ' + 🏅' : ''}
            </button>
          );
        })}
      </div>
      <RankTabs league={rank} />
    </div>
  );
}

/**
 * Ranking del evento en 3 pestañas: tu liga (siempre llena), tus amigos y el global (con cuenta;
 * el global se muestra recién cuando hay suficientes participantes en la semana).
 */
function RankTabs({ league }: { league: { clubId: string; name: string; points: number; you: boolean }[] }) {
  const g = useGameState();
  const user = useGame((s) => s.user);
  const [tab, setTab] = useState<'league' | 'friends' | 'global'>('league');
  const [data, setData] = useState<{ top: ScoreRow[]; count: number; friends: ScoreRow[] } | null | 'loading'>(null);
  const [pos, setPos] = useState<number | null>(null);
  const tNow = now(g);
  const season = eventSeasonOf(tNow);
  const week = eventWeekOf(tNow);
  const mine = weekPoints(g, tNow).points;
  const friendIds = (g.friends ?? []).map((f) => f.team.uid ?? '').filter(Boolean);
  useEffect(() => {
    if (tab === 'league' || !user) return;
    let alive = true;
    setData('loading');
    void fetchScores(season, week, friendIds).then((d) => alive && setData(d));
    if (tab === 'global') void globalPosition(season, week, mine).then((p) => alive && setPos(p));
    return () => {
      alive = false;
    };
    // (se recarga al cambiar de pestaña)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, user?.id, season, week]);
  const myPos = league.findIndex((r) => r.you) + 1;
  const me = { key: 'me', name: humanClub(g).name, sub: g.managerName, points: mine, you: true };
  let rows: { key: string; name: string; sub?: string; points: number; you: boolean }[] = [];
  let note: string | null = null;
  if (tab === 'league') rows = league.map((r) => ({ key: r.clubId, name: r.name, points: r.points, you: r.you }));
  else if (!user) note = t('ranks.needAccount');
  else if (data === 'loading') note = '…';
  else if (!data) note = t('ranks.offline');
  else if (tab === 'friends') {
    rows = [...data.friends.filter((r) => r.user_id !== user.id).map((r) => ({ key: r.user_id, name: r.club, sub: r.manager, points: r.points, you: false })), me].sort((a, b) => b.points - a.points);
    if (rows.length === 1) note = t('ranks.noFriends');
  } else if (data.count < GLOBAL_MIN) note = t('ranks.globalSoon', { n: data.count, min: GLOBAL_MIN });
  else {
    rows = data.top.map((r) => ({ key: r.user_id, name: r.club, sub: r.manager, points: r.points, you: r.user_id === user.id }));
    if (!rows.some((r) => r.you)) rows.push(me);
  }
  return (
    <>
      <div className="row between wrap" style={{ margin: '14px 0 6px', gap: 6 }}>
        <h3>📊 {t('ranks.title')}</h3>
        <div className="row" style={{ gap: 4 }}>
          {(['league', 'friends', 'global'] as const).map((k) => (
            <button key={k} className={`btn sm ${tab === k ? 'accent' : 'ghost'}`} onClick={() => setTab(k)}>{t(`ranks.tabs.${k}`)}</button>
          ))}
        </div>
      </div>
      {tab === 'league' && <div className="tiny muted" style={{ marginBottom: 4 }}>{t('flash.yourPos', { n: myPos, of: league.length })}</div>}
      {tab === 'global' && pos !== null && data && data !== 'loading' && data.count >= GLOBAL_MIN && <div className="tiny muted" style={{ marginBottom: 4 }}>{t('flash.yourPos', { n: pos, of: data.count })}</div>}
      {note && <div className="small muted">{note}</div>}
      <div className="col" style={{ gap: 2 }}>
        {rows.map((r, i) => (
          <div key={r.key} className={`row small ${r.you ? 'rank-you' : ''}`} style={{ gap: 8, padding: '3px 6px', borderRadius: 8 }}>
            <b style={{ width: 26 }}>{i + 1}</b>
            <span className="grow ellipsis">{r.name}{r.you ? ` (${t('flash.you')})` : ''}{r.sub ? <span className="tiny muted"> · {r.sub}</span> : null}</span>
            <b>{r.points}</b>
          </div>
        ))}
      </div>
    </>
  );
}
