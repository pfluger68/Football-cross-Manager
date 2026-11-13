import { useEffect, useState } from 'react';
import { friendsOf } from '../engine/friends';
import { acceptInvite, acceptProposal, autoInvite, cancelOutgoing, declineInvite } from '../net/challenges';
import { net } from '../net/net';
import { t } from '../i18n';
import { useGame } from '../store/game';
import { Modal } from './common';
import { CrestSvg } from './design';

const hhmm = (ms: number, lang?: string) => new Date(ms).toLocaleTimeString(lang, { hour: '2-digit', minute: '2-digit' });

/** Se vuelve a dibujar cuando alguien se conecta o desconecta. */
export function useOnline(): Set<string> {
  const [, set] = useState(0);
  useEffect(() => net.onPresence(() => set((x) => x + 1)), []);
  return net.online;
}

/** Invitación recibida, esperando respuesta y propuestas de horario. */
export function LiveChallengeModals() {
  const invite = useGame((s) => s.invite);
  const outgoing = useGame((s) => s.outgoing);
  const proposal = useGame((s) => s.proposal);
  const game = useGame((s) => s.game);
  const startFriendly = useGame((s) => s.startFriendly);
  if (!game) return null;

  if (invite) {
    const ct = invite.team;
    return (
      <Modal onClose={declineInvite}>
        <div className="col center" style={{ alignItems: 'center', gap: 10 }}>
          <div className="tiny muted">⚔️ {t('live.inviteTitle')}</div>
          <CrestSvg d={ct.crest} size={64} />
          <h2>{t('friendly.challenged', { manager: ct.manager, club: ct.name })}</h2>
          <div className="small muted">{t('common.ovr')} {ct.ovr} · {ct.tactics.formation}</div>
          <div className="small">{t('live.inviteDesc')}</div>
          <div className="tiny muted">{t('friendly.rules')}</div>
          <div className="row wrap" style={{ justifyContent: 'center' }}>
            <button className="btn primary" onClick={acceptInvite}>🎮 {t('live.acceptManage')}</button>
            <button className="btn" onClick={autoInvite}>🤖 {t('live.acceptAuto')}</button>
            <button className="btn ghost" onClick={declineInvite}>{t('friendly.decline')}</button>
          </div>
        </div>
      </Modal>
    );
  }

  if (outgoing) {
    const f = friendsOf(game).find((x) => x.id === outgoing.friendId);
    return (
      <Modal onClose={cancelOutgoing}>
        <div className="col center" style={{ alignItems: 'center', gap: 10 }}>
          <div className="spinner" />
          <h3>{t('live.waiting', { manager: f?.manager ?? '' })}</h3>
          <div className="tiny muted">{t('live.waitingHint')}</div>
          <button className="btn ghost" onClick={cancelOutgoing}>{t('common.cancel')}</button>
        </div>
      </Modal>
    );
  }

  if (proposal) {
    const f = proposal.friendId ? friendsOf(game).find((x) => x.id === proposal.friendId) : null;
    const close = () => useGame.setState({ proposal: null });
    if (proposal.reason === 'noAnswer') {
      return (
        <Modal onClose={close}>
          <div className="col center" style={{ alignItems: 'center', gap: 10 }}>
            <h3>⌛ {t('live.noAnswer', { manager: f?.manager ?? '' })}</h3>
            <div className="small muted">{t('live.noAnswerHint')}</div>
            <div className="row wrap" style={{ justifyContent: 'center' }}>
              {f && <button className="btn primary" onClick={() => { close(); startFriendly({ kind: 'challenge', team: f.team }, true); }}>🤖 {t('live.vsAi')}</button>}
              <button className="btn ghost" onClick={close}>{t('common.cancel')}</button>
            </div>
          </div>
        </Modal>
      );
    }
    return (
      <Modal onClose={close}>
        <div className="col center" style={{ alignItems: 'center', gap: 10 }}>
          <h3>🏟️ {t(proposal.reason === 'me' ? 'live.busyMe' : 'live.busyThem', { manager: f?.manager ?? '', time: proposal.fixtureAt ? hhmm(proposal.fixtureAt, game.lang) : '' })}</h3>
          <div className="small">{t('live.propose', { time: hhmm(proposal.at, game.lang) })}</div>
          <div className="small warn">⚠️ {t('live.fatigueWarn')}</div>
          <div className="row wrap" style={{ justifyContent: 'center' }}>
            {proposal.friendId && <button className="btn primary" onClick={acceptProposal}>📅 {t('live.schedule', { time: hhmm(proposal.at, game.lang) })}</button>}
            {proposal.reason === 'them' && f && (
              <button className="btn" onClick={() => { close(); startFriendly({ kind: 'challenge', team: f.team }, true); }}>🤖 {t('live.vsAiNow')}</button>
            )}
            <button className="btn ghost" onClick={close}>{t('common.cancel')}</button>
          </div>
        </div>
      </Modal>
    );
  }
  return null;
}
