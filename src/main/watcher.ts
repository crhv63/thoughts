import chokidar, { FSWatcher } from 'chokidar'
import { join, extname, basename } from 'path'
import { existsSync, mkdirSync } from 'fs'
import { execFile } from 'child_process'
import { promisify } from 'util'
import { ocrHandwriting } from './api'
import { saveEntry } from './storage'

const execFileAsync = promisify(execFile)

let watcher: FSWatcher | null = null
let currentApiKey = ''
let currentJournalDir = ''
let onEntryAddedCb: (() => void) | null = null

const SUPPORTED = ['.heic', '.heif', '.jpg', '.jpeg', '.png']

export function startWatcher(
  watchDir: string,
  journalDir: string,
  apiKey: string,
  onEntryAdded: () => void
): void {
  if (!existsSync(watchDir)) return

  currentApiKey = apiKey
  currentJournalDir = journalDir
  onEntryAddedCb = onEntryAdded

  watcher = chokidar.watch(watchDir, {
    ignored: /(^|[\/\\])\../,
    persistent: true,
    ignoreInitial: true,
    awaitWriteFinish: { stabilityThreshold: 2000, pollInterval: 500 }
  })

  watcher.on('add', async (filePath) => {
    const ext = extname(filePath).toLowerCase()
    if (!SUPPORTED.includes(ext)) return
    if (!currentApiKey) {
      console.log(`[Thoughts] No API key yet — skipping ${filePath}`)
      return
    }
    console.log(`[Thoughts] New image detected: ${filePath}`)
    try {
      await processImage(filePath, currentJournalDir, currentApiKey, onEntryAdded)
    } catch (err) {
      console.error('[Thoughts] Error processing image:', err)
    }
  })

  console.log(`[Thoughts] Watching ${watchDir} for journal photos`)
}

export function updateApiKey(apiKey: string): void {
  currentApiKey = apiKey
}

/** Process a specific list of image file paths, in filename-ascending order (IMG_5208 before 5209) */
export async function processFiles(
  filePaths: string[],
  journalDir: string,
  apiKey: string,
  onEntryAdded: () => void
): Promise<{ processed: number; errors: string[] }> {
  if (filePaths.length === 0) return { processed: 0, errors: [] }

  // Sort by filename ascending — lower number = taken first
  const files = [...filePaths].sort((a, b) =>
    basename(a).localeCompare(basename(b), undefined, { numeric: true })
  )

  if (files.length === 0) return { processed: 0, errors: [] }

  // Convert all to JPEG first
  const imagesDir = join(journalDir, '..', 'images')
  mkdirSync(imagesDir, { recursive: true })
  const today = new Date().toISOString().split('T')[0]

  const converted: string[] = []
  const errors: string[] = []
  for (const file of files) {
    const src = file  // already a full path
    const dest = join(imagesDir, `${today}-${basename(file)}.jpg`)
    try {
      await execFileAsync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '90', src, '--out', dest])
      converted.push(dest)
    } catch (err: any) {
      errors.push(`${file}: ${err.message}`)
    }
  }

  if (converted.length === 0) return { processed: 0, errors }

  // OCR all pages
  const results = await Promise.all(
    converted.map(async (path) => {
      try {
        return { path, result: await ocrHandwriting(apiKey, path), error: null }
      } catch (err: any) {
        errors.push(`${basename(path)}: ${err.message}`)
        return null
      }
    })
  )
  const pages = results.filter((r): r is NonNullable<typeof r> => r !== null)
  if (pages.length === 0) return { processed: 0, errors }

  // Use the written date if found on any page (prefer first page), otherwise today
  const entryDate = pages.find(p => p.result.writtenDate)?.result.writtenDate || today
  const subject = pages[0].result.subject
  const mood = pages[0].result.mood
  const content = pages.map(p => p.result.transcription).join('\n\n---\n\n')

  saveEntry(journalDir, { date: entryDate, subject, mood, content, imagePath: pages[0].path })
  onEntryAdded()
  console.log(`[Thoughts] Entry saved: ${entryDate} — ${subject} (${pages.length} page${pages.length > 1 ? 's' : ''})`)

  return { processed: pages.length, errors }
}

export function stopWatcher(): void {
  watcher?.close()
  watcher = null
}

async function processImage(
  imagePath: string,
  journalDir: string,
  apiKey: string,
  onEntryAdded: () => void
): Promise<void> {
  // Convert HEIC/HEIF to JPEG for Claude API
  const imagesDir = join(journalDir, '..', 'images')
  mkdirSync(imagesDir, { recursive: true })

  const date = new Date().toISOString().split('T')[0]
  const destPath = join(imagesDir, `${date}-${basename(imagePath)}.jpg`)

  // Use macOS sips for HEIC/HEIF — handles all iPhone compression variants
  await execFileAsync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '90', imagePath, '--out', destPath])

  // Send to Claude for OCR
  const result = await ocrHandwriting(apiKey, destPath)

  // Save as markdown entry
  saveEntry(journalDir, {
    date,
    subject: result.subject,
    mood: result.mood,
    content: result.transcription,
    imagePath: destPath
  })

  onEntryAdded()
  console.log(`[Thoughts] Entry saved: ${date} — ${result.subject}`)
}
