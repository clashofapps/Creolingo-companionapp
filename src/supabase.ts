import { createClient, RealtimeChannel } from '@supabase/supabase-js';
import { GameMode, GameState, WordCategory, WordEntry } from './types';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL?.trim() || '';
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() || '';

export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

export const supabase = isSupabaseConfigured
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    })
  : null;

const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ROOM_CODE_LENGTH = 6;

const VALID_CATEGORIES = new Set<WordCategory>([
  'base',
  'quotidiano',
  'concetto',
  'militare',
  'scienza',
  'meraviglia',
]);

interface DbGameRow {
  id: string;
  room_code: string;
  tribe_name: string;
  mode: string;
  current_generation: number;
  started_at: string;
  updated_at: string;
}

interface DbWordRow {
  id: string;
  game_id: string;
  pronunciation: string;
  meaning: string;
  generation: number;
  category: string | null;
  note: string | null;
  is_core: boolean;
  created_at: string;
  updated_at: string;
}

export function generateRoomCode(): string {
  const bytes = new Uint8Array(ROOM_CODE_LENGTH);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (b) => ROOM_ALPHABET[b % ROOM_ALPHABET.length]).join('');
}

export function normalizeRoomCode(input: string): string {
  return input
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, ROOM_CODE_LENGTH);
}

export function isValidRoomCode(input: string): boolean {
  return /^[A-Z2-9]{6}$/.test(input);
}

export function buildRoomShareUrl(roomCode: string): string {
  const url = new URL(window.location.href);
  url.searchParams.set('room', roomCode);
  return url.toString();
}

export function getRoomCodeFromUrl(): string | null {
  try {
    const raw = new URLSearchParams(window.location.search).get('room');
    if (!raw) return null;
    const normalized = normalizeRoomCode(raw);
    return isValidRoomCode(normalized) ? normalized : null;
  } catch {
    return null;
  }
}

export function setRoomCodeInUrl(roomCode: string | null): void {
  try {
    const url = new URL(window.location.href);
    if (roomCode) {
      url.searchParams.set('room', roomCode);
    } else {
      url.searchParams.delete('room');
    }
    window.history.replaceState({}, '', url.toString());
  } catch {
    // Ignore history API failures
  }
}

function mapCategory(value: string | null): WordCategory | undefined {
  if (!value) return undefined;
  return VALID_CATEGORIES.has(value as WordCategory) ? (value as WordCategory) : undefined;
}

function mapDbWord(row: DbWordRow): WordEntry {
  return {
    id: row.id,
    pronunciation: row.pronunciation,
    meaning: row.meaning,
    generation: row.generation,
    category: mapCategory(row.category),
    note: row.note ?? undefined,
    isCore: Boolean(row.is_core),
    createdAt: Date.parse(row.created_at) || Date.now(),
    updatedAt: Date.parse(row.updated_at) || Date.now(),
  };
}

function mapDbGame(row: DbGameRow, words: WordEntry[] = []): GameState {
  const mode: GameMode = row.mode === 'expert' ? 'expert' : 'base';
  return {
    id: row.id,
    roomCode: row.room_code,
    tribeName: row.tribe_name,
    mode,
    currentGeneration: row.current_generation,
    words,
    startedAt: Date.parse(row.started_at) || Date.now(),
    updatedAt: Date.parse(row.updated_at) || Date.now(),
  };
}

function toDbWord(gameId: string, word: WordEntry) {
  return {
    id: word.id,
    game_id: gameId,
    pronunciation: word.pronunciation.trim(),
    meaning: word.meaning.trim(),
    generation: Math.max(0, Math.min(5, Math.floor(word.generation))),
    category: word.category ?? null,
    note: word.note?.trim() || null,
    is_core: Boolean(word.isCore),
  };
}

export async function createCloudGame(
  tribeName: string,
  mode: GameMode,
  initialWords: WordEntry[] = [],
  currentGeneration = 0
): Promise<GameState> {
  if (!supabase) {
    throw new Error('Supabase non configurato');
  }

  let createdGame: DbGameRow | null = null;
  let lastError: unknown = null;

  for (let attempt = 0; attempt < 5; attempt++) {
    const roomCode = generateRoomCode();
    const { data, error } = await supabase
      .from('games')
      .insert({
        room_code: roomCode,
        tribe_name: tribeName.trim().slice(0, 60) || 'Tribù senza nome',
        mode,
        current_generation: Math.max(0, Math.min(mode === 'expert' ? 5 : 3, currentGeneration)),
      })
      .select('*')
      .single<DbGameRow>();

    if (!error && data) {
      createdGame = data;
      break;
    }

    lastError = error;
    // Retry on room_code unique constraint collision (23505)
    if (error?.code !== '23505') {
      throw error;
    }
  }

  if (!createdGame) {
    throw lastError ?? new Error('Impossibile creare la stanza');
  }

  let savedWords: WordEntry[] = [];
  if (initialWords.length > 0) {
    const rowsToInsert = initialWords.map((w) => ({
      game_id: createdGame.id,
      pronunciation: w.pronunciation.trim().slice(0, 60),
      meaning: w.meaning.trim().slice(0, 80),
      generation: Math.max(0, Math.min(5, Math.floor(w.generation))),
      category: w.category ?? null,
      note: w.note?.trim().slice(0, 240) || null,
      is_core: Boolean(w.isCore),
    }));

    const { data: wordsData, error: wordsError } = await supabase
      .from('words')
      .insert(rowsToInsert)
      .select('*');

    if (wordsError) {
      throw wordsError;
    }
    savedWords = ((wordsData ?? []) as DbWordRow[]).map(mapDbWord);
  }

  return mapDbGame(createdGame, savedWords);
}

export async function fetchCloudGameByCode(roomCode: string): Promise<GameState | null> {
  if (!supabase) {
    throw new Error('Supabase non configurato');
  }
  const normalized = normalizeRoomCode(roomCode);
  if (!isValidRoomCode(normalized)) {
    return null;
  }

  const { data: gameRow, error: gameError } = await supabase
    .from('games')
    .select('*')
    .eq('room_code', normalized)
    .maybeSingle<DbGameRow>();

  if (gameError) {
    throw gameError;
  }
  if (!gameRow) {
    return null;
  }

  const { data: wordRows, error: wordsError } = await supabase
    .from('words')
    .select('*')
    .eq('game_id', gameRow.id)
    .order('created_at', { ascending: true });

  if (wordsError) {
    throw wordsError;
  }

  return mapDbGame(gameRow, ((wordRows ?? []) as DbWordRow[]).map(mapDbWord));
}

export async function updateCloudGameGeneration(
  gameId: string,
  generation: number
): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase
    .from('games')
    .update({ current_generation: generation })
    .eq('id', gameId);
  if (error) {
    throw error;
  }
}

export async function upsertCloudWord(
  gameId: string,
  word: WordEntry
): Promise<WordEntry> {
  if (!supabase) {
    throw new Error('Supabase non configurato');
  }
  const { data, error } = await supabase
    .from('words')
    .upsert(toDbWord(gameId, word), { onConflict: 'id' })
    .select('*')
    .single<DbWordRow>();

  if (error || !data) {
    throw error ?? new Error('Errore nel salvataggio della parola');
  }
  return mapDbWord(data);
}

export async function deleteCloudWord(wordId: string): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('words').delete().eq('id', wordId);
  if (error) {
    throw error;
  }
}

export interface RealtimeCallbacks {
  onGameUpdate: (patch: Pick<GameState, 'tribeName' | 'mode' | 'currentGeneration' | 'updatedAt'>) => void;
  onWordUpsert: (word: WordEntry) => void;
  onWordDelete: (wordId: string) => void;
  onStatusChange: (status: 'connecting' | 'live' | 'error') => void;
}

export function subscribeToCloudGame(
  gameId: string,
  callbacks: RealtimeCallbacks
): () => void {
  if (!supabase) {
    return () => undefined;
  }

  callbacks.onStatusChange('connecting');

  const channel: RealtimeChannel = supabase
    .channel(`creolingo-game-${gameId}`)
    .on(
      'postgres_changes',
      {
        event: 'UPDATE',
        schema: 'public',
        table: 'games',
        filter: `id=eq.${gameId}`,
      },
      (payload) => {
        const row = payload.new as Partial<DbGameRow> | undefined;
        if (!row) return;
        callbacks.onGameUpdate({
          tribeName: typeof row.tribe_name === 'string' ? row.tribe_name : 'Tribù',
          mode: row.mode === 'expert' ? 'expert' : 'base',
          currentGeneration:
            typeof row.current_generation === 'number' ? row.current_generation : 0,
          updatedAt: row.updated_at ? Date.parse(row.updated_at) || Date.now() : Date.now(),
        });
      }
    )
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'words',
        filter: `game_id=eq.${gameId}`,
      },
      (payload) => {
        if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
          const row = payload.new as DbWordRow | undefined;
          if (row && row.id && row.pronunciation && row.meaning) {
            callbacks.onWordUpsert(mapDbWord(row));
          }
        } else if (payload.eventType === 'DELETE') {
          const oldRow = payload.old as { id?: string } | undefined;
          if (oldRow?.id) {
            callbacks.onWordDelete(oldRow.id);
          }
        }
      }
    )
    .subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        callbacks.onStatusChange('live');
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        callbacks.onStatusChange('error');
      }
    });

  return () => {
    void supabase?.removeChannel(channel);
  };
}
