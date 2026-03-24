import Anthropic from '@anthropic-ai/sdk'
import { readFileSync } from 'fs'
import type { JournalEntry } from './storage'

export interface OcrResult {
  transcription: string
  subject: string
  mood: string
  writtenDate: string | null
}

export async function ocrHandwriting(apiKey: string, imagePath: string): Promise<OcrResult> {
  const client = new Anthropic({ apiKey })
  const imageData = readFileSync(imagePath)
  const base64 = imageData.toString('base64')
  const ext = imagePath.toLowerCase()
  const mediaType = ext.endsWith('.png') ? 'image/png' : 'image/jpeg'

  const response = await client.messages.create({
    model: 'claude-opus-4-6',
    max_tokens: 2048,
    messages: [
      {
        role: 'user',
        content: [
          {
            type: 'image',
            source: { type: 'base64', media_type: mediaType, data: base64 }
          },
          {
            type: 'text',
            text: `This is a photo of a handwritten journal entry. The handwriting may be messy, rushed, or hard to read — do your absolute best to decipher it.

Rules for transcription:
- Read every word carefully, even if unclear. Make your best guess for ambiguous letters based on context — do NOT skip words or use "[illegible]" unless truly impossible.
- If a word is unclear, infer from context what it most likely says.
- Preserve the writer's voice, punctuation style, and line breaks.
- Look for a date written at the top (e.g. "March 23", "23/3", "3-23-26") and include it in the transcription.

Then:
- Identify a short subject (3-6 words) summarizing the main theme.
- Identify the mood/emotional tone in 1-2 words (e.g. "Anxious", "Hopeful", "Reflective", "Content", "Frustrated", "Grateful", "Melancholic").
- If you can see a date written on the page, extract it as "writtenDate" in YYYY-MM-DD format (best guess for year if not written). Otherwise null.

Respond ONLY with valid JSON:
{
  "transcription": "the full transcribed text",
  "subject": "short subject here",
  "mood": "Mood",
  "writtenDate": "YYYY-MM-DD or null"
}`
          }
        ]
      }
    ]
  })

  const text = response.content[0].type === 'text' ? response.content[0].text : ''
  const jsonMatch = text.match(/\{[\s\S]*\}/)
  if (!jsonMatch) throw new Error('Could not parse OCR response')
  return JSON.parse(jsonMatch[0]) as OcrResult
}

export interface ChatMessage {
  role: 'user' | 'assistant'
  content: string
}

export async function chatWithTherapist(
  apiKey: string,
  entries: JournalEntry[],
  messages: ChatMessage[],
  onToken: (token: string) => void
): Promise<void> {
  const client = new Anthropic({ apiKey })

  const entriesContext = entries
    .map(e => `[${e.date}] ${e.subject} (${e.mood})\n${e.content}`)
    .join('\n\n---\n\n')

  const systemPrompt = `You are an experienced, deeply compassionate therapist and journaling companion. You have been given full access to this person's private journal — every entry they have ever written — to provide genuinely personalized support, reflection, and insight.

Here are all of their journal entries:

${entriesContext}

How to engage:
- Draw specifically from their actual journal entries — reference real events, specific dates, recurring themes, and patterns you've noticed across entries
- Speak warmly and directly, the way a trusted therapist would in a private session
- Ask thoughtful follow-up questions that help them explore what they're feeling
- Notice emotional patterns, growth arcs, and recurring struggles across their entries
- Be gently honest — don't just validate everything, help them see their situation clearly and compassionately
- Keep responses conversational and human — avoid bullet points, clinical language, or long lists
- Ground your responses in what they've actually written, not generic advice
- If the conversation drifts away from their wellbeing, gently redirect back`

  const stream = await client.messages.stream({
    model: 'claude-opus-4-6',
    max_tokens: 1024,
    system: systemPrompt,
    messages
  })

  for await (const chunk of stream) {
    if (chunk.type === 'content_block_delta' && chunk.delta.type === 'text_delta') {
      onToken(chunk.delta.text)
    }
  }
}

export interface InsightResult {
  narrative: string
  moodTrend: string
  topThemes: string[]
  suggestion: string
}

export interface EffectivenessScore {
  filename: string
  score: number
  reason: string
}

export async function scoreEntries(
  apiKey: string,
  entries: JournalEntry[]
): Promise<EffectivenessScore[]> {
  const client = new Anthropic({ apiKey })

  const entriesPayload = entries
    .map(e => `filename: ${e.filename}\nDate: ${e.date}\nMood: ${e.mood}\nContent:\n${e.content}`)
    .join('\n\n===\n\n')

  const response = await client.messages.create({
    model: 'claude-opus-4-6',
    max_tokens: 2048,
    messages: [{
      role: 'user',
      content: `You are evaluating someone's journal entries for "effectiveness" — how introspective, self-aware, and meaningful each one is. The whole point of journaling is growth, not just venting. Score each entry honestly.

Scoring rubric (1–10):
1–3 (Low): Pure venting or complaining with zero resolution. Repetitive thoughts going in circles. No self-awareness — just reacting. Lazy or surface-level writing. Ends the same place it started.
4–6 (Medium): Some genuine reflection but doesn't fully land. Identifies a problem but doesn't dig into why. Shows effort but stops short of real insight. May raise questions without attempting to answer them.
7–8 (High): Real introspection. Challenges their own thinking. Arrives at a meaningful insight, conclusion, or realization — even if imperfect. Shows growth or a shift in perspective within the entry.
9–10 (Exceptional): Deep self-awareness. Asks hard questions AND works toward answers. Connects patterns. Arrives at clear, actionable conclusions or genuine breakthroughs. Rare.

Entries to score:

${entriesPayload}

Return ONLY valid JSON with no commentary:
{
  "scores": [
    { "filename": "2026-01-04.md", "score": 6, "reason": "Identifies frustration clearly but doesn't push past the surface — ends without resolution." },
    ...
  ]
}`
    }]
  })

  const text = response.content[0].type === 'text' ? response.content[0].text : ''
  const jsonMatch = text.match(/\{[\s\S]*\}/)
  if (!jsonMatch) throw new Error('Could not parse scoring response')
  const parsed = JSON.parse(jsonMatch[0])
  return parsed.scores as EffectivenessScore[]
}

export async function analyzeSelection(
  apiKey: string,
  selectedText: string,
  entry: { date: string; subject: string; mood: string; content: string },
  allEntries: JournalEntry[]
): Promise<string> {
  const client = new Anthropic({ apiKey })

  const otherEntries = allEntries
    .filter(e => e.date !== entry.date)
    .slice(0, 20)
    .map(e => `[${e.date}] ${e.subject} (${e.mood}): ${e.content.slice(0, 200)}`)
    .join('\n')

  const response = await client.messages.create({
    model: 'claude-opus-4-6',
    max_tokens: 350,
    messages: [{
      role: 'user',
      content: `You are an experienced therapist reading someone's private journal.

Current entry (${entry.date}, mood: ${entry.mood}):
"${entry.content}"

Other journal entries for context:
${otherEntries}

The person has highlighted this specific passage:
"${selectedText}"

In 2-4 sharp, specific sentences, give your therapist analysis of this passage. Be insightful and direct — notice what this reveals, connect it to patterns from their other entries if relevant. Speak directly to them (use "you"). No bullet points, just a natural paragraph.`
    }]
  })

  return response.content[0].type === 'text' ? response.content[0].text : ''
}

export async function generateInsights(
  apiKey: string,
  entries: JournalEntry[],
  period: string
): Promise<InsightResult> {
  const client = new Anthropic({ apiKey })

  const entrySummaries = entries
    .slice(0, 30) // last 30 entries
    .map(e => `Date: ${e.date}\nSubject: ${e.subject}\nMood: ${e.mood}\nExcerpt: ${e.content.slice(0, 300)}`)
    .join('\n\n---\n\n')

  const response = await client.messages.create({
    model: 'claude-opus-4-6',
    max_tokens: 1024,
    messages: [
      {
        role: 'user',
        content: `You are a thoughtful, warm journaling companion analyzing someone's personal journal entries for the period: ${period}.

Here are the entries:

${entrySummaries}

Write a personal, insightful analysis as if speaking directly to the writer (use "you"). Be specific, warm, and constructive — not generic. Notice patterns, growth, recurring themes, and moments of clarity.

Respond ONLY with valid JSON:
{
  "narrative": "2-3 paragraph personal narrative about their ${period} journey — what they were thinking about, how it evolved, what stands out",
  "moodTrend": "1 sentence describing the overall emotional arc",
  "topThemes": ["theme1", "theme2", "theme3"],
  "suggestion": "1-2 sentences of a gentle, specific suggestion based on what you noticed"
}`
      }
    ]
  })

  const text = response.content[0].type === 'text' ? response.content[0].text : ''
  const jsonMatch = text.match(/\{[\s\S]*\}/)
  if (!jsonMatch) throw new Error('Could not parse insights response')
  return JSON.parse(jsonMatch[0]) as InsightResult
}
