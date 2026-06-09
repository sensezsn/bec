import fileData from './file.json'
import functionData from './function.json'
import type { AudioMenuItem, MenuGroup, MenuLeaf, MenuPayload } from './types'
import { LAST_ROUTE_STORAGE_KEY } from '@/constants/storage'

const fileMenus = (fileData as MenuPayload).menus ?? []
const functionMenus = (functionData as MenuPayload).menus ?? []

export const menuGroups: MenuGroup[] = [...fileMenus, ...functionMenus]

export const menuItems: MenuLeaf[] = menuGroups.flatMap((group) => group.children)

export const audioItems: AudioMenuItem[] = menuItems.filter((item): item is AudioMenuItem => item.type === 'audio')

export const findAudioById = (audioId: string) => audioItems.find((item) => item.id === audioId) ?? null

export const findMenuItemByRoute = (route: string) => menuItems.find((item) => item.route === route) ?? null

export const getDefaultRoute = () => audioItems[0]?.route ?? menuItems[0]?.route ?? '/transfer-pdf'

export const getStoredRoute = () => {
  if (typeof window === 'undefined') {
    return null
  }

  const route = window.localStorage.getItem(LAST_ROUTE_STORAGE_KEY)
  if (!route) {
    return null
  }

  return findMenuItemByRoute(route)?.route ?? null
}
