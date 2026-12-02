import React from 'react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { AggregationPage } from '../pages/AggregationPage'
import { useApp } from '../context/AppContext'
import { useWorkspace } from '../context/WorkspaceContext'

vi.mock('../context/AppContext', () => ({
  useApp: vi.fn(),
}))

vi.mock('../context/WorkspaceContext', () => ({
  useWorkspace: vi.fn(),
}))

vi.mock('../services/api/apiClient', () => ({
  isBackendConfigured: vi.fn(() => false),
  getApiBaseUrl: vi.fn(() => ''),
}))

describe('Feature Request Aggregation UI', () => {
  const addFeatureMock = vi.fn(() => ({ id: 'feat-new-1' }))
  const addToastMock = vi.fn()
  const updateFeedbackMock = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()
    useWorkspace.mockReturnValue({
      currentWorkspace: { id: 'ws-demo', name: 'Acme Corp' },
    })
    useApp.mockReturnValue({
      feedback: [
        {
          id: 'fb-1',
          title: 'Advanced analytics dashboard',
          description: 'We need cohort retention and funnel views in real time.',
          customer: 'Maya Singh',
          company: 'Northstar Labs',
          category: 'Analytics',
          sentiment: 'Negative',
          priority: 'High',
          tags: ['analytics'],
        },
        {
          id: 'fb-2',
          title: 'Slack integration',
          description: 'Send instant alerts into Slack channels on urgent tickets.',
          customer: 'Liam Chen',
          company: 'Vertex Cloud',
          category: 'Integrations',
          sentiment: 'Neutral',
          priority: 'Medium',
          tags: ['slack'],
        },
      ],
      features: [],
      addFeature: addFeatureMock,
      addToast: addToastMock,
      updateFeedback: updateFeedbackMock,
    })
  })

  it('renders cluster pipeline header, status strip, search filtering, and Run AI Grouping toast', () => {
    render(
      <MemoryRouter initialEntries={['/aggregation']}>
        <AggregationPage />
      </MemoryRouter>
    )

    expect(screen.queryByText(/Connected to Backend API/i)).not.toBeInTheDocument()
    expect(screen.getByText('PRODUCT INTELLIGENCE WORKSPACE')).toBeInTheDocument()
    expect(screen.getByText('Feature Request Aggregation')).toBeInTheDocument()
    expect(screen.getByText('Cluster Pipeline')).toBeInTheDocument()
    expect(screen.getByText('Demo Simulation Mode')).toBeInTheDocument()
    expect(screen.getByText(/feature groups · \d+ customer signals/)).toBeInTheDocument()

    // Run AI Grouping in demo mode
    fireEvent.click(screen.getByRole('button', { name: 'Run AI Grouping' }))
    expect(addToastMock).toHaveBeenCalledWith(
      'Demo groups refreshed from customer feedback',
      'success'
    )

    // Search filter
    const search = screen.getByPlaceholderText('Search feature groups...')
    fireEvent.change(search, { target: { value: 'Slack' } })
    expect(screen.getByRole('heading', { name: /Slack/i })).toBeInTheDocument()
  })

  it('supports Inspect modal, Detect Duplicates modal, and Approve for Prioritization state transition', () => {
    render(
      <MemoryRouter initialEntries={['/aggregation']}>
        <AggregationPage />
      </MemoryRouter>
    )

    // Detect Duplicates modal
    fireEvent.click(screen.getByRole('button', { name: 'Detect Duplicates' }))
    expect(screen.getByText('Duplicate & Overlapping Request Detection')).toBeInTheDocument()
    expect(screen.getByText('✓ Scan complete')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Done' }))
    expect(screen.queryByText('Duplicate & Overlapping Request Detection')).not.toBeInTheDocument()

    // Inspect modal
    const inspectButtons = screen.getAllByRole('button', { name: /Inspect/i })
    fireEvent.click(inspectButtons[0])
    expect(screen.getByText('Supporting customer evidence')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))

    // Approve for Prioritization turns into disabled Promoted button
    const approveButtons = screen.getAllByRole('button', { name: 'Approve for Prioritization' })
    fireEvent.click(approveButtons[0])
    expect(addFeatureMock).toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Promoted' })).toBeDisabled()
  })
})
