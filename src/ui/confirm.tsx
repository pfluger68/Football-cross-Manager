import { create } from 'zustand';
import { t } from '../i18n';
import { useBackClose } from './history';

/**
 * Ventana de confirmación para acciones que no se pueden deshacer (vender, liberar, borrar).
 * Dice qué va a pasar (jugador y monto) y el botón de cancelar queda a mano.
 */
interface Ask {
  title: string;
  text: string;
  ok: string;
  danger?: boolean;
  onOk: () => void;
}

const useConfirm = create<{ ask: Ask | null }>(() => ({ ask: null }));

export function askConfirm(a: Ask) {
  useConfirm.setState({ ask: a });
}

export function ConfirmHost() {
  const ask = useConfirm((s) => s.ask);
  return ask ? <ConfirmBox ask={ask} /> : null;
}

function ConfirmBox({ ask }: { ask: Ask }) {
  const close = () => useConfirm.setState({ ask: null });
  // Atrás del celular o Escape: cancelar
  useBackClose(close);
  return (
    <div className="modal-bg confirm-bg" onClick={close}>
      <div className="modal confirm" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" onClick={(e) => e.stopPropagation()}>
        <h3 id="confirm-title">{ask.title}</h3>
        <div className="small" style={{ margin: '8px 0 16px' }}>{ask.text}</div>
        <div className="row" style={{ gap: 8, justifyContent: 'flex-end' }}>
          <button className="btn" autoFocus onClick={close}>{t('common.cancel')}</button>
          <button
            className={`btn ${ask.danger ? 'danger' : 'primary'}`}
            onClick={() => {
              close();
              ask.onOk();
            }}
          >
            {ask.ok}
          </button>
        </div>
      </div>
    </div>
  );
}
