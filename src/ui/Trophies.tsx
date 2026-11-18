/**
 * SALA DE TROFEOS: las copas dibujadas en una vitrina con estantes. Cada competencia tiene su
 * propio trofeo; los ganados brillan (con cuántas veces) y los que faltan se ven como sombra.
 */
import { useId } from 'react';
import { t } from '../i18n';
import { useGameState } from '../store/game';

export type TrophyKind = 'league' | 'super' | 'elite' | 'continental' | 'national' | 'promo' | 'scorer';

const METAL: Record<TrophyKind, 'gold' | 'silver'> = {
  league: 'gold', super: 'gold', elite: 'gold', continental: 'silver', national: 'silver', promo: 'gold', scorer: 'gold',
};

/** Dibujo del trofeo (100 x 130). */
export function TrophySvg({ kind, won, size = 70 }: { kind: TrophyKind; won: boolean; size?: number }) {
  const id = useId().replace(/:/g, '');
  const metal = METAL[kind];
  const g = `url(#m${id})`;
  const dark = metal === 'gold' ? '#92400e' : '#475569';
  const base = <><rect x="30" y="112" width="40" height="12" rx="2" fill="#3b2a1a" /><rect x="34" y="104" width="32" height="9" rx="2" fill="#5b3a1e" /></>;
  let body: React.ReactNode;
  if (kind === 'league') {
    // la copa clásica de la liga: asas grandes
    body = (
      <>
        <path d="M22 18 Q8 18 10 34 Q12 50 32 54" fill="none" stroke={g} strokeWidth="6" />
        <path d="M78 18 Q92 18 90 34 Q88 50 68 54" fill="none" stroke={g} strokeWidth="6" />
        <path d="M22 12 H78 Q78 58 50 70 Q22 58 22 12 Z" fill={g} stroke={dark} strokeWidth="1.5" />
        <rect x="45" y="70" width="10" height="20" fill={g} />
        <path d="M34 92 H66 L62 104 H38 Z" fill={g} stroke={dark} strokeWidth="1" />
      </>
    );
  } else if (kind === 'elite') {
    // la Élite: copa alta y fina con una estrella arriba
    body = (
      <>
        <path d="M50 2 L53.5 10 L62 10 L55 15 L58 23 L50 18 L42 23 L45 15 L38 10 L46.5 10 Z" fill={g} stroke={dark} strokeWidth="0.8" />
        <path d="M30 26 H70 Q70 62 50 72 Q30 62 30 26 Z" fill={g} stroke={dark} strokeWidth="1.5" />
        <path d="M30 32 Q18 34 22 46 Q26 54 36 56" fill="none" stroke={g} strokeWidth="4" />
        <path d="M70 32 Q82 34 78 46 Q74 54 64 56" fill="none" stroke={g} strokeWidth="4" />
        <rect x="46" y="72" width="8" height="22" fill={g} />
        <path d="M36 94 H64 L60 104 H40 Z" fill={g} stroke={dark} strokeWidth="1" />
      </>
    );
  } else if (kind === 'continental') {
    // la Continental: copa ancha "de orejas grandes"
    body = (
      <>
        <path d="M24 22 Q2 16 6 40 Q10 60 34 58" fill="none" stroke={g} strokeWidth="7" />
        <path d="M76 22 Q98 16 94 40 Q90 60 66 58" fill="none" stroke={g} strokeWidth="7" />
        <ellipse cx="50" cy="16" rx="28" ry="6" fill={g} stroke={dark} strokeWidth="1" />
        <path d="M22 16 Q22 62 50 70 Q78 62 78 16 Z" fill={g} stroke={dark} strokeWidth="1.5" />
        <rect x="45" y="70" width="10" height="22" fill={g} />
        <ellipse cx="50" cy="96" rx="16" ry="6" fill={g} stroke={dark} strokeWidth="1" />
      </>
    );
  } else if (kind === 'national') {
    // la Nacional: un escudo sobre un pedestal
    body = (
      <>
        <path d="M50 8 L80 18 V44 Q80 70 50 82 Q20 70 20 44 V18 Z" fill={g} stroke={dark} strokeWidth="2" />
        <path d="M50 20 L70 27 V45 Q70 62 50 71 Q30 62 30 45 V27 Z" fill="none" stroke={dark} strokeWidth="1.5" opacity="0.6" />
        <path d="M50 30 L54 40 L64 40 L56 46 L59 56 L50 50 L41 56 L44 46 L36 40 L46 40 Z" fill={dark} opacity="0.55" />
        <rect x="44" y="82" width="12" height="12" fill={g} />
        <path d="M34 94 H66 L62 104 H38 Z" fill={g} stroke={dark} strokeWidth="1" />
      </>
    );
  } else if (kind === 'promo') {
    // la Copa de Ascenso: copa con alas (subir)
    body = (
      <>
        <path d="M28 34 Q6 26 4 10 Q18 22 30 24 Z" fill={g} stroke={dark} strokeWidth="1" />
        <path d="M72 34 Q94 26 96 10 Q82 22 70 24 Z" fill={g} stroke={dark} strokeWidth="1" />
        <path d="M28 16 H72 Q72 58 50 68 Q28 58 28 16 Z" fill={g} stroke={dark} strokeWidth="1.5" />
        <path d="M50 28 L58 42 H53 V54 H47 V42 H42 Z" fill={dark} opacity="0.55" />
        <rect x="45" y="68" width="10" height="24" fill={g} />
        <path d="M36 92 H64 L60 104 H40 Z" fill={g} stroke={dark} strokeWidth="1" />
      </>
    );
  } else if (kind === 'super') {
    // la Supercopa: copa con corona
    body = (
      <>
        <path d="M30 4 L38 14 L50 2 L62 14 L70 4 L68 20 H32 Z" fill={g} stroke={dark} strokeWidth="1" />
        <circle cx="50" cy="8" r="2.5" fill="#ef4444" />
        <path d="M24 22 H76 Q76 64 50 74 Q24 64 24 22 Z" fill={g} stroke={dark} strokeWidth="1.5" />
        <path d="M24 28 Q10 30 14 44 Q18 54 30 56" fill="none" stroke={g} strokeWidth="5" />
        <path d="M76 28 Q90 30 86 44 Q82 54 70 56" fill="none" stroke={g} strokeWidth="5" />
        <rect x="45" y="74" width="10" height="18" fill={g} />
        <path d="M34 92 H66 L62 104 H38 Z" fill={g} stroke={dark} strokeWidth="1" />
      </>
    );
  } else {
    // botín de oro (goleador)
    body = (
      <>
        <path d="M30 14 H52 V58 Q70 60 84 70 Q90 76 84 82 H24 Q20 82 22 74 Z" fill={g} stroke={dark} strokeWidth="1.5" />
        <path d="M30 26 H52 M30 36 H52 M30 46 H52" stroke={dark} strokeWidth="1.5" opacity="0.5" />
        {[34, 46, 58, 70].map((x) => <rect key={x} x={x} y="82" width="5" height="6" fill={dark} />)}
        <rect x="40" y="88" width="20" height="16" fill="#5b3a1e" />
      </>
    );
  }
  return (
    <svg width={size} height={size * 1.3} viewBox="0 0 100 130" className={`trophy-svg ${won ? 'won' : 'locked'}`} aria-hidden="true">
      <defs>
        <linearGradient id={`m${id}`} x1="0" x2="1" y1="0" y2="1">
          {won && metal === 'gold' && (
            <>
              <stop offset="0" stopColor="#fff7c2" />
              <stop offset="0.35" stopColor="#facc15" />
              <stop offset="0.7" stopColor="#d97706" />
              <stop offset="1" stopColor="#fde68a" />
            </>
          )}
          {won && metal === 'silver' && (
            <>
              <stop offset="0" stopColor="#ffffff" />
              <stop offset="0.4" stopColor="#cbd5e1" />
              <stop offset="0.75" stopColor="#64748b" />
              <stop offset="1" stopColor="#e2e8f0" />
            </>
          )}
          {!won && (
            <>
              <stop offset="0" stopColor="#334155" />
              <stop offset="1" stopColor="#1e293b" />
            </>
          )}
        </linearGradient>
      </defs>
      {body}
      {base}
    </svg>
  );
}

/** La sala de trofeos con estantes: cuántas veces ganaste cada cosa. */
export function TrophyRoom() {
  const g = useGameState();
  const cab = g.cabinet ?? [];
  const nowWon = (id: string) => g.cups?.[id as 'elite']?.champion === g.humanClubId;
  const cupCount = (id: string) => cab.filter((c) => c.cups.some((x) => x.id === id && x.finish === 'champion')).length + (nowWon(id) ? 1 : 0);
  const items: { kind: TrophyKind; name: string; n: number; show: boolean }[] = [
    { kind: 'league', name: t('vitrina.leagueTitle'), n: cab.filter((c) => c.position === 1).length, show: true },
    { kind: 'super', name: t('cups.super'), n: cupCount('super'), show: g.leagueLevel >= 2 || cupCount('super') > 0 },
    { kind: 'elite', name: t('cups.elite'), n: cupCount('elite'), show: true },
    { kind: 'continental', name: t('cups.continental'), n: cupCount('continental'), show: true },
    { kind: 'national', name: t('cups.national'), n: cupCount('national'), show: true },
    { kind: 'promo', name: t('cups.promo'), n: cupCount('promo'), show: true },
    { kind: 'scorer', name: t('vitrina.scorerAwards'), n: cab.reduce((a, c) => a + c.awards.length, 0) + (g.seasonAwards ?? []).filter((a) => a.mine).length, show: true },
  ];
  const list = items.filter((x) => x.show);
  // los ganados primero
  list.sort((a, b) => Number(b.n > 0) - Number(a.n > 0));
  return (
    <div className="trophy-room">
      <div className="tr-shelf">
        {list.map((x) => (
          <div key={x.kind} className={`tr-item ${x.n > 0 ? 'won' : ''}`}>
            {x.n > 0 && <span className="tr-glow" />}
            <TrophySvg kind={x.kind} won={x.n > 0} size={62} />
            {x.n > 0 && <span className="tr-count">×{x.n}</span>}
            <span className="tr-name">{x.name}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
