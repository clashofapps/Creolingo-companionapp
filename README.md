# Creolingo — Companion App

Una web app leggera e pensata per il tavolo da gioco per accompagnare le partite di **Creolingo** (ed. Ghenos Games / *Gibberers*): avvii la partita, crei le parole della **Generazione 0** (con le 4 obbligatorie *Sì, No, Io, Sapere*) e costruisci man mano il dizionario condiviso della tua tribù in ordine alfabetico.

## Funzionalità

- **Start partita rapido**: scegli nome della tribù (o genera un nome casuale) e modalità **Base (Gen 0–3)** oppure **Esperto (Gen 0–5)**.
- **Setup Generazione 0**: avanzamento `x / 18` parole di base e scorciatoie rapide per le 4 parole obbligatorie (**Sì, No, Io, Sapere**).
- **Dizionario vivo**: aggiungi parole al volo mentre giocate, con avviso automatico se inventate una pronuncia già esistente, categoria opzionale e note (accento, gesto, etimologia).
- **Consultazione veloce**: ricerca istantanea, filtro per generazione, ordinamento per **pronuncia**, **significato**, **più recenti** o **generazione**, e indice rapido **A–Z**.
- **Vista grande da tavolo**: tocca una parola per mostrarla grande agli altri giocatori, modificarla o eliminarla.
- **Salvataggio automatico & Backup**: tutto resta salvato in locale nel browser (`localStorage`), con esportazione/importazione `.json` e copia testuale del dizionario.

## Sviluppo locale

Richiede **Node.js 20+**.

```bash
npm install
npm run dev
```

Altre utili verifiche prima di fare push:

```bash
npm run build
npm run preview
```

## Collaborare su GitHub

1. Il proprietario del repository può aggiungere il collaboratore da:
   **Settings → Collaborators → Add people**.
2. Ogni modifica conviene farla su un branch dedicato e aprire una Pull Request verso `main`:

```bash
git checkout -b feat/descrizione-breve
# ... modifiche ...
git add .
git commit -m "Aggiunge ..."
git push -u origin feat/descrizione-breve
```

## Pubblicazione su GitHub Pages

Il repository include già il workflow [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) e `base: './'` in [`vite.config.ts`](vite.config.ts).

1. Su GitHub vai in **Settings → Pages**.
2. Sotto **Build and deployment → Source**, seleziona **GitHub Actions**.
3. Ogni push su `main` compilerà e pubblicherà automaticamente il sito su `https://<tuo-utente>.github.io/<nome-repo>/`.

> **Nota**: sui profili GitHub gratuiti, GitHub Pages richiede che il repository sia **pubblico**.

## Struttura del progetto

```text
src/
  types.ts                    # Tipi principali (GameState, WordEntry, ...)
  constants.ts                # Generazioni, parole obbligatorie Gen 0, categorie
  utils.ts                    # Ricerca, ordinamento, raggruppamento A-Z, duplicati
  storage.ts                  # localStorage, export/import JSON e testo
  components/
    StartScreen.tsx           # Schermata iniziale / nuova o riprendi partita
    GameHeader.tsx            # Barra superiore con stepper generazione
    GenZeroBanner.tsx         # Checklist delle 18 parole base di Gen 0
    WordModal.tsx             # Modale aggiunta / modifica parola
    WordDetailModal.tsx       # Vista ingrandita da tavolo della parola
    DataModal.tsx             # Copia, esporta, importa e reset partita
    HelpModal.tsx             # Promemoria rapido regole e scorciatoie
  App.tsx                     # Stato principale e orchestrazione
  index.css                   # Stili e palette editoriale responsive
```
