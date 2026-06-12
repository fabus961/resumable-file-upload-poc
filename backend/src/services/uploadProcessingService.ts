/**
 * uploadProcessingService
 * ------------------------
 * Einhängepunkt für die serverseitige Weiterverarbeitung NACH erfolgreichem Upload.
 *
 * Im POC ist das bewusst ein STUB: wir loggen den Upload und halten eine kleine
 * In-Memory-"Queue", damit Tests das Enqueue beobachten können. Es findet KEINE
 * echte PDF-/Posteingangs-Verarbeitung statt.
 *
 * Produktiv würde man hier eine echte Queue anbinden (z. B. BullMQ + Redis):
 *
 *   import { Queue } from 'bullmq'
 *   const uploadQueue = new Queue('uploads', { connection: { host, port } })
 *   await uploadQueue.add('process-upload', uploadInfo)
 *
 * Ein separater Worker-Prozess würde die Jobs dann abarbeiten (PDF parsen,
 * Posteingang/Postausgang zuordnen, Virenscan, Thumbnailing, ...).
 */

export interface UploadInfo {
  /** tus-Upload-ID (entspricht dem Dateinamen im Storage). */
  id: string
  /** Ursprünglicher Dateiname aus den tus-Metadaten, falls vorhanden. */
  originalName: string | null
  /** MIME-Type aus den tus-Metadaten, falls vorhanden. */
  mimeType: string | null
  /** Größe in Bytes. */
  size: number
  /** Absoluter Pfad zur fertig hochgeladenen Datei im Storage. */
  storagePath: string
  /** ISO-Zeitpunkt der Fertigstellung. */
  uploadedAt: string
}

/**
 * Sehr einfache In-Memory-Queue. Reicht für den POC und macht das Verhalten
 * in Tests beobachtbar. Geht bei Serverneustart verloren – das ist Absicht.
 */
const queue: UploadInfo[] = []

export const uploadProcessingService = {
  /**
   * Reiht einen fertigen Upload zur Weiterverarbeitung ein.
   * Hier später: Job in BullMQ/Redis-Queue pushen statt nur loggen.
   */
  enqueueUpload(uploadInfo: UploadInfo): void {
    queue.push(uploadInfo)
    // eslint-disable-next-line no-console
    console.log('[uploadProcessingService] Upload completed, ready for processing:', {
      id: uploadInfo.id,
      originalName: uploadInfo.originalName,
      mimeType: uploadInfo.mimeType,
      size: uploadInfo.size,
    })

    // STUB: simulierte asynchrone Verarbeitung. Produktiv erledigt das ein Worker.
    void this.processNext()
  },

  /** STUB-Worker: würde produktiv im separaten Prozess laufen. */
  async processNext(): Promise<void> {
    // Hier käme die echte Verarbeitung (PDF parsen, klassifizieren, ...).
    // Im POC absichtlich leer gelassen.
  },

  /** Test-/Debug-Helfer: aktueller Queue-Inhalt. */
  getQueueSnapshot(): readonly UploadInfo[] {
    return [...queue]
  },

  /** Test-Helfer: Queue zurücksetzen. */
  _resetForTests(): void {
    queue.length = 0
  },
}
