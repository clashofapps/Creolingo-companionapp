import { BookOpen, ChevronLeft, ChevronRight, Download, HelpCircle, Plus } from 'lucide-react';
import { getMaxGeneration } from '../constants';
import { GameState } from '../types';

interface GameHeaderProps {
  game: GameState;
  onChangeGeneration: (nextGen: number) => void;
  onOpenAdd: () => void;
  onOpenData: () => void;
  onOpenHelp: () => void;
  onGoHome: () => void;
}

export function GameHeader({
  game,
  onChangeGeneration,
  onOpenAdd,
  onOpenData,
  onOpenHelp,
  onGoHome,
}: GameHeaderProps) {
  const maxGen = getMaxGeneration(game.mode);

  return (
    <header className="game-header">
      <div className="game-header-inner">
        <div className="header-brand">
          <button
            type="button"
            className="header-logo"
            onClick={onGoHome}
            title="Torna alla schermata iniziale"
            aria-label="Torna alla schermata iniziale"
          >
            <BookOpen size={19} strokeWidth={2.2} />
          </button>
          <div className="header-titles">
            <h1 className="header-tribe">{game.tribeName}</h1>
            <div className="header-stats">
              <span>
                {game.words.length} {game.words.length === 1 ? 'parola' : 'parole'}
              </span>
              <span>·</span>
              <span>{game.mode === 'expert' ? 'Esperto' : 'Base'}</span>
            </div>
          </div>
        </div>

        <div className="gen-stepper" role="group" aria-label="Generazione attuale">
          <button
            type="button"
            className="icon-btn icon-btn-sm"
            style={{ border: 'none', background: 'transparent' }}
            disabled={game.currentGeneration <= 0}
            onClick={() => onChangeGeneration(game.currentGeneration - 1)}
            aria-label="Generazione precedente"
          >
            <ChevronLeft size={17} />
          </button>
          <span className="gen-pill">
            Gen {game.currentGeneration}/{maxGen}
          </span>
          <button
            type="button"
            className="icon-btn icon-btn-sm"
            style={{ border: 'none', background: 'transparent' }}
            disabled={game.currentGeneration >= maxGen}
            onClick={() => onChangeGeneration(game.currentGeneration + 1)}
            aria-label="Generazione successiva"
          >
            <ChevronRight size={17} />
          </button>
        </div>

        <div className="header-actions">
          <button
            type="button"
            className="btn btn-primary btn-sm desktop-only"
            onClick={onOpenAdd}
          >
            <Plus size={16} />
            Nuova parola
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={onOpenHelp}
            title="Promemoria regole"
            aria-label="Promemoria regole"
          >
            <HelpCircle size={18} />
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={onOpenData}
            title="Salvataggio, esporta e menu partita"
            aria-label="Salvataggio, esporta e menu partita"
          >
            <Download size={18} />
          </button>
        </div>
      </div>
    </header>
  );
}
