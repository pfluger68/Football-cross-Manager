import { useState } from 'react';
import { humanClub, matchAvailability } from '../engine/career';
import { benchProspects, decodeChallenge, encodeChallenge, tiredStarters, type ChallengeTeam } from '../engine/friendly';
import { addFriend, codeFromText, dropPlan, friendsOf, plansOf, removeFriend } from '../engine/friends';
import { now } from '../engine/career';
import { challengeLive } from '../net/challenges';
import { myNetId } from '../net/net';
import { useOnline } from './LiveChallenge';
import { t } from '../i18n';
import { useGame, useGameState } from '../store/game';
import { Help, Modal } from './common';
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

/** Elegir con qué once se juegan amistosos y Academia: titulares o suplentes y juveniles. */
export function RotateToggle() {
  const g = useGameState();
  const { mutate } = useGame.getState();
  const on = !!g.rotatePractice;
  const tired = tiredStarters(g);
  const prospects = benchProspects(g).length;
  return (
    <div className="card flat" style={{ padding: 10, margin: '8px 0' }}>
      <div className="row wrap" style={{ gap: 6 }}>
        <button className={`btn sm ${!on ? 'accent' : ''}`} onClick={() => mutate((s) => { s.rotatePractice = false; })}>⭐ {t('practice.starters')}</button>
        <button className={`btn sm ${on ? 'accent' : ''}`} onClick={() => mutate((s) => { s.rotatePractice = true; })}>🔄 {t('practice.rotate')}</button>
      </div>
      <div className="tiny muted" style={{ marginTop: 6 }}>{t(on ? 'practice.rotateOn' : 'practice.rotateOff')}</div>
      {!on && (tired > 0 || prospects > 0) && (
        <div className="tiny warn" style={{ marginTop: 4 }}>
          💡 {[tired > 0 && t('practice.tiredN', { n: tired }), prospects > 0 && t('practice.prospectsN', { n: prospects })].filter(Boolean).join(' · ')} — {t('practice.advice')}
        </div>
      )}
    </div>
  );
}

export function FriendlyCard() {
  const g = useGameState();
  const { startFriendly, toast } = useGame.getState();
  const club = humanClub(g);
  const rivals = Object.values(g.clubs).filter((c) => !c.isHuman).sort((a, b) => a.name.localeCompare(b.name));
  const [opp, setOpp] = useState<string>(() => rivals[0]?.id ?? '');
  const avail = matchAvailability(g);
  const noOfficial = avail !== 'ready';

  const share = async () => {
    const link = challengeLink(encodeChallenge(g, myNetId(useGame.getState().user?.id)));
    const text = t('friendly.shareText', { club: club.name });
    try {
      await navigator.clipboard.writeText(`${text} ${link}`);
      toast(t('friendly.copied'), 'good');
    } catch {
      window.prompt(t('friendly.copyManual'), link);
    }
  };
  const whatsapp = () => {
    const link = challengeLink(encodeChallenge(g, myNetId(useGame.getState().user?.id)));
    window.open(`https://wa.me/?text=${encodeURIComponent(`${t('friendly.shareText', { club: club.name })} ${link}`)}`, '_blank', 'noopener');
  };

  return (
    <div className="card" data-tour="friends" style={{ borderColor: noOfficial ? 'var(--accent)' : undefined }}>
      <div className="card-title">
        <h3>🤝 {t('friendly.title')}</h3>
        <Help title={t('friendly.title')}>
          <div>{t('friendly.rules')}</div>
          <div>⚠️ {t('friends.effects')}</div>
        </Help>
      </div>
      {noOfficial && <div className="small good" style={{ marginBottom: 8 }}>{t('friendly.noOfficial')}</div>}
      <div className="row wrap" style={{ gap: 8 }}>
        <select id="friendly-opp" value={opp} onChange={(e) => setOpp(e.target.value)} style={{ maxWidth: 280 }} aria-label={t('friendly.rival')}>
          {rivals.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
        <button className="btn primary sm" onClick={() => startFriendly({ kind: 'club', id: opp }, true)}>🤝 {t('friendly.playFriendly')}</button>
      </div>
      <RotateToggle />
      <hr style={{ border: 0, borderTop: '1px solid var(--line)', margin: '14px 0' }} />
      <b className="small">⚔️ {t('friendly.challengeTitle')}</b>
      <div className="tiny muted" style={{ margin: '4px 0 8px' }}>{t('friendly.challengeDesc')}</div>
      <div className="row wrap" style={{ gap: 8 }}>
        <button className="btn sm accent" onClick={whatsapp}>📲 WhatsApp</button>
        <button className="btn sm" onClick={share}>🔗 {t('friendly.copyLink')}</button>
      </div>
      <hr style={{ border: 0, borderTop: '1px solid var(--line)', margin: '14px 0' }} />
      <FriendsList />
    </div>
  );
}

/** Tus amigos: desafialos cuando quieras (los efectos del partido los sufre sólo tu equipo). */
function FriendsList() {
  const g = useGameState();
  const { startFriendly, mutate, toast } = useGame.getState();
  const [paste, setPaste] = useState('');
  const online = useOnline();
  const plans = plansOf(g);
  const isOn = (uid?: string) => !!uid && online.has(uid);
  const friends = [...friendsOf(g)].sort((a, b) => Number(isOn(b.team.uid)) - Number(isOn(a.team.uid)) || b.updatedAt - a.updatedAt);
  const add = () => {
    const ct = decodeChallenge(codeFromText(paste));
    if (!ct) return toast(t('friends.badLink'), 'bad');
    let res = '';
    mutate((s) => {
      res = addFriend(s, ct);
    });
    toast(t(`friends.${res}`, { manager: ct.manager }), res === 'self' ? 'bad' : 'good');
    setPaste('');
  };
  return (
    <div>
      <div className="row between">
        <b className="small">👥 {t('friends.title')} ({friends.length})</b>
      </div>
      <div className="tiny muted" style={{ margin: '4px 0 8px' }}>{t('friends.desc')}</div>
      <div className="row" style={{ gap: 6, marginBottom: 10 }}>
        <input type="text" value={paste} onChange={(e) => setPaste(e.target.value)} placeholder={t('friends.pastePh')} aria-label={t('friends.pastePh')} style={{ flex: 1, minWidth: 0 }} />
        <button className="btn sm" disabled={!paste.trim()} onClick={add}>➕ {t('friends.add')}</button>
      </div>
      {friends.length === 0 && <div className="tiny muted">{t('friends.empty')}</div>}
      <div className="col" style={{ gap: 6 }}>
        {friends.map((f) => (
          <div key={f.id} className="friend-row">
            <CrestSvg d={f.team.crest} size={30} />
            <div style={{ minWidth: 0 }}>
              <b className="small ellipsis" style={{ display: 'block' }}>
                {isOn(f.team.uid) ? <span className="good" title={t('live.online')}>🟢 </span> : null}
                {f.club}
              </b>
              <span className="tiny muted">
                {f.manager} · {t('common.ovr')} {f.team.ovr} · {t('friends.record', { w: f.w, d: f.d, l: f.l })}
              </span>
              <span className="tiny muted" style={{ display: 'block' }}>{t('friends.teamOf', { date: new Date(f.updatedAt).toLocaleDateString(g.lang) })}</span>
              {(() => {
                const plan = plans.find((p) => p.friendId === f.id);
                if (!plan) return null;
                const due = now(g) >= plan.at;
                return (
                  <span className={`tiny ${due ? 'good' : 'warn'}`} style={{ display: 'block' }}>
                    {due ? `⏰ ${t('live.planNow')}` : `📅 ${t('live.plannedAt', { time: new Date(plan.at).toLocaleTimeString(g.lang, { hour: '2-digit', minute: '2-digit' }) })}`}{' '}
                    <button className="btn sm ghost" style={{ padding: '0 6px' }} onClick={() => mutate((s) => dropPlan(s, f.id))}>✕</button>
                  </span>
                );
              })()}
            </div>
            <div className="row" style={{ gap: 4 }}>
              {isOn(f.team.uid) && (
                <button className="btn sm accent" title={t('live.challengeLive')} onClick={() => challengeLive(f.id)}>⚔️ {t('live.live')}</button>
              )}
              <button className="btn sm primary" title={t('friendly.playChallenge')} onClick={() => startFriendly({ kind: 'challenge', team: f.team }, true)}>⚔️</button>
              <button
                className="btn sm ghost"
                title={t('friends.remove')}
                onClick={() => {
                  if (window.confirm(t('friends.removeConfirm', { manager: f.manager }))) mutate((s) => removeFriend(s, f.id));
                }}
              >
                🗑
              </button>
            </div>
          </div>
        ))}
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
        <div className="tiny muted">⚔️ {t('friends.challengeIn')}</div>
        <CrestSvg d={ct.crest} size={64} />
        <h2>{t('friendly.challenged', { manager: ct.manager, club: ct.name })}</h2>
        <div className="small muted">{t('common.ovr')} {ct.ovr} · {ct.tactics.formation}</div>
        <div className="tiny muted">{t('friendly.rules')}</div>
        <div className="tiny good">👥 {t('friends.willAdd')}</div>
        <div className="row wrap" style={{ justifyContent: 'center' }}>
          <button className="btn primary" onClick={() => startFriendly({ kind: 'challenge', team: ct }, true)}>⚔️ {t('friendly.playChallenge')}</button>
          <button className="btn ghost" onClick={() => setPendingChallenge(null)}>{t('friendly.decline')}</button>
        </div>
      </div>
    </Modal>
  );
}
