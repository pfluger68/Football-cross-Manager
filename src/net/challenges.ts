/**
 * DESAFÍOS EN VIVO ENTRE AMIGOS
 * - Si tu amigo está conectado, le llega la invitación al instante: puede dirigir su equipo,
 *   dejar que lo dirija la computadora o rechazar.
 * - Si alguno tiene un partido oficial cerca (15 min) o en juego, se propone un horario posterior:
 *   los partidos de liga y copa siempre tienen prioridad.
 * - Cada uno sufre los efectos del partido en su propio equipo.
 */
import { useEffect } from 'react';
import { now } from '../engine/career';
import { challengeInput, challengeTeam, type ChallengeTeam, sanitizeTeam } from '../engine/friendly';
import { addFriend, friendId, friendsOf, officialBusy, planChallenge } from '../engine/friends';
import { MatchSim } from '../engine/match';
import { t } from '../i18n';
import { useGame } from '../store/game';
import { net, myNetId, type NetMsg } from './net';
import { OnlineMatch } from './onlineMatch';

const ANSWER_MS = 45_000;

const me = () => myNetId(useGame.getState().user?.id);
const hhmm = (ms: number) => new Date(ms).toLocaleTimeString(useGame.getState().game?.lang, { hour: '2-digit', minute: '2-digit' });

/** Arranca el partido en vivo entre los dos (mismo partido en los dos dispositivos). */
function startOnline(homeCT: ChallengeTeam, awayCT: ChallengeTeam, mySide: 0 | 1, peer: string, mid: string, seed: number) {
  const st = useGame.getState();
  const g = st.game;
  if (!g) return;
  const home = challengeInput(g, homeCT, false, mySide === 0);
  const away = challengeInput(g, awayCT, false, mySide === 1);
  const sim = new MatchSim(home, away, seed);
  const om = new OnlineMatch(sim, mySide, peer, mid);
  om.onPeerLost = () => useGame.getState().toast(t('live.peerLost'), 'bad');
  const opponent = mySide === 0 ? awayCT : homeCT;
  useGame.setState({
    live: sim, online: om, friendly: { challenge: opponent }, liveFixtureId: null, intlLiveId: null, practice: false,
    academyRun: null, invite: null, outgoing: null, pendingChallenge: null, screen: 'match',
  });
}

/** Desafiar en vivo a un amigo conectado. */
export function challengeLive(friendId: string) {
  const st = useGame.getState();
  const g = st.game;
  const f = g ? friendsOf(g).find((x) => x.id === friendId) : null;
  if (!g || !f?.team.uid) return;
  const busy = officialBusy(g);
  if (busy) {
    useGame.setState({ proposal: { friendId, at: busy.from, reason: 'me', fixtureAt: busy.fixture.scheduledAt } });
    return;
  }
  const mid = `m${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const seed = (Math.random() * 2 ** 31) >>> 0;
  const mine = challengeTeam(g, me());
  net.send({ kind: 'invite', to: f.team.uid, mid, team: mine, seed });
  useGame.setState({ outgoing: { to: f.team.uid, mid, friendId, mine, seed } });
  window.setTimeout(() => {
    const o = useGame.getState().outgoing;
    if (o?.mid !== mid) return;
    net.send({ kind: 'cancel', to: o.to, mid });
    useGame.setState({ outgoing: null, proposal: { friendId, at: now(g), reason: 'noAnswer' } });
  }, ANSWER_MS);
}

export function cancelOutgoing() {
  const o = useGame.getState().outgoing;
  if (o) net.send({ kind: 'cancel', to: o.to, mid: o.mid });
  useGame.setState({ outgoing: null });
}

/** Aceptar y dirigir mi equipo. */
export function acceptInvite() {
  const st = useGame.getState();
  const inv = st.invite;
  const g = st.game;
  if (!inv || !g) return;
  const busy = officialBusy(g);
  if (busy) {
    net.send({ kind: 'busy', to: inv.from, mid: inv.mid, at: busy.from, fixtureAt: busy.fixture.scheduledAt });
    useGame.setState({ invite: null });
    return;
  }
  const mine = challengeTeam(g, me());
  addFriend(g, inv.team);
  net.send({ kind: 'accept', to: inv.from, mid: inv.mid, team: mine });
  startOnline(inv.team, mine, 1, inv.from, inv.mid, inv.seed);
}

/** Que juegue mi equipo dirigido por la computadora (mi plantel no se cansa: juega la foto). */
export function autoInvite() {
  const st = useGame.getState();
  const inv = st.invite;
  const g = st.game;
  if (!inv || !g) return;
  addFriend(g, inv.team);
  net.send({ kind: 'auto', to: inv.from, mid: inv.mid, team: challengeTeam(g, me()) });
  useGame.setState({ invite: null });
  st.mutate(() => {});
}

export function declineInvite() {
  const inv = useGame.getState().invite;
  if (inv) net.send({ kind: 'decline', to: inv.from, mid: inv.mid });
  useGame.setState({ invite: null });
}

/** Programar el desafío para la hora propuesta (después del partido oficial). */
export function acceptProposal() {
  const st = useGame.getState();
  const p = st.proposal;
  if (!p || !p.friendId) return useGame.setState({ proposal: null });
  st.mutate((g) => planChallenge(g, p.friendId, p.at));
  st.toast(t('live.planned', { time: hhmm(p.at) }), 'good');
  useGame.setState({ proposal: null });
}

function onMessage(m: NetMsg) {
  const st = useGame.getState();
  const g = st.game;
  if (!g) return;
  if (m.kind === 'invite') {
    const team = sanitizeTeam(m.team as ChallengeTeam);
    // ocupado: partido oficial cerca o mirando un partido → se propone otro horario
    const busy = officialBusy(g);
    if (busy || st.screen === 'match' || st.invite) {
      const at = busy?.from ?? now(g) + 15 * 60_000;
      net.send({ kind: 'busy', to: m.from, mid: m.mid, at, fixtureAt: busy?.fixture.scheduledAt });
      st.mutate((s) => {
        addFriend(s, team);
        planChallenge(s, friendId(team), at);
      });
      st.toast(t('live.busyIncoming', { manager: team.manager, time: hhmm(at) }), 'info');
      return;
    }
    useGame.setState({ invite: { from: m.from, mid: m.mid, team, seed: Number(m.seed) >>> 0 } });
    return;
  }
  if (m.kind === 'cancel' && st.invite?.mid === m.mid) {
    useGame.setState({ invite: null });
    st.toast(t('live.cancelled'), 'info');
    return;
  }
  const o = st.outgoing;
  if (!o || o.mid !== m.mid) return;
  if (m.kind === 'accept') {
    const team = sanitizeTeam(m.team as ChallengeTeam);
    st.mutate((s) => addFriend(s, team));
    startOnline(o.mine, team, 0, o.to, o.mid, o.seed);
  } else if (m.kind === 'decline') {
    useGame.setState({ outgoing: null });
    st.toast(t('live.declined'), 'info');
  } else if (m.kind === 'busy') {
    useGame.setState({ outgoing: null, proposal: { friendId: o.friendId, at: Number(m.at), reason: 'them', fixtureAt: Number(m.fixtureAt) || undefined } });
  } else if (m.kind === 'auto') {
    const team = sanitizeTeam(m.team as ChallengeTeam);
    st.mutate((s) => addFriend(s, team));
    useGame.setState({ outgoing: null });
    st.startFriendly({ kind: 'challenge', team }, true);
  }
}

/** Conecta la red y escucha invitaciones; avisa cuando llega la hora de un desafío programado. */
export function useNetLink() {
  const hasGame = useGame((s) => !!s.game);
  const userId = useGame((s) => s.user?.id ?? null);
  // los amigos (sus identificadores de red): se mira sólo la conexión de ellos
  const friendIds = useGame((s) => (s.game?.friends ?? []).map((f) => f.team.uid ?? '').filter(Boolean).sort().join(','));
  useEffect(() => {
    if (hasGame) net.watch(friendIds ? friendIds.split(',') : []);
  }, [hasGame, friendIds, userId]);
  useEffect(() => {
    if (!hasGame) return;
    net.start(myNetId(userId));
    net.watch((useGame.getState().game?.friends ?? []).map((f) => f.team.uid ?? '').filter(Boolean));
    const off = net.on(onMessage);
    const warned = new Set<string>();
    const id = window.setInterval(() => {
      const g = useGame.getState().game;
      if (!g) return;
      for (const p of g.challengePlans ?? []) {
        if (now(g) >= p.at && !warned.has(p.id)) {
          warned.add(p.id);
          const f = friendsOf(g).find((x) => x.id === p.friendId);
          if (f) useGame.getState().toast(t('live.planDue', { manager: f.manager }), 'good');
        }
      }
    }, 15_000);
    return () => {
      off();
      window.clearInterval(id);
    };
  }, [hasGame, userId]);
}
