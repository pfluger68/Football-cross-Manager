import { useState } from 'react';
import { getLang, setLang, t } from '../i18n';
import { useGame } from '../store/game';
import { Seg } from './common';

export function Login() {
  const { signInGoogle, signInEmail, signUpEmail, playOffline } = useGame.getState();
  const [, rerender] = useState(0);
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [msg, setMsg] = useState<{ text: string; bad: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 6) return setMsg({ text: t('auth.shortPassword'), bad: true });
    setBusy(true);
    const err = mode === 'in' ? await signInEmail(email.trim(), password) : await signUpEmail(email.trim(), password);
    setBusy(false);
    if (err) setMsg({ text: err, bad: true });
    else if (mode === 'up') setMsg({ text: t('auth.checkEmail'), bad: false });
  };

  return (
    <div className="newgame">
      <div className="card hero col" style={{ gap: 16 }}>
        <div className="row between wrap">
          <div className="row">
            <div className="brand-logo">FC</div>
            <h1 className="display">FOOTBALL CROSS MANAGER</h1>
          </div>
          <Seg
            value={getLang()}
            options={[{ v: 'es', label: 'ES' }, { v: 'en', label: 'EN' }]}
            onChange={(l) => {
              setLang(l);
              rerender((x) => x + 1);
            }}
          />
        </div>
        <div>
          <h2>{t('auth.title')}</h2>
          <div className="muted small">{t('auth.subtitle')}</div>
        </div>
        <button className="btn lg block" style={{ background: '#fff', color: '#1f1f1f', border: 0 }} onClick={() => signInGoogle().then((e) => e && setMsg({ text: e, bad: true }))}>
          <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
            <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.6l6.7-6.7C35.6 2.4 30.2 0 24 0 14.6 0 6.6 5.4 2.7 13.3l7.8 6.1C12.4 13.7 17.7 9.5 24 9.5z" />
            <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4 7.1-10 7.1-17.5z" />
            <path fill="#FBBC05" d="M10.5 28.6c-.5-1.4-.8-3-.8-4.6s.3-3.2.8-4.6l-7.8-6.1C1 16.6 0 20.2 0 24s1 7.4 2.7 10.7l7.8-6.1z" />
            <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.8 2.3-8.4 2.3-6.3 0-11.6-4.2-13.5-10l-7.8 6.1C6.6 42.6 14.6 48 24 48z" />
          </svg>
          {t('auth.google')}
        </button>
        <div className="muted small center">{t('auth.or')}</div>
        <form className="col" onSubmit={submit}>
          <label className="field">
            {t('auth.email')}
            <input id="login-email" type="text" inputMode="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </label>
          <label className="field">
            {t('auth.password')}
            <input
              id="login-password"
              type="password"
              autoComplete={mode === 'in' ? 'current-password' : 'new-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </label>
          {msg && <div className={`small ${msg.bad ? 'bad' : 'good'}`}>{msg.text}</div>}
          <button className="btn primary lg block" disabled={busy || !email}>
            {mode === 'in' ? t('auth.signIn') : t('auth.signUp')}
          </button>
          <button type="button" className="btn ghost sm" onClick={() => { setMode(mode === 'in' ? 'up' : 'in'); setMsg(null); }}>
            {mode === 'in' ? t('auth.toSignUp') : t('auth.toSignIn')}
          </button>
        </form>
        <hr style={{ border: 0, borderTop: '1px solid var(--line)', width: '100%' }} />
        <button className="btn block" onClick={playOffline}>{t('auth.offline')}</button>
        <div className="tiny muted center">{t('auth.offlineNote')}</div>
        <a className="tiny center" style={{ color: 'var(--muted)' }} href="./privacidad.html" target="_blank" rel="noopener">
          {t('auth.privacy')}
        </a>
      </div>
    </div>
  );
}
