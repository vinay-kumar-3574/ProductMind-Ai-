import React from 'react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { RoadmapPage } from '../pages/RoadmapPage'
import { roadmapService } from '../services/api/roadmapService'
import { useApp } from '../context/AppContext'

vi.mock('../services/api/roadmapService', () => ({
  roadmapService: {
    listRoadmaps: vi.fn(),
    getRoadmap: vi.fn(),
    createRoadmap: vi.fn(),
    updateRoadmap: vi.fn(),
    archiveRoadmap: vi.fn(),
    listRoadmapItems: vi.fn(),
    getRoadmapItem: vi.fn(),
    createRoadmapItem: vi.fn(),
    updateRoadmapItem: vi.fn(),
    deleteRoadmapItem: vi.fn(),
    getCandidates: vi.fn(),
    promoteApprovedPRD: vi.fn(),
  },
}))

vi.mock('../context/AppContext', () => ({
  useApp: vi.fn(),
}))

describe('RoadmapPage — Phase 6.4 Interactive Visualization & Atlas Integration', () => {
  const addToast = vi.fn()
  const mockWorkspace = { id: 'ws-101', name: 'ProductMind Core' }

  const sampleRoadmap = {
    id: 'rm-001',
    workspaceId: 'ws-101',
    title: '2026 Core Delivery Roadmap',
    description: 'Quarterly strategic execution plan',
    roadmapType: 'Product',
    timeHorizon: 'Quarterly',
    status: 'Active',
    isDefault: true,
    version: '1.0.0',
    itemCount: 2,
  }

  const sampleItems = [
    {
      id: 'item-1',
      workspaceId: 'ws-101',
      roadmapId: 'rm-001',
      title: 'Kafka Webhook Pipeline',
      description: 'Zero-loss webhook dispatch',
      status: 'In Progress',
      priority: 'High',
      priorityScore: 92.0,
      isCommitted: true,
      owner: 'Lead PM',
      startDate: '2026-10-01',
      targetDate: '2026-11-15',
      milestone: 'Phase 1',
      progress: 50,
      notes: 'Ingress verified',
      version: '1.0.0',
    },
    {
      id: 'item-2',
      workspaceId: 'ws-101',
      roadmapId: 'rm-001',
      title: 'PostgreSQL Merkle Audit Log',
      description: 'Immutable ledger of transactions',
      status: 'Planned',
      priority: 'Urgent',
      priorityScore: 96.0,
      isCommitted: true,
      owner: 'Lead PM',
      startDate: '2026-11-16',
      targetDate: '2026-12-31',
      milestone: 'Phase 2',
      progress: 0,
      notes: 'Pending cryptographic schema signoff',
      version: '1.0.0',
    },
  ]

  const sampleCandidates = [
    {
      featureGroupId: 'fg-1',
      title: 'High-Volume Webhook Gateway',
      description: 'Cluster ingress',
      feedbackCount: 52,
      priorityScore: 94.0,
      priorityLevel: 'Urgent',
      prdId: 'prd-101',
      prdTitle: 'Webhook Gateway PRD',
      prdStatus: 'Approved',
      prdVersion: '1.0.0',
      isApprovedForRoadmap: true,
      roadmapRecommendations: [{ phase: 'Phase 1' }, { phase: 'Phase 2' }],
      existingRoadmapItemIds: [],
      isFullyCommitted: false,
    },
    {
      featureGroupId: 'fg-2',
      title: 'Dark Mode Settings',
      description: 'CSS variables migration',
      feedbackCount: 10,
      priorityScore: 65.0,
      priorityLevel: 'Low',
      prdId: 'prd-102',
      prdTitle: 'Dark Mode PRD',
      prdStatus: 'Draft',
      prdVersion: '0.1.0',
      isApprovedForRoadmap: false,
      roadmapRecommendations: [],
      existingRoadmapItemIds: [],
      isFullyCommitted: false,
    },
  ]

  beforeEach(() => {
    vi.clearAllMocks()
    useApp.mockReturnValue({
      activeWorkspace: mockWorkspace,
      currentWorkspace: mockWorkspace,
      features: [{ id: 'feat-1', name: 'Webhook Ingress' }],
      addToast,
    })

    roadmapService.listRoadmaps.mockResolvedValue({ total: 1, items: [sampleRoadmap] })
    roadmapService.listRoadmapItems.mockResolvedValue({ total: 2, items: sampleItems })
    roadmapService.getCandidates.mockResolvedValue({ total: 2, items: sampleCandidates })
  })

  it('loads and renders active roadmap and deliverables from Atlas', async () => {
    render(
      <MemoryRouter>
        <RoadmapPage />
      </MemoryRouter>
    )

    await waitFor(() => {
      expect(roadmapService.listRoadmaps).toHaveBeenCalledWith('ws-101')
      expect(roadmapService.listRoadmapItems).toHaveBeenCalledWith('ws-101', {
        roadmapId: 'rm-001',
      })
    })

    expect(screen.getByText('Product Delivery Roadmap')).toBeInTheDocument()
    expect(screen.getByText('Kafka Webhook Pipeline')).toBeInTheDocument()
    expect(screen.getByText('PostgreSQL Merkle Audit Log')).toBeInTheDocument()
  })

  it('switches between Timeline, Kanban, and List view modes', async () => {
    render(
      <MemoryRouter>
        <RoadmapPage />
      </MemoryRouter>
    )

    await waitFor(() => {
      expect(screen.getByText('Kafka Webhook Pipeline')).toBeInTheDocument()
    })

    // Click Kanban view
    const kanbanBtn = screen.getByTitle('Kanban Board View')
    fireEvent.click(kanbanBtn)
    expect(screen.getByText('Planned')).toBeInTheDocument()
    expect(screen.getByText('In Progress')).toBeInTheDocument()

    // Click List view
    const listBtn = screen.getByTitle('List View')
    fireEvent.click(listBtn)
    expect(screen.getAllByText('Edit').length).toBeGreaterThan(0)
  })

  it('opens Promote Approved PRD modal and commits approved PRD to roadmap', async () => {
    roadmapService.promoteApprovedPRD.mockResolvedValue({
      success: true,
      promotedCount: 2,
      createdItemIds: ['i-3', 'i-4'],
      message: 'Successfully committed 2 items from approved PRD.',
    })

    render(
      <MemoryRouter>
        <RoadmapPage />
      </MemoryRouter>
    )

    await waitFor(() => {
      expect(screen.getByText('Promote Approved PRD')).toBeInTheDocument()
    })

    // Click Promote button
    const promoteBtn = screen.getByText('Promote Approved PRD')
    fireEvent.click(promoteBtn)

    await waitFor(() => {
      expect(screen.getByText('Webhook Gateway PRD')).toBeInTheDocument()
      expect(screen.getByText('Dark Mode PRD')).toBeInTheDocument()
    })

    // Verified: Approved PRD has Commit to Roadmap button
    const commitBtn = screen.getByText('Commit to Roadmap')
    expect(commitBtn).toBeInTheDocument()

    // Non-approved PRD has Approval Required lock badge
    expect(screen.getByText('Approval Required')).toBeInTheDocument()

    // Click Commit to Roadmap
    fireEvent.click(commitBtn)

    await waitFor(() => {
      expect(roadmapService.promoteApprovedPRD).toHaveBeenCalledWith('ws-101', {
        prdId: 'prd-101',
        roadmapId: 'rm-001',
      })
      expect(addToast).toHaveBeenCalledWith(
        'Successfully committed 2 items from approved PRD.',
        'success'
      )
    })
  })

  it('creates a new deliverable item via modal and Atlas API', async () => {
    const newItem = {
      id: 'item-3',
      workspaceId: 'ws-101',
      roadmapId: 'rm-001',
      title: 'Automated Dead-Letter Queue',
      description: 'DLQ retry consumer',
      status: 'Planned',
      priority: 'High',
      startDate: '2026-10-01',
      targetDate: '2026-11-01',
      milestone: 'Phase 1',
      progress: 0,
      isCommitted: false,
    }
    roadmapService.createRoadmapItem.mockResolvedValue(newItem)

    render(
      <MemoryRouter>
        <RoadmapPage />
      </MemoryRouter>
    )

    await waitFor(() => {
      expect(screen.getByText('Add Item')).toBeInTheDocument()
    })

    fireEvent.click(screen.getByText('Add Item'))

    // Fill form
    const titleInput = screen.getByPlaceholderText('e.g. Webhook Delivery Service Architecture')
    fireEvent.change(titleInput, { target: { value: 'Automated Dead-Letter Queue' } })

    const saveBtn = screen.getByText('Save Item')
    fireEvent.click(saveBtn)

    await waitFor(() => {
      expect(roadmapService.createRoadmapItem).toHaveBeenCalledWith(
        'ws-101',
        expect.objectContaining({ title: 'Automated Dead-Letter Queue' })
      )
      expect(addToast).toHaveBeenCalledWith(
        "Created roadmap item 'Automated Dead-Letter Queue'",
        'success'
      )
    })
  })

  it('automatically processes promotePrdId query parameter from Module 7', async () => {
    roadmapService.getCandidates.mockResolvedValue({
      total: 2,
      items: [
        {
          prdId: 'prd-target-123',
          prdTitle: 'Kafka Ingestion Pipeline',
          prdStatus: 'Approved',
          isApprovedForRoadmap: true,
          isFullyCommitted: false,
          roadmapRecommendations: [{ phase: 'Phase 1', priority: 'High' }],
        },
        {
          prdId: 'prd-unapproved-456',
          prdTitle: 'Draft Export Service',
          prdStatus: 'Pending Review',
          isApprovedForRoadmap: false,
          isFullyCommitted: false,
          roadmapRecommendations: [],
        },
      ],
    })

    render(
      <MemoryRouter initialEntries={['/roadmap?promotePrdId=prd-target-123']}>
        <RoadmapPage />
      </MemoryRouter>
    )

    await waitFor(() => {
      // Promotion modal opens automatically
      expect(screen.getByText('Promote Approved PRD to Roadmap')).toBeInTheDocument()
      // Targeted candidate is highlighted with Selected Target badge
      expect(screen.getByText('Selected Target')).toBeInTheDocument()
      // Candidate title is displayed
      expect(screen.getByText('Kafka Ingestion Pipeline')).toBeInTheDocument()
    })
  })

  it('discards stale responses when workspace context switches', async () => {
    let resolveWs1
    roadmapService.getCandidates.mockImplementation((wsId) => {
      if (wsId === 'ws-101') {
        return new Promise((resolve) => {
          resolveWs1 = () => resolve({ total: 1, items: [{ prdId: 'prd-ws-1', prdTitle: 'Old WS PRD', isApprovedForRoadmap: true }] })
        })
      }
      return Promise.resolve({ total: 1, items: [{ prdId: 'prd-ws-2', prdTitle: 'New WS PRD', isApprovedForRoadmap: true }] })
    })

    const { rerender } = render(
      <MemoryRouter initialEntries={['/roadmap?promotePrdId=prd-ws-1']}>
        <RoadmapPage />
      </MemoryRouter>
    )

    // Switch workspace to ws-202 before ws-101 resolves
    useApp.mockReturnValue({
      activeWorkspace: { id: 'ws-202', name: 'New Strategy Workspace' },
      currentWorkspace: { id: 'ws-202', name: 'New Strategy Workspace' },
      features: [],
      addToast,
    })

    rerender(
      <MemoryRouter initialEntries={['/roadmap?promotePrdId=prd-ws-2']}>
        <RoadmapPage />
      </MemoryRouter>
    )

    // Now resolve the older ws-101 response
    if (resolveWs1) resolveWs1()

    await waitFor(() => {
      // New workspace candidate should be displayed
      expect(screen.getByText('New WS PRD')).toBeInTheDocument()
      // Old workspace candidate must NEVER be displayed
      expect(screen.queryByText('Old WS PRD')).not.toBeInTheDocument()
    })
  })

  it('clears candidate state and stops loading when workspace is missing or unset', async () => {
    localStorage.clear()
    useApp.mockReturnValue({
      activeWorkspace: null,
      currentWorkspace: null,
      features: [],
      addToast,
    })

    render(
      <MemoryRouter initialEntries={['/roadmap?promotePrdId=prd-target-123']}>
        <RoadmapPage />
      </MemoryRouter>
    )

    expect(roadmapService.getCandidates).not.toHaveBeenCalled()
  })

  it('handles candidate API rejection and allows successful retry', async () => {
    roadmapService.getCandidates.mockRejectedValueOnce(new Error('500 Internal Server Error'))

    render(
      <MemoryRouter initialEntries={['/roadmap?promotePrdId=prd-target-123']}>
        <RoadmapPage />
      </MemoryRouter>
    )

    await waitFor(() => {
      expect(screen.getByText('500 Internal Server Error')).toBeInTheDocument()
      expect(screen.getByText('Retry Scanning')).toBeInTheDocument()
    })

    // Now mock recovery on retry
    roadmapService.getCandidates.mockResolvedValueOnce({
      total: 1,
      items: [{ prdId: 'prd-target-123', prdTitle: 'Kafka Ingestion Pipeline', isApprovedForRoadmap: true }],
    })

    fireEvent.click(screen.getByText('Retry Scanning'))

    await waitFor(() => {
      expect(screen.getByText('Kafka Ingestion Pipeline')).toBeInTheDocument()
      expect(screen.queryByText('500 Internal Server Error')).not.toBeInTheDocument()
    })
  })

  it('handles API timeout gracefully and provides retry option', async () => {
    roadmapService.getCandidates.mockRejectedValueOnce(new Error('Request timed out while scanning workspace candidates.'))

    render(
      <MemoryRouter initialEntries={['/roadmap?promotePrdId=prd-target-123']}>
        <RoadmapPage />
      </MemoryRouter>
    )

    await waitFor(() => {
      expect(screen.getByText('Request timed out while scanning workspace candidates.')).toBeInTheDocument()
      expect(screen.getByText('Retry Scanning')).toBeInTheDocument()
    })
  })

  it('functions properly without stuck spinner under React StrictMode', async () => {
    roadmapService.getCandidates.mockResolvedValue({
      total: 1,
      items: [{ prdId: 'prd-strict-1', prdTitle: 'StrictMode Candidate', isApprovedForRoadmap: true }],
    })

    render(
      <React.StrictMode>
        <MemoryRouter initialEntries={['/roadmap?promotePrdId=prd-strict-1']}>
          <RoadmapPage />
        </MemoryRouter>
      </React.StrictMode>
    )

    await waitFor(() => {
      expect(screen.getByText('StrictMode Candidate')).toBeInTheDocument()
      expect(screen.queryByText('Scanning workspace for feature groups and PRD candidates...')).not.toBeInTheDocument()
    })
  })

  it('correctly identifies approved PRD with Selected Target badge and Commit action', async () => {
    roadmapService.getCandidates.mockResolvedValue({
      total: 1,
      items: [{
        prdId: 'prd-target-123',
        prdTitle: 'Kafka Ingestion Pipeline',
        prdStatus: 'Approved',
        isApprovedForRoadmap: true,
      }],
    })

    render(
      <MemoryRouter initialEntries={['/roadmap?promotePrdId=prd-target-123']}>
        <RoadmapPage />
      </MemoryRouter>
    )

    await waitFor(() => {
      expect(screen.getByText('Selected Target')).toBeInTheDocument()
      expect(screen.getByText('PRD: Approved')).toBeInTheDocument()
      expect(screen.getByText('Commit to Roadmap')).toBeInTheDocument()
    })
  })

  it('successfully commits approved PRD to roadmap and closes promotion modal', async () => {
    roadmapService.getCandidates.mockResolvedValue({
      total: 1,
      items: [{
        prdId: 'prd-target-123',
        prdTitle: 'Kafka Ingestion Pipeline',
        prdStatus: 'Approved',
        isApprovedForRoadmap: true,
      }],
    })
    roadmapService.promoteApprovedPRD.mockResolvedValue({
      success: true,
      message: 'Committed deliverable to roadmap',
      roadmapId: 'rm-001',
    })

    render(
      <MemoryRouter initialEntries={['/roadmap?promotePrdId=prd-target-123']}>
        <RoadmapPage />
      </MemoryRouter>
    )

    await waitFor(() => {
      expect(screen.getByText('Commit to Roadmap')).toBeInTheDocument()
    })

    fireEvent.click(screen.getByText('Commit to Roadmap'))

    await waitFor(() => {
      expect(roadmapService.promoteApprovedPRD).toHaveBeenCalledWith('ws-101', {
        prdId: 'prd-target-123',
        roadmapId: 'rm-001',
      })
      expect(addToast).toHaveBeenCalledWith('Committed deliverable to roadmap', 'success')
      // Modal closes
      expect(screen.queryByText('Selected Target')).not.toBeInTheDocument()
    })
  })

  it('prevents duplicate promotion processing and duplicate toasts on re-renders', async () => {
    roadmapService.getCandidates.mockResolvedValue({
      total: 1,
      items: [{
        prdId: 'prd-target-123',
        prdTitle: 'Kafka Ingestion Pipeline',
        prdStatus: 'Approved',
        isApprovedForRoadmap: true,
      }],
    })

    const { rerender } = render(
      <MemoryRouter initialEntries={['/roadmap?promotePrdId=prd-target-123']}>
        <RoadmapPage />
      </MemoryRouter>
    )

    await waitFor(() => {
      expect(screen.getByText('Kafka Ingestion Pipeline')).toBeInTheDocument()
    })

    // Re-render multiple times
    rerender(
      <MemoryRouter initialEntries={['/roadmap?promotePrdId=prd-target-123']}>
        <RoadmapPage />
      </MemoryRouter>
    )

    // addToast for the PRD should only be called once
    const infoToasts = addToast.mock.calls.filter(call => call[0].includes('Ready to commit approved PRD'))
    expect(infoToasts.length).toBe(1)
  })

  it('renders active Commit to Roadmap button for approved and uncommitted PRD', async () => {
    roadmapService.getCandidates.mockResolvedValue({
      total: 1,
      items: [{
        prdId: 'prd-uncommitted',
        prdTitle: 'Uncommitted Approved Feature',
        prdStatus: 'Approved',
        isApprovedForRoadmap: true,
        isFullyCommitted: false,
        existingRoadmapItemIds: [],
        roadmapRecommendations: [{ phase: 'Phase 1' }],
      }],
    })

    render(
      <MemoryRouter initialEntries={['/roadmap?promotePrdId=prd-uncommitted']}>
        <RoadmapPage />
      </MemoryRouter>
    )

    await waitFor(() => {
      const commitBtn = screen.getByRole('button', { name: /commit to roadmap/i })
      expect(commitBtn).toBeInTheDocument()
      expect(commitBtn).not.toBeDisabled()
    })
  })

  it('renders disabled Committed state for approved and fully committed PRD', async () => {
    roadmapService.getCandidates.mockResolvedValue({
      total: 1,
      items: [{
        prdId: 'prd-fully-committed',
        prdTitle: 'Already Promoted Feature',
        prdStatus: 'Approved',
        isApprovedForRoadmap: true,
        isFullyCommitted: true,
        existingRoadmapItemIds: ['item-101', 'item-102'],
        roadmapRecommendations: [{ phase: 'Phase 1' }, { phase: 'Phase 2' }],
      }],
    })

    render(
      <MemoryRouter initialEntries={['/roadmap?promotePrdId=prd-fully-committed']}>
        <RoadmapPage />
      </MemoryRouter>
    )

    await waitFor(() => {
      const committedBtn = screen.getByRole('button', { name: /^committed$/i })
      expect(committedBtn).toBeInTheDocument()
      expect(committedBtn).toBeDisabled()
      expect(screen.queryByRole('button', { name: /commit to roadmap/i })).not.toBeInTheDocument()
    })

    fireEvent.click(screen.getByRole('button', { name: /^committed$/i }))
    expect(roadmapService.promoteApprovedPRD).not.toHaveBeenCalled()
  })

  it('renders Approval Required indicator for non-approved PRD', async () => {
    roadmapService.getCandidates.mockResolvedValue({
      total: 1,
      items: [{
        prdId: 'prd-draft',
        prdTitle: 'Draft Architecture PRD',
        prdStatus: 'Draft',
        isApprovedForRoadmap: false,
        isFullyCommitted: false,
        existingRoadmapItemIds: [],
        roadmapRecommendations: [{ phase: 'Phase 1' }],
      }],
    })

    render(
      <MemoryRouter initialEntries={['/roadmap?promotePrdId=prd-draft']}>
        <RoadmapPage />
      </MemoryRouter>
    )

    await waitFor(() => {
      expect(screen.getByText('Approval Required')).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: /commit to roadmap/i })).not.toBeInTheDocument()
    })
  })

  it('handles partially committed PRD by keeping promotion available for remaining phases', async () => {
    roadmapService.getCandidates.mockResolvedValue({
      total: 1,
      items: [{
        prdId: 'prd-partial',
        prdTitle: 'Multi-Phase PRD',
        prdStatus: 'Approved',
        isApprovedForRoadmap: true,
        isFullyCommitted: false,
        existingRoadmapItemIds: ['item-phase-1'],
        roadmapRecommendations: [{ phase: 'Phase 1' }, { phase: 'Phase 2' }],
      }],
    })

    render(
      <MemoryRouter initialEntries={['/roadmap?promotePrdId=prd-partial']}>
        <RoadmapPage />
      </MemoryRouter>
    )

    await waitFor(() => {
      expect(screen.getByText(/partially committed \(1\/2\)/i)).toBeInTheDocument()
      const commitBtn = screen.getByRole('button', { name: /commit to roadmap/i })
      expect(commitBtn).toBeInTheDocument()
      expect(commitBtn).not.toBeDisabled()
    })
  })

  it('preserves committed state across modal reopen', async () => {
    roadmapService.getCandidates.mockResolvedValue({
      total: 1,
      items: [{
        prdId: 'prd-persistent',
        prdTitle: 'Committed Service PRD',
        prdStatus: 'Approved',
        isApprovedForRoadmap: true,
        isFullyCommitted: true,
        existingRoadmapItemIds: ['item-p1'],
        roadmapRecommendations: [{ phase: 'Phase 1' }],
      }],
    })

    render(
      <MemoryRouter initialEntries={['/roadmap']}>
        <RoadmapPage />
      </MemoryRouter>
    )

    await waitFor(() => {
      expect(screen.getByText('Promote Approved PRD')).toBeInTheDocument()
    })
    fireEvent.click(screen.getByText('Promote Approved PRD'))

    await waitFor(() => {
      expect(screen.getByText('Committed Service PRD')).toBeInTheDocument()
      const committedBtn = screen.getByRole('button', { name: /^committed$/i })
      expect(committedBtn).toBeDisabled()
    })

    fireEvent.click(screen.getByRole('button', { name: /^close$/i }))

    fireEvent.click(screen.getByText('Promote Approved PRD'))

    await waitFor(() => {
      expect(screen.getByText('Committed Service PRD')).toBeInTheDocument()
      const committedBtn = screen.getByRole('button', { name: /^committed$/i })
      expect(committedBtn).toBeDisabled()
    })
  })
})
