import { expectedHomeSupport, humanClub, squadOf } from '../engine/career';
import { STADIUM_CAPACITY } from '../engine/facilities';
import {
  EXPENSE_KINDS, fanEventAvailable, finance, INCOME_KINDS, INVESTMENTS, invest, marketingActive, moodLabel, seasonTotals, signSponsor, TICKET,
  type InvestmentKind, type MoneyKind, type SponsorSlot, type TicketPrice,
} from '../engine/finance';
import { money, t } from '../i18n';
import { useGame, useGameState } from '../store/game';
import { Bar, Seg, Help } from './common';

const KIND_ICON: Record<MoneyKind, string> = {
  gate: '🎟️', shop: '🛍️', sponsor: '🤝', sponsorBonus: '🎯', prize: '🏆', sales: '💸', base: '📺', intl: '🌍',
  wages: '👕', transfers: '🔨', facilities: '🏗️', compensation: '📄', investment: '📈',
};

const MOOD_EMOJI = { angry: '😡', disappointed: '😞', normal: '😐', happy: '😀', euphoric: '🤩' } as const;

export function FinanceScreen() {
  const g = useGameState();
  const club = humanClub(g);
  const fin = finance(g);
  const totals = seasonTotals(g);
  const income = INCOME_KINDS.reduce((a, k) => a + totals[k], 0);
  const expense = EXPENSE_KINDS.reduce((a, k) => a + totals[k], 0);
  const weeklyWages = squadOf(g, club.id).reduce((a, p) => a + p.wage, 0);
  const sponsorDaily = Object.values(fin.sponsors).reduce((a, sp) => a + (sp?.perDay ?? 0), 0);

  return (
    <div className="col" style={{ gap: 16 }}>
      <h1>{t('finance.title')}</h1>
      <div className="grid3" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))' }}>
        <Stat label={t('common.money')} value={money(club.money)} accent />
        <Stat label={t('finance.seasonIncome')} value={money(income)} />
        <Stat label={t('finance.seasonExpense')} value={money(-expense)} />
        <Stat label={t('finance.balance')} value={`${income + expense >= 0 ? '+' : ''}${money(income + expense)}`} />
        <Stat label={t('finance.dailySponsors')} value={money(sponsorDaily)} />
        <Stat label={t('club.weeklyWages')} value={money(weeklyWages)} />
      </div>

      <FansCard />
      <SponsorsCard />

      <div className="grid2">
        <TicketCard />
        <InvestCard />
      </div>

      <div className="card">
        <div className="row" style={{ gap: 8, marginBottom: 10 }}><h3>{t('finance.breakdown', { n: g.season })}</h3><Help title={t('finance.breakdown', { n: g.season })}><div>{t('finance.breakdownHint')}</div></Help></div>
        <Breakdown totals={totals} />
      </div>
    </div>
  );
}

function Stat({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className="card" style={{ padding: 12 }}>
      <div className="tiny muted">{label}</div>
      <div className="display" style={{ fontSize: '1.5rem', color: accent ? 'var(--accent3)' : undefined, fontVariantNumeric: 'tabular-nums' }}>{value}</div>
    </div>
  );
}

/** Ingresos y gastos por rubro: barras horizontales en una misma escala. */
function Breakdown({ totals }: { totals: Record<MoneyKind, number> }) {
  const rows = [...INCOME_KINDS, ...EXPENSE_KINDS].map((k) => ({ k, v: totals[k] })).filter((r) => r.v !== 0);
  const max = Math.max(1, ...rows.map((r) => Math.abs(r.v)));
  if (!rows.length) return <div className="small muted">{t('finance.noMoves')}</div>;
  return (
    <div className="col" style={{ gap: 6 }}>
      {rows.map(({ k, v }) => (
        <div key={k} className="fin-row" title={`${t(`finance.kinds.${k}`)}: ${money(v)}`}>
          <span className="small ellipsis">{KIND_ICON[k]} {t(`finance.kinds.${k}`)}</span>
          <div className="fin-track">
            <i style={{ width: `${(Math.abs(v) / max) * 100}%`, background: v >= 0 ? 'var(--accent)' : 'var(--accent2)' }} />
          </div>
          <b className="small" style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{v > 0 ? '+' : ''}{money(v)}</b>
        </div>
      ))}
      <div className="row tiny muted" style={{ gap: 14, marginTop: 4 }}>
        <span><i className="legend-sw" style={{ background: 'var(--accent)' }} /> {t('finance.income')}</span>
        <span><i className="legend-sw" style={{ background: 'var(--accent2)' }} /> {t('finance.expense')}</span>
      </div>
    </div>
  );
}

export function FansCard() {
  const g = useGameState();
  const club = humanClub(g);
  const fin = finance(g);
  const label = moodLabel(fin.mood);
  const cap = STADIUM_CAPACITY[club.facilities.stadium.level];
  const support = Math.round((expectedHomeSupport(g) - 1) * 1000) / 10;
  return (
    <div className="card">
      <div className="card-title">
        <h3>📣 {t('fans.title')}</h3>
        {marketingActive(g) && <span className="chip tiny">📈 {t('finance.marketingOn')}</span>}
      </div>
      <div className="grid3" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))' }}>
        <div>
          <div className="tiny muted">{t('club.fans')}</div>
          <div className="display" style={{ fontSize: '1.6rem' }}>{club.fans.toLocaleString()}</div>
        </div>
        <div>
          <div className="tiny muted">{t('fans.mood')}</div>
          <div className="row" style={{ gap: 6 }}>
            <span style={{ fontSize: '1.4rem' }}>{MOOD_EMOJI[label]}</span>
            <b>{t(`fans.labels.${label}`)}</b>
            <span className="tiny muted">{Math.round(fin.mood)}/100</span>
          </div>
          <Bar v={fin.mood} color={fin.mood < 40 ? 'var(--danger)' : fin.mood < 60 ? 'var(--warn)' : 'var(--good)'} />
        </div>
        <div>
          <div className="tiny muted">{t('fans.lastGate')}</div>
          <b>{fin.lastGate ? `${fin.lastGate.attendance.toLocaleString()} / ${fin.lastGate.capacity.toLocaleString()}` : `— / ${cap.toLocaleString()}`}</b>
          {fin.lastGate && <Bar v={fin.lastGate.attendance} max={fin.lastGate.capacity} color="var(--accent)" />}
        </div>
        <div>
          <div className="tiny muted">{t('fans.support')}</div>
          <b className="good">+{support}%</b>
          <div className="tiny muted">{t('fans.supportHint')}</div>
        </div>
      </div>
      <div className="tiny muted" style={{ marginTop: 10 }}>{t(`fans.effects.${label}`)}</div>
    </div>
  );
}

function SponsorsCard() {
  const g = useGameState();
  const { mutate, toast } = useGame.getState();
  const fin = finance(g);
  const slots: SponsorSlot[] = ['main', 'stadium', 'kit'];
  return (
    <div className="card" data-tour="sponsors">
      <div className="row" style={{ gap: 8, marginBottom: 10 }}><h3>🤝 {t('sponsors.title')}</h3><Help title={t('sponsors.title')}><div>{t('sponsors.hint')}</div></Help></div>
      <div className="grid3" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))' }}>
        {slots.map((slot) => {
          const sp = fin.sponsors[slot];
          const offers = fin.offers.filter((o) => o.slot === slot);
          return (
            <div key={slot} className="card flat" style={{ padding: 12 }}>
              <b>{t(`sponsors.slots.${slot}`)}</b>
              {sp ? (
                <div className="col" style={{ gap: 4, marginTop: 6 }}>
                  <div className="row between">
                    <b className="good">{sp.name}</b>
                    <span className={`style-tag ${sp.style}`}>{t(`sponsors.styles.${sp.style}`)}</span>
                  </div>
                  <SponsorTerms sp={sp} />
                  <div className="tiny muted">{t('sponsors.left', { n: sp.left ?? sp.seasons })}</div>
                </div>
              ) : (
                <div className="col" style={{ gap: 8, marginTop: 6 }}>
                  <div className="tiny warn">{t('sponsors.empty')}</div>
                  {offers.map((o) => (
                    <div key={o.id} className="offer">
                      <div className="row between">
                        <b className="small">{o.name}</b>
                        <span className={`style-tag ${o.style}`}>{t(`sponsors.styles.${o.style}`)}</span>
                      </div>
                      <SponsorTerms sp={o} />
                      <div className="row between">
                        <span className="tiny muted">{t('sponsors.duration', { n: o.seasons })}</span>
                        <button
                          className="btn sm accent"
                          onClick={() => {
                            mutate((s) => signSponsor(s, o.id));
                            toast(t('sponsors.signed', { name: o.name }), 'good');
                          }}
                        >
                          {t('sponsors.sign')}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
      <div className="tiny muted" style={{ marginTop: 10 }}>⚠️ {t('sponsors.risk')}</div>
    </div>
  );
}

function SponsorTerms({ sp }: { sp: { perDay: number; winBonus: number; goalPos: number; goalBonus: number } }) {
  return (
    <div className="tiny col" style={{ gap: 2 }}>
      <span>💵 {t('sponsors.perDay', { money: money(sp.perDay) })}</span>
      {sp.winBonus > 0 && <span>✅ {t('sponsors.perWin', { money: money(sp.winBonus) })}</span>}
      {sp.goalPos > 0 && <span>🎯 {t('sponsors.goal', { pos: sp.goalPos, money: money(sp.goalBonus) })}</span>}
    </div>
  );
}

function TicketCard() {
  const g = useGameState();
  const { mutate } = useGame.getState();
  const fin = finance(g);
  const tk = TICKET[fin.ticket];
  return (
    <div className="card">
      <h3 style={{ marginBottom: 8 }}>🎟️ {t('tickets.title')}</h3>
      <Seg<TicketPrice>
        value={fin.ticket}
        onChange={(v) =>
          mutate((s) => {
            finance(s).ticket = v;
          })
        }
        options={(['low', 'normal', 'high', 'premium'] as TicketPrice[]).map((v) => ({ v, label: t(`tickets.levels.${v}`) }))}
      />
      <div className="small col" style={{ gap: 2, marginTop: 10 }}>
        <span>💵 {t('tickets.price', { n: Math.round(tk.price * 100) })}</span>
        <span>👥 {t('tickets.attendance', { n: Math.round(tk.attendance * 100) })}</span>
        <span className={tk.mood < 0 ? 'bad' : tk.mood > 0 ? 'good' : 'muted'}>📣 {t(`tickets.mood.${fin.ticket}`)}</span>
      </div>
    </div>
  );
}

function InvestCard() {
  const g = useGameState();
  const { mutate, toast } = useGame.getState();
  return (
    <div className="card" data-tour="fan-event">
      <h3 style={{ marginBottom: 8 }}>📈 {t('invest.title')}</h3>
      <div className="col" style={{ gap: 10 }}>
        {(['marketing', 'fanEvent'] as InvestmentKind[]).map((k) => {
          const cost = INVESTMENTS[k].cost * g.leagueLevel;
          const active = k === 'marketing' && marketingActive(g);
          const used = k === 'fanEvent' && !fanEventAvailable(g);
          return (
            <div key={k} className="row between wrap">
              <div className="grow" style={{ minWidth: 0 }}>
                <b className="small">{t(`invest.${k}.name`)}</b>
                <div className="tiny muted">{t(`invest.${k}.desc`)}</div>
              </div>
              <button
                className="btn sm primary"
                disabled={active || used || humanClub(g).money < cost}
                onClick={() => {
                  let err: string | null = null;
                  mutate((s) => {
                    err = invest(s, k);
                  });
                  toast(err ? t(`invest.errors.${err}`) : t(`invest.${k}.done`), err ? 'bad' : 'good');
                }}
              >
                {active ? t('finance.marketingOn') : used ? t('invest.fanEvent.used') : money(cost)}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
