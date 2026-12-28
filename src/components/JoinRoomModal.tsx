import { FormEvent, useEffect, useRef, useState } from 'react';
import { Crown, Users, X } from 'lucide-react';
import { loadLastNickname } from '../storage';

interface JoinRoomModalProps {
  tribeName: string;
  roomCode: string;
  playerCount: number;
  isBusy: boolean;
  canClose?: boolean;
  onJoin: (nickname: string) => void;
  onClose?: () => void;
}

export function JoinRoomModal({
  tribeName,
  roomCode,
  playerCount,
  isBusy,
  canClose = false,
  onJoin,
  onClose,
}: JoinRoomModalProps) {
  const [nickname, setNickname] = useState(() => loadLastNickname());
  const [error, setError] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const t = window.setTimeout(() => inputRef.current?.focus(), 40);
    return () => window.clearTimeout(t);
  }, []);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const clean = nickname.trim();
    if (!clean) {
      setError('Scegli un nickname per entrare nella tribù.');
      inputRef.current?.focus();
      return;
    }
    onJoin(clean);
  };

  const willBeFirstLeader = playerCount === 0;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="join-modal-title"
      onClick={(e) => {
        if (canClose && onClose && e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal">
        <div className="modal-header">
          <h2 id="join-modal-title" className="modal-title">
            Entra nella tribù
          </h2>
          {canClose && onClose && (
            <button
              type="button"
              className="icon-btn icon-btn-sm"
              onClick={onClose}
              aria-label="Chiudi"
            >
              <X size={18} />
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            <div className="join-room-summary">
              <div className="join-room-tribe">{tribeName}</div>
              <div className="join-room-badges">
                <span className="badge badge-gen">Stanza {roomCode}</span>
                <span className="badge">
                  <Users size={11} />
                  {playerCount} {playerCount === 1 ? 'giocatore' : 'giocatori'}
                </span>
              </div>
              {willBeFirstLeader && (
                <div className="leader-hint-box">
                  <Crown size={15} />
                  Sei il primo a entrare: diventerai il <strong>Capotribù</strong>!
                </div>
              )}
            </div>

            <div className="field">
              <label className="field-label" htmlFor="player-nickname">
                Il tuo nickname
                <span className="field-hint">visibile a tutti</span>
              </label>
              <input
                ref={inputRef}
                id="player-nickname"
                type="text"
                className="input input-display"
                placeholder="es. Ciro, Giulia, Marco..."
                value={nickname}
                onChange={(e) => {
                  setNickname(e.target.value);
                  if (error) setError('');
                }}
                maxLength={24}
                autoComplete="nickname"
                disabled={isBusy}
              />
              {error && (
                <p className="inline-error" role="alert">
                  {error}
                </p>
              )}
            </div>
          </div>

          <div className="modal-footer">
            {canClose && onClose && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={onClose}
                disabled={isBusy}
              >
                Solo schermo
              </button>
            )}
            <button type="submit" className="btn btn-primary" disabled={isBusy}>
              {isBusy ? 'Ingresso...' : 'Entra nella stanza'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
