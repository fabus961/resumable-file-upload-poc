<script setup lang="ts">
import { computed } from 'vue'
import type { UploadItemState, UploadStatus } from '../types/upload'

const props = defineProps<{ item: UploadItemState }>()

const emit = defineEmits<{
  (e: 'start', id: string): void
  (e: 'pause', id: string): void
  (e: 'resume', id: string): void
  (e: 'remove', id: string): void
}>()

/** Menschlich lesbare Dateigröße. */
function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  const i = Math.floor(Math.log(bytes) / Math.log(1024))
  const value = bytes / Math.pow(1024, i)
  return `${value.toFixed(i === 0 ? 0 : 1)} ${units[i]}`
}

const statusLabels: Record<UploadStatus, string> = {
  waiting: 'Wartet',
  uploading: 'Lädt hoch',
  paused: 'Pausiert',
  completed: 'Abgeschlossen',
  failed: 'Fehlgeschlagen',
  processing: 'Verarbeitung',
  processed: 'Verarbeitet',
}

const progressText = computed(
  () => `${formatBytes(props.item.bytesUploaded)} / ${formatBytes(props.item.bytesTotal)}`,
)

const canStart = computed(() => props.item.status === 'waiting')
const canPause = computed(() => props.item.status === 'uploading')
const canResume = computed(
  () => props.item.status === 'paused' || props.item.status === 'failed',
)
</script>

<template>
  <li class="upload-item" :data-status="item.status">
    <div class="upload-item__header">
      <span class="upload-item__name" :title="item.name">{{ item.name }}</span>
      <span class="upload-item__badge" :data-status="item.status">
        {{ statusLabels[item.status] }}
      </span>
    </div>

    <div class="upload-item__meta">
      <span>{{ formatBytes(item.size) }}</span>
      <span>{{ item.progress }}%</span>
      <span>{{ progressText }}</span>
    </div>

    <div
      class="upload-item__progress"
      role="progressbar"
      :aria-valuenow="item.progress"
      aria-valuemin="0"
      aria-valuemax="100"
    >
      <div class="upload-item__progress-bar" :style="{ width: item.progress + '%' }" />
    </div>

    <p v-if="item.uploadUrl" class="upload-item__url" :title="item.uploadUrl">
      URL: {{ item.uploadUrl }}
    </p>

    <p v-if="item.error" class="upload-item__error" role="alert">
      Fehler: {{ item.error }}
    </p>

    <div class="upload-item__actions">
      <button v-if="canStart" type="button" @click="emit('start', item.id)">Start</button>
      <button v-if="canPause" type="button" @click="emit('pause', item.id)">Pause</button>
      <button v-if="canResume" type="button" @click="emit('resume', item.id)">Resume</button>
      <button type="button" class="danger" @click="emit('remove', item.id)">Entfernen</button>
    </div>
  </li>
</template>

<style scoped>
.upload-item {
  list-style: none;
  border: 1px solid #d8dee9;
  border-radius: 10px;
  padding: 0.9rem 1rem;
  background: #fff;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}
.upload-item__header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.5rem;
}
.upload-item__name {
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.upload-item__badge {
  font-size: 0.75rem;
  padding: 0.15rem 0.55rem;
  border-radius: 999px;
  background: #e5e9f0;
  color: #2e3440;
  white-space: nowrap;
}
.upload-item__badge[data-status='uploading'] { background: #d8e6ff; color: #1c4fb3; }
.upload-item__badge[data-status='completed'] { background: #d6f0dd; color: #1a7f37; }
.upload-item__badge[data-status='failed'] { background: #ffd9d9; color: #b3261e; }
.upload-item__badge[data-status='paused'] { background: #fff0cc; color: #8a6d00; }
.upload-item__badge[data-status='processing'],
.upload-item__badge[data-status='processed'] { background: #e3d6ff; color: #5a32a3; }

.upload-item__meta {
  display: flex;
  gap: 1rem;
  font-size: 0.8rem;
  color: #4c566a;
}
.upload-item__progress {
  background: #eceff4;
  border-radius: 999px;
  height: 8px;
  overflow: hidden;
}
.upload-item__progress-bar {
  height: 100%;
  background: #4c8bf5;
  transition: width 0.2s ease;
}
.upload-item__url {
  font-size: 0.72rem;
  color: #5e81ac;
  margin: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.upload-item__error {
  font-size: 0.8rem;
  color: #b3261e;
  margin: 0;
}
.upload-item__actions {
  display: flex;
  gap: 0.5rem;
  flex-wrap: wrap;
}
.upload-item__actions button {
  border: 1px solid #c5cdd9;
  background: #f7f9fc;
  border-radius: 6px;
  padding: 0.3rem 0.8rem;
  cursor: pointer;
  font-size: 0.85rem;
}
.upload-item__actions button:hover { background: #eef2f8; }
.upload-item__actions button.danger { color: #b3261e; border-color: #e6b8b5; }
</style>
