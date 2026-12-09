import React, { useState, useRef, useEffect, useCallback } from 'react'
import { Link } from 'react-router-dom'
import { useApp } from '../context/AppContext'
import { useWorkspace } from '../context/WorkspaceContext'
import { copilotService } from '../services/api/copilotService'
import { authService } from '../services/api/authService'
import { isBackendConfigured } from '../services/api/apiClient'
import {
  Bot,
  Sparkles,
  Send,
  Plus,
  Trash2,
  Copy,
  ArrowUpRight,
  AlertTriangle,
  RefreshCw,
  FolderOpen,
} from 'lucide-react'
import { MarkdownRenderer } from '../components/common'
import './copilot.css'

function generateRequestId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `req-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

const STARTER_PROMPTS = [
  'What are the common customer complaints?',
  'Which features should we prioritize next?',
  'Explain the prioritization results',
  'What are our most-used features?',
]

export function CopilotPage() {
  const { addToast } = useApp()
  const { currentWorkspace, currentWorkspaceId } = useWorkspace()

  const [conversations, setConversations] = useState([])
  const [activeConversationId, setActiveConversationId] = useState(null)
  const [messages, setMessages] = useState([])
  const [inputText, setInputText] = useState('')

  const [isLoadingList, setIsLoadingList] = useState(false)
  const [isLoadingMessages, setIsLoadingMessages] = useState(false)
  const [isSending, setIsSending] = useState(false)

  const [listError, setListError] = useState(null)
  const [chatError, setChatError] = useState(null)
  const [failedSubmission, setFailedSubmission] = useState(null)

  const workspaceEpochRef = useRef(0)
  const conversationEpochRef = useRef(0)
  const inFlightSendRef = useRef(false)
  const messagesEndRef = useRef(null)

  const activeConversation = conversations.find((c) => c.id === activeConversationId) || null
  const isLiveBackend = isBackendConfigured()
  const sessionUserFirstName =
    authService.getCurrentSession()?.user?.name?.split(' ')[0] || 'Alex'

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, isSending, failedSubmission])

  const loadMessages = useCallback(
    async (conversationId, wsId, wsEpoch) => {
      if (!conversationId || !wsId) {
        setMessages([])
        return
      }
      const convEpoch = ++conversationEpochRef.current
      setIsLoadingMessages(true)
      setChatError(null)
      try {
        const res = await copilotService.getConversation(conversationId, wsId)
        if (
          workspaceEpochRef.current !== wsEpoch ||
          conversationEpochRef.current !== convEpoch
        ) {
          return
        }
        setMessages(res.messages || [])
      } catch (err) {
        if (
          workspaceEpochRef.current !== wsEpoch ||
          conversationEpochRef.current !== convEpoch
        ) {
          return
        }
        setMessages([])
        setChatError(err?.message || 'Failed to load conversation messages.')
      } finally {
        if (
          workspaceEpochRef.current === wsEpoch &&
          conversationEpochRef.current === convEpoch
        ) {
          setIsLoadingMessages(false)
        }
      }
    },
    []
  )

  const loadConversations = useCallback(
    async (wsId) => {
      const wsEpoch = ++workspaceEpochRef.current
      conversationEpochRef.current += 1
      setConversations([])
      setActiveConversationId(null)
      setMessages([])
      setListError(null)
      setChatError(null)
      setFailedSubmission(null)

      if (!wsId) return

      setIsLoadingList(true)
      try {
        const res = await copilotService.getConversations(wsId)
        if (workspaceEpochRef.current !== wsEpoch) return
        const list = res.conversations || []
        setConversations(list)
        if (list.length > 0) {
          setActiveConversationId(list[0].id)
          await loadMessages(list[0].id, wsId, wsEpoch)
        }
      } catch (err) {
        if (workspaceEpochRef.current !== wsEpoch) return
        setListError(err?.message || 'Failed to load Copilot conversations.')
      } finally {
        if (workspaceEpochRef.current === wsEpoch) {
          setIsLoadingList(false)
        }
      }
    },
    [loadMessages]
  )

  useEffect(() => {
    loadConversations(currentWorkspaceId)
  }, [currentWorkspaceId, loadConversations])

  const handleSelectConversation = async (conversationId) => {
    if (!currentWorkspaceId || conversationId === activeConversationId) return
    setActiveConversationId(conversationId)
    setFailedSubmission(null)
    setChatError(null)
    await loadMessages(conversationId, currentWorkspaceId, workspaceEpochRef.current)
  }

  const handleNewChat = async () => {
    if (!currentWorkspaceId || isSending) return
    const wsEpoch = workspaceEpochRef.current
    try {
      const created = await copilotService.createConversation(currentWorkspaceId, {
        title: `Strategy Session ${conversations.length + 1}`,
        requestId: generateRequestId(),
      })
      if (workspaceEpochRef.current !== wsEpoch) return
      setConversations((prev) => [created, ...prev])
      setActiveConversationId(created.id)
      setMessages([])
      setChatError(null)
      setFailedSubmission(null)
      addToast('New Copilot session created', 'info')
    } catch (err) {
      addToast(err?.message || 'Failed to create conversation', 'error')
    }
  }

  const handleArchiveConversation = async (e, conversationId) => {
    e.stopPropagation()
    if (!currentWorkspaceId || conversations.length <= 1) return
    const wsEpoch = workspaceEpochRef.current
    try {
      await copilotService.archiveConversation(conversationId, currentWorkspaceId)
      if (workspaceEpochRef.current !== wsEpoch) return
      const remaining = conversations.filter((c) => c.id !== conversationId)
      setConversations(remaining)
      if (activeConversationId === conversationId) {
        setFailedSubmission(null)
        setChatError(null)
        if (remaining.length > 0) {
          setActiveConversationId(remaining[0].id)
          await loadMessages(remaining[0].id, currentWorkspaceId, wsEpoch)
        } else {
          setActiveConversationId(null)
          setMessages([])
        }
      }
      addToast('Conversation archived', 'info')
    } catch (err) {
      addToast(err?.message || 'Failed to archive conversation', 'error')
    }
  }

  const submitMessage = async ({ text, conversationId, requestId }) => {
    if (!currentWorkspaceId || inFlightSendRef.current) return
    const trimmed = (text || '').trim()
    if (!trimmed) return

    const wsIdAtSend = currentWorkspaceId
    const wsEpochAtSend = workspaceEpochRef.current
    const convEpochAtSend = conversationEpochRef.current
    const effectiveRequestId = requestId || generateRequestId()

    inFlightSendRef.current = true
    setIsSending(true)
    setChatError(null)
    setFailedSubmission(null)

    if (!requestId) {
      setInputText('')
    }

    const optimisticUserMsg = {
      id: `temp-${effectiveRequestId}`,
      role: 'user',
      content: trimmed,
      createdAt: new Date().toISOString(),
      status: 'sending',
      requestId: effectiveRequestId,
    }

    setMessages((prev) => {
      const existingIndex = prev.findIndex(
        (m) =>
          m.id === `temp-${effectiveRequestId}` ||
          (m.requestId && m.requestId === effectiveRequestId)
      )
      if (existingIndex >= 0) {
        const updated = [...prev]
        updated[existingIndex] = {
          ...updated[existingIndex],
          content: trimmed,
          status: 'sending',
          errorMessage: null,
        }
        return updated
      }
      return [...prev, optimisticUserMsg]
    })

    const streamingAssistantId = `stream-${effectiveRequestId}`
    try {
      const canStream =
        typeof copilotService.streamMessage === 'function' &&
        typeof ReadableStream !== 'undefined' &&
        typeof fetch === 'function'

      const result = canStream
        ? await copilotService.streamMessage({
            workspaceId: wsIdAtSend,
            conversationId,
            message: trimmed,
            requestId: effectiveRequestId,
            onMeta: (meta) => {
              if (workspaceEpochRef.current !== wsEpochAtSend) return
              if (meta?.conversation) {
                const returnedConv = meta.conversation
                setConversations((prev) => {
                  const exists = prev.some((c) => c.id === returnedConv.id)
                  const updated = exists
                    ? prev.map((c) => (c.id === returnedConv.id ? returnedConv : c))
                    : [returnedConv, ...prev]
                  return [...updated].sort(
                    (a, b) => new Date(b.lastMessageAt || 0) - new Date(a.lastMessageAt || 0)
                  )
                })
                setActiveConversationId(returnedConv.id)
              }
            },
            onToken: (delta) => {
              if (workspaceEpochRef.current !== wsEpochAtSend) return
              setMessages((prev) => {
                const idx = prev.findIndex((m) => m.id === streamingAssistantId)
                if (idx >= 0) {
                  const next = [...prev]
                  next[idx] = {
                    ...next[idx],
                    content: `${next[idx].content || ''}${delta}`,
                  }
                  return next
                }
                return [
                  ...prev,
                  {
                    id: streamingAssistantId,
                    role: 'assistant',
                    content: delta,
                    status: 'streaming',
                    createdAt: new Date().toISOString(),
                    evidence: [],
                  },
                ]
              })
            },
          })
        : await copilotService.sendMessage({
            workspaceId: wsIdAtSend,
            conversationId,
            message: trimmed,
            requestId: effectiveRequestId,
          })

      if (workspaceEpochRef.current !== wsEpochAtSend) {
        return
      }

      const returnedConv = result.conversation
      if (returnedConv) {
        setConversations((prev) => {
          const exists = prev.some((c) => c.id === returnedConv.id)
          const updated = exists
            ? prev.map((c) => (c.id === returnedConv.id ? returnedConv : c))
            : [returnedConv, ...prev]
          return [...updated].sort(
            (a, b) => new Date(b.lastMessageAt || 0) - new Date(a.lastMessageAt || 0)
          )
        })
        setActiveConversationId(returnedConv.id)
      }

      const sameConvView =
        conversationId === null
          ? conversationEpochRef.current === convEpochAtSend
          : activeConversationId === conversationId &&
            conversationEpochRef.current === convEpochAtSend

      if (sameConvView) {
        setMessages((prev) => {
          const filtered = prev.filter(
            (m) =>
              m.id !== `temp-${effectiveRequestId}` &&
              m.id !== streamingAssistantId &&
              m.requestId !== effectiveRequestId
          )
          const next = [...filtered]
          for (const msg of [result.userMessage, result.assistantMessage]) {
            if (!msg) continue
            const idx = next.findIndex((m) => m.id === msg.id)
            if (idx >= 0) {
              next[idx] = msg
            } else {
              next.push(msg)
            }
          }
          return next
        })
      }
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.id !== streamingAssistantId))
      if (workspaceEpochRef.current !== wsEpochAtSend) {
        return
      }
      const errMsg = err?.message || 'Failed to get response from Copilot.'
      setChatError(errMsg)
      setFailedSubmission({
        text: trimmed,
        conversationId,
        requestId: effectiveRequestId,
        error: errMsg,
        status: err?.status || 500,
      })
      setMessages((prev) =>
        prev.map((m) =>
          m.id === `temp-${effectiveRequestId}` || m.requestId === effectiveRequestId
            ? { ...m, status: 'failed', errorMessage: errMsg }
            : m
        )
      )
    } finally {
      inFlightSendRef.current = false
      setIsSending(false)
    }
  }

  const handleSend = (textToSend = inputText) => {
    submitMessage({
      text: textToSend,
      conversationId: activeConversationId,
      requestId: null,
    })
  }

  const handleRetry = () => {
    if (!failedSubmission || isSending) return
    submitMessage({
      text: failedSubmission.text,
      conversationId: failedSubmission.conversationId || activeConversationId,
      requestId: failedSubmission.requestId,
    })
  }

  const copyMessage = (text) => {
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(text)
    }
    addToast('Response copied', 'info')
  }

  if (!currentWorkspaceId) {
    return (
      <div className="cp-root">
        <div className="cp-ambient-backdrop" aria-hidden="true" />
        <div className="cp-content max-w-3xl mx-auto py-12">
          <div className="cp-panel p-8 text-center space-y-3">
            <FolderOpen className="w-10 h-10 text-[var(--cp-primary)] mx-auto" />
            <h2 className="text-[15px] font-semibold text-[var(--cp-foreground)]">
              No Workspace Selected
            </h2>
            <p className="text-[12px] text-[var(--cp-muted-foreground)]">
              Select or create a workspace to start an evidence-grounded Product Copilot session.
            </p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="cp-root">
      <div className="cp-ambient-backdrop" aria-hidden="true" />

      <div className="cp-content space-y-5 max-w-7xl mx-auto">
        {/* Page Header Architecture */}
        <div>
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full font-mono text-[10px] uppercase tracking-[1.2px] text-[var(--cp-primary)] bg-[color-mix(in_oklch,var(--cp-primary)_11%,transparent)] border border-[color-mix(in_oklch,var(--cp-primary)_28%,transparent)] mb-2">
            Your product thinking partner
          </span>
          <h1 className="text-[24px] sm:text-[27px] font-semibold tracking-[-0.02em] text-[var(--cp-foreground)] leading-tight">
            AI Copilot
          </h1>
          <p className="text-[12px] text-[var(--cp-muted-foreground)] mt-1">
            Explore your workspace. Connect the dots. Decide with context.
          </p>
        </div>

        {/* Dual-Pane Split Layout Container */}
        <div className="cp-panel">
          <div className="cp-chat-layout">
            {/* Left Pane: Sessions Sidebar */}
            <aside className="cp-sessions-aside" aria-label="Copilot Sessions">
              <div className="flex items-center justify-between pb-3 mb-3 border-b border-[var(--cp-border)]">
                <span className="text-[12px] font-semibold text-[var(--cp-foreground)]">
                  Copilot Sessions
                </span>
                <button
                  type="button"
                  onClick={handleNewChat}
                  disabled={isSending}
                  aria-label="New conversation"
                  title="New conversation"
                  className="p-1.5 rounded-[6px] text-[var(--cp-muted-foreground)] hover:text-[var(--cp-foreground)] hover:bg-[var(--cp-secondary)] disabled:opacity-40 cursor-pointer transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>

              {isLoadingList ? (
                <div className="text-[12px] text-[var(--cp-muted-foreground)] py-6 text-center">
                  Loading sessions...
                </div>
              ) : listError ? (
                <div className="p-3 rounded-[6px] bg-[color-mix(in_oklch,var(--cp-destructive)_10%,transparent)] border border-[color-mix(in_oklch,var(--cp-destructive)_26%,transparent)] text-[var(--cp-destructive)] text-[11.5px] space-y-2">
                  <p>{listError}</p>
                  <button
                    type="button"
                    onClick={() => loadConversations(currentWorkspaceId)}
                    className="inline-flex items-center gap-1 font-medium underline cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" /> Retry
                  </button>
                </div>
              ) : conversations.length === 0 ? (
                <div className="text-[11.5px] text-[var(--cp-muted-foreground)] py-4 leading-relaxed">
                  No sessions yet. Select a starter prompt or ask a question below.
                </div>
              ) : (
                <div className="cp-session-list">
                  {conversations.map((chat, idx) => {
                    const chatId = chat.id || chat._id || chat.conversation_id || `session-${idx}`
                    const chatTitle = chat.title || 'Untitled Session'
                    const isSelected = chatId === activeConversationId
                    const disableArchive = conversations.length <= 1
                    return (
                      <div
                        key={chatId}
                        role="button"
                        tabIndex={0}
                        onClick={() => handleSelectConversation(chatId)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault()
                            handleSelectConversation(chatId)
                          }
                        }}
                        className={`cp-session-item ${isSelected ? 'is-active' : ''}`}
                      >
                        <span className="truncate min-w-0 flex-1">{chatTitle}</span>
                        <button
                          type="button"
                          disabled={disableArchive}
                          onClick={(e) => handleArchiveConversation(e, chatId)}
                          aria-label={`Archive ${chatTitle}`}
                          title="Archive conversation"
                          className="cp-session-delete"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    )
                  })}
                </div>
              )}
            </aside>

            {/* Right Pane: Conversation Surface */}
            <section className="cp-chat-main" aria-label="Copilot Conversation">
              {/* Top Conversation Status Bar */}
              <div className="flex items-center justify-between gap-3 pb-3.5 border-b border-[var(--cp-border)]">
                <h2 className="text-[14px] font-semibold text-[var(--cp-foreground)] truncate">
                  {activeConversation?.title || 'Strategy Session'}
                </h2>

                {isLiveBackend ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium text-[var(--cp-positive)] bg-[color-mix(in_oklch,var(--cp-positive)_11%,transparent)] border border-[color-mix(in_oklch,var(--cp-positive)_25%,transparent)] shrink-0">
                    <span className="w-1.5 h-1.5 rounded-full bg-[var(--cp-positive)] animate-pulse" />
                    <span>Live Workspace</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium text-[var(--cp-caution)] bg-[color-mix(in_oklch,var(--cp-caution)_11%,transparent)] border border-[color-mix(in_oklch,var(--cp-caution)_25%,transparent)] shrink-0">
                    <span className="w-1.5 h-1.5 rounded-full bg-[var(--cp-caution)] animate-pulse" />
                    <span>Demo Simulation</span>
                  </span>
                )}
              </div>

              {/* Chat Message Thread */}
              <div className="cp-chat-messages">
                {isLoadingMessages ? (
                  <div className="text-[12px] text-[var(--cp-muted-foreground)] py-10 text-center">
                    Loading conversation history...
                  </div>
                ) : messages.length === 0 && !failedSubmission && !chatError ? (
                  /* Empty State (Zero Messages) */
                  <div className="cp-empty-hero">
                    <div className="cp-empty-icon">
                      <Bot size={26} />
                    </div>
                    <h3 className="text-[20px] font-semibold tracking-[-0.015em] text-[var(--cp-foreground)]">
                      A clearer perspective on your product.
                    </h3>
                    <p className="text-[12px] text-[var(--cp-muted-foreground)] mt-1.5">
                      What&apos;s on your mind, {sessionUserFirstName}?
                    </p>

                    <div className="cp-starter-grid">
                      {STARTER_PROMPTS.map((prompt) => (
                        <button
                          key={prompt}
                          type="button"
                          disabled={isSending}
                          onClick={() => handleSend(prompt)}
                          className="cp-starter-card"
                        >
                          <span className="leading-snug">{prompt}</span>
                          <ArrowUpRight className="w-3.5 h-3.5 text-[var(--cp-muted-foreground)] shrink-0 mt-0.5" />
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  messages.map((msg) => {
                    const isUser = msg.role === 'user'
                    const isFailed = msg.status === 'failed'

                    if (isUser) {
                      return (
                        <div key={msg.id} className="cp-bubble user">
                          <div>{msg.content}</div>
                          {isFailed && (
                            <div className="flex items-center gap-1.5 text-[var(--cp-destructive)] text-[10.5px] font-medium mt-2">
                              <AlertTriangle className="w-3 h-3 shrink-0" />
                              <span>Message not delivered</span>
                            </div>
                          )}
                        </div>
                      )
                    }

                    return (
                      <div key={msg.id} className="cp-bubble assistant">
                        <div className="cp-assistant-header">
                          <Sparkles className="w-3.5 h-3.5 shrink-0" />
                          <span>ProductMind Copilot</span>
                        </div>

                        {isFailed ? (
                          <div className="text-[var(--cp-destructive)] space-y-1">
                            <div className="font-medium">Generation Failed</div>
                            <p className="text-[var(--cp-muted-foreground)]">
                              {msg.errorMessage || 'Unable to generate response.'}
                            </p>
                          </div>
                        ) : (
                          <>
                            <div className="text-[12px] leading-[1.8]">
                              <MarkdownRenderer content={msg.content} />
                            </div>

                            <div className="cp-bubble-actions">
                              <div className="flex items-center flex-wrap gap-1.5">
                                {msg.evidence && msg.evidence.length > 0 ? (
                                  msg.evidence.map((ev, idx) => (
                                    <Link
                                      key={ev.entityId || idx}
                                      to={ev.path || '/prioritization'}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-[var(--cp-border)] text-[11px] font-medium text-[var(--cp-foreground)] hover:bg-[var(--cp-background)] transition-colors"
                                    >
                                      <span>{ev.label}</span>
                                      {ev.count ? (
                                        <span className="font-mono text-[10px] text-[var(--cp-muted-foreground)]">
                                          ({ev.count})
                                        </span>
                                      ) : null}
                                      <ArrowUpRight className="w-3 h-3 text-[var(--cp-muted-foreground)]" />
                                    </Link>
                                  ))
                                ) : (
                                  <Link
                                    to="/prioritization"
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-[var(--cp-border)] text-[11px] font-medium text-[var(--cp-foreground)] hover:bg-[var(--cp-background)] transition-colors"
                                  >
                                    <span>Feature evidence</span>
                                    <ArrowUpRight className="w-3 h-3 text-[var(--cp-muted-foreground)]" />
                                  </Link>
                                )}
                              </div>

                              <button
                                type="button"
                                onClick={() => copyMessage(msg.content)}
                                className="p-1.5 rounded-[5px] text-[var(--cp-muted-foreground)] hover:text-[var(--cp-foreground)] hover:bg-[var(--cp-background)] transition-colors cursor-pointer"
                                title="Copy response"
                                aria-label="Copy response"
                              >
                                <Copy className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    )
                  })
                )}

                {failedSubmission && (
                  <div className="p-3.5 rounded-[7px] bg-[color-mix(in_oklch,var(--cp-destructive)_10%,transparent)] border border-[color-mix(in_oklch,var(--cp-destructive)_28%,transparent)] text-[12px] space-y-2">
                    <div className="flex items-center gap-1.5 font-medium text-[var(--cp-destructive)]">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>Request Failed</span>
                    </div>
                    <p className="text-[11.5px] text-[var(--cp-muted-foreground)]">
                      {failedSubmission.error}
                    </p>
                    <button
                      type="button"
                      onClick={handleRetry}
                      disabled={isSending}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[5px] border border-[var(--cp-border)] bg-[var(--cp-secondary)] text-[11px] font-medium text-[var(--cp-foreground)] hover:brightness-110 cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw className="w-3 h-3" /> Retry
                    </button>
                  </div>
                )}

                {chatError && !failedSubmission && (
                  <div className="p-3 rounded-[7px] bg-[color-mix(in_oklch,var(--cp-destructive)_10%,transparent)] border border-[color-mix(in_oklch,var(--cp-destructive)_25%,transparent)] text-[var(--cp-destructive)] text-[12px]">
                    {chatError}
                  </div>
                )}

                {isSending && (
                  <div className="cp-synthesizing">
                    {isLiveBackend
                      ? 'Analyzing workspace data & synthesizing response...'
                      : 'Analyzing demo workspace data & synthesizing response...'}
                  </div>
                )}

                <div ref={messagesEndRef} />
              </div>

              {/* Composer & Grounding Footer */}
              <div className="space-y-2.5 pt-2">
                <div className="cp-composer">
                  <input
                    type="text"
                    value={inputText}
                    disabled={isSending}
                    onChange={(e) => setInputText(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && !isSending && handleSend()}
                    placeholder="Ask anything about feedback, prioritization, analytics, or PRDs..."
                    className="cp-composer-input"
                  />
                  <button
                    type="button"
                    disabled={!inputText.trim() || isSending}
                    onClick={() => handleSend()}
                    aria-label="Send"
                    title="Send message"
                    className="cp-send-btn"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </div>

                <p className="text-center font-mono text-[9px] text-[var(--cp-muted-foreground)] tracking-[0.04em]">
                  Simulated workspace answers · Verify important decisions against original customer evidence.
                </p>
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  )
}

export default CopilotPage
