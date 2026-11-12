import { useId, useState } from 'react';
import { CREST_PATTERNS, CREST_SHAPES, CREST_SYMBOLS, KIT_PATTERNS, PALETTE, readableOn } from '../engine/design';
import type { ClubKits, CrestDesign, CrestShape, CrestSymbol, Kit, KitPattern } from '../engine/types';
import { t } from '../i18n';
import { Tabs } from './common';

// ------------------------------------------------------------------ escudo

const SHAPE_PATH: Record<CrestShape, string> = {
  classic: 'M20 1 L38 7 V22 C38 34 30 41 20 45 C10 41 2 34 2 22 V7 Z',
  round: 'M20 3 A19 19 0 1 1 19.99 3 Z',
  modern: 'M4 3 H36 V26 C36 36 28 42 20 45 C12 42 4 36 4 26 Z',
  diamond: 'M20 1 L39 23 L20 45 L1 23 Z',
  square: 'M5 3 H35 Q38 3 38 6 V40 Q38 43 35 43 H5 Q2 43 2 40 V6 Q2 3 5 3 Z',
  vintage: 'M3 4 Q20 -1 37 4 Q38 20 34 30 Q28 41 20 45 Q12 41 6 30 Q2 20 3 4 Z',
};

const SYMBOL_PATH: Record<Exclude<CrestSymbol, 'none'>, string> = {
  star: 'M0 -7 L2 -2.2 L7 -2.2 L3 1 L4.6 6.2 L0 3.2 L-4.6 6.2 L-3 1 L-7 -2.2 L-2 -2.2 Z',
  ball: 'M0 -6.5 A6.5 6.5 0 1 1 -0.01 -6.5 Z M0 -2.5 L2.4 -0.8 L1.5 2 L-1.5 2 L-2.4 -0.8 Z',
  crown: 'M-7 4.5 L-7 -3 L-3.5 0.5 L0 -5.5 L3.5 0.5 L7 -3 L7 4.5 Z',
  bolt: 'M1.5 -7 L-4.5 1 L-0.5 1 L-1.5 7 L4.5 -1 L0.5 -1 Z',
  tower: 'M-6 6 V-2 H-6 V-6 H-3.5 V-4 H-1.2 V-6 H1.2 V-4 H3.5 V-6 H6 V6 H1.8 V2 A1.8 1.8 0 0 0 -1.8 2 V6 Z',
};

export function CrestSvg({ d, size = 32 }: { d: CrestDesign; size?: number }) {
  const id = useId().replace(/:/g, '');
  const sym = d.symbol !== 'none';
  return (
    <svg className="crest" width={size} height={size * 1.15} viewBox="0 0 40 46" aria-hidden="true">
      <defs>
        <clipPath id={`c${id}`}>
          <path d={SHAPE_PATH[d.shape]} />
        </clipPath>
      </defs>
      <path d={SHAPE_PATH[d.shape]} fill={d.primary} />
      <g clipPath={`url(#c${id})`} fill={d.secondary}>
        {d.pattern === 'stripes' && [8, 18, 28].map((x) => <rect key={x} x={x} y="0" width="4.5" height="46" opacity="0.9" />)}
        {d.pattern === 'halves' && <rect x="20" y="0" width="20" height="46" opacity="0.9" />}
        {d.pattern === 'band' && <path d="M-4 30 L30 -4 L40 -4 L40 4 L6 40 L-4 40 Z" opacity="0.9" />}
        {d.pattern === 'cross' && (
          <>
            <rect x="16.5" y="0" width="7" height="46" opacity="0.9" />
            <rect x="0" y="17" width="40" height="7" opacity="0.9" />
          </>
        )}
      </g>
      <path d={SHAPE_PATH[d.shape]} fill="none" stroke={d.secondary} strokeWidth="2.4" />
      {sym && (
        <path
          d={SYMBOL_PATH[d.symbol as Exclude<CrestSymbol, 'none'>]}
          transform="translate(20 15)"
          fill={d.secondary}
          stroke={d.primary}
          strokeWidth="1"
          fillRule="evenodd"
        />
      )}
      {d.initials && (
        <text
          x="20"
          y={sym ? 34 : 28}
          textAnchor="middle"
          fontSize={d.initials.length > 2 ? 10 : 12}
          fontWeight="800"
          fill={d.secondary}
          stroke={d.primary}
          strokeWidth="1.6"
          paintOrder="stroke"
          fontFamily="Rajdhani, Inter, sans-serif"
        >
          {d.initials}
        </text>
      )}
    </svg>
  );
}

// ------------------------------------------------------------------ camiseta

const SHIRT = 'M32 8 L44 3 Q50 9 56 3 L68 8 L92 24 L82 40 L72 33 L72 94 L28 94 L28 33 L18 40 L8 24 Z';

export function KitSvg({ kit, size = 60, num = 10 }: { kit: Kit; size?: number; num?: number | null }) {
  const id = useId().replace(/:/g, '');
  return (
    <svg width={size} height={size * 0.97} viewBox="0 0 100 97" aria-hidden="true">
      <defs>
        <clipPath id={`k${id}`}>
          <path d={SHIRT} />
        </clipPath>
      </defs>
      <path d={SHIRT} fill={kit.primary} />
      <g clipPath={`url(#k${id})`} fill={kit.secondary}>
        {kit.pattern === 'vstripes' && [20, 40, 60, 80].map((x) => <rect key={x} x={x - 5} y="0" width="10" height="100" />)}
        {kit.pattern === 'hstripes' && [18, 38, 58, 78].map((y) => <rect key={y} x="0" y={y} width="100" height="10" />)}
        {kit.pattern === 'sash' && <path d="M8 24 L30 8 L90 80 L72 96 Z" />}
        {kit.pattern === 'halves' && <rect x="50" y="0" width="50" height="100" />}
        {kit.pattern === 'vneck' && <path d="M40 3 L50 22 L60 3 L56 3 L50 14 L44 3 Z" />}
      </g>
      <path d={SHIRT} fill="none" stroke="rgba(0,0,0,0.35)" strokeWidth="2" />
      {!!num && <text
        x="50"
        y="70"
        textAnchor="middle"
        fontSize="30"
        fontWeight="800"
        fill={kit.number}
        stroke={readableOn(kit.number) === '#111827' ? 'rgba(0,0,0,0.35)' : 'rgba(255,255,255,0.35)'}
        strokeWidth="1"
        fontFamily="Rajdhani, Inter, sans-serif"
      >
        {num}
      </text>}
    </svg>
  );
}

/** Dibuja la camiseta de un jugador en el lienzo del partido (círculo con el diseño). */
export function drawKitDisc(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, kit: Kit, highlight: boolean) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = kit.primary;
  ctx.fill();
  ctx.clip();
  ctx.fillStyle = kit.secondary;
  const s = r * 2;
  if (kit.pattern === 'vstripes') for (let i = -2; i <= 2; i += 2) ctx.fillRect(x + (i * s) / 5 - s / 10, y - r, s / 5, s);
  if (kit.pattern === 'hstripes') for (let i = -2; i <= 2; i += 2) ctx.fillRect(x - r, y + (i * s) / 5 - s / 10, s, s / 5);
  if (kit.pattern === 'halves') ctx.fillRect(x, y - r, r, s);
  if (kit.pattern === 'sash') {
    ctx.beginPath();
    ctx.moveTo(x - r, y - r * 0.4);
    ctx.lineTo(x - r * 0.4, y - r);
    ctx.lineTo(x + r, y + r * 0.4);
    ctx.lineTo(x + r * 0.4, y + r);
    ctx.closePath();
    ctx.fill();
  }
  if (kit.pattern === 'vneck') {
    ctx.beginPath();
    ctx.moveTo(x - r * 0.45, y - r);
    ctx.lineTo(x, y - r * 0.35);
    ctx.lineTo(x + r * 0.45, y - r);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.lineWidth = highlight ? Math.max(3, r / 4) : Math.max(1.5, r / 9);
  ctx.strokeStyle = highlight ? '#ffffff' : 'rgba(0,0,0,0.55)';
  ctx.stroke();
}

// ------------------------------------------------------------------ editor

export interface Identity {
  crest: CrestDesign;
  kits: ClubKits;
}

type DTab = 'crest' | 'home' | 'away' | 'gkHome' | 'gkAway';

function ColorRow({ label, value, onChange }: { label: string; value: string; onChange: (c: string) => void }) {
  return (
    <div className="col" style={{ gap: 6 }}>
      <div className="small" style={{ fontWeight: 600 }}>{label}</div>
      <div className="row wrap" style={{ gap: 6 }}>
        {PALETTE.map((c) => (
          <button
            key={c}
            type="button"
            className={`color-dot ${c.toLowerCase() === value.toLowerCase() ? 'on' : ''}`}
            style={{ background: c }}
            onClick={() => onChange(c)}
            aria-label={c}
          />
        ))}
        <label className="color-dot custom" title={t('design.custom')}>
          <input type="color" value={value} onChange={(e) => onChange(e.target.value)} aria-label={t('design.custom')} />
          <span>+</span>
        </label>
      </div>
    </div>
  );
}

function OptionGrid<T extends string>({ value, options, onChange, render }: { value: T; options: T[]; onChange: (v: T) => void; render: (v: T) => React.ReactNode }) {
  return (
    <div className="row wrap" style={{ gap: 8 }}>
      {options.map((o) => (
        <button key={o} type="button" className={`opt-tile ${o === value ? 'on' : ''}`} onClick={() => onChange(o)}>
          {render(o)}
        </button>
      ))}
    </div>
  );
}

/** Editor del escudo y de las cuatro camisetas del club. */
export function ClubDesigner({ value, onChange }: { value: Identity; onChange: (v: Identity) => void }) {
  const [tab, setTab] = useState<DTab>('crest');
  const crest = value.crest;
  const setCrest = (p: Partial<CrestDesign>) => onChange({ ...value, crest: { ...crest, ...p } });
  const kitKey = tab === 'crest' ? 'home' : tab;
  const kit = value.kits[kitKey];
  const setKit = (p: Partial<Kit>) => onChange({ ...value, kits: { ...value.kits, [kitKey]: { ...kit, ...p } } });

  return (
    <div className="col" style={{ gap: 14 }}>
      <div className="row" style={{ gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
        <CrestSvg d={crest} size={58} />
        <KitSvg kit={value.kits.home} size={54} num={10} />
        <KitSvg kit={value.kits.away} size={54} num={10} />
        <KitSvg kit={value.kits.gkHome} size={54} num={1} />
        <KitSvg kit={value.kits.gkAway} size={54} num={1} />
      </div>
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { v: 'crest', label: t('design.crest') },
          { v: 'home', label: t('design.home') },
          { v: 'away', label: t('design.away') },
          { v: 'gkHome', label: t('design.gkHome') },
          { v: 'gkAway', label: t('design.gkAway') },
        ]}
      />
      {tab === 'crest' ? (
        <div className="col" style={{ gap: 12 }}>
          <div className="small" style={{ fontWeight: 600 }}>{t('design.shape')}</div>
          <OptionGrid value={crest.shape} options={CREST_SHAPES} onChange={(shape) => setCrest({ shape })} render={(shape) => <CrestSvg d={{ ...crest, shape, symbol: 'none', initials: '' }} size={26} />} />
          <div className="small" style={{ fontWeight: 600 }}>{t('design.pattern')}</div>
          <OptionGrid value={crest.pattern} options={CREST_PATTERNS} onChange={(pattern) => setCrest({ pattern })} render={(pattern) => <CrestSvg d={{ ...crest, pattern, symbol: 'none', initials: '' }} size={26} />} />
          <div className="small" style={{ fontWeight: 600 }}>{t('design.symbol')}</div>
          <OptionGrid value={crest.symbol} options={CREST_SYMBOLS} onChange={(symbol) => setCrest({ symbol })} render={(symbol) => (symbol === 'none' ? <span className="tiny">{t('common.none')}</span> : <CrestSvg d={{ ...crest, symbol, initials: '' }} size={26} />)} />
          <label className="field">
            {t('design.initials')}
            <input id="crest-initials" type="text" maxLength={3} value={crest.initials} onChange={(e) => setCrest({ initials: e.target.value.toUpperCase() })} />
          </label>
          <ColorRow label={t('design.color1')} value={crest.primary} onChange={(primary) => setCrest({ primary })} />
          <ColorRow label={t('design.color2')} value={crest.secondary} onChange={(secondary) => setCrest({ secondary })} />
        </div>
      ) : (
        <div className="col" style={{ gap: 12 }}>
          <div className="small" style={{ fontWeight: 600 }}>{t('design.kitPattern')}</div>
          <OptionGrid value={kit.pattern} options={KIT_PATTERNS} onChange={(pattern: KitPattern) => setKit({ pattern })} render={(pattern) => <KitSvg kit={{ ...kit, pattern }} size={30} num={null} />} />
          <ColorRow label={t('design.color1')} value={kit.primary} onChange={(primary) => setKit({ primary, number: kit.number === readableOn(kit.primary) ? readableOn(primary) : kit.number })} />
          <ColorRow label={t('design.color2')} value={kit.secondary} onChange={(secondary) => setKit({ secondary })} />
          <ColorRow label={t('design.numberColor')} value={kit.number} onChange={(number) => setKit({ number })} />
          {(tab === 'away' || tab === 'gkAway') && <div className="tiny muted">{t('design.awayNote')}</div>}
        </div>
      )}
    </div>
  );
}
