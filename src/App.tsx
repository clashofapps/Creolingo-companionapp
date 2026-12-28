import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Plus, Search, Star, X } from 'lucide-react';
import { CATEGORY_META, getMaxGeneration } from './constants';
import { DataModal } from './components/DataModal';
import { GameHeader } from './components/GameHeader';
import { GenZeroBanner } from './components/GenZeroBanner';
import { HelpModal } from './components/HelpModal';
import { StartScreen } from './components/StartScreen';
import { WordDetailModal } from './components/WordDetailModal';
import { WordModal } from './components/WordModal';
import {
  exportGameAsJson,
  formatDictionaryAsText,
  loadSavedGame,
  sanitizeGameState,
  saveGame,
} from './storage';
import { GameMode, GameState, SortMode, WordCategory, WordEntry } from './types';
import {
  createId,
  createNewGame,
  filterAndSortWords,
  groupWords,
} from './utils';

type Screen = 'start' | 'game';

export default function App() {
  const [game, setGame] = useState<GameState | null>(() => loadSavedGame());
  const [screen, setScreen] = useState<Screen>('start');

  const [search, setSearch] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>('pronunciation');
  const [genFilter, setGenFilter] = useState<number | 'all'>('all');

  const [wordModalState, setWordModalState] = useState<{
    open: boolean;
    editingWord?: WordEntry | null;
    initialMeaning?: string;
  }>({ open: false });
  const [detailWord, setDetailWord] = useState<WordEntry | null>(null);
  const [dataModalOpen, setDataModalOpen] = useState(false);
  const [helpModalOpen, setHelpModalOpen] = useState(false);

  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  useEffect(() => {
    saveGame(game);
  }, [game]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const anyModalOpen =
    wordModalState.open || Boolean(detailWord) || dataModalOpen || helpModalOpen;

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setWordModalState({ open: false });
        setDetailWord(null);
        setDataModalOpen(false);
        setHelpModalOpen(false);
        return;
      }

      if (screen !== 'game' || anyModalOpen) return;
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (isTyping) return;

      if (e.key === '/') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key.toLowerCase() === 'n') {
        e.preventDefault();
        setWordModalState({ open: true });
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [screen, anyModalOpen]);

  const handleStartNew = (tribeName: string, mode: GameMode) => {
    const next = createNewGame(tribeName, mode);
    setGame(next);
    setSearch('');
    setGenFilter('all');
    setSortMode('pronunciation');
    setScreen('game');
    showToast(`Partita iniziata: ${next.tribeName}`);
  };

  const handleResume = () => {
    if (!game) return;
    setScreen('game');
  };

  const handleChangeGeneration = (nextGen: number) => {
    if (!game) return;
    const maxGen = getMaxGeneration(game.mode);
    const clamped = Math.max(0, Math.min(maxGen, nextGen));
    setGame({
      ...game,
      currentGeneration: clamped,
      updatedAt: Date.now(),
    });
    showToast(`Passati alla Generazione ${clamped}`);
  };

  const handleSaveWord = (
    data: {
      pronunciation: string;
      meaning: string;
      generation: number;
      category?: WordCategory;
      note?: string;
      isCore?: boolean;
    },
    keepOpen: boolean
  ) => {
    if (!game) return;
    const now = Date.now();
    const editing = wordModalState.editingWord;

    if (editing) {
      const updatedWords = game.words.map((w) =>
        w.id === editing.id ? { ...w, ...data, updatedAt: now } : w
      );
      setGame({ ...game, words: updatedWords, updatedAt: now });
      setWordModalState({ open: false });
      showToast(`Aggiornata «${data.pronunciation}»`);
      return;
    }

    const newWord: WordEntry = {
      id: createId(),
      ...data,
      createdAt: now,
      updatedAt: now,
    };

    setGame({
      ...game,
      words: [...game.words, newWord],
      updatedAt: now,
    });
    showToast(`Aggiunta «${data.pronunciation}»`);

    if (!keepOpen) {
      setWordModalState({ open: false });
    }
  };

  const handleDeleteWord = (wordId: string) => {
    if (!game) return;
    const target = game.words.find((w) => w.id === wordId);
    setGame({
      ...game,
      words: game.words.filter((w) => w.id !== wordId),
      updatedAt: Date.now(),
    });
    setDetailWord(null);
    if (target) {
      showToast(`Eliminata «${target.pronunciation}»`);
    }
  };

  const handleExportJson = () => {
    if (!game) return;
    exportGameAsJson(game);
    showToast('Backup JSON scaricato');
  };

  const handleCopyText = async () => {
    if (!game) return;
    const text = formatDictionaryAsText(game);
    try {
      await navigator.clipboard.writeText(text);
      showToast('Dizionario copiato negli appunti');
    } catch {
      showToast('Impossibile copiare automaticamente');
    }
  };

  const handleImportJson = async (file: File) => {
    try {
      const raw = await file.text();
      const parsed = sanitizeGameState(JSON.parse(raw));
      if (!parsed) {
        showToast('File JSON non valido');
        return;
      }
      setGame(parsed);
      setSearch('');
      setGenFilter('all');
      setDataModalOpen(false);
      setScreen('game');
      showToast(`Importata «${parsed.tribeName}» (${parsed.words.length} parole)`);
    } catch {
      showToast('Errore nella lettura del file');
    }
  };

  const handleResetGame = () => {
    setGame(null);
    setDataModalOpen(false);
    setSearch('');
    setGenFilter('all');
    setScreen('start');
    showToast('Partita eliminata');
  };

  const filteredWords = useMemo(() => {
    if (!game) return [];
    return filterAndSortWords(game.words, search, genFilter, sortMode);
  }, [game, search, genFilter, sortMode]);

  const groups = useMemo(() => {
    return groupWords(filteredWords, sortMode);
  }, [filteredWords, sortMode]);

  const genCounts = useMemo(() => {
    const counts = new Map<number, number>();
    if (!game) return counts;
    for (const w of game.words) {
      counts.set(w.generation, (counts.get(w.generation) ?? 0) + 1);
    }
    return counts;
  }, [game]);

  const availableGenerations = useMemo(() => {
    if (!game) return [];
    const maxGen = getMaxGeneration(game.mode);
    return Array.from({ length: maxGen + 1 }, (_, i) => i).filter(
      (g) => g <= game.currentGeneration || (genCounts.get(g) ?? 0) > 0
    );
  }, [game, genCounts]);

  const showAlphaRail =
    (sortMode === 'pronunciation' || sortMode === 'meaning') && groups.length > 1;

  if (screen === 'start' || !game) {
    return (
      <>
        <StartScreen
          savedGame={game}
          onStartNew={handleStartNew}
          onResume={handleResume}
          onImportJson={handleImportJson}
        />
        {toast && (
          <div className="toast" role="status" aria-live="polite">
            <Check size={16} />
            {toast}
          </div>
        )}
      </>
    );
  }

  return (
    <div className="game-shell">
      <GameHeader
        game={game}
        onChangeGeneration={handleChangeGeneration}
        onOpenAdd={() => setWordModalState({ open: true })}
        onOpenData={() => setDataModalOpen(true)}
        onOpenHelp={() => setHelpModalOpen(true)}
        onGoHome={() => setScreen('start')}
      />

      <main className="game-main">
        {game.currentGeneration === 0 && (
          <GenZeroBanner
            words={game.words}
            onQuickAddMeaning={(meaning) =>
              setWordModalState({ open: true, initialMeaning: meaning })
            }
            onAdvanceGeneration={() => handleChangeGeneration(1)}
          />
        )}

        <section className="toolbar" aria-label="Cerca e filtra parole">
          <div className="toolbar-row">
            <div className="search-box">
              <Search size={17} className="search-icon" />
              <input
                ref={searchInputRef}
                type="search"
                className="input search-input"
                placeholder="Cerca pronuncia o significato..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                aria-label="Cerca parole"
              />
              {search && (
                <button
                  type="button"
                  className="search-clear"
                  onClick={() => setSearch('')}
                  aria-label="Pulisci ricerca"
                >
                  <X size={15} />
                </button>
              )}
            </div>

            <div className="sort-control">
              <select
                className="select sort-select"
                value={sortMode}
                onChange={(e) => setSortMode(e.target.value as SortMode)}
                aria-label="Ordina parole"
              >
                <option value="pronunciation">A → Z Pronuncia</option>
                <option value="meaning">A → Z Significato</option>
                <option value="newest">Più recenti</option>
                <option value="generation">Per generazione</option>
              </select>
            </div>
          </div>

          {availableGenerations.length > 1 && (
            <div className="filter-strip" role="group" aria-label="Filtra per generazione">
              <button
                type="button"
                className={`chip-btn ${genFilter === 'all' ? 'active' : ''}`}
                onClick={() => setGenFilter('all')}
              >
                Tutte
                <span className="chip-count">{game.words.length}</span>
              </button>
              {availableGenerations.map((g) => (
                <button
                  key={g}
                  type="button"
                  className={`chip-btn ${genFilter === g ? 'active' : ''}`}
                  onClick={() => setGenFilter(g)}
                >
                  Gen {g}
                  <span className="chip-count">{genCounts.get(g) ?? 0}</span>
                </button>
              ))}
            </div>
          )}

          {showAlphaRail && (
            <nav className="alpha-rail" aria-label="Indice alfabetico rapido">
              {groups.map((group) => (
                <button
                  key={group.key}
                  type="button"
                  className="alpha-btn"
                  onClick={() => {
                    const el = document.getElementById(group.key);
                    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }}
                >
                  {group.label}
                </button>
              ))}
            </nav>
          )}
        </section>

        {groups.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon">
              <Plus size={24} />
            </div>
            <h2 className="empty-title">
              {game.words.length === 0
                ? 'Il dizionario è ancora vuoto'
                : 'Nessuna parola trovata'}
            </h2>
            <p className="empty-text">
              {game.words.length === 0
                ? 'Iniziate a dare voce alla vostra tribù aggiungendo la prima parola inventata.'
                : 'Prova a cambiare la ricerca o il filtro generazione.'}
            </p>
            {game.words.length === 0 ? (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setWordModalState({ open: true })}
              >
                <Plus size={17} />
                Aggiungi prima parola
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  setSearch('');
                  setGenFilter('all');
                }}
              >
                Mostra tutte le parole
              </button>
            )}
          </div>
        ) : (
          <div className="word-groups">
            {groups.map((group) => (
              <section
                key={group.key}
                id={group.key}
                className="word-group"
                aria-label={group.label}
              >
                {sortMode !== 'newest' && (
                  <div className="word-group-header">
                    <span className="word-group-badge">{group.label}</span>
                    <div className="word-group-line" />
                    <span className="word-group-count">
                      {group.words.length}
                    </span>
                  </div>
                )}

                <div className="word-grid">
                  {group.words.map((word) => (
                    <button
                      key={word.id}
                      type="button"
                      className={`word-card ${word.isCore ? 'is-core' : ''}`}
                      onClick={() => setDetailWord(word)}
                    >
                      <div className="word-card-top">
                        <h3 className="word-pronunciation">{word.pronunciation}</h3>
                      </div>
                      <p className="word-meaning">{word.meaning}</p>
                      {word.note && (
                        <p className="word-note-preview">{word.note}</p>
                      )}
                      <div className="word-card-footer">
                        <span className="badge badge-gen">Gen {word.generation}</span>
                        {word.isCore && (
                          <span className="badge badge-core" title="Obbligatoria Gen 0">
                            <Star size={10} />
                            Chiave
                          </span>
                        )}
                        {word.category && (
                          <span className={`badge ${CATEGORY_META[word.category].colorClass}`}>
                            {CATEGORY_META[word.category].label}
                          </span>
                        )}
                      </div>
                    </button>
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </main>

      <button
        type="button"
        className="fab"
        onClick={() => setWordModalState({ open: true })}
        aria-label="Aggiungi nuova parola"
      >
        <Plus size={20} strokeWidth={2.5} />
        Nuova parola
      </button>

      {wordModalState.open && (
        <WordModal
          mode={game.mode}
          currentGeneration={game.currentGeneration}
          existingWords={game.words}
          editingWord={wordModalState.editingWord}
          initialMeaning={wordModalState.initialMeaning}
          onSave={handleSaveWord}
          onClose={() => setWordModalState({ open: false })}
        />
      )}

      {detailWord && (
        <WordDetailModal
          word={detailWord}
          onEdit={(w) => {
            setDetailWord(null);
            setWordModalState({ open: true, editingWord: w });
          }}
          onDelete={handleDeleteWord}
          onClose={() => setDetailWord(null)}
        />
      )}

      {dataModalOpen && (
        <DataModal
          game={game}
          onExportJson={handleExportJson}
          onCopyText={handleCopyText}
          onImportJson={handleImportJson}
          onGoHome={() => {
            setDataModalOpen(false);
            setScreen('start');
          }}
          onResetGame={handleResetGame}
          onClose={() => setDataModalOpen(false)}
        />
      )}

      {helpModalOpen && <HelpModal onClose={() => setHelpModalOpen(false)} />}

      {toast && (
        <div className="toast" role="status" aria-live="polite">
          <Check size={16} />
          {toast}
        </div>
      )}
    </div>
  );
}
