import { describe, it, expect, vi, beforeEach } from 'vitest'

/**
 * tus-js-client wird gemockt, damit die Composable-Logik (Liste, Status-Übergänge,
 * Parallelität) ohne echtes Netzwerk getestet werden kann.
 */
const startSpy = vi.fn()
const abortSpy = vi.fn(() => Promise.resolve())

vi.mock('tus-js-client', () => {
  class Upload {
    file: File
    options: Record<string, unknown>
    url: string | null = null
    constructor(file: File, options: Record<string, unknown>) {
      this.file = file
      this.options = options
    }
    findPreviousUploads() {
      return Promise.resolve([])
    }
    resumeFromPreviousUpload() {}
    start() {
      startSpy()
    }
    abort() {
      return abortSpy()
    }
  }
  return { Upload }
})

import { useTusUpload } from '../composables/useTusUpload'

function makeFile(name = 'datei.bin', size = 5_000_000): File {
  const file = new File([new Uint8Array(8)], name, { type: 'application/octet-stream' })
  // Größe in jsdom überschreiben, damit die Item-Größe realistisch ist.
  Object.defineProperty(file, 'size', { value: size })
  return file
}

beforeEach(() => {
  startSpy.mockClear()
  abortSpy.mockClear()
})

describe('useTusUpload', () => {
  it('addFiles fügt Dateien als "waiting" zur Liste hinzu', async () => {
    const u = useTusUpload()
    await u.addFiles([makeFile('a.bin'), makeFile('b.bin')])

    expect(u.uploads.value).toHaveLength(2)
    expect(u.uploads.value[0].name).toBe('a.bin')
    expect(u.uploads.value[0].status).toBe('waiting')
    expect(u.uploads.value[0].progress).toBe(0)
  })

  it('startUpload setzt den Status auf "uploading" und startet tus', async () => {
    const u = useTusUpload()
    await u.addFiles([makeFile()])
    const id = u.uploads.value[0].id

    u.startUpload(id)
    expect(u.uploads.value[0].status).toBe('uploading')
    expect(startSpy).toHaveBeenCalledTimes(1)
  })

  it('pauseUpload wechselt von "uploading" zu "paused" und ruft abort', async () => {
    const u = useTusUpload()
    await u.addFiles([makeFile()])
    const id = u.uploads.value[0].id

    u.startUpload(id)
    u.pauseUpload(id)
    expect(u.uploads.value[0].status).toBe('paused')
    expect(abortSpy).toHaveBeenCalled()
  })

  it('respektiert das Parallelitätslimit (max. 2 gleichzeitig)', async () => {
    const u = useTusUpload()
    await u.addFiles([makeFile('1'), makeFile('2'), makeFile('3')])

    u.startAll()
    const uploading = u.uploads.value.filter((i) => i.status === 'uploading')
    const waiting = u.uploads.value.filter((i) => i.status === 'waiting')
    expect(uploading).toHaveLength(2)
    expect(waiting).toHaveLength(1)
  })

  it('removeUpload entfernt das Item aus der Liste', async () => {
    const u = useTusUpload()
    await u.addFiles([makeFile()])
    const id = u.uploads.value[0].id

    await u.removeUpload(id)
    expect(u.uploads.value).toHaveLength(0)
  })
})
