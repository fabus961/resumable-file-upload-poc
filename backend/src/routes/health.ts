import { Router } from 'express'

/**
 * Health-/Liveness-Endpoint: GET /health
 * Liefert einen simplen JSON-Status, nützlich für Monitoring & Smoke-Tests.
 */
export const healthRouter = Router()

healthRouter.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'resumable-upload-poc-backend',
    timestamp: new Date().toISOString(),
  })
})
