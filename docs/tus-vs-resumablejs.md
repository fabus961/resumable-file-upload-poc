# tus vs. resumable.js

Beide Ansätze lösen dasselbe Grundproblem: große Dateien zuverlässig, gechunkt
und fortsetzbar hochladen. Sie unterscheiden sich in Standardisierung und
Server-seitigem Aufwand.

## Vergleich

| Kriterium                  | tus (`@tus/server` + `tus-js-client`)            | resumable.js                                  |
| -------------------------- | ------------------------------------------------- | --------------------------------------------- |
| Art                        | Offenes, versioniertes **Protokoll** über HTTP    | Reine **JavaScript-Client-Library** (Chunking) |
| Resume-Mechanismus         | Standardisiert (`HEAD` → `Upload-Offset`, `PATCH`)| Client fragt per Test-Requests, welche Chunks fehlen |
| Server-Implementierung     | Fertig vorhanden (`@tus/server`, Datastores)      | Muss man weitgehend selbst bauen (Chunks annehmen, zusammensetzen) |
| Datastores / Cloud         | Austauschbar: Filesystem, **S3**, GCS, Azure      | Selbst zu implementieren                       |
| Standardisierung           | Hoch (offizielle Spec, viele Implementierungen)   | De-facto-Bibliothek, kein Protokollstandard    |
| Chunk-Kontrolle            | Vom Protokoll geregelt                            | Sehr explizit, feingranular im Client          |
| Reife / Ökosystem          | Aktiv gepflegt, breites Tooling                   | Etabliert, aber älter / weniger aktiv          |

## Vorteile tus

- **Offenes Protokoll** mit klarer Spezifikation.
- **Standardisierter Resume-Mechanismus** – kein selbstgebautes Chunk-Bookkeeping.
- **Fertige Server-Implementierungen** und austauschbare Datastores
  (lokal → S3/GCS/Azure ohne Client-Änderung).
- **Gut für spätere Skalierung** (Reverse Proxy, mehrere Instanzen, Cloud-Storage).

## Vorteile resumable.js

- **Einfache, fokussierte Chunking-Library** im Browser.
- **Explizite Chunk-Kontrolle** (Chunk-Größe, Reihenfolge, gezielte Re-Uploads).
- **Server setzt selbst zusammen** – maximale Freiheit, wenn man ohnehin eine
  sehr spezielle Server-Logik braucht.

## Empfehlung

- **Für diesen POC: tus.** Der standardisierte Resume-Mechanismus und die fertige,
  gut gepflegte Server-Implementierung (`@tus/server` + `@tus/file-store`) liefern
  mit minimalem Code ein robustes Ergebnis – und der spätere Wechsel auf Cloud-
  Storage (S3/MinIO/Azure) ist ohne Client-Änderung möglich.
- **resumable.js** ist als Alternative dokumentiert. Es lohnt sich vor allem, wenn
  man sehr spezielle, eigene Server-seitige Chunk-Logik braucht und kein
  Protokoll-Standard gewünscht ist.

## Wie man einen resumable.js-Modus ergänzen würde

Falls man den optionalen zweiten Upload-Modus implementieren möchte:

**Frontend**

1. `resumablejs` installieren (`npm i resumablejs`).
2. Ein zweites Composable `useResumableUpload.ts` analog zu `useTusUpload.ts`
   anlegen, das ein `Resumable`-Objekt konfiguriert:
   ```ts
   import Resumable from 'resumablejs'
   const r = new Resumable({
     target: `${API_BASE_URL}/resumable`,
     chunkSize: 8 * 1024 * 1024,
     simultaneousUploads: 2,
     testChunks: true,           // fragt vor dem Upload, welche Chunks schon da sind
     maxChunkRetries: 5,
   })
   r.on('fileProgress', (file) => { /* progress -> item */ })
   r.on('fileSuccess', (file) => { /* status completed + Backend-Merge anstoßen */ })
   r.on('fileError', (file, msg) => { /* status failed */ })
   ```
3. Im UI einen Umschalter "Upload-Modus: tus | resumable.js" ergänzen, der
   dasselbe `UploadItem`-Rendering wiederverwendet.

**Backend**

1. Einen Endpoint `/resumable` ergänzen, der die resumable.js-Konvention umsetzt:
   - `GET /resumable?resumableChunkNumber=...&resumableIdentifier=...` →
     `200`, wenn der Chunk schon existiert, sonst `204` (Basis für `testChunks`).
   - `POST /resumable` → den hochgeladenen Chunk unter
     `tmp/<identifier>/<chunkNumber>` ablegen.
2. Sobald alle Chunks da sind (`resumableChunkNumber == resumableTotalChunks`),
   die Chunks **in Reihenfolge zu einer Datei zusammenfügen** und denselben
   `uploadProcessingService.enqueueUpload(...)` aufrufen wie im tus-Pfad.
3. Streamend lesen/schreiben (kein Vollpuffern im RAM), Chunk-Verzeichnis nach
   dem Merge aufräumen.

Der Mehraufwand liegt vor allem im **selbst gebauten Server-Teil** (Chunk-Annahme,
Existenz-Check, Merge, Cleanup) – genau das, was `@tus/server` beim tus-Pfad bereits
mitbringt. Deshalb ist tus für diesen POC die bevorzugte Variante.
