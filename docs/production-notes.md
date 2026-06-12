# Production Notes

Dieser POC ist bewusst minimal. Für einen produktiven Einsatz sind die folgenden
Punkte zu ergänzen. Sie sind nach Themen gruppiert; in Klammern steht jeweils der
konkrete Einhängepunkt im Code.

## Speicher / Storage

- **Nicht lokal speichern.** Statt `@tus/file-store` einen Cloud-/Objekt-Storage-
  Datastore verwenden: **S3 / MinIO** (`@tus/s3-store`), **GCS** (`@tus/gcs-store`)
  oder Azure Blob Storage. Tauschpunkt: `backend/src/tusServer.ts` (nur der
  `datastore` ändert sich, der Client-Code bleibt gleich).
- **Temporäre/verwaiste Uploads bereinigen** (abgebrochene Uploads, alte
  `.metadata.json`). tus unterstützt `expiration` – per Cron/Worker aufräumen.

## Verarbeitung / Queue

- **Verarbeitung in eine Queue auslagern**: `uploadProcessingService.enqueueUpload`
  legt aktuell nur einen In-Memory-Eintrag an. Produktiv:
  ```ts
  import { Queue } from 'bullmq'
  const uploadQueue = new Queue('uploads', { connection: { host, port } })
  await uploadQueue.add('process-upload', uploadInfo)
  ```
  Ein **separater Worker-Prozess** verarbeitet die Jobs (PDF parsen,
  Posteingang/Postausgang zuordnen, Thumbnails, OCR, ...).
- **Status zurück ans Frontend**: Status-Endpoint (`GET /api/uploads/:id/status`)
  + Polling oder WebSocket. Erst damit werden die UI-Stati `processing`/`processed`
  mit echten Daten gefüllt (im POC bleiben sie nach Upload auf `completed`).

## Sicherheit

- **Authentifizierung/Autorisierung** vor dem tus-Handler (Express-Middleware) und
  Validierung im `onUploadCreate`-Hook (`backend/src/tusServer.ts`).
- **User-ID / Tenant-ID / Organisation-ID** an die Upload-Metadaten hängen
  (über `onUploadCreate` oder Client-Metadaten) und persistent speichern.
- **Virenscan** der fertigen Datei (z. B. ClamAV) als Schritt im Verarbeitungs-Worker.
- **Dateityp-Prüfung** (MIME + Magic Bytes, Whitelist) statt sich auf den vom Client
  gemeldeten `filetype` zu verlassen.
- **Max File Size** definieren: `MAX_UPLOAD_SIZE` setzen (`backend/.env`,
  wird zu `@tus/server`-Option `maxSize`).

## Betrieb / Infrastruktur

- **Monitoring/Logging**: strukturierte Logs (pino), Metriken (Upload-Dauer, Fehlerrate),
  Tracing. Der `console.log` im Service ist nur ein Platzhalter.
- **Reverse-Proxy-Limits beachten** (z. B. Nginx):
  - `client_max_body_size` hochsetzen bzw. an `chunkSize` anpassen,
  - **Timeouts** (`proxy_read_timeout`, `proxy_send_timeout`) erhöhen,
  - **Proxy-Buffering** für den Upload-Pfad deaktivieren (`proxy_request_buffering off;`),
    damit Chunks streamend durchlaufen und nicht zwischengepuffert werden.
- **Mehrere Backend-Instanzen**: gemeinsamen Storage (S3) + **verteilten Locker**
  statt `MemoryLocker` verwenden, damit parallele Schreibzugriffe sicher koordiniert sind.
- **Deployment-Dokumentation** ergänzen (Container-Images, Health-/Readiness-Probes,
  Env-Konfiguration, Persistenz der Uploads).

## Zusammenfassung der Tauschpunkte im Code

| Thema            | Datei / Stelle                                   |
| ---------------- | ------------------------------------------------ |
| Cloud-Storage    | `backend/src/tusServer.ts` (`datastore`)         |
| Queue / Worker   | `backend/src/services/uploadProcessingService.ts`|
| Auth / Metadaten | `backend/src/tusServer.ts` (`onUploadCreate`) + Middleware in `server.ts` |
| Größenlimit      | `backend/.env` → `MAX_UPLOAD_SIZE` → `config.maxUploadSize` |
| Status fürs UI   | neuer Status-Endpoint + Polling/WebSocket im Frontend |
