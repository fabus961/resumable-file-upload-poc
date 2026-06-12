import fs from 'node:fs'
import path from 'node:path'
import type { Express, Request, Response } from 'express'
import type { Server } from '@tus/server'
import { config } from '../config'

/**
 * Hängt den tus-Endpoint und einen kleinen Read-Only-Listing-Endpoint an die App.
 *
 * Wir registrieren den tus-Handler bewusst direkt über app.all('/files'...) statt
 * über express.Router/app.use('/files', ...). Grund: @tus/server braucht die
 * vollständige Request-URL inkl. "/files"-Präfix, damit das Protokoll korrekt
 * funktioniert. Express' Router würde das Mount-Präfix abschneiden.
 *
 * Außerdem: KEIN Body-Parser auf diesem Pfad. tus PATCH-Requests transportieren
 * rohe Bytes (application/offset+octet-stream) und dürfen nicht gepuffert oder
 * in den RAM geladen werden.
 */
export function registerUploadRoutes(app: Express, tusServer: Server): void {
  const tusHandler = (req: Request, res: Response) => {
    // @tus/server kümmert sich um POST/HEAD/PATCH/DELETE/OPTIONS gemäß tus-Protokoll.
    return tusServer.handle(req, res)
  }

  app.all(config.tusPath, tusHandler)
  app.all(`${config.tusPath}/*`, tusHandler)

  /**
   * GET /api/uploads
   * Optionaler Komfort-Endpoint: listet die abgelegten Upload-Metadaten.
   * Nur lesend, dient Demo/Debugging. Produktiv käme das aus einer DB.
   */
  app.get('/api/uploads', (_req, res) => {
    try {
      if (!fs.existsSync(config.uploadDir)) {
        res.json({ uploads: [] })
        return
      }
      const files = fs
        .readdirSync(config.uploadDir)
        .filter((name) => name.endsWith('.metadata.json'))

      const uploads = files.map((name) => {
        const raw = fs.readFileSync(path.join(config.uploadDir, name), 'utf8')
        return JSON.parse(raw)
      })

      res.json({ uploads })
    } catch (err) {
      console.error('[uploads] Konnte Metadaten nicht lesen:', err)
      res.status(500).json({ error: 'Failed to read upload metadata' })
    }
  })
}
