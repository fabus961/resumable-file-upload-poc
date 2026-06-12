# Upload-Flow

## Sequenz (Happy Path)

1. **User wählt Datei** – per Drag-and-drop oder Auswahl-Button in
   `UploadDropzone.vue`. Das Composable `useTusUpload` legt ein `UploadItemState`
   im Status `waiting` an und erzeugt eine `tus.Upload`-Instanz.
2. **`tus-js-client` erzeugt den Upload** – beim Start sendet der Client einen
   `POST /files` mit `Upload-Length` und `Upload-Metadata` (Base64-kodiert:
   `filename`, `filetype`).
3. **Backend legt die Upload-Resource an** – `@tus/server` antwortet mit
   `201 Created` und einer `Location` (Upload-URL, relativ). `@tus/file-store`
   reserviert die Zieldatei in `storage/uploads/`.
4. **Chunks werden übertragen** – der Client schickt die Datei in Blöcken
   (`chunkSize = 8 MB`) per `PATCH /files/:id` mit fortlaufendem `Upload-Offset`.
   Der Server hängt jeden Chunk streamend an die Datei an und bestätigt den neuen
   Offset. `onProgress` aktualisiert die Fortschrittsanzeige im Frontend.
5. **Upload wird abgeschlossen** – sobald `Upload-Offset == Upload-Length`, gilt
   der Upload als fertig. Der Client ruft `onSuccess` (Status → `completed`).
6. **Backend triggert die Verarbeitung** – der `onUploadFinish`-Hook schreibt
   `<id>.metadata.json` und ruft `uploadProcessingService.enqueueUpload(info)`
   (Stub: loggt + In-Memory-Queue; produktiv: Job in BullMQ/Redis).

```
Client (tus-js-client)                         Server (@tus/server + file-store)
       │                                                │
       │  POST /files  (Upload-Length, Upload-Metadata) │
       │ ──────────────────────────────────────────────▶│  create resource
       │  201 Created, Location: /files/<id>            │
       │ ◀──────────────────────────────────────────────│
       │                                                │
       │  PATCH /files/<id>  (Upload-Offset: 0, chunk)  │
       │ ──────────────────────────────────────────────▶│  append (stream → disk)
       │  204, Upload-Offset: 8388608                   │
       │ ◀──────────────────────────────────────────────│
       │  ... weitere PATCH-Chunks ...                  │
       │                                                │
       │  PATCH (letzter Chunk) ───────────────────────▶│  offset == length
       │  204, Upload-Offset: <length>                  │  onUploadFinish:
       │ ◀──────────────────────────────────────────────│   - write metadata.json
       │                                                │   - enqueueUpload(info)
```

## Resume / Unterbrechung

### Pause & Resume (gleiche Session)

- **Pause**: `upload.abort()` stoppt die Übertragung, ohne die Server-Resource zu
  löschen. Status → `paused`.
- **Resume**: `upload.start()` setzt fort. tus-js-client kennt die Upload-URL und
  fragt per `HEAD` den aktuellen `Upload-Offset` ab, bevor es weiter-`PATCH`t.

### Netzwerkunterbrechung

- `retryDelays: [0, 1000, 3000, 5000, 10000, 20000]` lässt den Client fehlende
  Chunks automatisch erneut versuchen (mit wachsenden Wartezeiten).
- Kommt das Backend zurück, ermittelt der Client per `HEAD` den letzten
  bestätigten Offset und überträgt ab dort weiter.

### Browser-Reload

- `tus-js-client` speichert Fingerprint + Upload-URL im `localStorage`
  (`storeFingerprintForResuming: true`).
- Wählt der User nach dem Reload **dieselbe Datei** erneut, findet
  `findPreviousUploads()` den Eintrag; `resumeFromPreviousUpload()` stellt den
  Zustand wieder her. Das Item erscheint als `paused` mit gesetzter Upload-URL
  und kann per "Resume" fortgesetzt werden.

> **Hinweis (POC-Grenze):** Die Resume-Erkennung ist an `localStorage` desselben
> Browsers gebunden. Eine echte, persistente Upload-Verwaltung über User-ID,
> Upload-ID und Server-Metadaten sollte später ergänzt werden.

## Fehlerfall

- Schlägt ein Chunk endgültig fehl (Retries erschöpft), ruft tus `onError`:
  Status → `failed`, Fehlermeldung wird am Item angezeigt. Der User kann
  "Resume" drücken; der Client setzt nach `HEAD` ab dem letzten Offset fort.
