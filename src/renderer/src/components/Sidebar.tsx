import { useState } from 'react'
import type { Entry, Tab } from '../App'

interface Props {
  entries: Entry[]
  selected: Entry | null
  onSelect: (e: Entry) => void
  tab: Tab
  onTabChange: (t: Tab) => void
  search: string
  onSearch: (s: string) => void
  onSettings: () => void
  onEntriesReload: () => void
  onNewEntry: () => void
}

function groupByMonth(entries: Entry[]): Record<string, Entry[]> {
  const groups: Record<string, Entry[]> = {}
  for (const entry of entries) {
    const [year, month] = entry.date.split('-')
    const key = `${year}-${month}`
    if (!groups[key]) groups[key] = []
    groups[key].push(entry)
  }
  return groups
}

function formatMonthKey(key: string): string {
  const [year, month] = key.split('-')
  const date = new Date(parseInt(year), parseInt(month) - 1, 1)
  return date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
}

function formatDate(dateStr: string): string {
  const [year, month, day] = dateStr.split('-').map(Number)
  const date = new Date(year, month - 1, day)
  return date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
}

export default function Sidebar({ entries, selected, onSelect, tab, onTabChange, search, onSearch, onSettings, onEntriesReload, onNewEntry }: Props) {
  const groups = groupByMonth(entries)
  const monthKeys = Object.keys(groups).sort().reverse()
  const [processing, setProcessing] = useState(false)
  const [processMsg, setProcessMsg] = useState<string | null>(null)
  const [ctxMenu, setCtxMenu] = useState<{ x: number; y: number; filename: string } | null>(null)
  const [editingDate, setEditingDate] = useState<{ filename: string; value: string } | null>(null)

  const handleContextMenu = (e: React.MouseEvent, filename: string) => {
    e.preventDefault()
    setCtxMenu({ x: e.clientX, y: e.clientY, filename })
  }

  const handleDelete = async () => {
    if (!ctxMenu) return
    await (window.api as any).deleteEntry(ctxMenu.filename)
    setCtxMenu(null)
    onEntriesReload()
  }

  const handleEditDate = () => {
    if (!ctxMenu) return
    const currentDate = ctxMenu.filename.replace('.md', '')
    setEditingDate({ filename: ctxMenu.filename, value: currentDate })
    setCtxMenu(null)
  }

  const handleSaveDate = async () => {
    if (!editingDate) return
    await (window.api as any).updateEntryDate(editingDate.filename, editingDate.value)
    setEditingDate(null)
    onEntriesReload()
  }

  const handleProcess = async () => {
    setProcessing(true)
    setProcessMsg(null)
    const result = await (window.api as any).selectAndProcess()
    setProcessing(false)
    if (!result || result.canceled) return
    if (result.error) {
      setProcessMsg(result.error)
    } else {
      setProcessMsg(`${result.processed} photo${result.processed !== 1 ? 's' : ''} processed`)
      if (result.processed > 0) onEntriesReload()
    }
    setTimeout(() => setProcessMsg(null), 4000)
  }

  return (
    <div className="sidebar">
      <div className="titlebar">
        <span className="sidebar-logo">Thoughts</span>
        <button className="settings-gear" onClick={onSettings} title="Settings">⚙</button>
      </div>

      <div className="sidebar-header">
        <div className="sidebar-nav">
          <button className={`nav-btn ${tab === 'entries' ? 'active' : ''}`} onClick={() => onTabChange('entries')}>Entries</button>
          <button className={`nav-btn ${tab === 'explore' ? 'active' : ''}`} onClick={() => onTabChange('explore')}>Explore</button>
          <button className={`nav-btn ${tab === 'insights' ? 'active' : ''}`} onClick={() => onTabChange('insights')}>Insights</button>
          <button className={`nav-btn ${tab === 'chat' ? 'active' : ''}`} onClick={() => onTabChange('chat')}>Chat</button>
        </div>
        <button
          onClick={handleProcess}
          disabled={processing}
          style={{
            width: '100%',
            padding: '8px 12px',
            marginTop: 4,
            background: processing ? 'var(--surface)' : 'var(--accent-soft)',
            border: '1px solid',
            borderColor: processing ? 'var(--border)' : 'rgba(191,90,242,0.3)',
            borderRadius: 'var(--radius-sm)',
            color: processing ? 'var(--text-secondary)' : 'var(--accent)',
            fontSize: 13,
            fontWeight: 600,
            cursor: processing ? 'default' : 'pointer',
            transition: 'all 0.15s',
            WebkitAppRegion: 'no-drag'
          } as React.CSSProperties}
        >
          {processing ? 'Processing…' : '⊕ Process New Photos'}
        </button>
        {processMsg && (
          <div style={{ fontSize: 12, color: processMsg.includes('error') || processMsg.includes('low') ? '#ff453a' : '#30d158', padding: '6px 4px 0', textAlign: 'center' }}>
            {processMsg}
          </div>
        )}
        <button
          onClick={onNewEntry}
          style={{
            width: '100%',
            padding: '8px 12px',
            marginTop: 6,
            background: 'transparent',
            border: '1px solid var(--border)',
            borderRadius: 'var(--radius-sm)',
            color: 'var(--text-secondary)',
            fontSize: 13,
            fontWeight: 600,
            cursor: 'pointer',
            transition: 'all 0.15s',
            WebkitAppRegion: 'no-drag'
          } as React.CSSProperties}
          onMouseEnter={e => { e.currentTarget.style.background = 'var(--surface-hover)'; e.currentTarget.style.color = 'var(--text)' }}
          onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'var(--text-secondary)' }}
        >
          ✎ Add Entry
        </button>
      </div>

      <div className="search-box">
        <span className="search-icon">⌕</span>
        <input
          type="text"
          placeholder="Search entries..."
          value={search}
          onChange={e => onSearch(e.target.value)}
        />
      </div>

      <div className="entries-list">
        {entries.length === 0 && (
          <div style={{ padding: '16px', color: 'var(--text-secondary)', fontSize: 13, textAlign: 'center' }}>
            No entries yet
          </div>
        )}
        {monthKeys.map(key => (
          <div key={key} className="month-group">
            <div className="month-label">{formatMonthKey(key)}</div>
            {groups[key].map(entry => (
              <div
                key={entry.filename}
                className={`entry-item ${selected?.filename === entry.filename ? 'selected' : ''}`}
                onClick={() => { onTabChange('entries'); onSelect(entry) }}
                onContextMenu={(e) => handleContextMenu(e, entry.filename)}
              >
                <div className="entry-item-date">{formatDate(entry.date)}</div>
                <div className="entry-item-subject">{entry.subject}</div>
                <span className="mood-badge">{entry.mood}</span>
              </div>
            ))}
          </div>
        ))}
      </div>

      {editingDate && (
        <>
          <div style={{ position: 'fixed', inset: 0, zIndex: 99 }} onClick={() => setEditingDate(null)} />
          <div style={{ position: 'fixed', top: '50%', left: '50%', transform: 'translate(-50%,-50%)', zIndex: 100, background: 'rgba(30,30,32,0.98)', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 12, padding: 24, boxShadow: '0 16px 48px rgba(0,0,0,0.6)', minWidth: 260 }}>
            <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: 12 }}>Edit Date</div>
            <input
              type="date"
              value={editingDate.value}
              onChange={e => setEditingDate({ ...editingDate, value: e.target.value })}
              style={{ width: '100%', padding: '8px 12px', background: 'rgba(0,0,0,0.4)', border: '1px solid var(--border)', borderRadius: 8, color: 'var(--text)', fontSize: 15, outline: 'none', marginBottom: 16, colorScheme: 'dark' }}
            />
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button onClick={() => setEditingDate(null)} style={{ padding: '7px 16px', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8, color: 'var(--text-secondary)', fontSize: 13, cursor: 'pointer' }}>Cancel</button>
              <button onClick={handleSaveDate} style={{ padding: '7px 16px', background: 'var(--accent)', border: 'none', borderRadius: 8, color: 'white', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>Save</button>
            </div>
          </div>
        </>
      )}

      {ctxMenu && (
        <>
          <div
            style={{ position: 'fixed', inset: 0, zIndex: 99 }}
            onClick={() => setCtxMenu(null)}
          />
          <div style={{
            position: 'fixed',
            left: ctxMenu.x,
            top: ctxMenu.y,
            zIndex: 100,
            background: 'rgba(30,30,32,0.98)',
            border: '1px solid rgba(255,255,255,0.12)',
            borderRadius: 8,
            padding: '4px',
            boxShadow: '0 8px 32px rgba(0,0,0,0.5)',
            minWidth: 140
          }}>
            <button
              onClick={handleEditDate}
              style={{ display: 'block', width: '100%', padding: '8px 12px', background: 'none', border: 'none', borderRadius: 6, color: 'var(--text)', fontSize: 13, textAlign: 'left', cursor: 'pointer' }}
              onMouseEnter={e => (e.currentTarget.style.background = 'rgba(255,255,255,0.06)')}
              onMouseLeave={e => (e.currentTarget.style.background = 'none')}
            >
              Edit Date
            </button>
            <button
              onClick={handleDelete}
              style={{ display: 'block', width: '100%', padding: '8px 12px', background: 'none', border: 'none', borderRadius: 6, color: '#ff453a', fontSize: 13, textAlign: 'left', cursor: 'pointer' }}
              onMouseEnter={e => (e.currentTarget.style.background = 'rgba(255,69,58,0.12)')}
              onMouseLeave={e => (e.currentTarget.style.background = 'none')}
            >
              Delete Entry
            </button>
          </div>
        </>
      )}
    </div>
  )
}
