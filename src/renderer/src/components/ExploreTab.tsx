import { useState } from 'react'
import type { Entry } from '../App'

interface Props {
  entries: Entry[]
  onSelect: (e: Entry) => void
}

const MOOD_FILTERS = ['All', 'Happy', 'Grateful', 'Hopeful', 'Reflective', 'Anxious', 'Frustrated', 'Sad', 'Neutral']

export default function ExploreTab({ entries, onSelect }: Props) {
  const [moodFilter, setMoodFilter] = useState('All')

  const filtered = entries.filter(e =>
    moodFilter === 'All' || e.mood.toLowerCase().includes(moodFilter.toLowerCase())
  )

  return (
    <div>
      <div className="explore-header">
        <h2 className="explore-title">Explore</h2>
        <div className="filter-chips">
          {MOOD_FILTERS.map(mood => (
            <button
              key={mood}
              className={`chip ${moodFilter === mood ? 'active' : ''}`}
              onClick={() => setMoodFilter(mood)}
            >
              {mood}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon">🔍</div>
          <div className="empty-title">No entries match</div>
          <div className="empty-sub">Try a different mood filter.</div>
        </div>
      ) : (
        <div className="explore-grid">
          {filtered.map(entry => (
            <div key={entry.filename} className="entry-card" onClick={() => onSelect(entry)}>
              <div className="entry-card-date">{entry.date}</div>
              <div className="entry-card-subject">{entry.subject}</div>
              <div className="entry-card-excerpt">{entry.content}</div>
              <div style={{ marginTop: 10 }}>
                <span className="mood-badge">{entry.mood}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
