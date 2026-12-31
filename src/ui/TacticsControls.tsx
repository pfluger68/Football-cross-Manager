import { FORMATION_NAMES } from '../engine/formations';
import type { Tactics } from '../engine/types';
import { t, tl } from '../i18n';
import { Seg, Toggle } from './common';

export function TacticsControls({ value, onChange, compact }: { value: Tactics; onChange: (t: Tactics) => void; compact?: boolean }) {
  const set = <K extends keyof Tactics>(k: K, v: Tactics[K]) => onChange({ ...value, [k]: v });
  const levels = (arr: string[]) => arr.map((label, i) => ({ v: i as 0 | 1 | 2, label }));
  const mentLabels = tl('tactics.mentalities');
  return (
    <div className="col" style={{ gap: 14 }}>
      <Field label={t('tactics.formation')}>
        <select value={value.formation} onChange={(e) => set('formation', e.target.value)}>
          {FORMATION_NAMES.map((f) => (
            <option key={f} value={f}>{f}</option>
          ))}
        </select>
      </Field>
      <Field label={t('tactics.mentality')} hint={compact ? undefined : t('tactics.hints.mentality')}>
        <Seg
          value={value.mentality}
          onChange={(v) => set('mentality', v)}
          options={([-2, -1, 0, 1, 2] as const).map((v, i) => ({ v, label: mentLabels[i] ?? String(v) }))}
        />
      </Field>
      <Field label={t('tactics.passing')} hint={compact ? undefined : t('tactics.hints.passing')}>
        <Seg
          value={value.passing}
          onChange={(v) => set('passing', v)}
          options={(['short', 'mixed', 'long'] as const).map((v) => ({ v, label: t(`tactics.passingOpts.${v}`) }))}
        />
      </Field>
      <Field label={t('tactics.focus')}>
        <Seg
          value={value.focus}
          onChange={(v) => set('focus', v)}
          options={(['center', 'mixed', 'wings'] as const).map((v) => ({ v, label: t(`tactics.focusOpts.${v}`) }))}
        />
      </Field>
      <Field label={t('tactics.pressing')} hint={compact ? undefined : t('tactics.hints.pressing')}>
        <Seg value={value.pressing} onChange={(v) => set('pressing', v)} options={levels(tl('tactics.levels'))} />
      </Field>
      <Field label={t('tactics.line')} hint={compact ? undefined : t('tactics.hints.line')}>
        <Seg value={value.defensiveLine} onChange={(v) => set('defensiveLine', v)} options={levels(tl('tactics.lineOpts'))} />
      </Field>
      <Field label={t('tactics.tackling')} hint={compact ? undefined : t('tactics.hints.tackling')}>
        <Seg value={value.tackling} onChange={(v) => set('tackling', v)} options={levels(tl('tactics.tacklingOpts'))} />
      </Field>
      <Field label={t('tactics.width')} hint={compact ? undefined : t('tactics.hints.width')}>
        <Seg value={value.defWidth ?? 1} onChange={(v) => set('defWidth', v)} options={levels(tl('tactics.widthOpts'))} />
      </Field>
      <div className="row between">
        <div>
          <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>{t('tactics.counter')}</div>
          {!compact && <div className="tiny muted">{t('tactics.hints.counter')}</div>}
        </div>
        <Toggle on={value.counterAttack} onChange={(v) => set('counterAttack', v)} label={t('tactics.counter')} />
      </div>
    </div>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="col" style={{ gap: 6 }}>
      <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>{label}</div>
      {children}
      {hint && <div className="tiny muted">{hint}</div>}
    </div>
  );
}
