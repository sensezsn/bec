<script setup lang="ts">
import { Delete, DocumentAdd, Download, RefreshRight } from '@element-plus/icons-vue'
import { ElMessage } from 'element-plus'
import type { PDFPage } from 'pdf-lib'
import { PDFDocument } from 'pdf-lib'
import { onBeforeUnmount, ref } from 'vue'

interface LocalPdfFile {
  id: string
  file: File
}

const fileInputRef = ref<HTMLInputElement | null>(null)
const selectedFiles = ref<LocalPdfFile[]>([])
const isMerging = ref(false)
const progress = ref(0)
const mergeError = ref('')
const downloadUrl = ref('')
const outputFileName = ref('bec-merged.pdf')

const resetDownloadUrl = () => {
  if (downloadUrl.value) {
    URL.revokeObjectURL(downloadUrl.value)
    downloadUrl.value = ''
  }
}

const triggerUpload = () => {
  fileInputRef.value?.click()
}

const handleFileSelection = (event: Event) => {
  const input = event.target as HTMLInputElement
  const files = Array.from(input.files ?? []).filter((file) => file.type === 'application/pdf' || file.name.endsWith('.pdf'))

  if (!files.length) {
    return
  }

  const existingKeys = new Set(selectedFiles.value.map((item) => `${item.file.name}-${item.file.size}`))
  const nextFiles = files.filter((file) => !existingKeys.has(`${file.name}-${file.size}`))

  selectedFiles.value = [
    ...selectedFiles.value,
    ...nextFiles.map((file) => ({
      id: `${file.name}-${file.lastModified}-${Math.random().toString(16).slice(2)}`,
      file,
    })),
  ]

  if (nextFiles.length !== files.length) {
    ElMessage.warning('已自动忽略重复文件。')
  }

  input.value = ''
}

const removeFile = (id: string) => {
  selectedFiles.value = selectedFiles.value.filter((item) => item.id !== id)
}

const clearAll = () => {
  selectedFiles.value = []
  mergeError.value = ''
  progress.value = 0
  resetDownloadUrl()
}

const downloadMergedFile = () => {
  if (!downloadUrl.value) {
    return
  }

  const anchor = document.createElement('a')
  anchor.href = downloadUrl.value
  anchor.download = outputFileName.value
  anchor.click()
}

const mergePdfFiles = async () => {
  if (selectedFiles.value.length < 2) {
    ElMessage.warning('请至少选择两个 PDF 文件。')
    return
  }

  isMerging.value = true
  mergeError.value = ''
  progress.value = 0
  resetDownloadUrl()

  try {
    const mergedPdf = await PDFDocument.create()

    for (const [index, item] of selectedFiles.value.entries()) {
      const bytes = await item.file.arrayBuffer()
      const sourcePdf = await PDFDocument.load(bytes)
      const pageIndexes = sourcePdf.getPageIndices()
      const pages = await mergedPdf.copyPages(sourcePdf, pageIndexes)

      pages.forEach((page: PDFPage) => {
        mergedPdf.addPage(page)
      })

      progress.value = Math.round(((index + 1) / selectedFiles.value.length) * 100)
    }

    const mergedBytes = await mergedPdf.save()
    const blob = new Blob([mergedBytes], { type: 'application/pdf' })
    downloadUrl.value = URL.createObjectURL(blob)
    outputFileName.value = `bec-merged-${Date.now()}.pdf`
    ElMessage.success('PDF 合并完成。')
  } catch (error) {
    mergeError.value = error instanceof Error ? error.message : 'PDF 合并失败，请确认文件可正常打开。'
    ElMessage.error('PDF 合并失败，请检查文件内容。')
  } finally {
    isMerging.value = false
  }
}

onBeforeUnmount(() => {
  resetDownloadUrl()
})
</script>

<template>
  <div class="page-stack tool-page">
    <section class="hero-card">
      <div>
        <p class="eyebrow">实用工具</p>
        <h2>PDF合并工具</h2>
        <p class="hero-subtitle">上传多个 PDF 文件，在浏览器中完成合并并直接下载结果。</p>
      </div>
    </section>

    <section class="tool-card">
      <div class="tool-card-head">
        <div>
          <p class="player-label">上传区域</p>
          <h3>选择需要合并的 PDF 文件</h3>
        </div>
        <div class="tool-actions">
          <el-button :icon="RefreshRight" @click="clearAll">一键清空</el-button>
          <el-button type="primary" :icon="DocumentAdd" @click="triggerUpload">上传 PDF</el-button>
        </div>
      </div>

      <input ref="fileInputRef" class="visually-hidden" type="file" accept=".pdf,application/pdf" multiple @change="handleFileSelection" />

      <button class="upload-dropzone" type="button" @click="triggerUpload">
        <strong>点击选择多个 PDF 文件</strong>
        <span>文件仅在当前浏览器内处理，不上传服务器。</span>
      </button>

      <el-empty v-if="!selectedFiles.length" description="尚未选择 PDF 文件" />

      <div v-else class="file-list">
        <div v-for="item in selectedFiles" :key="item.id" class="file-row">
          <div>
            <strong>{{ item.file.name }}</strong>
            <p>{{ (item.file.size / 1024 / 1024).toFixed(2) }} MB</p>
          </div>
          <el-button circle :icon="Delete" @click="removeFile(item.id)" />
        </div>
      </div>
    </section>

    <section class="tool-card">
      <div class="tool-card-head">
        <div>
          <p class="player-label">合并操作</p>
          <h3>生成新的 PDF 文件</h3>
        </div>
        <div class="tool-actions">
          <el-button type="primary" :loading="isMerging" @click="mergePdfFiles">开始合并</el-button>
          <el-button v-if="downloadUrl" :icon="Download" @click="downloadMergedFile">下载结果</el-button>
        </div>
      </div>

      <el-progress :percentage="progress" :status="mergeError ? 'exception' : isMerging ? undefined : 'success'" />

      <el-alert
        v-if="mergeError"
        title="合并失败"
        :description="mergeError"
        type="error"
        show-icon
        :closable="false"
        class="player-alert"
      />

      <el-alert
        v-else-if="downloadUrl"
        title="合并完成"
        :description="`输出文件名：${outputFileName}`"
        type="success"
        show-icon
        :closable="false"
        class="player-alert"
      />
    </section>
  </div>
</template>
