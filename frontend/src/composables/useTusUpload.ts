import { ref, type Ref } from 'vue'
import * as tus from 'tus-js-client'
import type { UploadItemState } from '../types/upload'

/**
 * useTusUpload
 * ------------
 * Kapselt die gesamte Upload-Logik mit tus-js-client und stellt eine reaktive
 * Upload-Liste + Steuerungsfunktionen bereit. Bewusst kompakt gehalten – kein
 * Over-Engineering, aber mit echten resumable-Features:
 *
 *  - findPreviousUploads() / resumeFromPreviousUpload(): Resume nach Reload
 *  - storeFingerprintForResuming: tus speichert den State in localStorage
 *  - retryDelays: automatische Wiederholversuche bei Netzwerkproblemen
 *  - pausieren (abort) / fortsetzen (start)
 *  - begrenzte Parallelität (maxConcurrent)
 *
 * Die tus.Upload-Instanzen werden NICHT reaktiv gehalten (separate Map), damit
 * Vue nicht versucht, das komplexe Objekt zu proxien.
 */

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:3000'
const TUS_ENDPOINT = `${API_BASE_URL}/files`

/** Chunk-Größe: 8 MB. Großzügig genug für Durchsatz, klein genug für sauberes Resume. */
const CHUNK_SIZE = 8 * 1024 * 1024

/** Maximale Anzahl gleichzeitig laufender Uploads. */
const MAX_CONCURRENT = 2

const RETRY_DELAYS = [0, 1000, 3000, 5000, 10000, 20000]

function createId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID()
  }
  return `up_${Date.now()}_${Math.floor(Math.random() * 1e6)}`
}

export interface UseTusUpload {
  uploads: Ref<UploadItemState[]>
  addFiles: (files: FileList | File[]) => Promise<void>
  startUpload: (id: string) => void
  startAll: () => void
  pauseUpload: (id: string) => void
  resumeUpload: (id: string) => void
  removeUpload: (id: string) => Promise<void>
}

export function useTusUpload(): UseTusUpload {
  const uploads = ref<UploadItemState[]>([])

  // tus-Instanzen außerhalb der Reaktivität.
  const instances = new Map<string, tus.Upload>()
  let activeCount = 0

  function findItem(id: string): UploadItemState | undefined {
    return uploads.value.find((u) => u.id === id)
  }

  /** Startet wartende Uploads, solange Kapazität frei ist. */
  function tryStartNext(): void {
    while (activeCount < MAX_CONCURRENT) {
      const next = uploads.value.find((u) => u.status === 'waiting')
      if (!next) break
      beginUpload(next.id)
    }
  }

  /** Konfiguriert eine tus.Upload-Instanz für ein Item und verdrahtet die Callbacks. */
  function createTusUpload(item: UploadItemState, file: File): tus.Upload {
    const upload = new tus.Upload(file, {
      endpoint: TUS_ENDPOINT,
      chunkSize: CHUNK_SIZE,
      retryDelays: RETRY_DELAYS,
      // Speichert den Upload-State (URL/Offset) im localStorage -> Resume nach Reload.
      storeFingerprintForResuming: true,
      // Räumt den localStorage-Eintrag nach Erfolg auf.
      removeFingerprintOnSuccess: true,
      metadata: {
        filename: file.name,
        filetype: file.type || 'application/octet-stream',
      },
      onError(error) {
        item.status = 'failed'
        item.error = error?.message ?? String(error)
        releaseSlot()
      },
      onProgress(bytesUploaded, bytesTotal) {
        item.bytesUploaded = bytesUploaded
        item.bytesTotal = bytesTotal
        item.progress = bytesTotal > 0 ? Math.round((bytesUploaded / bytesTotal) * 100) : 0
        if (item.status !== 'paused') item.status = 'uploading'
        if (upload.url) item.uploadUrl = upload.url
      },
      onSuccess() {
        item.status = 'completed'
        item.progress = 100
        item.bytesUploaded = item.bytesTotal || file.size
        if (upload.url) item.uploadUrl = upload.url
        releaseSlot()
      },
    })

    return upload
  }

  /** Gibt einen Parallelitäts-Slot frei und versucht, den nächsten Upload zu starten. */
  function releaseSlot(): void {
    activeCount = Math.max(0, activeCount - 1)
    tryStartNext()
  }

  /**
   * Fügt Dateien zur Liste hinzu. Erkennt via findPreviousUploads() einen evtl.
   * früher (vor Reload/Unterbrechung) begonnenen Upload und bereitet das Resume vor.
   */
  async function addFiles(files: FileList | File[]): Promise<void> {
    const list = Array.from(files)

    for (const file of list) {
      const item: UploadItemState = {
        id: createId(),
        name: file.name,
        size: file.size,
        status: 'waiting',
        progress: 0,
        bytesUploaded: 0,
        bytesTotal: file.size,
        uploadUrl: null,
        error: null,
      }
      uploads.value.push(item)

      const upload = createTusUpload(item, file)
      instances.set(item.id, upload)

      // Resume vorbereiten: gibt es zu dieser Datei einen gespeicherten Upload?
      try {
        const previous = await upload.findPreviousUploads()
        if (previous.length > 0) {
          upload.resumeFromPreviousUpload(previous[0])
          if (upload.url) item.uploadUrl = upload.url
          // Signalisiert dem User: hier kann fortgesetzt werden.
          item.status = 'paused'
        }
      } catch {
        // findPreviousUploads ist best-effort; Fehler hier sind nicht kritisch.
      }
    }
  }

  /** Interner Start (zählt Slot hoch). */
  function beginUpload(id: string): void {
    const item = findItem(id)
    const upload = instances.get(id)
    if (!item || !upload) return
    if (item.status === 'uploading' || item.status === 'completed') return

    item.error = null
    item.status = 'uploading'
    activeCount += 1
    upload.start()
  }

  /** Öffentlicher Start eines einzelnen Uploads (respektiert Parallelitätslimit). */
  function startUpload(id: string): void {
    const item = findItem(id)
    if (!item) return
    if (activeCount >= MAX_CONCURRENT) {
      item.status = 'waiting'
      return
    }
    beginUpload(id)
  }

  /** Startet alle wartenden Uploads bis zum Parallelitätslimit. */
  function startAll(): void {
    for (const item of uploads.value) {
      if (item.status === 'completed' || item.status === 'uploading') continue
      if (item.status === 'failed' || item.status === 'paused') item.status = 'waiting'
    }
    tryStartNext()
  }

  /** Pausiert einen laufenden Upload (tus.abort, ohne Server-Resource zu löschen). */
  function pauseUpload(id: string): void {
    const item = findItem(id)
    const upload = instances.get(id)
    if (!item || !upload) return
    if (item.status !== 'uploading') return

    item.status = 'paused'
    releaseSlot()
    // abort() stoppt die Übertragung, der Upload bleibt server-/clientseitig fortsetzbar.
    void upload.abort()
  }

  /** Setzt einen pausierten/fehlgeschlagenen Upload fort. */
  function resumeUpload(id: string): void {
    const item = findItem(id)
    if (!item) return
    if (activeCount >= MAX_CONCURRENT) {
      item.status = 'waiting'
      tryStartNext()
      return
    }
    beginUpload(id)
  }

  /** Entfernt einen Upload aus der Liste und terminiert die Server-Resource. */
  async function removeUpload(id: string): Promise<void> {
    const item = findItem(id)
    const upload = instances.get(id)
    if (item && item.status === 'uploading') releaseSlot()

    if (upload) {
      try {
        // abort(true) -> terminiert (DELETE) die Upload-Resource auf dem Server.
        await upload.abort(true)
      } catch {
        // Bereits abgeschlossene/nie gestartete Uploads ignorieren wir hier.
      }
      instances.delete(id)
    }

    uploads.value = uploads.value.filter((u) => u.id !== id)
    tryStartNext()
  }

  return {
    uploads,
    addFiles,
    startUpload,
    startAll,
    pauseUpload,
    resumeUpload,
    removeUpload,
  }
}
