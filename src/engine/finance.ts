/**
 * FINANZAS E HINCHADA
 *  - Libro de movimientos: cada ingreso y gasto del club queda registrado por rubro.
 *  - Sponsors: tres lugares (camiseta, estadio y marca deportiva) con ofertas de
 *    distinto riesgo: fijo por día, bono por victoria y bono por objetivo de liga.
 *  - Entradas: el precio cambia la recaudación, la asistencia y el ánimo de la hinchada.
 *  - Inversiones: campaña de marketing (más hinchas) y evento con la hinchada (más ánimo).
 *  - Hinchada: cantidad y ánimo (0-100). El ánimo sube con victorias, ascensos y títulos,
 *    y baja con derrotas, descensos y entradas caras. Afecta la asistencia, el apoyo de
 *    local en el partido, la moral del plantel y las ofertas de sponsors.
 */
import type { GameState } from './career';
import { Rng } from './rng';

export type MoneyKind =
  | 'gate' | 'shop' | 'sponsor' | 'sponsorBonus' | 'prize' | 'sales' | 'base' | 'intl'
  | 'wages' | 'transfers' | 'facilities' | 'compensation' | 'investment';

export const INCOME_KINDS: MoneyKind[] = ['gate', 'shop', 'sponsor', 'sponsorBonus', 'prize', 'intl', 'sales', 'base'];
export const EXPENSE_KINDS: MoneyKind[] = ['wages', 'transfers', 'facilities', 'compensation', 'investment'];

export interface LedgerEntry {
  season: number;
  day: number;
  kind: MoneyKind;
  amount: number;
}

export type SponsorSlot = 'main' | 'stadium' | 'kit';
export type SponsorStyle = 'safe' | 'balanced' | 'risky';

export interface Sponsor {
  id: string;
  name: string;
  slot: SponsorSlot;
  style: SponsorStyle;
  perDay: number;
  winBonus: number;
  /** bono si terminás la liga en este puesto o mejor */
  goalPos: number;
  goalBonus: number;
  seasons: number;
  /** temporadas que le quedan (si ya está firmado) */
  left?: number;
}

export type TicketPrice = 'low' | 'normal' | 'high' | 'premium';
export const TICKET: Record<TicketPrice, { price: number; attendance: number; mood: number }> = {
  low: { price: 0.7, attendance: 1.12, mood: 1 },
  normal: { price: 1, attendance: 1, mood: 0 },
  high: { price: 1.35, attendance: 0.85, mood: -1 },
  premium: { price: 1.75, attendance: 0.66, mood: -2.5 },
};

export type InvestmentKind = 'marketing' | 'fanEvent';
export const INVESTMENTS: Record<InvestmentKind, { cost: number; days: number }> = {
  marketing: { cost: 120_000, days: 7 },
  fanEvent: { cost: 60_000, days: 0 },
};

export interface FinanceState {
  ledger: LedgerEntry[];
  ticket: TicketPrice;
  sponsors: Partial<Record<SponsorSlot, Sponsor>>;
  offers: Sponsor[];
  /** ánimo de la hinchada (0-100) */
  mood: number;
  /** campaña de marketing activa hasta (día de temporada) */
  marketingUntil?: number;
  marketingSeason?: number;
  /** evento con la hinchada: se usó con estos partidos oficiales jugados (uno por partido) */
  fanEventAt?: { season: number; played: number };
  /** prestigio por campeones de selección en el plantel: mejora las ofertas de sponsors de la temporada siguiente */
  prestige?: number;
  /** última asistencia de local y capacidad (para mostrar) */
  lastGate?: { attendance: number; capacity: number };
}

export function finance(s: GameState): FinanceState {
  if (!s.finance) s.finance = { ledger: [], ticket: 'normal', sponsors: {}, offers: [], mood: 60 };
  return s.finance;
}

/** Mueve dinero del club humano y lo anota en el libro. */
export function record(s: GameState, kind: MoneyKind, amount: number) {
  if (!amount) return;
  const club = s.clubs[s.humanClubId];
  club.money += amount;
  const f = finance(s);
  const last = f.ledger[f.ledger.length - 1];
  // los movimientos del mismo día y rubro se agrupan
  if (last && last.season === s.season && last.day === s.day && last.kind === kind) last.amount += amount;
  else f.ledger.push({ season: s.season, day: s.day, kind, amount });
  if (f.ledger.length > 400) f.ledger.splice(0, f.ledger.length - 400);
}

// ------------------------------------------------------------------ hinchada

export type MoodLabel = 'angry' | 'disappointed' | 'normal' | 'happy' | 'euphoric';
export function moodLabel(m: number): MoodLabel {
  return m < 20 ? 'angry' : m < 40 ? 'disappointed' : m < 60 ? 'normal' : m < 80 ? 'happy' : 'euphoric';
}

export function changeMood(s: GameState, delta: number) {
  const f = finance(s);
  f.mood = Math.max(0, Math.min(100, f.mood + delta));
}

/** Factor de asistencia según el ánimo (enojada: va poca gente; eufórica: se llena). */
export function moodAttendance(mood: number): number {
  return 0.6 + 0.55 * (mood / 100);
}

/**
 * Apoyo de local: cuanto más lleno el estadio y más contenta la hinchada, más empuja.
 * Devuelve el factor de rendimiento del local (1.01 a ~1.06).
 */
export function homeSupport(fillRate: number, mood: number): number {
  return 1.01 + 0.05 * Math.min(1, fillRate) * (0.4 + 0.6 * (mood / 100));
}

/** Variación de hinchas tras un partido propio. */
export function fansAfterMatch(fans: number, result: 'W' | 'D' | 'L', mood: number, marketing: boolean): number {
  const m = mood / 100;
  let f = result === 'W' ? 1 + 0.012 + 0.012 * m : result === 'D' ? 1.002 : 1 - 0.004 - 0.008 * (1 - m);
  if (marketing) f += 0.01;
  return Math.max(1000, Math.round(fans * f));
}

// ------------------------------------------------------------------ sponsors

const BRANDS_A = ['Nova', 'Atlas', 'Vértice', 'Cumbre', 'Delta', 'Prisma', 'Faro', 'Órbita', 'Pampa', 'Zenit', 'Austral', 'Kóndor', 'Brío', 'Lumen'];
const BRANDS_B: Record<SponsorSlot, string[]> = {
  main: ['Seguros', 'Bank', 'Energía', 'Telecom', 'Motors', 'Air', 'Café', 'Pay'],
  stadium: ['Arena', 'Park', 'Dome', 'Center'],
  kit: ['Sport', 'Athletic', 'Pro', 'Wear'],
};

const SLOT_SHARE: Record<SponsorSlot, number> = { main: 0.55, stadium: 0.3, kit: 0.15 };

/** Valor base diario de los sponsors según división, hinchas y ánimo. */
export function sponsorBase(level: number, fans: number, mood: number): number {
  return 26_000 * level * (0.8 + Math.min(0.6, fans / 30_000)) * (0.85 + 0.3 * (mood / 100));
}

export function generateOffers(s: GameState, slot?: SponsorSlot): Sponsor[] {
  const f = finance(s);
  const club = s.clubs[s.humanClubId];
  const rng = new Rng(s.rngState ^ 0x50f0);
  const base = sponsorBase(s.leagueLevel, club.fans, f.mood) * (1 + (f.prestige ?? 0));
  const offers: Sponsor[] = [];
  for (const sl of slot ? [slot] : (['main', 'stadium', 'kit'] as SponsorSlot[])) {
    const share = base * SLOT_SHARE[sl];
    for (const style of ['safe', 'balanced', 'risky'] as SponsorStyle[]) {
      const k = style === 'safe' ? [1.0, 0, 0] : style === 'balanced' ? [0.75, 0.9, 6] : [0.45, 2.2, 14];
      const name = `${rng.pick(BRANDS_A)} ${rng.pick(BRANDS_B[sl])}`;
      offers.push({
        id: `${sl}-${style}-${s.season}-${rng.int(0, 1e6)}`,
        name,
        slot: sl,
        style,
        perDay: Math.round((share * k[0] * rng.range(0.92, 1.08)) / 500) * 500,
        winBonus: Math.round((share * k[1] * rng.range(0.9, 1.1)) / 500) * 500,
        goalPos: style === 'safe' ? 0 : style === 'balanced' ? 6 : 3,
        // objetivo de liga: un empujón final (el arriesgado gana algo más que el seguro sólo si cumple)
        goalBonus: Math.round((share * k[2] * 1.1) / 5000) * 5000,
        seasons: rng.pick([1, 2, 3]),
      });
    }
  }
  s.rngState = rng.getState() ^ 0x50f0;
  return offers;
}

export function signSponsor(s: GameState, offerId: string): boolean {
  const f = finance(s);
  const o = f.offers.find((x) => x.id === offerId);
  if (!o || f.sponsors[o.slot]) return false;
  f.sponsors[o.slot] = { ...o, left: o.seasons };
  f.offers = f.offers.filter((x) => x.slot !== o.slot);
  return true;
}

/** Ingreso diario de los sponsors firmados. Sin sponsor, un ingreso mínimo de la federación. */
export function dailySponsorIncome(s: GameState) {
  const f = finance(s);
  const signed = Object.values(f.sponsors);
  for (const sp of signed) if (sp) record(s, 'sponsor', sp.perDay);
  // aporte mínimo de la liga (derechos de TV) para todos
  record(s, 'base', Math.round(6_000 * s.leagueLevel));
}

export function sponsorWinBonus(s: GameState) {
  for (const sp of Object.values(finance(s).sponsors)) if (sp?.winBonus) record(s, 'sponsorBonus', sp.winBonus);
}

/** Fin de temporada: bonos por objetivo, vencimientos y rescisión por descenso. */
export function sponsorsSeasonEnd(s: GameState, position: number, relegated: boolean) {
  const f = finance(s);
  for (const slot of Object.keys(f.sponsors) as SponsorSlot[]) {
    const sp = f.sponsors[slot]!;
    if (sp.goalPos && position <= sp.goalPos) record(s, 'sponsorBonus', sp.goalBonus);
    sp.left = (sp.left ?? 1) - 1;
    if (sp.left <= 0 || (relegated && slot === 'main')) delete f.sponsors[slot];
  }
  f.offers = [];
  const empty = (['main', 'stadium', 'kit'] as SponsorSlot[]).filter((sl) => !f.sponsors[sl]);
  for (const sl of empty) f.offers.push(...generateOffers(s, sl));
  // el prestigio rinde una temporada
  f.prestige = 0;
}

// ------------------------------------------------------------------ inversiones

/** Partidos oficiales (liga y copas) que ya jugó tu club esta temporada. */
function officialPlayed(s: GameState): number {
  return s.fixtures.filter((f) => f.result && (f.homeId === s.humanClubId || f.awayId === s.humanClubId)).length;
}

/** El evento con la hinchada se puede hacer una vez antes de cada partido oficial. */
export function fanEventAvailable(s: GameState): boolean {
  const used = finance(s).fanEventAt;
  return !used || used.season !== s.season || officialPlayed(s) > used.played;
}

export function invest(s: GameState, kind: InvestmentKind): 'noMoney' | 'active' | 'used' | null {
  const f = finance(s);
  const cost = INVESTMENTS[kind].cost * s.leagueLevel;
  if (kind === 'fanEvent' && !fanEventAvailable(s)) return 'used';
  if (s.clubs[s.humanClubId].money < cost) return 'noMoney';
  if (kind === 'marketing') {
    if (f.marketingSeason === s.season && (f.marketingUntil ?? -1) >= s.day) return 'active';
    f.marketingUntil = s.day + INVESTMENTS.marketing.days;
    f.marketingSeason = s.season;
    changeMood(s, 3);
  } else {
    changeMood(s, 12);
    f.fanEventAt = { season: s.season, played: officialPlayed(s) };
  }
  record(s, 'investment', -cost);
  return null;
}

export function marketingActive(s: GameState): boolean {
  const f = finance(s);
  return f.marketingSeason === s.season && (f.marketingUntil ?? -1) >= s.day;
}

/** Totales por rubro de una temporada. */
export function seasonTotals(s: GameState, season = s.season): Record<MoneyKind, number> {
  const out = {} as Record<MoneyKind, number>;
  for (const k of [...INCOME_KINDS, ...EXPENSE_KINDS]) out[k] = 0;
  for (const e of finance(s).ledger) if (e.season === season) out[e.kind] += e.amount;
  return out;
}
