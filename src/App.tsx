import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Plus, Search, Star, X } from 'lucide-react';
import { getMaxGeneration, CATEGORY_META } from './constants';
import { DataModal } from './components/DataModal';
import { GameHeader } from './components/GameHeader';
import { GenZeroBanner } from './components/GenZeroBanner';
import { HelpModal } from './components/HelpModal';
import { StartScreen } from './components/StartScreen';
import { WordDetailModal } from './components/WordDetailModal';
import { WordModal } from './components/WordModal';
import {
  exportGameAsJson,
  forgetRecentRoom,
  formatDictionaryAsText,
  loadRecentRooms,
  loadSavedGame,
  rememberRecentRoom,
  sanitizeGameState,
  saveGame,
} from './storage';
import {
  buildRoomShareUrl,
  createCloudGame,
  deleteCloudWord,
  fetchCloudGameByCode,
  getRoomCodeFromUrl,
  isSupabaseConfigured,
  setRoomCodeInUrl,
  subscribeToCloudGame,
  updateCloudGameGeneration,
  upsertCloudWord,
} from './supabase';
import {
  GameMode,
  GameState,
  SavedRoomSummary,
  SortMode,
  SyncStatus,
  WordCategory,
  WordEntry,
} from './types';
import {
  createId,
  createNewGame,
  filterAndSortWords,
  groupWords,
} from './utils';

type Screen = 'start' | 'game';

function mergeWord(words: WordEntry[], incoming: WordEntry): WordEntry[] {
  const idx = words.findIndex((w) => w.id === incoming.id);
  if (idx === -1) return [...words, incoming];
  const next = [...words];
  next[idx] = incoming;
  return next;
}

export default function App() {
  const [game, setGame] = useState<GameState | null>(() => loadSavedGame());
  const [recentRooms, setRecentRooms] = useState<SavedRoomSummary[]>(() =>
    loadRecentRooms()
  );
  const [screen, setScreen] = useState<Screen>('start');
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('offline');
  const [isCloudBusy, setIsCloudBusy] = useState(false);
  const [joinError, setJoinError] = useState('');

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
  const pendingWritesRef = useRef(0);
  const autoJoinAttemptedRef = useRef(false);
  const initialUrlRoomRef = useRef<string | null>(getRoomCodeFromUrl());
  const hasLeftInitialRoomRef = useRef(false);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2800);
  }, []);

  const beginSync = useCallback(() => {
    pendingWritesRef.current += 1;
    setSyncStatus('syncing');
  }, []);

  const endSync = useCallback((failed = false) => {
    pendingWritesRef.current = Math.max(0, pendingWritesRef.current - 1);
    if (failed) {
      setSyncStatus('error');
    } else if (pendingWritesRef.current === 0) {
      setSyncStatus('live');
    }
  }, []);

  // Keep localStorage cache & recent rooms updated
  useEffect(() => {
    saveGame(game);
    if (game?.roomCode) {
      setRecentRooms(rememberRecentRoom(game));
    }
  }, [game]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Sync URL query param (?room=XXXXXX) with active screen without wiping initial share link
  useEffect(() => {
    if (screen === 'game' && game?.roomCode) {
      hasLeftInitialRoomRef.current = true;
      setRoomCodeInUrl(game.roomCode);
    } else if (screen === 'start' && (hasLeftInitialRoomRef.current || !initialUrlRoomRef.current)) {
      setRoomCodeInUrl(null);
    }
  }, [screen, game?.roomCode]);

  const joinCloudRoom = useCallback(
    async (roomCode: string, silentIfMissing = false) => {
      if (!isSupabaseConfigured) return;
      setIsCloudBusy(true);
      setJoinError('');
      try {
        const loaded = await fetchCloudGameByCode(roomCode);
        if (!loaded) {
          const msg = `Nessuna stanza trovata con codice ${roomCode}.`;
          setJoinError(msg);
          if (silentIfMissing) {
            setRoomCodeInUrl(null);
          }
          showToast(msg);
          return;
        }
        setGame(loaded);
        setSearch('');
        setGenFilter('all');
        setSortMode('pronunciation');
        setScreen('game');
        showToast(`Entrato nella stanza ${loaded.roomCode}`);
      } catch {
        const msg = 'Impossibile connettersi al cloud. Riprova tra poco.';
        setJoinError(msg);
        showToast(msg);
      } finally {
        setIsCloudBusy(false);
      }
    },
    [showToast]
  );

  // Auto-join room from shared URL (?room=XXXXXX)
  useEffect(() => {
    if (autoJoinAttemptedRef.current || !isSupabaseConfigured) return;
    autoJoinAttemptedRef.current = true;
    const urlRoomCode = initialUrlRoomRef.current;
    if (urlRoomCode) {
      void joinCloudRoom(urlRoomCode, true);
    }
  }, [joinCloudRoom]);

  // Real-time Supabase subscription when inside a cloud room
  const activeCloudGameId = screen === 'game' && game?.roomCode ? game.id : null;

  useEffect(() => {
    if (!activeCloudGameId || !isSupabaseConfigured) {
      setSyncStatus('offline');
      return;
    }

    const unsubscribe = subscribeToCloudGame(activeCloudGameId, {
      onGameUpdate: (patch) => {
        setGame((prev) => {
          if (!prev || prev.id !== activeCloudGameId) return prev;
          return {
            ...prev,
            tribeName: patch.tribeName,
            mode: patch.mode,
            currentGeneration: patch.currentGeneration,
            updatedAt: patch.updatedAt,
          };
        });
      },
      onWordUpsert: (incoming) => {
        setGame((prev) => {
          if (!prev || prev.id !== activeCloudGameId) return prev;
          return {
            ...prev,
            words: mergeWord(prev.words, incoming),
            updatedAt: Math.max(prev.updatedAt, incoming.updatedAt),
          };
        });
        setDetailWord((prev) => (prev && prev.id === incoming.id ? incoming : prev));
      },
      onWordDelete: (wordId) => {
        setGame((prev) => {
          if (!prev || prev.id !== activeCloudGameId) return prev;
          return {
            ...prev,
            words: prev.words.filter((w) => w.id !== wordId),
            updatedAt: Date.now(),
          };
        });
        setDetailWord((prev) => (prev && prev.id === wordId ? null : prev));
      },
      onStatusChange: (status) => {
        if (pendingWritesRef.current === 0 || status === 'error') {
          setSyncStatus(status);
        }
      },
    });

    return unsubscribe;
  }, [activeCloudGameId]);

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

  const handleStartNew = async (tribeName: string, mode: GameMode) => {
    const draft = createNewGame(tribeName, mode);
    if (isSupabaseConfigured) {
      setIsCloudBusy(true);
      try {
        const cloudGame = await createCloudGame(draft.tribeName, draft.mode);
        setGame(cloudGame);
        setSearch('');
        setGenFilter('all');
        setSortMode('pronunciation');
        setScreen('game');
        showToast(`Stanza creata: ${cloudGame.roomCode}`);
        return;
      } catch {
        showToast('Cloud non raggiungibile: partita avviata in locale');
      } finally {
        setIsCloudBusy(false);
      }
    }

    setGame(draft);
    setSearch('');
    setGenFilter('all');
    setSortMode('pronunciation');
    setScreen('game');
    showToast(`Partita iniziata: ${draft.tribeName}`);
  };

  const handleResume = () => {
    if (!game) return;
    setScreen('game');
    if (game.roomCode && isSupabaseConfigured) {
      // Refresh latest cloud words silently in background
      void fetchCloudGameByCode(game.roomCode)
        .then((latest) => {
          if (latest) setGame(latest);
        })
        .catch(() => {
          setSyncStatus('error');
        });
    }
  };

  const handleForgetRecent = (roomCode: string) => {
    setRecentRooms(forgetRecentRoom(roomCode));
  };

  const handleChangeGeneration = async (nextGen: number) => {
    if (!game) return;
    const maxGen = getMaxGeneration(game.mode);
    const clamped = Math.max(0, Math.min(maxGen, nextGen));
    const prevGen = game.currentGeneration;
    setGame({
      ...game,
      currentGeneration: clamped,
      updatedAt: Date.now(),
    });
    showToast(`Passati alla Generazione ${clamped}`);

    if (game.roomCode && isSupabaseConfigured) {
      beginSync();
      try {
        await updateCloudGameGeneration(game.id, clamped);
        endSync(false);
      } catch {
        endSync(true);
        setGame((prev) =>
          prev && prev.id === game.id ? { ...prev, currentGeneration: prevGen } : prev
        );
        showToast('Errore di sincronizzazione: generazione non salvata');
      }
    }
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
    const cloudGameId = game.roomCode && isSupabaseConfigured ? game.id : null;

    if (editing) {
      const updatedWord: WordEntry = { ...editing, ...data, updatedAt: now };
      const prevWords = game.words;
      setGame({
        ...game,
        words: prevWords.map((w) => (w.id === editing.id ? updatedWord : w)),
        updatedAt: now,
      });
      setWordModalState({ open: false });
      showToast(`Aggiornata «${data.pronunciation}»`);

      if (cloudGameId) {
        beginSync();
        void upsertCloudWord(cloudGameId, updatedWord)
          .then((saved) => {
            setGame((prev) =>
              prev && prev.id === cloudGameId
                ? { ...prev, words: mergeWord(prev.words, saved) }
                : prev
            );
            endSync(false);
          })
          .catch(() => {
            endSync(true);
            setGame((prev) =>
              prev && prev.id === cloudGameId ? { ...prev, words: prevWords } : prev
            );
            showToast('Errore nel salvataggio cloud: modifica annullata');
          });
      }
      return;
    }

    const newWord: WordEntry = {
      id: createId(),
      ...data,
      createdAt: now,
      updatedAt: now,
    };

    setGame((prev) =>
      prev
        ? {
            ...prev,
            words: [...prev.words, newWord],
            updatedAt: now,
          }
        : prev
    );
    showToast(`Aggiunta «${data.pronunciation}»`);

    if (!keepOpen) {
      setWordModalState({ open: false });
    }

    if (cloudGameId) {
      beginSync();
      void upsertCloudWord(cloudGameId, newWord)
        .then((saved) => {
          setGame((prev) =>
            prev && prev.id === cloudGameId
              ? { ...prev, words: mergeWord(prev.words, saved) }
              : prev
          );
          endSync(false);
        })
        .catch(() => {
          endSync(true);
          setGame((prev) =>
            prev && prev.id === cloudGameId
              ? { ...prev, words: prev.words.filter((w) => w.id !== newWord.id) }
              : prev
          );
          showToast('Errore nel salvataggio cloud: parola non sincronizzata');
        });
    }
  };

  const handleDeleteWord = (wordId: string) => {
    if (!game) return;
    const target = game.words.find((w) => w.id === wordId);
    const cloudGameId = game.roomCode && isSupabaseConfigured ? game.id : null;

    setGame((prev) =>
      prev
        ? {
            ...prev,
            words: prev.words.filter((w) => w.id !== wordId),
            updatedAt: Date.now(),
          }
        : prev
    );
    setDetailWord(null);
    if (target) {
      showToast(`Eliminata «${target.pronunciation}»`);
    }

    if (cloudGameId && target) {
      beginSync();
      void deleteCloudWord(wordId)
        .then(() => endSync(false))
        .catch(() => {
          endSync(true);
          setGame((prev) =>
            prev && prev.id === cloudGameId
              ? { ...prev, words: mergeWord(prev.words, target) }
              : prev
          );
          showToast('Errore cloud: parola ripristinata');
        });
    }
  };

  const handlePromoteToCloud = async () => {
    if (!game || game.roomCode || !isSupabaseConfigured) return;
    setIsCloudBusy(true);
    try {
      const cloudGame = await createCloudGame(
        game.tribeName,
        game.mode,
        game.words,
        game.currentGeneration
      );
      setGame(cloudGame);
      showToast(`Stanza creata: ${cloudGame.roomCode}`);
    } catch {
      showToast('Impossibile caricare la partita sul cloud');
    } finally {
      setIsCloudBusy(false);
    }
  };

  const handleCopyRoomCode = async () => {
    if (!game?.roomCode) return;
    try {
      await navigator.clipboard.writeText(game.roomCode);
      showToast(`Codice ${game.roomCode} copiato`);
    } catch {
      showToast('Impossibile copiare automaticamente');
    }
  };

  const handleCopyRoomLink = async () => {
    if (!game?.roomCode) return;
    try {
      await navigator.clipboard.writeText(buildRoomShareUrl(game.roomCode));
      showToast('Link stanza copiato negli appunti');
    } catch {
      showToast('Impossibile copiare automaticamente');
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
      // Import as local game so user explicitly chooses if they want to create a new shared room
      setGame({ ...parsed, roomCode: undefined });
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
    showToast(game?.roomCode ? 'Sei uscito dalla stanza' : 'Partita eliminata');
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
          recentRooms={recentRooms}
          cloudEnabled={isSupabaseConfigured}
          isBusy={isCloudBusy}
          joinError={joinError}
          onStartNew={handleStartNew}
          onJoinRoom={(code) => void joinCloudRoom(code)}
          onClearJoinError={() => setJoinError('')}
          onResume={handleResume}
          onForgetRecent={handleForgetRecent}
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
        syncStatus={syncStatus}
        onChangeGeneration={(g) => void handleChangeGeneration(g)}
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
            onAdvanceGeneration={() => void handleChangeGeneration(1)}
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
                    <span className="word-group-count">{group.words.length}</span>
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
          cloudEnabled={isSupabaseConfigured}
          syncStatus={syncStatus}
          isPromoting={isCloudBusy}
          onCopyRoomCode={() => void handleCopyRoomCode()}
          onCopyRoomLink={() => void handleCopyRoomLink()}
          onPromoteToCloud={() => void handlePromoteToCloud()}
          onExportJson={handleExportJson}
          onCopyText={() => void handleCopyText()}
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
