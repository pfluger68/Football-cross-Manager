import { humanClub, nextRecoveryIn } from '../engine/career';
import { recoveryIntervalMs } from '../engine/facilities';
import { t } from '../i18n';
import { useGameState } from '../store/game';
import { useTicker } from './hooks';

function mmss(ms: number) {
  const s = Math.ceil(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Cartel con el ritmo de recuperación de condición y la cuenta regresiva al próximo punto. */
export function RecoveryInfo({ compact }: { compact?: boolean }) {
  const g = useGameState();
  useTicker(1000);
  const club = humanClub(g);
  const mins = Math.round(recoveryIntervalMs(club) / 60_000);
  return (
    <span className="chip recovery" title={t('recovery.tooltip')}>
      🔋 {compact ? t('recovery.short', { m: mins }) : t('recovery.rate', { m: mins, level: club.facilities.medical.level })}
      <b style={{ fontVariantNumeric: 'tabular-nums' }}>{t('recovery.next', { time: mmss(nextRecoveryIn(g)) })}</b>
    </span>
  );
}
