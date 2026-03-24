import { useState, useEffect } from 'react'

interface Props {
  onClose: () => void
}

export default function SettingsPanel({ onClose }: Props) {
  const [apiKey, setApiKey] = useState('')
  const [journalDir, setJournalDir] = useState('')
  const [watchDir, setWatchDir] = useState('')
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    window.api.getSettings().then((s: any) => {
      setApiKey(s.apiKey || '')
      setJournalDir(s.journalDir || '')
      setWatchDir(s.watchDir || '')
    })
  }, [])

  const handleSave = async () => {
    await window.api.saveSettings({ apiKey, journalDir, watchDir })
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
    onClose()
  }

  return (
    <div className="settings-panel">
      <div style={{ display: 'flex', alignItems: 'center', marginBottom: 24 }}>
        <h2 className="settings-title" style={{ marginBottom: 0 }}>Settings</h2>
        <button
          onClick={onClose}
          style={{ marginLeft: 'auto', background: 'none', border: 'none', color: 'var(--text-secondary)', fontSize: 22, cursor: 'pointer' }}
        >
          ×
        </button>
      </div>

      <div className="settings-group">
        <div className="settings-label">Anthropic API Key</div>
        <input
          className="settings-input"
          type="password"
          value={apiKey}
          onChange={e => setApiKey(e.target.value)}
          placeholder="sk-ant-..."
        />
        <div className="settings-hint">
          Required for photo OCR and AI insights. Get yours at console.anthropic.com
        </div>
      </div>

      <div className="settings-group">
        <div className="settings-label">Watch Folder</div>
        <input
          className="settings-input"
          type="text"
          value={watchDir}
          onChange={e => setWatchDir(e.target.value)}
          placeholder="~/Downloads"
        />
        <div className="settings-hint">
          Thoughts watches this folder for new photos. AirDrop photos land in ~/Downloads by default.
        </div>
      </div>

      <div className="settings-group">
        <div className="settings-label">Journal Folder</div>
        <input
          className="settings-input"
          type="text"
          value={journalDir}
          onChange={e => setJournalDir(e.target.value)}
          placeholder="~/thoughts/entries"
        />
        <div className="settings-hint">
          Where your journal entries (markdown files) are stored.
        </div>
      </div>

      <button className="save-btn" onClick={handleSave}>
        {saved ? '✓ Saved' : 'Save Settings'}
      </button>
    </div>
  )
}
