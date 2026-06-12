import 'dotenv/config'
import path from 'node:path'

/**
 * Zentral aufbereitete Konfiguration aus Umgebungsvariablen.
 * Defaults sind so gewählt, dass der POC ohne .env-Datei sofort lokal läuft.
 */
function parseOrigins(value: string | undefined): string[] {
  if (!value || value.trim() === '') return ['http://localhost:5173']
  return value
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean)
}

const uploadDirRelative = process.env.UPLOAD_DIR ?? 'storage/uploads'

export const config = {
  port: Number(process.env.PORT ?? 3000),

  /** Pfad des tus-Endpoints. Wir haben uns für "/files" entschieden (siehe README). */
  tusPath: '/files',

  corsOrigins: parseOrigins(process.env.CORS_ORIGIN),

  /** Absoluter Pfad zum Upload-Verzeichnis (backend/storage/uploads per Default). */
  uploadDir: path.resolve(__dirname, '..', uploadDirRelative),

  /** Optionales Größenlimit in Bytes. undefined = im POC unbegrenzt. */
  maxUploadSize: process.env.MAX_UPLOAD_SIZE
    ? Number(process.env.MAX_UPLOAD_SIZE)
    : undefined,
} as const
