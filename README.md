# Resumable Upload POC (Vue 3 + Node.js, tus-Protokoll)

Proof of Concept für **große, im Hintergrund laufende, fortsetzbare Datei-Uploads**.
Frontend: **Vue 3 + Vite + TypeScript + `tus-js-client`**.
Backend: **Node.js + Express + `@tus/server` + `@tus/file-store`**.

Der Upload funktioniert wirklich (keine Mock-Lösung): Dateien werden gechunkt,
streamend auf die Platte geschrieben, sind pausier-/fortsetzbar und überleben
Netzwerkunterbrechungen sowie Browser-Reloads.

---

## Projektziel

Eine minimale, aber solide Grundlage für ein späteres produktives Upload- und
Verarbeitungssystem (z. B. PDF-/Posteingangs-Verarbeitung). Sehr große Dateien
(mehrere hundert MB bis GB) sollen zuverlässig hochgeladen werden, ohne den
Browser zu blockieren und ohne den Server-RAM zu sprengen.

## Tech Stack

| Bereich   | Technologie                                   |
| --------- | --------------------------------------------- |
| Frontend  | Vue 3, Vite, TypeScript, `tus-js-client`      |
| Backend   | Node.js, Express, `@tus/server`, `@tus/file-store`, `cors`, `dotenv` |
| Tests     | Vitest, Supertest (Backend), Vue Test Utils (Frontend) |

## Warum tus?

[tus](https://tus.io) ist ein **offenes, standardisiertes Protokoll für resumable Uploads** über HTTP.

- **Standardisierter Resume-Mechanismus**: Der Client fragt per `HEAD` den
  aktuellen `Upload-Offset` ab und schickt per `PATCH` ab genau dieser Stelle
  weiter. Kein selbstgebautes Chunk-Bookkeeping nötig.
- **Fertige, gepflegte Server-/Client-Implementierungen** (`@tus/server`, `tus-js-client`).
- **Gut für spätere Skalierung**: tauschbare Datastores (Filesystem, S3, GCS, Azure),
  funktioniert hinter Reverse Proxies, gut dokumentiert.

## Warum nicht nur normaler Multipart-Upload?

Ein klassischer `multipart/form-data`-POST überträgt die Datei in **einem einzigen
Request**. Bricht die Verbindung bei 90 % einer 3-GB-Datei ab, beginnt alles von
vorn. Es gibt keinen standardisierten Weg, mittendrin fortzusetzen, kein sauberes
Pausieren und schlechte Kontrolle über Timeouts bei sehr großen Dateien.

## Warum nicht alles in den RAM laden?

Würde man den Upload-Body komplett puffern (z. B. mit einem naiven Body-Parser),
belegt eine 2-GB-Datei 2 GB RAM pro gleichzeitigem Upload – der Server fällt bei
wenigen parallelen Uploads um. Deshalb:

- **Kein globaler Body-Parser** auf dem tus-Pfad.
- `@tus/file-store` schreibt die ankommenden Chunks **streamend** direkt auf die Platte.

---

## Installation

Voraussetzung: Node.js ≥ 20.

```bash
cd resumable-upload-poc

# Variante A: alles auf einmal (Root + Backend + Frontend)
npm run install:all

# Variante B: einzeln
npm install
npm --prefix backend install
npm --prefix frontend install
```

Optional Konfiguration anlegen (Defaults funktionieren auch ohne):

```bash
cp .env.example .env
cp backend/.env.example backend/.env
```

## Start

### Beides zusammen (empfohlen)

```bash
npm run dev
```

### Einzeln

```bash
npm run dev:backend    # http://localhost:3000
npm run dev:frontend   # http://localhost:5173
```

| Dienst   | URL                              |
| -------- | -------------------------------- |
| Frontend | http://localhost:5173            |
| Backend  | http://localhost:3000            |
| Health   | http://localhost:3000/health     |
| Tus      | http://localhost:3000/files      |

> **Endpoint-Entscheidung:** Der tus-Endpoint liegt unter **`/files`**
> (Alternative `/api/uploads` war laut Aufgabe möglich). `/files` ist kurz und
> der De-facto-Standardpfad vieler tus-Beispiele.

### Mit Docker (optional)

```bash
docker compose up
```

## Testen

```bash
npm test                  # Backend- und Frontend-Tests
npm --prefix backend test
npm --prefix frontend test
```

Details: siehe [`docs/testing.md`](docs/testing.md).

---

## Manuelles Test-Szenario: Resume nach Unterbrechung

1. **Große Datei auswählen** (z. B. 500 MB+) per Drag-and-drop oder Auswahl-Button.
2. **Upload starten** ("Start" am Item oder "Alle starten").
3. **Während des Uploads unterbrechen**, z. B.:
   - Backend stoppen (`Ctrl+C` im Backend-Terminal), **oder**
   - Netzwerk/WLAN trennen, **oder**
   - "Pause" am Item klicken.
4. **Backend wieder starten** (`npm run dev:backend`) bzw. Netzwerk wieder verbinden.
5. **Upload fortsetzen** ("Resume"). Die Übertragung läuft ab dem letzten
   bestätigten Offset weiter – nicht von vorn.

### Resume nach Browser-Reload

1. Upload starten, kurz laufen lassen.
2. Browser-Tab **neu laden**.
3. **Dieselbe Datei erneut auswählen.** Das Frontend erkennt über
   `findPreviousUploads()` den vorherigen Upload und bietet "Resume" an
   (Item startet im Status *Pausiert* mit bereits gesetzter Upload-URL).

> tus-js-client speichert den Upload-Fingerprint + URL im `localStorage`
> (`storeFingerprintForResuming: true`), daher überlebt der Zustand den Reload.

---

## Bekannte Grenzen des POC

- **Keine Persistenz-Schicht / DB**: Upload-Verwaltung läuft über tus + lokale
  JSON-Metadaten. Es gibt keine User-/Tenant-Zuordnung.
- **Resume-Erkennung ist client-lokal**: Sie hängt am `localStorage` desselben
  Browsers. Echte, geräteübergreifende Upload-Verwaltung (User-ID, Upload-ID,
  Server-Metadaten) ist bewusst noch nicht umgesetzt.
- **`processing`/`processed` sind im UI vorbereitet, aber ohne echte Quelle** –
  es fehlt ein Backend-Status-Endpoint/Polling. Nach Upload-Erfolg bleibt der
  Status auf `completed`.
- **Verarbeitung ist ein Stub** (`uploadProcessingService`): loggt + In-Memory-Queue,
  keine echte PDF-Verarbeitung.
- **Keine Auth, kein Virenscan, keine Dateityp-Whitelist, kein Größenlimit** (per Default).
- **Lokaler Speicher** statt Objekt-Storage.

## Nächste Ausbaustufen

Siehe [`docs/production-notes.md`](docs/production-notes.md). Kurz:

- Objekt-Storage (S3 / MinIO / Azure Blob) statt lokalem Filesystem.
- Verarbeitung in eine echte Queue (BullMQ + Redis) auslagern + Worker.
- Auth + User-/Tenant-ID an Upload-Metadaten.
- Status-Endpoint für `processing`/`processed` (Polling oder WebSocket).
- Virenscan, Dateityp-/Größenprüfung, Cleanup verwaister Uploads, Monitoring.

---

## Architektur (Kurzüberblick)

```
Browser (Vue 3)                         Node.js (Express)
┌───────────────────────────┐          ┌──────────────────────────────┐
│ UploadDropzone.vue         │          │ /health        -> healthRouter│
│ UploadItem.vue             │          │ /files         -> @tus/server │
│ useTusUpload.ts            │  tus     │ /api/uploads   -> Listing     │
│   └─ tus-js-client ────────┼─ HTTP ──▶│   └─ FileStore (streamend)    │
│      chunked, resumable    │  PATCH   │       storage/uploads/        │
└───────────────────────────┘          │   onUploadFinish ──▶          │
                                        │     uploadProcessingService   │
                                        │     (Stub: enqueue/log)       │
                                        └──────────────────────────────┘
```

Mehr Details: [`docs/architecture.md`](docs/architecture.md),
[`docs/upload-flow.md`](docs/upload-flow.md),
[`docs/tus-vs-resumablejs.md`](docs/tus-vs-resumablejs.md).

## Wo später erweitern?

- **PDF-/Posteingangs-Verarbeitung**: in `backend/src/services/uploadProcessingService.ts`
  (`enqueueUpload` → echten Job in Queue legen; Worker implementiert die Verarbeitung).
- **Queue (BullMQ/Redis)**: ebenda, siehe Kommentare + `docs/production-notes.md`.
- **Auth**: Express-Middleware vor dem tus-Handler + `onUploadCreate`-Hook zur
  Validierung/Anreicherung der Metadaten (User-/Tenant-ID).
- **Cloud Storage**: `@tus/file-store` gegen `@tus/s3-store` o. Ä. tauschen
  (in `backend/src/tusServer.ts`).
