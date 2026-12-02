import React from 'react'
import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { BrandLogo } from '../components/common/BrandLogo'
import { Sidebar } from '../components/layout/Sidebar'
import { TopNavbar } from '../components/layout/TopNavbar'

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    currentUser: { name: 'Alex Rivera', email: 'alex@productmind.ai', role: 'Lead PM', avatar: 'AR' },
    logout: vi.fn(),
  }),
}))

vi.mock('../context/WorkspaceContext', () => ({
  useWorkspace: () => ({
    workspaces: [{ id: 'ws-1', name: 'Apex Ops', slug: 'apex-ops' }],
    currentWorkspace: { id: 'ws-1', name: 'Apex Ops', plan: 'live' },
    selectWorkspace: vi.fn(),
    createWorkspace: vi.fn(),
    isLoadingWorkspaces: false,
  }),
}))

vi.mock('../context/ThemeContext', () => ({
  useTheme: () => ({
    theme: 'dark',
    toggleTheme: vi.fn(),
  }),
}))

vi.mock('../context/AppContext', () => ({
  useApp: () => ({
    notifications: [],
    markNotificationAsRead: vi.fn(),
    markAllNotificationsAsRead: vi.fn(),
    clearAllNotifications: vi.fn(),
    startRecruiterDemo: vi.fn(),
    setTourSeen: vi.fn(),
    setPresentationModeActive: vi.fn(),
  }),
}))

describe('ProductMind AI BrandLogo Integration', () => {
  it('renders custom PM trajectory SVG with draw-in and beacon node animations', () => {
    const { container } = render(<BrandLogo size={48} />)
    const svg = container.querySelector('svg.logo-mark')
    expect(svg).toBeInTheDocument()
    expect(svg).toHaveAttribute('width', '48')
    expect(svg).toHaveAttribute('height', '48')

    expect(container.querySelector('.logo-orbit')).toBeInTheDocument()
    expect(container.querySelector('.logo-stroke')).toBeInTheDocument()
    const node = container.querySelector('circle.logo-node')
    expect(node).toBeInTheDocument()
    expect(node).toHaveAttribute('cx', '38')
    expect(node).toHaveAttribute('cy', '18')
    expect(node).toHaveAttribute('r', '2.6')
  })

  it('renders BrandLogo in Sidebar brand header and TopNavbar top header', () => {
    const { container } = render(
      <MemoryRouter initialEntries={['/']}>
        <Sidebar collapsed={false} setCollapsed={vi.fn()} />
        <TopNavbar onOpenSearch={vi.fn()} onOpenCommandPalette={vi.fn()} />
      </MemoryRouter>
    )

    const logos = container.querySelectorAll('svg.logo-mark')
    expect(logos.length).toBe(2)
    expect(screen.getByRole('link', { name: 'ProductMind AI Home' })).toBeInTheDocument()
    expect(screen.getAllByText('Dashboard').length).toBeGreaterThanOrEqual(2)
  })
})
