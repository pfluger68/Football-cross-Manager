import { canClaimWelcome, claimWelcome, WELCOME, welcomeOf, type WelcomeReward } from '../engine/welcome';
import { money, t } from '../i18n';
import { useGame, useGameState } from '../store/game';

const ICON = { rest: '🔋', morale: '📣', medic: '🩺' } as const;

function label(r: WelcomeReward, level: number) {
  const parts: string[] = [];
  if (r.money) parts.push('💰', money(r.money * level));
  for (const [k, n] of Object.entries(r.items ?? {})) parts.push(`${ICON[k as keyof typeof ICON]}×${n}`);
  return parts;
}

/** Inicio: premios de bienvenida (7 días) para los que recién empiezan. */
export function WelcomeCard() {
  const g = useGameState();
  const { mutate, toast } = useGame.getState();
  const w = welcomeOf(g);
  if (!w) return null;
  const can = canClaimWelcome(g);
  const next = w.claimed.length;
  return (
    <div className="card" style={{ borderColor: can ? 'var(--accent3)' : undefined }}>
      <div className="card-title">
        <h3>🎁 {t('welcome.title')}</h3>
        <span className="chip">{next} / {WELCOME.length}</span>
      </div>
      <div className="tiny muted" style={{ marginBottom: 8 }}>{t('welcome.desc')}</div>
      <div className="welcome-row">
        {WELCOME.map((r, i) => (
          <div key={i} className={`welcome-day ${i < next ? 'done' : i === next ? 'next' : ''}`}>
            <b className="tiny">{t('welcome.day', { n: i + 1 })}</b>
            {i < next ? <span>✅</span> : label(r, g.leagueLevel).map((x) => <span key={x} className="tiny">{x}</span>)}
          </div>
        ))}
      </div>
      <div className="row between wrap" style={{ marginTop: 10, gap: 8 }}>
        <span className="tiny muted">{can ? t('welcome.ready') : t('welcome.tomorrow')}</span>
        <button
          className="btn primary sm"
          disabled={!can}
          onClick={() => {
            let got: ReturnType<typeof claimWelcome> = null;
            mutate((s) => {
              got = claimWelcome(s);
            });
            if (got) toast(`🎁 ${t('welcome.got', { what: label((got as { reward: WelcomeReward }).reward, g.leagueLevel).join(' ').replace('💰 ', '💰') })}`, 'good');
          }}
        >
          🎁 {t('welcome.claim')}
        </button>
      </div>
    </div>
  );
}
