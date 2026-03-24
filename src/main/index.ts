import { app, BrowserWindow, ipcMain, Tray, Menu, nativeImage, shell, dialog } from 'electron'
import { join } from 'path'
import { is } from '@electron-toolkit/utils'
import { processFiles } from './watcher'
import { getAllEntries, getEntry, deleteEntry, updateEntryContent, updateEntryDate, getEntryRevisions } from './storage'
import { generateInsights, chatWithTherapist, analyzeSelection, scoreEntries } from './api'
import Store from 'electron-store'

const store = new Store()

let mainWindow: BrowserWindow | null = null
let tray: Tray | null = null
let isQuitting = false

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1100,
    height: 750,
    minWidth: 800,
    minHeight: 600,
    show: false,
    titleBarStyle: 'hiddenInset',
    vibrancy: 'under-window',
    visualEffectState: 'active',
    backgroundColor: '#00000000',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow?.show()
  })

  mainWindow.on('close', (e) => {
    if (!isQuitting) {
      e.preventDefault()
      mainWindow?.hide()
    }
  })

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

function createTray(): void {
  const icon = nativeImage.createFromPath(join(__dirname, '../../resources/tray-icon.png'))
  tray = new Tray(icon.resize({ width: 18, height: 18 }))

  const menu = Menu.buildFromTemplate([
    {
      label: 'Open Thoughts',
      click: () => {
        mainWindow?.show()
        mainWindow?.focus()
      }
    },
    { type: 'separator' },
    {
      label: 'Open Journal Folder',
      click: () => shell.openPath(getJournalDir())
    },
    { type: 'separator' },
    {
      label: 'Quit',
      click: () => {
        app.quit()
      }
    }
  ])

  tray.setContextMenu(menu)
  tray.setToolTip('Thoughts')
  tray.on('click', () => {
    if (mainWindow?.isVisible()) {
      mainWindow.hide()
    } else {
      mainWindow?.show()
      mainWindow?.focus()
    }
  })
}

function getJournalDir(): string {
  const customDir = store.get('journalDir') as string
  return customDir || join(app.getPath('home'), 'thoughts', 'entries')
}

// IPC handlers
ipcMain.handle('get-entries', async () => {
  return getAllEntries(getJournalDir())
})

ipcMain.handle('get-entry', async (_, filename: string) => {
  return getEntry(getJournalDir(), filename)
})

ipcMain.handle('create-entry', async (_, entry: { date: string; subject: string; mood: string; content: string }) => {
  return saveEntry(getJournalDir(), entry)
})

ipcMain.handle('get-insights', async (_, period: string) => {
  const apiKey = store.get('anthropicApiKey') as string
  if (!apiKey) return { error: 'No API key configured' }
  const entries = getAllEntries(getJournalDir())
  return generateInsights(apiKey, entries, period)
})

ipcMain.handle('get-settings', async () => {
  return {
    apiKey: store.get('anthropicApiKey') ? '••••••••' : '',
    journalDir: getJournalDir(),
    watchDir: store.get('watchDir') || join(app.getPath('home'), 'Downloads')
  }
})

ipcMain.handle('save-settings', async (_, settings: { apiKey?: string; journalDir?: string; watchDir?: string }) => {
  if (settings.apiKey && !settings.apiKey.startsWith('•')) {
    store.set('anthropicApiKey', settings.apiKey)
  }
  if (settings.journalDir) store.set('journalDir', settings.journalDir)
  if (settings.watchDir) store.set('watchDir', settings.watchDir)
  return true
})

ipcMain.handle('select-and-process', async () => {
  const apiKey = store.get('anthropicApiKey') as string
  if (!apiKey) return { error: 'No API key configured' }

  const defaultPath = store.get('watchDir') as string || join(app.getPath('home'), 'Downloads')
  const result = await dialog.showOpenDialog(mainWindow!, {
    title: 'Select Journal Photos',
    defaultPath,
    buttonLabel: 'Process',
    filters: [{ name: 'Images', extensions: ['heic', 'heif', 'jpg', 'jpeg', 'png', 'HEIC', 'HEIF'] }],
    properties: ['openFile', 'multiSelections']
  })

  if (result.canceled || result.filePaths.length === 0) return { canceled: true }

  return processFiles(result.filePaths, getJournalDir(), apiKey, () => {
    mainWindow?.webContents.send('entry-added')
  })
})

ipcMain.handle('delete-entry', async (_, filename: string) => {
  return deleteEntry(getJournalDir(), filename)
})

ipcMain.handle('update-entry-content', async (_, filename: string, content: string, subject?: string) => {
  return updateEntryContent(getJournalDir(), filename, content, subject)
})

ipcMain.handle('update-entry-date', async (_, filename: string, newDate: string) => {
  return updateEntryDate(getJournalDir(), filename, newDate)
})

ipcMain.handle('get-entry-revisions', async (_, filename: string) => {
  return getEntryRevisions(getJournalDir(), filename)
})

ipcMain.handle('score-entries', async (_, filenames: string[]) => {
  const apiKey = store.get('anthropicApiKey') as string
  if (!apiKey) return { error: 'No API key configured' }
  try {
    const allEntries = getAllEntries(getJournalDir())
    const toScore = filenames.length > 0
      ? allEntries.filter(e => filenames.includes(e.filename))
      : allEntries
    const scores = await scoreEntries(apiKey, toScore)
    return { scores }
  } catch (err: any) {
    return { error: err.message }
  }
})

ipcMain.handle('analyze-selection', async (_, selectedText: string, entry: { date: string; subject: string; mood: string; content: string }) => {
  const apiKey = store.get('anthropicApiKey') as string
  if (!apiKey) return { error: 'No API key configured' }
  try {
    const entries = getAllEntries(getJournalDir())
    const analysis = await analyzeSelection(apiKey, selectedText, entry, entries)
    return { analysis }
  } catch (err: any) {
    return { error: err.message }
  }
})

ipcMain.handle('chat-message', async (_, messages: Array<{ role: 'user' | 'assistant'; content: string }>) => {
  const apiKey = store.get('anthropicApiKey') as string
  if (!apiKey) return { error: 'No API key configured' }
  const entries = getAllEntries(getJournalDir())
  try {
    await chatWithTherapist(apiKey, entries, messages, (token) => {
      mainWindow?.webContents.send('chat-token', token)
    })
    mainWindow?.webContents.send('chat-done')
  } catch (err: any) {
    return { error: err.message }
  }
})

ipcMain.handle('get-api-key', async () => {
  return store.get('anthropicApiKey') as string || ''
})

app.whenReady().then(() => {
  createWindow()
  createTray()
})

app.on('activate', () => {
  // Clicked dock icon — show window if it exists, create if not
  if (mainWindow === null) {
    createWindow()
  } else {
    mainWindow.show()
    mainWindow.focus()
  }
})

app.on('before-quit', () => {
  isQuitting = true
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
