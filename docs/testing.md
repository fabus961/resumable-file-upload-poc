# Testing

## Überblick

| Bereich  | Tooling                          | Was wird getestet |
| -------- | -------------------------------- | ----------------- |
| Backend  | Vitest + Supertest               | Health, tus-Endpoint, Upload-Verzeichnis, **echter Upload + Completion-Hook** |
| Frontend | Vitest + Vue Test Utils (jsdom)  | Dropzone, Item-Rendering, Status-Übergänge, Fehlerdarstellung, Composable-Logik |

## Ausführen

```bash
npm test                  # Backend + Frontend
npm --prefix backend test
npm --prefix frontend test
```

## Backend-Tests (`backend/src/tests/upload.test.ts`)

- **`GET /health`** liefert `status: ok`.
- **Upload-Verzeichnis** wird beim App-Start angelegt (in einen Temp-Ordner umgelenkt,
  damit Tests isoliert bleiben).
- **tus-Endpoint erreichbar**: `OPTIONS /files` meldet `Tus-Version` und
  `Tus-Extension: creation,...`; ein POST ohne `Tus-Resumable` wird abgelehnt.
- **Vollständiger Upload-Flow (kein Mock):** echter `POST /files` (Resource anlegen)
  + `PATCH` (Bytes übertragen) über die reale `@tus/server`-Instanz. Danach wird geprüft:
  - der **Completion-Hook** hat gefeuert (`uploadProcessingService` enthält den Upload),
  - die Datei liegt im Storage und der Inhalt stimmt **byte-genau**,
  - die `<id>.metadata.json` wurde geschrieben.
- **`GET /api/uploads`** liefert ein `uploads`-Array.

> Der Completion-Hook ist über die In-Memory-Queue des `uploadProcessingService`
> beobachtbar (`getQueueSnapshot()` / `_resetForTests()`).

## Frontend-Tests (`frontend/src/tests/`)

- **`UploadDropzone.test.ts`**: Dropzone rendert; Datei-Auswahl emittiert `files`.
- **`UploadItem.test.ts`**: Name/Größe/Status-Badge werden angezeigt; im Status
  `uploading` erscheint der Pause-Button; **Fehlerstatus** zeigt die Fehlermeldung
  (`role="alert"`) + Resume-Button; Steuer-Events tragen die Item-ID.
- **`useTusUpload.test.ts`**: `tus-js-client` ist gemockt, getestet werden
  `addFiles` (Items als `waiting`), Status-Übergang nach `startUpload`/`pauseUpload`,
  das **Parallelitätslimit** (max. 2 gleichzeitig) und `removeUpload`.

## Manuelle End-to-End-Prüfung

Das vollständige Resume-Szenario (Backend stoppen/starten, Reload) ist im
[README](../README.md#manuelles-test-szenario-resume-nach-unterbrechung)
beschrieben.
