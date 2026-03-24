import { useState } from 'react'

interface Props {
  onSaved: (filename: string) => void
  onCancel: () => void
}

const MOODS = ['Neutral', 'Reflective', 'Hopeful', 'Grateful', 'Content', 'Happy', 'Anxious', 'Frustrated', 'Sad', 'Melancholic']

export default function NewEntryView({ onSaved, onCancel }: Props) {
  const today = new Date().toISOString().split('T')[0]
  const [date, setDate] = useState(today)
  const [subject, setSubject] = useState('')
  const [mood, setMood] = useState('Neutral')
  const [content, setContent] = useState('')
  const [saving, setSaving] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})

  const validate = () => {
    const e: Record<string, string> = {}
    if (!date) e.date = 'Required'
    if (!subject.trim()) e.subject = 'Required'
    if (!content.trim()) e.content = 'Required'
    setErrors(e)
    return Object.keys(e).length === 0
  }

  const handleSave = async () => {
    if (!validate()) return
    setSaving(true)
    const filename = await (window.api as any).createEntry({ date, subject: subject.trim(), mood, content: content.trim() })
    setSaving(false)
    onSaved(filename)
  }

  return (
    <div style={{ maxWidth: 720 }}>
      {/* Header row with Save/Cancel */}
      <div style={{ display: 'flex', alignItems: 'center', marginBottom: 28, gap: 10 }}>
        <h2 style={{ fontSize: 20, fontWeight: 700, color: 'var(--text)', flex: 1 }}>New Entry</h2>
        <button
          onClick={onCancel}
          style={{ padding: '7px 16px', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8, color: 'var(--text-secondary)', fontSize: 13, cursor: 'pointer' }}
        >
          Cancel
        </button>
        <button
          onClick={handleSave}
          disabled={saving}
          style={{ padding: '7px 20px', background: 'var(--accent)', border: 'none', borderRadius: 8, color: 'white', fontSize: 13, fontWeight: 600, cursor: saving ? 'default' : 'pointer', opacity: saving ? 0.6 : 1 }}
        >
          {saving ? 'Saving…' : 'Save'}
        </button>
      </div>

      {/* Date + Mood row */}
      <div style={{ display: 'flex', gap: 16, marginBottom: 20 }}>
        <div style={{ flex: 1 }}>
          <label style={{ display: 'block', fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: 6 }}>
            Date {errors.date && <span style={{ color: '#ff453a', marginLeft: 6 }}>{errors.date}</span>}
          </label>
          <input
            type="date"
            value={date}
            onChange={e => setDate(e.target.value)}
            style={{ width: '100%', padding: '9px 12px', background: 'var(--surface)', border: `1px solid ${errors.date ? '#ff453a' : 'var(--border)'}`, borderRadius: 8, color: 'var(--text)', fontSize: 14, outline: 'none', colorScheme: 'dark' }}
          />
        </div>
        <div style={{ flex: 1 }}>
          <label style={{ display: 'block', fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: 6 }}>
            Mood
          </label>
          <select
            value={mood}
            onChange={e => setMood(e.target.value)}
            style={{ width: '100%', padding: '9px 12px', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8, color: 'var(--text)', fontSize: 14, outline: 'none', cursor: 'pointer' }}
          >
            {MOODS.map(m => <option key={m} value={m}>{m}</option>)}
          </select>
        </div>
      </div>

      {/* Subject */}
      <div style={{ marginBottom: 20 }}>
        <label style={{ display: 'block', fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: 6 }}>
          Subject {errors.subject && <span style={{ color: '#ff453a', marginLeft: 6 }}>{errors.subject}</span>}
        </label>
        <input
          type="text"
          value={subject}
          onChange={e => setSubject(e.target.value)}
          placeholder="What's on your mind today?"
          style={{ width: '100%', padding: '9px 12px', background: 'var(--surface)', border: `1px solid ${errors.subject ? '#ff453a' : 'var(--border)'}`, borderRadius: 8, color: 'var(--text)', fontSize: 15, outline: 'none' }}
          onFocus={e => (e.currentTarget.style.borderColor = 'rgba(191,90,242,0.5)')}
          onBlur={e => (e.currentTarget.style.borderColor = errors.subject ? '#ff453a' : 'var(--border)')}
        />
      </div>

      {/* Content */}
      <div>
        <label style={{ display: 'block', fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: 6 }}>
          Entry {errors.content && <span style={{ color: '#ff453a', marginLeft: 6 }}>{errors.content}</span>}
        </label>
        <textarea
          value={content}
          onChange={e => setContent(e.target.value)}
          placeholder="Write your thoughts…"
          style={{
            width: '100%',
            minHeight: 420,
            padding: '16px',
            background: 'var(--surface)',
            border: `1px solid ${errors.content ? '#ff453a' : 'var(--border)'}`,
            borderRadius: 10,
            color: 'rgba(245,245,247,0.88)',
            fontSize: 16,
            lineHeight: 1.75,
            fontFamily: 'Georgia, "Times New Roman", serif',
            resize: 'vertical',
            outline: 'none',
          }}
          onFocus={e => (e.currentTarget.style.borderColor = 'rgba(191,90,242,0.5)')}
          onBlur={e => (e.currentTarget.style.borderColor = errors.content ? '#ff453a' : 'var(--border)')}
          autoFocus
        />
      </div>
    </div>
  )
}
