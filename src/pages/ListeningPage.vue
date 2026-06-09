<script setup lang="ts">
import {
  ArrowRightBold,
  DArrowLeft,
  DArrowRight,
  Headset,
  Lightning,
  RefreshLeft,
  VideoPause,
  VideoPlay,
} from '@element-plus/icons-vue'
import { ElMessage } from 'element-plus'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { PLAYER_STORAGE_KEY } from '@/constants/storage'
import { audioItems, findAudioById, getDefaultRoute } from '@/router/menu'

interface PlayerState {
  lastAudioId: string
  lastPlayPosition: number
  timestamp: number
  playbackRate: number
  stepSize: number
}

const stepOptions = [5, 10, 15]
const speedOptions = [0.5, 1, 1.5, 2]

const route = useRoute()
const router = useRouter()
const audioRef = ref<HTMLAudioElement | null>(null)
const pendingRestoreTime = ref(0)
const currentTime = ref(0)
const duration = ref(0)
const sliderValue = ref(0)
const isDragging = ref(false)
const isPlaying = ref(false)
const isAudioLoading = ref(false)
const audioError = ref('')
const stepSize = ref<number>(5)
const playbackRate = ref<number>(1)
const pageFocused = ref(typeof document !== 'undefined' ? document.hasFocus() : true)
const shortcutTipsOpen = ref(true)

const routeAudioId = computed(() => (typeof route.params.audioId === 'string' ? route.params.audioId : ''))
const selectedAudio = computed(() => findAudioById(routeAudioId.value))
const selectedAudioIndex = computed(() => audioItems.findIndex((item) => item.id === routeAudioId.value))
const progressPercent = computed(() => {
  if (!duration.value) {
    return 0
  }

  return Math.min(100, (currentTime.value / duration.value) * 100)
})

const readStorage = (): PlayerState | null => {
  try {
    const rawValue = window.localStorage.getItem(PLAYER_STORAGE_KEY)
    if (!rawValue) {
      return null
    }

    const parsed = JSON.parse(rawValue) as Partial<PlayerState>
    if (typeof parsed.lastAudioId !== 'string') {
      return null
    }

    return {
      lastAudioId: parsed.lastAudioId,
      lastPlayPosition: Number(parsed.lastPlayPosition ?? 0),
      timestamp: Number(parsed.timestamp ?? Date.now()),
      playbackRate: Number(parsed.playbackRate ?? 1),
      stepSize: Number(parsed.stepSize ?? 5),
    }
  } catch {
    return null
  }
}

const persistState = () => {
  if (!selectedAudio.value) {
    return
  }

  const payload: PlayerState = {
    lastAudioId: selectedAudio.value.id,
    lastPlayPosition: Number.isFinite(currentTime.value) ? currentTime.value : 0,
    timestamp: Date.now(),
    playbackRate: playbackRate.value,
    stepSize: stepSize.value,
  }

  try {
    window.localStorage.setItem(PLAYER_STORAGE_KEY, JSON.stringify(payload))
  } catch {
    console.warn('Unable to persist player state.')
  }
}

const formatTime = (value: number) => {
  if (!Number.isFinite(value) || value < 0) {
    return '00:00'
  }

  const totalSeconds = Math.floor(value)
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60

  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}

const prepareAudio = async (restoreTime = 0) => {
  currentTime.value = 0
  duration.value = 0
  sliderValue.value = 0
  audioError.value = ''
  isPlaying.value = false
  isAudioLoading.value = true
  pendingRestoreTime.value = Math.max(0, restoreTime)
  await nextTick()
  audioRef.value?.load()
}

const goToDefaultAudio = () => {
  void router.replace(getDefaultRoute())
}

const togglePlay = async () => {
  const audio = audioRef.value
  if (!audio || !selectedAudio.value) {
    return
  }

  try {
    if (audio.paused) {
      await audio.play()
    } else {
      audio.pause()
    }
  } catch {
    audioError.value = '当前浏览器阻止了自动播放，请手动再次点击播放。'
  }
}

const seekTo = (nextTime: number) => {
  const audio = audioRef.value
  if (!audio) {
    return
  }

  const boundedTime = Math.min(Math.max(nextTime, 0), duration.value || 0)
  audio.currentTime = boundedTime
  currentTime.value = boundedTime
  sliderValue.value = boundedTime
  persistState()
}

const seekBy = (offset: number) => {
  seekTo(currentTime.value + offset)
}

const handleSliderInput = (value: number | number[]) => {
  sliderValue.value = Array.isArray(value) ? value[0] ?? 0 : value
  isDragging.value = true
}

const handleSliderChange = (value: number | number[]) => {
  const nextValue = Array.isArray(value) ? value[0] ?? 0 : value
  isDragging.value = false
  seekTo(nextValue)
}

const handleLoadedMetadata = () => {
  const audio = audioRef.value
  if (!audio) {
    return
  }

  duration.value = Number.isFinite(audio.duration) ? audio.duration : 0
  const restoredTime = Math.min(pendingRestoreTime.value, duration.value || 0)
  if (restoredTime > 0) {
    audio.currentTime = restoredTime
    currentTime.value = restoredTime
    sliderValue.value = restoredTime
  }
  audio.playbackRate = playbackRate.value
  isAudioLoading.value = false
  pendingRestoreTime.value = 0
  persistState()
}

const handleTimeUpdate = () => {
  const audio = audioRef.value
  if (!audio) {
    return
  }

  currentTime.value = audio.currentTime
  duration.value = Number.isFinite(audio.duration) ? audio.duration : duration.value
  if (!isDragging.value) {
    sliderValue.value = audio.currentTime
  }
  persistState()
}

const handleAudioEnded = () => {
  isPlaying.value = false
  currentTime.value = duration.value
  sliderValue.value = duration.value
  persistState()
}

const handleAudioError = () => {
  isPlaying.value = false
  isAudioLoading.value = false
  audioError.value = '音频加载失败，请确认文件存在且浏览器支持当前格式。'
  ElMessage.error(audioError.value)
}

const handleKeydown = (event: KeyboardEvent) => {
  if (!pageFocused.value || !selectedAudio.value) {
    return
  }

  const target = event.target as HTMLElement | null
  if (target) {
    const tagName = target.tagName.toLowerCase()
    const isInteractive = ['input', 'textarea', 'select', 'button'].includes(tagName) || target.isContentEditable
    if (isInteractive) {
      return
    }
  }

  if (event.code === 'Space') {
    event.preventDefault()
    void togglePlay()
    return
  }

  if (event.code === 'ArrowLeft') {
    event.preventDefault()
    seekBy(-stepSize.value)
    return
  }

  if (event.code === 'ArrowRight') {
    event.preventDefault()
    seekBy(stepSize.value)
  }
}

const syncFocusState = () => {
  pageFocused.value = document.hasFocus()
}

watch(playbackRate, (value) => {
  if (audioRef.value) {
    audioRef.value.playbackRate = value
  }
  persistState()
})

watch(stepSize, () => {
  persistState()
})

watch(
  routeAudioId,
  async (nextAudioId) => {
    if (!nextAudioId || !selectedAudio.value) {
      isAudioLoading.value = false
      return
    }

    audioRef.value?.pause()
    const storedState = readStorage()
    if (storedState && stepOptions.includes(storedState.stepSize)) {
      stepSize.value = storedState.stepSize
    }
    if (storedState && speedOptions.includes(storedState.playbackRate)) {
      playbackRate.value = storedState.playbackRate
    }

    const restoreTime = storedState && storedState.lastAudioId === nextAudioId ? storedState.lastPlayPosition : 0
    await prepareAudio(restoreTime)
  },
  { immediate: true },
)

onMounted(() => {
  window.addEventListener('keydown', handleKeydown)
  window.addEventListener('focus', syncFocusState)
  window.addEventListener('blur', syncFocusState)
  window.addEventListener('beforeunload', persistState)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleKeydown)
  window.removeEventListener('focus', syncFocusState)
  window.removeEventListener('blur', syncFocusState)
  window.removeEventListener('beforeunload', persistState)
})
</script>

<template>
  <div v-if="selectedAudio" class="page-stack">
    <section class="hero-card">
      <div>
        <p class="eyebrow">当前资源</p>
        <h2>{{ selectedAudio.title }}</h2>
        <p class="hero-subtitle">{{ selectedAudio.categoryTitle }}</p>
      </div>

      <div class="hero-metrics">
        <div class="metric-chip">
          <el-icon><Headset /></el-icon>
          <span>{{ selectedAudioIndex + 1 }} / {{ audioItems.length }}</span>
        </div>
        <div class="metric-chip">
          <el-icon><Lightning /></el-icon>
          <span>{{ playbackRate.toFixed(1) }}x</span>
        </div>
        <div class="metric-chip" :class="{ active: pageFocused }">
          <span>{{ pageFocused ? '页面已聚焦' : '页面未聚焦' }}</span>
        </div>
      </div>
    </section>

    <section class="player-card">
      <div class="player-topbar">
        <div>
          <p class="player-label">音频播放区</p>
          <h3>{{ selectedAudio.fileName }}</h3>
        </div>
        <el-tag v-if="isAudioLoading" type="warning">加载中</el-tag>
      </div>

      <el-alert
        v-if="audioError"
        title="播放异常"
        :description="audioError"
        type="error"
        show-icon
        :closable="false"
        class="player-alert"
      />

      <audio
        ref="audioRef"
        :src="selectedAudio.audioSrc"
        preload="metadata"
        @loadedmetadata="handleLoadedMetadata"
        @timeupdate="handleTimeUpdate"
        @play="isPlaying = true"
        @pause="isPlaying = false"
        @ended="handleAudioEnded"
        @error="handleAudioError"
      />

      <div class="progress-shell">
        <div class="progress-meta">
          <span>{{ formatTime(currentTime) }}</span>
          <span>{{ progressPercent.toFixed(0) }}%</span>
          <span>{{ formatTime(duration) }}</span>
        </div>

        <el-slider
          v-model="sliderValue"
          :min="0"
          :max="duration || 0"
          :step="0.1"
          :show-tooltip="false"
          @input="handleSliderInput"
          @change="handleSliderChange"
        />
      </div>

      <div class="controls-grid">
        <div class="button-cluster">
          <el-button circle :icon="DArrowLeft" @click="seekTo(0)" />
          <el-button circle :icon="RefreshLeft" @click="seekBy(-stepSize)" />
          <el-button type="primary" size="large" round :icon="isPlaying ? VideoPause : VideoPlay" @click="togglePlay">
            {{ isPlaying ? '暂停' : '播放' }}
          </el-button>
          <el-button circle :icon="ArrowRightBold" @click="seekBy(stepSize)" />
          <el-button circle :icon="DArrowRight" @click="seekTo(duration)" />
        </div>

        <div class="setting-cluster">
          <label>
            <span>跳转秒数</span>
            <el-select v-model="stepSize" size="large">
              <el-option v-for="step in stepOptions" :key="step" :label="`${step} 秒`" :value="step" />
            </el-select>
          </label>

          <label>
            <span>倍速播放</span>
            <el-select v-model="playbackRate" size="large">
              <el-option v-for="speed in speedOptions" :key="speed" :label="`${speed.toFixed(1)}x`" :value="speed" />
            </el-select>
          </label>
        </div>
      </div>
    </section>

    <section class="shortcut-card">
      <div class="shortcut-head">
        <div>
          <p class="player-label">快捷键提示</p>
          <h3>页面聚焦后生效</h3>
        </div>
        <el-button text @click="shortcutTipsOpen = !shortcutTipsOpen">
          {{ shortcutTipsOpen ? '收起' : '展开' }}
        </el-button>
      </div>

      <div v-if="shortcutTipsOpen" class="shortcut-grid">
        <div class="shortcut-item">
          <kbd>Space</kbd>
          <span>播放 / 暂停</span>
        </div>
        <div class="shortcut-item">
          <kbd>←</kbd>
          <span>后退 {{ stepSize }} 秒</span>
        </div>
        <div class="shortcut-item">
          <kbd>→</kbd>
          <span>前进 {{ stepSize }} 秒</span>
        </div>
        <div class="shortcut-item muted">
          <span>当焦点位于下拉框或表单控件时，不触发快捷键。</span>
        </div>
      </div>
    </section>
  </div>

  <el-result v-else icon="warning" title="未找到对应音频资源" sub-title="当前链接对应的资源不存在或已被移除。">
    <template #extra>
      <el-button type="primary" @click="goToDefaultAudio">回到默认资源</el-button>
    </template>
  </el-result>
</template>
