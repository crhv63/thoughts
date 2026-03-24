import { useState, useMemo } from 'react'
import {
  LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, ReferenceLine,
  BarChart, Bar, Cell, PieChart, Pie
} from 'recharts'
import type { Entry } from '../App'

interface Props {
  entries: Entry[]
  hasApiKey: boolean
  focusedEntry?: Entry | null
  onClearFocus?: () => void
}

interface InsightResult {
  narrative: string
  moodTrend: string
  topThemes: string[]
  suggestion: string
  error?: string
}

type ChartMetric = 'wellbeing' | 'wordcount' | 'moodfreq' | 'effectiveness'

interface EffectivenessScore {
  filename: string
  score: number
  reason: string
}

const EFFECTIVENESS_CACHE_KEY = 'thoughts-effectiveness-scores'

function loadCachedScores(): Record<string, EffectivenessScore> {
  try {
    const raw = localStorage.getItem(EFFECTIVENESS_CACHE_KEY)
    return raw ? JSON.parse(raw) : {}
  } catch { return {} }
}

function saveCachedScores(scores: Record<string, EffectivenessScore>) {
  localStorage.setItem(EFFECTIVENESS_CACHE_KEY, JSON.stringify(scores))
}

const MOOD_SCORE: Record<string, number> = {
  grateful: 5, happy: 5, content: 4, hopeful: 4,
  reflective: 3, neutral: 3,
  anxious: 2, sad: 2, frustrated: 1, melancholic: 2
}

const MOOD_COLOR: Record<string, string> = {
  grateful: '#30d158', happy: '#30d158', content: '#34c759', hopeful: '#64d2ff',
  reflective: '#5e5ce6', neutral: '#8e8e93',
  anxious: '#ff9f0a', sad: '#64d2ff', frustrated: '#ff453a', melancholic: '#8e8e93'
}

function normalizeMood(mood: string): string {
  const lower = mood.toLowerCase()
  for (const key of Object.keys(MOOD_SCORE)) {
    if (lower.includes(key)) return key.charAt(0).toUpperCase() + key.slice(1)
  }
  return mood.trim() || 'Other'
}

function getMoodColor(mood: string): string {
  const lower = mood.toLowerCase()
  for (const [key, color] of Object.entries(MOOD_COLOR)) {
    if (lower.includes(key)) return color
  }
  return '#8e8e93'
}

function moodToScore(mood: string): number {
  const lower = mood.toLowerCase()
  for (const [key, score] of Object.entries(MOOD_SCORE)) {
    if (lower.includes(key)) return score
  }
  return 3
}

function wordCount(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length
}

function getMonthLabel(dateStr: string): string {
  const [year, month] = dateStr.split('-')
  const d = new Date(parseInt(year), parseInt(month) - 1, 1)
  return d.toLocaleDateString('en-US', { month: 'short', year: '2-digit' })
}

const METRIC_LABELS: Record<ChartMetric, string> = {
  wellbeing: 'Emotional Wellbeing',
  wordcount: 'Word Count',
  moodfreq: 'Mood Frequency',
  effectiveness: 'Effectiveness'
}

export default function InsightsTab({ entries, hasApiKey, focusedEntry, onClearFocus }: Props) {
  const [period, setPeriod] = useState('last month')
  const [insights, setInsights] = useState<InsightResult | null>(null)
  const [loading, setLoading] = useState(false)
  const [chartMetric, setChartMetric] = useState<ChartMetric>('wellbeing')
  const [effectivenessScores, setEffectivenessScores] = useState<Record<string, EffectivenessScore>>(() => loadCachedScores())
  const [scoring, setScoring] = useState(false)
  const [scoringError, setScoringError] = useState('')

  // --- Stats ---
  const now = new Date()
  const thisMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
  const totalEntries = entries.length
  const thisMonth = entries.filter(e => e.date.startsWith(thisMonthKey)).length
  const avgMood = totalEntries
    ? Math.round((entries.reduce((s, e) => s + moodToScore(e.mood), 0) / totalEntries) * 10) / 10
    : 0
  const avgWords = totalEntries
    ? Math.round(entries.reduce((s, e) => s + wordCount(e.content), 0) / totalEntries)
    : 0

  // --- Effectiveness scoring ---
  const unscoredEntries = useMemo(
    () => entries.filter(e => !effectivenessScores[e.filename]),
    [entries, effectivenessScores]
  )

  const handleScoreEntries = async () => {
    setScoring(true)
    setScoringError('')
    const result = await (window.api as any).scoreEntries(unscoredEntries.map((e: any) => e.filename)) as any
    if (result?.error) {
      setScoringError(result.error)
    } else {
      const updated = { ...effectivenessScores }
      for (const s of result.scores as EffectivenessScore[]) {
        updated[s.filename] = s
      }
      setEffectivenessScores(updated)
      saveCachedScores(updated)
    }
    setScoring(false)
  }

  // Sorted entries with scores for the breakdown list
  const scoredEntries = useMemo(
    () => entries
      .filter(e => effectivenessScores[e.filename])
      .sort((a, b) => a.date.localeCompare(b.date)),
    [entries, effectivenessScores]
  )

  // --- Chart data ---
  const chartData = useMemo(() => {
    if (chartMetric === 'moodfreq') {
      const counts: Record<string, number> = {}
      for (const e of entries) {
        const m = normalizeMood(e.mood)
        counts[m] = (counts[m] || 0) + 1
      }
      return Object.entries(counts)
        .sort(([, a], [, b]) => b - a)
        .map(([mood, count]) => ({ mood, count }))
    }
    if (chartMetric === 'effectiveness') {
      const groups: Record<string, number[]> = {}
      for (const e of entries) {
        const s = effectivenessScores[e.filename]
        if (!s) continue
        const key = e.date.slice(0, 7)
        if (!groups[key]) groups[key] = []
        groups[key].push(s.score)
      }
      return Object.entries(groups)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([key, scores]) => ({
          month: getMonthLabel(key + '-01'),
          effectiveness: Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10
        }))
    }
    // Group by month for line charts
    const groups: Record<string, { scores: number[]; words: number[] }> = {}
    for (const e of entries) {
      const key = e.date.slice(0, 7)
      if (!groups[key]) groups[key] = { scores: [], words: [] }
      groups[key].scores.push(moodToScore(e.mood))
      groups[key].words.push(wordCount(e.content))
    }
    return Object.entries(groups)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, { scores, words }]) => ({
        month: getMonthLabel(key + '-01'),
        score: Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10,
        words: Math.round(words.reduce((a, b) => a + b, 0) / words.length),
        count: scores.length
      }))
  }, [entries, chartMetric, effectivenessScores])

  // --- Mood distribution for donut ---
  const moodDist = useMemo(() => {
    const counts: Record<string, number> = {}
    for (const e of entries) {
      const m = normalizeMood(e.mood)
      counts[m] = (counts[m] || 0) + 1
    }
    return Object.entries(counts)
      .sort(([, a], [, b]) => b - a)
      .map(([name, value]) => ({ name, value, color: getMoodColor(name) }))
  }, [entries])

  const handleGenerateInsights = async () => {
    setLoading(true)
    try {
      const result = await window.api.getInsights(period) as InsightResult
      setInsights(result)
    } finally {
      setLoading(false)
    }
  }

  const tooltipStyle = {
    contentStyle: { background: '#1c1c1e', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 8, fontSize: 13 },
    labelStyle: { color: 'rgba(245,245,247,0.6)' },
    itemStyle: { color: '#bf5af2' }
  }

  const enoughData = chartMetric === 'moodfreq' ? entries.length > 0 : chartData.length >= 2

  // ── Single-entry focused view ─────────────────────────────────────────────
  if (focusedEntry) {
    const e = focusedEntry
    const moodScore = moodToScore(e.mood)
    const moodColor = getMoodColor(e.mood)
    const wc = wordCount(e.content)
    const avgMoodAll = entries.length ? entries.reduce((s, x) => s + moodToScore(x.mood), 0) / entries.length : 0
    const avgWcAll = entries.length ? entries.reduce((s, x) => s + wordCount(x.content), 0) / entries.length : 0
    const effectScore = effectivenessScores[e.filename]
    const moodCount = entries.filter(x => normalizeMood(x.mood) === normalizeMood(e.mood)).length
    const moodPct = entries.length ? Math.round((moodCount / entries.length) * 100) : 0

    const metricDisplay = () => {
      if (chartMetric === 'wellbeing') return (
        <div style={{ textAlign: 'center', padding: '32px 0 24px' }}>
          <div style={{ fontSize: 64, fontWeight: 800, color: moodColor, lineHeight: 1 }}>{moodScore}</div>
          <div style={{ fontSize: 14, color: 'var(--text-secondary)', marginTop: 4 }}>out of 5</div>
          <div style={{ marginTop: 16 }}>
            <span className="mood-badge" style={{ background: `${moodColor}22`, color: moodColor, border: `1px solid ${moodColor}44`, fontSize: 14, padding: '4px 14px' }}>{e.mood}</span>
          </div>
          <div style={{ marginTop: 20, fontSize: 13, color: 'var(--text-secondary)' }}>
            Your overall average: <strong style={{ color: 'var(--text)' }}>{avgMoodAll.toFixed(1)}</strong>
            <span style={{ marginLeft: 8, color: moodScore >= avgMoodAll ? '#30d158' : '#ff453a' }}>
              {moodScore >= avgMoodAll ? `▲ +${(moodScore - avgMoodAll).toFixed(1)} above` : `▼ ${(avgMoodAll - moodScore).toFixed(1)} below`} average
            </span>
          </div>
          <div style={{ marginTop: 16, height: 6, background: 'rgba(255,255,255,0.08)', borderRadius: 3, maxWidth: 280, margin: '16px auto 0' }}>
            <div style={{ width: `${(moodScore / 5) * 100}%`, height: '100%', background: moodColor, borderRadius: 3 }} />
          </div>
        </div>
      )
      if (chartMetric === 'wordcount') return (
        <div style={{ textAlign: 'center', padding: '32px 0 24px' }}>
          <div style={{ fontSize: 64, fontWeight: 800, color: '#64d2ff', lineHeight: 1 }}>{wc}</div>
          <div style={{ fontSize: 14, color: 'var(--text-secondary)', marginTop: 4 }}>words</div>
          <div style={{ marginTop: 20, fontSize: 13, color: 'var(--text-secondary)' }}>
            Your average: <strong style={{ color: 'var(--text)' }}>{Math.round(avgWcAll)}</strong>
            <span style={{ marginLeft: 8, color: wc >= avgWcAll ? '#30d158' : '#ff9f0a' }}>
              {wc >= avgWcAll
                ? `▲ ${Math.round(((wc - avgWcAll) / avgWcAll) * 100)}% longer than usual`
                : `▼ ${Math.round(((avgWcAll - wc) / avgWcAll) * 100)}% shorter than usual`}
            </span>
          </div>
          <div style={{ marginTop: 16, height: 6, background: 'rgba(255,255,255,0.08)', borderRadius: 3, maxWidth: 280, margin: '16px auto 0' }}>
            <div style={{ width: `${Math.min((wc / (avgWcAll * 2)) * 100, 100)}%`, height: '100%', background: '#64d2ff', borderRadius: 3 }} />
          </div>
        </div>
      )
      if (chartMetric === 'moodfreq') return (
        <div style={{ textAlign: 'center', padding: '32px 0 24px' }}>
          <span className="mood-badge" style={{ background: `${moodColor}22`, color: moodColor, border: `1px solid ${moodColor}44`, fontSize: 18, padding: '8px 20px' }}>{normalizeMood(e.mood)}</span>
          <div style={{ marginTop: 20, fontSize: 13, color: 'var(--text-secondary)' }}>
            Appears in <strong style={{ color: 'var(--text)' }}>{moodCount}</strong> of your {entries.length} entries
            <span style={{ marginLeft: 6, color: 'var(--text-secondary)' }}>({moodPct}%)</span>
          </div>
          <div style={{ marginTop: 16, height: 6, background: 'rgba(255,255,255,0.08)', borderRadius: 3, maxWidth: 280, margin: '16px auto 0' }}>
            <div style={{ width: `${moodPct}%`, height: '100%', background: moodColor, borderRadius: 3 }} />
          </div>
          <div style={{ marginTop: 24, display: 'flex', flexDirection: 'column', gap: 8, maxWidth: 320, margin: '24px auto 0', textAlign: 'left' }}>
            {moodDist.slice(0, 5).map(({ name, value, color: c }) => (
              <div key={name} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ width: 8, height: 8, borderRadius: '50%', background: c, flexShrink: 0, opacity: name === normalizeMood(e.mood) ? 1 : 0.4 }} />
                <div style={{ flex: 1, fontSize: 12, color: name === normalizeMood(e.mood) ? 'var(--text)' : 'var(--text-secondary)', fontWeight: name === normalizeMood(e.mood) ? 600 : 400 }}>{name}</div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{value}</div>
                <div style={{ width: 60, height: 3, background: 'rgba(255,255,255,0.07)', borderRadius: 2 }}>
                  <div style={{ width: `${(value / entries.length) * 100}%`, height: '100%', background: c, borderRadius: 2, opacity: name === normalizeMood(e.mood) ? 1 : 0.35 }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      )
      // effectiveness
      if (!effectScore) return (
        <div style={{ textAlign: 'center', padding: '32px 0 24px' }}>
          <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 16 }}>This entry hasn't been scored yet.</div>
          <button
            onClick={async () => {
              setScoring(true); setScoringError('')
              const result = await (window.api as any).scoreEntries([e.filename]) as any
              if (result?.error) { setScoringError(result.error) } else {
                const updated = { ...effectivenessScores }
                for (const s of result.scores) updated[s.filename] = s
                setEffectivenessScores(updated); saveCachedScores(updated)
              }
              setScoring(false)
            }}
            disabled={scoring || !hasApiKey}
            style={{ padding: '8px 20px', background: 'var(--accent-soft)', border: '1px solid rgba(191,90,242,0.3)', borderRadius: 8, color: 'var(--accent)', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}
          >
            {scoring ? 'Scoring…' : 'Score this entry'}
          </button>
          {scoringError && <div style={{ marginTop: 8, fontSize: 12, color: '#ff453a' }}>{scoringError}</div>}
          {!hasApiKey && <div style={{ marginTop: 8, fontSize: 12, color: '#ff9f0a' }}>API key required</div>}
        </div>
      )
      const scoreColor = effectScore.score >= 7 ? '#30d158' : effectScore.score >= 4 ? '#ff9f0a' : '#ff453a'
      return (
        <div style={{ textAlign: 'center', padding: '32px 0 24px' }}>
          <div style={{ fontSize: 64, fontWeight: 800, color: scoreColor, lineHeight: 1 }}>{effectScore.score}</div>
          <div style={{ fontSize: 14, color: 'var(--text-secondary)', marginTop: 4 }}>out of 10</div>
          <div style={{ marginTop: 16, height: 6, background: 'rgba(255,255,255,0.08)', borderRadius: 3, maxWidth: 280, margin: '16px auto 0' }}>
            <div style={{ width: `${effectScore.score * 10}%`, height: '100%', background: scoreColor, borderRadius: 3 }} />
          </div>
          <div style={{ marginTop: 20, fontSize: 14, color: 'var(--text-secondary)', lineHeight: 1.6, maxWidth: 360, margin: '20px auto 0', fontStyle: 'italic' }}>
            "{effectScore.reason}"
          </div>
          {entries.length > 1 && (() => {
            const scored = entries.filter(x => effectivenessScores[x.filename])
            const avgEff = scored.length ? scored.reduce((s, x) => s + effectivenessScores[x.filename].score, 0) / scored.length : null
            return avgEff !== null ? (
              <div style={{ marginTop: 16, fontSize: 13, color: 'var(--text-secondary)' }}>
                Your average: <strong style={{ color: 'var(--text)' }}>{avgEff.toFixed(1)}</strong>
                <span style={{ marginLeft: 8, color: effectScore.score >= avgEff ? '#30d158' : '#ff453a' }}>
                  {effectScore.score >= avgEff ? `▲ above` : `▼ below`} average
                </span>
              </div>
            ) : null
          })()}
        </div>
      )
    }

    return (
      <div>
        {/* Breadcrumb */}
        <div style={{ marginBottom: 4 }}>
          <button
            onClick={onClearFocus}
            style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', fontSize: 13, cursor: 'pointer', padding: '4px 0', display: 'flex', alignItems: 'center', gap: 4 }}
            onMouseEnter={e => e.currentTarget.style.color = 'var(--text)'}
            onMouseLeave={e => e.currentTarget.style.color = 'var(--text-secondary)'}
          >
            ← All Entries
          </button>
        </div>

        {/* Entry header */}
        <div className="insights-header" style={{ marginBottom: 0 }}>
          <h2 className="insights-title" style={{ fontSize: 20 }}>{e.subject}</h2>
          <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 4, display: 'flex', alignItems: 'center', gap: 10 }}>
            {new Date(e.date + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
            <span className="mood-badge" style={{ background: `${getMoodColor(e.mood)}22`, color: getMoodColor(e.mood), border: `1px solid ${getMoodColor(e.mood)}44` }}>{e.mood}</span>
          </div>
        </div>

        {/* Chart card with metric switcher */}
        <div className="chart-card">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4, flexWrap: 'wrap', gap: 8 }}>
            <div className="chart-title" style={{ marginBottom: 0 }}>{METRIC_LABELS[chartMetric]}</div>
            <div style={{ display: 'flex', gap: 6 }}>
              {(['wellbeing', 'wordcount', 'moodfreq', 'effectiveness'] as ChartMetric[]).map(m => (
                <button key={m} onClick={() => setChartMetric(m)} style={{
                  padding: '4px 11px', borderRadius: 20, border: '1px solid',
                  borderColor: chartMetric === m ? 'rgba(191,90,242,0.5)' : 'var(--border)',
                  background: chartMetric === m ? 'var(--accent-soft)' : 'transparent',
                  color: chartMetric === m ? 'var(--accent)' : 'var(--text-secondary)',
                  fontSize: 12, fontWeight: chartMetric === m ? 600 : 400, cursor: 'pointer', transition: 'all 0.15s'
                }}>
                  {METRIC_LABELS[m]}
                </button>
              ))}
            </div>
          </div>
          {metricDisplay()}
        </div>
      </div>
    )
  }

  // ── Full insights view ────────────────────────────────────────────────────
  return (
    <div>
      <div className="insights-header">
        <h2 className="insights-title">Insights</h2>
      </div>

      {/* Chart */}
      <div className="chart-card">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, flexWrap: 'wrap', gap: 8 }}>
          <div className="chart-title" style={{ marginBottom: 0 }}>{METRIC_LABELS[chartMetric]}</div>
          <div style={{ display: 'flex', gap: 6 }}>
            {(['wellbeing', 'wordcount', 'moodfreq', 'effectiveness'] as ChartMetric[]).map(m => (
              <button
                key={m}
                onClick={() => setChartMetric(m)}
                style={{
                  padding: '4px 11px',
                  borderRadius: 20,
                  border: '1px solid',
                  borderColor: chartMetric === m ? 'rgba(191,90,242,0.5)' : 'var(--border)',
                  background: chartMetric === m ? 'var(--accent-soft)' : 'transparent',
                  color: chartMetric === m ? 'var(--accent)' : 'var(--text-secondary)',
                  fontSize: 12,
                  fontWeight: chartMetric === m ? 600 : 400,
                  cursor: 'pointer',
                  transition: 'all 0.15s'
                }}
              >
                {METRIC_LABELS[m]}
              </button>
            ))}
          </div>
        </div>

        {chartMetric === 'effectiveness' && unscoredEntries.length > 0 && (
          <div style={{ marginBottom: 16, display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
              {unscoredEntries.length} {unscoredEntries.length === 1 ? 'entry' : 'entries'} not yet scored
            </span>
            <button
              onClick={handleScoreEntries}
              disabled={scoring || !hasApiKey}
              style={{
                padding: '5px 14px',
                background: 'var(--accent-soft)',
                border: '1px solid rgba(191,90,242,0.3)',
                borderRadius: 6,
                color: 'var(--accent)',
                fontSize: 12,
                fontWeight: 600,
                cursor: scoring || !hasApiKey ? 'default' : 'pointer',
                opacity: scoring || !hasApiKey ? 0.5 : 1
              }}
            >
              {scoring ? 'Scoring…' : `Score ${unscoredEntries.length === entries.length ? 'all' : unscoredEntries.length} entries`}
            </button>
            {scoringError && <span style={{ fontSize: 12, color: '#ff453a' }}>{scoringError}</span>}
            {!hasApiKey && <span style={{ fontSize: 12, color: '#ff9f0a' }}>API key required</span>}
          </div>
        )}

        {!enoughData && chartMetric !== 'effectiveness' ? (
          <div style={{ color: 'var(--text-secondary)', fontSize: 14, padding: '20px 0' }}>
            Add more entries to see this chart.
          </div>
        ) : chartMetric === 'effectiveness' && scoredEntries.length === 0 ? (
          <div style={{ color: 'var(--text-secondary)', fontSize: 14, padding: '20px 0' }}>
            {unscoredEntries.length > 0 ? 'Score your entries above to see the effectiveness chart.' : 'Add entries to see effectiveness scores.'}
          </div>
        ) : chartMetric === 'wellbeing' ? (
          <ResponsiveContainer width="100%" height={220}>
            <LineChart data={chartData} margin={{ top: 5, right: 10, bottom: 5, left: -20 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
              <XAxis dataKey="month" tick={{ fill: 'rgba(245,245,247,0.5)', fontSize: 12 }} axisLine={false} tickLine={false} />
              <YAxis domain={[1, 5]} tick={{ fill: 'rgba(245,245,247,0.5)', fontSize: 12 }} axisLine={false} tickLine={false}
                tickFormatter={(v) => ['', 'Low', '', 'Mid', '', 'High'][v] || v} />
              <ReferenceLine y={3} stroke="rgba(255,255,255,0.1)" strokeDasharray="4 4" />
              <Tooltip {...tooltipStyle} formatter={(v: number) => [v.toFixed(1), 'Mood score']} />
              <Line type="monotone" dataKey="score" stroke="#bf5af2" strokeWidth={2.5}
                dot={{ fill: '#bf5af2', r: 4, strokeWidth: 0 }} activeDot={{ r: 6, strokeWidth: 0 }} />
            </LineChart>
          </ResponsiveContainer>
        ) : chartMetric === 'wordcount' ? (
          <ResponsiveContainer width="100%" height={220}>
            <LineChart data={chartData} margin={{ top: 5, right: 10, bottom: 5, left: -10 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
              <XAxis dataKey="month" tick={{ fill: 'rgba(245,245,247,0.5)', fontSize: 12 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: 'rgba(245,245,247,0.5)', fontSize: 12 }} axisLine={false} tickLine={false} />
              <Tooltip {...tooltipStyle} formatter={(v: number) => [v, 'Avg words/entry']} />
              <Line type="monotone" dataKey="words" stroke="#64d2ff" strokeWidth={2.5}
                dot={{ fill: '#64d2ff', r: 4, strokeWidth: 0 }} activeDot={{ r: 6, strokeWidth: 0 }} />
            </LineChart>
          </ResponsiveContainer>
        ) : chartMetric === 'moodfreq' ? (
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={chartData} layout="vertical" margin={{ top: 5, right: 20, bottom: 5, left: 10 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" horizontal={false} />
              <XAxis type="number" tick={{ fill: 'rgba(245,245,247,0.5)', fontSize: 12 }} axisLine={false} tickLine={false} allowDecimals={false} />
              <YAxis type="category" dataKey="mood" tick={{ fill: 'rgba(245,245,247,0.7)', fontSize: 12 }} axisLine={false} tickLine={false} width={80} />
              <Tooltip {...tooltipStyle} formatter={(v: number) => [v, 'Entries']} />
              <Bar dataKey="count" radius={[0, 4, 4, 0]}>
                {(chartData as any[]).map((entry, i) => (
                  <Cell key={i} fill={getMoodColor(entry.mood)} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        ) : chartMetric === 'effectiveness' && scoredEntries.length > 0 ? (
          <ResponsiveContainer width="100%" height={220}>
            <LineChart data={chartData} margin={{ top: 5, right: 10, bottom: 5, left: -20 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
              <XAxis dataKey="month" tick={{ fill: 'rgba(245,245,247,0.5)', fontSize: 12 }} axisLine={false} tickLine={false} />
              <YAxis domain={[0, 10]} tick={{ fill: 'rgba(245,245,247,0.5)', fontSize: 12 }} axisLine={false} tickLine={false}
                tickFormatter={(v) => v === 0 ? '' : v === 5 ? 'Mid' : v === 10 ? 'High' : v} />
              <ReferenceLine y={5} stroke="rgba(255,255,255,0.1)" strokeDasharray="4 4" />
              <Tooltip {...tooltipStyle} formatter={(v: number) => [v.toFixed(1) + ' / 10', 'Avg effectiveness']} />
              <Line type="monotone" dataKey="effectiveness" stroke="#30d158" strokeWidth={2.5}
                dot={{ fill: '#30d158', r: 4, strokeWidth: 0 }} activeDot={{ r: 6, strokeWidth: 0 }} />
            </LineChart>
          </ResponsiveContainer>
        ) : null}
      </div>

      {/* Effectiveness breakdown */}
      {chartMetric === 'effectiveness' && scoredEntries.length > 0 && (
        <div className="chart-card" style={{ marginTop: 0, marginBottom: 20 }}>
          <div className="chart-title">Entry Breakdown</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {scoredEntries.slice().reverse().map(e => {
              const s = effectivenessScores[e.filename]
              const color = s.score >= 7 ? '#30d158' : s.score >= 4 ? '#ff9f0a' : '#ff453a'
              return (
                <div key={e.filename} style={{ display: 'flex', alignItems: 'flex-start', gap: 14 }}>
                  {/* Score badge */}
                  <div style={{
                    width: 36,
                    height: 36,
                    borderRadius: 8,
                    background: `${color}18`,
                    border: `1px solid ${color}44`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 14,
                    fontWeight: 700,
                    color,
                    flexShrink: 0
                  }}>
                    {s.score}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 3 }}>
                      <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text)' }}>{e.subject}</span>
                      <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{e.date}</span>
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.5 }}>{s.reason}</div>
                    {/* Score bar */}
                    <div style={{ marginTop: 6, height: 3, background: 'rgba(255,255,255,0.07)', borderRadius: 2 }}>
                      <div style={{ width: `${s.score * 10}%`, height: '100%', background: color, borderRadius: 2, transition: 'width 0.5s' }} />
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Stat cards */}
      {entries.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12, marginBottom: 20 }}>
          {[
            { label: 'Total Entries', value: totalEntries, sub: 'all time' },
            { label: 'This Month', value: thisMonth, sub: `in ${now.toLocaleDateString('en-US', { month: 'long' })}` },
            { label: 'Avg Mood', value: `${avgMood} / 5`, sub: 'across all entries' },
            { label: 'Avg Length', value: `${avgWords}`, sub: 'words per entry' }
          ].map(({ label, value, sub }) => (
            <div key={label} style={{
              background: 'var(--surface)',
              border: '1px solid var(--border)',
              borderRadius: 12,
              padding: '16px 18px'
            }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: 8 }}>
                {label}
              </div>
              <div style={{ fontSize: 22, fontWeight: 700, color: 'var(--text)', marginBottom: 4 }}>
                {value}
              </div>
              <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{sub}</div>
            </div>
          ))}
        </div>
      )}

      {/* Mood distribution donut */}
      {moodDist.length > 0 && (
        <div className="chart-card" style={{ display: 'flex', alignItems: 'center', gap: 32 }}>
          <div style={{ flexShrink: 0 }}>
            <div className="chart-title">Mood Distribution</div>
            <PieChart width={180} height={180}>
              <Pie
                data={moodDist}
                cx={90}
                cy={90}
                innerRadius={52}
                outerRadius={80}
                paddingAngle={2}
                dataKey="value"
                stroke="none"
              >
                {moodDist.map((entry, i) => (
                  <Cell key={i} fill={entry.color} />
                ))}
              </Pie>
              <Tooltip
                contentStyle={{ background: '#1c1c1e', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 8, fontSize: 13 }}
                formatter={(v: number, _: any, props: any) => [`${v} entries (${Math.round(v / totalEntries * 100)}%)`, props.payload.name]}
              />
            </PieChart>
          </div>
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8 }}>
            {moodDist.map(({ name, value, color }) => (
              <div key={name} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ width: 10, height: 10, borderRadius: '50%', background: color, flexShrink: 0 }} />
                <div style={{ flex: 1, fontSize: 13, color: 'var(--text)' }}>{name}</div>
                <div style={{ fontSize: 13, color: 'var(--text-secondary)', minWidth: 60, textAlign: 'right' }}>
                  {value} {value === 1 ? 'entry' : 'entries'}
                </div>
                <div style={{ width: 80, height: 4, background: 'rgba(255,255,255,0.08)', borderRadius: 2, overflow: 'hidden' }}>
                  <div style={{ width: `${(value / totalEntries) * 100}%`, height: '100%', background: color, borderRadius: 2 }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* AI Insights */}
      {hasApiKey ? (
        <div>
          <div className="period-selector">
            {['last month', 'last 3 months', 'this year'].map(p => (
              <button key={p} className={`period-btn ${period === p ? 'active' : ''}`} onClick={() => setPeriod(p)}>
                {p.charAt(0).toUpperCase() + p.slice(1)}
              </button>
            ))}
            <button
              className="save-btn"
              style={{ marginLeft: 'auto', marginTop: 0 }}
              onClick={handleGenerateInsights}
              disabled={loading || entries.length === 0}
            >
              {loading ? 'Generating...' : 'Generate Insights'}
            </button>
          </div>

          {loading && (
            <div className="loading">
              <div className="spinner" />
              Claude is reading your journal...
            </div>
          )}

          {insights && !loading && (
            <>
              {insights.error ? (
                <div style={{ color: '#ff453a', padding: 16 }}>{insights.error}</div>
              ) : (
                <>
                  {insights.moodTrend && (
                    <div className="mood-trend">"{insights.moodTrend}"</div>
                  )}
                  <div className="narrative-card">
                    <div className="narrative-label">Claude's Reading</div>
                    <div className="narrative-text">{insights.narrative}</div>
                    {insights.topThemes?.length > 0 && (
                      <div className="themes-row">
                        {insights.topThemes.map(t => (
                          <span key={t} className="theme-tag">{t}</span>
                        ))}
                      </div>
                    )}
                  </div>
                  {insights.suggestion && (
                    <div className="suggestion-card">
                      <div className="suggestion-label">Gentle nudge</div>
                      <div className="suggestion-text">{insights.suggestion}</div>
                    </div>
                  )}
                </>
              )}
            </>
          )}

          {!insights && !loading && entries.length > 0 && (
            <div style={{ color: 'var(--text-secondary)', fontSize: 14, marginTop: 8 }}>
              Select a period and click Generate Insights for a personal narrative from Claude.
            </div>
          )}
        </div>
      ) : (
        <div className="chart-card" style={{ textAlign: 'center', padding: '32px' }}>
          <div style={{ fontSize: 32, marginBottom: 12 }}>🔑</div>
          <div style={{ color: 'var(--text-secondary)', fontSize: 14, lineHeight: 1.6 }}>
            Add your Anthropic API key in Settings to unlock<br />
            AI-generated insights and narrative analysis.
          </div>
        </div>
      )}
    </div>
  )
}
