import { now } from '../engine/career';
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
import { evState } from '../engine/eventsTrack';
import { duration, money, t } from '../i18n';
import { useGame, useGameState } from '../store/game';
import { Bar } from './common';
import { useTicker } from './hooks';

const ITEM_ICON = { rest: '🔋', morale: '📣', medic: '🩺' } as const;
const BADGE_ICON = { bronze: '🥉', silver: '🥈', gold: '🥇', legend: '👑' } as const;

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

      <div className="card">
        <div className="card-title">
          <h3>{WEEK_ICON[we]} {t(`events.names.${we}`)}</h3>
          <span className="chip">⏳ {duration(weekEndsAt(tNow) - tNow)}</span>
        </div>
        <div className="small">{t(`events.desc.${we}`)}</div>
        <div className="tiny muted" style={{ marginTop: 6 }}>{t('events.comingSoon')}</div>
      </div>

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
