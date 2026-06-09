<script setup lang="ts">
import { CopyDocument, Delete, Download, MagicStick, Picture, RefreshRight } from '@element-plus/icons-vue'
import { ElMessage } from 'element-plus'
import { createWorker, PSM, type RecognizeResult, type Worker } from 'tesseract.js'
import { computed, onBeforeUnmount, ref } from 'vue'

type OcrMode = 'original' | 'enhanced' | 'remove-color'
type LineBreakMode = 'preserve' | 'collapse'

const fileInputRef = ref<HTMLInputElement | null>(null)
const sourceFile = ref<File | null>(null)
const sourceImageUrl = ref('')
const processedImageUrl = ref('')
const extractedText = ref('')
const isProcessing = ref(false)
const progress = ref(0)
const errorMessage = ref('')
const ocrMode = ref<OcrMode>('enhanced')
const lineBreakMode = ref<LineBreakMode>('preserve')
const workerRef = ref<Worker | null>(null)

const canRun = computed(() => Boolean(sourceFile.value) && !isProcessing.value)
const hasResult = computed(() => extractedText.value.trim().length > 0)
const previewImageUrl = computed(() => processedImageUrl.value || sourceImageUrl.value)

const triggerUpload = () => {
  fileInputRef.value?.click()
}

const revokeUrl = (url: string) => {
  if (url) {
    URL.revokeObjectURL(url)
  }
}

const resetPreviewUrls = () => {
  revokeUrl(sourceImageUrl.value)
  revokeUrl(processedImageUrl.value)
  sourceImageUrl.value = ''
  processedImageUrl.value = ''
}

const clearResult = () => {
  extractedText.value = ''
  progress.value = 0
  errorMessage.value = ''
}

const clearAll = async () => {
  sourceFile.value = null
  clearResult()
  resetPreviewUrls()
}

const handleFileSelection = (event: Event) => {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0] ?? null

  if (!file) {
    return
  }

  if (!file.type.startsWith('image/')) {
    ElMessage.warning('请上传图片文件。')
    input.value = ''
    return
  }

  clearResult()
  resetPreviewUrls()
  sourceFile.value = file
  sourceImageUrl.value = URL.createObjectURL(file)
  input.value = ''
}

const loadImage = (file: File) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image()
    const imageUrl = URL.createObjectURL(file)

    image.onload = () => {
      URL.revokeObjectURL(imageUrl)
      resolve(image)
    }

    image.onerror = () => {
      URL.revokeObjectURL(imageUrl)
      reject(new Error('图片加载失败，请重试。'))
    }

    image.src = imageUrl
  })

const normalizeCanvasSize = (width: number, height: number) => {
  const maxWidth = 2200
  if (width <= maxWidth) {
    return { width, height }
  }

  const ratio = maxWidth / width
  return {
    width: Math.round(width * ratio),
    height: Math.round(height * ratio),
  }
}

const processImageToDataUrl = async (file: File, mode: OcrMode) => {
  const image = await loadImage(file)
  const normalized = normalizeCanvasSize(image.naturalWidth || image.width, image.naturalHeight || image.height)
  const canvas = document.createElement('canvas')
  canvas.width = normalized.width
  canvas.height = normalized.height

  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) {
    throw new Error('当前浏览器不支持 Canvas 图像处理。')
  }

  context.drawImage(image, 0, 0, normalized.width, normalized.height)
  if (mode === 'original') {
    return canvas.toDataURL('image/png')
  }

  const imageData = context.getImageData(0, 0, canvas.width, canvas.height)
  const { data } = imageData

  for (let index = 0; index < data.length; index += 4) {
    const red = data[index]
    const green = data[index + 1]
    const blue = data[index + 2]

    if (mode === 'remove-color') {
      const isColorMarker = red > 150 && red - green > 35 && red - blue > 35
        || blue > 150 && blue - red > 35
        || green > 150 && green - red > 25

      if (isColorMarker) {
        data[index] = 255
        data[index + 1] = 255
        data[index + 2] = 255
        continue
      }
    }

    const grayscale = 0.299 * red + 0.587 * green + 0.114 * blue
    const contrastBoost = grayscale > 165 ? 255 : grayscale < 115 ? 0 : Math.round((grayscale - 115) * 255 / 50)
    data[index] = contrastBoost
    data[index + 1] = contrastBoost
    data[index + 2] = contrastBoost
  }

  context.putImageData(imageData, 0, 0)
  return canvas.toDataURL('image/png')
}

const getWorker = async () => {
  if (workerRef.value) {
    return workerRef.value
  }

  const worker = await createWorker('eng', 1, {
    logger: (message: { status: string; progress: number }) => {
      if (message.status === 'recognizing text' && typeof message.progress === 'number') {
        progress.value = Math.round(message.progress * 100)
      }
    },
  })

  await worker.setParameters({
    tessedit_pageseg_mode: PSM.SINGLE_BLOCK,
    preserve_interword_spaces: '1',
  })

  workerRef.value = worker
  return worker
}

const postProcessText = (text: string) => {
  const normalized = text.replace(/\r\n/g, '\n').replace(/[ \t]+\n/g, '\n')
  if (lineBreakMode.value === 'preserve') {
    return normalized.replace(/\n{3,}/g, '\n\n').trim()
  }

  return normalized
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .join(' ')
    .replace(/\s{2,}/g, ' ')
    .trim()
}

const runExtraction = async () => {
  if (!sourceFile.value) {
    ElMessage.warning('请先上传一张图片。')
    return
  }

  isProcessing.value = true
  errorMessage.value = ''
  extractedText.value = ''
  progress.value = 0

  try {
    const processed = await processImageToDataUrl(sourceFile.value, ocrMode.value)
    revokeUrl(processedImageUrl.value)
    processedImageUrl.value = processed

    const worker = await getWorker()
    const result = (await worker.recognize(processed)) as RecognizeResult
    extractedText.value = postProcessText(result.data.text)

    if (!extractedText.value) {
      ElMessage.warning('未识别到文本，可以尝试切换识别模式后重试。')
      return
    }

    ElMessage.success('文本提取完成。')
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : '文本提取失败，请稍后重试。'
    ElMessage.error(errorMessage.value)
  } finally {
    isProcessing.value = false
  }
}

const copyText = async () => {
  if (!hasResult.value) {
    return
  }

  try {
    await navigator.clipboard.writeText(extractedText.value)
    ElMessage.success('已复制到剪贴板。')
  } catch {
    ElMessage.error('复制失败，请手动复制结果。')
  }
}

const downloadText = () => {
  if (!hasResult.value) {
    return
  }

  const blob = new Blob([extractedText.value], { type: 'text/plain;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = 'ocr-result.txt'
  anchor.click()
  URL.revokeObjectURL(url)
}

onBeforeUnmount(async () => {
  resetPreviewUrls()
  if (workerRef.value) {
    await workerRef.value.terminate()
    workerRef.value = null
  }
})
</script>

<template>
  <div class="page-stack tool-page">
    <section class="hero-card">
      <div>
        <p class="eyebrow">实用工具</p>
        <h2>英文印刷体 OCR 提取</h2>
        <p class="hero-subtitle">上传英文印刷体图片，在浏览器中进行 OCR 识别，并尽量过滤彩色圈画标记。</p>
      </div>
    </section>

    <section class="tool-card">
      <div class="tool-card-head">
        <div>
          <p class="player-label">上传区域</p>
          <h3>选择一张英文印刷体图片</h3>
        </div>
        <div class="tool-actions">
          <el-button :icon="Delete" @click="clearAll">一键清空</el-button>
          <el-button type="primary" :icon="Picture" @click="triggerUpload">上传图片</el-button>
        </div>
      </div>

      <input ref="fileInputRef" class="visually-hidden" type="file" accept="image/*" @change="handleFileSelection" />

      <button class="upload-dropzone" type="button" @click="triggerUpload">
        <strong>点击上传图片</strong>
        <span>支持 jpg、png、webp。推荐上传清晰的英文印刷体扫描图或拍照图。</span>
      </button>

      <section v-if="sourceImageUrl" class="ocr-preview-grid">
        <div class="ocr-preview-card">
          <p class="player-label">原图预览</p>
          <img :src="sourceImageUrl" alt="原图预览" class="ocr-preview-image" />
        </div>
        <div class="ocr-preview-card">
          <p class="player-label">处理后预览</p>
          <img v-if="previewImageUrl" :src="previewImageUrl" alt="处理后预览" class="ocr-preview-image" />
          <el-empty v-else description="点击提取后显示处理结果" />
        </div>
      </section>
    </section>

    <section class="tool-card">
      <div class="tool-card-head">
        <div>
          <p class="player-label">识别参数</p>
          <h3>模式与输出设置</h3>
        </div>
        <div class="tool-actions">
          <el-button :icon="RefreshRight" :disabled="!sourceFile || isProcessing" @click="clearResult">清空结果</el-button>
          <el-button type="primary" :icon="MagicStick" :loading="isProcessing" :disabled="!canRun" @click="runExtraction">
            开始提取
          </el-button>
        </div>
      </div>

      <div class="ocr-setting-grid">
        <label>
          <span>识别模式</span>
          <el-select v-model="ocrMode" size="large">
            <el-option label="原图识别" value="original" />
            <el-option label="增强识别" value="enhanced" />
            <el-option label="去彩色标记后识别" value="remove-color" />
          </el-select>
        </label>

        <label>
          <span>换行模式</span>
          <el-select v-model="lineBreakMode" size="large">
            <el-option label="保留换行" value="preserve" />
            <el-option label="不保留换行" value="collapse" />
          </el-select>
        </label>
      </div>

      <el-progress :percentage="progress" :status="errorMessage ? 'exception' : isProcessing ? undefined : hasResult ? 'success' : undefined" />

      <el-alert
        v-if="errorMessage"
        title="识别失败"
        :description="errorMessage"
        type="error"
        show-icon
        :closable="false"
        class="player-alert"
      />
    </section>

    <section class="tool-card">
      <div class="tool-card-head">
        <div>
          <p class="player-label">提取结果</p>
          <h3>识别文本输出</h3>
        </div>
        <div class="tool-actions">
          <el-button :icon="CopyDocument" :disabled="!hasResult" @click="copyText">复制</el-button>
          <el-button :icon="Download" :disabled="!hasResult" @click="downloadText">下载</el-button>
        </div>
      </div>

      <el-input
        v-model="extractedText"
        type="textarea"
        :rows="16"
        resize="vertical"
        placeholder="提取完成后会在这里显示识别文本。"
      />
    </section>
  </div>
</template>
