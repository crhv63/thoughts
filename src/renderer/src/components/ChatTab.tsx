import { useState, useEffect, useRef } from 'react'

interface Message {
  role: 'user' | 'assistant'
  content: string
}

interface Props {
  hasApiKey: boolean
  seedMessages?: Array<{ role: 'user' | 'assistant'; content: string }>
  onSeedConsumed?: () => void
}

const STORAGE_KEY = 'thoughts-chat-history'

export default function ChatTab({ hasApiKey, seedMessages, onSeedConsumed }: Props) {
  const [messages, setMessages] = useState<Message[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY)
      return saved ? JSON.parse(saved) : []
    } catch {
      return []
    }
  })
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [streamingMsg, setStreamingMsg] = useState('')
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(messages))
  }, [messages])

  useEffect(() => {
    if (!seedMessages || seedMessages.length === 0) return
    setMessages(prev => {
      const merged = [...prev, ...seedMessages]
      localStorage.setItem(STORAGE_KEY, JSON.stringify(merged))
      return merged
    })
    onSeedConsumed?.()
  }, [seedMessages])

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, streamingMsg])

  const send = async () => {
    if (!input.trim() || loading || !hasApiKey) return

    const userMsg: Message = { role: 'user', content: input.trim() }
    const newMessages = [...messages, userMsg]
    setMessages(newMessages)
    setInput('')
    setLoading(true)
    setStreamingMsg('')

    // Reset textarea height
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto'
    }

    let accumulated = ''

    const unsubToken = (window.api as any).onChatToken((token: string) => {
      accumulated += token
      setStreamingMsg(accumulated)
    })

    const unsubDone = (window.api as any).onChatDone(() => {
      setMessages(prev => [...prev, { role: 'assistant', content: accumulated }])
      setStreamingMsg('')
      setLoading(false)
      unsubToken()
    })

    const result = await (window.api as any).chatMessage(newMessages)
    if (result?.error) {
      setMessages(prev => [...prev, { role: 'assistant', content: `Something went wrong: ${result.error}` }])
      setStreamingMsg('')
      setLoading(false)
      unsubToken()
      unsubDone()
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      send()
    }
  }

  const clearChat = () => {
    setMessages([])
    localStorage.removeItem(STORAGE_KEY)
  }

  const sendDisabled = loading || !input.trim() || !hasApiKey

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      {/* Header */}
      <div style={{
        padding: '16px 24px 12px',
        borderBottom: '1px solid var(--border)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexShrink: 0
      }}>
        <div>
          <div style={{ fontSize: 16, fontWeight: 600, color: 'var(--text)' }}>Journal Companion</div>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
            A therapist who has read all your entries
          </div>
        </div>
        {messages.length > 0 && (
          <button
            onClick={clearChat}
            style={{
              padding: '5px 12px',
              background: 'transparent',
              border: '1px solid var(--border)',
              borderRadius: 6,
              color: 'var(--text-secondary)',
              fontSize: 12,
              cursor: 'pointer'
            }}
            onMouseEnter={e => { e.currentTarget.style.color = 'var(--text)'; e.currentTarget.style.borderColor = 'rgba(255,255,255,0.2)' }}
            onMouseLeave={e => { e.currentTarget.style.color = 'var(--text-secondary)'; e.currentTarget.style.borderColor = 'var(--border)' }}
          >
            Clear chat
          </button>
        )}
      </div>

      {/* Messages */}
      <div style={{
        flex: 1,
        overflowY: 'auto',
        padding: '24px 32px',
        display: 'flex',
        flexDirection: 'column',
        gap: 16
      }}>
        {messages.length === 0 && !loading && (
          <div style={{
            margin: 'auto',
            textAlign: 'center',
            color: 'var(--text-secondary)',
            paddingBottom: 60
          }}>
            <div style={{ fontSize: 36, marginBottom: 16 }}>💬</div>
            <div style={{ fontSize: 17, fontWeight: 600, color: 'var(--text)', marginBottom: 8 }}>
              What's on your mind?
            </div>
            <div style={{ fontSize: 13, maxWidth: 340, lineHeight: 1.7, color: 'var(--text-secondary)' }}>
              Your companion has read all your journal entries and is here to listen, reflect, and help you understand yourself better.
            </div>
          </div>
        )}

        {messages.map((msg, i) => (
          <div
            key={i}
            style={{
              display: 'flex',
              justifyContent: msg.role === 'user' ? 'flex-end' : 'flex-start'
            }}
          >
            <div style={{
              maxWidth: '72%',
              padding: '11px 16px',
              borderRadius: msg.role === 'user' ? '18px 18px 4px 18px' : '18px 18px 18px 4px',
              background: msg.role === 'user' ? 'var(--accent)' : 'var(--surface)',
              color: msg.role === 'user' ? 'white' : 'var(--text)',
              fontSize: 14,
              lineHeight: 1.65,
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-word'
            }}>
              {msg.content}
            </div>
          </div>
        ))}

        {loading && !streamingMsg && (
          <div style={{ display: 'flex', justifyContent: 'flex-start' }}>
            <div style={{
              padding: '11px 16px',
              borderRadius: '18px 18px 18px 4px',
              background: 'var(--surface)',
              color: 'var(--text-secondary)',
              fontSize: 14
            }}>
              <span style={{ letterSpacing: 2 }}>···</span>
            </div>
          </div>
        )}

        {loading && streamingMsg && (
          <div style={{ display: 'flex', justifyContent: 'flex-start' }}>
            <div style={{
              maxWidth: '72%',
              padding: '11px 16px',
              borderRadius: '18px 18px 18px 4px',
              background: 'var(--surface)',
              color: 'var(--text)',
              fontSize: 14,
              lineHeight: 1.65,
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-word'
            }}>
              {streamingMsg}
              <span style={{ opacity: 0.4 }}>▋</span>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <div style={{
        padding: '12px 20px 20px',
        borderTop: '1px solid var(--border)',
        display: 'flex',
        gap: 10,
        alignItems: 'flex-end',
        flexShrink: 0
      }}>
        <textarea
          ref={textareaRef}
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          onInput={e => {
            const t = e.currentTarget
            t.style.height = 'auto'
            t.style.height = Math.min(t.scrollHeight, 120) + 'px'
          }}
          placeholder={hasApiKey ? 'Message your journal companion… (Enter to send)' : 'Add your API key in Settings to chat'}
          disabled={loading || !hasApiKey}
          rows={1}
          style={{
            flex: 1,
            padding: '10px 14px',
            background: 'var(--surface)',
            border: '1px solid var(--border)',
            borderRadius: 12,
            color: 'var(--text)',
            fontSize: 14,
            resize: 'none',
            outline: 'none',
            lineHeight: 1.5,
            maxHeight: 120,
            overflowY: 'auto',
            fontFamily: 'inherit',
            transition: 'border-color 0.15s'
          }}
          onFocus={e => { e.currentTarget.style.borderColor = 'rgba(191,90,242,0.4)' }}
          onBlur={e => { e.currentTarget.style.borderColor = 'var(--border)' }}
        />
        <button
          onClick={send}
          disabled={sendDisabled}
          style={{
            width: 38,
            height: 38,
            borderRadius: '50%',
            background: sendDisabled ? 'var(--surface)' : 'var(--accent)',
            border: '1px solid',
            borderColor: sendDisabled ? 'var(--border)' : 'transparent',
            color: sendDisabled ? 'var(--text-secondary)' : 'white',
            fontSize: 18,
            cursor: sendDisabled ? 'default' : 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
            transition: 'all 0.15s',
            lineHeight: 1
          }}
        >
          ↑
        </button>
      </div>
    </div>
  )
}
