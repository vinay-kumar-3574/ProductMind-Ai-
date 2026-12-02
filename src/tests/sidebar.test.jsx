import React from 'react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { Sidebar } from '../components/layout/Sidebar'
import { useAuth } from '../context/AuthContext'
import { useWorkspace } from '../context/WorkspaceContext'

vi.mock('../context/AuthContext', () => ({
  useAuth: vi.fn(),
}))

vi.mock('../context/WorkspaceContext', () => ({
  useWorkspace: vi.fn(),
}))

describe('Sidebar Navigation Component', () => {
  const logoutMock = vi.fn()
  const selectWorkspaceMock = vi.fn()
  const createWorkspaceMock = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()
    useAuth.mockReturnValue({
      currentUser: {
        name: 'Alex Rivera',
        email: 'alex@productmind.ai',
        avatar: 'AR',
        role: 'Product Manager',
      },
      logout: logoutMock,
    })
    useWorkspace.mockReturnValue({
      workspaces: [
        { id: 'ws-1', name: 'Acme Corp', slug: 'acme-corp', plan: 'pro' },
        { id: 'ws-2', name: 'Beta Labs', slug: 'beta-labs', plan: 'live' },
      ],
      currentWorkspace: { id: 'ws-1', name: 'Acme Corp', slug: 'acme-corp', plan: 'pro' },
      selectWorkspace: selectWorkspaceMock,
      createWorkspace: createWorkspaceMock,
    })
  })

  it('renders brand block, workspace switcher, all nav items with badges, and bottom profile pill', () => {
    const setCollapsed = vi.fn()
    const { container } = render(
      <MemoryRouter initialEntries={['/']}>
        <Sidebar collapsed={false} setCollapsed={setCollapsed} />
      </MemoryRouter>
    )

    // Brand header
    const logo = container.querySelector('svg.logo-mark')
    expect(logo).toHaveAttribute('width', '40')
    expect(logo).toHaveAttribute('height', '40')
    expect(screen.getByText('Product Mind')).toBeInTheDocument()
    expect(screen.getByText('AI')).toBeInTheDocument()
    expect(screen.getByText('Product Intelligence')).toBeInTheDocument()

    // Collapse button
    fireEvent.click(screen.getByRole('button', { name: 'Collapse sidebar' }))
    expect(setCollapsed).toHaveBeenCalledWith(true)

    // Workspace Switcher
    expect(screen.getByText('Acme Corp')).toBeInTheDocument()
    expect(screen.getByText(/Pro workspace/)).toBeInTheDocument()

    // Captions & Menu Items
    expect(screen.getByText('WORKSPACE')).toBeInTheDocument()
    expect(screen.getByText('INTELLIGENCE')).toBeInTheDocument()
    expect(screen.getByText('Dashboard').closest('a')).toHaveClass('active')
    expect(screen.getByText('Product Analytics')).toBeInTheDocument()
    expect(screen.getByText('Data')).toBeInTheDocument()
    expect(screen.getByText('Feedback Explorer')).toBeInTheDocument()
    expect(screen.getByText('Feature Aggregation')).toBeInTheDocument()
    expect(screen.getByText('New')).toBeInTheDocument()
    expect(screen.getByText('Prioritization')).toBeInTheDocument()
    expect(screen.getByText('PRD Studio')).toBeInTheDocument()
    expect(screen.getByText('Roadmap')).toBeInTheDocument()
    expect(screen.getByText('AI Copilot')).toBeInTheDocument()
    expect(screen.getByText('Live')).toHaveClass('live')
    expect(screen.getByText('AI Insights')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'More tools' })).toBeInTheDocument()
    expect(screen.getByText('Settings')).toBeInTheDocument()

    // Bottom Status & Profile Pill
    expect(screen.getByText('All systems operational')).toBeInTheDocument()
    expect(screen.getByText('AR')).toBeInTheDocument()
    expect(screen.getByText('Alex Rivera')).toBeInTheDocument()
    expect(screen.getByText('Product Manager')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Sign Out' }))
    expect(logoutMock).toHaveBeenCalled()
  })

  it('activates AI Insights instead of Feedback Explorer on /feedback?tab=insights', () => {
    render(
      <MemoryRouter initialEntries={['/feedback?tab=insights']}>
        <Sidebar collapsed={false} setCollapsed={vi.fn()} />
      </MemoryRouter>
    )

    expect(screen.getByText('AI Insights').closest('a')).toHaveClass('active')
    expect(screen.getByText('Feedback Explorer').closest('a')).not.toHaveClass('active')
  })

  it('opens workspace switching modal and supports selecting and creating workspaces', async () => {
    createWorkspaceMock.mockResolvedValue({ success: true })
    render(
      <MemoryRouter initialEntries={['/']}>
        <Sidebar collapsed={false} setCollapsed={vi.fn()} />
      </MemoryRouter>
    )

    fireEvent.click(screen.getByRole('button', { name: 'Switch workspace' }))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(screen.getByText('Switch Workspace')).toBeInTheDocument()

    fireEvent.click(screen.getByText('Beta Labs'))
    expect(selectWorkspaceMock).toHaveBeenCalledWith('ws-2')

    // Reopen and create workspace
    fireEvent.click(screen.getByRole('button', { name: 'Switch workspace' }))
    const input = screen.getByPlaceholderText(/Acme Product Ops/i)
    fireEvent.change(input, { target: { value: 'Delta Ops' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create' }))

    await waitFor(() => {
      expect(createWorkspaceMock).toHaveBeenCalledWith({ name: 'Delta Ops' })
    })
  })

  it('opens Intelligence Module Directory modal from More tools button', () => {
    const onCloseMobile = vi.fn()
    render(
      <MemoryRouter initialEntries={['/']}>
        <Sidebar collapsed={false} setCollapsed={vi.fn()} onCloseMobile={onCloseMobile} />
      </MemoryRouter>
    )

    fireEvent.click(screen.getByRole('button', { name: 'More tools' }))
    expect(screen.getByText('Intelligence Module Directory')).toBeInTheDocument()
    expect(screen.getByText('Customer Personas')).toBeInTheDocument()
    expect(screen.getByText('Experiment Lab')).toBeInTheDocument()
    expect(screen.getByText('Competitor Intel')).toBeInTheDocument()
    expect(screen.getByText('Customer Journey')).toBeInTheDocument()
    expect(screen.getByText('Reports & Analytics')).toBeInTheDocument()
    expect(screen.getByText('Activity History')).toBeInTheDocument()

    fireEvent.click(screen.getByText('Customer Personas'))
    expect(onCloseMobile).toHaveBeenCalled()
    expect(screen.queryByText('Intelligence Module Directory')).not.toBeInTheDocument()
  })

  it('renders collapsed state and reveals tooltip on nav hover', () => {
    const { container } = render(
      <MemoryRouter initialEntries={['/']}>
        <Sidebar collapsed={true} setCollapsed={vi.fn()} />
      </MemoryRouter>
    )

    const aside = container.querySelector('aside.pm-sidebar')
    expect(aside).toHaveClass('is-collapsed')
    expect(screen.getByRole('button', { name: 'Expand sidebar' })).toBeInTheDocument()

    fireEvent.mouseEnter(screen.getByText('Roadmap').closest('a'))
    expect(screen.getByRole('tooltip')).toHaveTextContent('Roadmap')
  })
})
