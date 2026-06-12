# Architektur

## Grobe Architektur

Zwei getrennte Anwendungen, die über das tus-Protokoll (HTTP) kommunizieren:

- **Frontend** (`frontend/`): Vue-3-SPA, gebündelt mit Vite. Steuert Auswahl,
  Fortschritt und Upload-Lifecycle. Die eigentliche Übertragung übernimmt
  `tus-js-client`.
- **Backend** (`backend/`): Express-Server, der `@tus/server` als Request-Handler
  unter `/files` einhängt. `@tus/file-store` schreibt Chunks streamend auf die
  lokale Platte. Nach Abschluss wird ein Verarbeitungs-Service angestoßen.

```
┌──────────────────────────┐         tus over HTTP          ┌───────────────────────────┐
│        Frontend          │   POST  /files (create)        │          Backend           │
│  Vue 3 + tus-js-client   │   HEAD  /files/:id (offset)    │  Express + @tus/server      │
│                          │   PATCH /files/:id (chunks)    │  + @tus/file-store          │
│                          │   DELETE/files/:id (cancel)    │                             │
└──────────────────────────┘ ─────────────────────────────▶│  storage/uploads/           │
                                                            │  onUploadFinish ──▶ Service │
                                                            └───────────────────────────┘
```

## Frontend-Komponenten

| Datei                                  | Verantwortung |
| -------------------------------------- | ------------- |
| `src/App.vue`                          | Seiten-Layout, hält das Upload-Composable, verteilt Events. |
| `src/components/UploadDropzone.vue`    | Drag-and-drop-Feld + "Dateien auswählen"-Button. Emittiert `files`. |
| `src/components/UploadItem.vue`        | Darstellung **eines** Uploads: Name, Größe, %, Bytes, URL, Fehler, Status-Badge, Buttons (Start/Pause/Resume/Entfernen). Rein präsentational, emittiert Steuer-Events. |
| `src/composables/useTusUpload.ts`      | Gesamte Upload-Logik: reaktive Liste, tus-Instanzen, Resume, Parallelität, Status-Übergänge. |
| `src/types/upload.ts`                  | `UploadStatus`, `UploadItemState`. |

**Designprinzip:** Komponenten sind „dumm“ (Props rein, Events raus), die Logik
liegt gebündelt im Composable. Die `tus.Upload`-Instanzen werden außerhalb der
Vue-Reaktivität in einer `Map` gehalten (Vue soll das komplexe Objekt nicht proxien).

## Backend-Komponenten

| Datei                                         | Verantwortung |
| --------------------------------------------- | ------------- |
| `src/server.ts`                               | Baut die Express-App (`createApp()`), verdrahtet CORS + Routen, startet den HTTP-Server. |
| `src/tusServer.ts`                            | Konfiguriert die `@tus/server`-Instanz (FileStore, Locker, CORS, `onUploadFinish`-Hook, Metadaten). |
| `src/routes/health.ts`                        | `GET /health`. |
| `src/routes/uploads.ts`                       | Hängt den tus-Handler an `/files` + Read-Only-Listing `GET /api/uploads`. |
| `src/services/uploadProcessingService.ts`     | **Stub** für Weiterverarbeitung (`enqueueUpload`). Einhängepunkt für Queue/PDF. |
| `src/config.ts`                               | Zentrale Konfiguration aus Umgebungsvariablen. |

## Upload-Flow

Siehe [`upload-flow.md`](upload-flow.md).

## Speicherstrategie

- Dateien + tus-interne Metadaten liegen unter **`backend/storage/uploads/`**.
- Pro fertigem Upload schreibt das Backend zusätzlich eine gut lesbare
  **`<id>.metadata.json`** (Originalname, MIME-Type, Größe, Upload-Zeitpunkt,
  Storage-Pfad).
- Geschrieben wird **streamend** (kein Vollpuffern im RAM). Bei Resume ergänzt
  `@tus/file-store` die bestehende Datei ab dem gespeicherten Offset.
- Produktiv: Filesystem gegen Objekt-Storage tauschen (siehe `production-notes.md`).

## Wichtige Entscheidungen

- **Kein globaler Body-Parser**: tus-PATCH transportiert rohe Bytes
  (`application/offset+octet-stream`); ein Parser würde sie zerstören oder
  in den RAM laden.
- **CORS für `/files` macht `@tus/server`** (Option `allowedOrigins`). Das
  `cors`-Middleware greift nur für JSON-Routen, sonst gäbe es doppelte
  `Access-Control-Allow-Origin`-Header.
- **Express statt Fastify**: Die tus-Integration ist mit Express durch direktes
  `app.all('/files', handler)` minimal und stabil (kein Mount-Präfix-Stripping,
  das `@tus/server` stören würde).
