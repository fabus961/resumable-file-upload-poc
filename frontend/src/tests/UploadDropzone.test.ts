import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import UploadDropzone from '../components/UploadDropzone.vue'

describe('UploadDropzone', () => {
  it('rendert die Dropzone mit Auswahl-Button', () => {
    const wrapper = mount(UploadDropzone)
    expect(wrapper.text()).toContain('Dateien hierher ziehen')
    expect(wrapper.find('button').exists()).toBe(true)
    expect(wrapper.find('[data-testid="file-input"]').exists()).toBe(true)
  })

  it('emittiert "files", wenn Dateien über den Input ausgewählt werden', async () => {
    const wrapper = mount(UploadDropzone)
    const input = wrapper.find('[data-testid="file-input"]')
    const file = new File(['hallo'], 'demo.txt', { type: 'text/plain' })

    // jsdom: files-Property direkt setzen und change auslösen.
    Object.defineProperty(input.element, 'files', { value: [file], configurable: true })
    await input.trigger('change')

    const emitted = wrapper.emitted('files')
    expect(emitted).toBeTruthy()
    expect((emitted![0][0] as File[])[0].name).toBe('demo.txt')
  })
})
