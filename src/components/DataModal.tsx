import { ChangeEvent, useRef, useState } from 'react';
import { Copy, Download, Home, RotateCcw, Upload, X } from 'lucide-react';
import { GameState } from '../types';

interface DataModalProps {
  game: GameState;
  onExportJson: () => void;
  onCopyText: () => void;
  onImportJson: (file: File) => void;
  onGoHome: () => void;
  onResetGame: () => void;
  onClose: () => void;
}

export function DataModal({
  game,
  onExportJson,
  onCopyText,
  onImportJson,
  onGoHome,
  onResetGame,
  onClose,
}: DataModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onImportJson(file);
    }
    e.target.value = '';
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="data-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal">
        <div className="modal-header">
          <h2 id="data-modal-title" className="modal-title">
            Dizionario e partita
          </h2>
          <button
            type="button"
            className="icon-btn icon-btn-sm"
            onClick={onClose}
            aria-label="Chiudi"
          >
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--ink-muted)' }}>
            La partita di <strong>{game.tribeName}</strong> ({game.words.length}{' '}
            {game.words.length === 1 ? 'parola' : 'parole'}) viene salvata automaticamente su questo dispositivo.
          </p>

          <div className="action-list">
            <div className="action-row">
              <div className="action-row-info">
                <span className="action-row-title">Copia dizionario</span>
                <span className="action-row-desc">Elenco testuale ordinato per pronuncia</span>
              </div>
              <button type="button" className="btn btn-secondary btn-sm" onClick={onCopyText}>
                <Copy size={15} />
                Copia
              </button>
            </div>

            <div className="action-row">
              <div className="action-row-info">
                <span className="action-row-title">Esporta backup (.json)</span>
                <span className="action-row-desc">Salva o invia la lingua agli amici</span>
              </div>
              <button type="button" className="btn btn-secondary btn-sm" onClick={onExportJson}>
                <Download size={15} />
                Esporta
              </button>
            </div>

            <div className="action-row">
              <div className="action-row-info">
                <span className="action-row-title">Importa partita (.json)</span>
                <span className="action-row-desc">Sostituisce la partita corrente</span>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                onChange={handleFileChange}
                hidden
              />
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload size={15} />
                Importa
              </button>
            </div>

            <div className="action-row">
              <div className="action-row-info">
                <span className="action-row-title">Schermata iniziale</span>
                <span className="action-row-desc">La partita resta salvata e riprendibile</span>
              </div>
              <button type="button" className="btn btn-secondary btn-sm" onClick={onGoHome}>
                <Home size={15} />
                Home
              </button>
            </div>

            <div className="action-row" style={{ borderColor: 'rgba(180, 54, 46, 0.25)' }}>
              <div className="action-row-info">
                <span className="action-row-title" style={{ color: 'var(--danger)' }}>
                  Elimina partita corrente
                </span>
                <span className="action-row-desc">
                  Cancella tutte le parole salvate in locale
                </span>
              </div>
              {confirmReset ? (
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    onClick={onResetGame}
                  >
                    Conferma
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setConfirmReset(false)}
                  >
                    No
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  className="btn btn-danger-soft btn-sm"
                  onClick={() => setConfirmReset(true)}
                >
                  <RotateCcw size={15} />
                  Azzera
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
