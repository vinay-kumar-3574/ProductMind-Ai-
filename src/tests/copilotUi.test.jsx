import React from 'react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { CopilotPage } from '../pages/CopilotPage'
import { copilotService } from '../services/api/copilotService'
import { useWorkspace } from '../context/WorkspaceContext'
import { useApp } from '../context/AppContext'

vi.mock('../services/api/copilotService', () => ({
  copilotService: {
    getConversations: vi.fn(),
    getConversation: vi.fn(),
    createConversation: vi.fn(),
    sendMessage: vi.fn(),
    archiveConversation: vi.fn(),
  },
}))

vi.mock('../services/api/apiClient', () => ({
  isBackendConfigured: vi.fn(() => false),
}))

vi.mock('../context/WorkspaceContext', () => ({
  useWorkspace: vi.fn(),
}))

vi.mock('../context/AppContext', () => ({
  useApp: vi.fn(),
}))

describe('AI Copilot Split-Pane UI', () => {
  const addToast = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()
    window.HTMLElement.prototype.scrollIntoView = vi.fn()
    Object.assign(navigator, {
      clipboard: { writeText: vi.fn() },
    })
    useApp.mockReturnValue({ addToast })
    useWorkspace.mockReturnValue({
      currentWorkspaceId: 'ws-demo',
      currentWorkspace: { id: 'ws-demo', name: 'Acme Corp' },
    })
  })

  it('renders header, split-pane layout, empty state starter prompts, and triggers starter prompt + copy toast', async () => {
    copilotService.getConversations.mockResolvedValue({ conversations: [], total: 0 })
    copilotService.sendMessage.mockResolvedValue({
      conversation: { id: 'c-1', title: 'Common complaints', lastMessageAt: '2026-12-02T10:00:00Z' },
      userMessage: { id: 'u-1', role: 'user', content: 'What are the common customer complaints?', status: 'completed' },
      assistantMessage: {
        id: 'a-1',
        role: 'assistant',
        content: '- Slow table exports\n- Missing Slack alerts',
        status: 'completed',
        evidence: [],
      },
    })

    render(
      <MemoryRouter>
        <CopilotPage />
      </MemoryRouter>
    )

    expect(screen.getByText('Your product thinking partner')).toBeInTheDocument()
    expect(screen.getByText('AI Copilot')).toBeInTheDocument()
    expect(screen.getByText('Explore your workspace. Connect the dots. Decide with context.')).toBeInTheDocument()
    expect(screen.getByText('Copilot Sessions')).toBeInTheDocument()
    expect(screen.getByText('Demo Simulation')).toBeInTheDocument()
    expect(
      screen.getByText('Simulated workspace answers · Verify important decisions against original customer evidence.')
    ).toBeInTheDocument()

    await waitFor(() => expect(screen.getByText('A clearer perspective on your product.')).toBeInTheDocument())

    // Click one of the 4 starter prompts
    fireEvent.click(screen.getByText('What are the common customer complaints?'))

    await waitFor(() => expect(screen.getByText('ProductMind Copilot')).toBeInTheDocument())
    expect(screen.getByText('Feature evidence')).toBeInTheDocument()

    // Copy response button dispatches toast
    fireEvent.click(screen.getByRole('button', { name: 'Copy response' }))
    expect(addToast).toHaveBeenCalledWith('Response copied', 'info')
  })
})
