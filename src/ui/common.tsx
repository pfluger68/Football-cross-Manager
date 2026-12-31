import { useEffect, useState, type ReactNode } from 'react';
import { positionLine, stars } from '../engine/player';
import { crestOf } from '../engine/design';
import type { CrestDesign, Player, Position } from '../engine/types';
import { CrestSvg } from './design';
import { t } from '../i18n';
import { useGame } from '../store/game';
import { ConfirmHost } from './confirm';
import { useBackClose } from './history';

export function flag(code: string): string {
  if (!code || code.length !== 2) return '🏳️';
  if (code === 'GB') return '🏴󠁧󠁢󠁥󠁮󠁧󠁿';
  return String.fromCodePoint(...[...code.toUpperCase()].map((c) => 0x1f1a5 + c.charCodeAt(0)));
}

/** Nombre del país en el idioma del juego (por ejemplo "Argentina"). */
export function countryName(code: string): string {
  if (code === 'GB') return document.documentElement.lang === 'en' ? 'England' : 'Inglaterra';
  try {
    const dn = new Intl.DisplayNames([document.documentElement.lang || 'es'], { type: 'region' });
    return dn.of(code) ?? code;
  } catch {
    return code;
  }
}

/** Nacionalidad: bandera (si el sistema la muestra) + código de 3 letras legible en cualquier PC. */
export function Nat({ code, full }: { code: string; full?: boolean }) {
  const name = countryName(code);
  return (
    <span className="nat" title={name}>
      <span className="nat-flag" aria-hidden="true">{flag(code)}</span>
      <span className="nat-code">{full ? name : NAT3[code] ?? code}</span>
    </span>
  );
}

const NAT3: Record<string, string> = {
  AR: 'ARG', UY: 'URU', ES: 'ESP', CO: 'COL', MX: 'MEX', CL: 'CHI', PY: 'PAR', IT: 'ITA', BR: 'BRA', PT: 'POR', FR: 'FRA', DE: 'ALE',
  NL: 'PBA', GB: 'ING', BE: 'BEL', HR: 'CRO', RS: 'SRB', PL: 'POL', DK: 'DIN', SN: 'SEN', CI: 'CIV', GH: 'GHA', NG: 'NGA', MA: 'MAR',
  SE: 'SUE', CH: 'SUI', AT: 'AUT', UA: 'UCR', EC: 'ECU', PE: 'PER', VE: 'VEN', BO: 'BOL', US: 'USA', CA: 'CAN', JM: 'JAM', CR: 'CRC',
  PA: 'PAN', HN: 'HON', SV: 'SLV', JP: 'JPN', KR: 'KOR', CN: 'CHN', AU: 'AUS', SA: 'KSA', QA: 'QAT', IR: 'IRN', UZ: 'UZB', EG: 'EGI',
  DZ: 'ALG', TN: 'TUN', CM: 'CMR', ML: 'MLI', ZA: 'RSA',
};

export function ovrColor(v: number): string {
  if (v >= 80) return '#22d3a6';
  if (v >= 70) return '#4ade80';
  if (v >= 60) return '#a3e635';
  if (v >= 50) return '#facc15';
  if (v >= 40) return '#fb923c';
  return '#f87171';
}

export function Ovr({ v }: { v: number }) {
  return (
    <span className="ovr" style={{ background: ovrColor(v) + '26', color: ovrColor(v) }}>
      {v}
    </span>
  );
}

export function Pos({ p }: { p: Position }) {
  return <span className={`pos ${positionLine(p) === 'GK' ? 'GK' : positionLine(p)}`}>{t(`positions.${p}`)}</span>;
}

/** Estrellas relativas a tu división actual (sólo visual: las habilidades no cambian). */
export function Stars({ ovr }: { ovr: number }) {
  const level = useGame((st) => st.game?.leagueLevel ?? 1);
  const s = stars(ovr, level);
  const full = Math.floor(s);
  const half = s - full >= 0.5;
  return (
    <span className="stars" title={t('common.starsHint', { s, n: level })}>
      {'★'.repeat(full)}
      {half ? <span style={{ opacity: 0.6 }}>★</span> : ''}
      <span style={{ opacity: 0.2 }}>{'★'.repeat(5 - full - (half ? 1 : 0))}</span>
    </span>
  );
}

export function Bar({ v, color, max = 100 }: { v: number; color?: string; max?: number }) {
  const pct = Math.max(0, Math.min(100, (v / max) * 100));
  const c = color ?? (pct > 75 ? 'var(--good)' : pct > 50 ? 'var(--warn)' : 'var(--danger)');
  return (
    <div className="bar">
      <i style={{ width: `${pct}%`, background: c }} />
    </div>
  );
}

export function Rarity({ p }: { p: Player }) {
  if (p.rarity === 'normal') return null;
  return <span className={`rarity ${p.rarity}`}>{t(p.rarity === 'legend' ? 'common.legend' : 'common.talent')}</span>;
}

export function StatusIcons({ p }: { p: Player }) {
  return (
    <>
      {p.injuryDays > 0 && <span title={t('common.injured')}>🩹</span>}
      {p.suspensionMatches > 0 && <span title={t('common.suspended')}>🟥</span>}
    </>
  );
}

/** Escudo de un club (usa su diseño o uno por defecto a partir de sus colores). */
export function Crest({ c, size = 32 }: { c: { colors: { primary: string; secondary: string }; short: string; crest?: CrestDesign }; size?: number }) {
  return <CrestSvg d={crestOf(c)} size={size} />;
}

export function Seg<T extends string | number>({ value, options, onChange }: { value: T; options: { v: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="seg">
      {options.map((o) => (
        <button key={String(o.v)} className={o.v === value ? 'on' : ''} onClick={() => onChange(o.v)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label?: string }) {
  return <button type="button" className={`toggle ${on ? 'on' : ''}`} onClick={() => onChange(!on)} role="switch" aria-checked={on} aria-label={label} />;
}

export function Modal({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  useBackClose(onClose);
  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        {children}
      </div>
    </div>
  );
}

/** Avisos: de a uno, abajo (sobre el menú) para no tapar el marcador ni las X; se cierran al tocarlos. */
export function Toasts() {
  const toasts = useGame((s) => s.toasts);
  const cur = toasts[0];
  const close = (id: number) => useGame.setState({ toasts: useGame.getState().toasts.filter((x) => x.id !== id) });
  useEffect(() => {
    if (!cur) return;
    // (si hay más esperando, cada uno dura un poco menos)
    const h = window.setTimeout(() => close(cur.id), toasts.length > 1 ? 2400 : 3200);
    return () => window.clearTimeout(h);
  }, [cur?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <div className="toasts" aria-live="polite">
        {cur && (
          <button key={cur.id} type="button" className={`toast ${cur.kind}`} onClick={() => close(cur.id)}>
            {cur.text}
            {toasts.length > 1 && <span className="toast-more">+{toasts.length - 1}</span>}
          </button>
        )}
      </div>
      <ConfirmHost />
    </>
  );
}

export function Tabs<T extends string>({ value, tabs, onChange }: { value: T; tabs: { v: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="tabs">
      {tabs.map((x) => (
        <button key={x.v} className={x.v === value ? 'on' : ''} onClick={() => onChange(x.v)}>
          {x.label}
        </button>
      ))}
    </div>
  );
}

const ICONS: Record<string, string> = {
  home: 'M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z',
  squad: 'M16 11a4 4 0 1 0-4-4 4 4 0 0 0 4 4zM8 12a3 3 0 1 0-3-3 3 3 0 0 0 3 3zm8 2c-3 0-8 1.5-8 4.5V21h16v-2.5c0-3-5-4.5-8-4.5zM8 14c-.4 0-.8 0-1.3.1C4.4 14.5 1 15.6 1 18v3h5v-2.5c0-1.6.8-2.9 2-3.9z',
  tactics: 'M4 4h16v16H4zM12 4v16M4 12h4M16 12h4M9 9a3 3 0 0 0 6 0',
  training: 'M6 7v10M18 7v10M3 10v4M21 10v4M6 12h12',
  league: 'M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3',
  market: 'M3 6h18l-2 12H5zM8 6V4h8v2M9 11v3M15 11v3',
  club: 'M3 21h18M5 21V9l7-5 7 5v12M9 21v-6h6v6',
  finance: 'M12 2v20M17 6.5c0-1.9-2.2-3-5-3s-5 1.2-5 3.2c0 4.6 10 2.4 10 7.3 0 2-2.2 3.5-5 3.5s-5.3-1.3-5.3-3.5',
  settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
};

export function Icon({ name, className = 'nav-ico' }: { name: string; className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <path d={ICONS[name]} />
    </svg>
  );
}

/** Botón "?" que abre una explicación (para no llenar las pantallas de texto). */
export function Help({ title, children, icon }: { title: string; children: ReactNode; icon?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="help-btn" title={title} aria-label={title} onClick={() => setOpen(true)}>
        {icon && <>{icon} </>}<span className="help-q">?</span>
      </button>
      {open && (
        <Modal onClose={() => setOpen(false)}>
          <div className="card-title">
            <h3>{title}</h3>
            <button className="btn sm ghost" onClick={() => setOpen(false)}>✕</button>
          </div>
          <div className="col small help-body" style={{ gap: 8 }}>{children}</div>
        </Modal>
      )}
    </>
  );
}
