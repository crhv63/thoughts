import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync, unlinkSync, renameSync } from 'fs'
import { join } from 'path'
import matter from 'gray-matter'

export interface Revision {
  timestamp: string   // ISO string
  content: string
}

export interface JournalEntry {
  filename: string
  date: string
  subject: string
  mood: string
  content: string
  imagePath?: string
}

export function ensureJournalDir(dir: string): void {
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true })
  }
}

export function getAllEntries(dir: string): JournalEntry[] {
  ensureJournalDir(dir)
  const files = readdirSync(dir).filter(f => f.endsWith('.md')).sort().reverse()
  return files.map(filename => {
    const raw = readFileSync(join(dir, filename), 'utf-8')
    const { data, content } = matter(raw)
    return {
      filename,
      date: data.date || filename.replace('.md', ''),
      subject: data.subject || 'Untitled',
      mood: data.mood || 'Neutral',
      content: content.trim(),
      imagePath: data.imagePath
    }
  })
}

export function getEntry(dir: string, filename: string): JournalEntry | null {
  const path = join(dir, filename)
  if (!existsSync(path)) return null
  const raw = readFileSync(path, 'utf-8')
  const { data, content } = matter(raw)
  return {
    filename,
    date: data.date || filename.replace('.md', ''),
    subject: data.subject || 'Untitled',
    mood: data.mood || 'Neutral',
    content: content.trim(),
    imagePath: data.imagePath
  }
}

export function deleteEntry(dir: string, filename: string): boolean {
  const path = join(dir, filename)
  if (!existsSync(path)) return false
  unlinkSync(path)
  return true
}

function revisionsDir(dir: string, filename: string): string {
  return join(dir, '.revisions', filename.replace('.md', ''))
}

function archiveRevision(dir: string, filename: string): void {
  const path = join(dir, filename)
  if (!existsSync(path)) return
  const revDir = revisionsDir(dir, filename)
  mkdirSync(revDir, { recursive: true })
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-')
  const raw = readFileSync(path, 'utf-8')
  const { content } = matter(raw)
  writeFileSync(join(revDir, `${timestamp}.md`), content.trim(), 'utf-8')
}

export function updateEntryContent(dir: string, filename: string, newContent: string, newSubject?: string): boolean {
  const path = join(dir, filename)
  if (!existsSync(path)) return false
  archiveRevision(dir, filename)
  const raw = readFileSync(path, 'utf-8')
  const { data } = matter(raw)
  data.edited = new Date().toISOString()
  if (newSubject !== undefined) data.subject = newSubject
  const updated = matter.stringify(newContent, data)
  writeFileSync(path, updated, 'utf-8')
  return true
}

export function updateEntryDate(dir: string, filename: string, newDate: string): string | null {
  const path = join(dir, filename)
  if (!existsSync(path)) return null
  const raw = readFileSync(path, 'utf-8')
  const { data, content } = matter(raw)
  data.date = newDate
  const updated = matter.stringify(content, data)
  const newFilename = `${newDate}.md`
  const newPath = join(dir, newFilename)
  writeFileSync(path, updated, 'utf-8')
  if (newFilename !== filename) {
    renameSync(path, newPath)
    // Move revisions folder if it exists
    const oldRevDir = revisionsDir(dir, filename)
    const newRevDir = revisionsDir(dir, newFilename)
    if (existsSync(oldRevDir)) renameSync(oldRevDir, newRevDir)
  }
  return newFilename
}

export function getEntryRevisions(dir: string, filename: string): Revision[] {
  const revDir = revisionsDir(dir, filename)
  if (!existsSync(revDir)) return []
  return readdirSync(revDir)
    .filter(f => f.endsWith('.md'))
    .sort()
    .reverse()
    .map(f => ({
      timestamp: f.replace('.md', '').replace(/T/, 'T').replace(/-(\d{2})-(\d{2})-(\d{3})Z$/, ':$1:$2.$3Z').replace(/^(\d{4})-(\d{2})-(\d{2})T/, '$1-$2-$3T'),
      content: readFileSync(join(revDir, f), 'utf-8')
    }))
}

export function saveEntry(dir: string, entry: Omit<JournalEntry, 'filename'>): string {
  ensureJournalDir(dir)
  const filename = `${entry.date}.md`
  const path = join(dir, filename)

  // If file exists, append with separator
  if (existsSync(path)) {
    const existing = readFileSync(path, 'utf-8')
    const appended = existing + '\n\n---\n\n' + entry.content
    writeFileSync(path, appended, 'utf-8')
    return filename
  }

  const frontmatter = matter.stringify(entry.content, {
    date: entry.date,
    subject: entry.subject,
    mood: entry.mood,
    ...(entry.imagePath ? { imagePath: entry.imagePath } : {})
  })
  writeFileSync(path, frontmatter, 'utf-8')
  return filename
}
