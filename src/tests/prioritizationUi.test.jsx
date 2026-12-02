import React from 'react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { PrioritizationPage } from '../pages/PrioritizationPage'
import { useApp } from '../context/AppContext'
import { useWorkspace } from '../context/WorkspaceContext'
import { prioritizationService } from '../services/api/prioritizationService'

vi.mock('../context/AppContext', () => ({
  useApp: vi.fn(),
}))

vi.mock('../context/WorkspaceContext', () => ({
  useWorkspace: vi.fn(),
}))

vi.mock('../services/api/prioritizationService', () => ({
  prioritizationService: {
    getPrioritizationResults: vi.fn(),
    analyzePrioritization: vi.fn(),
  },
}))

describe('Feature Prioritization Matrix UI', () => {
  const addFeatureMock = vi.fn()
  const updateFeatureMock = vi.fn()
  const deleteFeatureMock = vi.fn()
  const addToastMock = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()
    prioritizationService.getPrioritizationResults.mockResolvedValue([])
    useWorkspace.mockReturnValue({
      currentWorkspace: { id: 'ws-demo', name: 'Acme Corp' },
    })
    useApp.mockReturnValue({
      features: [
        {
          id: 'feat-1',
          name: 'Advanced analytics dashboard',
          description: 'Real-time cohort retention and funnel metrics.',
          score: 94,
          status: 'In Development',
          owner: 'Sarah Chen',
          targetRelease: 'v2.4.0',
          category: 'Analytics',
          relatedFeedbackIds: ['fb-1', 'fb-2'],
          comments: [],
        },
        {
          id: 'feat-2',
          name: 'Slack integration',
          description: 'Instant ticket notifications in Slack.',
          score: 89,
          status: 'In Planning',
          owner: 'Alex Rivera',
          targetRelease: 'v2.5.0',
          category: 'Integrations',
          relatedFeedbackIds: ['fb-3'],
          comments: [],
        },
      ],
      feedback: [
        { id: 'fb-1', title: 'Need funnel charts', customer: 'Maya Singh', company: 'Northstar Labs' },
      ],
      addFeature: addFeatureMock,
      updateFeature: updateFeatureMock,
      deleteFeature: deleteFeatureMock,
      addToast: addToastMock,
    })
  })

  it('renders header, formula strip, table/card/kanban views, and sync priority toast', async () => {
    render(
      <MemoryRouter initialEntries={['/prioritization']}>
        <PrioritizationPage />
      </MemoryRouter>
    )

    expect(screen.getByText('AI 6-Factor Model')).toBeInTheDocument()
    expect(screen.getByText('Feature Prioritization Matrix')).toBeInTheDocument()
    expect(screen.getByText('Evidence-based, not instinct-based.')).toBeInTheDocument()
    expect(
      screen.getByText(/Composite = 0\.25 Demand \+ 0\.20 Urgency \+ 0\.20 Business Impact/)
    ).toBeInTheDocument()

    // Table view default
    expect(screen.getByText('94 / 100')).toBeInTheDocument()
    expect(screen.getAllByText('6 / 6 factors')).toHaveLength(2)

    // Sync Priority button triggers toast
    fireEvent.click(screen.getByRole('button', { name: 'Sync Priority' }))
    await waitFor(() =>
      expect(addToastMock).toHaveBeenCalledWith('Priority ranking synchronized', 'success')
    )

    // Card view
    fireEvent.click(screen.getByRole('tab', { name: 'Card' }))
    expect(screen.getAllByRole('button', { name: 'Generate PRD' })).toHaveLength(2)

    // Kanban view (5 stages)
    fireEvent.click(screen.getByRole('tab', { name: 'Kanban' }))
    expect(screen.getByText('Backlog (0)')).toBeInTheDocument()
    expect(screen.getByText('Evaluating (0)')).toBeInTheDocument()
    expect(screen.getByText('In Planning (1)')).toBeInTheDocument()
    expect(screen.getByText('In Development (1)')).toBeInTheDocument()
    expect(screen.getByText('Ready for Release (0)')).toBeInTheDocument()
  })

  it('opens Feature Details & Discussion modal and Create Feature modal', async () => {
    render(
      <MemoryRouter initialEntries={['/prioritization']}>
        <PrioritizationPage />
      </MemoryRouter>
    )

    // Open Feature Details modal
    fireEvent.click(screen.getByText('Advanced analytics dashboard'))
    expect(screen.getByText('Feature Details & Discussion')).toBeInTheDocument()
    expect(screen.getByText('6-Factor Breakdown')).toBeInTheDocument()

    // Post team note
    const noteInput = screen.getByPlaceholderText(/Add team note/i)
    fireEvent.change(noteInput, { target: { value: 'Prioritize for Q4 release.' } })
    fireEvent.click(screen.getByRole('button', { name: 'Post' }))
    expect(updateFeatureMock).toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Close' }))

    // Open Create Feature modal
    fireEvent.click(screen.getByRole('button', { name: 'New Feature' }))
    expect(screen.getByText('Create Feature')).toBeInTheDocument()
    fireEvent.change(screen.getByPlaceholderText(/Virtualized Data Grid/i), {
      target: { value: 'Role-based access control' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Add Feature' }))
    expect(addFeatureMock).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Role-based access control' })
    )
  })

  it('calls backend prioritizationService.getPrioritizationResults with search query when searching', async () => {
    render(
      <MemoryRouter initialEntries={['/prioritization']}>
        <PrioritizationPage />
      </MemoryRouter>
    )

    const searchInput = screen.getByPlaceholderText('Search feature requests...')
    fireEvent.change(searchInput, { target: { value: 'Slack' } })

    await waitFor(() =>
      expect(prioritizationService.getPrioritizationResults).toHaveBeenCalledWith('ws-demo', {
        search: 'Slack',
      })
    )
  })
})
