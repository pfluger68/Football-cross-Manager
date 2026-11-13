import { useState } from 'react';
import {
  advanceDay, humanClub, matchAvailability, nextHumanFixture, now, squadOf, squadOverall, table, type NewsItem,
} from '../engine/career';
import { duration, money, t } from '../i18n';
import { useGame, useGameState } from '../store/game';
import { countryName, Crest } from './common';
import { clubInfo } from '../engine/clubs';
import type { CrestDesign, Fixture } from '../engine/types';
import { useTicker } from './hooks';
import { OpponentReport } from './OpponentReport';
import { preMatchTips } from '../engine/advice';
import { finance, moodLabel } from '../engine/finance';
import { ACHIEVEMENTS } from '../engine/achievements';
import { Resources } from './Resources';
import { MyCalledPlayers, MyIntlMatches } from './National';
import { FriendlyCard } from './Friendly';
import { RecoveryInfo } from './Recovery';
import { RoundCard } from './RoundCard';
import { AcademyCard } from './Academy';

export function newsText(n: NewsItem): string {
  const p: Record<string, string | number> = { ...n.params };
  if (p.facility) p.facility = t(`club.names.${p.facility}`);
  if (typeof p.money === 'number') p.money = money(p.money);
  if (typeof p.prize === 'number') p.prize = money(p.prize);
  if (p.pos) p.pos = t(`positions.${p.pos}`);
  if (p.cup) p.cup = ['world', 'europe', 'samerica', 'north', 'asia', 'africa'].includes(String(p.cup)) ? t(`intl.${p.cup}`) : t(`cups.${p.cup}`);
  if (p.comp) p.comp = ['world', 'europe', 'samerica', 'north', 'asia', 'africa'].includes(String(p.comp)) ? t(`intl.${p.comp}`) : t(`cups.${p.comp}`);
  if (p.nation) p.nation = countryName(String(p.nation));
  if (p.rival) p.rival = t(`academy.rivals.${p.rival}.name`);
  if (p.place) p.place = t(`intl.places.${p.place}`);
  if (n.type === 'achievement' && p.id) {
    p.name = t(`achievements.list.${p.id}.name`);
    p.item = t(`items.${p.item}`);
  }
  if (p.stage) p.stage = t(`cups.stages.${p.stage}`).toLowerCase();
  if (typeof p.pens === 'string' && p.pens) p.pens = t('cups.pens', { a: p.pens.split('-')[0], b: p.pens.split('-')[1] });
  if (p.reason) {
    const r = String(p.reason);
    p.reason = r === 'participation' ? t('cups.prizeParticipation') : r === 'win' ? t('cups.prizeWin') : r === 'draw' ? t('cups.prizeDraw') : r === 'champion' ? t('cups.prizeChampion') : t('cups.prizeReach', { stage: t(`cups.stages.${r}`).toLowerCase() });
  }
  let s = t(`news.${n.type}`, p);
  if (n.type === 'seasonEnd' && p.outcome) s += ` ${t(`outcome.${p.outcome}`)}`;
  return s;
}

export function Home() {
  const g = useGameState();
  const { go, startLive, quickSim, mutate } = useGame.getState();
  useTicker(1000);
  const [busy, setBusy] = useState(false);
  const club = humanClub(g);
  const f = nextHumanFixture(g);
  const avail = matchAvailability(g);
  const tbl = table(g, now(g));
  const myPos = tbl.findIndex((r) => r.clubId === club.id) + 1;
  const squad = squadOf(g, club.id);
  const injured = squad.filter((p) => p.injuryDays > 0).length;
  const suspended = squad.filter((p) => p.suspensionMatches > 0).length;
  const tired = squad.filter((p) => p.condition < 70 && club.lineup.starters.includes(p.id)).length;
  const last = g.lastMatch;

  const opp = f ? clubInfo(g, f.homeId === club.id ? f.awayId : f.homeId) : null;
  const isHome = f?.homeId === club.id;

  return (
    <div className="col" style={{ gap: 16 }}>
      <div className="card hero">
        <div className="row between wrap" style={{ marginBottom: 12 }}>
          <h2>{t('home.nextMatch')}</h2>
          <div className="row wrap" style={{ gap: 6 }}>
            <span className="chip">🕗 {t('home.leagueTime', { h: `${String(g.matchHour).padStart(2, '0')}:00` })}</span>
            {f && <MatchTag f={f} />}
          </div>
        </div>
        {f && opp ? (
          <>
            <div className="row" style={{ justifyContent: 'space-around', gap: 8 }}>
              <TeamBlock name={isHome ? club.name : opp.name} c={isHome ? club : opp} ovr={squadOverall(g, isHome ? club.id : opp.id)} />
              <div className="center">
                <div className="display" style={{ fontSize: '1.8rem' }}>VS</div>
                <div className="tiny muted">{isHome ? t('home.home') : t('home.away')}</div>
                <div className="tiny muted">
                  {new Date(f.scheduledAt).toLocaleString(g.lang, { weekday: 'short', hour: '2-digit', minute: '2-digit' })}
                </div>
              </div>
              <TeamBlock name={isHome ? opp.name : club.name} c={isHome ? opp : club} ovr={squadOverall(g, isHome ? opp.id : club.id)} />
            </div>
            {opp && <OpponentReport oppId={opp.id} />}
            <div className="row wrap" style={{ justifyContent: 'center', marginTop: 16 }}>
              {avail === 'ready' && (
                <>
                  <button className="btn primary lg" onClick={() => startLive()}>▶ {t('home.playLive')}</button>
                  <button
                    className="btn lg"
                    disabled={busy}
                    onClick={() => {
                      setBusy(true);
                      window.setTimeout(() => {
                        quickSim();
                        setBusy(false);
                      }, 30);
                    }}
                  >
                    ⏩ {t('home.simulate')}
                  </button>
                  <button className="btn lg ghost" onClick={() => go('tactics')}>{t('nav.tactics')}</button>
                </>
              )}
              {avail === 'waiting' && <div className="chip">⏳ {t('home.waiting', { time: duration(f.scheduledAt - now(g)) })}</div>}
              {avail === 'dayDone' && (
                <div className="col center" style={{ alignItems: 'center' }}>
                  <div className="muted small">{t('home.dayDone')}</div>
                  {g.scheduleMode === 'fixed' && <div className="chip">⏳ {t('home.waiting', { time: duration(f.scheduledAt - now(g)) })}</div>}
                  {g.scheduleMode === 'free' && (
                    <button className="btn primary" onClick={() => mutate((s) => advanceDay(s))}>{t('home.nextDay')} →</button>
                  )}
                </div>
              )}
            </div>
          </>
        ) : (
          <div className="col center" style={{ alignItems: 'center' }}>
            <div>{t('home.seasonOver')}</div>
            {g.scheduleMode === 'fixed' && (
              <div className="chip">⏳ {t('home.newSeasonIn', { time: duration(g.seasonStart + 28 * 24 * 3600_000 - now(g)) })}</div>
            )}
            {g.scheduleMode === 'free' && (
              <button className="btn primary" onClick={() => mutate((s) => advanceDay(s))}>{t('home.nextDay')} →</button>
            )}
          </div>
        )}
      </div>

      <RoundCard />

      <AcademyCard />

      {f && <PreMatchTips />}

      {g.intl && <IntlHomeCard />}

      <FriendlyCard />

      <GuideCard />

      <div className="grid2">
        <div className="card">
          <div className="card-title">
            <h3>{t('league.title')}</h3>
            <button className="btn sm ghost" onClick={() => go('league')}>→</button>
          </div>
          <div className="row between">
            <div>
              <div className="muted small">{t('home.position')}</div>
              <div className="display" style={{ fontSize: '2.4rem' }}>{myPos}º</div>
            </div>
            <div className="col" style={{ gap: 4, flex: 1, maxWidth: 260 }}>
              {tbl.slice(Math.max(0, myPos - 3), Math.max(0, myPos - 3) + 5).map((r) => {
                const c = g.clubs[r.clubId];
                const pos = tbl.indexOf(r) + 1;
                return (
                  <div key={r.clubId} className="row small" style={{ fontWeight: r.clubId === club.id ? 800 : 500 }}>
                    <span className="muted" style={{ width: 20 }}>{pos}</span>
                    <Crest c={c} size={14} />
                    <span className="grow ellipsis">{c.name}</span>
                    <b>{r.points}</b>
                  </div>
                );
              })}
            </div>
          </div>
          {last && (
            <div style={{ marginTop: 12 }} className="row between">
              <div className="small">
                <span className="muted">{t('home.lastResult')}: </span>
                <b>
                  {g.clubs[last.homeId]?.short ?? '?'} {last.result.score[0]} - {last.result.score[1]} {g.clubs[last.awayId]?.short ?? '?'}
                </b>
              </div>
              <button className="btn sm" onClick={() => go('report')}>{t('home.viewReport')}</button>
            </div>
          )}
        </div>

        <div className="card">
          <div className="card-title">
            <h3>{t('home.alerts')}</h3>
            <button className="btn sm ghost" onClick={() => go('squad')}>→</button>
          </div>
          <div className="col small" style={{ gap: 8 }}>
            <div>💪 {t('home.teamStrength')}: <b>{squadOverall(g, club.id)}</b></div>
            <div><RecoveryInfo compact /></div>
            <button className="link-btn" onClick={() => go('finance')}>
              📣 {t('fans.title')}: {t(`fans.labels.${moodLabel(finance(g).mood)}`)} · {club.fans.toLocaleString()}
            </button>
            <button className="link-btn" onClick={() => go('club')}>🏅 {t('achievements.title')}: {Object.keys(g.achievements ?? {}).length} / {ACHIEVEMENTS.length}</button>
            {(['main', 'stadium', 'kit'] as const).some((sl) => !finance(g).sponsors[sl]) && (
              <button className="link-btn warn" onClick={() => go('finance')}>{t('sponsors.alert')}</button>
            )}
            {tired > 0 && <div className="warn">⚠️ {t('home.lowCondition', { n: tired })}</div>}
            {injured > 0 && <div className="bad">🩹 {t('home.injuredCount', { n: injured })}</div>}
            {suspended > 0 && <div className="bad">🟥 {t('home.suspendedCount', { n: suspended })}</div>}
            {(g.youth?.candidates.length ?? 0) > 0 && (
              <button className="link-btn good" onClick={() => go('squad')}>{t('youth.waiting', { n: g.youth!.candidates.length })}</button>
            )}
            {Object.entries(club.facilities)
              .filter(([, fa]) => fa.upgradeEndsAt)
              .map(([k, fa]) => (
                <div key={k}>🏗️ {t(`club.names.${k}`)}: {duration(fa.upgradeEndsAt! - now(g))}</div>
              ))}
          </div>
        </div>
      </div>

      <Resources />

      <div className="card">
        <div className="card-title"><h3>{t('home.news')}</h3></div>
        {g.news.length === 0 && <div className="muted small">{t('home.noNews')}</div>}
        <div className="col" style={{ gap: 6 }}>
          {g.news.slice(0, 12).map((n) => (
            <div key={n.id} className="row small" style={{ alignItems: 'flex-start' }}>
              <span className="muted tiny" style={{ minWidth: 70 }}>
                {new Date(n.time).toLocaleString(g.lang, { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
              </span>
              <span>{newsText(n)}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Etiqueta de competición del partido: "Liga · Fecha 5", "Copa Élite · Grupo C", "Copa Nacional · Octavos (ida)". */
export function MatchTag({ f }: { f: Fixture }) {
  const comp = f.comp ?? 'league';
  let detail: string;
  if (comp === 'league') detail = t('home.matchday', { n: f.round + 1, total: 26 });
  else if (f.stage === 'groups') detail = t('cups.group', { g: f.group ?? '' });
  else detail = `${t(`cups.stages.${f.stage}`)}${f.leg ? ` (${f.leg === 1 ? t('cups.leg1') : t('cups.leg2')})` : ''}`;
  return (
    <span className={`comp-tag ${comp}`}>
      {t(`cups.${comp}`)} · {detail}
    </span>
  );
}

function TeamBlock({ name, c, ovr }: { name: string; c: { colors: { primary: string; secondary: string }; short: string; crest?: CrestDesign }; ovr: number }) {
  return (
    <div className="col center" style={{ alignItems: 'center', gap: 6, flex: 1, minWidth: 0 }}>
      <Crest c={c} size={56} />
      <div style={{ fontWeight: 800 }} className="ellipsis">{name}</div>
      <div className="tiny muted">{t('common.ovr')} {ovr}</div>
    </div>
  );
}

function PreMatchTips() {
  const g = useGameState();
  const go = useGame((st) => st.go);
  const tips = preMatchTips(g);
  return (
    <div className="card">
      <div className="card-title">
        <h3>📝 {t('tips.title')}</h3>
        <button className="btn sm" onClick={() => go('tactics')}>{t('tips.goTactics')} →</button>
      </div>
      <div className="col small" style={{ gap: 6 }}>
        {tips.map((tip) => (
          <div key={tip.kind} className={tip.level === 'bad' ? 'bad' : tip.level === 'warn' ? 'warn' : tip.level === 'good' ? 'good' : ''}>
            {t(`tips.${tip.kind}`, { n: tip.n ?? 0, players: (tip.players ?? []).join(', ') })}
          </div>
        ))}
      </div>
    </div>
  );
}

const GUIDE_KEY = 'fcm-guide-hidden';

function GuideCard() {
  const startPractice = useGame((st) => st.startPractice);
  const go = useGame((st) => st.go);
  const [hidden, setHidden] = useState(() => {
    try {
      return localStorage.getItem(GUIDE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const toggle = () => {
    const v = !hidden;
    setHidden(v);
    try {
      if (v) localStorage.setItem(GUIDE_KEY, '1');
      else localStorage.removeItem(GUIDE_KEY);
    } catch {
      /* sin almacenamiento */
    }
  };
  const sections = ['home', 'squad', 'tactics', 'training', 'league', 'market', 'club', 'resources'] as const;
  return (
    <div className="card">
      <div className="card-title">
        <h3>📘 {t('guide.title')}</h3>
        <button className="btn sm ghost" onClick={toggle}>{hidden ? t('guide.show') : t('guide.hide')}</button>
      </div>
      {!hidden && (
        <>
          <div className="grid2" style={{ gap: 8, gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))' }}>
            {sections.map((k) => (
              <button
                key={k}
                className="guide-item"
                onClick={() => k !== 'home' && go(k === 'resources' ? 'club' : k)}
              >
                <b>{k === 'resources' ? t('items.title') : t(`nav.${k}`)}</b>
                <span className="small muted">{t(`guide.sections.${k}`)}</span>
              </button>
            ))}
          </div>
          <div className="row wrap" style={{ marginTop: 12 }}>
            <button className="btn accent" onClick={startPractice}>🎓 {t('guide.practice')}</button>
            <span className="tiny muted">{t('guide.practiceDesc')}</span>
          </div>
        </>
      )}
    </div>
  );
}

function IntlHomeCard() {
  const g = useGameState();
  const go = useGame((st) => st.go);
  const intl = g.intl!;
  const names = intl.tournaments.map((x) => t(`intl.${x.id}`)).join(' · ');
  return (
    <div className="card" style={{ borderColor: '#38bdf8' }}>
      <div className="card-title">
        <h3>🌍 {intl.kind === 'world' ? t('intl.world') : t('intl.title')}</h3>
        <button className="btn sm" onClick={() => go('league')}>→</button>
      </div>
      {intl.kind === 'continental' && <div className="tiny muted" style={{ marginBottom: 8 }}>{names}</div>}
      <div className="grid2">
        <div>
          <div className="tiny muted" style={{ marginBottom: 4 }}>{t('intl.yourPlayers')}</div>
          <MyCalledPlayers />
        </div>
        <div>
          <MyIntlMatches limit={3} />
        </div>
      </div>
    </div>
  );
}
