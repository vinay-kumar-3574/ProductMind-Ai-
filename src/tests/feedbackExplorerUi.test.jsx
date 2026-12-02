import React from 'react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { FeedbackPage } from '../pages/FeedbackPage'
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

vi.mock('../services/api/feedbackService', () => ({
  feedbackService: {
    getFeedbackList: vi.fn(),
    getFeedbackAnalysis: vi.fn(),
  },
}))

describe('Customer Feedback Explorer UI', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    useWorkspace.mockReturnValue({
      currentWorkspace: { id: 'ws-demo', name: 'Acme Corp' },
    })
    useApp.mockReturnValue({
      feedback: [
        {
          id: 'fb-1024',
          title: 'Slow table rendering on 5k rows',
          description: 'Filtering large datasets takes 4+ seconds.',
          customer: 'Maya Singh',
          company: 'Northstar Labs',
          category: 'Performance',
          sentiment: 'Negative',
          priority: 'High',
          tags: ['latency'],
          sourceType: 'manual',
          date: '2026-12-01',
          aiStatus: 'Completed',
          analysis: { category: 'Performance', sentiment: 'Negative', confidence: 0.94 },
        },
        {
          id: 'fb-1025',
          title: 'Add Okta SCIM provisioning',
          description: 'Enterprise IT requires automated role sync.',
          customer: 'Liam Chen',
          company: 'Vertex Cloud',
          category: 'Integrations',
          sentiment: 'Neutral',
          priority: 'Urgent',
          tags: ['sso'],
          sourceType: 'support_ticket',
          date: '2026-12-02',
          aiStatus: 'Awaiting Analysis',
          analysis: null,
        },
      ],
      features: [{ id: 'feat-1', name: 'Data Grid Virtualization', score: 9.2 }],
      addFeedback: vi.fn(),
      updateFeedback: vi.fn(),
      deleteFeedback: vi.fn(),
      bulkUpdateFeedback: vi.fn(),
      bulkDeleteFeedback: vi.fn(),
      importFeedbackBatch: vi.fn(),
      savedViews: [],
      setSavedViews: vi.fn(),
      addToast: vi.fn(),
    })
  })

  it('renders Swiss-grid Feedback Explorer without DemoModeBanner and supports Table/Card switching', () => {
    render(
      <MemoryRouter initialEntries={['/feedback']}>
        <FeedbackPage />
      </MemoryRouter>
    )

    expect(screen.queryByText(/Connected to Backend API/i)).not.toBeInTheDocument()
    expect(screen.getByText('[INTELLIGENCE CORPUS]')).toBeInTheDocument()
    expect(screen.getByText('Customer Feedback Explorer')).toBeInTheDocument()
    expect(screen.getByText(/1 \/ 2 records analyzed/)).toBeInTheDocument()

    // Nav switcher
    expect(screen.getByText('Feedback Records & Triage')).toBeInTheDocument()
    expect(screen.getByText('AI Insights & Clustering')).toBeInTheDocument()
    expect(screen.getByText('NLP Intelligence')).toBeInTheDocument()

    // 4 KPI Cards
    expect(screen.getByText('AI Analyzed')).toBeInTheDocument()
    expect(screen.getByText('Total Corpus')).toBeInTheDocument()
    expect(screen.getByText('In-Flight AI')).toBeInTheDocument()
    expect(screen.getAllByText('Awaiting Analysis').length).toBeGreaterThanOrEqual(1)
    expect(screen.getAllByText('Customer feedback records')).toHaveLength(4)

    // Table view default
    expect(screen.getByText('Slow table rendering on 5k rows')).toBeInTheDocument()
    expect(screen.getByText('Feedback · FB-1024')).toBeInTheDocument()
    expect(screen.getByText('Support Ticket · FB-1025')).toBeInTheDocument()
    expect(screen.getByText('Maya Singh')).toBeInTheDocument()
    expect(screen.getByText('Northstar Labs')).toBeInTheDocument()

    // Switch to Card view
    fireEvent.click(screen.getByRole('button', { name: 'Card' }))
    expect(screen.getAllByRole('button', { name: 'Inspect' }).length).toBe(2)

    // Switch back to Table view and filter by search
    fireEvent.click(screen.getByRole('button', { name: 'Table' }))
    const searchInput = screen.getByPlaceholderText('Search feedback, customers, or companies...')
    fireEvent.change(searchInput, { target: { value: 'Northstar' } })
    expect(screen.getByText('Slow table rendering on 5k rows')).toBeInTheDocument()
    expect(screen.queryByText('Add Okta SCIM provisioning')).not.toBeInTheDocument()
  })

  it('opens Add Feedback and Feedback Inspection modals cleanly', () => {
    render(
      <MemoryRouter initialEntries={['/feedback']}>
        <FeedbackPage />
      </MemoryRouter>
    )

    fireEvent.click(screen.getByRole('button', { name: 'Add Feedback' }))
    expect(screen.getByText('Record New Customer Feedback')).toBeInTheDocument()
    expect(screen.getByText('Acme Corp · Customer evidence')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))

    fireEvent.click(screen.getByText('Slow table rendering on 5k rows'))
    expect(screen.getByText('Feedback Detail & AI Classification')).toBeInTheDocument()
    expect(screen.getByText('Feedback Intelligence Agent')).toBeInTheDocument()
  })
})
