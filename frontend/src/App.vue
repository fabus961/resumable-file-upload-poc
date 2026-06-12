<script setup lang="ts">
import { computed } from 'vue'
import UploadDropzone from './components/UploadDropzone.vue'
import UploadItem from './components/UploadItem.vue'
import { useTusUpload } from './composables/useTusUpload'

const { uploads, addFiles, startUpload, startAll, pauseUpload, resumeUpload, removeUpload } =
  useTusUpload()

function onFiles(files: File[]): void {
  void addFiles(files)
}

const hasUploads = computed(() => uploads.value.length > 0)
const hasStartable = computed(() =>
  uploads.value.some((u) => u.status === 'waiting' || u.status === 'paused' || u.status === 'failed'),
)
</script>

<template>
  <main class="app">
    <header class="app__header">
      <h1>Resumable Upload POC</h1>
      <p>
        Große Dateien im Hintergrund hochladen – pausierbar, fortsetzbar und robust
        gegen Netzwerkunterbrechungen (tus-Protokoll).
      </p>
    </header>

    <UploadDropzone @files="onFiles" />

    <section v-if="hasUploads" class="app__list">
      <div class="app__list-header">
        <h2>Uploads ({{ uploads.length }})</h2>
        <button type="button" :disabled="!hasStartable" @click="startAll">
          Alle starten
        </button>
      </div>

      <ul class="app__items">
        <UploadItem
          v-for="item in uploads"
          :key="item.id"
          :item="item"
          @start="startUpload"
          @pause="pauseUpload"
          @resume="resumeUpload"
          @remove="removeUpload"
        />
      </ul>
    </section>

    <p v-else class="app__empty">Noch keine Dateien ausgewählt.</p>
  </main>
</template>

<style scoped>
.app {
  max-width: 720px;
  margin: 0 auto;
  padding: 2rem 1rem 4rem;
  font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
  color: #2e3440;
}
.app__header h1 {
  margin: 0 0 0.25rem;
}
.app__header p {
  color: #4c566a;
  margin: 0 0 1.5rem;
  font-size: 0.95rem;
}
.app__list {
  margin-top: 1.5rem;
}
.app__list-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 0.75rem;
}
.app__list-header button {
  border: 1px solid #4c8bf5;
  background: #fff;
  color: #1c4fb3;
  border-radius: 8px;
  padding: 0.4rem 1rem;
  cursor: pointer;
}
.app__list-header button:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.app__items {
  list-style: none;
  padding: 0;
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}
.app__empty {
  margin-top: 1.5rem;
  color: #6b7280;
  text-align: center;
}
</style>
