import { useState } from 'react';
import { humanClub, matchAvailability } from '../engine/career';
import { decodeChallenge, encodeChallenge, tiredStarters, type ChallengeTeam } from '../engine/friendly';
import { t } from '../i18n';
import { useGame, useGameState } from '../store/game';
import { Modal } from './common';
import { CrestSvg } from './design';

/** Link para desafiar a un amigo con tu equipo. */
function challengeLink(code: string) {
  return `${window.location.origin}${window.location.pathname}#desafio=${code}`;
}

/** Lee un desafío del link (#desafio=...) y limpia la dirección. */
export function readChallengeFromUrl(): ChallengeTeam | null {
  const h = window.location.hash;
  if (!h.startsWith('#desafio=')) return null;
  const ct = decodeChallenge(h.slice('#desafio='.length));
  try {
    history.replaceState(null, '', window.location.pathname + window.location.search);
  } catch {
    /* sin historial */
  }
  return ct;
}

export function FriendlyCard() {
  const g = useGameState();
  const { startFriendly, toast } = useGame.getState();
  const club = humanClub(g);
  const rivals = Object.values(g.clubs).filter((c) => !c.isHuman).sort((a, b) => a.name.localeCompare(b.name));
  const [opp, setOpp] = useState<string>('surprise');
  const avail = matchAvailability(g);
  const noOfficial = avail !== 'ready';
  const tired = tiredStarters(g);

  const share = async () => {
    const link = challengeLink(encodeChallenge(g));
    const text = t('friendly.shareText', { club: club.name });
    try {
      await navigator.clipboard.writeText(`${text} ${link}`);
      toast(t('friendly.copied'), 'good');
    } catch {
      window.prompt(t('friendly.copyManual'), link);
    }
  };
  const whatsapp = () => {
    const link = challengeLink(encodeChallenge(g));
    window.open(`https://wa.me/?text=${encodeURIComponent(`${t('friendly.shareText', { club: club.name })} ${link}`)}`, '_blank', 'noopener');
  };

  return (
    <div className="card" style={{ borderColor: noOfficial ? 'var(--accent)' : undefined }}>
      <div className="card-title">
        <h3>🤝 {t('friendly.title')}</h3>
      </div>
      {noOfficial && <div className="small good" style={{ marginBottom: 8 }}>{t('friendly.noOfficial')}</div>}
      <div className="tiny muted" style={{ marginBottom: 10 }}>{t('friendly.rules')}</div>
      <div className="row wrap" style={{ gap: 8 }}>
        <select id="friendly-opp" value={opp} onChange={(e) => setOpp(e.target.value)} style={{ maxWidth: 280 }} aria-label={t('friendly.rival')}>
          <option value="surprise">🎲 {t('friendly.surprise')}</option>
          {rivals.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
        <button className="btn primary sm" onClick={() => startFriendly(opp === 'surprise' ? { kind: 'surprise' } : { kind: 'club', id: opp }, true)}>▶ {t('home.playLive')}</button>
        <button className="btn sm" onClick={() => startFriendly(opp === 'surprise' ? { kind: 'surprise' } : { kind: 'club', id: opp }, false)}>⏩ {t('home.simulate')}</button>
      </div>
      {tired > 0 && <div className="tiny warn" style={{ marginTop: 6 }}>⚠️ {t('friendly.tired', { n: tired })}</div>}
      <hr style={{ border: 0, borderTop: '1px solid var(--line)', margin: '14px 0' }} />
      <b className="small">⚔️ {t('friendly.challengeTitle')}</b>
      <div className="tiny muted" style={{ margin: '4px 0 8px' }}>{t('friendly.challengeDesc')}</div>
      <div className="row wrap" style={{ gap: 8 }}>
        <button className="btn sm accent" onClick={whatsapp}>📲 WhatsApp</button>
        <button className="btn sm" onClick={share}>🔗 {t('friendly.copyLink')}</button>
      </div>
    </div>
  );
}

/** Ventana que aparece al abrir el link de un desafío. */
export function ChallengeModal() {
  const ct = useGame((s) => s.pendingChallenge);
  const game = useGame((s) => s.game);
  const { startFriendly, setPendingChallenge } = useGame.getState();
  if (!ct || !game) return null;
  return (
    <Modal onClose={() => setPendingChallenge(null)}>
      <div className="col center" style={{ alignItems: 'center', gap: 10 }}>
        <div className="tiny muted">⚔️ {t('friendly.challengeTitle')}</div>
        <CrestSvg d={ct.crest} size={64} />
        <h2>{t('friendly.challenged', { manager: ct.manager, club: ct.name })}</h2>
        <div className="small muted">{t('common.ovr')} {ct.ovr} · {ct.tactics.formation}</div>
        <div className="tiny muted">{t('friendly.rules')}</div>
        <div className="row wrap" style={{ justifyContent: 'center' }}>
          <button className="btn primary" onClick={() => startFriendly({ kind: 'challenge', team: ct }, true)}>▶ {t('home.playLive')}</button>
          <button className="btn" onClick={() => startFriendly({ kind: 'challenge', team: ct }, false)}>⏩ {t('home.simulate')}</button>
          <button className="btn ghost" onClick={() => setPendingChallenge(null)}>{t('friendly.decline')}</button>
        </div>
      </div>
    </Modal>
  );
}
