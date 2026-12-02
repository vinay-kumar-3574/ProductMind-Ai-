import React from 'react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { TopNavbar } from '../components/layout/TopNavbar'
import { DashboardPage } from '../pages/DashboardPage'
import { GlobalSearchModal } from '../components/search/GlobalSearchModal'
import { useApp } from '../context/AppContext'
import { useAuth } from '../context/AuthContext'
import { useWorkspace } from '../context/WorkspaceContext'
import { useTheme } from '../context/ThemeContext'
import { searchService } from '../services/api/searchService'
import { isBackendConfigured } from '../services/api/apiClient'

vi.mock('../context/AppContext', () => ({
  useApp: vi.fn(),
}))

vi.mock('../context/AuthContext', () => ({
  useAuth: vi.fn(),
}))

vi.mock('../context/WorkspaceContext', () => ({
  useWorkspace: vi.fn(),
}))

vi.mock('../context/ThemeContext', () => ({
  useTheme: vi.fn(),
}))

vi.mock('../services/api/apiClient', () => ({
  isBackendConfigured: vi.fn(() => false),
  getApiBaseUrl: vi.fn(() => ''),
}))

vi.mock('../services/api/searchService', () => ({
  searchService: {
    globalSearch: vi.fn(),
  },
}))

vi.mock('recharts', () => ({
  ResponsiveContainer: ({ children, height }) => <div data-testid="recharts-container" data-height={height}>{children}</div>,
  AreaChart: ({ data, children }) => <svg data-testid="area-chart" data-points={data?.length ?? 0}>{children}</svg>,
  PieChart: ({ children }) => <svg data-testid="pie-chart">{children}</svg>,
  Area: () => null,
  Pie: ({ data }) => <g data-testid="pie-series" data-count={data?.length ?? 0} />,
  Cell: () => null,
  XAxis: () => null,
  YAxis: () => null,
  Tooltip: () => null,
  CartesianGrid: () => null,
}))

describe('Dashboard, TopNavbar & Backend Search/Notifications UI', () => {
  const markAllRead = vi.fn()
  const clearAll = vi.fn()
  const markRead = vi.fn()
  const refreshNotifs = vi.fn()
  const toggleCheck = vi.fn()
  const setLayout = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()
    isBackendConfigured.mockReturnValue(false)

    useTheme.mockReturnValue({ theme: 'dark', toggleTheme: vi.fn() })
    useAuth.mockReturnValue({
      currentUser: { name: 'Alex Rivera', email: 'alex@productmind.ai', avatar: 'AR', workspaceName: 'Acme Product Team' },
      logout: vi.fn(),
    })
    useWorkspace.mockReturnValue({
      currentWorkspace: { id: 'ws-demo', name: 'Acme Product Team', plan: 'pro' },
    })
    useApp.mockReturnValue({
      notifications: [
        { id: 'n-1', title: 'Urgent Signal', message: 'Check latency report', timestamp: '2m ago', read: false, link: '/feedback' },
      ],
      markNotificationAsRead: markRead,
      markAllNotificationsAsRead: markAllRead,
      clearAllNotifications: clearAll,
      refreshNotifications: refreshNotifs,
      isLoadingNotifications: false,
      setTourSeen: vi.fn(),
      feedback: [
        { id: 'f-1', title: 'Slow exports', description: 'CSV takes too long', sentiment: 'Negative', priority: 'Urgent', category: 'Performance', company: 'Acme Inc.', date: '2026-12-01' },
        { id: 'f-2', title: 'Great filters', description: 'Love the UX', sentiment: 'Positive', priority: 'Low', category: 'Usability', company: 'Linear', date: '2026-12-01' },
      ],
      features: [
        { id: 'feat-1', name: 'Advanced analytics dashboard', description: 'Deep metrics', score: 94, status: 'In Development', feedbackCount: 128, category: 'Analytics' },
      ],
      prds: [{ id: 'prd-1', title: 'Analytics PRD', version: '1.0.0', status: 'Approved' }],
      roadmap: [{ id: 'rm-1', title: 'Analytics V2', milestone: 'Q4', status: 'Planned', progress: 20 }],
      releases: [
        {
          id: 'rel-1',
          name: 'Platform Intelligence Update',
          version: 'v2.4.0',
          targetDate: 'Dec 15, 2026',
          checklist: [
            { id: 'c-1', title: 'Security audit completed', completed: true },
            { id: 'c-2', title: 'SOC2 sign-off', completed: false },
          ],
        },
      ],
      toggleChecklistItem: toggleCheck,
      dashboardLayout: [
        { id: 'kpis', title: 'KPI Summary Cards', visible: true },
        { id: 'feedbackTrends', title: 'Feedback Trends & Sentiment', visible: true },
        { id: 'priorityMatrix', title: 'Top Priority Features & Release', visible: true },
        { id: 'painPoints', title: 'Customer Pain Points Matrix', visible: true },
        { id: 'aiInsightsFeed', title: 'AI Strategic Intelligence', visible: true },
      ],
      setDashboardLayout: setLayout,
      addToast: vi.fn(),
    })
  })

  it('removes Recruiter Demo, Presentation Mode, and Command Palette from TopNavbar and wires notifications', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <TopNavbar onOpenSearch={vi.fn()} />
      </MemoryRouter>
    )

    expect(screen.getByText('Dashboard')).toBeInTheDocument()
    expect(screen.getByText('Search everything...')).toBeInTheDocument()
    expect(screen.queryByText(/recruiter demo/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/presentation mode/i)).not.toBeInTheDocument()
    expect(screen.queryByTitle(/command palette/i)).not.toBeInTheDocument()

    // Open Notifications dropdown
    fireEvent.click(screen.getByRole('button', { name: 'Notifications' }))
    expect(refreshNotifs).toHaveBeenCalled()
    expect(screen.getByText('Urgent Signal')).toBeInTheDocument()

    fireEvent.click(screen.getByText('Read all'))
    expect(markAllRead).toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Clear all notifications' }))
    expect(clearAll).toHaveBeenCalled()
  })

  it('renders executive Dashboard sections without Recruiter Demo or Present Slides buttons', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <DashboardPage />
      </MemoryRouter>
    )

    expect(screen.getByText('YOUR PRODUCT, AT A GLANCE')).toBeInTheDocument()
    expect(screen.getByText(/Good (morning|afternoon|evening), Alex/)).toBeInTheDocument()
    expect(screen.getByText('Total Features')).toBeInTheDocument()
    expect(screen.getByText('PRDs Drafted')).toBeInTheDocument()
    expect(screen.getByText('Customer feedback influx')).toBeInTheDocument()
    expect(screen.getByText('Sentiment overview')).toBeInTheDocument()
    expect(screen.getByText('Top priority feature requests')).toBeInTheDocument()
    expect(screen.getByText('Active release gate')).toBeInTheDocument()
    expect(screen.getByText("What's holding your customers back")).toBeInTheDocument()
    expect(screen.getByText('Your next move, backed by intelligence')).toBeInTheDocument()

    // Charts render with populated multi-day series and numeric heights
    const areaChart = screen.getByTestId('area-chart')
    expect(Number(areaChart.getAttribute('data-points'))).toBeGreaterThanOrEqual(7)
    expect(screen.getByTestId('pie-chart')).toBeInTheDocument()
    expect(screen.getByTestId('pie-series')).toHaveAttribute('data-count', '3')

    expect(screen.queryByText(/recruiter demo/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/present slides/i)).not.toBeInTheDocument()

    // Interactive checklist item toggle
    fireEvent.click(screen.getByText('SOC2 sign-off'))
    expect(toggleCheck).toHaveBeenCalledWith('rel-1', 'c-2')
  })

  it('calls backend searchService when connected to live workspace', async () => {
    isBackendConfigured.mockReturnValue(true)
    useWorkspace.mockReturnValue({
      currentWorkspace: { id: '660011223344556677889902', name: 'Apex Ops' },
    })
    searchService.globalSearch.mockResolvedValue({
      query: 'latency',
      total: 1,
      features: [{ id: 'fg-1', name: 'Latency Engine', description: 'Faster APIs', score: 92 }],
      feedback: [],
      prds: [],
      roadmap: [],
    })

    render(
      <MemoryRouter>
        <GlobalSearchModal isOpen={true} onClose={vi.fn()} />
      </MemoryRouter>
    )

    const input = screen.getByPlaceholderText(/search feedback, features, prds/i)
    fireEvent.change(input, { target: { value: 'latency' } })

    await waitFor(() => {
      expect(searchService.globalSearch).toHaveBeenCalledWith('660011223344556677889902', 'latency', 5)
      expect(screen.getByText('Latency Engine')).toBeInTheDocument()
    })
  })
})
