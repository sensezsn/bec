export interface BaseMenuItem {
  id: string
  title: string
  type: 'audio' | 'function'
  route: string
  description?: string
}

export interface AudioMenuItem extends BaseMenuItem {
  type: 'audio'
  fileName: string
  audioSrc: string
  categoryId: string
  categoryTitle: string
}

export interface FunctionMenuItem extends BaseMenuItem {
  type: 'function'
}

export type MenuLeaf = AudioMenuItem | FunctionMenuItem

export interface MenuGroup {
  id: string
  title: string
  type: 'group'
  expanded: boolean
  children: MenuLeaf[]
}

export interface MenuPayload {
  version?: string
  generatedAt?: string
  menus: MenuGroup[]
}
