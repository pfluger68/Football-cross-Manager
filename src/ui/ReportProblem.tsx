import { useState } from 'react';
import { supabase } from '../cloud/client';
import { t } from '../i18n';
import { useGame } from '../store/game';

type Kind = 'bug' | 'idea' | 'other';

/** Ajustes: mandar un problema o una idea (llega a la tabla `reports` de Supabase). */
export function ReportProblemCard() {
  const [kind, setKind] = useState<Kind>('bug');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const { toast } = useGame.getState();

  const context = () => {
    const st = useGame.getState();
    const g = st.game;
    return {
      screen: st.screen,
      season: g?.season,
      day: g ? g.day + 1 : undefined,
      level: g?.leagueLevel,
      lang: g?.lang,
      ua: navigator.userAgent.slice(0, 200),
      size: `${window.innerWidth}x${window.innerHeight}`,
      at: new Date().toISOString(),
    };
  };

  const send = async () => {
    const message = text.trim().slice(0, 2000);
    if (message.length < 3) return;
    setBusy(true);
    const ctx = context();
    let ok = false;
    if (supabase) {
      try {
        const { error } = await supabase.from('reports').insert({ user_id: useGame.getState().user?.id ?? null, kind, message, context: ctx });
        ok = !error;
      } catch {
        ok = false;
      }
    }
    setBusy(false);
    if (ok) {
      setText('');
      toast(t('report.sent'), 'good');
      return;
    }
    // sin conexión (o sin la tabla): se copia el texto para mandarlo por otro lado
    const full = `[${kind}] ${message}\n\n${JSON.stringify(ctx)}`;
    try {
      await navigator.clipboard.writeText(full);
      toast(t('report.copied'), 'info');
    } catch {
      window.prompt(t('report.copyManual'), full);
    }
  };

  return (
    <div className="card col">
      <h3>🐞 {t('report.title')}</h3>
      <div className="small muted">{t('report.desc')}</div>
      <div className="row wrap" style={{ gap: 6 }}>
        {(['bug', 'idea', 'other'] as Kind[]).map((k) => (
          <button key={k} className={`btn sm ${kind === k ? 'accent' : ''}`} onClick={() => setKind(k)}>{t(`report.kinds.${k}`)}</button>
        ))}
      </div>
      <textarea
        value={text}
        maxLength={2000}
        rows={4}
        onChange={(e) => setText(e.target.value)}
        placeholder={t(`report.placeholder.${kind}`)}
        style={{ width: '100%', resize: 'vertical', font: 'inherit', padding: 10, borderRadius: 10, background: 'var(--bg2)', color: 'var(--text)', border: '1px solid var(--line)' }}
      />
      <div className="row between">
        <span className="tiny muted">{text.length} / 2000</span>
        <button className="btn primary sm" disabled={busy || text.trim().length < 3} onClick={() => void send()}>📨 {t('report.send')}</button>
      </div>
    </div>
  );
}
