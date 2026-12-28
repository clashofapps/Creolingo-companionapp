import { ChangeEvent, FormEvent, useRef, useState } from 'react';
import { BookOpen, Dices, Play, Sparkles, Upload } from 'lucide-react';
import { GameMode, GameState } from '../types';
import { pickRandomTribeName } from '../utils';

interface StartScreenProps {
  savedGame: GameState | null;
  onStartNew: (tribeName: string, mode: GameMode) => void;
  onResume: () => void;
  onImportJson: (file: File) => void;
}

export function StartScreen({
  savedGame,
  onStartNew,
  onResume,
  onImportJson,
}: StartScreenProps) {
  const [tribeName, setTribeName] = useState('');
  const [mode, setMode] = useState<GameMode>('base');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onStartNew(tribeName, mode);
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onImportJson(file);
    }
    e.target.value = '';
  };

  return (
    <div className="start-page">
      <div className="start-container">
        <div className="brand-hero">
          <div className="brand-mark">
            <div className="brand-icon" aria-hidden="true">
              <BookOpen size={26} strokeWidth={2.2} />
            </div>
          </div>
          <span className="brand-eyebrow">Companion App</span>
          <h1 className="brand-title">Creolingo</h1>
          <p className="brand-subtitle">
            Avvia la partita, inventa la tua lingua dalla Generazione 0 e costruisci il dizionario della tribù mentre giocate.
          </p>
        </div>

        {savedGame && (
          <div className="card resume-card">
            <div className="resume-info">
              <span className="resume-tag">Partita salvata</span>
              <h2 className="resume-name">{savedGame.tribeName}</h2>
              <span className="resume-meta">
                Gen {savedGame.currentGeneration} · {savedGame.words.length}{' '}
                {savedGame.words.length === 1 ? 'parola' : 'parole'} · Modalità{' '}
                {savedGame.mode === 'expert' ? 'Esperto' : 'Base'}
              </span>
            </div>
            <button type="button" className="btn btn-sage" onClick={onResume}>
              <Play size={16} />
              Riprendi
            </button>
          </div>
        )}

        <form className="card start-form" onSubmit={handleSubmit}>
          <h2 className="start-form-title">Nuova partita</h2>

          <div className="field">
            <label className="field-label" htmlFor="tribe-name">
              Nome della tribù o della lingua
              <span className="field-hint">opzionale</span>
            </label>
            <div className="input-with-btn">
              <input
                id="tribe-name"
                type="text"
                className="input"
                placeholder="es. Tribù del Fiume"
                value={tribeName}
                onChange={(e) => setTribeName(e.target.value)}
                maxLength={48}
                autoComplete="off"
              />
              <button
                type="button"
                className="icon-btn"
                onClick={() => setTribeName(pickRandomTribeName())}
                title="Suggerisci un nome casuale"
                aria-label="Suggerisci un nome casuale"
                style={{ width: 46, height: 46, flexShrink: 0 }}
              >
                <Dices size={19} />
              </button>
            </div>
          </div>

          <div className="field">
            <span className="field-label">Modalità di gioco</span>
            <div className="mode-grid">
              <button
                type="button"
                className={`mode-card ${mode === 'base' ? 'active' : ''}`}
                onClick={() => setMode('base')}
                aria-pressed={mode === 'base'}
              >
                <span className="mode-name">Base</span>
                <span className="mode-desc">Generazioni 0 → 3</span>
              </button>
              <button
                type="button"
                className={`mode-card ${mode === 'expert' ? 'active' : ''}`}
                onClick={() => setMode('expert')}
                aria-pressed={mode === 'expert'}
              >
                <span className="mode-name">Esperto</span>
                <span className="mode-desc">Generazioni 0 → 5</span>
              </button>
            </div>
          </div>

          <button type="submit" className="btn btn-primary btn-lg">
            <Sparkles size={18} />
            Inizia partita
          </button>
        </form>

        <div className="start-footer-actions">
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleFileChange}
            hidden
          />
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload size={15} />
            Importa dizionario (.json)
          </button>
        </div>
      </div>
    </div>
  );
}
