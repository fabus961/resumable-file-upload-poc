<script setup lang="ts">
import { ref } from 'vue'

const emit = defineEmits<{
  (e: 'files', files: File[]): void
}>()

const isDragOver = ref(false)
const fileInput = ref<HTMLInputElement | null>(null)

function emitFiles(fileList: FileList | null): void {
  if (!fileList || fileList.length === 0) return
  emit('files', Array.from(fileList))
}

function onDrop(event: DragEvent): void {
  isDragOver.value = false
  emitFiles(event.dataTransfer?.files ?? null)
}

function onFileInputChange(event: Event): void {
  const input = event.target as HTMLInputElement
  emitFiles(input.files)
  // Zurücksetzen, damit dieselbe Datei erneut ausgewählt werden kann (Resume-Test!).
  input.value = ''
}

function openFilePicker(): void {
  fileInput.value?.click()
}
</script>

<template>
  <div
    class="dropzone"
    :class="{ 'dropzone--active': isDragOver }"
    role="button"
    tabindex="0"
    aria-label="Dateien hierher ziehen oder zum Auswählen klicken"
    @click="openFilePicker"
    @keydown.enter.prevent="openFilePicker"
    @keydown.space.prevent="openFilePicker"
    @dragover.prevent="isDragOver = true"
    @dragleave.prevent="isDragOver = false"
    @drop.prevent="onDrop"
  >
    <p class="dropzone__title">Dateien hierher ziehen</p>
    <p class="dropzone__hint">oder</p>
    <button type="button" class="dropzone__button" @click.stop="openFilePicker">
      Dateien auswählen
    </button>
    <input
      ref="fileInput"
      class="dropzone__input"
      type="file"
      multiple
      data-testid="file-input"
      @change="onFileInputChange"
    />
  </div>
</template>

<style scoped>
.dropzone {
  border: 2px dashed #aebfd4;
  border-radius: 12px;
  padding: 2rem;
  text-align: center;
  background: #f7f9fc;
  cursor: pointer;
  transition: background 0.15s ease, border-color 0.15s ease;
}
.dropzone--active {
  border-color: #4c8bf5;
  background: #eaf1ff;
}
.dropzone__title {
  font-weight: 600;
  margin: 0 0 0.25rem;
}
.dropzone__hint {
  color: #6b7280;
  margin: 0 0 0.75rem;
  font-size: 0.85rem;
}
.dropzone__button {
  border: 1px solid #4c8bf5;
  background: #4c8bf5;
  color: #fff;
  border-radius: 8px;
  padding: 0.5rem 1.1rem;
  cursor: pointer;
  font-size: 0.9rem;
}
.dropzone__button:hover {
  background: #3b7ae0;
}
.dropzone__input {
  display: none;
}
</style>
