<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { SIDEBAR_RATIO_STORAGE_KEY } from '@/constants/storage'
import { findMenuItemByRoute, menuGroups, menuItems } from '@/router/menu'
import type { MenuLeaf } from '@/router/types'

const route = useRoute()
const router = useRouter()
const appShellRef = ref<HTMLElement | null>(null)
const menuRenderKey = ref(0)
const openedGroupIds = ref(menuGroups.filter((group) => group.expanded).map((group) => group.id))
const sidebarRatio = ref(readSidebarRatio())
const isResizing = ref(false)

const totalMenuItems = computed(() => menuItems.length)
const allExpanded = computed(() => openedGroupIds.value.length === menuGroups.length)
const currentMenuItem = computed(() => findMenuItemByRoute(route.path))
const sidebarStyle = computed(() => ({ width: `${Math.round(sidebarRatio.value * 1000) / 10}%` }))

function clampRatio(value: number) {
  return Math.min(Math.max(value, 0.18), 0.36)
}

function readSidebarRatio() {
  if (typeof window === 'undefined') {
    return 0.2
  }

  const rawValue = window.localStorage.getItem(SIDEBAR_RATIO_STORAGE_KEY)
  const parsedValue = Number(rawValue)

  return Number.isFinite(parsedValue) ? clampRatio(parsedValue) : 0.2
}

function persistSidebarRatio(value: number) {
  if (typeof window === 'undefined') {
    return
  }

  window.localStorage.setItem(SIDEBAR_RATIO_STORAGE_KEY, String(value))
}

function navigateToItem(item: MenuLeaf) {
  if (item.route === route.path) {
    return
  }

  void router.push(item.route)
}

function handleMenuOpen(index: string) {
  if (!openedGroupIds.value.includes(index)) {
    openedGroupIds.value = [...openedGroupIds.value, index]
  }
}

function handleMenuClose(index: string) {
  openedGroupIds.value = openedGroupIds.value.filter((item) => item !== index)
}

function toggleAllMenus() {
  openedGroupIds.value = allExpanded.value ? [] : menuGroups.map((group) => group.id)
  menuRenderKey.value += 1
}

function updateSidebarRatio(clientX: number) {
  const rect = appShellRef.value?.getBoundingClientRect()
  if (!rect) {
    return
  }

  const nextRatio = clampRatio((clientX - rect.left) / rect.width)
  sidebarRatio.value = nextRatio
  persistSidebarRatio(nextRatio)
}

function handlePointerMove(event: PointerEvent) {
  if (!isResizing.value) {
    return
  }

  updateSidebarRatio(event.clientX)
}

function stopResize() {
  if (!isResizing.value) {
    return
  }

  isResizing.value = false
  window.removeEventListener('pointermove', handlePointerMove)
  window.removeEventListener('pointerup', stopResize)
  document.body.classList.remove('is-resizing')
}

function startResize(event: PointerEvent) {
  event.preventDefault()
  isResizing.value = true
  updateSidebarRatio(event.clientX)
  window.addEventListener('pointermove', handlePointerMove)
  window.addEventListener('pointerup', stopResize)
  document.body.classList.add('is-resizing')
}

onBeforeUnmount(() => {
  stopResize()
})
</script>

<template>
  <div ref="appShellRef" class="app-shell">
    <aside class="sidebar-panel" :style="sidebarStyle">
      <div class="brand-block">
        <p class="eyebrow">BEC Listening Lab</p>
        <h1>BEC 学习工具箱</h1>
      </div>

      <div class="menu-wrapper">
        <div class="menu-heading">
          <div>
            <span>资源与工具</span>
            <p class="menu-subtitle">当前页面：{{ currentMenuItem?.title ?? '未匹配到菜单' }}</p>
          </div>
          <div class="menu-toolbar">
            <el-tag size="small" type="info">{{ totalMenuItems }} 项</el-tag>
            <el-button text @click="toggleAllMenus">{{ allExpanded ? '全部折叠' : '全部展开' }}</el-button>
          </div>
        </div>

        <el-scrollbar class="menu-scrollbar">
          <el-menu
            :key="menuRenderKey"
            :default-active="route.path"
            :default-openeds="openedGroupIds"
            class="resource-menu"
            @open="handleMenuOpen"
            @close="handleMenuClose"
          >
            <el-sub-menu v-for="group in menuGroups" :key="group.id" :index="group.id">
              <template #title>
                <div class="category-title">
                  <span>{{ group.title }}</span>
                  <small>{{ group.children.length }} 项</small>
                </div>
              </template>

              <el-menu-item v-for="item in group.children" :key="item.id" :index="item.route" @click="navigateToItem(item)">
                <el-tooltip :content="item.title" placement="right">
                  <div class="audio-item-line">
                    <span class="audio-name">{{ item.title }}</span>
                    <span class="menu-badge">{{ item.type === 'audio' ? '音频' : '工具' }}</span>
                  </div>
                </el-tooltip>
              </el-menu-item>
            </el-sub-menu>
          </el-menu>
        </el-scrollbar>
      </div>
    </aside>

    <div class="resize-handle" @pointerdown="startResize">
      <span />
    </div>

    <main class="content-panel">
      <router-view />
    </main>
  </div>
</template>
