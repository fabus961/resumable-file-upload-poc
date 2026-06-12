import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest'
import request from 'supertest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { Express } from 'express'

/**
 * Backend-Tests für den tus-basierten Upload-Flow.
 *
 * Abgedeckt:
 *  - GET /health
 *  - tus-Endpoint erreichbar (OPTIONS-Discovery)
 *  - Upload-Verzeichnis wird angelegt
 *  - Vollständiger Upload (POST -> PATCH) löst Completion-Hook aus
 *    (uploadProcessingService.enqueueUpload) und schreibt Metadaten
 *
 * Wir setzen UPLOAD_DIR auf ein temporäres Verzeichnis BEVOR das Server-Modul
 * geladen wird, damit echte Uploads im Test isoliert bleiben.
 */

let app: Express
let uploadProcessingService: typeof import('../services/uploadProcessingService').uploadProcessingService
let uploadDir: string

beforeAll(async () => {
  uploadDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tus-poc-test-'))
  process.env.UPLOAD_DIR = uploadDir
  process.env.CORS_ORIGIN = 'http://localhost:5173'

  const serverMod = await import('../server')
  const svcMod = await import('../services/uploadProcessingService')

  app = serverMod.createApp()
  uploadProcessingService = svcMod.uploadProcessingService
})

afterAll(() => {
  fs.rmSync(uploadDir, { recursive: true, force: true })
})

beforeEach(() => {
  uploadProcessingService._resetForTests()
})

describe('Health-Endpoint', () => {
  it('GET /health liefert status ok', async () => {
    const res = await request(app).get('/health')
    expect(res.status).toBe(200)
    expect(res.body.status).toBe('ok')
    expect(typeof res.body.timestamp).toBe('string')
  })
})

describe('Upload-Verzeichnis', () => {
  it('wird beim App-Start angelegt', () => {
    expect(fs.existsSync(uploadDir)).toBe(true)
    expect(fs.statSync(uploadDir).isDirectory()).toBe(true)
  })
})

describe('tus-Endpoint', () => {
  it('ist über OPTIONS erreichbar und meldet tus-Capabilities', async () => {
    const res = await request(app).options('/files').set('Tus-Resumable', '1.0.0')
    // tus antwortet auf OPTIONS mit 204 und Discovery-Headern.
    expect([200, 204]).toContain(res.status)
    expect(res.headers['tus-version'] ?? res.headers['tus-resumable']).toBeDefined()
    expect(res.headers['tus-extension']).toContain('creation')
  })

  it('lehnt POST ohne Tus-Resumable-Header ab (Protokoll-Konformität)', async () => {
    const res = await request(app).post('/files').set('Upload-Length', '10')
    expect(res.status).toBeGreaterThanOrEqual(400)
  })
})

describe('Vollständiger Upload-Flow inkl. Completion-Hook', () => {
  it('POST + PATCH lädt eine Datei hoch, triggert den Hook und schreibt Metadaten', async () => {
    const content = Buffer.from('hello resumable tus world – POC')
    const filename = 'beispiel.txt'
    const filetype = 'text/plain'
    const uploadMetadata = [
      `filename ${Buffer.from(filename).toString('base64')}`,
      `filetype ${Buffer.from(filetype).toString('base64')}`,
    ].join(',')

    // 1) Upload-Resource anlegen
    const create = await request(app)
      .post('/files')
      .set('Tus-Resumable', '1.0.0')
      .set('Upload-Length', String(content.length))
      .set('Upload-Metadata', uploadMetadata)

    expect(create.status).toBe(201)
    const location = create.headers['location']
    expect(location).toBeDefined()

    // 2) Bytes übertragen (in einem Chunk, da Testdatei klein)
    const patch = await request(app)
      .patch(location)
      .set('Tus-Resumable', '1.0.0')
      .set('Upload-Offset', '0')
      .set('Content-Type', 'application/offset+octet-stream')
      .send(content)

    expect(patch.status).toBe(204)
    expect(patch.headers['upload-offset']).toBe(String(content.length))

    // 3) Completion-Hook muss gefeuert haben
    const snapshot = uploadProcessingService.getQueueSnapshot()
    expect(snapshot).toHaveLength(1)
    expect(snapshot[0].originalName).toBe(filename)
    expect(snapshot[0].mimeType).toBe(filetype)
    expect(snapshot[0].size).toBe(content.length)

    // 4) Datei + Metadaten liegen im Storage
    const id = location.split('/').pop() as string
    expect(fs.existsSync(path.join(uploadDir, id))).toBe(true)
    expect(fs.readFileSync(path.join(uploadDir, id))).toEqual(content)

    const metaPath = path.join(uploadDir, `${id}.metadata.json`)
    expect(fs.existsSync(metaPath)).toBe(true)
    const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'))
    expect(meta.originalName).toBe(filename)
    expect(meta.size).toBe(content.length)
  })
})

describe('Upload-Listing', () => {
  it('GET /api/uploads liefert ein uploads-Array', async () => {
    const res = await request(app).get('/api/uploads')
    expect(res.status).toBe(200)
    expect(Array.isArray(res.body.uploads)).toBe(true)
  })
})
