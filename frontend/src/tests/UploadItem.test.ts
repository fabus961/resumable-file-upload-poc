import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import UploadItem from '../components/UploadItem.vue'
import type { UploadItemState } from '../types/upload'

function makeItem(overrides: Partial<UploadItemState> = {}): UploadItemState {
  return {
    id: 'item-1',
    name: 'grosse-datei.pdf',
    size: 1024 * 1024,
    status: 'waiting',
    progress: 0,
    bytesUploaded: 0,
    bytesTotal: 1024 * 1024,
    uploadUrl: null,
    error: null,
    ...overrides,
  }
}

describe('UploadItem', () => {
  it('zeigt Name, Größe und Status-Badge an', () => {
    const wrapper = mount(UploadItem, { props: { item: makeItem() } })
    expect(wrapper.text()).toContain('grosse-datei.pdf')
    expect(wrapper.text()).toContain('1.0 MB')
    expect(wrapper.find('.upload-item__badge').text()).toBe('Wartet')
  })

  it('zeigt im Status "uploading" den Fortschritt und einen Pause-Button', () => {
    const wrapper = mount(UploadItem, {
      props: {
        item: makeItem({ status: 'uploading', progress: 42, bytesUploaded: 430080 }),
      },
    })
    expect(wrapper.find('.upload-item__badge').text()).toBe('Lädt hoch')
    expect(wrapper.text()).toContain('42%')
    const buttons = wrapper.findAll('button').map((b) => b.text())
    expect(buttons).toContain('Pause')
  })

  it('stellt einen Fehlerstatus inkl. Fehlermeldung dar', () => {
    const wrapper = mount(UploadItem, {
      props: {
        item: makeItem({ status: 'failed', error: 'Verbindung verloren' }),
      },
    })
    expect(wrapper.find('.upload-item__badge').text()).toBe('Fehlgeschlagen')
    const alert = wrapper.find('[role="alert"]')
    expect(alert.exists()).toBe(true)
    expect(alert.text()).toContain('Verbindung verloren')
    // Bei Fehler soll Resume möglich sein.
    expect(wrapper.findAll('button').map((b) => b.text())).toContain('Resume')
  })

  it('emittiert die Steuer-Events mit der Item-ID', async () => {
    const wrapper = mount(UploadItem, { props: { item: makeItem({ status: 'waiting' }) } })
    await wrapper.findAll('button')[0].trigger('click') // Start
    expect(wrapper.emitted('start')?.[0]).toEqual(['item-1'])
  })
})
