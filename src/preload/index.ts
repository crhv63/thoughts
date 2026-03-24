import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('api', {
  getEntries: () => ipcRenderer.invoke('get-entries'),
  getEntry: (filename: string) => ipcRenderer.invoke('get-entry', filename),
  getInsights: (period: string) => ipcRenderer.invoke('get-insights', period),
  getSettings: () => ipcRenderer.invoke('get-settings'),
  saveSettings: (settings: object) => ipcRenderer.invoke('save-settings', settings),
  getApiKey: () => ipcRenderer.invoke('get-api-key'),
  selectAndProcess: () => ipcRenderer.invoke('select-and-process'),
  createEntry: (entry: object) => ipcRenderer.invoke('create-entry', entry),
  deleteEntry: (filename: string) => ipcRenderer.invoke('delete-entry', filename),
  updateEntryContent: (filename: string, content: string, subject?: string) => ipcRenderer.invoke('update-entry-content', filename, content, subject),
  updateEntryDate: (filename: string, newDate: string) => ipcRenderer.invoke('update-entry-date', filename, newDate),
  getEntryRevisions: (filename: string) => ipcRenderer.invoke('get-entry-revisions', filename),
  onEntryAdded: (cb: () => void) => {
    ipcRenderer.on('entry-added', cb)
    return () => ipcRenderer.removeListener('entry-added', cb)
  },
  scoreEntries: (filenames: string[]) => ipcRenderer.invoke('score-entries', filenames),
  analyzeSelection: (text: string, entry: object) => ipcRenderer.invoke('analyze-selection', text, entry),
  chatMessage: (messages: object[]) => ipcRenderer.invoke('chat-message', messages),
  onChatToken: (cb: (token: string) => void) => {
    const wrapped = (_: unknown, token: string) => cb(token)
    ipcRenderer.on('chat-token', wrapped)
    return () => ipcRenderer.removeListener('chat-token', wrapped)
  },
  onChatDone: (cb: () => void) => {
    ipcRenderer.once('chat-done', cb)
    return () => ipcRenderer.removeListener('chat-done', cb)
  }
})
