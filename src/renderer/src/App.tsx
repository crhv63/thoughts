import { useState, useEffect, useCallback } from 'react'
import Sidebar from './components/Sidebar'
import EntryView from './components/EntryView'
import ExploreTab from './components/ExploreTab'
import InsightsTab from './components/InsightsTab'
import ChatTab from './components/ChatTab'
import SettingsPanel from './components/SettingsPanel'
import NewEntryView from './components/NewEntryView'

export type Tab = 'entries' | 'explore' | 'insights' | 'chat'

export interface Entry {
  filename: string
  date: string
  subject: string
  mood: string
  content: string
  imagePath?: string
}

declare global {
  interface Window {
    api: {
      getEntries: () => Promise<Entry[]>
      getEntry: (filename: string) => Promise<Entry | null>
      getInsights: (period: string) => Promise<object>
      getSettings: () => Promise<object>
      saveSettings: (s: object) => Promise<boolean>
      getApiKey: () => Promise<string>
      processExisting: () => Promise<{ processed: number; errors: string[]; error?: string }>
      onEntryAdded: (cb: () => void) => () => void
    }
  }
}

export default function App() {
  const [tab, setTab] = useState<Tab>('entries')
  const [entries, setEntries] = useState<Entry[]>([])
  const [selectedEntry, setSelectedEntry] = useState<Entry | null>(null)
  const [search, setSearch] = useState('')
  const [showSettings, setShowSettings] = useState(false)
  const [showNewEntry, setShowNewEntry] = useState(false)
  const [hasApiKey, setHasApiKey] = useState(false)
  const [chatSeed, setChatSeed] = useState<Array<{ role: 'user' | 'assistant'; content: string }> | undefined>(undefined)
  const [insightsFocus, setInsightsFocus] = useState<Entry | null>(null)

  const loadEntries = useCallback(async () => {
    const data = await window.api.getEntries()
    setEntries(data)
    if (data.length > 0 && !selectedEntry) {
      setSelectedEntry(data[0])
    }
  }, [selectedEntry])

  useEffect(() => {
    loadEntries()
    window.api.getApiKey().then(k => setHasApiKey(!!k))
    const unsub = window.api.onEntryAdded(() => loadEntries())
    return unsub
  }, [])

  const filteredEntries = entries.filter(e =>
    !search ||
    e.subject.toLowerCase().includes(search.toLowerCase()) ||
    e.mood.toLowerCase().includes(search.toLowerCase()) ||
    e.content.toLowerCase().includes(search.toLowerCase())
  )

  if (showSettings) {
    return (
      <div className="app">
        <div className="sidebar">
          <div className="titlebar">
            <span className="sidebar-logo">Thoughts</span>
          </div>
        </div>
        <div className="main">
          <SettingsPanel onClose={() => {
            setShowSettings(false)
            window.api.getApiKey().then(k => setHasApiKey(!!k))
          }} />
        </div>
      </div>
    )
  }

  return (
    <div className="app">
      <Sidebar
        entries={filteredEntries}
        selected={selectedEntry}
        onSelect={setSelectedEntry}
        tab={tab}
        onTabChange={(t) => { setTab(t); setSelectedEntry(null) }}
        search={search}
        onSearch={setSearch}
        onSettings={() => setShowSettings(true)}
        onEntriesReload={loadEntries}
        onNewEntry={() => { setShowNewEntry(true); setTab('entries') }}
      />
      <div className="main">
        <div className="titlebar" style={{ justifyContent: 'flex-end', paddingRight: 16 }}>
          {!hasApiKey && (
            <span style={{ fontSize: 12, color: '#ff9f0a', marginRight: 'auto', marginLeft: 16 }}>
              ⚠ Add your API key in Settings to enable photo processing
            </span>
          )}
        </div>
        <div className="main-content">
          {tab === 'entries' && (
            showNewEntry
              ? <NewEntryView
                  onSaved={async (filename) => {
                    setShowNewEntry(false)
                    await loadEntries()
                    const created = await window.api.getEntry(filename)
                    if (created) setSelectedEntry(created)
                  }}
                  onCancel={() => setShowNewEntry(false)}
                />
              : selectedEntry
                ? <EntryView entry={selectedEntry} search={search}
                    onContinueInChat={(msgs) => { setChatSeed(msgs); setTab('chat') }}
                    onViewInsights={(e) => { setInsightsFocus(e); setTab('insights') }}
                    onSaved={async () => {
                    await loadEntries()
                    const updated = await window.api.getEntry(selectedEntry.filename)
                    if (updated) setSelectedEntry(updated)
                  }} />
                : <div className="empty-state">
                    <div className="empty-icon">📔</div>
                    <div className="empty-title">No entries yet</div>
                    <div className="empty-sub">AirDrop a photo of your handwritten journal to your Mac to get started.</div>
                  </div>
          )}
          {tab === 'explore' && (
            <ExploreTab entries={filteredEntries} onSelect={(e) => { setTab('entries'); setSelectedEntry(e) }} />
          )}
          {tab === 'insights' && (
            <InsightsTab entries={entries} hasApiKey={hasApiKey} focusedEntry={insightsFocus} onClearFocus={() => setInsightsFocus(null)} />
          )}
          {tab === 'chat' && (
            <ChatTab hasApiKey={hasApiKey} seedMessages={chatSeed} onSeedConsumed={() => setChatSeed(undefined)} />
          )}
        </div>
      </div>
    </div>
  )
}
