import express, { type Express } from 'express'
import cors from 'cors'
import { config } from './config'
import { createTusServer, ensureUploadDir } from './tusServer'
import { healthRouter } from './routes/health'
import { registerUploadRoutes } from './routes/uploads'

/**
 * Baut die Express-App zusammen (ohne sie zu starten), damit Tests sie nutzen können.
 *
 * Wichtige Designentscheidungen:
 * - Kein globaler Body-Parser: tus-PATCH-Requests transportieren rohe Bytes und
 *   würden von express.json()/urlencoded() zerstört bzw. in den RAM geladen.
 * - CORS für /files macht der tus-Server selbst (allowedOrigins). Das cors-Middleware
 *   greift daher nur für die JSON-Routen (/health, /api/uploads), um doppelte
 *   Access-Control-Allow-Origin-Header zu vermeiden.
 */
export function createApp(): Express {
  ensureUploadDir()

  const app = express()
  const tusServer = createTusServer()

  // cors nur für Nicht-tus-Routen anwenden.
  const corsMiddleware = cors({
    origin: config.corsOrigins,
    credentials: false,
  })
  app.use((req, res, next) => {
    if (req.path === config.tusPath || req.path.startsWith(`${config.tusPath}/`)) {
      return next()
    }
    return corsMiddleware(req, res, next)
  })

  // tus-Endpoint (/files) + optionaler Read-Only-Listing-Endpoint (/api/uploads).
  registerUploadRoutes(app, tusServer)

  // GET /health
  app.use(healthRouter)

  return app
}

/** Startet den HTTP-Server. Wird nur ausgeführt, wenn die Datei direkt gestartet wird. */
export function startServer(): void {
  const app = createApp()
  app.listen(config.port, () => {
    // eslint-disable-next-line no-console
    console.log(`Backend läuft auf http://localhost:${config.port}`)
    console.log(`  Health:  http://localhost:${config.port}/health`)
    console.log(`  Tus:     http://localhost:${config.port}${config.tusPath}`)
    console.log(`  Uploads: ${config.uploadDir}`)
    console.log(`  CORS:    ${config.corsOrigins.join(', ')}`)
  })
}

// Nur starten, wenn die Datei direkt ausgeführt wird (nicht beim Import in Tests).
if (require.main === module) {
  startServer()
}
