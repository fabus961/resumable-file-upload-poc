/**
 * Statusmodell eines Uploads im Frontend.
 *
 * - waiting:    in der Liste, aber noch nicht gestartet
 * - uploading:  überträgt gerade Chunks
 * - paused:     vom User pausiert (tus.abort), fortsetzbar
 * - completed:  vollständig übertragen (Backend hat den Upload erhalten)
 * - failed:     Fehler beim Upload
 * - processing: serverseitige Weiterverarbeitung läuft (siehe Hinweis unten)
 * - processed:  serverseitige Weiterverarbeitung abgeschlossen
 *
 * Hinweis: "processing"/"processed" kommen produktiv von einem Backend-Status
 * (z. B. Polling auf einen Status-Endpoint oder WebSocket). Im POC gibt es dafür
 * noch keine echte Quelle – die Stati sind im Modell/UI vorbereitet. Nach
 * erfolgreichem Upload bleibt der Status auf "completed".
 */
export type UploadStatus =
  | 'waiting'
  | 'uploading'
  | 'paused'
  | 'completed'
  | 'failed'
  | 'processing'
  | 'processed'

/**
 * Ein vom User ausgewählter Upload inkl. reaktivem Fortschritt/Status.
 * Die eigentliche tus.Upload-Instanz wird im Composable separat gehalten,
 * damit dieser Typ serialisierbar/UI-nah bleibt.
 */
export interface UploadItemState {
  /** Stabile, client-seitige ID (für v-for keys und Steuerung). */
  id: string
  name: string
  size: number
  status: UploadStatus
  /** Fortschritt in Prozent (0–100). */
  progress: number
  bytesUploaded: number
  bytesTotal: number
  /** Aktuelle tus-Upload-URL, sobald die Resource serverseitig angelegt wurde. */
  uploadUrl: string | null
  /** Fehlermeldung, falls status === 'failed'. */
  error: string | null
}
