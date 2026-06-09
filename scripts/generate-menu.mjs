import { promises as fs } from 'node:fs'
import path from 'node:path'

const rootDir = process.cwd()
const staticsDir = path.join(rootDir, 'statics')
const routerDir = path.join(rootDir, 'src', 'router')
const outputFile = path.join(routerDir, 'file.json')
const supportedExtensions = new Set(['.mp3', '.wav', '.m4a', '.ogg'])

const isNumericSegment = (value) => {
  const match = value.match(/\d+/)
  return match ? Number.parseInt(match[0], 10) : Number.POSITIVE_INFINITY
}

const compareByName = (left, right) => {
  const leftNumber = isNumericSegment(left)
  const rightNumber = isNumericSegment(right)

  if (leftNumber !== rightNumber) {
    return leftNumber - rightNumber
  }

  return left.localeCompare(right, 'zh-Hans-CN', { numeric: true, sensitivity: 'base' })
}

const toAudioPath = (folderName, fileName) => {
  const segments = [folderName, fileName].map((segment) => encodeURIComponent(segment))
  return `/${segments.join('/')}`
}

const toAudioRoute = (audioId) => `/listen/${audioId}`

const buildMenu = async () => {
  const entries = await fs.readdir(staticsDir, { withFileTypes: true })
  const directories = entries
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort(compareByName)

  const menus = []
  let audioCounter = 1

  await fs.mkdir(routerDir, { recursive: true })

  for (const [index, folderName] of directories.entries()) {
    const folderPath = path.join(staticsDir, folderName)
    const fileEntries = await fs.readdir(folderPath, { withFileTypes: true })
    const audioFiles = fileEntries
      .filter((entry) => entry.isFile() && supportedExtensions.has(path.extname(entry.name).toLowerCase()))
      .map((entry) => entry.name)
      .sort(compareByName)

    menus.push({
      id: `category-${String(index + 1).padStart(2, '0')}`,
      title: folderName,
      type: 'group',
      expanded: true,
      children: audioFiles.map((fileName) => {
        const audioId = `audio-${String(audioCounter++).padStart(3, '0')}`

        return {
          id: audioId,
          title: path.parse(fileName).name,
          fileName,
          type: 'audio',
          route: toAudioRoute(audioId),
          audioSrc: toAudioPath(folderName, fileName),
          categoryId: `category-${String(index + 1).padStart(2, '0')}`,
          categoryTitle: folderName,
        }
      }),
    })
  }

  const payload = {
    version: '1.0.0',
    generatedAt: new Date().toISOString(),
    menus,
  }

  await fs.writeFile(outputFile, `${JSON.stringify(payload, null, 2)}\n`, 'utf8')
  console.log(`Generated file.json with ${menus.length} categories.`)
}

buildMenu().catch((error) => {
  console.error('Failed to generate menu.json')
  console.error(error)
  process.exitCode = 1
})
