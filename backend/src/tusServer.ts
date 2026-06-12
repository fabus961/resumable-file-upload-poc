import fs from 'node:fs'
import path from 'node:path'
import { Server, MemoryLocker } from '@tus/server'
import { FileStore } from '@tus/file-store'
import { config } from './config'
import { uploadProcessingService, type UploadInfo } from './services/uploadProcessingService'

/**
 * Stellt sicher, dass das Upload-Verzeichnis existiert, bevor der FileStore es nutzt.
 */
export function ensureUploadDir(dir: string = config.uploadDir): void {
  fs.mkdirSync(dir, { recursive: true })
}

/**
 * Schreibt eine kleine, gut lesbare JSON-Metadaten-Datei pro Upload.
 * Ergänzend zur internen tus-Metadatendatei (<id>.json) des FileStore.
 */
function writeUploadMetadata(info: UploadInfo): void {
  const metaPath = path.join(config.uploadDir, `${info.id}.metadata.json`)
  fs.writeFileSync(metaPath, JSON.stringify(info, null, 2), 'utf8')
}

/**
 * Erzeugt und konfiguriert die tus-Server-Instanz.
 *
 * - datastore: @tus/file-store -> Dateien werden streamend/chunked auf Platte
 *   geschrieben, nichts wird komplett in den RAM geladen.
 * - onUploadFinish: Completion-Hook. Hier hängen wir die Weiterverarbeitung ein
 *   (uploadProcessingService.enqueueUpload) und legen Metadaten ab.
 */
export function createTusServer(): Server {
  ensureUploadDir()

  const datastore = new FileStore({ directory: config.uploadDir })

  const server = new Server({
    path: config.tusPath,
    datastore,
    // In-Memory-Locker (Default) verhindert parallele Schreibzugriffe auf denselben Upload.
    // Produktiv bei mehreren Instanzen: verteilter Locker (z. B. via Redis).
    locker: new MemoryLocker(),
    // Erzeugt URLs relativ -> funktioniert auch hinter Reverse Proxies.
    relativeLocation: true,
    // CORS wird vom tus-Server selbst gesetzt (kein zweites cors-Middleware auf /files,
    // sonst doppelte Access-Control-Allow-Origin-Header).
    allowedOrigins: config.corsOrigins,
    allowedCredentials: false,
    // Optionales Größenlimit (undefined = unbegrenzt im POC).
    maxSize: config.maxUploadSize,

    /**
     * Wird aufgerufen, sobald ein Upload vollständig übertragen wurde.
     * Wichtig: Hook muss das (ggf. angepasste) res-Objekt zurückgeben.
     */
    async onUploadFinish(_req, res, upload) {
      const metadata = upload.metadata ?? {}
      const info: UploadInfo = {
        id: upload.id,
        originalName: metadata.filename ?? metadata.name ?? null,
        mimeType: metadata.filetype ?? metadata.type ?? null,
        size: upload.size ?? 0,
        storagePath: path.join(config.uploadDir, upload.id),
        uploadedAt: new Date().toISOString(),
      }

      try {
        writeUploadMetadata(info)
      } catch (err) {
        console.error('[tusServer] Konnte Metadaten nicht schreiben:', err)
      }

      // Einhängepunkt für die spätere Verarbeitung (PDF, Posteingang, ...).
      uploadProcessingService.enqueueUpload(info)

      return { res }
    },
  })

  return server
}
