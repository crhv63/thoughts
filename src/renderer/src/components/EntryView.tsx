import { useState, useEffect } from 'react'
import React from 'react'
import type { Entry } from '../App'

interface Props {
  entry: Entry
  onSaved: () => void
  search?: string
  onContinueInChat?: (messages: Array<{ role: 'user' | 'assistant'; content: string }>) => void
  onViewInsights?: (entry: Entry) => void
}

interface Revision {
  timestamp: string
  content: string
}

function formatDate(dateStr: string): string {
  const [year, month, day] = dateStr.split('-').map(Number)
  const date = new Date(year, month - 1, day)
  return date.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })
}

function formatRevisionTime(ts: string): string {
  try {
    const d = new Date(ts)
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' })
  } catch { return ts }
}

const moodColors: Record<string, string> = {
  Happy: '#30d158', Grateful: '#30d158', Content: '#30d158', Hopeful: '#64d2ff',
  Reflective: '#64d2ff', Anxious: '#ff9f0a', Frustrated: '#ff453a',
  Sad: '#64d2ff', Melancholic: '#8e8e93', Neutral: '#8e8e93',
}

function getMoodColor(mood: string): string {
  for (const [key, color] of Object.entries(moodColors)) {
    if (mood.toLowerCase().includes(key.toLowerCase())) return color
  }
  return '#8e8e93'
}

function highlight(text: string, query: string): React.ReactNode {
  if (!query.trim()) return text
  const escaped = query.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const parts = text.split(new RegExp(`(${escaped})`, 'gi'))
  return parts.map((part, i) =>
    new RegExp(`^${escaped}$`, 'i').test(part)
      ? <mark key={i} style={{ background: '#ffd60a', color: '#1c1c1e', borderRadius: 2, padding: '0 1px' }}>{part}</mark>
      : part
  )
}

export default function EntryView({ entry, onSaved, search = '', onContinueInChat, onViewInsights }: Props) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(entry.content)
  const [draftSubject, setDraftSubject] = useState(entry.subject)
  const [saving, setSaving] = useState(false)
  const [revisions, setRevisions] = useState<Revision[]>([])
  const [showHistory, setShowHistory] = useState(false)
  const [viewingRevision, setViewingRevision] = useState<Revision | null>(null)

  // Right-click / analyze state
  const [ctxMenu, setCtxMenu] = useState<{ x: number; y: number; text: string } | null>(null)
  const [showPanel, setShowPanel] = useState(false)
  const [panelText, setPanelText] = useState('')
  const [analysis, setAnalysis] = useState('')
  const [analyzing, setAnalyzing] = useState(false)

  useEffect(() => {
    setDraft(entry.content)
    setDraftSubject(entry.subject)
    setEditing(false)
    setShowHistory(false)
    setViewingRevision(null)
    setShowPanel(false)
    setAnalysis('')
    setPanelText('')
    ;(window.api as any).getEntryRevisions(entry.filename).then(setRevisions)
  }, [entry.filename])

  const handleSave = async () => {
    setSaving(true)
    await (window.api as any).updateEntryContent(entry.filename, draft, draftSubject)
    setSaving(false)
    setEditing(false)
    ;(window.api as any).getEntryRevisions(entry.filename).then(setRevisions)
    onSaved()
  }

  const handleCancel = () => {
    setDraft(entry.content)
    setDraftSubject(entry.subject)
    setEditing(false)
  }

  const handleContextMenu = (e: React.MouseEvent) => {
    const selection = window.getSelection()?.toString().trim()
    if (!selection) return
    e.preventDefault()
    setCtxMenu({ x: e.clientX, y: e.clientY, text: selection })
  }

  const handleAnalyze = async () => {
    if (!ctxMenu) return
    const text = ctxMenu.text
    setCtxMenu(null)
    setPanelText(text)
    setShowPanel(true)
    setAnalyzing(true)
    setAnalysis('')
    const result = await (window.api as any).analyzeSelection(text, {
      date: entry.date,
      subject: entry.subject,
      mood: entry.mood,
      content: entry.content
    })
    setAnalysis(result?.error ? `Error: ${result.error}` : result?.analysis || '')
    setAnalyzing(false)
  }

  const handleContinueInChat = () => {
    if (!onContinueInChat || !analysis) return
    onContinueInChat([
      { role: 'user', content: `I wanted to reflect on something from my entry on ${entry.date}:\n\n"${panelText}"` },
      { role: 'assistant', content: analysis }
    ])
  }

  const moodColor = getMoodColor(entry.mood)
  const sections = (viewingRevision ? viewingRevision.content : entry.content).split(/\n---\n/)

  return (
    <div style={{ display: 'flex', height: '100%', overflow: 'hidden' }}>
      {/* Main content column */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0, overflow: 'hidden' }}>

        {/* Sticky header */}
        <div style={{
          flexShrink: 0,
          padding: '20px 32px 16px',
          borderBottom: '1px solid var(--border)',
          background: 'rgba(28,28,30,0.92)',
          backdropFilter: 'blur(12px)',
          WebkitBackdropFilter: 'blur(12px)'
        }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 6 }}>
                {formatDate(entry.date)}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span
                  className="mood-badge"
                  style={{ background: `${moodColor}22`, color: moodColor, border: `1px solid ${moodColor}44` }}
                >
                  {entry.mood}
                </span>
                {revisions.length > 0 && !editing && (
                  <button
                    onClick={() => { setShowHistory(!showHistory); setViewingRevision(null) }}
                    style={{ background: 'none', border: 'none', fontSize: 11, color: 'var(--text-secondary)', cursor: 'pointer', padding: '2px 4px', textDecoration: 'underline' }}
                  >
                    {showHistory ? 'Hide history' : `${revisions.length} edit${revisions.length > 1 ? 's' : ''}`}
                  </button>
                )}
                {viewingRevision && (
                  <div style={{ fontSize: 12, color: '#ff9f0a', padding: '3px 10px', background: 'rgba(255,159,10,0.08)', border: '1px solid rgba(255,159,10,0.2)', borderRadius: 6 }}>
                    Viewing version from {formatRevisionTime(viewingRevision.timestamp)}
                  </div>
                )}
              </div>
              {!viewingRevision && (
                editing ? (
                  <input
                    value={draftSubject}
                    onChange={e => setDraftSubject(e.target.value)}
                    style={{
                      marginTop: 10,
                      width: '100%',
                      background: 'transparent',
                      border: 'none',
                      borderBottom: '1px solid rgba(191,90,242,0.4)',
                      outline: 'none',
                      fontSize: 22,
                      fontWeight: 700,
                      color: 'var(--text)',
                      fontFamily: 'inherit',
                      padding: '2px 0',
                    }}
                  />
                ) : (
                  <h1 className="entry-subject-large" style={{ marginTop: 10, marginBottom: 0 }}>{entry.subject}</h1>
                )
              )}
            </div>

            {/* Action buttons */}
            <div style={{ display: 'flex', gap: 8, flexShrink: 0, marginTop: 2 }}>
              {viewingRevision ? (
                <button
                  onClick={() => setViewingRevision(null)}
                  style={{ padding: '5px 12px', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 6, color: 'var(--text-secondary)', fontSize: 12, cursor: 'pointer' }}
                >
                  ← Current
                </button>
              ) : !editing && (
                <>
                  {showPanel && (
                    <button
                      onClick={() => setShowPanel(false)}
                      style={{ padding: '5px 12px', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 6, color: 'var(--text-secondary)', fontSize: 12, cursor: 'pointer' }}
                      title="Close analysis panel"
                    >
                      Close analysis
                    </button>
                  )}
                  {onViewInsights && (
                    <button
                      onClick={() => onViewInsights(entry)}
                      style={{ padding: '5px 14px', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 6, color: 'var(--text-secondary)', fontSize: 12, fontWeight: 600, cursor: 'pointer', transition: 'all 0.15s' }}
                      onMouseEnter={e => { e.currentTarget.style.color = 'var(--text)'; e.currentTarget.style.borderColor = 'rgba(255,255,255,0.2)' }}
                      onMouseLeave={e => { e.currentTarget.style.color = 'var(--text-secondary)'; e.currentTarget.style.borderColor = 'var(--border)' }}
                    >
                      Insights
                    </button>
                  )}
                  <button
                    onClick={() => setEditing(true)}
                    style={{ padding: '5px 14px', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 6, color: 'var(--text-secondary)', fontSize: 12, fontWeight: 600, cursor: 'pointer', transition: 'all 0.15s' }}
                    onMouseEnter={e => { e.currentTarget.style.color = 'var(--text)'; e.currentTarget.style.borderColor = 'rgba(255,255,255,0.2)' }}
                    onMouseLeave={e => { e.currentTarget.style.color = 'var(--text-secondary)'; e.currentTarget.style.borderColor = 'var(--border)' }}
                  >
                    Edit
                  </button>
                </>
              )}
              {editing && (
                <>
                  <button
                    onClick={handleCancel}
                    style={{ padding: '5px 12px', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 6, color: 'var(--text-secondary)', fontSize: 12, cursor: 'pointer' }}
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleSave}
                    disabled={saving}
                    style={{ padding: '5px 14px', background: 'var(--accent)', border: 'none', borderRadius: 6, color: 'white', fontSize: 12, fontWeight: 600, cursor: saving ? 'default' : 'pointer', opacity: saving ? 0.6 : 1 }}
                  >
                    {saving ? 'Saving…' : 'Save'}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Scrollable content */}
        <div
          style={{ flex: 1, overflowY: 'auto', padding: '24px 32px' }}
          onContextMenu={handleContextMenu}
        >
          {/* History panel */}
          {showHistory && !editing && (
            <div style={{ marginBottom: 24, background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, overflow: 'hidden' }}>
              <div style={{ padding: '10px 14px', fontSize: 11, fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.5px', borderBottom: '1px solid var(--border)' }}>
                Edit History
              </div>
              {revisions.map((rev, i) => (
                <div
                  key={i}
                  onClick={() => setViewingRevision(rev === viewingRevision ? null : rev)}
                  style={{ padding: '10px 14px', fontSize: 13, color: rev === viewingRevision ? 'var(--accent)' : 'var(--text-secondary)', cursor: 'pointer', borderBottom: i < revisions.length - 1 ? '1px solid var(--border)' : 'none', background: rev === viewingRevision ? 'var(--accent-soft)' : 'transparent', transition: 'background 0.1s' }}
                  onMouseEnter={e => { if (rev !== viewingRevision) e.currentTarget.style.background = 'rgba(255,255,255,0.04)' }}
                  onMouseLeave={e => { if (rev !== viewingRevision) e.currentTarget.style.background = 'transparent' }}
                >
                  {formatRevisionTime(rev.timestamp)}
                  <span style={{ marginLeft: 8, opacity: 0.5, fontSize: 11 }}>— {rev.content.slice(0, 40).replace(/\n/g, ' ')}…</span>
                </div>
              ))}
            </div>
          )}

          {editing ? (
            <textarea
              value={draft}
              onChange={e => setDraft(e.target.value)}
              autoFocus
              style={{
                width: '100%',
                minHeight: 400,
                padding: '16px',
                background: 'rgba(0,0,0,0.25)',
                border: '1px solid rgba(191,90,242,0.3)',
                borderRadius: 10,
                color: 'rgba(245,245,247,0.88)',
                fontSize: 16,
                lineHeight: 1.75,
                fontFamily: 'Georgia, "Times New Roman", serif',
                resize: 'vertical',
                outline: 'none',
                boxSizing: 'border-box'
              }}
            />
          ) : (
            sections.map((section, i) => (
              <div key={i}>
                {i > 0 && <hr className="entry-divider" />}
                {section.trim().split(/\n{2,}/).map((para, j) => (
                  <p key={j} className="entry-body" style={{ marginBottom: '1.2em' }}>
                    {highlight(para.replace(/\n/g, ' ').trim(), search)}
                  </p>
                ))}
              </div>
            ))
          )}

          {/* Hint when not editing */}
          {!editing && (
            <div style={{ marginTop: 32, fontSize: 12, color: 'rgba(245,245,247,0.2)', userSelect: 'none' }}>
              Select text and right-click to analyze a passage
            </div>
          )}
        </div>
      </div>

      {/* Analysis panel */}
      {showPanel && (
        <div style={{
          width: 300,
          flexShrink: 0,
          borderLeft: '1px solid var(--border)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          background: 'rgba(28,28,30,0.6)'
        }}>
          {/* Panel header */}
          <div style={{
            padding: '16px 18px 12px',
            borderBottom: '1px solid var(--border)',
            flexShrink: 0
          }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: 8 }}>
              Analysis
            </div>
            <div style={{
              fontSize: 13,
              color: 'var(--text-secondary)',
              fontStyle: 'italic',
              lineHeight: 1.5,
              padding: '8px 10px',
              background: 'rgba(255,255,255,0.04)',
              borderRadius: 6,
              borderLeft: '2px solid rgba(191,90,242,0.4)'
            }}>
              "{panelText.length > 120 ? panelText.slice(0, 120) + '…' : panelText}"
            </div>
          </div>

          {/* Panel content */}
          <div style={{ flex: 1, overflowY: 'auto', padding: '16px 18px' }}>
            {analyzing ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: 'var(--text-secondary)', fontSize: 13 }}>
                <div className="spinner" style={{ width: 14, height: 14, borderWidth: 2 }} />
                Analyzing…
              </div>
            ) : (
              <div style={{ fontSize: 14, color: 'var(--text)', lineHeight: 1.7 }}>
                {analysis}
              </div>
            )}
          </div>

          {/* Continue in chat */}
          {!analyzing && analysis && onContinueInChat && (
            <div style={{ padding: '12px 18px 16px', borderTop: '1px solid var(--border)', flexShrink: 0 }}>
              <button
                onClick={handleContinueInChat}
                style={{
                  width: '100%',
                  padding: '9px 14px',
                  background: 'var(--accent-soft)',
                  border: '1px solid rgba(191,90,242,0.3)',
                  borderRadius: 8,
                  color: 'var(--accent)',
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: 'pointer',
                  transition: 'all 0.15s'
                }}
                onMouseEnter={e => { e.currentTarget.style.background = 'rgba(191,90,242,0.2)' }}
                onMouseLeave={e => { e.currentTarget.style.background = 'var(--accent-soft)' }}
              >
                Continue in Chat →
              </button>
            </div>
          )}
        </div>
      )}

      {/* Right-click context menu */}
      {ctxMenu && (
        <>
          <div style={{ position: 'fixed', inset: 0, zIndex: 99 }} onClick={() => setCtxMenu(null)} />
          <div style={{
            position: 'fixed',
            left: ctxMenu.x,
            top: ctxMenu.y,
            zIndex: 100,
            background: 'rgba(30,30,32,0.98)',
            border: '1px solid rgba(255,255,255,0.12)',
            borderRadius: 8,
            padding: 4,
            boxShadow: '0 8px 32px rgba(0,0,0,0.5)',
            minWidth: 140
          }}>
            <button
              onClick={handleAnalyze}
              style={{ display: 'block', width: '100%', padding: '8px 12px', background: 'none', border: 'none', borderRadius: 6, color: 'var(--accent)', fontSize: 13, fontWeight: 600, textAlign: 'left', cursor: 'pointer' }}
              onMouseEnter={e => (e.currentTarget.style.background = 'var(--accent-soft)')}
              onMouseLeave={e => (e.currentTarget.style.background = 'none')}
            >
              ✦ Analyze
            </button>
          </div>
        </>
      )}
    </div>
  )
}
